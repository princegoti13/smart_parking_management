import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { Notification } from "../models/Notification.js";
import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { Booking } from "../models/Booking.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, sendSuccess } from "../utils/response.js";
import { createNotification } from "../services/notificationService.js";
import { emitUserEvent } from "../sockets/socketService.js";

export const notificationRouter = Router();
notificationRouter.use(authenticate);

const broadcastSchema = z.object({
  title: z.string().min(2).max(150),
  message: z.string().min(3).max(1000),
  category: z
    .enum([
      "BOOKING",
      "PAYMENT",
      "MAINTENANCE",
      "ANNOUNCEMENT",
      "EMERGENCY",
      "SUBSCRIPTION",
      "COMPLAINT"
    ])
    .default("ANNOUNCEMENT"),
  targetType: z.enum([
    "ALL_USERS",
    "SELECTED_USERS",
    "ALL_GUARDS",
    "SELECTED_GUARDS",
    "LOCATION_USERS"
  ]),
  targetUserIds: z.array(z.string()).optional(),
  locationId: z.string().optional()
});

notificationRouter.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user!._id }).sort({ createdAt: -1 }).limit(80),
      Notification.countDocuments({ userId: req.user!._id, isRead: false })
    ]);
    return sendSuccess(res, { notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

notificationRouter.post("/read-all", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await Notification.updateMany(
      { userId: req.user!._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return sendSuccess(res, { updated: true }, 200, "All notifications marked as read");
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch("/:id/read", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!._id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!notif) throw new AppError("Notification not found", 404, "NOT_FOUND");
    return sendSuccess(res, { notification: notif });
  } catch (err) {
    next(err);
  }
});

notificationRouter.post(
  "/broadcast",
  authorize("ADMIN"),
  validateBody(broadcastSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { title, message, category, targetType, targetUserIds, locationId } = req.body;
      let recipientIds: string[] = [];

      if (targetType === "ALL_USERS") {
        const users = await User.find({ role: "USER", accountStatus: "ACTIVE", isDeleted: false }).select("_id");
        recipientIds = users.map((u) => u._id.toString());
      } else if (targetType === "ALL_GUARDS") {
        const guards = await User.find({
          role: "SECURITY_GUARD",
          accountStatus: "ACTIVE",
          isDeleted: false
        }).select("_id");
        recipientIds = guards.map((g) => g._id.toString());
      } else if (targetType === "SELECTED_USERS" || targetType === "SELECTED_GUARDS") {
        recipientIds = targetUserIds || [];
      } else if (targetType === "LOCATION_USERS" && locationId) {
        const bookings = await Booking.find({ locationId }).distinct("userId");
        recipientIds = bookings.map((id) => id.toString());
      }

      const uniqueIds = Array.from(new Set(recipientIds));
      await Promise.all(
        uniqueIds.map((uid) =>
          createNotification({
            userId: uid,
            title,
            message,
            category,
            sentByAdminId: req.user!._id
          })
        )
      );

      return sendSuccess(
        res,
        { sentCount: uniqueIds.length },
        201,
        `Broadcast sent to ${uniqueIds.length} recipient(s)`
      );
    } catch (err) {
      next(err);
    }
  }
);

// Direct Messages Router (Admin <-> Security Guards)
export const messageRouter = Router();
messageRouter.use(authenticate, authorize("ADMIN", "SECURITY_GUARD"));

messageRouter.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {
      $or: [{ senderId: req.user!._id }, { recipientId: req.user!._id }]
    };
    const [messages, contacts] = await Promise.all([
      Message.find(filter)
        .populate("senderId", "fullName role employeeId")
        .populate("recipientId", "fullName role employeeId")
        .populate("locationId", "name code")
        .sort({ createdAt: -1 })
        .limit(100),
      User.find({
        role: { $in: req.user!.role === "ADMIN" ? ["SECURITY_GUARD"] : ["ADMIN"] },
        accountStatus: "ACTIVE",
        isDeleted: false
      }).select("fullName email role employeeId assignedLocation")
    ]);

    return sendSuccess(res, { messages, contacts });
  } catch (err) {
    next(err);
  }
});

messageRouter.post("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { recipientId, subject, body, priority, locationId } = req.body as {
      recipientId?: string;
      subject?: string;
      body: string;
      priority?: "NORMAL" | "URGENT" | "EMERGENCY";
      locationId?: string;
    };
    if (!body || !body.trim()) throw new AppError("Message body is required", 400, "BODY_REQUIRED");

    let targetId = recipientId;
    if (!targetId && req.user!.role === "SECURITY_GUARD") {
      const admin = await User.findOne({ role: "ADMIN", accountStatus: "ACTIVE", isDeleted: false });
      if (!admin) throw new AppError("No active admin found", 404, "ADMIN_NOT_FOUND");
      targetId = admin._id.toString();
    }
    if (!targetId) throw new AppError("Recipient is required", 400, "RECIPIENT_REQUIRED");

    const message = await Message.create({
      senderId: req.user!._id,
      recipientId: targetId,
      locationId: locationId || req.user!.assignedLocation,
      subject,
      body,
      priority: priority ?? "NORMAL"
    });

    emitUserEvent(targetId, "message:new", { message });
    await createNotification({
      userId: targetId,
      title: priority === "EMERGENCY" ? `EMERGENCY ALERT from ${req.user!.fullName}` : `New Message from ${req.user!.fullName}`,
      message: body.slice(0, 100),
      category: priority === "EMERGENCY" ? "EMERGENCY" : "ANNOUNCEMENT"
    });

    return sendSuccess(res, { message }, 201, "Message sent");
  } catch (err) {
    next(err);
  }
});

messageRouter.patch("/:id/read", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const msg = await Message.findOneAndUpdate(
      { _id: req.params.id, recipientId: req.user!._id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!msg) throw new AppError("Message not found", 404, "NOT_FOUND");
    return sendSuccess(res, { message: msg });
  } catch (err) {
    next(err);
  }
});
