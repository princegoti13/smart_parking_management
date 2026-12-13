import { Router, Response, NextFunction } from "express";
import { SystemSetting } from "../models/SystemSetting.js";
import { AuditLog } from "../models/AuditLog.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { getDatabaseHealth } from "../config/db.js";
import { env } from "../config/env.js";
import { parsePagination, sendSuccess } from "../utils/response.js";

export const settingsRouter = Router();
settingsRouter.use(authenticate, authorize("ADMIN"));

settingsRouter.get("/", async (_req, res: Response, next: NextFunction) => {
  try {
    let settings = await SystemSetting.findOne({ key: "GLOBAL" });
    if (!settings) {
      settings = await SystemSetting.create({ key: "GLOBAL" });
    }
    return sendSuccess(res, { settings });
  } catch (err) {
    next(err);
  }
});

settingsRouter.patch("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const settings = await SystemSetting.findOneAndUpdate(
      { key: "GLOBAL" },
      { $set: { ...req.body, updatedBy: req.user!._id } },
      { new: true, upsert: true, runValidators: true }
    );
    return sendSuccess(res, { settings }, 200, "System settings updated");
  } catch (err) {
    next(err);
  }
});

export const auditLogRouter = Router();
auditLogRouter.use(authenticate, authorize("ADMIN"));

auditLogRouter.get("/", async (req, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = {};
    if (req.query.resourceType) filter.resourceType = req.query.resourceType;
    if (req.query.status) filter.status = req.query.status;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate("actorId", "fullName email role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      AuditLog.countDocuments(filter)
    ]);

    return sendSuccess(res, { logs }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

export const healthRouter = Router();
healthRouter.get("/", async (_req, res: Response) => {
  const db = getDatabaseHealth();
  let aiStatus = "unreachable";
  try {
    const resp = await fetch(`${env.AI_SERVICE_URL}/health`, {
      signal: AbortSignal.timeout(1200)
    });
    if (resp.ok) aiStatus = "healthy";
  } catch {
    aiStatus = "offline_fallback_active";
  }

  return res.status(db.readyState === 1 ? 200 : 503).json({
    success: db.readyState === 1,
    service: "smart-parking-api",
    timestamp: new Date().toISOString(),
    timezone: env.APP_TIMEZONE,
    database: db,
    aiService: aiStatus
  });
});
