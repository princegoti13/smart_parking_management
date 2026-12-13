import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { ParkingSession } from "../models/ParkingSession.js";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { Booking } from "../models/Booking.js";
import { Vehicle } from "../models/Vehicle.js";
import { Subscription } from "../models/Subscription.js";
import { Payment } from "../models/Payment.js";
import { GuardShift } from "../models/GuardShift.js";
import { authenticate, authorize, enforceGuardLocationScope, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { imageUpload } from "../middleware/upload.js";
import { AppError, parsePagination, sendSuccess } from "../utils/response.js";
import { normalizePlateNumber } from "../utils/plate.js";
import { calculateBookingFee, calculateSessionCheckoutFee } from "../services/pricingService.js";
import { generateParkingPass } from "../services/qrPassService.js";
import { createInvoiceForPayment } from "../services/invoiceService.js";
import { createNotification } from "../services/notificationService.js";
import { emitLocationEvent, emitSlotUpdate } from "../sockets/socketService.js";

const router = Router();

const entrySchema = z.object({
  locationId: z.string().min(1),
  slotId: z.string().min(1),
  registrationNumber: z.string().min(4).max(20),
  vehicleType: z.enum(["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"]),
  entryGate: z.string().default("Gate A"),
  bookingId: z.string().optional(),
  isVisitor: z.boolean().default(false),
  expectedExitTime: z.string().optional()
});

const exitSchema = z.object({
  sessionId: z.string().optional(),
  ticketNumber: z.string().optional(),
  registrationNumber: z.string().optional(),
  exitGate: z.string().default("Gate B"),
  paymentMethod: z.enum(["CASH", "UPI", "DEBIT_CARD", "CREDIT_CARD", "NET_BANKING"]).optional(),
  markCashPaid: z.boolean().optional(),
  lostPass: z.boolean().optional()
});

router.use(authenticate);

// GET /api/parking-sessions (list active or historical sessions)
router.get("/", enforceGuardLocationScope("locationId"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = {};

    if (req.user!.role === "USER") {
      filter.userId = req.user!._id;
    } else if (req.user!.role === "SECURITY_GUARD") {
      if (req.user!.assignedLocation) filter.locationId = req.user!.assignedLocation;
    } else if (req.query.locationId) {
      filter.locationId = req.query.locationId;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search), "i");
      filter.$or = [{ ticketNumber: rx }, { registrationNumber: rx }];
    }

    const [sessions, total] = await Promise.all([
      ParkingSession.find(filter)
        .populate("locationId", "name code address")
        .populate("slotId", "slotNumber category floorId zoneId")
        .populate("userId", "fullName mobileNumber email")
        .populate("passId", "passCode qrDataUrl status expiresAt")
        .populate("entryGuardId", "fullName employeeId")
        .populate("exitGuardId", "fullName employeeId")
        .sort({ entryTime: -1 })
        .skip(skip)
        .limit(limit),
      ParkingSession.countDocuments(filter)
    ]);

    return sendSuccess(res, { sessions }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

// Extend active parking session duration (User or Admin)
router.post("/:id/extend", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const extraHours = Math.min(24, Math.max(1, Number(req.body.extraHours) || 1));
    const session = await ParkingSession.findById(req.params.id);
    if (!session || session.status !== "ACTIVE") {
      throw new AppError("Active parking session not found", 404, "NOT_FOUND");
    }
    if (req.user!.role === "USER" && session.userId?.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }

    const baseEnd = session.expectedExitTime || new Date(session.entryTime.getTime() + 2 * 60 * 60 * 1000);
    const newExpectedExit = new Date(baseEnd.getTime() + extraHours * 60 * 60 * 1000);

    const conflictBooking = await Booking.findOne({
      slotId: session.slotId,
      _id: { $ne: session.bookingId },
      status: { $in: ["CONFIRMED", "PENDING"] },
      startTime: { $lt: newExpectedExit },
      endTime: { $gt: baseEnd }
    });
    if (conflictBooking) {
      throw new AppError("Cannot extend: slot is reserved for an upcoming booking", 409, "EXTENSION_CONFLICT");
    }

    session.expectedExitTime = newExpectedExit;
    await session.save();
    return sendSuccess(res, { session }, 200, `Session extended by ${extraHours} hour(s)`);
  } catch (err) {
    next(err);
  }
});

