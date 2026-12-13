import mongoose, { Schema, Document } from "mongoose";

export type UserRole = "ADMIN" | "SECURITY_GUARD" | "USER";
export type AccountStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";

export interface IRefreshTokenEntry {
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  userAgent?: string;
}

export interface INotificationPreferences {
  email: boolean;
  inApp: boolean;
  bookingAlerts: boolean;
  paymentAlerts: boolean;
  expiryReminders: boolean;
  announcements: boolean;
}

export interface IUser extends Document {
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  mobileNumber: string;
  profilePhoto?: string;
  address?: string;
  flatNumber?: string;
  wingOrBuilding?: string;
  accountStatus: AccountStatus;
  isEmailVerified: boolean;
  emailVerificationTokenHash?: string;
  emailVerificationExpiresAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  refreshTokens: IRefreshTokenEntry[];
  // Guard-specific fields
  employeeId?: string;
  assignedLocation?: mongoose.Types.ObjectId;
  assignedGate?: string;
  shiftStartTime?: string;
  shiftEndTime?: string;
  guardPermissions: {
    canOverrideSlot: boolean;
    canRecordCash: boolean;
    canManageVisitors: boolean;
    canReportIncidents: boolean;
  };
  // User-specific preferences
  defaultVehicle?: mongoose.Types.ObjectId;
  accessibilityRequired: boolean;
  evPreferred: boolean;
  notificationPreferences: INotificationPreferences;
  isDemoData: boolean;
  isDeleted: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["ADMIN", "SECURITY_GUARD", "USER"],
      default: "USER",
      required: true
    },
    mobileNumber: { type: String, required: true, trim: true },
    profilePhoto: { type: String, default: "" },
    address: { type: String, default: "", trim: true },
    flatNumber: { type: String, default: "", trim: true },
    wingOrBuilding: { type: String, default: "", trim: true },
    accountStatus: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "SUSPENDED"],
      default: "ACTIVE"
    },
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpiresAt: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    refreshTokens: {
      type: [
        {
          tokenHash: { type: String, required: true },
          expiresAt: { type: Date, required: true },
          createdAt: { type: Date, default: Date.now },
          userAgent: { type: String }
        }
      ],
      default: [],
      select: false
    },
    employeeId: { type: String, trim: true },
    assignedLocation: { type: Schema.Types.ObjectId, ref: "ParkingLocation" },
    assignedGate: { type: String, trim: true },
    shiftStartTime: { type: String, trim: true },
    shiftEndTime: { type: String, trim: true },
    guardPermissions: {
      canOverrideSlot: { type: Boolean, default: false },
      canRecordCash: { type: Boolean, default: true },
      canManageVisitors: { type: Boolean, default: true },
      canReportIncidents: { type: Boolean, default: true }
    },
    defaultVehicle: { type: Schema.Types.ObjectId, ref: "Vehicle" },
    accessibilityRequired: { type: Boolean, default: false },
    evPreferred: { type: Boolean, default: false },
    notificationPreferences: {
      email: { type: Boolean, default: true },
      inApp: { type: Boolean, default: true },
      bookingAlerts: { type: Boolean, default: true },
      paymentAlerts: { type: Boolean, default: true },
      expiryReminders: { type: Boolean, default: true },
      announcements: { type: Boolean, default: true }
    },
    isDemoData: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
    lastLoginAt: { type: Date }
  },
  { timestamps: true, collection: "users" }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { employeeId: 1 },
  { unique: true, partialFilterExpression: { employeeId: { $type: "string" } } }
);
userSchema.index({ role: 1, accountStatus: 1 });
userSchema.index({ assignedLocation: 1 });

export const User = mongoose.model<IUser>("User", userSchema);
