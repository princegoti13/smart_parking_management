export type UserRole = "ADMIN" | "SECURITY_GUARD" | "USER";
export type SlotStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "MAINTENANCE" | "DISABLED";
export type VehicleType = "TWO_WHEELER" | "FOUR_WHEELER" | "EV" | "COMMERCIAL";

export interface User {
  _id: string;
  fullName: string;
  email: string;
  role: UserRole;
  mobileNumber: string;
  profilePhoto?: string;
  address?: string;
  flatNumber?: string;
  wingOrBuilding?: string;
  accountStatus: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  isEmailVerified: boolean;
  employeeId?: string;
  assignedLocation?: { _id: string; name: string; code: string } | string;
  assignedGate?: string;
  shiftStartTime?: string;
  shiftEndTime?: string;
  guardPermissions?: {
    canOverrideSlot: boolean;
    canRecordCash: boolean;
    canManageVisitors: boolean;
    canReportIncidents: boolean;
  };
  accessibilityRequired?: boolean;
  evPreferred?: boolean;
  notificationPreferences?: {
    email: boolean;
    inApp: boolean;
    bookingAlerts: boolean;
    paymentAlerts: boolean;
    expiryReminders: boolean;
    announcements: boolean;
  };
  createdAt: string;
}

export interface ParkingLocation {
  _id: string;
  name: string;
  code: string;
  facilityType: string;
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
  slotSummary?: {
    total: number;
    AVAILABLE: number;
    OCCUPIED: number;
    RESERVED: number;
    MAINTENANCE: number;
    DISABLED: number;
  };
}

export interface ParkingSlot {
  _id: string;
  locationId: any;
  floorId: any;
  zoneId: any;
  slotNumber: string;
  status: SlotStatus;
  category: string;
  compatibleVehicleTypes: VehicleType[];
  hourlyRatePaise?: number;
  hasEvCharger: boolean;
  isAccessible: boolean;
  distanceFromGateMeters: number;
  assignedResidentId?: any;
  currentSessionId?: any;
  currentBookingId?: any;
  maintenanceReason?: string;
  isActive: boolean;
}

export interface Vehicle {
  _id: string;
  ownerId: any;
  registrationNumber: string;
  vehicleType: VehicleType;
  brand: string;
  vehicleModel: string;
  color: string;
  photoUrl?: string;
  registrationStatus: "AUTHORIZED" | "PENDING" | "BLOCKED";
  blockReason?: string;
  assignedSlotId?: any;
  isDefault: boolean;
}
