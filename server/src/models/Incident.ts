import mongoose, { Schema, Document } from "mongoose";
import { normalizePlateNumber } from "../utils/plate.js";

export type IncidentType =
  | "UNAUTHORIZED_PARKING"
  | "WRONG_SLOT"
  | "VEHICLE_DAMAGE"
  | "SECURITY_ALERT"
  | "MAINTENANCE_NEEDED"
  | "BLOCKED_VEHICLE_ATTEMPT"
  | "EMERGENCY";

export type IncidentStatus = "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "DISMISSED";

export interface IIncident extends Document {
  incidentCode: string;
  reportedById: mongoose.Types.ObjectId;
  locationId: mongoose.Types.ObjectId;
  slotId?: mongoose.Types.ObjectId;
  registrationNumber?: string;
  incidentType: IncidentType;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  description: string;
  evidencePhotos: string[];
  status: IncidentStatus;
  notifiedOwnerId?: mongoose.Types.ObjectId;
  adminNotes?: string;
  resolvedById?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const incidentSchema = new Schema<IIncident>(
  {
    incidentCode: { type: String, required: true, uppercase: true, trim: true },
    reportedById: { type: Schema.Types.ObjectId, ref: "User", required: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    slotId: { type: Schema.Types.ObjectId, ref: "ParkingSlot" },
    registrationNumber: {
      type: String,
      set: (v?: string) => (v ? normalizePlateNumber(v) : undefined)
    },
    incidentType: {
      type: String,
      enum: [
        "UNAUTHORIZED_PARKING",
        "WRONG_SLOT",
        "VEHICLE_DAMAGE",
        "SECURITY_ALERT",
        "MAINTENANCE_NEEDED",
        "BLOCKED_VEHICLE_ATTEMPT",
        "EMERGENCY"
      ],
      required: true
    },
    severity: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      default: "MEDIUM"
    },
    description: { type: String, required: true, trim: true },
    evidencePhotos: { type: [String], default: [] },
    status: {
      type: String,
      enum: ["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"],
      default: "OPEN"
    },
    notifiedOwnerId: { type: Schema.Types.ObjectId, ref: "User" },
    adminNotes: { type: String, trim: true },
    resolvedById: { type: Schema.Types.ObjectId, ref: "User" },
    resolvedAt: { type: Date },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "incidents" }
);

incidentSchema.index({ incidentCode: 1 }, { unique: true });
incidentSchema.index({ locationId: 1, status: 1 });
incidentSchema.index({ reportedById: 1, createdAt: -1 });

export const Incident = mongoose.model<IIncident>("Incident", incidentSchema);
