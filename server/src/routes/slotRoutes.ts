import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { Vehicle } from "../models/Vehicle.js";
import { authenticate, authorize, enforceGuardLocationScope, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, sendSuccess } from "../utils/response.js";
import { emitSlotUpdate } from "../sockets/socketService.js";
import { recordAuditLog } from "../services/auditService.js";

const router = Router();

const slotSchema = z.object({
  locationId: z.string().min(1),
  floorId: z.string().min(1),
  zoneId: z.string().min(1),
  slotNumber: z.string().min(1).max(30),
  status: z.enum(["AVAILABLE", "OCCUPIED", "RESERVED", "MAINTENANCE", "DISABLED"]).default("AVAILABLE"),
  category: z.enum([
    "TWO_WHEELER",
    "FOUR_WHEELER",
    "ELECTRIC_VEHICLE",
    "VISITOR",
    "ACCESSIBLE",
    "RESIDENT",
    "COMMERCIAL"
  ]),
  compatibleVehicleTypes: z
    .array(z.enum(["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"]))
    .min(1),
  hourlyRatePaise: z.coerce.number().int().min(0).optional(),
  hasEvCharger: z.boolean().default(false),
  isAccessible: z.boolean().default(false),
  distanceFromGateMeters: z.coerce.number().min(1).default(25),
  assignedResidentId: z.string().optional(),
  assignedVehicleId: z.string().optional(),
  maintenanceReason: z.string().optional()
});

const bulkSlotSchema = z.object({
  locationId: z.string().min(1),
  floorId: z.string().min(1),
  zoneId: z.string().min(1),
  prefix: z.string().min(1).max(10),
  startNumber: z.coerce.number().int().min(1),
  count: z.coerce.number().int().min(1).max(100),
  category: slotSchema.shape.category,
  compatibleVehicleTypes: slotSchema.shape.compatibleVehicleTypes,
  hourlyRatePaise: z.coerce.number().int().min(0).optional(),
  hasEvCharger: z.boolean().default(false),
  isAccessible: z.boolean().default(false)
});

