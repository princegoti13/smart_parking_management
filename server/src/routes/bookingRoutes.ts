import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { Booking } from "../models/Booking.js";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { Coupon } from "../models/Coupon.js";
import { SystemSetting } from "../models/SystemSetting.js";
import { Vehicle } from "../models/Vehicle.js";
import { authenticate, authorize, enforceGuardLocationScope, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, parsePagination, sendSuccess } from "../utils/response.js";
import { normalizePlateNumber } from "../utils/plate.js";
import { calculateBookingFee } from "../services/pricingService.js";
import { generateParkingPass } from "../services/qrPassService.js";
import { createNotification } from "../services/notificationService.js";
import { emitLocationEvent, emitSlotUpdate } from "../sockets/socketService.js";

const router = Router();

const estimateSchema = z.object({
  locationId: z.string().min(1),
  slotId: z.string().optional(),
  vehicleType: z.enum(["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"]),
  startTime: z.string(),
  endTime: z.string(),
  couponCode: z.string().optional()
});

const createBookingSchema = z.object({
  locationId: z.string().min(1),
  slotId: z.string().min(1),
  vehicleId: z.string().optional(),
  registrationNumber: z.string().min(4).max(20),
  vehicleType: z.enum(["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"]),
  startTime: z.string(),
  endTime: z.string(),
  couponCode: z.string().optional(),
  userId: z.string().optional(),
  notes: z.string().optional()
});

router.use(authenticate);

// Estimate fee and check slot availability before confirming
router.post("/estimate", validateBody(estimateSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const start = new Date(req.body.startTime);
    const end = new Date(req.body.endTime);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      throw new AppError("Departure time must be after arrival time", 400, "INVALID_TIME_RANGE");
    }

    let slotHourlyRatePaise: number | undefined;
    if (req.body.slotId) {
      const slot = await ParkingSlot.findById(req.body.slotId);
      slotHourlyRatePaise = slot?.hourlyRatePaise;
    }

    const estimate = await calculateBookingFee({
      locationId: req.body.locationId,
      vehicleType: req.body.vehicleType,
      startTime: start,
      endTime: end,
      slotHourlyRatePaise,
      couponCode: req.body.couponCode
    });

    return sendSuccess(res, { estimate });
  } catch (err) {
    next(err);
  }
});

