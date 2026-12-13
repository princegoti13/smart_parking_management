import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { ParkingFloor } from "../models/ParkingFloor.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, sendSuccess } from "../utils/response.js";

const router = Router();

const floorSchema = z.object({
  locationId: z.string().min(1),
  name: z.string().min(1).max(80),
  floorNumber: z.coerce.number().int(),
  description: z.string().optional(),
  isActive: z.boolean().default(true)
});

router.get("/", async (req, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.locationId) filter.locationId = req.query.locationId;
    const floors = await ParkingFloor.find(filter)
      .populate("locationId", "name code")
      .sort({ floorNumber: 1 });
    return sendSuccess(res, { floors });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validateBody(floorSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const floor = await ParkingFloor.create(req.body);
      return sendSuccess(res, { floor }, 201, "Parking floor created");
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateBody(floorSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const floor = await ParkingFloor.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!floor) throw new AppError("Floor not found", 404, "NOT_FOUND");
      return sendSuccess(res, { floor }, 200, "Parking floor updated");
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
      const floor = await ParkingFloor.findByIdAndUpdate(
        req.params.id,
        { $set: { isActive: false } },
        { new: true }
      );
      if (!floor) throw new AppError("Floor not found", 404, "NOT_FOUND");
      return sendSuccess(res, { floor }, 200, "Floor deactivated");
    } catch (err) {
      next(err);
    }
  }
);

export default router;
