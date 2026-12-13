import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required")
    .default("mongodb://127.0.0.1:27017/smart_parking_management"),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET must be at least 16 characters")
    .default("dev-smart-parking-jwt-secret-key-2026-secure-min32"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16, "JWT_REFRESH_SECRET must be at least 16 characters")
    .default("dev-smart-parking-refresh-secret-key-2026-secure-min32"),
  CLIENT_URL: z.string().default("http://localhost:5173"),
  APP_TIMEZONE: z.string().default("Asia/Kolkata"),
  AI_SERVICE_URL: z.string().default("http://localhost:8000"),
  OPENAI_API_KEY: z.string().optional().default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
  RAZORPAY_KEY_ID: z.string().optional().default(""),
  RAZORPAY_KEY_SECRET: z.string().optional().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().optional().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  ADMIN_EMAIL: z.string().email().optional().default("admin@parksmart.local"),
  ADMIN_PASSWORD: z.string().optional().default("")
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  throw new Error("Environment variable validation failed");
}

if (parsed.data.NODE_ENV === "production") {
  if (
    parsed.data.JWT_SECRET.includes("dev-") ||
    parsed.data.JWT_REFRESH_SECRET.includes("dev-")
  ) {
    throw new Error("Production requires non-default JWT_SECRET and JWT_REFRESH_SECRET");
  }
}

export const env = parsed.data;
