import mongoose, { Schema, Document } from "mongoose";

export type LocationFacilityType =
  | "RESIDENTIAL_SOCIETY"
  | "SHOPPING_MALL"
  | "HOSPITAL"
  | "COLLEGE"
  | "OFFICE"
  | "COMMERCIAL_BUILDING";

export interface IParkingLocation extends Document {
  name: string;
  code: string;
  facilityType: LocationFacilityType;
  address: string;
  city: string;
  state: string;
  pincode: string;
  photos: string[];
  openingTime: string;
  closingTime: string;
  is24Hours: boolean;
  rules: string[];
  totalCapacity: number;
  entryGates: string[];
  exitGates: string[];
  hasEvCharging: boolean;
  hasAccessibleParking: boolean;
  isActive: boolean;
  isDeleted: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const parkingLocationSchema = new Schema<IParkingLocation>(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    code: { type: String, required: true, uppercase: true, trim: true },
    facilityType: {
      type: String,
      enum: [
        "RESIDENTIAL_SOCIETY",
        "SHOPPING_MALL",
        "HOSPITAL",
        "COLLEGE",
        "OFFICE",
        "COMMERCIAL_BUILDING"
      ],
      required: true,
      default: "COMMERCIAL_BUILDING"
    },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    photos: { type: [String], default: [] },
    openingTime: { type: String, default: "06:00" },
    closingTime: { type: String, default: "23:00" },
    is24Hours: { type: Boolean, default: true },
    rules: { type: [String], default: [] },
    totalCapacity: { type: Number, required: true, min: 1 },
    entryGates: { type: [String], default: ["Gate A"] },
    exitGates: { type: [String], default: ["Gate B"] },
    hasEvCharging: { type: Boolean, default: false },
    hasAccessibleParking: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "parking_locations" }
);

parkingLocationSchema.index({ code: 1 }, { unique: true });
parkingLocationSchema.index({ isActive: 1, isDeleted: 1 });
parkingLocationSchema.index({ city: 1, facilityType: 1 });

export const ParkingLocation = mongoose.model<IParkingLocation>(
  "ParkingLocation",
  parkingLocationSchema
);
