import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User, UserRole, IUser } from "../models/User.js";
import { AppError } from "../utils/response.js";

export interface JwtAccessPayload {
  sub: string;
  role: UserRole;
  email: string;
  assignedLocation?: string;
}

export interface AuthenticatedRequest extends Request {
  user?: IUser;
  auth?: JwtAccessPayload;
}

export function signAccessToken(payload: JwtAccessPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: "15m" });
}

export function signRefreshToken(payload: { sub: string; jti: string }): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: "7d" });
}

export function verifyAccessToken(token: string): JwtAccessPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtAccessPayload;
}

export function verifyRefreshToken(token: string): { sub: string; jti: string } {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as { sub: string; jti: string };
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.accessToken) {
    return String(req.cookies.accessToken);
  }
  return null;
}

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const token = extractTokenFromRequest(req);
    if (!token) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    let decoded: JwtAccessPayload;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      throw new AppError("Invalid or expired access token", 401, "TOKEN_EXPIRED");
    }

    const user = await User.findOne({ _id: decoded.sub, isDeleted: false });
    if (!user) {
      throw new AppError("User account not found", 401, "UNAUTHORIZED");
    }
    if (user.accountStatus !== "ACTIVE") {
      throw new AppError("Account is inactive or suspended", 403, "ACCOUNT_INACTIVE");
    }

    req.user = user;
    req.auth = {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
      assignedLocation: user.assignedLocation?.toString()
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError("You do not have permission to access this resource", 403, "FORBIDDEN")
      );
    }
    next();
  };
}

/**
 * Ensures security guards can only access their assigned parking location.
 */
export function enforceGuardLocationScope(locationIdParam = "locationId") {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
    }
    if (req.user.role !== "SECURITY_GUARD") {
      return next();
    }
    if (!req.user.assignedLocation) {
      return next(
        new AppError("Security guard is not assigned to any parking location", 403, "FORBIDDEN")
      );
    }
    const requestedLocationId =
      req.params[locationIdParam] ||
      (req.body && req.body[locationIdParam]) ||
      (req.query && req.query[locationIdParam]);

    if (
      requestedLocationId &&
      String(requestedLocationId) !== req.user.assignedLocation.toString()
    ) {
      return next(
        new AppError(
          "Security guards can only access records for their assigned parking location",
          403,
          "LOCATION_SCOPE_DENIED"
        )
      );
    }
    next();
  };
}
