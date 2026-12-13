import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { Complaint } from "../models/Complaint.js";
import { Incident } from "../models/Incident.js";
import { Vehicle } from "../models/Vehicle.js";
import { GuardShift } from "../models/GuardShift.js";
import { authenticate, authorize, enforceGuardLocationScope, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { imageUpload } from "../middleware/upload.js";
import { AppError, parsePagination, sendSuccess } from "../utils/response.js";
import { classifyComplaintText } from "../services/aiService.js";
import { createNotification } from "../services/notificationService.js";
import { emitAdminEvent, emitLocationEvent } from "../sockets/socketService.js";
import { normalizePlateNumber } from "../utils/plate.js";

const complaintSchema = z.object({
  locationId: z.string().optional(),
  slotId: z.string().optional(),
  category: z.enum([
    "UNAUTHORIZED_PARKING",
    "WRONG_PARKING_SLOT",
    "PARKING_PAYMENT_ISSUE",
    "VEHICLE_DAMAGE",
    "SECURITY_ISSUE",
    "PARKING_SLOT_UNAVAILABLE",
    "EV_CHARGING_ISSUE",
    "OTHER"
  ]),
  subject: z.string().min(3).max(150),
  description: z.string().min(5).max(2000)
});

const incidentSchema = z.object({
  locationId: z.string().min(1),
  slotId: z.string().optional(),
  registrationNumber: z.string().optional(),
  incidentType: z.enum([
    "UNAUTHORIZED_PARKING",
    "WRONG_SLOT",
    "VEHICLE_DAMAGE",
    "SECURITY_ALERT",
    "MAINTENANCE_NEEDED",
    "BLOCKED_VEHICLE_ATTEMPT",
    "EMERGENCY"
  ]),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM"),
  description: z.string().min(5).max(2000),
  notifyVehicleOwner: z.boolean().optional()
});

export const complaintRouter = Router();
complaintRouter.use(authenticate);

complaintRouter.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = {};
    if (req.user!.role === "USER") filter.userId = req.user!._id;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.priority) filter.priority = req.query.priority;
    if (req.query.category) filter.category = req.query.category;

    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .populate("userId", "fullName email mobileNumber flatNumber")
        .populate("locationId", "name code")
        .populate("slotId", "slotNumber")
        .populate("assignedTo", "fullName email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Complaint.countDocuments(filter)
    ]);

    return sendSuccess(res, { complaints }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

complaintRouter.post(
  "/",
  imageUpload.array("attachments", 3),
  validateBody(complaintSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      const attachments = files.map((f) => `/uploads/${f.filename}`);
      const aiSuggestion = classifyComplaintText(req.body.subject, req.body.description);

      const complaint = await Complaint.create({
        complaintCode: `CMP-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
        userId: req.user!._id,
        locationId: req.body.locationId || undefined,
        slotId: req.body.slotId || undefined,
        category: req.body.category,
        priority: aiSuggestion.suggestedPriority,
        subject: req.body.subject,
        description: req.body.description,
        attachments,
        aiSuggestedCategory: aiSuggestion.suggestedCategory,
        aiSuggestedPriority: aiSuggestion.suggestedPriority,
        aiSuggestedResolution: aiSuggestion.suggestedResolution
      });

      emitAdminEvent("complaint:created", { complaint });
      return sendSuccess(res, { complaint, aiSuggestion }, 201, "Complaint submitted");
    } catch (err) {
      next(err);
    }
  }
);

complaintRouter.post("/:id/respond", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError("Complaint not found", 404, "NOT_FOUND");
    if (req.user!.role === "USER" && complaint.userId.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }

    const message = String(req.body.message || "").trim();
    if (!message) throw new AppError("Message is required", 400, "MESSAGE_REQUIRED");

    complaint.responses.push({
      senderId: req.user!._id,
      senderRole: req.user!.role,
      message,
      createdAt: new Date()
    });
    if (req.user!.role === "ADMIN" && complaint.status === "OPEN") {
      complaint.status = "IN_PROGRESS";
    }
    await complaint.save();

    if (req.user!.role === "ADMIN") {
      await createNotification({
        userId: complaint.userId,
        title: `Complaint Update: ${complaint.complaintCode}`,
        message: `Admin responded: "${message.slice(0, 80)}"`,
        category: "COMPLAINT",
        actionUrl: "/user/complaints"
      });
    }

    return sendSuccess(res, { complaint }, 200, "Response added");
  } catch (err) {
    next(err);
  }
});

complaintRouter.patch(
  "/:id",
  authorize("ADMIN"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) throw new AppError("Complaint not found", 404, "NOT_FOUND");

      if (req.body.status) complaint.status = req.body.status;
      if (req.body.priority) complaint.priority = req.body.priority;
      if (req.body.category) complaint.category = req.body.category;
      if (req.body.assignedTo) complaint.assignedTo = req.body.assignedTo;
      if (req.body.resolutionNotes) complaint.resolutionNotes = req.body.resolutionNotes;
      if (req.body.status === "RESOLVED" || req.body.status === "CLOSED") {
        complaint.resolvedAt = new Date();
      }
      await complaint.save();

      await createNotification({
        userId: complaint.userId,
        title: `Complaint ${complaint.complaintCode} Updated`,
        message: `Status changed to ${complaint.status}.`,
        category: "COMPLAINT",
        actionUrl: "/user/complaints"
      });

      return sendSuccess(res, { complaint }, 200, "Complaint updated");
    } catch (err) {
      next(err);
    }
  }
);

complaintRouter.post("/:id/feedback", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) throw new AppError("Complaint not found", 404, "NOT_FOUND");
    if (complaint.userId.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    complaint.rating = Math.min(5, Math.max(1, Number(req.body.rating)));
    complaint.feedback = String(req.body.feedback || "");
    await complaint.save();
    return sendSuccess(res, { complaint }, 200, "Feedback recorded");
  } catch (err) {
    next(err);
  }
});

// Incidents Router
export const incidentRouter = Router();
incidentRouter.use(authenticate, authorize("ADMIN", "SECURITY_GUARD"));

incidentRouter.get("/", enforceGuardLocationScope("locationId"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === "SECURITY_GUARD" && req.user!.assignedLocation) {
      filter.locationId = req.user!.assignedLocation;
    } else if (req.query.locationId) {
      filter.locationId = req.query.locationId;
    }
    if (req.query.status) filter.status = req.query.status;

    const incidents = await Incident.find(filter)
      .populate("reportedById", "fullName employeeId role")
      .populate("locationId", "name code")
      .populate("slotId", "slotNumber")
      .sort({ createdAt: -1 })
      .limit(100);

    return sendSuccess(res, { incidents });
  } catch (err) {
    next(err);
  }
});

incidentRouter.post(
  "/",
  imageUpload.array("evidencePhotos", 3),
  validateBody(incidentSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (
        req.user!.role === "SECURITY_GUARD" &&
        req.user!.assignedLocation?.toString() !== req.body.locationId
      ) {
        throw new AppError("Forbidden for unassigned location", 403, "LOCATION_SCOPE_DENIED");
      }

      const files = (req.files as Express.Multer.File[]) || [];
      const evidencePhotos = files.map((f) => `/uploads/${f.filename}`);
      const plate = req.body.registrationNumber
        ? normalizePlateNumber(req.body.registrationNumber)
        : undefined;

      let notifiedOwnerId;
      if (plate && req.body.notifyVehicleOwner) {
        const vehicle = await Vehicle.findOne({ registrationNumber: plate, isActive: true });
        if (vehicle) {
          notifiedOwnerId = vehicle.ownerId;
          await createNotification({
            userId: vehicle.ownerId,
            title: "Parking Incident Notice",
            message: `Security reported ${req.body.incidentType.replace(/_/g, " ")} involving vehicle ${plate}.`,
            category: "INCIDENT"
          });
        }
      }

      const incident = await Incident.create({
        incidentCode: `INC-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
        reportedById: req.user!._id,
        locationId: req.body.locationId,
        slotId: req.body.slotId || undefined,
        registrationNumber: plate,
        incidentType: req.body.incidentType,
        severity: req.body.severity,
        description: req.body.description,
        evidencePhotos,
        notifiedOwnerId
      });

      await GuardShift.updateOne(
        { guardId: req.user!._id, status: "ACTIVE" },
        { $inc: { incidentsReported: 1 } }
      );

      emitAdminEvent("incident:created", { incident });
      emitLocationEvent(req.body.locationId, "incident:created", { incident });

      return sendSuccess(res, { incident }, 201, "Incident reported");
    } catch (err) {
      next(err);
    }
  }
);

incidentRouter.patch("/:id", authorize("ADMIN"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError("Incident not found", 404, "NOT_FOUND");
    if (req.body.status) incident.status = req.body.status;
    if (req.body.adminNotes) incident.adminNotes = req.body.adminNotes;
    if (req.body.status === "RESOLVED" || req.body.status === "DISMISSED") {
      incident.resolvedById = req.user!._id;
      incident.resolvedAt = new Date();
    }
    await incident.save();
    return sendSuccess(res, { incident }, 200, "Incident updated");
  } catch (err) {
    next(err);
  }
});
