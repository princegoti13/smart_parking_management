import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { Visitor } from "../models/Visitor.js";
import { User } from "../models/User.js";
import { authenticate, enforceGuardLocationScope, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, parsePagination, sendSuccess } from "../utils/response.js";
import { normalizePlateNumber } from "../utils/plate.js";
import { generateParkingPass } from "../services/qrPassService.js";
import { createNotification } from "../services/notificationService.js";

const router = Router();

const visitorSchema = z.object({
  visitorName: z.string().min(2).max(120),
  mobileNumber: z.string().min(10).max(15),
  registrationNumber: z.string().min(4).max(20),
  vehicleType: z.enum(["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"]),
  locationId: z.string().min(1),
  slotId: z.string().optional(),
  visitingFlatOrOffice: z.string().min(1),
  purpose: z.string().min(2),
  expectedArrivalTime: z.string().optional(),
  expectedExitTime: z.string(),
  requireHostApproval: z.boolean().optional()
});

router.use(authenticate);

router.get("/", enforceGuardLocationScope("locationId"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = {};

    if (req.user!.role === "USER") {
      filter.$or = [{ hostUserId: req.user!._id }, { createdByUserId: req.user!._id }];
    } else if (req.user!.role === "SECURITY_GUARD") {
      if (req.user!.assignedLocation) filter.locationId = req.user!.assignedLocation;
    } else if (req.query.locationId) {
      filter.locationId = req.query.locationId;
    }

    if (req.query.approvalStatus) filter.approvalStatus = req.query.approvalStatus;

    const [visitors, total] = await Promise.all([
      Visitor.find(filter)
        .populate("locationId", "name code")
        .populate("slotId", "slotNumber")
        .populate("hostUserId", "fullName flatNumber mobileNumber")
        .populate("passId", "passCode qrDataUrl status expiresAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Visitor.countDocuments(filter)
    ]);

    return sendSuccess(res, { visitors }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", validateBody(visitorSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const plate = normalizePlateNumber(req.body.registrationNumber);
    const arrival = req.body.expectedArrivalTime
      ? new Date(req.body.expectedArrivalTime)
      : new Date();
    const expectedExit = new Date(req.body.expectedExitTime);
    if (isNaN(expectedExit.getTime()) || expectedExit <= arrival) {
      throw new AppError("Expected exit time must be after arrival time", 400, "INVALID_TIME_RANGE");
    }

    let hostUserId = req.user!.role === "USER" ? req.user!._id : undefined;
    if (!hostUserId && req.body.visitingFlatOrOffice) {
      const resident = await User.findOne({
        flatNumber: req.body.visitingFlatOrOffice,
        role: "USER",
        isDeleted: false
      });
      if (resident) hostUserId = resident._id;
    }

    const approvalStatus =
      req.body.requireHostApproval && hostUserId && req.user!.role === "SECURITY_GUARD"
        ? "PENDING_APPROVAL"
        : "APPROVED";

    const visitor = await Visitor.create({
      visitorName: req.body.visitorName,
      mobileNumber: req.body.mobileNumber,
      registrationNumber: plate,
      vehicleType: req.body.vehicleType,
      locationId: req.body.locationId,
      slotId: req.body.slotId,
      hostUserId,
      visitingFlatOrOffice: req.body.visitingFlatOrOffice,
      purpose: req.body.purpose,
      expectedArrivalTime: arrival,
      expectedExitTime: expectedExit,
      approvalStatus,
      createdByRole: req.user!.role,
      createdByUserId: req.user!._id
    });

    const pass = await generateParkingPass({
      passType: req.user!.role === "USER" ? "GUEST" : "VISITOR",
      locationId: req.body.locationId,
      slotId: req.body.slotId,
      userId: hostUserId,
      visitorId: visitor._id,
      registrationNumber: plate,
      validFrom: arrival,
      expiresAt: expectedExit
    });

    visitor.passId = pass._id;
    await visitor.save();

    if (hostUserId && req.user!.role !== "USER") {
      await createNotification({
        userId: hostUserId,
        title: "Guest / Visitor Vehicle Registered",
        message: `${visitor.visitorName} (${plate}) registered for ${visitor.visitingFlatOrOffice}.`,
        category: "VISITOR",
        actionUrl: "/user/guest-parking"
      });
    }

    return sendSuccess(res, { visitor, pass }, 201, "Visitor parking pass created");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/approve", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const visitor = await Visitor.findById(req.params.id);
    if (!visitor) throw new AppError("Visitor record not found", 404, "NOT_FOUND");
    if (
      req.user!.role === "USER" &&
      visitor.hostUserId?.toString() !== req.user!._id.toString()
    ) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    visitor.approvalStatus = req.body.approved === false ? "REJECTED" : "APPROVED";
    await visitor.save();
    return sendSuccess(res, { visitor }, 200, `Visitor request ${visitor.approvalStatus}`);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cancel", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const visitor = await Visitor.findById(req.params.id);
    if (!visitor) throw new AppError("Visitor record not found", 404, "NOT_FOUND");
    if (
      req.user!.role === "USER" &&
      visitor.createdByUserId.toString() !== req.user!._id.toString() &&
      visitor.hostUserId?.toString() !== req.user!._id.toString()
    ) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    visitor.approvalStatus = "CANCELLED";
    await visitor.save();
    if (visitor.passId) {
      const { ParkingPass } = await import("../models/ParkingPass.js");
      await ParkingPass.updateOne({ _id: visitor.passId }, { $set: { status: "REVOKED" } });
    }
    return sendSuccess(res, { visitor }, 200, "Guest pass cancelled");
  } catch (err) {
    next(err);
  }
});

export default router;
