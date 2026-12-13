import mongoose, { Schema, Document } from "mongoose";

export type NotificationCategory =
  | "BOOKING"
  | "CHECK_IN"
  | "CHECK_OUT"
  | "EXPIRY"
  | "PAYMENT"
  | "VISITOR"
  | "SUBSCRIPTION"
  | "COMPLAINT"
  | "INCIDENT"
  | "MAINTENANCE"
  | "ANNOUNCEMENT"
  | "EMERGENCY";

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  message: string;
  category: NotificationCategory;
  isRead: boolean;
  readAt?: Date;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
  sentByAdminId?: mongoose.Types.ObjectId;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        "BOOKING",
        "CHECK_IN",
        "CHECK_OUT",
        "EXPIRY",
        "PAYMENT",
        "VISITOR",
        "SUBSCRIPTION",
        "COMPLAINT",
        "INCIDENT",
        "MAINTENANCE",
        "ANNOUNCEMENT",
        "EMERGENCY"
      ],
      required: true
    },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    actionUrl: { type: String },
    metadata: { type: Schema.Types.Mixed },
    sentByAdminId: { type: Schema.Types.ObjectId, ref: "User" },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "notifications" }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>("Notification", notificationSchema);
