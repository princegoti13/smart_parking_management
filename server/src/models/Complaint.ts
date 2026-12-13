import mongoose, { Schema, Document } from "mongoose";

export type ComplaintCategory =
  | "UNAUTHORIZED_PARKING"
  | "WRONG_PARKING_SLOT"
  | "PARKING_PAYMENT_ISSUE"
  | "VEHICLE_DAMAGE"
  | "SECURITY_ISSUE"
  | "PARKING_SLOT_UNAVAILABLE"
  | "EV_CHARGING_ISSUE"
  | "OTHER";

export type ComplaintStatus = "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type PriorityLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface IComplaint extends Document {
  complaintCode: string;
  userId: mongoose.Types.ObjectId;
  locationId?: mongoose.Types.ObjectId;
  slotId?: mongoose.Types.ObjectId;
  category: ComplaintCategory;
  priority: PriorityLevel;
  subject: string;
  description: string;
  attachments: string[];
  status: ComplaintStatus;
  assignedTo?: mongoose.Types.ObjectId;
  aiSuggestedCategory?: ComplaintCategory;
  aiSuggestedPriority?: PriorityLevel;
  aiSuggestedResolution?: string;
  responses: Array<{
    senderId: mongoose.Types.ObjectId;
    senderRole: string;
    message: string;
    createdAt: Date;
  }>;
  resolutionNotes?: string;
  resolvedAt?: Date;
  rating?: number;
  feedback?: string;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const complaintSchema = new Schema<IComplaint>(
  {
    complaintCode: { type: String, required: true, uppercase: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation" },
    slotId: { type: Schema.Types.ObjectId, ref: "ParkingSlot" },
    category: {
      type: String,
      enum: [
        "UNAUTHORIZED_PARKING",
        "WRONG_PARKING_SLOT",
        "PARKING_PAYMENT_ISSUE",
        "VEHICLE_DAMAGE",
        "SECURITY_ISSUE",
        "PARKING_SLOT_UNAVAILABLE",
        "EV_CHARGING_ISSUE",
        "OTHER"
      ],
      required: true
    },
    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      default: "MEDIUM"
    },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    attachments: { type: [String], default: [] },
    status: {
      type: String,
      enum: ["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"],
      default: "OPEN"
    },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
    aiSuggestedCategory: { type: String },
    aiSuggestedPriority: { type: String },
    aiSuggestedResolution: { type: String },
    responses: [
      {
        senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
        senderRole: { type: String, required: true },
        message: { type: String, required: true },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    resolutionNotes: { type: String, trim: true },
    resolvedAt: { type: Date },
    rating: { type: Number, min: 1, max: 5 },
    feedback: { type: String, trim: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "complaints" }
);

complaintSchema.index({ complaintCode: 1 }, { unique: true });
complaintSchema.index({ userId: 1, createdAt: -1 });
complaintSchema.index({ status: 1, priority: 1 });
complaintSchema.index({ locationId: 1 });

export const Complaint = mongoose.model<IComplaint>("Complaint", complaintSchema);
