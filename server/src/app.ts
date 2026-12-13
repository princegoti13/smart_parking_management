import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { sanitizeRequest } from "./middleware/sanitize.js";
import { uploadsRootDir } from "./middleware/upload.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import guardRoutes from "./routes/guardRoutes.js";
import locationRoutes from "./routes/locationRoutes.js";
import floorRoutes from "./routes/floorRoutes.js";
import zoneRoutes from "./routes/zoneRoutes.js";
import slotRoutes from "./routes/slotRoutes.js";
import vehicleRoutes from "./routes/vehicleRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import sessionRoutes, { entryRouter, exitRouter } from "./routes/sessionRoutes.js";
import visitorRoutes from "./routes/visitorRoutes.js";
import passRoutes from "./routes/passRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import invoiceRoutes from "./routes/invoiceRoutes.js";
import { pricingRouter, couponRouter } from "./routes/pricingRoutes.js";
import subscriptionRoutes from "./routes/subscriptionRoutes.js";
import { complaintRouter, incidentRouter } from "./routes/complaintRoutes.js";
import { notificationRouter, messageRouter } from "./routes/communicationRoutes.js";
import { analyticsRouter, reportRouter } from "./routes/analyticsRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import { settingsRouter, auditLogRouter, healthRouter } from "./routes/systemRoutes.js";

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" }
    })
  );

  const allowedOrigins = env.CLIENT_URL.split(",").map((s) => s.trim());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        return cb(new Error("CORS origin not allowed"));
      },
      credentials: true
    })
  );

  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(sanitizeRequest);

  if (env.NODE_ENV === "development") {
    app.use(morgan("dev"));
  }

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === "test" ? 5000 : 800,
    standardHeaders: true,
    legacyHeaders: false
  });
  app.use("/api", apiLimiter);

  // Serve uploaded files safely
  app.use("/uploads", express.static(uploadsRootDir));

  // Mount all REST APIs
  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/guards", guardRoutes);
  app.use("/api/locations", locationRoutes);
  app.use("/api/floors", floorRoutes);
  app.use("/api/zones", zoneRoutes);
  app.use("/api/slots", slotRoutes);
  app.use("/api/vehicles", vehicleRoutes);
  app.use("/api/bookings", bookingRoutes);
  app.use("/api/parking-sessions", sessionRoutes);
  app.use("/api/entry", entryRouter);
  app.use("/api/exit", exitRouter);
  app.use("/api/visitors", visitorRoutes);
  app.use("/api/parking-passes", passRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/invoices", invoiceRoutes);
  app.use("/api/pricing", pricingRouter);
  app.use("/api/coupons", couponRouter);
  app.use("/api/subscriptions", subscriptionRoutes);
  app.use("/api/complaints", complaintRouter);
  app.use("/api/incidents", incidentRouter);
  app.use("/api/notifications", notificationRouter);
  app.use("/api/messages", messageRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/reports", reportRouter);
  app.use("/api/ai", aiRoutes);
  app.use("/api/settings", settingsRouter);
  app.use("/api/audit-logs", auditLogRouter);
  app.use("/api/health", healthRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
