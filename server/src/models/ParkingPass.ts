import mongoose, { Schema, Document } from "mongoose";
import { normalizePlateNumber } from "../utils/plate.js";

export type PassType = "BOOKING" | "SESSION" | "VISITOR" | "GUEST" | "SUBSCRIPTION";
export type PassStatus = "ACTIVE" | "USED" | "EXPIRED" | "REVOKED";

export interface IParkingPass extends Document {
  passCode: string;
  passType: PassType;
  verificationToken: string;
  locationId: mongoose.Types.ObjectId;
  slotId?: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  sessionId?: mongoose.Types.ObjectId;
  visitorId?: mongoose.Types.ObjectId;
  subscriptionId?: mongoose.Types.ObjectId;
  registrationNumber: string;
  validFrom: Date;
  expiresAt: Date;
  status: PassStatus;
  qrDataUrl?: string;
  scannedAt?: Date;
  scannedBy?: mongoose.Types.ObjectId;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const parkingPassSchema = new Schema<IParkingPass>(
  {
    passCode: { type: String, required: true, uppercase: true, trim: true },
    passType: {
      type: String,
      enum: ["BOOKING", "SESSION", "VISITOR", "GUEST", "SUBSCRIPTION"],
      required: true
    },
    verificationToken: { type: String, required: true, trim: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    slotId: { type: Schema.Types.ObjectId, ref: "ParkingSlot" },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    sessionId: { type: Schema.Types.ObjectId, ref: "ParkingSession" },
    visitorId: { type: Schema.Types.ObjectId, ref: "Visitor" },
    subscriptionId: { type: Schema.Types.ObjectId, ref: "Subscription" },
    registrationNumber: {
      type: String,
      required: true,
      set: (v: string) => normalizePlateNumber(v)
    },
    validFrom: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ["ACTIVE", "USED", "EXPIRED", "REVOKED"],
      default: "ACTIVE"
    },
    qrDataUrl: { type: String },
    scannedAt: { type: Date },
    scannedBy: { type: Schema.Types.ObjectId, ref: "User" },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "parking_passes" }
);

parkingPassSchema.index({ passCode: 1 }, { unique: true });
parkingPassSchema.index({ verificationToken: 1 }, { unique: true });
parkingPassSchema.index({ registrationNumber: 1, status: 1 });
parkingPassSchema.index({ expiresAt: 1 });

export const ParkingPass = mongoose.model<IParkingPass>("ParkingPass", parkingPassSchema);
