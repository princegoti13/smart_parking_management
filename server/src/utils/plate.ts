/**
 * Normalize Indian vehicle registration numbers before storage and comparison.
 * Example: "MH 12 - AB 1234" -> "MH12AB1234"
 */
export function normalizePlateNumber(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").trim();
}

export function isValidIndianPlate(normalized: string): boolean {
  // Standard Indian format (e.g. MH12AB1234, DL01C1234, 22BH1234AA)
  return /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{1,4}$/.test(normalized) || /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/.test(normalized);
}

export function formatPlateForDisplay(normalized: string): string {
  const clean = normalizePlateNumber(normalized);
  const match = clean.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/);
  if (!match) return clean;
  return `${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
}
