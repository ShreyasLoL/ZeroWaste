import { describe, expect, it } from 'vitest';
import {
  BANGALORE_DONORS,
  BANGALORE_NGOS,
  createBangaloreHeroDonations,
  generateSyntheticBangaloreScenario,
} from '@/data/bangaloreNetwork';
import {
  computeEdgeCost,
  computeGiniCoefficient,
  pruneCandidatesKnn,
  runAllStrategies,
  type OptimizerDonation,
  type OptimizerNgo,
} from '@/lib/optimizer';

describe('ZeroWaste multi-strategy Bangalore optimizer', () => {
  it('enforces cold-chain, category, allergen, and expiry transit constraints', () => {
    const ngoCold: OptimizerNgo = {
      id: 'ngo-cold',
      lat: 12.9784,
      lng: 77.6408,
      remainingCapacity: 100,
      hasColdChain: true,
      acceptedCategories: ['cooked_meals', 'dairy_chilled'],
      dietaryCapabilities: ['vegetarian'],
      avoidedAllergens: ['nuts'],
    };

    const ngoDry: OptimizerNgo = {
      ...ngoCold,
      id: 'ngo-dry',
      hasColdChain: false,
    };

    const dairyBatch: OptimizerDonation = {
      id: 'don-dairy',
      donorId: 'donor-1',
      lat: 12.975,
      lng: 77.638,
      category: 'dairy_chilled',
      remainingServings: 40,
      expiresInMinutes: 120,
      requiresColdChain: true,
      allergens: ['dairy'],
      dietaryTags: ['vegetarian'],
    };

    expect(computeEdgeCost(dairyBatch, ngoCold, 0.5)).not.toBeNull();
    expect(computeEdgeCost(dairyBatch, ngoDry, 0.5)).toBeNull();

    // Avoided allergen must be rejected
    const nutBatch: OptimizerDonation = {
      ...dairyBatch,
      category: 'cooked_meals',
      requiresColdChain: false,
      allergens: ['nuts'],
    };
    expect(computeEdgeCost(nutBatch, ngoCold, 0.5)).toBeNull();

    // Transit lead-time (10 km * 3.5 + 8 = 43 min) exceeds 25 min remaining -> rejected
    const urgentFarBatch: OptimizerDonation = {
      ...dairyBatch,
      category: 'cooked_meals',
      requiresColdChain: false,
      allergens: [],
      expiresInMinutes: 25,
    };
    expect(computeEdgeCost(urgentFarBatch, ngoCold, 10)).toBeNull();
  });

  it('prunes candidate edges with spatial k-NN and preserves high pruning ratio', () => {
    const { ngos, donations } = generateSyntheticBangaloreScenario(500, 4209);
    const { candidatesByDonation, totalCandidateEdges, fullCartesianEdges } =
      pruneCandidatesKnn(donations, ngos, 5);

    expect(candidatesByDonation).toHaveLength(500);
    for (const cands of candidatesByDonation) {
      expect(cands.length).toBeLessThanOrEqual(5);
      for (let i = 1; i < cands.length; i++) {
        expect(cands[i]!.cost).toBeGreaterThanOrEqual(cands[i - 1]!.cost);
      }
    }
    expect(totalCandidateEdges).toBeLessThan(fullCartesianEdges);
  });

  it('computes Gini fairness accurately for equal vs concentrated allocations', () => {
    expect(computeGiniCoefficient([0.5, 0.5, 0.5, 0.5])).toBe(0);
    expect(computeGiniCoefficient([0, 0, 0, 1])).toBeGreaterThan(0.65);
  });

  it('compares Greedy, Gale-Shapley, and Min-Cost Max-Flow on the seeded Bangalore network', () => {
    const donorLookup = new Map(BANGALORE_DONORS.map((d) => [d.id, d]));
    const optDonations: OptimizerDonation[] = createBangaloreHeroDonations().map((d) => {
      const donor = donorLookup.get(d.donorId)!;
      return {
        id: d.id,
        donorId: d.donorId,
        lat: donor.lat,
        lng: donor.lng,
        category: d.category,
        remainingServings: d.remainingServings,
        expiresInMinutes: d.expiresInMinutes,
        requiresColdChain: d.requiresColdChain,
        allergens: d.allergens,
        dietaryTags: d.dietaryTags,
      };
    });

    const optNgos: OptimizerNgo[] = BANGALORE_NGOS.map((n) => ({
      id: n.id,
      name: n.name,
      lat: n.lat,
      lng: n.lng,
      remainingCapacity: n.dailyCapacityServings ?? 150,
      hasColdChain: n.hasColdChainTransport,
      acceptedCategories: n.acceptedCategories,
      dietaryCapabilities: n.dietaryCapabilities,
      avoidedAllergens: n.avoidedAllergens,
    }));

    const res = runAllStrategies(optDonations, optNgos, {
      kNearest: 6,
      includeAllocations: true,
      includePrunedPreview: true,
    });

    // Conservation & capacity invariants across every strategy
    for (const strategy of ['greedy', 'gale_shapley', 'min_cost_max_flow'] as const) {
      const out = res[strategy];
      const byDonation = new Map<string, number>();
      const byNgo = new Map<string, number>();

      for (const edge of out.allocations) {
        byDonation.set(edge.donationId, (byDonation.get(edge.donationId) ?? 0) + edge.servings);
        byNgo.set(edge.ngoId, (byNgo.get(edge.ngoId) ?? 0) + edge.servings);
      }

      for (const don of optDonations) {
        expect(byDonation.get(don.id) ?? 0).toBeLessThanOrEqual(don.remainingServings);
      }
      for (const ngo of optNgos) {
        expect(byNgo.get(ngo.id) ?? 0).toBeLessThanOrEqual(ngo.remainingCapacity);
      }
      expect(out.metrics.servingsRescued + out.metrics.servingsExpired).toBe(
        out.metrics.servingsOffered,
      );
      expect(out.metrics.servingsRescued).toBeGreaterThan(0);
    }

    // Min-Cost Max-Flow should rescue at least as many servings as Greedy
    expect(res.min_cost_max_flow.metrics.servingsRescued).toBeGreaterThanOrEqual(
      res.greedy.metrics.servingsRescued,
    );
    expect(res.greedy.prunedCandidates.length).toBeGreaterThan(0);
  });

  it('solves 2,000 Bangalore donations cleanly across all three strategies', () => {
    const { ngos, donations } = generateSyntheticBangaloreScenario(2000, 1847);
    const results = runAllStrategies(donations, ngos, { kNearest: 6 });

    expect(results.greedy.metrics.servingsRescued).toBeGreaterThan(0);
    expect(results.gale_shapley.metrics.servingsRescued).toBeGreaterThan(0);
    expect(results.min_cost_max_flow.metrics.servingsRescued).toBeGreaterThanOrEqual(
      results.greedy.metrics.servingsRescued,
    );
    expect(results.min_cost_max_flow.metrics.runtimeMs).toBeLessThan(3000);
  });
});
