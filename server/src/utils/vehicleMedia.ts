export function getDefaultVehiclePhotoUrl(vehicleType?: string): string {
  switch (vehicleType) {
    case "TWO_WHEELER":
      return "/vehicles/two-wheeler.jpg";
    case "FOUR_WHEELER":
    case "EV":
    case "COMMERCIAL":
    default:
      return "/vehicles/four-wheeler.jpg";
  }
}