// POST /api/entry/check-in (Guard / Admin check-in)
export async function handleVehicleEntry(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const {
      locationId,
      slotId,
      registrationNumber,
      vehicleType,
      entryGate,
      bookingId,
      isVisitor,
      expectedExitTime
    } = req.body;

    if (
      req.user!.role === "SECURITY_GUARD" &&
      req.user!.assignedLocation?.toString() !== locationId
    ) {
      throw new AppError("Guard can only check in vehicles at their assigned location", 403, "LOCATION_SCOPE_DENIED");
    }

    const plate = normalizePlateNumber(registrationNumber);

    // Prevent duplicate active session
    const activeExisting = await ParkingSession.findOne({
      registrationNumber: plate,
      status: { $in: ["ACTIVE", "OVERSTAYED"] }
    });
    if (activeExisting) {
      throw new AppError(
        `Vehicle ${plate} already has an active parking session (${activeExisting.ticketNumber})`,
        409,
        "DUPLICATE_ACTIVE_SESSION"
      );
    }

    const vehicle = await Vehicle.findOne({ registrationNumber: plate, isActive: true });
    if (vehicle && vehicle.registrationStatus === "BLOCKED") {
      throw new AppError(
        `Vehicle ${plate} is BLOCKED (${vehicle.blockReason || "Security restriction"}). Report incident for review.`,
        403,
        "VEHICLE_BLOCKED"
      );
    }

    // Atomically lock the slot from AVAILABLE/RESERVED -> OCCUPIED
    const allowedStatuses = bookingId ? ["AVAILABLE", "RESERVED"] : ["AVAILABLE", "RESERVED"];
    const slot = await ParkingSlot.findOneAndUpdate(
      {
        _id: slotId,
        locationId,
        isActive: true,
        status: { $in: allowedStatuses }
      },
      { $set: { status: "OCCUPIED" } },
      { new: true }
    );
    if (!slot) {
      throw new AppError(
        "Selected slot is not available (may already be occupied or in maintenance)",
        409,
        "SLOT_NOT_AVAILABLE"
      );
    }

    const entryTime = new Date();
    const expectedExit = expectedExitTime
      ? new Date(expectedExitTime)
      : new Date(entryTime.getTime() + 4 * 60 * 60 * 1000);

    const pricing = await calculateBookingFee({
      locationId,
      vehicleType,
      startTime: entryTime,
      endTime: expectedExit,
      slotHourlyRatePaise: slot.hourlyRatePaise,
      isVisitor
    });

    // Check active subscription for this plate & location
    const activeSub = await Subscription.findOne({
      registrationNumber: plate,
      locationId,
      status: "ACTIVE",
      startDate: { $lte: entryTime },
      endDate: { $gte: entryTime }
    });

    const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

    let linkedBooking = null;
    if (bookingId) {
      linkedBooking = await Booking.findById(bookingId);
      if (linkedBooking) {
        linkedBooking.status = "CHECKED_IN";
        await linkedBooking.save();
      }
    }

    const session = await ParkingSession.create({
      ticketNumber,
      locationId,
      slotId: slot._id,
      vehicleId: vehicle?._id,
      userId: linkedBooking?.userId ?? vehicle?.ownerId,
      bookingId: linkedBooking?._id,
      subscriptionId: activeSub?._id,
      registrationNumber: plate,
      vehicleType,
      isVisitor,
      entryTime,
      expectedExitTime: linkedBooking?.endTime ?? expectedExit,
      entryGate,
      entryGuardId: req.user!._id,
      entryPhotoUrl: req.file ? `/uploads/${req.file.filename}` : undefined,
      status: "ACTIVE",
      pricingSnapshot: {
        hourlyRatePaise: pricing.hourlyRatePaise,
        graceMinutes: pricing.graceMinutes,
        freeMinutes: pricing.freeMinutes,
        overtimeRatePaise: pricing.overtimeRatePaise,
        dailyCapPaise: pricing.dailyCapPaise,
        taxPercent: pricing.taxPercent,
        appliedRuleId: pricing.appliedRuleId,
        appliedRuleName: pricing.appliedRuleName
      },
      paymentStatus: activeSub ? "SUBSCRIPTION_COVERED" : "PENDING"
    });

    slot.currentSessionId = session._id;
    slot.currentBookingId = linkedBooking?._id;
    await slot.save();

    const pass = await generateParkingPass({
      passType: "SESSION",
      locationId,
      slotId: slot._id,
      userId: session.userId,
      sessionId: session._id,
      registrationNumber: plate,
      validFrom: entryTime,
      expiresAt: session.expectedExitTime ?? expectedExit
    });
    session.passId = pass._id;
    await session.save();

    // Update guard shift metrics if active
    await GuardShift.updateOne(
      { guardId: req.user!._id, status: "ACTIVE" },
      { $inc: { entriesRecorded: 1 } }
    );

    emitSlotUpdate(locationId, { action: "OCCUPIED", slot, session });
    emitLocationEvent(locationId, "vehicle:entry", { session, slot });

    if (session.userId) {
      await createNotification({
        userId: session.userId,
        title: "Vehicle Checked In",
        message: `Vehicle ${plate} checked in at Slot ${slot.slotNumber} (Ticket ${ticketNumber}).`,
        category: "CHECK_IN",
        actionUrl: "/user/active-parking"
      });
    }

    return sendSuccess(res, { session, pass, slot }, 201, "Vehicle checked in successfully");
  } catch (err) {
    next(err);
  }
}

