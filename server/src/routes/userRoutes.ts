import { Router, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { User } from "../models/User.js";
import { Vehicle } from "../models/Vehicle.js";
import { Booking } from "../models/Booking.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { Payment } from "../models/Payment.js";
import { Complaint } from "../models/Complaint.js";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, parsePagination, sendSuccess } from "../utils/response.js";
import { recordAuditLog } from "../services/auditService.js";
import { sendEmail } from "../services/emailService.js";
import { env } from "../config/env.js";

const router = Router();

const createUserSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8),
  mobileNumber: z.string().min(10).max(15),
  role: z.enum(["USER", "ADMIN", "SECURITY_GUARD"]).default("USER"),
  address: z.string().optional(),
  flatNumber: z.string().optional(),
  wingOrBuilding: z.string().optional(),
  accountStatus: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional()
});

const updateUserSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  mobileNumber: z.string().min(10).max(15).optional(),
  address: z.string().optional(),
  flatNumber: z.string().optional(),
  wingOrBuilding: z.string().optional(),
  accountStatus: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
  accessibilityRequired: z.boolean().optional(),
  evPreferred: z.boolean().optional()
});

router.use(authenticate, authorize("ADMIN"));

router.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = { isDeleted: false };
    if (req.query.role) filter.role = req.query.role;
    if (req.query.status) filter.accountStatus = req.query.status;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search), "i");
      filter.$or = [
        { fullName: rx },
        { email: rx },
        { mobileNumber: rx },
        { flatNumber: rx }
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .populate("assignedLocation", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter)
    ]);

    return sendSuccess(res, { users }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", validateBody(createUserSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { email, password, ...rest } = req.body;
    const exists = await User.findOne({ email: email.toLowerCase(), isDeleted: false });
    if (exists) {
      throw new AppError("User with this email already exists", 409, "EMAIL_EXISTS");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      ...rest,
      email: email.toLowerCase(),
      passwordHash,
      isEmailVerified: true
    });

    await recordAuditLog({
      actorId: req.user!._id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email,
      action: "ADMIN_CREATED_USER",
      resourceType: "User",
      resourceId: user._id.toString(),
      details: { role: user.role, email: user.email },
      ipAddress: req.ip
    });

    return sendSuccess(res, { user }, 201, "User account created");
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await User.findOne({ _id: req.params.id, isDeleted: false }).populate(
      "assignedLocation",
      "name code"
    );
    if (!user) throw new AppError("User not found", 404, "NOT_FOUND");

    const [vehicles, bookings, sessions, payments, complaints, permanentSlots] = await Promise.all([
      Vehicle.find({ ownerId: user._id, isActive: true }),
      Booking.find({ userId: user._id }).populate("locationId slotId").sort({ createdAt: -1 }).limit(20),
      ParkingSession.find({ userId: user._id }).populate("locationId slotId").sort({ entryTime: -1 }).limit(20),
      Payment.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20),
      Complaint.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20),
      ParkingSlot.find({ assignedResidentId: user._id }).populate("locationId", "name")
    ]);

    return sendSuccess(res, {
      user,
      vehicles,
      bookings,
      sessions,
      payments,
      complaints,
      permanentSlots
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", validateBody(updateUserSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!user) throw new AppError("User not found", 404, "NOT_FOUND");

    await recordAuditLog({
      actorId: req.user!._id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email,
      action: "ADMIN_UPDATED_USER",
      resourceType: "User",
      resourceId: user._id.toString(),
      ipAddress: req.ip
    });

    return sendSuccess(res, { user }, 200, "User updated");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/reset-password", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await User.findOne({ _id: req.params.id, isDeleted: false });
    if (!user) throw new AppError("User not found", 404, "NOT_FOUND");

    const rawToken = crypto.randomBytes(32).toString("hex");
    user.passwordResetTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.passwordResetExpiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    user.refreshTokens = [];
    await user.save();

    await sendEmail({
      to: user.email,
      subject: "Admin Initiated Password Reset - ParkSmart AI",
      html: `<p>An administrator initiated a password reset for your account. Reset link: ${env.CLIENT_URL}/reset-password?token=${rawToken}</p>`
    });

    await recordAuditLog({
      actorId: req.user!._id,
      actorRole: req.user!.role,
      actorEmail: req.user!.email,
      action: "ADMIN_INITIATED_PASSWORD_RESET",
      resourceType: "User",
      resourceId: user._id.toString(),
      ipAddress: req.ip
    });

    return sendSuccess(res, { initiated: true }, 200, "Secure password reset link sent to user email");
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    if (req.params.id === req.user!._id.toString()) {
      throw new AppError("Cannot deactivate your own admin account", 400, "SELF_DEACTIVATE");
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { accountStatus: "INACTIVE", isDeleted: true, refreshTokens: [] } },
      { new: true }
    );
    if (!user) throw new AppError("User not found", 404, "NOT_FOUND");
    return sendSuccess(res, { user }, 200, "User deactivated");
  } catch (err) {
    next(err);
  }
});

export default router;
