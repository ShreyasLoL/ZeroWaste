import type {
  Allergen,
  DietaryTag,
  DonationCategory,
  QuantityUnit,
  StorageCondition,
  VehicleType,
} from '@/types/domain';

const numberFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatInteger(value: number): string {
  return integerFormatter.format(Math.round(value));
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return timeFormatter.format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return dateTimeFormatter.format(date);
}

export function formatTimeWindow(startIso: string, endIso: string): string {
  return `${formatTime(startIso)} – ${formatTime(endIso)}`;
}

export function formatRemainingDuration(expiresAtIso: string, nowMs: number = Date.now()): {
  label: string;
  minutesRemaining: number;
  isUrgent: boolean;
  isExpired: boolean;
} {
  const expiresMs = new Date(expiresAtIso).getTime();
  if (Number.isNaN(expiresMs)) {
    return { label: 'Unknown window', minutesRemaining: 0, isUrgent: true, isExpired: false };
  }
  const diffMin = Math.round((expiresMs - nowMs) / 60_000);
  if (diffMin <= 0) {
    return { label: 'Window elapsed', minutesRemaining: diffMin, isUrgent: true, isExpired: true };
  }
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  const label = hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
  return {
    label,
    minutesRemaining: diffMin,
    isUrgent: diffMin <= 120,
    isExpired: false,
  };
}

export function formatQuantity(value: number, unit: QuantityUnit): string {
  const unitLabels: Record<QuantityUnit, string> = {
    kg: 'kg',
    trays: value === 1 ? 'tray' : 'trays',
    portions: value === 1 ? 'portion' : 'portions',
    boxes: value === 1 ? 'box' : 'boxes',
  };
  return `${formatNumber(value)} ${unitLabels[unit]}`;
}

export const CATEGORY_LABELS: Record<DonationCategory, string> = {
  cooked_meals: 'Cooked meals',
  bakery_pastry: 'Bakery & pastry',
  fresh_produce: 'Fresh produce',
  packaged_dry: 'Packaged dry goods',
  dairy_chilled: 'Chilled dairy',
};

export const STORAGE_LABELS: Record<StorageCondition, string> = {
  hot_held_above_60c: 'Hot-held (≥ 60 °C)',
  refrigerated_below_5c: 'Refrigerated (≤ 5 °C)',
  ambient_dry: 'Ambient dry storage',
  frozen_below_minus18c: 'Frozen (≤ −18 °C)',
};

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  gluten: 'Gluten',
  dairy: 'Dairy',
  nuts: 'Tree nuts / peanuts',
  soy: 'Soy',
  eggs: 'Eggs',
  sesame: 'Sesame',
  shellfish: 'Shellfish',
};

export const DIETARY_LABELS: Record<DietaryTag, string> = {
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  halal_friendly: 'Halal-friendly',
  jain_friendly: 'Jain-friendly',
  gluten_free: 'Gluten-free',
};

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  insulated_van: 'Insulated van',
  cargo_bike: 'Insulated cargo bike',
  refrigerated_truck: 'Refrigerated box truck',
  sedan_totes: 'Passenger car + thermal totes',
};

export function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
