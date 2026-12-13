import { z } from "zod";

const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password cannot exceed 72 characters")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must include at least one special character");

export const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: strongPasswordSchema,
  mobileNumber: z.string().min(10).max(15),
  address: z.string().max(250).optional(),
  flatNumber: z.string().max(30).optional(),
  wingOrBuilding: z.string().max(60).optional()
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, "Password is required")
});

export const forgotPasswordSchema = z.object({
  email: z.string().email()
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: strongPasswordSchema
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: strongPasswordSchema
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  mobileNumber: z.string().min(10).max(15).optional(),
  address: z.string().max(250).optional(),
  flatNumber: z.string().max(30).optional(),
  wingOrBuilding: z.string().max(60).optional(),
  accessibilityRequired: z.boolean().optional(),
  evPreferred: z.boolean().optional(),
  notificationPreferences: z
    .object({
      email: z.boolean(),
      inApp: z.boolean(),
      bookingAlerts: z.boolean(),
      paymentAlerts: z.boolean(),
      expiryReminders: z.boolean(),
      announcements: z.boolean()
    })
    .partial()
    .optional()
});
