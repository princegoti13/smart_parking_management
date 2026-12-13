import mongoose, { Schema, Document } from "mongoose";

export type SlotStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "MAINTENANCE" | "DISABLED";
export type SlotCategory =
  | "TWO_WHEELER"
  | "FOUR_WHEELER"
  | "ELECTRIC_VEHICLE"
  | "VISITOR"
  | "ACCESSIBLE"
  | "RESIDENT"
  | "COMMERCIAL";
export type VehicleType = "TWO_WHEELER" | "FOUR_WHEELER" | "EV" | "COMMERCIAL";

export interface IParkingSlot extends Document {
  locationId: mongoose.Types.ObjectId;
  floorId: mongoose.Types.ObjectId;
  zoneId: mongoose.Types.ObjectId;
  slotNumber: string;
  status: SlotStatus;
  category: SlotCategory;
  compatibleVehicleTypes: VehicleType[];
  hourlyRatePaise?: number;
  hasEvCharger: boolean;
  isAccessible: boolean;
  distanceFromGateMeters: number;
  assignedResidentId?: mongoose.Types.ObjectId;
  assignedVehicleId?: mongoose.Types.ObjectId;
  currentSessionId?: mongoose.Types.ObjectId;
  currentBookingId?: mongoose.Types.ObjectId;
  bookingLockId?: string;
  bookingLockExpiresAt?: Date;
  maintenanceReason?: string;
  isActive: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const parkingSlotSchema = new Schema<IParkingSlot>(
  {
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    floorId: { type: Schema.Types.ObjectId, ref: "ParkingFloor", required: true },
    zoneId: { type: Schema.Types.ObjectId, ref: "ParkingZone", required: true },
    slotNumber: { type: String, required: true, uppercase: true, trim: true },
    status: {
      type: String,
      enum: ["AVAILABLE", "OCCUPIED", "RESERVED", "MAINTENANCE", "DISABLED"],
      default: "AVAILABLE",
      required: true
    },
    category: {
      type: String,
      enum: [
        "TWO_WHEELER",
        "FOUR_WHEELER",
        "ELECTRIC_VEHICLE",
        "VISITOR",
        "ACCESSIBLE",
        "RESIDENT",
        "COMMERCIAL"
      ],
      required: true
    },
    compatibleVehicleTypes: {
      type: [String],
      enum: ["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"],
      required: true
    },
    hourlyRatePaise: { type: Number, min: 0 },
    hasEvCharger: { type: Boolean, default: false },
    isAccessible: { type: Boolean, default: false },
    distanceFromGateMeters: { type: Number, default: 25, min: 1 },
    assignedResidentId: { type: Schema.Types.ObjectId, ref: "User" },
    assignedVehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle" },
    currentSessionId: { type: Schema.Types.ObjectId, ref: "ParkingSession" },
    currentBookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    bookingLockId: { type: String },
    bookingLockExpiresAt: { type: Date },
    maintenanceReason: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "parking_slots" }
);

parkingSlotSchema.index({ locationId: 1, slotNumber: 1 }, { unique: true });
parkingSlotSchema.index({ locationId: 1, status: 1, category: 1 });
parkingSlotSchema.index({ floorId: 1, zoneId: 1 });
parkingSlotSchema.index({ assignedResidentId: 1 });

export const ParkingSlot = mongoose.model<IParkingSlot>("ParkingSlot", parkingSlotSchema);
