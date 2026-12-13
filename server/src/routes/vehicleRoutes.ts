import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { Vehicle } from "../models/Vehicle.js";
import { User } from "../models/User.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { imageUpload } from "../middleware/upload.js";
import { AppError, parsePagination, sendSuccess } from "../utils/response.js";
import { normalizePlateNumber } from "../utils/plate.js";
import { getDefaultVehiclePhotoUrl } from "../utils/vehicleMedia.js";

const router = Router();

const vehicleSchema = z.object({
  registrationNumber: z.string().min(4).max(20),
  vehicleType: z.enum(["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"]),
  brand: z.string().min(1).max(60),
  vehicleModel: z.string().min(1).max(60),
  color: z.string().min(1).max(40),
  ownerId: z.string().optional(),
  isDefault: z.boolean().optional()
});

router.use(authenticate);

router.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = { isActive: true };

    if (req.user!.role === "USER") {
      filter.ownerId = req.user!._id;
    } else if (req.query.ownerId) {
      filter.ownerId = req.query.ownerId;
    }

    if (req.query.vehicleType) filter.vehicleType = req.query.vehicleType;
    if (req.query.registrationStatus) filter.registrationStatus = req.query.registrationStatus;
    if (req.query.search) {
      const normalized = normalizePlateNumber(String(req.query.search));
      const rx = new RegExp(String(req.query.search), "i");
      filter.$or = [
        { registrationNumber: new RegExp(normalized || String(req.query.search), "i") },
        { brand: rx },
        { vehicleModel: rx }
      ];
    }

    const [vehicles, total] = await Promise.all([
      Vehicle.find(filter)
        .populate("ownerId", "fullName email mobileNumber flatNumber")
        .populate("assignedSlotId", "slotNumber locationId")
        .sort({ isDefault: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Vehicle.countDocuments(filter)
    ]);

    return sendSuccess(res, { vehicles }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", validateBody(vehicleSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const ownerId =
      req.user!.role === "ADMIN" && req.body.ownerId ? req.body.ownerId : req.user!._id;
    const normalizedPlate = normalizePlateNumber(req.body.registrationNumber);

    const existing = await Vehicle.findOne({ registrationNumber: normalizedPlate, isActive: true });
    if (existing) {
      throw new AppError("This vehicle registration number is already registered", 409, "DUPLICATE_VEHICLE");
    }

    if (req.body.isDefault) {
      await Vehicle.updateMany({ ownerId }, { $set: { isDefault: false } });
    }

    const vehicle = await Vehicle.create({
      ...req.body,
      ownerId,
      registrationNumber: normalizedPlate,
      photoUrl: req.body.photoUrl || getDefaultVehiclePhotoUrl(req.body.vehicleType)
    });

    if (req.body.isDefault) {
      await User.findByIdAndUpdate(ownerId, { $set: { defaultVehicle: vehicle._id } });
    }

    return sendSuccess(res, { vehicle }, 201, "Vehicle registered successfully");
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const vehicle = await Vehicle.findOne({ _id: req.params.id, isActive: true })
      .populate("ownerId", "fullName email mobileNumber flatNumber")
      .populate("assignedSlotId", "slotNumber locationId");
    if (!vehicle) throw new AppError("Vehicle not found", 404, "NOT_FOUND");

    if (req.user!.role === "USER" && vehicle.ownerId._id.toString() !== req.user!._id.toString()) {
      throw new AppError("Access denied to another user's vehicle", 403, "FORBIDDEN");
    }

    const history = await ParkingSession.find({ registrationNumber: vehicle.registrationNumber })
      .populate("locationId", "name")
      .populate("slotId", "slotNumber")
      .sort({ entryTime: -1 })
      .limit(20);

    return sendSuccess(res, { vehicle, history });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", validateBody(vehicleSchema.partial()), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const vehicle = await Vehicle.findOne({ _id: req.params.id, isActive: true });
    if (!vehicle) throw new AppError("Vehicle not found", 404, "NOT_FOUND");

    if (req.user!.role === "USER" && vehicle.ownerId.toString() !== req.user!._id.toString()) {
      throw new AppError("Cannot edit another user's vehicle", 403, "FORBIDDEN");
    }

    if (req.body.isDefault) {
      await Vehicle.updateMany({ ownerId: vehicle.ownerId }, { $set: { isDefault: false } });
      await User.findByIdAndUpdate(vehicle.ownerId, { $set: { defaultVehicle: vehicle._id } });
    }

    Object.assign(vehicle, req.body);
    await vehicle.save();

    return sendSuccess(res, { vehicle }, 200, "Vehicle updated");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/photo", imageUpload.single("photo"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.file) throw new AppError("Photo file required", 400, "FILE_REQUIRED");
    const vehicle = await Vehicle.findOne({ _id: req.params.id, isActive: true });
    if (!vehicle) throw new AppError("Vehicle not found", 404, "NOT_FOUND");
    if (req.user!.role === "USER" && vehicle.ownerId.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    vehicle.photoUrl = `/uploads/${req.file.filename}`;
    await vehicle.save();
    return sendSuccess(res, { vehicle }, 200, "Vehicle photo uploaded");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/status", authorize("ADMIN"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { registrationStatus, blockReason } = req.body as {
      registrationStatus: "AUTHORIZED" | "PENDING" | "BLOCKED";
      blockReason?: string;
    };
    const vehicle = await Vehicle.findByIdAndUpdate(
      req.params.id,
      { $set: { registrationStatus, blockReason } },
      { new: true }
    );
    if (!vehicle) throw new AppError("Vehicle not found", 404, "NOT_FOUND");
    return sendSuccess(res, { vehicle }, 200, `Vehicle marked ${registrationStatus}`);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const vehicle = await Vehicle.findOne({ _id: req.params.id, isActive: true });
    if (!vehicle) throw new AppError("Vehicle not found", 404, "NOT_FOUND");
    if (req.user!.role === "USER" && vehicle.ownerId.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    vehicle.isActive = false;
    await vehicle.save();
    return sendSuccess(res, { deleted: true }, 200, "Vehicle removed");
  } catch (err) {
    next(err);
  }
});

export default router;