// POST /api/exit/preview (Calculate fee before final checkout)
export async function previewVehicleExit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const query: Record<string, unknown> = { status: { $in: ["ACTIVE", "OVERSTAYED"] } };
    if (req.query.sessionId) query._id = req.query.sessionId;
    else if (req.query.ticketNumber) query.ticketNumber = String(req.query.ticketNumber).toUpperCase().trim();
    else if (req.query.registrationNumber) query.registrationNumber = normalizePlateNumber(String(req.query.registrationNumber));
    else throw new AppError("Provide sessionId, ticketNumber, or registrationNumber", 400, "QUERY_REQUIRED");

    const session = await ParkingSession.findOne(query)
      .populate("locationId", "name code")
      .populate("slotId", "slotNumber category")
      .populate("userId", "fullName mobileNumber email");

    if (!session) throw new AppError("No active parking session found", 404, "SESSION_NOT_FOUND");
    if (
      req.user!.role === "SECURITY_GUARD" &&
      req.user!.assignedLocation?.toString() !== session.locationId._id.toString()
    ) {
      throw new AppError("Forbidden for unassigned location", 403, "LOCATION_SCOPE_DENIED");
    }

    const paidPayments = await Payment.find({ sessionId: session._id, status: "SUCCESS" });
    const bookingPayment = session.bookingId
      ? await Payment.findOne({ bookingId: session.bookingId, status: "SUCCESS" })
      : null;
    const prepaidPaise =
      paidPayments.reduce((sum, p) => sum + p.totalAmountPaise, 0) +
      (bookingPayment?.totalAmountPaise ?? 0);

    const calc = calculateSessionCheckoutFee({
      entryTime: session.entryTime,
      exitTime: new Date(),
      expectedExitTime: session.expectedExitTime,
      snapshot: session.pricingSnapshot,
      isSubscriptionCovered: session.paymentStatus === "SUBSCRIPTION_COVERED",
      prepaidPaise
    });

    return sendSuccess(res, { session, feeBreakdown: calc, prepaidPaise });
  } catch (err) {
    next(err);
  }
}

