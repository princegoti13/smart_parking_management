import mongoose from "mongoose";
import { AuditLog } from "../models/AuditLog.js";

export async function recordAuditLog(params: {
  actorId?: string | mongoose.Types.ObjectId;
  actorRole?: string;
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  status?: "SUCCESS" | "FAILURE";
}) {
  try {
    await AuditLog.create({
      actorId: params.actorId ? new mongoose.Types.ObjectId(String(params.actorId)) : undefined,
      actorRole: params.actorRole,
      actorEmail: params.actorEmail,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      details: params.details,
      ipAddress: params.ipAddress,
      status: params.status ?? "SUCCESS"
    });
  } catch (err) {
    console.error("[AuditLog] Failed to write audit log:", err);
  }
}
