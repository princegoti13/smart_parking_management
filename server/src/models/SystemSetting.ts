import mongoose, { Schema, Document } from "mongoose";

export interface ISystemSetting extends Document {
  key: string;
  timezone: string;
  currency: string;
  maxReservationHours: number;
  advanceBookingDays: number;
  freeCancellationMinutesBeforeStart: number;
  cancellationFeePercent: number;
  bookingApprovalRequired: boolean;
  overstayAlertThresholdMinutes: number;
  dataRetentionDays: number;
  allowPublicRegistration: boolean;
  maintenanceMode: boolean;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const systemSettingSchema = new Schema<ISystemSetting>(
  {
    key: { type: String, required: true, default: "GLOBAL" },
    timezone: { type: String, default: "Asia/Kolkata" },
    currency: { type: String, default: "INR" },
    maxReservationHours: { type: Number, default: 72, min: 1, max: 720 },
    advanceBookingDays: { type: Number, default: 30, min: 1, max: 365 },
    freeCancellationMinutesBeforeStart: { type: Number, default: 60, min: 0 },
    cancellationFeePercent: { type: Number, default: 10, min: 0, max: 100 },
    bookingApprovalRequired: { type: Boolean, default: false },
    overstayAlertThresholdMinutes: { type: Number, default: 30, min: 5 },
    dataRetentionDays: { type: Number, default: 365, min: 30 },
    allowPublicRegistration: { type: Boolean, default: true },
    maintenanceMode: { type: Boolean, default: false },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true, collection: "system_settings" }
);

systemSettingSchema.index({ key: 1 }, { unique: true });

export const SystemSetting = mongoose.model<ISystemSetting>("SystemSetting", systemSettingSchema);
