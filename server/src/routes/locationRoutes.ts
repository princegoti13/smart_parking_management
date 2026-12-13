import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { ParkingLocation } from "../models/ParkingLocation.js";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { ParkingFloor } from "../models/ParkingFloor.js";
import { ParkingZone } from "../models/ParkingZone.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { imageUpload } from "../middleware/upload.js";
import { AppError, sendSuccess } from "../utils/response.js";
import { recordAuditLog } from "../services/auditService.js";

const router = Router();

const locationSchema = z.object({
  name: z.string().min(2).max(150),
  code: z.string().min(2).max(20),
  facilityType: z
    .enum([
      "RESIDENTIAL_SOCIETY",
      "SHOPPING_MALL",
      "HOSPITAL",
      "COLLEGE",
      "OFFICE",
      "COMMERCIAL_BUILDING"
    ])
    .default("COMMERCIAL_BUILDING"),
  address: z.string().min(4),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().min(4).max(10),
  openingTime: z.string().default("06:00"),
  closingTime: z.string().default("23:00"),
  is24Hours: z.boolean().default(true),
  rules: z.array(z.string()).default([]),
  totalCapacity: z.coerce.number().int().min(1),
  entryGates: z.array(z.string()).default(["Gate A"]),
  exitGates: z.array(z.string()).default(["Gate B"]),
  hasEvCharging: z.boolean().default(false),
  hasAccessibleParking: z.boolean().default(true),
  isActive: z.boolean().default(true)
});

// Public endpoint: browse active parking locations with live slot counts
router.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = { isDeleted: false };
    if (req.query.includeInactive !== "true") {
      filter.isActive = true;
    }
    if (req.query.city) filter.city = new RegExp(String(req.query.city), "i");
    if (req.query.facilityType) filter.facilityType = req.query.facilityType;
    if (req.query.hasEvCharging === "true") filter.hasEvCharging = true;
    if (req.query.hasAccessibleParking === "true") filter.hasAccessibleParking = true;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search), "i");
      filter.$or = [{ name: rx }, { address: rx }, { city: rx }, { code: rx }];
    }

    const locations = await ParkingLocation.find(filter).sort({ createdAt: -1 });
    const slotStats = await ParkingSlot.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: { locationId: "$locationId", status: "$status" },
          count: { $sum: 1 }
        }
      }
    ]);

    const statsMap = new Map<string, Record<string, number>>();
    for (const row of slotStats) {
      const locId = row._id.locationId.toString();
      const entry = statsMap.get(locId) || {
        total: 0,
        AVAILABLE: 0,
        OCCUPIED: 0,
        RESERVED: 0,
        MAINTENANCE: 0,
        DISABLED: 0
      };
      entry[row._id.status] = row.count;
      entry.total += row.count;
      statsMap.set(locId, entry);
    }

    const enriched = locations.map((loc) => ({
      ...loc.toObject(),
      slotSummary: statsMap.get(loc._id.toString()) || {
        total: 0,
        AVAILABLE: 0,
        OCCUPIED: 0,
        RESERVED: 0,
        MAINTENANCE: 0,
        DISABLED: 0
      }
    }));

    return sendSuccess(res, { locations: enriched });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res: Response, next: NextFunction) => {
  try {
    const location = await ParkingLocation.findOne({ _id: req.params.id, isDeleted: false });
    if (!location) throw new AppError("Parking location not found", 404, "NOT_FOUND");

    const [floors, zones, slots] = await Promise.all([
      ParkingFloor.find({ locationId: location._id, isActive: true }).sort({ floorNumber: 1 }),
      ParkingZone.find({ locationId: location._id, isActive: true }).sort({ code: 1 }),
      ParkingSlot.find({ locationId: location._id, isActive: true }).sort({ slotNumber: 1 })
    ]);

    return sendSuccess(res, { location, floors, zones, slots });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validateBody(locationSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const location = await ParkingLocation.create(req.body);
      await recordAuditLog({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email,
        action: "CREATE_LOCATION",
        resourceType: "ParkingLocation",
        resourceId: location._id.toString(),
        ipAddress: req.ip
      });
      return sendSuccess(res, { location }, 201, "Parking location created");
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateBody(locationSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const location = await ParkingLocation.findOneAndUpdate(
        { _id: req.params.id, isDeleted: false },
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!location) throw new AppError("Parking location not found", 404, "NOT_FOUND");
      return sendSuccess(res, { location }, 200, "Parking location updated");
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/:id/photos",
  authenticate,
  authorize("ADMIN"),
  imageUpload.single("photo"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.file) throw new AppError("Photo file is required", 400, "FILE_REQUIRED");
      const photoUrl = `/uploads/${req.file.filename}`;
      const location = await ParkingLocation.findByIdAndUpdate(
        req.params.id,
        { $push: { photos: photoUrl } },
        { new: true }
      );
      if (!location) throw new AppError("Parking location not found", 404, "NOT_FOUND");
      return sendSuccess(res, { location, photoUrl }, 200, "Location photo uploaded");
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const occupied = await ParkingSlot.countDocuments({
        locationId: req.params.id,
        status: { $in: ["OCCUPIED", "RESERVED"] },
        isActive: true
      });
      if (occupied > 0) {
        throw new AppError(
          "Cannot deactivate location with occupied or reserved slots. Release slots first.",
          409,
          "LOCATION_IN_USE"
        );
      }
      const location = await ParkingLocation.findByIdAndUpdate(
        req.params.id,
        { $set: { isActive: false, isDeleted: true } },
        { new: true }
      );
      if (!location) throw new AppError("Parking location not found", 404, "NOT_FOUND");
      return sendSuccess(res, { location }, 200, "Parking location safely deactivated");
    } catch (err) {
      next(err);
    }
  }
);

export default router;
