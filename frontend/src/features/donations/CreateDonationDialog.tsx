import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { ArrowLeft, ArrowRight, Check, ImagePlus, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import {
  analyzeSurplusIntake,
  extractSurplusFromTextLocal,
  type AiIntakeResult,
} from '@/lib/aiIntakeAssistant';
import {
  DISH_CATALOG,
  preloadFoodVisionModel,
  type FoodVisionPrediction,
} from '@/lib/foodVisionModel';
import {
  ALLERGEN_LABELS,
  CATEGORY_LABELS,
  DIETARY_LABELS,
  STORAGE_LABELS,
  toDatetimeLocalValue,
} from '@/lib/format';
import { evaluatePreliminaryScreening } from '@/lib/screening';
import type {
  Allergen,
  DietaryTag,
  Donation,
  DonationCategory,
  Organization,
  QuantityUnit,
  StorageCondition,
} from '@/types/domain';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ScreeningPanel } from './ScreeningPanel';

interface CreateDonationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  donor: Organization;
  initialTemplate?: Donation | null;
  onCreated?: (donation: Donation) => void;
}

const ALLERGENS = Object.keys(ALLERGEN_LABELS) as Allergen[];
const DIETARY_TAGS = Object.keys(DIETARY_LABELS) as DietaryTag[];

const KITCHEN_NOTE_PRESETS = [
  {
    label: 'Paneer biryani · 15 kg',
    note: '15 kg paneer biryani and 40 rotis from lunch buffet, kept warm since 45 mins ago',
  },
  {
    label: 'Masala dosa · 40 portions',
    note: '40 portions masala dosa with coconut chutney & sambar, kept hot 30 mins ago',
  },
  {
    label: 'Bakery croissants · 3 trays',
    note: '3 trays assorted butter croissants & buns, ambient dry, baked 2 hours ago',
  },
] as const;

const SERVINGS_PER_UNIT: Record<QuantityUnit, number> = {
  kg: 3.5,
  trays: 18,
  portions: 1,
  boxes: 10,
};

function estimateServingsForQuantity(qty: number, unit: QuantityUnit): string {
  const ratio = SERVINGS_PER_UNIT[unit] ?? 1;
  return String(Math.max(1, Math.round(qty * ratio)));
}

const DEFAULT_HANDLING_BY_STORAGE: Record<StorageCondition, string> = {
  hot_held_above_60c:
    'Packed in sealed stainless food pans; maintain above 60 °C or chill rapidly on arrival.',
  refrigerated_below_5c:
    'Chilled in sealed food-grade tubs at ≤ 5 °C; transport in insulated cold boxes.',
  ambient_dry:
    'Sealed dry bakery/pantry cartons; keep away from heat and moisture during transit.',
  frozen_below_minus18c:
    'Solidly frozen in sealed thermal containers at ≤ −18 °C; maintain cold chain.',
};

const DEFAULT_HANDLING_SET = new Set(Object.values(DEFAULT_HANDLING_BY_STORAGE));

function formatDraftKitchenNote(result: AiIntakeResult): string {
  const dishOrTitle = result.visionPrediction?.dishLabel ?? result.title;
  const storagePhrase =
    result.storageCondition === 'hot_held_above_60c'
      ? 'kept hot'
      : result.storageCondition === 'refrigerated_below_5c'
        ? 'chilled'
        : result.storageCondition === 'frozen_below_minus18c'
          ? 'frozen'
          : 'ambient dry';
  const minsAgo = Math.max(5, Math.round(result.preparedHoursAgo * 60));
  const allergenClause =
    result.allergens.length > 0 ? `, contains ${result.allergens.join(', ')}` : '';
  return `${dishOrTitle}, ${result.quantityValue} ${result.quantityUnit} (${result.totalServings} servings), ${storagePhrase}, prepared ${minsAgo} mins ago${allergenClause}`;
}

