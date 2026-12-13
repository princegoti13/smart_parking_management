import mongoose, { Schema, Document } from "mongoose";
import { normalizePlateNumber } from "../utils/plate.js";
import { VehicleType } from "./ParkingSlot.js";

export type SessionStatus = "ACTIVE" | "COMPLETED" | "OVERSTAYED" | "CANCELLED";

export interface IParkingSession extends Document {
  ticketNumber: string;
  locationId: mongoose.Types.ObjectId;
  slotId: mongoose.Types.ObjectId;
  vehicleId?: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  visitorId?: mongoose.Types.ObjectId;
  subscriptionId?: mongoose.Types.ObjectId;
  registrationNumber: string;
  vehicleType: VehicleType;
  isVisitor: boolean;
  entryTime: Date;
  expectedExitTime?: Date;
  exitTime?: Date;
  durationMinutes: number;
  entryGate: string;
  exitGate?: string;
  entryGuardId?: mongoose.Types.ObjectId;
  exitGuardId?: mongoose.Types.ObjectId;
  entryPhotoUrl?: string;
  status: SessionStatus;
  pricingSnapshot: {
    hourlyRatePaise: number;
    graceMinutes: number;
    freeMinutes: number;
    overtimeRatePaise: number;
    dailyCapPaise: number;
    taxPercent: number;
    appliedRuleId?: mongoose.Types.ObjectId;
    appliedRuleName?: string;
  };
  calculatedSubtotalPaise: number;
  overtimePaise: number;
  taxPaise: number;
  discountPaise: number;
  totalAmountPaise: number;
  paymentStatus: "PENDING" | "PAID" | "WAIVED" | "SUBSCRIPTION_COVERED";
  paymentId?: mongoose.Types.ObjectId;
  passId?: mongoose.Types.ObjectId;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const parkingSessionSchema = new Schema<IParkingSession>(
  {
    ticketNumber: { type: String, required: true, uppercase: true, trim: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    slotId: { type: Schema.Types.ObjectId, ref: "ParkingSlot", required: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle" },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    visitorId: { type: Schema.Types.ObjectId, ref: "Visitor" },
    subscriptionId: { type: Schema.Types.ObjectId, ref: "Subscription" },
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
    isVisitor: { type: Boolean, default: false },
    entryTime: { type: Date, required: true, default: Date.now },
    expectedExitTime: { type: Date },
    exitTime: { type: Date },
    durationMinutes: { type: Number, default: 0, min: 0 },
    entryGate: { type: String, required: true, default: "Gate A" },
    exitGate: { type: String },
    entryGuardId: { type: Schema.Types.ObjectId, ref: "User" },
    exitGuardId: { type: Schema.Types.ObjectId, ref: "User" },
    entryPhotoUrl: { type: String },
    status: {
      type: String,
      enum: ["ACTIVE", "COMPLETED", "OVERSTAYED", "CANCELLED"],
      default: "ACTIVE",
      required: true
    },
    pricingSnapshot: {
      hourlyRatePaise: { type: Number, default: 3000 },
      graceMinutes: { type: Number, default: 15 },
      freeMinutes: { type: Number, default: 0 },
      overtimeRatePaise: { type: Number, default: 5000 },
      dailyCapPaise: { type: Number, default: 50000 },
      taxPercent: { type: Number, default: 18 },
      appliedRuleId: { type: Schema.Types.ObjectId, ref: "PricingRule" },
      appliedRuleName: { type: String }
    },
    calculatedSubtotalPaise: { type: Number, default: 0, min: 0 },
    overtimePaise: { type: Number, default: 0, min: 0 },
    taxPaise: { type: Number, default: 0, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    totalAmountPaise: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ["PENDING", "PAID", "WAIVED", "SUBSCRIPTION_COVERED"],
      default: "PENDING"
    },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
    passId: { type: Schema.Types.ObjectId, ref: "ParkingPass" },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "parking_sessions" }
);

parkingSessionSchema.index({ ticketNumber: 1 }, { unique: true });
// Prevent duplicate active parking sessions for the same vehicle
parkingSessionSchema.index(
  { registrationNumber: 1 },
  { unique: true, partialFilterExpression: { status: "ACTIVE" } }
);
parkingSessionSchema.index({ status: 1, locationId: 1 });
parkingSessionSchema.index({ userId: 1, entryTime: -1 });
parkingSessionSchema.index({ entryTime: -1 });

export const ParkingSession = mongoose.model<IParkingSession>(
  "ParkingSession",
  parkingSessionSchema
);
