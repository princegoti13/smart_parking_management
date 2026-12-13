import { Router, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { User } from "../models/User.js";
import { GuardShift } from "../models/GuardShift.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { Incident } from "../models/Incident.js";
import { AuditLog } from "../models/AuditLog.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, parsePagination, sendSuccess } from "../utils/response.js";
import { recordAuditLog } from "../services/auditService.js";

const router = Router();

const createGuardSchema = z.object({
  employeeId: z.string().min(2).max(40),
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8),
  mobileNumber: z.string().min(10).max(15),
  assignedLocation: z.string().min(1),
  assignedGate: z.string().min(1),
  shiftStartTime: z.string().default("08:00"),
  shiftEndTime: z.string().default("20:00"),
  guardPermissions: z
    .object({
      canOverrideSlot: z.boolean(),
      canRecordCash: z.boolean(),
      canManageVisitors: z.boolean(),
      canReportIncidents: z.boolean()
    })
    .partial()
    .optional()
});

const updateGuardSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  mobileNumber: z.string().min(10).max(15).optional(),
  assignedLocation: z.string().optional(),
  assignedGate: z.string().optional(),
  shiftStartTime: z.string().optional(),
  shiftEndTime: z.string().optional(),
  accountStatus: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
  guardPermissions: z
    .object({
      canOverrideSlot: z.boolean(),
      canRecordCash: z.boolean(),
      canManageVisitors: z.boolean(),
      canReportIncidents: z.boolean()
    })
    .partial()
    .optional()
});

const createShiftSchema = z.object({
  guardId: z.string().min(1),
  locationId: z.string().min(1),
  gate: z.string().min(1),
  shiftDate: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  notes: z.string().optional(),
  tasks: z.array(z.object({ title: z.string().min(1) })).optional()
});

router.use(authenticate);

// Shifts for current guard or all shifts for admin
router.get("/shifts", authorize("ADMIN", "SECURITY_GUARD"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === "SECURITY_GUARD") {
      filter.guardId = req.user!._id;
    } else if (req.query.guardId) {
      filter.guardId = req.query.guardId;
    }
    if (req.query.locationId) filter.locationId = req.query.locationId;
    if (req.query.status) filter.status = req.query.status;

    const shifts = await GuardShift.find(filter)
      .populate("guardId", "fullName employeeId email mobileNumber")
      .populate("locationId", "name code")
      .sort({ shiftDate: -1 })
      .limit(100);

    return sendSuccess(res, { shifts });
  } catch (err) {
    next(err);
  }
});

router.post("/shifts", authorize("ADMIN"), validateBody(createShiftSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const shift = await GuardShift.create({
      ...req.body,
      shiftDate: new Date(req.body.shiftDate),
      tasks: (req.body.tasks ?? []).map((t: { title: string }) => ({ title: t.title, completed: false }))
    });
    return sendSuccess(res, { shift }, 201, "Guard shift assigned");
  } catch (err) {
    next(err);
  }
});

router.patch("/shifts/:shiftId/status", authorize("ADMIN", "SECURITY_GUARD"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const shift = await GuardShift.findById(req.params.shiftId);
    if (!shift) throw new AppError("Shift not found", 404, "NOT_FOUND");
    if (req.user!.role === "SECURITY_GUARD" && shift.guardId.toString() !== req.user!._id.toString()) {
      throw new AppError("Cannot modify another guard's shift", 403, "FORBIDDEN");
    }
    if (req.body.status) shift.status = req.body.status;
    if (typeof req.body.taskIndex === "number" && shift.tasks[req.body.taskIndex]) {
      shift.tasks[req.body.taskIndex].completed = Boolean(req.body.completed);
      shift.tasks[req.body.taskIndex].completedAt = req.body.completed ? new Date() : undefined;
    }
    await shift.save();
    return sendSuccess(res, { shift }, 200, "Shift updated");
  } catch (err) {
    next(err);
  }
});

// Admin guard directory
router.get("/", authorize("ADMIN"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = { role: "SECURITY_GUARD", isDeleted: false };
    if (req.query.locationId) filter.assignedLocation = req.query.locationId;
    if (req.query.status) filter.accountStatus = req.query.status;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search), "i");
      filter.$or = [{ fullName: rx }, { email: rx }, { employeeId: rx }, { assignedGate: rx }];
    }

    const [guards, total] = await Promise.all([
      User.find(filter)
        .populate("assignedLocation", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter)
    ]);

    return sendSuccess(res, { guards }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", authorize("ADMIN"), validateBody(createGuardSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { email, password, ...rest } = req.body;
    const exists = await User.findOne({ email: email.toLowerCase(), isDeleted: false });
    if (exists) throw new AppError("Email already registered", 409, "EMAIL_EXISTS");

    const passwordHash = await bcrypt.hash(password, 10);
    const guard = await User.create({
      ...rest,
      email: email.toLowerCase(),
      passwordHash,
      role: "SECURITY_GUARD",
      isEmailVerified: true,
      accountStatus: "ACTIVE"
    });

    await recordAuditLog({
      actorId: req.user!._id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email,
      action: "ADMIN_CREATED_GUARD",
      resourceType: "User",
      resourceId: guard._id.toString(),
      details: { employeeId: guard.employeeId, assignedLocation: guard.assignedLocation },
      ipAddress: req.ip
    });

    return sendSuccess(res, { guard }, 201, "Security guard account created");
  } catch (err) {
    next(err);
  }
});

router.get("/:id", authorize("ADMIN"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const guard = await User.findOne({
      _id: req.params.id,
      role: "SECURITY_GUARD",
      isDeleted: false
    }).populate("assignedLocation", "name code address");
    if (!guard) throw new AppError("Security guard not found", 404, "NOT_FOUND");

    const [entries, exits, incidents, logs, shifts] = await Promise.all([
      ParkingSession.find({ entryGuardId: guard._id })
        .populate("locationId slotId")
        .sort({ entryTime: -1 })
        .limit(25),
      ParkingSession.find({ exitGuardId: guard._id })
        .populate("locationId slotId")
        .sort({ exitTime: -1 })
        .limit(25),
      Incident.find({ reportedById: guard._id }).sort({ createdAt: -1 }).limit(25),
      AuditLog.find({ actorId: guard._id }).sort({ createdAt: -1 }).limit(30),
      GuardShift.find({ guardId: guard._id }).sort({ shiftDate: -1 }).limit(20)
    ]);

    return sendSuccess(res, { guard, entries, exits, incidents, logs, shifts });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", authorize("ADMIN"), validateBody(updateGuardSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const guard = await User.findOneAndUpdate(
      { _id: req.params.id, role: "SECURITY_GUARD", isDeleted: false },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!guard) throw new AppError("Security guard not found", 404, "NOT_FOUND");
    return sendSuccess(res, { guard }, 200, "Security guard updated");
  } catch (err) {
    next(err);
  }
});

export default router;
