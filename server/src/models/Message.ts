import mongoose, { Schema, Document } from "mongoose";

export interface IMessage extends Document {
  senderId: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  locationId?: mongoose.Types.ObjectId;
  subject?: string;
  body: string;
  priority: "NORMAL" | "URGENT" | "EMERGENCY";
  isRead: boolean;
  readAt?: Date;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation" },
    subject: { type: String, trim: true },
    body: { type: String, required: true, trim: true },
    priority: {
      type: String,
      enum: ["NORMAL", "URGENT", "EMERGENCY"],
      default: "NORMAL"
    },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "messages" }
);

messageSchema.index({ senderId: 1, recipientId: 1, createdAt: -1 });
messageSchema.index({ recipientId: 1, isRead: 1 });

export const Message = mongoose.model<IMessage>("Message", messageSchema);
