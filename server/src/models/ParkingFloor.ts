import mongoose, { Schema, Document } from "mongoose";

export interface IParkingFloor extends Document {
  locationId: mongoose.Types.ObjectId;
  name: string;
  floorNumber: number;
  description?: string;
  isActive: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const parkingFloorSchema = new Schema<IParkingFloor>(
  {
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    name: { type: String, required: true, trim: true },
    floorNumber: { type: Number, required: true },
    description: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "parking_floors" }
);

parkingFloorSchema.index({ locationId: 1, floorNumber: 1 }, { unique: true });

export const ParkingFloor = mongoose.model<IParkingFloor>("ParkingFloor", parkingFloorSchema);