// List bookings (role-scoped)
router.get("/", enforceGuardLocationScope("locationId"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = {};

    if (req.user!.role === "USER") {
      filter.userId = req.user!._id;
    } else if (req.user!.role === "SECURITY_GUARD") {
      if (req.user!.assignedLocation) {
        filter.locationId = req.user!.assignedLocation;
      }
    } else if (req.query.locationId) {
      filter.locationId = req.query.locationId;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search), "i");
      filter.$or = [{ bookingCode: rx }, { registrationNumber: rx }];
    }

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate("userId", "fullName email mobileNumber")
        .populate("locationId", "name code address")
        .populate("slotId", "slotNumber category floorId zoneId")
        .populate("qrPassId", "passCode qrDataUrl status expiresAt")
        .sort({ startTime: -1 })
        .skip(skip)
        .limit(limit),
      Booking.countDocuments(filter)
    ]);

    return sendSuccess(res, { bookings }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

// Create booking with atomic overlap prevention
router.post("/", validateBody(createBookingSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const start = new Date(req.body.startTime);
    const end = new Date(req.body.endTime);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      throw new AppError("Invalid arrival or departure time", 400, "INVALID_TIME_RANGE");
    }

    const setting = await SystemSetting.findOne({ key: "GLOBAL" });
    const maxHours = setting?.maxReservationHours ?? 72;
    const advanceDays = setting?.advanceBookingDays ?? 30;
    const durationHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
    if (durationHours > maxHours) {
      throw new AppError(`Maximum reservation duration is ${maxHours} hours`, 400, "DURATION_EXCEEDED");
    }
    const maxStart = new Date(Date.now() + advanceDays * 24 * 60 * 60 * 1000);
    if (start > maxStart) {
      throw new AppError(`Bookings can only be made up to ${advanceDays} days in advance`, 400, "ADVANCE_LIMIT_EXCEEDED");
    }

    const plate = normalizePlateNumber(req.body.registrationNumber);
    const blockedVehicle = await Vehicle.findOne({
      registrationNumber: plate,
      registrationStatus: "BLOCKED",
      isActive: true
    });
    if (blockedVehicle) {
      throw new AppError("This vehicle is currently blocked from booking", 403, "VEHICLE_BLOCKED");
    }

    const slot = await ParkingSlot.findOne({
      _id: req.body.slotId,
      locationId: req.body.locationId,
      isActive: true
    });
    if (!slot) {
      throw new AppError("Selected parking slot does not exist at this location", 404, "SLOT_NOT_FOUND");
    }
    if (slot.status === "MAINTENANCE" || slot.status === "DISABLED") {
      throw new AppError(`Slot ${slot.slotNumber} is currently ${slot.status.toLowerCase()}`, 409, "SLOT_UNAVAILABLE");
    }
    if (!slot.compatibleVehicleTypes.includes(req.body.vehicleType)) {
      throw new AppError(
        `Slot ${slot.slotNumber} is not compatible with ${req.body.vehicleType}`,
        400,
        "INCOMPATIBLE_SLOT"
      );
    }

    // Atomic per-slot mutex lock to prevent simultaneous booking race conditions on standalone MongoDB
    const lockToken = uuidv4();
    const lockAcquired = await ParkingSlot.findOneAndUpdate(
      {
        _id: slot._id,
        $or: [
          { bookingLockId: { $exists: false } },
          { bookingLockId: null },
          { bookingLockExpiresAt: { $lt: new Date() } }
        ]
      },
      {
        $set: {
          bookingLockId: lockToken,
          bookingLockExpiresAt: new Date(Date.now() + 5000)
        }
      },
      { new: true }
    );
    if (!lockAcquired) {
      throw new AppError(
        "Simultaneous booking conflict detected. Please select another slot.",
        409,
        "CONCURRENT_BOOKING_CONFLICT"
      );
    }

    try {
      const overlapping = await Booking.findOne({
        slotId: slot._id,
        status: { $in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
        startTime: { $lt: end },
        endTime: { $gt: start }
      });
      if (overlapping) {
        throw new AppError(
          "This slot is already reserved for the selected time window",
          409,
          "SLOT_ALREADY_BOOKED"
        );
      }

      // If booking starts within 60 minutes, atomically reserve slot status
      const startsSoon = start.getTime() - Date.now() <= 60 * 60 * 1000;
      if (startsSoon) {
        const lockedSlot = await ParkingSlot.findOneAndUpdate(
          { _id: slot._id, status: "AVAILABLE" },
          { $set: { status: "RESERVED" } },
          { new: true }
        );
        if (!lockedSlot) {
          throw new AppError(
            "Slot was just occupied or reserved by another request",
            409,
            "CONCURRENT_RESERVATION_CONFLICT"
          );
        }
      }

      const targetUserId =
        req.user!.role === "ADMIN" && req.body.userId ? req.body.userId : req.user!._id;

      const fee = await calculateBookingFee({
        locationId: req.body.locationId,
        vehicleType: req.body.vehicleType,
        startTime: start,
        endTime: end,
        slotHourlyRatePaise: slot.hourlyRatePaise,
        couponCode: req.body.couponCode
      });

      if (fee.couponCode) {
        await Coupon.updateOne({ code: fee.couponCode }, { $inc: { usedCount: 1 } });
      }

      const requiresApproval = Boolean(setting?.bookingApprovalRequired && req.user!.role === "USER");
      const bookingCode = `BK-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

      const booking = await Booking.create({
        bookingCode,
        userId: targetUserId,
        locationId: req.body.locationId,
        slotId: slot._id,
        vehicleId: req.body.vehicleId,
        registrationNumber: plate,
        vehicleType: req.body.vehicleType,
        startTime: start,
        endTime: end,
        status: requiresApproval ? "PENDING" : "CONFIRMED",
        requiresApproval,
        isManualBooking: req.user!.role === "ADMIN",
        notes: req.body.notes,
        pricingSnapshot: {
          baseRatePaise: fee.hourlyRatePaise,
          hourlyRatePaise: fee.hourlyRatePaise,
          taxPercent: fee.taxPercent,
          discountPaise: fee.discountPaise,
          couponCode: fee.couponCode,
          estimatedSubtotalPaise: fee.baseSubtotalPaise,
          taxPaise: fee.taxPaise,
          totalPaise: fee.totalPaise,
          appliedRuleId: fee.appliedRuleId,
          appliedRuleName: fee.appliedRuleName
        }
      });

      const pass = await generateParkingPass({
        passType: "BOOKING",
        locationId: req.body.locationId,
        slotId: slot._id,
        userId: targetUserId,
        bookingId: booking._id,
        registrationNumber: plate,
        validFrom: start,
        expiresAt: end
      });

      booking.qrPassId = pass._id;
      await booking.save();

      if (startsSoon) {
        await ParkingSlot.updateOne({ _id: slot._id }, { $set: { currentBookingId: booking._id } });
        emitSlotUpdate(req.body.locationId, { action: "RESERVED", slotId: slot._id, bookingId: booking._id });
      }

      await createNotification({
        userId: targetUserId,
        title: requiresApproval ? "Booking Submitted for Approval" : "Parking Booking Confirmed",
        message: `Booking ${booking.bookingCode} for slot ${slot.slotNumber} (${plate}) is ${booking.status}.`,
        category: "BOOKING",
        actionUrl: "/user/bookings"
      });

      emitLocationEvent(req.body.locationId, "booking:created", { booking });

      return sendSuccess(res, { booking, pass }, 201, "Parking reservation created");
    } finally {
      await ParkingSlot.updateOne(
        { _id: slot._id, bookingLockId: lockToken },
        { $unset: { bookingLockId: "", bookingLockExpiresAt: "" } }
      );
    }
  } catch (err) {
    next(err);
  }
});

router.post("/:id/approve", authorize("ADMIN"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new AppError("Booking not found", 404, "NOT_FOUND");
    booking.status = "CONFIRMED";
    booking.approvedBy = req.user!._id;
    booking.approvedAt = new Date();
    await booking.save();

    await createNotification({
      userId: booking.userId,
      title: "Booking Approved",
      message: `Your booking ${booking.bookingCode} has been approved by Admin.`,
      category: "BOOKING"
    });

    return sendSuccess(res, { booking }, 200, "Booking approved");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cancel", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new AppError("Booking not found", 404, "NOT_FOUND");

    if (req.user!.role === "USER" && booking.userId.toString() !== req.user!._id.toString()) {
      throw new AppError("Cannot cancel another user's booking", 403, "FORBIDDEN");
    }
    if (["COMPLETED", "CANCELLED", "CHECKED_IN"].includes(booking.status)) {
      throw new AppError(`Booking in ${booking.status} state cannot be cancelled`, 400, "CANNOT_CANCEL");
    }

    booking.status = "CANCELLED";
    booking.cancelledBy = req.user!._id;
    booking.cancelledAt = new Date();
    booking.cancellationReason = req.body.reason || "Cancelled by user";
    if (booking.paymentStatus === "PAID") {
      booking.refundStatus = "PENDING";
    }
    await booking.save();

    // Release slot if reserved for this booking
    await ParkingSlot.updateOne(
      { _id: booking.slotId, currentBookingId: booking._id, status: "RESERVED" },
      { $set: { status: "AVAILABLE" }, $unset: { currentBookingId: "" } }
    );

    if (booking.qrPassId) {
      const { ParkingPass } = await import("../models/ParkingPass.js");
      await ParkingPass.updateOne({ _id: booking.qrPassId }, { $set: { status: "REVOKED" } });
    }

    emitSlotUpdate(booking.locationId.toString(), { action: "RELEASED", slotId: booking.slotId });
    emitLocationEvent(booking.locationId.toString(), "booking:cancelled", { bookingId: booking._id });

    await createNotification({
      userId: booking.userId,
      title: "Booking Cancelled",
      message: `Booking ${booking.bookingCode} has been cancelled.`,
      category: "BOOKING"
    });

    return sendSuccess(res, { booking }, 200, "Booking cancelled");
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/reschedule", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new AppError("Booking not found", 404, "NOT_FOUND");
    if (req.user!.role === "USER" && booking.userId.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }

    const start = new Date(req.body.startTime);
    const end = new Date(req.body.endTime);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      throw new AppError("Invalid time window", 400, "INVALID_TIME_RANGE");
    }

    const targetSlotId = req.body.slotId || booking.slotId;
    const overlap = await Booking.findOne({
      _id: { $ne: booking._id },
      slotId: targetSlotId,
      status: { $in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
      startTime: { $lt: end },
      endTime: { $gt: start }
    });
    if (overlap) {
      throw new AppError("Slot unavailable for the rescheduled time window", 409, "SLOT_UNAVAILABLE");
    }

    booking.slotId = targetSlotId;
    booking.startTime = start;
    booking.endTime = end;
    await booking.save();

    return sendSuccess(res, { booking }, 200, "Booking rescheduled");
  } catch (err) {
    next(err);
  }
});

export default router;
