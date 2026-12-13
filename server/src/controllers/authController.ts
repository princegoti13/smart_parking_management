import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { User, IUser } from "../models/User.js";
import { SystemSetting } from "../models/SystemSetting.js";
import { AppError, sendSuccess } from "../utils/response.js";
import {
  AuthenticatedRequest,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken
} from "../middleware/auth.js";
import { recordAuditLog } from "../services/auditService.js";
import { sendEmail } from "../services/emailService.js";
import { env } from "../config/env.js";

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  const isProd = env.NODE_ENV === "production";
  res.cookie("accessToken", accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    maxAge: 15 * 60 * 1000
  });
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/api/auth",
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function sanitizeUserResponse(user: IUser) {
  return {
    _id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    mobileNumber: user.mobileNumber,
    profilePhoto: user.profilePhoto,
    address: user.address,
    flatNumber: user.flatNumber,
    wingOrBuilding: user.wingOrBuilding,
    accountStatus: user.accountStatus,
    isEmailVerified: user.isEmailVerified,
    employeeId: user.employeeId,
    assignedLocation: user.assignedLocation,
    assignedGate: user.assignedGate,
    shiftStartTime: user.shiftStartTime,
    shiftEndTime: user.shiftEndTime,
    guardPermissions: user.guardPermissions,
    defaultVehicle: user.defaultVehicle,
    accessibilityRequired: user.accessibilityRequired,
    evPreferred: user.evPreferred,
    notificationPreferences: user.notificationPreferences,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt
  };
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const setting = await SystemSetting.findOne({ key: "GLOBAL" });
    if (setting && !setting.allowPublicRegistration) {
      throw new AppError("Public registration is currently disabled", 403, "REGISTRATION_DISABLED");
    }

    const { fullName, email, password, mobileNumber, address, flatNumber, wingOrBuilding } =
      req.body;

    const existing = await User.findOne({ email: email.toLowerCase(), isDeleted: false });
    if (existing) {
      throw new AppError("An account with this email already exists", 409, "EMAIL_EXISTS");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const verifyRaw = crypto.randomBytes(32).toString("hex");
    const emailVerificationTokenHash = hashToken(verifyRaw);

    // Public registrations always receive ONLY the USER role
    const user = await User.create({
      fullName,
      email: email.toLowerCase(),
      passwordHash,
      role: "USER",
      mobileNumber,
      address: address ?? "",
      flatNumber: flatNumber ?? "",
      wingOrBuilding: wingOrBuilding ?? "",
      accountStatus: "ACTIVE",
      isEmailVerified: false,
      emailVerificationTokenHash,
      emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    });

    const jti = uuidv4();
    const accessToken = signAccessToken({
      sub: user._id.toString(),
      role: user.role,
      email: user.email
    });
    const refreshToken = signRefreshToken({ sub: user._id.toString(), jti });

    await User.updateOne(
      { _id: user._id },
      {
        $push: {
          refreshTokens: {
            tokenHash: hashToken(refreshToken),
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            userAgent: req.headers["user-agent"]
          }
        }
      }
    );

    setAuthCookies(res, accessToken, refreshToken);

    await sendEmail({
      to: user.email,
      subject: "Verify your ParkSmart AI account",
      html: `<p>Hello ${user.fullName},</p><p>Verify your email using token: <b>${verifyRaw}</b> or click: ${env.CLIENT_URL}/verify-email?token=${verifyRaw}</p>`
    });

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: "USER_REGISTERED",
      resourceType: "User",
      resourceId: user._id.toString(),
      ipAddress: req.ip
    });

    return sendSuccess(
      res,
      {
        user: sanitizeUserResponse(user),
        accessToken,
        verificationToken: env.NODE_ENV === "test" ? verifyRaw : undefined
      },
      201,
      "Registration successful"
    );
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false }).select(
      "+passwordHash +refreshTokens"
    );

    if (!user) {
      await recordAuditLog({
        actorEmail: email,
        action: "LOGIN_FAILED",
        resourceType: "User",
        details: { reason: "User not found" },
        ipAddress: req.ip,
        status: "FAILURE"
      });
      throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
    }

    if (user.accountStatus !== "ACTIVE") {
      throw new AppError(
        `Account is ${user.accountStatus.toLowerCase()}. Please contact administrator.`,
        403,
        "ACCOUNT_INACTIVE"
      );
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      await recordAuditLog({
        actorId: user._id,
        actorRole: user.role,
        actorEmail: user.email,
        action: "LOGIN_FAILED",
        resourceType: "User",
        details: { reason: "Wrong password" },
        ipAddress: req.ip,
        status: "FAILURE"
      });
      throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
    }

    const jti = uuidv4();
    const accessToken = signAccessToken({
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
      assignedLocation: user.assignedLocation?.toString()
    });
    const refreshToken = signRefreshToken({ sub: user._id.toString(), jti });

    // Prune expired tokens & keep up to 5 active sessions
    const now = new Date();
    const validTokens = (user.refreshTokens || [])
      .filter((t) => t.expiresAt > now)
      .slice(-4);
    validTokens.push({
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdAt: now,
      userAgent: req.headers["user-agent"]
    });

    user.refreshTokens = validTokens;
    user.lastLoginAt = now;
    await user.save();

    setAuthCookies(res, accessToken, refreshToken);

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: "LOGIN_SUCCESS",
      resourceType: "User",
      resourceId: user._id.toString(),
      ipAddress: req.ip
    });

    return sendSuccess(
      res,
      {
        user: sanitizeUserResponse(user),
        accessToken
      },
      200,
      "Login successful"
    );
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!incomingToken) {
      throw new AppError("Refresh token missing", 401, "REFRESH_TOKEN_MISSING");
    }

    let decoded: { sub: string; jti: string };
    try {
      decoded = verifyRefreshToken(String(incomingToken));
    } catch {
      throw new AppError("Invalid or expired refresh token", 401, "INVALID_REFRESH_TOKEN");
    }

    const user = await User.findOne({ _id: decoded.sub, isDeleted: false }).select(
      "+refreshTokens"
    );
    if (!user || user.accountStatus !== "ACTIVE") {
      throw new AppError("User account unavailable", 401, "UNAUTHORIZED");
    }

    const incomingHash = hashToken(String(incomingToken));
    const idx = (user.refreshTokens || []).findIndex(
      (t) => t.tokenHash === incomingHash && t.expiresAt > new Date()
    );

    if (idx === -1) {
      // Possible token reuse: revoke all refresh tokens for safety
      user.refreshTokens = [];
      await user.save();
      throw new AppError("Refresh token revoked or reused", 401, "TOKEN_REUSE_DETECTED");
    }

    // Rotate refresh token
    user.refreshTokens.splice(idx, 1);
    const newJti = uuidv4();
    const newAccessToken = signAccessToken({
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
      assignedLocation: user.assignedLocation?.toString()
    });
    const newRefreshToken = signRefreshToken({ sub: user._id.toString(), jti: newJti });

    user.refreshTokens.push({
      tokenHash: hashToken(newRefreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdAt: new Date(),
      userAgent: req.headers["user-agent"]
    });
    await user.save();

    setAuthCookies(res, newAccessToken, newRefreshToken);

    return sendSuccess(res, {
      user: sanitizeUserResponse(user),
      accessToken: newAccessToken
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const incomingToken = req.cookies?.refreshToken;
    if (incomingToken && req.user) {
      const incomingHash = hashToken(String(incomingToken));
      await User.updateOne(
        { _id: req.user._id },
        { $pull: { refreshTokens: { tokenHash: incomingHash } } }
      );
    }

    res.clearCookie("accessToken");
    res.clearCookie("refreshToken", { path: "/api/auth" });

    if (req.user) {
      await recordAuditLog({
        actorId: req.user._id,
        actorRole: req.user.role,
        actorEmail: req.user.email,
        action: "LOGOUT",
        resourceType: "User",
        resourceId: req.user._id.toString(),
        ipAddress: req.ip
      });
    }

    return sendSuccess(res, { loggedOut: true }, 200, "Logged out successfully");
  } catch (err) {
    next(err);
  }
}

export async function getMe(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const populated = await User.findById(req.user._id)
      .populate("assignedLocation", "name code address")
      .populate("defaultVehicle", "registrationNumber vehicleType brand vehicleModel");
    return sendSuccess(res, { user: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const updates = req.body;
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    return sendSuccess(res, { user: updated ? sanitizeUserResponse(updated) : null }, 200, "Profile updated");
  } catch (err) {
    next(err);
  }
}

export async function uploadProfilePhoto(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    if (!req.file) {
      throw new AppError("Photo file is required", 400, "FILE_REQUIRED");
    }
    const photoUrl = `/uploads/${req.file.filename}`;
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { profilePhoto: photoUrl } },
      { new: true }
    );
    return sendSuccess(
      res,
      { user: updated ? sanitizeUserResponse(updated) : null, photoUrl },
      200,
      "Profile photo uploaded"
    );
  } catch (err) {
    next(err);
  }
}

