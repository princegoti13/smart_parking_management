import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import mongoose from "mongoose";
import { AppError } from "../utils/response.js";
import { env } from "../config/env.js";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    success: false,
    code: "NOT_FOUND",
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      details: err.details
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details: err.flatten().fieldErrors
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({
      success: false,
      code: "MONGOOSE_VALIDATION_ERROR",
      message: err.message
    });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      success: false,
      code: "INVALID_ID",
      message: `Invalid identifier for ${err.path}`
    });
  }

  if (typeof err === "object" && err !== null && "code" in err && (err as any).code === 11000) {
    const keyValue = (err as any).keyValue || {};
    const fields = Object.keys(keyValue).join(", ");
    return res.status(409).json({
      success: false,
      code: "DUPLICATE_KEY",
      message: `A record with this ${fields || "value"} already exists`
    });
  }

  const message =
    err instanceof Error ? err.message : "An unexpected internal server error occurred";

  if (env.NODE_ENV !== "test") {
    console.error("[ServerError]", err);
  }

  return res.status(500).json({
    success: false,
    code: "INTERNAL_SERVER_ERROR",
    message: env.NODE_ENV === "production" ? "Internal server error" : message
  });
}