router.get(
  "/",
  authenticate,
  enforceGuardLocationScope("locationId"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = { isActive: true };
      if (req.user?.role === "SECURITY_GUARD" && req.user.assignedLocation) {
        filter.locationId = req.user.assignedLocation;
      } else if (req.query.locationId) {
        filter.locationId = req.query.locationId;
      }
      if (req.query.floorId) filter.floorId = req.query.floorId;
      if (req.query.zoneId) filter.zoneId = req.query.zoneId;
      if (req.query.status) filter.status = req.query.status;
      if (req.query.category) filter.category = req.query.category;
      if (req.query.vehicleType) filter.compatibleVehicleTypes = req.query.vehicleType;
      if (req.query.hasEvCharger === "true") filter.hasEvCharger = true;
      if (req.query.isAccessible === "true") filter.isAccessible = true;

      const slots = await ParkingSlot.find(filter)
        .populate("locationId", "name code")
        .populate("floorId", "name floorNumber")
        .populate("zoneId", "name code nearestGate")
        .populate("assignedResidentId", "fullName flatNumber")
        .populate("currentSessionId", "ticketNumber registrationNumber vehicleType entryTime expectedExitTime")
        .populate("currentBookingId", "bookingCode registrationNumber vehicleType startTime endTime")
        .sort({ slotNumber: 1 });

      return sendSuccess(res, { slots });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validateBody(slotSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const slot = await ParkingSlot.create(req.body);
      emitSlotUpdate(slot.locationId.toString(), { action: "CREATED", slot });
      return sendSuccess(res, { slot }, 201, "Parking slot created");
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/bulk",
  authenticate,
  authorize("ADMIN"),
  validateBody(bulkSlotSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const {
        locationId,
        floorId,
        zoneId,
        prefix,
        startNumber,
        count,
        category,
        compatibleVehicleTypes,
        hourlyRatePaise,
        hasEvCharger,
        isAccessible
      } = req.body;

      const docs = Array.from({ length: count }, (_, idx) => {
        const num = startNumber + idx;
        return {
          locationId,
          floorId,
          zoneId,
          slotNumber: `${prefix.toUpperCase()}-${String(num).padStart(2, "0")}`,
          status: "AVAILABLE" as const,
          category,
          compatibleVehicleTypes,
          hourlyRatePaise,
          hasEvCharger,
          isAccessible,
          distanceFromGateMeters: 15 + idx * 3
        };
      });

      const created = await ParkingSlot.insertMany(docs, { ordered: false });
      emitSlotUpdate(locationId, { action: "BULK_CREATED", count: created.length });
      return sendSuccess(res, { createdCount: created.length, slots: created }, 201, `${created.length} slots created`);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateBody(slotSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const slot = await ParkingSlot.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true, runValidators: true }
      );
      if (!slot) throw new AppError("Parking slot not found", 404, "NOT_FOUND");
      emitSlotUpdate(slot.locationId.toString(), { action: "UPDATED", slot });
      return sendSuccess(res, { slot }, 200, "Parking slot updated");
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/:id/status",
  authenticate,
  authorize("ADMIN", "SECURITY_GUARD"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { status, maintenanceReason } = req.body as {
        status: "AVAILABLE" | "MAINTENANCE" | "DISABLED" | "RESERVED";
        maintenanceReason?: string;
      };
      if (!["AVAILABLE", "MAINTENANCE", "DISABLED", "RESERVED"].includes(status)) {
        throw new AppError("Invalid slot status transition", 400, "INVALID_STATUS");
      }

      const existing = await ParkingSlot.findById(req.params.id);
      if (!existing) throw new AppError("Parking slot not found", 404, "NOT_FOUND");

      if (
        req.user!.role === "SECURITY_GUARD" &&
        existing.locationId.toString() !== req.user!.assignedLocation?.toString()
      ) {
        throw new AppError("Forbidden for unassigned location", 403, "FORBIDDEN");
      }

      if (existing.status === "OCCUPIED" && status !== "AVAILABLE") {
        throw new AppError("Cannot block an occupied slot until vehicle checks out", 409, "SLOT_OCCUPIED");
      }

      existing.status = status;
      existing.maintenanceReason = status === "MAINTENANCE" ? maintenanceReason : undefined;
      if (status === "AVAILABLE") {
        existing.currentSessionId = undefined;
        existing.currentBookingId = undefined;
      }
      await existing.save();

      emitSlotUpdate(existing.locationId.toString(), { action: "STATUS_CHANGED", slot: existing });
      await recordAuditLog({
        actorId: req.user!._id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email,
        action: "SLOT_STATUS_CHANGED",
        resourceType: "ParkingSlot",
        resourceId: existing._id.toString(),
        details: { status, maintenanceReason },
        ipAddress: req.ip
      });

      return sendSuccess(res, { slot: existing }, 200, `Slot marked as ${status}`);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/:id/assign-resident",
  authenticate,
  authorize("ADMIN"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { residentId, vehicleId } = req.body as { residentId?: string; vehicleId?: string };
      const slot = await ParkingSlot.findByIdAndUpdate(
        req.params.id,
        {
          $set: {
            assignedResidentId: residentId || undefined,
            assignedVehicleId: vehicleId || undefined,
            category: residentId ? "RESIDENT" : "FOUR_WHEELER"
          }
        },
        { new: true }
      );
      if (!slot) throw new AppError("Parking slot not found", 404, "NOT_FOUND");
      if (vehicleId) {
        await Vehicle.findByIdAndUpdate(vehicleId, { $set: { assignedSlotId: slot._id } });
      }
      emitSlotUpdate(slot.locationId.toString(), { action: "RESIDENT_ASSIGNED", slot });
      return sendSuccess(res, { slot }, 200, "Resident permanent parking updated");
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
      const slot = await ParkingSlot.findById(req.params.id);
      if (!slot) throw new AppError("Slot not found", 404, "NOT_FOUND");
      if (slot.status === "OCCUPIED") {
        throw new AppError("Cannot deactivate an occupied slot", 409, "SLOT_OCCUPIED");
      }
      slot.isActive = false;
      slot.status = "DISABLED";
      await slot.save();
      emitSlotUpdate(slot.locationId.toString(), { action: "DEACTIVATED", slot });
      return sendSuccess(res, { slot }, 200, "Parking slot deactivated");
    } catch (err) {
      next(err);
    }
  }
);

export default router;
