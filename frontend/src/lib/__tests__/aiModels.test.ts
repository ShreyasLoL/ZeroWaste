import { describe, expect, it } from 'vitest';
import { extractSurplusFromTextLocal } from '@/lib/aiIntakeAssistant';
import {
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

  it('exposes real L4-trained Vision CNN metadata over Food-101 and fruit_quality', () => {
    const vMeta = getFoodVisionMetadata();
    expect(vMeta.modelSizeMb).toBeLessThan(10);
    expect(vMeta.datasets.categoryDataset).toBe('ethz/food101');
    expect(vMeta.datasets.freshnessDataset).toBe('Genius-Society/fruit_quality');
    expect(vMeta.metrics.categoryAccuracy).toBeGreaterThan(0.85);
    expect(vMeta.metrics.freshnessRocAuc).toBeGreaterThan(0.95);
  });

  it('interprets Vision CNN logits into category confidence, storage hints, and freshness tiers', () => {
    const freshCooked = interpretVisionLogits([4.5, 0.2, 0.1, -0.5], 4.0);
    expect(freshCooked.predictedCategory).toBe('cooked_meals');
    expect(freshCooked.suggestedStorage).toBe('hot_held_above_60c');
    expect(freshCooked.freshnessStatus).toBe('visually_fresh');
    expect(freshCooked.freshnessScorePct).toBeGreaterThanOrEqual(75);
    expect(freshCooked.topCategories.length).toBe(3);

    const borderline = interpretVisionLogits([0.1, 3.8, 0.0, -0.2], 0.2);
    expect(borderline.predictedCategory).toBe('bakery_pastry');
    expect(borderline.suggestedAllergens).toContain('gluten');
    expect(borderline.freshnessStatus).toBe('inspect_closely');

    const spoiledDairy = interpretVisionLogits([-1.0, 0.1, 0.2, 4.2], -3.0);
    expect(spoiledDairy.predictedCategory).toBe('dairy_chilled');
    expect(spoiledDairy.suggestedAllergens).toContain('dairy');
    expect(spoiledDairy.suggestedStorage).toBe('refrigerated_below_5c');
    expect(spoiledDairy.freshnessStatus).toBe('spoilage_concern');
    expect(spoiledDairy.visualFreshnessNote).toMatch(/spoilage warning/i);
  });
});
