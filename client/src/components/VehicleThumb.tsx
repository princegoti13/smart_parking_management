import { useState } from "react";
import { cn } from "./ui/primitives";

export function resolveVehicleThumbSrc(params: {
  vehicleType?: string;
  slotCategory?: string;
  compatibleVehicleTypes?: string[];
  photoUrl?: string;
}): string {
  if (params.photoUrl && params.photoUrl.trim()) {
    return params.photoUrl;
  }
  if (
    params.vehicleType === "TWO_WHEELER" ||
    params.slotCategory === "TWO_WHEELER" ||
    (params.compatibleVehicleTypes?.length === 1 &&
      params.compatibleVehicleTypes[0] === "TWO_WHEELER")
  ) {
    return "/vehicles/two-wheeler.jpg";
  }
  return "/vehicles/four-wheeler.jpg";
}

export function VehicleThumb({
  vehicleType,
  slotCategory,
  compatibleVehicleTypes,
  photoUrl,
  size = "sm",
  className,
  alt
}: {
  vehicleType?: string;
  slotCategory?: string;
  compatibleVehicleTypes?: string[];
  photoUrl?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  alt?: string;
}) {
  const defaultFallback = resolveVehicleThumbSrc({
    vehicleType,
    slotCategory,
    compatibleVehicleTypes
  });
  const initialSrc = resolveVehicleThumbSrc({
    vehicleType,
    slotCategory,
    compatibleVehicleTypes,
    photoUrl
  });
  const [src, setSrc] = useState(initialSrc);

  // Sync if props change (e.g. switching selected vehicle type in a form)
  const resolved = photoUrl?.trim() ? photoUrl : defaultFallback;
  const displaySrc = src === defaultFallback || src === initialSrc ? resolved : src;

  const sizeClasses: Record<string, string> = {
    xs: "h-7 w-10 rounded-md",
    sm: "h-9 w-14 rounded-lg",
    md: "h-12 w-16 rounded-xl",
    lg: "h-16 w-24 rounded-xl"
  };

  const label =
    alt ||
    (defaultFallback.includes("two-wheeler") ? "Two-Wheeler" : "Four-Wheeler");

  return (
    <img
      src={displaySrc}
      alt={label}
      loading="lazy"
      onError={() => {
        if (src !== defaultFallback) setSrc(defaultFallback);
      }}
      className={cn(
        "object-cover bg-white border border-slate-200 dark:border-slate-700 shrink-0 shadow-xs",
        sizeClasses[size],
        className
      )}
    />
  );
}
