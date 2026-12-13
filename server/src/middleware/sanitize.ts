import { Request, Response, NextFunction } from "express";

function sanitizeValue(val: unknown): unknown {
  if (typeof val === "string") {
    return val.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "").trim();
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val && typeof val === "object") {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      // Prevent MongoDB operator injection ($gt, $where, etc.) and prototype pollution
      if (k.startsWith("$") || k.includes(".") || k === "__proto__" || k === "constructor") {
        continue;
      }
      clean[k] = sanitizeValue(v);
    }
    return clean;
  }
  return val;
}

export function sanitizeRequest(req: Request, _res: Response, next: NextFunction) {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === "object") {
    req.query = sanitizeValue(req.query) as any;
  }
  if (req.params && typeof req.params === "object") {
    req.params = sanitizeValue(req.params) as any;
  }
  next();
}