export function CreateDonationDialog({
  open,
  onOpenChange,
  donor,
  initialTemplate = null,
  onCreated,
}: CreateDonationDialogProps) {
  const createDonation = usePlatformStore((s) => s.createDonation);

  const now = Date.now();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DonationCategory>('cooked_meals');
  const [quantityValue, setQuantityValue] = useState('15');
  const [quantityUnit, setQuantityUnit] = useState<QuantityUnit>('kg');
  const [totalServings, setTotalServings] = useState('50');
  const [servingsManual, setServingsManual] = useState(false);
  const [dietaryTags, setDietaryTags] = useState<DietaryTag[]>(['vegetarian']);

  const [aiNote, setAiNote] = useState('');
  const [aiImageName, setAiImageName] = useState<string | null>(null);
  const [aiImageData, setAiImageData] = useState<{ base64: string; mimeType: string } | null>(null);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);
  const [pendingAiResult, setPendingAiResult] = useState<AiIntakeResult | null>(null);
  const [aiApplied, setAiApplied] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{
    engine: string;
    visualFreshnessNote: string | null;
    visionPrediction?: FoodVisionPrediction;
    warnings: string[];
    disclaimer: string;
  } | null>(null);
  const aiFileInputRef = useRef<HTMLInputElement | null>(null);

  const [preparedAt, setPreparedAt] = useState(() =>
    toDatetimeLocalValue(new Date(now - 45 * 60_000).toISOString()),
  );
  const [storageCondition, setStorageCondition] = useState<StorageCondition>('hot_held_above_60c');
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [handlingNotes, setHandlingNotes] = useState(
    DEFAULT_HANDLING_BY_STORAGE.hot_held_above_60c,
  );

  const [locationLabel, setLocationLabel] = useState(donor.addressLabel);
  const [pickupStart, setPickupStart] = useState(() =>
    toDatetimeLocalValue(new Date(now + 15 * 60_000).toISOString()),
  );
  const [pickupEnd, setPickupEnd] = useState(() =>
    toDatetimeLocalValue(new Date(now + 2.5 * 3_600_000).toISOString()),
  );
  const [expiresAt, setExpiresAt] = useState(() =>
    toDatetimeLocalValue(new Date(now + 3 * 3_600_000).toISOString()),
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const titleRef = useRef<HTMLInputElement | null>(null);
  const qtyRef = useRef<HTMLInputElement | null>(null);
  const servingsRef = useRef<HTMLInputElement | null>(null);
  const preparedRef = useRef<HTMLInputElement | null>(null);
  const locationRef = useRef<HTMLInputElement | null>(null);
  const pickupEndRef = useRef<HTMLInputElement | null>(null);
  const expiresRef = useRef<HTMLInputElement | null>(null);

  const resetDefaults = useCallback(
    (template?: Donation | null) => {
      const t = Date.now();
      setStep(1);
      if (template) {
        setTitle(template.title);
        setCategory(template.category);
        setQuantityValue(String(template.quantityValue));
        setQuantityUnit(template.quantityUnit);
        setTotalServings(String(template.totalServings));
        setServingsManual(true);
        setDietaryTags(template.dietaryTags.slice());
        setStorageCondition(template.storageCondition);
        setAllergens(template.allergens.slice());
        setHandlingNotes(template.handlingNotes);
        setLocationLabel(template.locationLabel || donor.addressLabel);
      } else {
        setTitle('');
        setCategory('cooked_meals');
        setQuantityValue('15');
        setQuantityUnit('kg');
        setTotalServings('50');
        setServingsManual(false);
        setDietaryTags(['vegetarian']);
        setStorageCondition('hot_held_above_60c');
        setAllergens([]);
        setHandlingNotes(DEFAULT_HANDLING_BY_STORAGE.hot_held_above_60c);
        setLocationLabel(donor.addressLabel);
      }
      setPreparedAt(toDatetimeLocalValue(new Date(t - 45 * 60_000).toISOString()));
      setPickupStart(toDatetimeLocalValue(new Date(t + 15 * 60_000).toISOString()));
      setPickupEnd(toDatetimeLocalValue(new Date(t + 2.5 * 3_600_000).toISOString()));
      setExpiresAt(toDatetimeLocalValue(new Date(t + 3 * 3_600_000).toISOString()));
      setFieldErrors({});
      setAiNote('');
      setAiImageName(null);
      setAiImageData(null);
      setIsDraggingPhoto(false);
      setAiRunning(false);
      setPendingAiResult(null);
      setAiApplied(false);
      setAiFeedback(null);
    },
    [donor.addressLabel],
  );

  useEffect(() => {
    if (open) {
      resetDefaults(initialTemplate);
    }
  }, [open, donor.id, initialTemplate, resetDefaults]);

  const livePreviewScreening = useMemo(() => {
    const safeIso = (val: string, fallbackOffsetMs: number) => {
      const ms = new Date(val).getTime();
      return Number.isNaN(ms) ? new Date(Date.now() + fallbackOffsetMs).toISOString() : new Date(ms).toISOString();
    };
    return evaluatePreliminaryScreening({
      category,
      storageCondition,
      preparedAt: safeIso(preparedAt, -45 * 60_000),
      pickupWindowStart: safeIso(pickupStart, 15 * 60_000),
      pickupWindowEnd: safeIso(pickupEnd, 2.5 * 3_600_000),
      expiresAt: safeIso(expiresAt, 3 * 3_600_000),
      totalServings: Math.max(1, Number(totalServings) || 1),
      handlingNotes,
      allergens,
    });
  }, [category, storageCondition, preparedAt, pickupStart, pickupEnd, expiresAt, totalServings, handlingNotes, allergens]);

  const validateStep1 = (): boolean => {
    const errors: Record<string, string> = {};
    if (title.trim().length < 4) {
      errors.title = 'Enter a descriptive food item name (at least 4 characters).';
    }
    const qty = Number(quantityValue);
    if (!Number.isFinite(qty) || qty <= 0) {
      errors.quantityValue = 'Quantity must be greater than 0.';
    }
    const servings = Number(totalServings);
    if (!Number.isInteger(servings) || servings <= 0 || servings > 5000) {
      errors.totalServings = 'Estimated servings must be a whole number between 1 and 5,000.';
    }
    setFieldErrors(errors);
    if (errors.title) titleRef.current?.focus();
    else if (errors.quantityValue) qtyRef.current?.focus();
    else if (errors.totalServings) servingsRef.current?.focus();
    return Object.keys(errors).length === 0;
  };

  const validateStep2 = (): boolean => {
    const errors: Record<string, string> = {};
    const prepMs = new Date(preparedAt).getTime();
    if (Number.isNaN(prepMs)) {
      errors.preparedAt = 'Enter a valid preparation date and time.';
    } else if (prepMs > Date.now() + 5 * 60_000) {
      errors.preparedAt = 'Preparation time cannot be in the future.';
    }
    setFieldErrors(errors);
    if (errors.preparedAt) preparedRef.current?.focus();
    return Object.keys(errors).length === 0;
  };

  const validateStep3 = (): boolean => {
    const errors: Record<string, string> = {};
    if (locationLabel.trim().length < 4) {
      errors.locationLabel = 'Provide a loading bay or pickup entrance.';
    }
    const startMs = new Date(pickupStart).getTime();
    const endMs = new Date(pickupEnd).getTime();
    const expMs = new Date(expiresAt).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      errors.pickupEnd = 'Pickup end time must be after pickup start time.';
    }
    if (Number.isNaN(expMs) || expMs <= Date.now()) {
      errors.expiresAt = 'Collection deadline must be in the future.';
    } else if (!Number.isNaN(endMs) && expMs < endMs) {
      errors.expiresAt = 'Expiry deadline cannot be earlier than the pickup window end.';
    }
    setFieldErrors(errors);
    if (errors.locationLabel) locationRef.current?.focus();
    else if (errors.pickupEnd) pickupEndRef.current?.focus();
    else if (errors.expiresAt) expiresRef.current?.focus();
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep3()) return;

    setSubmitting(true);
    try {
      const donation = await createDonation({
        donorId: donor.id,
        title: title.trim(),
        category,
        quantityValue: Number(quantityValue),
        quantityUnit,
        totalServings: Number(totalServings),
        preparedAt: new Date(preparedAt).toISOString(),
        pickupWindowStart: new Date(pickupStart).toISOString(),
        pickupWindowEnd: new Date(pickupEnd).toISOString(),
        expiresAt: new Date(expiresAt).toISOString(),
        storageCondition,
        allergens,
        dietaryTags,
        locationLabel: locationLabel.trim(),
        handlingNotes: handlingNotes.trim(),
      });

      if (donation.status === 'available') {
        toast.success(`Listed "${donation.title}" (${donation.totalServings} servings)`, {
          description: 'Eligible under preliminary screening rules and published to NGO feed.',
        });
      } else if (donation.status === 'requires_review') {
        toast.warning(`"${donation.title}" flagged for manual review`, {
          description: 'Review holding duration or window before releasing to NGOs.',
        });
      } else {
        toast.error(`"${donation.title}" marked ineligible`, {
          description: 'Did not pass configured preliminary storage/holding thresholds.',
        });
      }

      onCreated?.(donation);
      onOpenChange(false);
      resetDefaults();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create donation.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleAllergen = (item: Allergen) => {
    setAllergens((prev) => (prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]));
  };

  const toggleDietary = (item: DietaryTag) => {
    setDietaryTags((prev) => (prev.includes(item) ? prev.filter((t) => t !== item) : [...prev, item]));
  };

  const loadPhotoFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please select a JPEG, PNG, or WebP food photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Please pick a photo smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      setAiImageName(file.name);
      setAiImageData({
        base64,
        mimeType: file.type || 'image/jpeg',
      });
      preloadFoodVisionModel();
    };
    reader.readAsDataURL(file);
  };

  const handleAiPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadPhotoFile(file);
  };

  const buildEngineLabel = (result: AiIntakeResult) =>
    result.engine === 'gemini-2.5-flash'
      ? 'Gemini 2.5 Flash (Vision + NLP)'
      : result.engine === 'on-device-vision-cnn'
        ? `On-Device Vision CNN (${result.visionPrediction?.gpuTrainedOn ?? 'Colab GPU'})`
        : 'Local Kitchen NLP Extractor';

  const handleAiExtract = async () => {
    if (!aiNote.trim() && !aiImageData) {
      toast.error('Describe the food batch or attach a photo first.');
      return;
    }
    setAiRunning(true);
    try {
      const result = await analyzeSurplusIntake({
        note: aiNote,
        imageBase64: aiImageData?.base64,
        imageMimeType: aiImageData?.mimeType,
      });
      if (!aiNote.trim()) {
        setAiNote(formatDraftKitchenNote(result));
      }
      setPendingAiResult(result);
      setAiApplied(false);
      setAiFeedback({
        engine: buildEngineLabel(result),
        visualFreshnessNote: result.visualFreshnessNote,
        visionPrediction: result.visionPrediction,
        warnings: result.warnings,
        disclaimer: result.disclaimer,
      });
      toast.info('Food identified — review the note and click Confirm & auto-fill');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to analyze note.');
    } finally {
      setAiRunning(false);
    }
  };

  const handleSelectAlternateDish = (dishKey: string) => {
    if (!pendingAiResult?.visionPrediction) return;
    const entry = DISH_CATALOG.find((d) => d.key === dishKey);
    if (!entry) return;
    const matchedScore =
      pendingAiResult.visionPrediction.topDishes.find((d) => d.key === dishKey)?.confidencePct ??
      pendingAiResult.visionPrediction.dishConfidencePct;
    const updatedVision: FoodVisionPrediction = {
      ...pendingAiResult.visionPrediction,
      predictedDishKey: entry.key,
      dishLabel: entry.label,
      dishConfidencePct: matchedScore,
      predictedCategory: entry.category,
      categoryLabel: CATEGORY_LABELS[entry.category],
      suggestedStorage: entry.storage,
      suggestedAllergens: entry.allergens.slice(),
      suggestedDietaryTags: entry.dietaryTags.slice(),
    };
    const updatedResult: AiIntakeResult = {
      ...pendingAiResult,
      title: `${entry.label} batch`,
      category: entry.category,
      storageCondition: entry.storage,
      allergens: entry.allergens.slice(),
      dietaryTags: entry.dietaryTags.slice(),
      visionPrediction: updatedVision,
    };
    setPendingAiResult(updatedResult);
    setAiNote(formatDraftKitchenNote(updatedResult));
    setAiApplied(false);
    setAiFeedback((prev) => (prev ? { ...prev, visionPrediction: updatedVision } : prev));
  };

  const handleConfirmAiFill = () => {
    if (!pendingAiResult) return;
    const rawNote = aiNote.trim();
    const edited = rawNote ? extractSurplusFromTextLocal(rawNote, false) : null;
    const draftDishMatch = rawNote.match(
      /^([^,]{3,80}),\s*\d+(?:\.\d+)?\s*(?:kg|kilograms?|trays?|boxes?|box|portions?|servings?|plates?|packs?)\b/i,
    );
    const finalTitle = draftDishMatch?.[1]?.trim() || edited?.title || pendingAiResult.title;

    const dishChangedFromPrediction =
      Boolean(pendingAiResult.visionPrediction) &&
      finalTitle.toLowerCase() !== pendingAiResult.visionPrediction!.dishLabel.toLowerCase();
    const finalCategory =
      dishChangedFromPrediction && edited && edited.category !== 'cooked_meals'
        ? edited.category
        : pendingAiResult.category;

    const hasMeatInNote = /\b(chicken|mutton|lamb|fish|meat|prawn|shrimp|beef|pork|egg|eggs)\b/i.test(
      rawNote,
    );
    const rawDietary = Array.from(
      new Set([...(pendingAiResult.dietaryTags ?? []), ...(edited?.dietaryTags ?? [])]),
    );
    const finalDietary = hasMeatInNote
      ? rawDietary.filter((t) => t !== 'vegetarian' && t !== 'vegan')
      : rawDietary;

    const finalAllergens = Array.from(
      new Set([...(edited?.allergens ?? []), ...pendingAiResult.allergens]),
    );

    setTitle(finalTitle);
    setCategory(finalCategory);
    setQuantityValue(String(edited?.quantityValue ?? pendingAiResult.quantityValue));
    setQuantityUnit(edited?.quantityUnit ?? pendingAiResult.quantityUnit);
    setTotalServings(String(edited?.totalServings ?? pendingAiResult.totalServings));
    setServingsManual(true);
    setStorageCondition(edited?.storageCondition ?? pendingAiResult.storageCondition);
    const hrs = edited?.preparedHoursAgo ?? pendingAiResult.preparedHoursAgo;
    setPreparedAt(toDatetimeLocalValue(new Date(Date.now() - hrs * 3_600_000).toISOString()));
    setAllergens(finalAllergens);
    setDietaryTags(finalDietary);
    setHandlingNotes(edited?.handlingNotes ?? pendingAiResult.handlingNotes);
    setFieldErrors({});
    setAiApplied(true);
    toast.success('Auto-filled form from confirmed identification', {
      description: 'Verify holding temperature, servings, and allergens before publishing.',
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) resetDefaults();
      }}
      title="Log surplus food donation"
      description={`${donor.name} · ${donor.neighborhood}`}
    >
      {/* Progress indicator */}
      <ol className="mb-5 grid grid-cols-3 gap-2" aria-label="Donation workflow steps">
        {[
          { num: 1, label: 'Food & quantity' },
          { num: 2, label: 'Storage & allergens' },
          { num: 3, label: 'Pickup & screening' },
        ].map((item) => {
          const active = step === item.num;
          const completed = step > item.num;
          const baseClasses = clsx(
            'flex w-full items-center gap-2 rounded-[var(--zw-radius-control)] border px-3 py-2 text-left text-[13px]',
            active && 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/55 font-semibold text-[var(--zw-oxblood)]',
            completed &&
              'border-[var(--zw-success-border)] bg-[var(--zw-success-bg)]/50 text-[var(--zw-success-fg)] cursor-pointer transition-[border-color,background-color] duration-150 hover:border-[var(--zw-oxblood)]',
            !active && !completed && 'border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink-muted)]',
          );
          const content = (
            <>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] tabular-nums">
                {completed ? <Check className="h-3 w-3" aria-hidden="true" /> : item.num}
              </span>
              <span className="truncate">{item.label}</span>
            </>
          );
          return (
            <li key={item.num}>
              {completed ? (
                <button
                  type="button"
                  onClick={() => {
                    setStep(item.num as 1 | 2 | 3);
                  }}
                  className={baseClasses}
                >
                  {content}
                </button>
              ) : (
                <div className={baseClasses}>{content}</div>
              )}
            </li>
          );
        })}
      </ol>

      <form onSubmit={handleSubmit} className="space-y-4">
        {step === 1 && (
          <div className="space-y-4">
            {initialTemplate && (
              <p className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-3 py-1.5 text-[12px] text-[var(--zw-ink-muted)]">
                Prefilled from previous batch — verify quantities and times.
              </p>
            )}

            {/* Optional AI Quick-Fill (kitchen note or food tray photo) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(true);
              }}
              onDragLeave={() => setIsDraggingPhoto(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) loadPhotoFile(dropped);
              }}
              className={clsx(
                'rounded-[var(--zw-radius-card)] border p-3 space-y-2.5 transition-[border-color,background-color] duration-150',
                isDraggingPhoto
                  ? 'border-dashed border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/55'
                  : 'border-[var(--zw-dusty-rose)]/70 bg-[var(--zw-rose-wash)]/30',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--zw-oxblood)]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Quick-Fill
                </span>
                {isDraggingPhoto && (
                  <span className="text-[11.5px] font-medium text-[var(--zw-oxblood)]">
                    Drop tray photo to analyze
                  </span>
                )}
              </div>

              <label htmlFor="ai-intake-note" className="sr-only">
                Describe surplus food batch for AI extraction
              </label>
              <textarea
                id="ai-intake-note"
                rows={2}
                value={aiNote}
                onChange={(e) => {
                  setAiNote(e.target.value);
                  if (aiApplied) setAiApplied(false);
                }}
                placeholder="Describe food, quantity, and time cooked, or attach a tray photo…"
                className="w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[13px] text-[var(--zw-ink)]"
              />

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-[var(--zw-ink-muted)]">Quick samples:</span>
                {KITCHEN_NOTE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setAiNote(preset.note);
                      setAiApplied(false);
                    }}
                    className="min-h-[26px] rounded-full border border-[var(--zw-border)] bg-[var(--zw-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--zw-ink)] transition-[border-color,color,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-oxblood)] hover:text-[var(--zw-oxblood)] active:scale-[0.97] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={aiFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAiPhotoSelect}
                    className="sr-only"
                    aria-label="Upload tray photo for AI inspection"
                  />
                  <button
                    type="button"
                    onClick={() => aiFileInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 text-[12px] font-medium text-[var(--zw-ink)] hover:border-[var(--zw-oxblood)] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[var(--zw-oxblood)]" aria-hidden="true" />
                    {aiImageName ? 'Change photo' : 'Add photo'}
                  </button>
                  {aiImageName && (
                    <div className="inline-flex items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] p-1 pr-2 text-[11.5px] text-[var(--zw-ink)]">
                      {aiImageData && (
                        <img
                          src={`data:${aiImageData.mimeType};base64,${aiImageData.base64}`}
                          alt={aiImageName}
                          className="h-14 w-14 shrink-0 rounded-[calc(var(--zw-radius-control)-2px)] border border-[var(--zw-border)] object-cover"
                        />
                      )}
                      <span className="max-w-[140px] truncate font-medium">{aiImageName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAiImageName(null);
                          setAiImageData(null);
                          if (aiFileInputRef.current) aiFileInputRef.current.value = '';
                        }}
                        aria-label="Remove attached photo"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--zw-ink-muted)] hover:bg-[var(--zw-canvas)] hover:text-[var(--zw-ink)] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={aiRunning}
                  onClick={handleAiExtract}
                  disabled={!aiNote.trim() && !aiImageData}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {aiRunning ? 'Analyzing…' : 'Identify & draft'}
                </Button>
              </div>

              {aiFeedback && (
                <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)]/90 px-3 py-2.5 text-[11.5px] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--zw-ink)]">
                      Identified via {aiFeedback.engine}
                    </span>
                    <span className="text-[var(--zw-ink-muted)]">
                      {aiFeedback.visionPrediction
                        ? aiFeedback.visionPrediction.ttaViews
                          ? `${aiFeedback.visionPrediction.ttaViews}-view TTA · ${aiFeedback.visionPrediction.inferenceMs} ms`
                          : `${aiFeedback.visionPrediction.inferenceMs} ms on-device`
                        : 'Confirm below to fill form'}
                    </span>
                  </div>
                  {aiFeedback.visionPrediction && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="oxblood">
                          {aiFeedback.visionPrediction.dishLabel} · {aiFeedback.visionPrediction.dishConfidencePct}%
                        </Badge>
                        <Badge tone="info">
                          {aiFeedback.visionPrediction.categoryLabel}
                        </Badge>
                        <Badge
                          tone={
                            aiFeedback.visionPrediction.freshnessStatus === 'spoilage_concern'
                              ? 'error'
                              : aiFeedback.visionPrediction.freshnessStatus === 'inspect_closely'
                                ? 'review'
                                : 'success'
                          }
                        >
                          {aiFeedback.visionPrediction.freshnessStatus === 'spoilage_concern'
                            ? `Spoilage warning · ${aiFeedback.visionPrediction.freshnessScorePct}%`
                            : aiFeedback.visionPrediction.freshnessStatus === 'inspect_closely'
                              ? `Inspect closely · ${aiFeedback.visionPrediction.freshnessScorePct}%`
                              : `Visually fresh · ${aiFeedback.visionPrediction.freshnessScorePct}%`}
                        </Badge>
                      </div>
                      {aiFeedback.visionPrediction.isLowConfidence && (
                        <p className="text-[11.5px] font-medium text-[var(--zw-review-fg)]">
                          Low visual certainty — pick a closer match below or edit the note.
                        </p>
                      )}
                      {aiFeedback.visionPrediction.topDishes.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--zw-ink-muted)]">
                          <span>Switch match:</span>
                          {aiFeedback.visionPrediction.topDishes
                            .filter((d) => d.key !== aiFeedback.visionPrediction?.predictedDishKey)
                            .map((d) => (
                              <button
                                key={d.key}
                                type="button"
                                onClick={() => handleSelectAlternateDish(d.key)}
                                className="rounded-full border border-[var(--zw-border-strong)] bg-[var(--zw-canvas)] px-2 py-0.5 text-[11px] text-[var(--zw-ink)] hover:border-[var(--zw-oxblood)] hover:text-[var(--zw-oxblood)] cursor-pointer transition-colors"
                              >
                                {d.label} ({d.confidencePct}%)
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                  {aiFeedback.visualFreshnessNote && (
                    <p className="text-[var(--zw-ink)]">{aiFeedback.visualFreshnessNote}</p>
                  )}
                  {aiFeedback.warnings.map((w, idx) => (
                    <p key={idx} className="text-[var(--zw-review-fg)]">
                      {w}
                    </p>
                  ))}

                  {pendingAiResult && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--zw-border)] pt-2">
                      {aiApplied ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--zw-success-fg)]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Form filled — edit note to re-apply.
                        </span>
                      ) : (
                        <>
                          <span className="text-[var(--zw-ink-muted)]">
                            Review note above, then confirm.
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setPendingAiResult(null);
                                setAiFeedback(null);
                                setAiApplied(false);
                              }}
                            >
                              Dismiss
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={handleConfirmAiFill}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Confirm &amp; auto-fill
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <p className="text-[11px] leading-snug text-[var(--zw-ink-muted)]">{aiFeedback.disclaimer}</p>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="don-title" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                Food description
              </label>
              <input
                ref={titleRef}
                id="don-title"
                name="title"
                type="text"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? 'don-title-error' : undefined}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Steamed rice, sambar & sautéed greens…"
                className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px] text-[var(--zw-ink)]"
              />
              {fieldErrors.title && (
                <p id="don-title-error" role="alert" className="mt-1 text-[12px] text-[var(--zw-error-fg)]">
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="don-category" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                  Category
                </label>
                <select
                  id="don-category"
                  name="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DonationCategory)}
                  className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                >
                  {(Object.keys(CATEGORY_LABELS) as DonationCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="don-qty" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                  Quantity
                </label>
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    ref={qtyRef}
                    id="don-qty"
                    name="quantityValue"
                    type="number"
                    min="0.5"
                    step="0.5"
                    aria-invalid={Boolean(fieldErrors.quantityValue)}
                    aria-describedby={fieldErrors.quantityValue ? 'don-qty-error' : undefined}
                    value={quantityValue}
                    onChange={(e) => {
                      const nextQty = e.target.value;
                      setQuantityValue(nextQty);
                      const numQty = Number(nextQty);
                      if (!servingsManual && Number.isFinite(numQty) && numQty > 0) {
                        setTotalServings(estimateServingsForQuantity(numQty, quantityUnit));
                      }
                    }}
                    className="w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px] tabular-nums"
                  />
                  <select
                    aria-label="Quantity unit"
                    value={quantityUnit}
                    onChange={(e) => {
                      const nextUnit = e.target.value as QuantityUnit;
                      setQuantityUnit(nextUnit);
                      const numQty = Number(quantityValue);
                      if (!servingsManual && Number.isFinite(numQty) && numQty > 0) {
                        setTotalServings(estimateServingsForQuantity(numQty, nextUnit));
                      }
                    }}
                    className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 py-2 text-[13px]"
                  >
                    <option value="kg">kg</option>
                    <option value="trays">trays</option>
                    <option value="portions">portions</option>
                    <option value="boxes">boxes</option>
                  </select>
                </div>
                {fieldErrors.quantityValue && (
                  <p id="don-qty-error" role="alert" className="mt-1 text-[12px] text-[var(--zw-error-fg)]">
                    {fieldErrors.quantityValue}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="don-servings" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                  Estimated servings
                </label>
                <input
                  ref={servingsRef}
                  id="don-servings"
                  name="totalServings"
                  type="number"
                  min="1"
                  step="1"
                  aria-invalid={Boolean(fieldErrors.totalServings)}
                  aria-describedby={fieldErrors.totalServings ? 'don-servings-error' : undefined}
                  value={totalServings}
                  onChange={(e) => {
                    setServingsManual(true);
                    setTotalServings(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px] tabular-nums"
                />
                {fieldErrors.totalServings && (
                  <p id="don-servings-error" role="alert" className="mt-1 text-[12px] text-[var(--zw-error-fg)]">
                    {fieldErrors.totalServings}
                  </p>
                )}
              </div>
            </div>

            <div>
              <span className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                Dietary suitability
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {DIETARY_TAGS.map((tag) => {
                  const checked = dietaryTags.includes(tag);
                  return (
                    <label
                      key={tag}
                      className={clsx(
                        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] cursor-pointer',
                        checked
                          ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/70 text-[var(--zw-oxblood)] font-medium'
                          : 'border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink-muted)]',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDietary(tag)}
                        className="h-3.5 w-3.5 accent-[var(--zw-oxblood)]"
                      />
                      {DIETARY_LABELS[tag]}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--zw-border)]">
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  if (validateStep1()) {
                    setStep(2);
                  }
                }}
              >
                Next: Storage &amp; allergens
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="don-storage" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                  Storage condition
                </label>
                <select
                  id="don-storage"
                  value={storageCondition}
                  onChange={(e) => {
                    const nextStorage = e.target.value as StorageCondition;
                    setStorageCondition(nextStorage);
                    if (!handlingNotes.trim() || DEFAULT_HANDLING_SET.has(handlingNotes.trim())) {
                      setHandlingNotes(DEFAULT_HANDLING_BY_STORAGE[nextStorage]);
                    }
                  }}
                  className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                >
                  {(Object.keys(STORAGE_LABELS) as StorageCondition[]).map((st) => (
                    <option key={st} value={st}>
                      {STORAGE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="don-prepared" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                    Preparation time
                  </label>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {[
                      { label: '15m ago', mins: 15 },
                      { label: '45m ago', mins: 45 },
                      { label: '3h ago', mins: 180 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setPreparedAt(
                            toDatetimeLocalValue(new Date(Date.now() - preset.mins * 60_000).toISOString()),
                          );
                        }}
                        className="min-h-[28px] rounded-full border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-2.5 text-[11.5px] font-medium text-[var(--zw-ink-muted)] transition-[border-color,color,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-oxblood)] hover:text-[var(--zw-ink)] active:scale-[0.97] cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  ref={preparedRef}
                  id="don-prepared"
                  type="datetime-local"
                  aria-invalid={Boolean(fieldErrors.preparedAt)}
                  aria-describedby={fieldErrors.preparedAt ? 'don-prepared-error' : undefined}
                  value={preparedAt}
                  onChange={(e) => setPreparedAt(e.target.value)}
                  className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                />
                {fieldErrors.preparedAt && (
                  <p id="don-prepared-error" role="alert" className="mt-1 text-[12px] text-[var(--zw-error-fg)]">
                    {fieldErrors.preparedAt}
                  </p>
                )}
              </div>
            </div>

            <div>
              <span className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                Known allergens present
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALLERGENS.map((al) => {
                  const checked = allergens.includes(al);
                  return (
                    <label
                      key={al}
                      className={clsx(
                        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] cursor-pointer',
                        checked
                          ? 'border-[var(--zw-review-border)] bg-[var(--zw-review-bg)] text-[var(--zw-review-fg)] font-medium'
                          : 'border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink-muted)]',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAllergen(al)}
                        className="h-3.5 w-3.5 accent-[var(--zw-oxblood)]"
                      />
                      {ALLERGEN_LABELS[al]}
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="don-notes" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                Packaging &amp; handling notes
              </label>
              <textarea
                id="don-notes"
                rows={3}
                value={handlingNotes}
                onChange={(e) => setHandlingNotes(e.target.value)}
                placeholder="Describe container sealing, thermal equipment needed, or reheating guidance…"
                className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
              />
            </div>

            <div className="flex justify-between gap-2 pt-3 border-t border-[var(--zw-border)]">
              <Button variant="secondary" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  if (validateStep2()) {
                    setStep(3);
                  }
                }}
              >
                Next: Pickup &amp; screening preview
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="don-location" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                Pickup dock / entrance
              </label>
              <input
                ref={locationRef}
                id="don-location"
                type="text"
                aria-invalid={Boolean(fieldErrors.locationLabel)}
                aria-describedby={fieldErrors.locationLabel ? 'don-location-error' : undefined}
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
              />
              {fieldErrors.locationLabel && (
                <p id="don-location-error" role="alert" className="mt-1 text-[12px] text-[var(--zw-error-fg)]">
                  {fieldErrors.locationLabel}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                <span className="font-medium text-[var(--zw-ink-muted)]">Quick window:</span>
                {[
                  { label: 'Ready now · 2h', startMin: 10, endMin: 120, expMin: 150 },
                  { label: 'In 30m · 3h', startMin: 30, endMin: 210, expMin: 240 },
                  { label: 'Cold-held · 6h', startMin: 15, endMin: 330, expMin: 360 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      const base = Date.now();
                      setPickupStart(toDatetimeLocalValue(new Date(base + preset.startMin * 60_000).toISOString()));
                      setPickupEnd(toDatetimeLocalValue(new Date(base + preset.endMin * 60_000).toISOString()));
                      setExpiresAt(toDatetimeLocalValue(new Date(base + preset.expMin * 60_000).toISOString()));
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.pickupEnd;
                        delete next.expiresAt;
                        return next;
                      });
                    }}
                    className="min-h-[28px] rounded-full border border-[var(--zw-border)] bg-[var(--zw-canvas)] px-2.5 text-[11.5px] font-medium text-[var(--zw-ink-muted)] transition-[border-color,color,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--zw-oxblood)] hover:text-[var(--zw-ink)] active:scale-[0.97] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="don-pickup-start" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                  Pickup opens
                </label>
                <input
                  id="don-pickup-start"
                  type="datetime-local"
                  value={pickupStart}
                  onChange={(e) => setPickupStart(e.target.value)}
                  className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 py-2 text-[13px]"
                />
              </div>

              <div>
                <label htmlFor="don-pickup-end" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                  Pickup closes
                </label>
                <input
                  ref={pickupEndRef}
                  id="don-pickup-end"
                  type="datetime-local"
                  aria-invalid={Boolean(fieldErrors.pickupEnd)}
                  aria-describedby={fieldErrors.pickupEnd ? 'don-pickup-end-error' : undefined}
                  value={pickupEnd}
                  onChange={(e) => setPickupEnd(e.target.value)}
                  className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 py-2 text-[13px]"
                />
                {fieldErrors.pickupEnd && (
                  <p id="don-pickup-end-error" role="alert" className="mt-1 text-[12px] text-[var(--zw-error-fg)]">
                    {fieldErrors.pickupEnd}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="don-expires" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                  Collection deadline
                </label>
                <input
                  ref={expiresRef}
                  id="don-expires"
                  type="datetime-local"
                  aria-invalid={Boolean(fieldErrors.expiresAt)}
                  aria-describedby={fieldErrors.expiresAt ? 'don-expires-error' : undefined}
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 py-2 text-[13px]"
                />
                {fieldErrors.expiresAt && (
                  <p id="don-expires-error" role="alert" className="mt-1 text-[12px] text-[var(--zw-error-fg)]">
                    {fieldErrors.expiresAt}
                  </p>
                )}
              </div>
            </div>
            </div>

            <ScreeningPanel screening={livePreviewScreening} />

            <div className="flex justify-between gap-2 pt-3 border-t border-[var(--zw-border)]">
              <Button variant="secondary" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                Publish donation listing
              </Button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  );
}
