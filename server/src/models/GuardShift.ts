import mongoose, { Schema, Document } from "mongoose";

export interface IGuardShift extends Document {
  guardId: mongoose.Types.ObjectId;
  locationId: mongoose.Types.ObjectId;
  gate: string;
  shiftDate: Date;
  startTime: string;
  endTime: string;
  status: "SCHEDULED" | "ACTIVE" | "COMPLETED" | "MISSED";
  entriesRecorded: number;
  exitsRecorded: number;
  incidentsReported: number;
  notes?: string;
  tasks: Array<{
    title: string;
    completed: boolean;
    completedAt?: Date;
  }>;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const guardShiftSchema = new Schema<IGuardShift>(
  {
    guardId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    gate: { type: String, required: true, trim: true },
    shiftDate: { type: Date, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    status: {
      type: String,
      enum: ["SCHEDULED", "ACTIVE", "COMPLETED", "MISSED"],
      default: "SCHEDULED"
    },
    entriesRecorded: { type: Number, default: 0 },
    exitsRecorded: { type: Number, default: 0 },
    incidentsReported: { type: Number, default: 0 },
    notes: { type: String },
    tasks: [
      {
        title: { type: String, required: true },
        completed: { type: Boolean, default: false },
        completedAt: { type: Date }
      }
    ],
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "guard_shifts" }
);

guardShiftSchema.index({ guardId: 1, shiftDate: -1 });
guardShiftSchema.index({ locationId: 1, status: 1 });

export const GuardShift = mongoose.model<IGuardShift>("GuardShift", guardShiftSchema);