// POST /api/exit/check-out (Complete session, record payment if cash, release slot)
export async function handleVehicleExit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { sessionId, ticketNumber, registrationNumber, exitGate, paymentMethod, markCashPaid } =
      req.body;

    const query: Record<string, unknown> = {};
    if (sessionId) query._id = sessionId;
    else if (ticketNumber) query.ticketNumber = ticketNumber.toUpperCase().trim();
    else if (registrationNumber) query.registrationNumber = normalizePlateNumber(registrationNumber);
    else throw new AppError("Provide sessionId, ticketNumber, or registrationNumber", 400, "QUERY_REQUIRED");

    const session = await ParkingSession.findOne(query);
    if (!session) throw new AppError("Parking session not found", 404, "SESSION_NOT_FOUND");
    if (session.status === "COMPLETED") {
      throw new AppError("This parking session is already checked out", 409, "ALREADY_CHECKED_OUT");
    }
    if (
      req.user!.role === "SECURITY_GUARD" &&
      req.user!.assignedLocation?.toString() !== session.locationId.toString()
    ) {
      throw new AppError("Forbidden for unassigned location", 403, "LOCATION_SCOPE_DENIED");
    }

    const paidPayments = await Payment.find({ sessionId: session._id, status: "SUCCESS" });
    const bookingPayment = session.bookingId
      ? await Payment.findOne({ bookingId: session.bookingId, status: "SUCCESS" })
      : null;
    const prepaidPaise =
      paidPayments.reduce((sum, p) => sum + p.totalAmountPaise, 0) +
      (bookingPayment?.totalAmountPaise ?? 0);

    const exitTime = new Date();
    const calc = calculateSessionCheckoutFee({
      entryTime: session.entryTime,
      exitTime,
      expectedExitTime: session.expectedExitTime,
      snapshot: session.pricingSnapshot,
      isSubscriptionCovered: session.paymentStatus === "SUBSCRIPTION_COVERED",
      prepaidPaise
    });

    let payment = null;
    let invoice = null;

    if (calc.amountDuePaise > 0) {
      if (!markCashPaid) {
        throw new AppError(
          `Outstanding balance of ₹${(calc.amountDuePaise / 100).toFixed(2)} must be paid online or recorded as cash before checkout`,
          402,
          "PAYMENT_REQUIRED"
        );
      }
      if (
        req.user!.role === "SECURITY_GUARD" &&
        !req.user!.guardPermissions?.canRecordCash
      ) {
        throw new AppError("Guard does not have permission to collect cash", 403, "CASH_PERMISSION_DENIED");
      }

      payment = await Payment.create({
        transactionId: `TXN-CASH-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
        userId: session.userId,
        locationId: session.locationId,
        referenceType: "SESSION",
        sessionId: session._id,
        amountPaise: calc.subtotalPaise + calc.overtimePaise,
        taxPaise: calc.taxPaise,
        discountPaise: 0,
        totalAmountPaise: calc.amountDuePaise,
        paymentMethod: paymentMethod ?? "CASH",
        provider: "CASH",
        status: "SUCCESS",
        collectedByGuardId: req.user!._id,
        paidAt: exitTime
      });

      invoice = await createInvoiceForPayment(
        payment,
        `Parking Exit Settlement - ${session.registrationNumber} (${session.ticketNumber})`
      );
      session.paymentId = payment._id;
      session.paymentStatus = "PAID";
    } else if (session.paymentStatus !== "SUBSCRIPTION_COVERED") {
      session.paymentStatus = "PAID";
    }

    session.exitTime = exitTime;
    session.exitGate = exitGate;
    session.exitGuardId = req.user!._id;
    session.durationMinutes = calc.durationMinutes;
    session.calculatedSubtotalPaise = calc.subtotalPaise;
    session.overtimePaise = calc.overtimePaise;
    session.taxPaise = calc.taxPaise;
    session.totalAmountPaise = calc.totalPaise;
    session.status = "COMPLETED";
    await session.save();

    if (session.bookingId) {
      await Booking.updateOne({ _id: session.bookingId }, { $set: { status: "COMPLETED" } });
    }
    if (session.passId) {
      const { ParkingPass } = await import("../models/ParkingPass.js");
      await ParkingPass.updateOne(
        { _id: session.passId },
        { $set: { status: "USED", scannedAt: exitTime, scannedBy: req.user!._id } }
      );
    }

    const releasedSlot = await ParkingSlot.findByIdAndUpdate(
      session.slotId,
      {
        $set: { status: "AVAILABLE" },
        $unset: { currentSessionId: "", currentBookingId: "" }
      },
      { new: true }
    );

    await GuardShift.updateOne(
      { guardId: req.user!._id, status: "ACTIVE" },
      { $inc: { exitsRecorded: 1 } }
    );

    emitSlotUpdate(session.locationId.toString(), { action: "RELEASED", slot: releasedSlot });
    emitLocationEvent(session.locationId.toString(), "vehicle:exit", { session });

    if (session.userId) {
      await createNotification({
        userId: session.userId,
        title: "Vehicle Checked Out",
        message: `Vehicle ${session.registrationNumber} checked out. Duration: ${calc.durationMinutes} min. Total: ₹${(calc.totalPaise / 100).toFixed(2)}.`,
        category: "CHECK_OUT",
        actionUrl: "/user/history"
      });
    }

    return sendSuccess(res, { session, payment, invoice, slot: releasedSlot }, 200, "Vehicle checked out successfully");
  } catch (err) {
    next(err);
  }
}

export const entryRouter = Router();
entryRouter.use(authenticate, authorize("ADMIN", "SECURITY_GUARD"));
entryRouter.post("/check-in", imageUpload.single("photo"), validateBody(entrySchema), handleVehicleEntry);

export const exitRouter = Router();
exitRouter.use(authenticate, authorize("ADMIN", "SECURITY_GUARD"));
exitRouter.get("/preview", previewVehicleExit);
exitRouter.post("/check-out", validateBody(exitSchema), handleVehicleExit);

export default router;
