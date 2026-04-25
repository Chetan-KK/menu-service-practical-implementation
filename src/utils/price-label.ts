/**
 * Shared price-label normalization utilities.
 */

const RESERVED_PRICE_LABELS = new Set([
  "full",
  "half",
  "custom_label",
  "custom_price",
]);

function normalizePriceLabel(rawLabel: string): string | null {
  if (!rawLabel) {
    return null;
  }

  const trimmed = rawLabel.trim();
  if (!trimmed) {
    return null;
  }

  // Backward compatibility aliases (case-insensitive)
  const lower = trimmed.toLowerCase();
  if (lower === "full" || lower === "fullprice" || lower === "full_price") {
    return "full";
  }
  if (lower === "half" || lower === "halfprice" || lower === "half_price") {
    return "half";
  }

  // Preserve user-facing labels as-is (including case and spaces)
  // while still enforcing a safe character set.
  if (!/^[A-Za-z][A-Za-z0-9 _-]{0,49}$/.test(trimmed)) {
    return null;
  }

  // Normalize repeated whitespace only.
  return trimmed.replace(/\s{2,}/g, " ");
}

function isReservedPriceLabel(label: string): boolean {
  if (!label) {
    return false;
  }
  return RESERVED_PRICE_LABELS.has(label.toLowerCase());
}

export {
  normalizePriceLabel,
  isReservedPriceLabel,
};
