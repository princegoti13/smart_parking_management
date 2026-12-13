import mongoose, { Schema, Document } from "mongoose";

export interface IParkingZone extends Document {
  locationId: mongoose.Types.ObjectId;
  floorId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  description?: string;
  nearestGate: string;
  distanceScore: number;
  isActive: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const parkingZoneSchema = new Schema<IParkingZone>(
  {
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    floorId: { type: Schema.Types.ObjectId, ref: "ParkingFloor", required: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    description: { type: String, trim: true },
    nearestGate: { type: String, default: "Gate A", trim: true },
    distanceScore: { type: Number, default: 10, min: 1, max: 100 },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "parking_zones" }
);

parkingZoneSchema.index({ locationId: 1, code: 1 }, { unique: true });
parkingZoneSchema.index({ floorId: 1 });

export const ParkingZone = mongoose.model<IParkingZone>("ParkingZone", parkingZoneSchema);