export async function changePassword(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select("+passwordHash");
    if (!user) {
      throw new AppError("User not found", 404, "NOT_FOUND");
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new AppError("Current password is incorrect", 400, "INVALID_PASSWORD");
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.refreshTokens = [];
    await user.save();

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: "PASSWORD_CHANGED",
      resourceType: "User",
      resourceId: user._id.toString(),
      ipAddress: req.ip
    });

    return sendSuccess(res, { updated: true }, 200, "Password updated successfully");
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false });
    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      user.passwordResetTokenHash = hashToken(rawToken);
      user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();

      await sendEmail({
        to: user.email,
        subject: "Reset your ParkSmart AI password",
        html: `<p>Use this link to reset your password: ${env.CLIENT_URL}/reset-password?token=${rawToken}</p><p>Token expires in 1 hour.</p>`
      });

      if (env.NODE_ENV === "test") {
        return sendSuccess(
          res,
          { requested: true, resetToken: rawToken },
          200,
          "If that email is registered, password reset instructions have been sent."
        );
      }
    }

    return sendSuccess(
      res,
      { requested: true },
      200,
      "If that email is registered, password reset instructions have been sent."
    );
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, newPassword } = req.body;
    const tokenHash = hashToken(token);

    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isDeleted: false
    }).select("+passwordResetTokenHash +passwordResetExpiresAt");

    if (!user) {
      throw new AppError("Invalid or expired password reset token", 400, "INVALID_RESET_TOKEN");
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.refreshTokens = [];
    await user.save();

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      actorEmail: user.email,
      action: "PASSWORD_RESET",
      resourceType: "User",
      resourceId: user._id.toString(),
      ipAddress: req.ip
    });

    return sendSuccess(res, { reset: true }, 200, "Password has been reset successfully");
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(req: Request, res: Response, next: NextFunction) {
  try {
    const token = String(req.query.token || req.body?.token || "");
    if (!token) {
      throw new AppError("Verification token is required", 400, "TOKEN_REQUIRED");
    }

    const tokenHash = hashToken(token);
    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: { $gt: new Date() }
    }).select("+emailVerificationTokenHash +emailVerificationExpiresAt");

    if (!user) {
      throw new AppError("Invalid or expired verification token", 400, "INVALID_TOKEN");
    }

    user.isEmailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    await user.save();

    return sendSuccess(res, { verified: true }, 200, "Email verified successfully");
  } catch (err) {
    next(err);
  }
}
