import mongoose, { Schema, Document } from "mongoose";
import { normalizePlateNumber } from "../utils/plate.js";
import { VehicleType } from "./ParkingSlot.js";

export type VisitorApprovalStatus = "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";

export interface IVisitor extends Document {
  visitorName: string;
  mobileNumber: string;
  registrationNumber: string;
  vehicleType: VehicleType;
  locationId: mongoose.Types.ObjectId;
  slotId?: mongoose.Types.ObjectId;
  hostUserId?: mongoose.Types.ObjectId;
  visitingFlatOrOffice: string;
  purpose: string;
  expectedArrivalTime: Date;
  expectedExitTime: Date;
  actualEntryTime?: Date;
  actualExitTime?: Date;
  approvalStatus: VisitorApprovalStatus;
  createdByRole: "SECURITY_GUARD" | "USER" | "ADMIN";
  createdByUserId: mongoose.Types.ObjectId;
  passId?: mongoose.Types.ObjectId;
  sessionId?: mongoose.Types.ObjectId;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const visitorSchema = new Schema<IVisitor>(
  {
    visitorName: { type: String, required: true, trim: true },
    mobileNumber: { type: String, required: true, trim: true },
    registrationNumber: {
      type: String,
      required: true,
      set: (v: string) => normalizePlateNumber(v)
    },
    vehicleType: {
      type: String,
      enum: ["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"],
      required: true
    },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    slotId: { type: Schema.Types.ObjectId, ref: "ParkingSlot" },
    hostUserId: { type: Schema.Types.ObjectId, ref: "User" },
    visitingFlatOrOffice: { type: String, required: true, trim: true },
    purpose: { type: String, required: true, trim: true },
    expectedArrivalTime: { type: Date, required: true, default: Date.now },
    expectedExitTime: { type: Date, required: true },
    actualEntryTime: { type: Date },
    actualExitTime: { type: Date },
    approvalStatus: {
      type: String,
      enum: ["PENDING_APPROVAL", "APPROVED", "REJECTED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED"],
      default: "APPROVED"
    },
    createdByRole: {
      type: String,
      enum: ["SECURITY_GUARD", "USER", "ADMIN"],
      required: true
    },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    passId: { type: Schema.Types.ObjectId, ref: "ParkingPass" },
    sessionId: { type: Schema.Types.ObjectId, ref: "ParkingSession" },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "visitors" }
);

visitorSchema.index({ locationId: 1, approvalStatus: 1 });
visitorSchema.index({ hostUserId: 1, createdAt: -1 });
visitorSchema.index({ registrationNumber: 1 });

export const Visitor = mongoose.model<IVisitor>("Visitor", visitorSchema);
