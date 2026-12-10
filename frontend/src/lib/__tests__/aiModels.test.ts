import { describe, expect, it } from 'vitest';
import { extractSurplusFromTextLocal } from '@/lib/aiIntakeAssistant';
import {
  blendVisionPasses,
  fuseDishAndCategoryLogits,
  getFoodVisionMetadata,
  interpretVisionLogits,
} from '@/lib/foodVisionModel';
import {
  getSpoilageModelMetadata,
  predictDonationExpiryRisk,
} from '@/lib/spoilageRiskModel';
import { createSeedSnapshot } from '@/mocks/seedData';
import type { Donation } from '@/types/domain';

describe('ZeroWaste AI & ML subsystems', () => {
  it('exposes real trained MLP metadata and strong held-out Bengaluru metrics', () => {
    const meta = getSpoilageModelMetadata();
    expect(meta.architecture).toEqual([17, 32, 16, 1]);
    expect(meta.dataset.totalSamples).toBeGreaterThanOrEqual(10000);
    expect(meta.metrics.rocAuc).toBeGreaterThan(0.8);
    expect(meta.metrics.brierScore).toBeLessThan(0.16);
  });

  it('predicts calibrated expiry risk with directional sanity and top feature drivers', () => {
    const snap = createSeedSnapshot();
    const donor = snap.organizations.find((o) => o.role === 'donor')!;
    const ngos = snap.organizations.filter((o) => o.role === 'ngo');
    const baseDonation = snap.donations[0]!;
    const now = Date.now();

    const urgentHotBatch: Donation = {
      ...baseDonation,
      category: 'cooked_meals',
      storageCondition: 'hot_held_above_60c',
      totalServings: 120,
      remainingServings: 120,
      preparedAt: new Date(now - 3.2 * 3_600_000).toISOString(),
      pickupWindowStart: new Date(now).toISOString(),
      pickupWindowEnd: new Date(now + 25 * 60_000).toISOString(),
      expiresAt: new Date(now + 25 * 60_000).toISOString(),
    };

    const freshAmbientBatch: Donation = {
      ...baseDonation,
      category: 'packaged_dry',
      storageCondition: 'ambient_dry',
      totalServings: 30,
      remainingServings: 30,
      preparedAt: new Date(now - 30 * 60_000).toISOString(),
      pickupWindowStart: new Date(now + 15 * 60_000).toISOString(),
      pickupWindowEnd: new Date(now + 12 * 3_600_000).toISOString(),
      expiresAt: new Date(now + 18 * 3_600_000).toISOString(),
    };

    const urgentRisk = predictDonationExpiryRisk(urgentHotBatch, donor, ngos, now);
    const lowRisk = predictDonationExpiryRisk(freshAmbientBatch, donor, ngos, now);

    expect(urgentRisk.probability).toBeGreaterThanOrEqual(0);
    expect(urgentRisk.probability).toBeLessThanOrEqual(1);
    expect(['low', 'elevated', 'critical']).toContain(urgentRisk.tier);
    expect(urgentRisk.topDrivers.length).toBeGreaterThan(0);

    expect(lowRisk.probability).toBeGreaterThanOrEqual(0);
    expect(lowRisk.probability).toBeLessThanOrEqual(1);
    expect(urgentRisk.probability).toBeGreaterThan(lowRisk.probability + 0.35);
  });

  it('extracts structured category, storage, quantity, prep age, and Indian allergens locally', () => {
    const res = extractSurplusFromTextLocal(
      '15 kg hot paneer biryani, 40 rotis and cashew korma from lunch buffet prepared 45 mins ago, kept warm',
      false,
    );

    expect(res.engine).toBe('local-nlp-fallback');
    expect(res.category).toBe('cooked_meals');
    expect(res.storageCondition).toBe('hot_held_above_60c');
    expect(res.quantityValue).toBe(15);
    expect(res.quantityUnit).toBe('kg');
    expect(res.totalServings).toBeGreaterThanOrEqual(48);
    expect(res.preparedHoursAgo).toBeCloseTo(0.75, 2);
    expect(res.allergens).toEqual(expect.arrayContaining(['dairy', 'gluten', 'nuts']));
    expect(res.dietaryTags).toContain('vegetarian');
  });

  it('emits an explicit warning when a tray photo is attached without a cloud Vision API key', () => {
    const res = extractSurplusFromTextLocal('4 trays chilled curd rice', true);
    expect(res.storageCondition).toBe('refrigerated_below_5c');
    expect(res.allergens).toContain('dairy');
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.visualFreshnessNote).toBeTruthy();
  });

  it('exposes real L4-trained 20-dish Vision CNN metadata over Indian food, Food-101, and fruit_quality', () => {
    const vMeta = getFoodVisionMetadata();
    expect(vMeta.modelSizeMb).toBeLessThan(20);
    expect(vMeta.dishes.length).toBe(20);
    expect(vMeta.datasets.indianFoodDataset).toContain('rajistics/indian_food_images');
    expect(vMeta.datasets.categoryDataset).toBe('ethz/food101');
    expect(vMeta.datasets.freshnessDataset).toBe('Genius-Society/fruit_quality');
    expect(vMeta.metrics.dishTop1Accuracy).toBeGreaterThan(0.7);
    expect(vMeta.metrics.dishTop3Accuracy).toBeGreaterThan(0.9);
    expect(vMeta.metrics.categoryAccuracy).toBeGreaterThan(0.85);
    expect(vMeta.metrics.freshnessRocAuc).toBeGreaterThan(0.95);
  });

  it('interprets Vision CNN logits into 20-dish labels, dietary tags, storage hints, and freshness tiers', () => {
    const dosaDishLogits = Array.from({ length: 20 }, (_, i) => (i === 4 ? 5.2 : 0.0));
    const freshDosa = interpretVisionLogits([4.5, 0.2, 0.1, -0.5], 4.0, dosaDishLogits);
    expect(freshDosa.predictedDishKey).toBe('dosa');
    expect(freshDosa.dishLabel).toBe('Masala Dosa');
    expect(freshDosa.predictedCategory).toBe('cooked_meals');
    expect(freshDosa.suggestedStorage).toBe('hot_held_above_60c');
    expect(freshDosa.suggestedDietaryTags).toEqual(expect.arrayContaining(['vegetarian', 'gluten_free']));
    expect(freshDosa.freshnessStatus).toBe('visually_fresh');
    expect(freshDosa.topDishes.length).toBe(3);

    const naanDishLogits = Array.from({ length: 20 }, (_, i) => (i === 6 ? 4.8 : 0.0));
    const borderlineNaan = interpretVisionLogits([4.1, 0.3, 0.0, -0.2], 0.2, naanDishLogits);
    expect(borderlineNaan.predictedDishKey).toBe('roti_naan');
    expect(borderlineNaan.suggestedAllergens).toEqual(expect.arrayContaining(['gluten', 'dairy']));
    expect(borderlineNaan.freshnessStatus).toBe('inspect_closely');

    const kulfiDishLogits = Array.from({ length: 20 }, (_, i) => (i === 18 ? 4.6 : -0.3));
    const spoiledKulfi = interpretVisionLogits([-1.0, 0.1, 0.2, 4.2], -3.0, kulfiDishLogits);
    expect(spoiledKulfi.predictedDishKey).toBe('kulfi_icecream');
    expect(spoiledKulfi.predictedCategory).toBe('dairy_chilled');
    expect(spoiledKulfi.suggestedStorage).toBe('frozen_below_minus18c');
    expect(spoiledKulfi.suggestedAllergens).toEqual(expect.arrayContaining(['dairy', 'nuts']));
    expect(spoiledKulfi.freshnessStatus).toBe('spoilage_concern');
    expect(spoiledKulfi.visualFreshnessNote).toMatch(/spoilage warning/i);
  });

  it('fuses category priors, blends multi-view TTA logits, and flags low-confidence visual matches', () => {
    // 1. Category fusion boosts dishes matching the dominant category (dairy_chilled = idx 3)
    const rawDish = new Array<number>(20).fill(0);
    const fused = fuseDishAndCategoryLogits(rawDish, [0.02, 0.02, 0.02, 0.94], 0.5);
    expect(fused[18]!).toBeGreaterThan(fused[0]!); // kulfi_icecream > biryani

    // 2. Weighted TTA blending averages passes proportionally
    const blended = blendVisionPasses([
      { dishLogits: [4.0, 0.0], catLogits: [3.0, 0.0], freshnessLogit: 2.0, weight: 0.6 },
      { dishLogits: [0.0, 4.0], catLogits: [1.0, 2.0], freshnessLogit: 0.0, weight: 0.4 },
    ]);
    expect(blended.dishLogits[0]).toBeCloseTo(2.4, 5);
    expect(blended.dishLogits[1]).toBeCloseTo(1.6, 5);
    expect(blended.freshnessLogit).toBeCloseTo(1.2, 5);

    // 3. Ambiguous nearly-tied top-2 dish logits flag isLowConfidence = true
    const tiedDishes = Array.from({ length: 20 }, (_, i) => (i === 0 || i === 1 ? 3.5 : -2.0));
    const ambiguous = interpretVisionLogits([4.0, 0.0, 0.0, 0.0], 2.0, tiedDishes);
    expect(ambiguous.isLowConfidence).toBe(true);

    // 4. Clear dominant logit reports isLowConfidence = false
    const clearDishes = Array.from({ length: 20 }, (_, i) => (i === 4 ? 6.0 : -1.0));
    const clear = interpretVisionLogits([5.0, 0.0, 0.0, 0.0], 3.0, clearDishes);
    expect(clear.isLowConfidence).toBe(false);
  });

  it('recognizes expanded Indian cuisine allergens and sweet/dairy categories in offline NLP', () => {
    const northIndian = extractSurplusFromTextLocal(
      '12 kg dal makhani and 35 butter kulcha, kept hot 30 mins ago',
      false,
    );
    expect(northIndian.category).toBe('cooked_meals');
    expect(northIndian.allergens).toEqual(expect.arrayContaining(['dairy', 'gluten']));

    const sweets = extractSurplusFromTextLocal('4 trays gulab jamun and kaju barfi', false);
    expect(sweets.category).toBe('bakery_pastry');
    expect(sweets.allergens).toEqual(expect.arrayContaining(['dairy', 'nuts']));

    const streetFood = extractSurplusFromTextLocal('30 veg momos with chilli sauce', false);
    expect(streetFood.allergens).toContain('gluten');
  });
});
