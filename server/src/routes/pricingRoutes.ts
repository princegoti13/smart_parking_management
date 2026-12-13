import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { PricingRule } from "../models/PricingRule.js";
import { Coupon } from "../models/Coupon.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, sendSuccess } from "../utils/response.js";

const pricingSchema = z.object({
  name: z.string().min(2),
  locationId: z.string().optional(),
  vehicleType: z.enum(["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"]),
  isVisitorRule: z.boolean().default(false),
  hourlyRatePaise: z.coerce.number().int().min(0),
  dailyRatePaise: z.coerce.number().int().min(0),
  weeklyPassPaise: z.coerce.number().int().min(0),
  monthlyPassPaise: z.coerce.number().int().min(0),
  weekendMultiplier: z.coerce.number().min(0.5).max(5).default(1),
  holidayMultiplier: z.coerce.number().min(0.5).max(5).default(1.25),
  gracePeriodMinutes: z.coerce.number().int().min(0).default(15),
  freeDurationMinutes: z.coerce.number().int().min(0).default(0),
  overtimeHourlyRatePaise: z.coerce.number().int().min(0),
  lostPassChargePaise: z.coerce.number().int().min(0).default(20000),
  maxDailyCapPaise: z.coerce.number().int().min(0),
  taxPercent: z.coerce.number().min(0).max(50).default(18),
  holidays: z.array(z.string()).default([]),
  isActive: z.boolean().default(true)
});

const couponSchema = z.object({
  code: z.string().min(3).max(30),
  description: z.string().min(2),
  discountType: z.enum(["PERCENT", "FLAT_PAISE"]),
  discountValue: z.coerce.number().int().min(1),
  maxDiscountPaise: z.coerce.number().int().min(0).optional(),
  minOrderPaise: z.coerce.number().int().min(0).default(0),
  validFrom: z.string(),
  validUntil: z.string(),
  usageLimit: z.coerce.number().int().min(1).default(100),
  applicableLocations: z.array(z.string()).default([]),
  isActive: z.boolean().default(true)
});

export const pricingRouter = Router();

// Public GET so pricing page and users can view active tariffs
pricingRouter.get("/", async (req, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.locationId) filter.locationId = req.query.locationId;
    if (req.query.vehicleType) filter.vehicleType = req.query.vehicleType;
    if (req.query.includeInactive !== "true") filter.isActive = true;

    const rules = await PricingRule.find(filter)
      .populate("locationId", "name code")
      .sort({ createdAt: -1 });
    return sendSuccess(res, { rules });
  } catch (err) {
    next(err);
  }
});

pricingRouter.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validateBody(pricingSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rule = await PricingRule.create({
        ...req.body,
        locationId: req.body.locationId || undefined
      });
      return sendSuccess(res, { rule }, 201, "Pricing rule created");
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateBody(pricingSchema.partial()),
  async (req, res: Response, next: NextFunction) => {
    try {
      const rule = await PricingRule.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!rule) throw new AppError("Pricing rule not found", 404, "NOT_FOUND");
      return sendSuccess(res, { rule }, 200, "Pricing rule updated");
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.delete(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  async (req, res: Response, next: NextFunction) => {
    try {
      const rule = await PricingRule.findByIdAndUpdate(
        req.params.id,
        { $set: { isActive: false } },
        { new: true }
      );
      if (!rule) throw new AppError("Pricing rule not found", 404, "NOT_FOUND");
      return sendSuccess(res, { rule }, 200, "Pricing rule deactivated");
    } catch (err) {
      next(err);
    }
  }
);

export const couponRouter = Router();
couponRouter.use(authenticate);

couponRouter.get("/", async (_req, res: Response, next: NextFunction) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    return sendSuccess(res, { coupons });
  } catch (err) {
    next(err);
  }
});

couponRouter.post(
  "/",
  authorize("ADMIN"),
  validateBody(couponSchema),
  async (req, res: Response, next: NextFunction) => {
    try {
      const coupon = await Coupon.create({
        ...req.body,
        validFrom: new Date(req.body.validFrom),
        validUntil: new Date(req.body.validUntil)
      });
      return sendSuccess(res, { coupon }, 201, "Discount coupon created");
    } catch (err) {
      next(err);
    }
  }
);

couponRouter.post("/validate", async (req, res: Response, next: NextFunction) => {
  try {
    const { code, orderPaise, locationId } = req.body as {
      code: string;
      orderPaise: number;
      locationId?: string;
    };
    const coupon = await Coupon.findOne({
      code: String(code || "").toUpperCase().trim(),
      isActive: true,
      validFrom: { $lte: new Date() },
      validUntil: { $gte: new Date() }
    });
    if (!coupon || coupon.usedCount >= coupon.usageLimit) {
      throw new AppError("Coupon is invalid or expired", 400, "INVALID_COUPON");
    }
    if (orderPaise < coupon.minOrderPaise) {
      throw new AppError("Order amount does not meet minimum requirement", 400, "MIN_ORDER_NOT_MET");
    }
    if (
      locationId &&
      coupon.applicableLocations.length > 0 &&
      !coupon.applicableLocations.some((id) => id.toString() === locationId)
    ) {
      throw new AppError("Coupon is not valid at this location", 400, "LOCATION_NOT_ELIGIBLE");
    }
    return sendSuccess(res, { valid: true, coupon });
  } catch (err) {
    next(err);
  }
});

couponRouter.patch(
  "/:id",
  authorize("ADMIN"),
  async (req, res: Response, next: NextFunction) => {
    try {
      const coupon = await Coupon.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true }
      );
      if (!coupon) throw new AppError("Coupon not found", 404, "NOT_FOUND");
      return sendSuccess(res, { coupon }, 200, "Coupon updated");
    } catch (err) {
      next(err);
    }
  }
);
