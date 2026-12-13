import mongoose, { Schema, Document } from "mongoose";
import { normalizePlateNumber } from "../utils/plate.js";
import { VehicleType } from "./ParkingSlot.js";

export type VehicleRegistrationStatus = "AUTHORIZED" | "PENDING" | "BLOCKED";

export interface IVehicle extends Document {
  ownerId: mongoose.Types.ObjectId;
  registrationNumber: string;
  vehicleType: VehicleType;
  brand: string;
  vehicleModel: string;
  color: string;
  photoUrl?: string;
  registrationStatus: VehicleRegistrationStatus;
  blockReason?: string;
  assignedSlotId?: mongoose.Types.ObjectId;
  isDefault: boolean;
  isActive: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const vehicleSchema = new Schema<IVehicle>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    registrationNumber: {
      type: String,
      required: true,
      set: (val: string) => normalizePlateNumber(val)
    },
    vehicleType: {
      type: String,
      enum: ["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"],
      required: true
    },
    brand: { type: String, required: true, trim: true },
    vehicleModel: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    photoUrl: { type: String, default: "" },
    registrationStatus: {
      type: String,
      enum: ["AUTHORIZED", "PENDING", "BLOCKED"],
      default: "AUTHORIZED"
    },
    blockReason: { type: String, trim: true },
    assignedSlotId: { type: Schema.Types.ObjectId, ref: "ParkingSlot" },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "vehicles" }
);

vehicleSchema.index(
  { registrationNumber: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
vehicleSchema.index({ ownerId: 1, isActive: 1 });
vehicleSchema.index({ registrationStatus: 1 });

export const Vehicle = mongoose.model<IVehicle>("Vehicle", vehicleSchema);
