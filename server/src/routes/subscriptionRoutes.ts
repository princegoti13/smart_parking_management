import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { Subscription } from "../models/Subscription.js";
import { Vehicle } from "../models/Vehicle.js";
import { authenticate, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, sendSuccess } from "../utils/response.js";
import { findApplicablePricingRule } from "../services/pricingService.js";
import { generateParkingPass } from "../services/qrPassService.js";

const router = Router();
router.use(authenticate);

const subscriptionSchema = z.object({
  locationId: z.string().min(1),
  vehicleId: z.string().min(1),
  planType: z.enum(["DAILY", "WEEKLY", "MONTHLY", "RESIDENT_PERMANENT"]),
  autoRenew: z.boolean().default(false),
  assignedSlotId: z.string().optional(),
  userId: z.string().optional()
});

router.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === "USER") filter.userId = req.user!._id;
    else if (req.query.locationId) filter.locationId = req.query.locationId;
    if (req.query.status) filter.status = req.query.status;

    const subscriptions = await Subscription.find(filter)
      .populate("userId", "fullName email mobileNumber")
      .populate("locationId", "name code")
      .populate("vehicleId", "registrationNumber brand vehicleModel vehicleType")
      .populate("assignedSlotId", "slotNumber")
      .sort({ createdAt: -1 });

    return sendSuccess(res, { subscriptions });
  } catch (err) {
    next(err);
  }
});

router.post("/", validateBody(subscriptionSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const vehicle = await Vehicle.findById(req.body.vehicleId);
    if (!vehicle) throw new AppError("Vehicle not found", 404, "VEHICLE_NOT_FOUND");
    if (req.user!.role === "USER" && vehicle.ownerId.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }

    const rule = await findApplicablePricingRule(req.body.locationId, vehicle.vehicleType);
    const startDate = new Date();
    let days = 30;
    let amountPaise = rule?.monthlyPassPaise ?? 150000;

    if (req.body.planType === "DAILY") {
      days = 1;
      amountPaise = rule?.dailyRatePaise ?? 15000;
    } else if (req.body.planType === "WEEKLY") {
      days = 7;
      amountPaise = rule?.weeklyPassPaise ?? 60000;
    } else if (req.body.planType === "RESIDENT_PERMANENT") {
      days = 365;
      amountPaise = (rule?.monthlyPassPaise ?? 150000) * 10;
    }

    const endDate = new Date(startDate.getTime() + days * 24 * 60 * 60 * 1000);
    const targetUserId =
      req.user!.role === "ADMIN" && req.body.userId ? req.body.userId : req.user!._id;

    const subscription = await Subscription.create({
      subscriptionCode: `SUB-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
      userId: targetUserId,
      locationId: req.body.locationId,
      vehicleId: vehicle._id,
      registrationNumber: vehicle.registrationNumber,
      vehicleType: vehicle.vehicleType,
      assignedSlotId: req.body.assignedSlotId || vehicle.assignedSlotId,
      planType: req.body.planType,
      amountPaise,
      startDate,
      endDate,
      status: req.user!.role === "ADMIN" ? "ACTIVE" : "PENDING_PAYMENT",
      autoRenew: req.body.autoRenew
    });

    const pass = await generateParkingPass({
      passType: "SUBSCRIPTION",
      locationId: req.body.locationId,
      slotId: subscription.assignedSlotId,
      userId: targetUserId,
      subscriptionId: subscription._id,
      registrationNumber: vehicle.registrationNumber,
      validFrom: startDate,
      expiresAt: endDate
    });

    return sendSuccess(res, { subscription, pass }, 201, "Subscription created");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/renew", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const sub = await Subscription.findById(req.params.id);
    if (!sub) throw new AppError("Subscription not found", 404, "NOT_FOUND");
    if (req.user!.role === "USER" && sub.userId.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }

    const days = sub.planType === "DAILY" ? 1 : sub.planType === "WEEKLY" ? 7 : sub.planType === "MONTHLY" ? 30 : 365;
    const base = sub.endDate > new Date() ? sub.endDate : new Date();
    sub.endDate = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
    sub.status = req.user!.role === "ADMIN" ? "ACTIVE" : "PENDING_PAYMENT";
    sub.reminderSent = false;
    await sub.save();

    return sendSuccess(res, { subscription: sub }, 200, "Subscription renewal initiated");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cancel", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const sub = await Subscription.findById(req.params.id);
    if (!sub) throw new AppError("Subscription not found", 404, "NOT_FOUND");
    if (req.user!.role === "USER" && sub.userId.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    sub.status = "CANCELLED";
    await sub.save();
    return sendSuccess(res, { subscription: sub }, 200, "Subscription cancelled");
  } catch (err) {
    next(err);
  }
});

export default router;
