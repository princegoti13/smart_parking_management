import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { ParkingZone } from "../models/ParkingZone.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, sendSuccess } from "../utils/response.js";

const router = Router();

const zoneSchema = z.object({
  locationId: z.string().min(1),
  floorId: z.string().min(1),
  name: z.string().min(1).max(80),
  code: z.string().min(1).max(20),
  description: z.string().optional(),
  nearestGate: z.string().default("Gate A"),
  distanceScore: z.coerce.number().min(1).max(100).default(10),
  isActive: z.boolean().default(true)
});

router.get("/", async (req, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.locationId) filter.locationId = req.query.locationId;
    if (req.query.floorId) filter.floorId = req.query.floorId;
    const zones = await ParkingZone.find(filter)
      .populate("locationId", "name code")
      .populate("floorId", "name floorNumber")
      .sort({ code: 1 });
    return sendSuccess(res, { zones });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validateBody(zoneSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const zone = await ParkingZone.create(req.body);
      return sendSuccess(res, { zone }, 201, "Parking zone created");
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateBody(zoneSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const zone = await ParkingZone.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!zone) throw new AppError("Zone not found", 404, "NOT_FOUND");
      return sendSuccess(res, { zone }, 200, "Parking zone updated");
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  async (req, res: Response, next: NextFunction) => {
    try {
      const zone = await ParkingZone.findByIdAndUpdate(
        req.params.id,
        { $set: { isActive: false } },
        { new: true }
      );
      if (!zone) throw new AppError("Zone not found", 404, "NOT_FOUND");
      return sendSuccess(res, { zone }, 200, "Zone deactivated");
    } catch (err) {
      next(err);
    }
  }
);

export default router;
