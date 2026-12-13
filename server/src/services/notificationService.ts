import mongoose from "mongoose";
import { Notification, NotificationCategory } from "../models/Notification.js";
import { emitUserEvent } from "../sockets/socketService.js";

export async function createNotification(params: {
  userId: string | mongoose.Types.ObjectId;
  title: string;
  message: string;
  category: NotificationCategory;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
  sentByAdminId?: string | mongoose.Types.ObjectId;
}) {
  const notif = await Notification.create({
    userId: new mongoose.Types.ObjectId(String(params.userId)),
    title: params.title,
    message: params.message,
    category: params.category,
    actionUrl: params.actionUrl,
    metadata: params.metadata,
    sentByAdminId: params.sentByAdminId
      ? new mongoose.Types.ObjectId(String(params.sentByAdminId))
      : undefined
  });

  emitUserEvent(String(params.userId), "notification:new", {
    notification: notif.toObject()
  });

  return notif;
}
