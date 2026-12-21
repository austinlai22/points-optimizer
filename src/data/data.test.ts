import { describe, expect, it, vi } from 'vitest';
import cardsData from './cards.json';
import transferPartnersData from './transferPartners.json';
import { transferPartnersFrom, type TransferBonus } from '../lib/transfers';
import boostData from './chase-points-boost.json';
import faresData from './fares.json';
import { TRACKED_AIRLINES } from '../lib/reports/brands';
import { CABINS } from '../lib/reports/validate';
import verdictConfig from './verdict-config.json';
import {
  computeCardValuation,
  computeRedemptionPaths,
  getRateForBasis,
  CASH_BACK_RATE,
} from '../utils/valuation';
import {
  CARD_TERMS_VERIFIED_ON,
  MAX_VERIFICATION_AGE_MONTHS,
  isStale,
  isValidIsoDate,
  monthsSince,
} from '../utils/freshness';
import { ISSUER_ORDER } from '../styles/constants';
import type {
  CardConfig,
  Issuer,
  PartnerType,
  TransferPartner,
  ValuationBasis,
} from '../types';

// These tests validate the ACTUAL shipped data files, not synthetic
// fixtures — catching data-entry mistakes (typo'd issuer keys, malformed
// ratios, duplicate ids) that pure-logic unit tests can't see, since those
// tests intentionally use their own small, controlled fixtures instead.
const cards = cardsData as CardConfig[];
const transferPartners = transferPartnersData as TransferPartner[];
const VALID_ISSUERS = new Set<Issuer>(ISSUER_ORDER);
const VALID_PARTNER_TYPES = new Set<PartnerType>(['hotel', 'airline']);

describe('cards.json shape and sanity', () => {
  it('has at least one card', () => {
    expect(cards.length).toBeGreaterThan(0);
  });

  it('has unique card ids', () => {
    const ids = cards.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only uses issuers that are actually declared in ISSUER_ORDER', () => {
    for (const card of cards) {
      expect(VALID_ISSUERS.has(card.issuer), `card "${card.id}" has unknown issuer "${card.issuer}"`).toBe(
        true,
      );
    }
  });

  it('has a sane annual fee, portal multiplier, and non-empty name for every card', () => {
    for (const card of cards) {
      expect(card.annualFee, `${card.id} annualFee`).toBeGreaterThanOrEqual(0);
      expect(card.portalMultiplier, `${card.id} portalMultiplier`).toBeGreaterThan(0);
      expect(card.name.length, `${card.id} name`).toBeGreaterThan(0);
      expect(typeof card.transferEligible, `${card.id} transferEligible`).toBe('boolean');
    }
  });

  it('gives every issuer at least one transfer-eligible card, EXCEPT Bank of America (which genuinely has none)', () => {
    // Bank of America is a real, deliberate exception: none of its cards
    // have any airline/hotel transfer partners at all, unlike every other
    // issuer here. This test still guards against a FUTURE issuer silently
    // ending up with zero transfer-eligible cards by accident.
    const issuersAllowedNoTransferEligible = new Set<Issuer>(['bankOfAmerica']);
    for (const issuer of ISSUER_ORDER) {
      const issuerCards = cards.filter((c) => c.issuer === issuer);
      if (issuerCards.length === 0) continue; // issuer not represented yet is fine
      if (issuersAllowedNoTransferEligible.has(issuer)) continue;
      const hasTransferEligible = issuerCards.some((c) => c.transferEligible);
      expect(hasTransferEligible, `${issuer} has no transfer-eligible card at all`).toBe(true);
    }
  });

  it('Bank of America genuinely has zero transfer-eligible cards (no transfer partners exist for it)', () => {
    const boaCards = cards.filter((c) => c.issuer === 'bankOfAmerica');
    expect(boaCards.length).toBeGreaterThan(0);
    expect(boaCards.every((c) => !c.transferEligible)).toBe(true);
    expect(transferPartners.some((p) => p.ratiosByIssuer.bankOfAmerica !== undefined)).toBe(false);
  });

  it('has a CASH_BACK_RATE entry for every issuer actually used by a card', () => {
    for (const card of cards) {
      expect(CASH_BACK_RATE[card.issuer], `CASH_BACK_RATE missing for ${card.issuer}`).toBeGreaterThan(0);
      // The unconditional floor should never exceed the guaranteed travel
      // rate — that would invert the whole floor/marker/ceiling story.
      expect(CASH_BACK_RATE[card.issuer], `${card.issuer} floor exceeds travel rate`).toBeLessThanOrEqual(
        0.01,
      );
    }
  });
});

describe('transferPartners.json shape and sanity', () => {
  it('has unique partner ids', () => {
    const ids = transferPartners.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only uses valid partner types', () => {
    for (const partner of transferPartners) {
      expect(VALID_PARTNER_TYPES.has(partner.type), `${partner.id} has invalid type "${partner.type}"`).toBe(
        true,
      );
    }
  });

  it('every partner reaches at least one issuer, at a positive ratio, using only known issuers', () => {
    for (const partner of transferPartners) {
      const issuerEntries = Object.entries(partner.ratiosByIssuer);
      expect(issuerEntries.length, `${partner.id} has no issuers at all`).toBeGreaterThan(0);
      for (const [issuer, ratio] of issuerEntries) {
        expect(VALID_ISSUERS.has(issuer as Issuer), `${partner.id} references unknown issuer "${issuer}"`).toBe(
          true,
        );
        expect(ratio, `${partner.id}/${issuer} ratio must be positive`).toBeGreaterThan(0);
      }
    }
  });

  it('has a non-empty, human-readable name for every partner', () => {
    for (const partner of transferPartners) {
      expect(partner.name.length, `${partner.id} name`).toBeGreaterThan(0);
    }
  });
});

describe('real data end-to-end valuation sanity', () => {
  it('maintains floor <= marker <= ceiling for every real card at a representative balance', () => {
    for (const card of cards) {
      const result = computeCardValuation({
        card,
        balance: 50_000,
        allCards: cards,
        transferPartners,
      });
      expect(result.floor, `${card.id} floor`).toBeLessThanOrEqual(result.marker);
      expect(result.marker, `${card.id} marker`).toBeLessThanOrEqual(result.ceiling);
      expect(result.floor, `${card.id} floor should be non-negative`).toBeGreaterThanOrEqual(0);
    }
  });

  it('never pools a card into a different issuer, for every real card', () => {
    for (const card of cards) {
      const result = computeCardValuation({
        card,
        balance: 50_000,
        allCards: cards,
        transferPartners,
      });
      if (result.pooledViaCard) {
        expect(result.pooledViaCard.issuer, `${card.id} pooled cross-issuer`).toBe(card.issuer);
      }
    }
  });

  it('gives every non-transfer-eligible card a ceiling boost from pooling, when its issuer has a transfer-eligible card', () => {
    const nonTransferEligible = cards.filter((c) => !c.transferEligible);
    for (const card of nonTransferEligible) {
      const issuerHasTransferEligible = cards.some(
        (c) => c.issuer === card.issuer && c.transferEligible,
      );
      if (!issuerHasTransferEligible) continue;
      const result = computeCardValuation({
        card,
        balance: 50_000,
        allCards: cards,
        transferPartners,
      });
      expect(result.isPooled, `${card.id} should be pooled`).toBe(true);
      expect(result.ceiling, `${card.id} ceiling should exceed its marker`).toBeGreaterThan(result.marker);
    }
  });
});

describe('real data: known reduced-ratio cards are never recommended when a better option exists', () => {
  const allBalances = Object.fromEntries(cards.map((c) => [c.id, 100_000]));

  it('never recommends Citi Strata (blanket reduced ratio) over Premier/Elite for any Citi partner', () => {
    const citiPartners = transferPartners.filter((p) => p.ratiosByIssuer.citi !== undefined);
    expect(citiPartners.length).toBeGreaterThan(0); // sanity: Citi must actually reach something
    for (const partner of citiPartners) {
      const paths = computeRedemptionPaths({
        cards,
        transferPartners,
        balances: allBalances,
        tripCashPrice: 500,
        pointsRequiredByPartner: { [partner.id]: 30_000 },
      });
      const citiPath = paths.find((p) => p.issuer === 'citi' && p.kind === 'transfer');
      expect(citiPath?.card.id, `Citi path for ${partner.id}`).not.toBe('citistrata');
    }
  });

  it('recommends Chase Reserve over Preferred specifically for Hyatt, but Preferred for other Chase partners', () => {
    const hyattPaths = computeRedemptionPaths({
      cards,
      transferPartners,
      balances: allBalances,
      tripCashPrice: 500,
      pointsRequiredByPartner: { hyatt: 30_000 },
    });
    const hyattChasePath = hyattPaths.find((p) => p.issuer === 'chase' && p.kind === 'transfer');
    expect(hyattChasePath?.card.id).toBe('csr');

    const unitedPaths = computeRedemptionPaths({
      cards,
      transferPartners,
      balances: allBalances,
      tripCashPrice: 500,
      pointsRequiredByPartner: { united: 30_000 },
    });
    const unitedChasePath = unitedPaths.find((p) => p.issuer === 'chase' && p.kind === 'transfer');
    expect(unitedChasePath?.card.id).toBe('csp'); // lower fee, no known caveat on United
  });
});

describe('real data: Citi Strata\'s blanket ratio shortfall is priced, not just avoided', () => {
  const strata = cards.find((c) => c.id === 'citistrata')!;
  const strataOnly = cards.filter((c) => c.id === 'citistrata');
  const strataPlusPremier = cards.filter((c) => c.id === 'citistrata' || c.id === 'citistratapremier');

  it('discounts Strata\'s own ceiling when it is the only Citi card held', () => {
    const result = computeCardValuation({
      card: strata,
      balance: 50_000,
      allCards: strataOnly,
      transferPartners,
    });
    expect(result.isPooled).toBe(false);
    const undiscounted = computeCardValuation({
      card: strata,
      balance: 50_000,
      allCards: strataPlusPremier,
      transferPartners,
    });
    // Holding Premier too should make Strata's ceiling strictly higher
    // (full rate, via pooling) than holding Strata alone (its own worse rate).
    expect(undiscounted.ceiling).toBeGreaterThan(result.ceiling);
  });

  it('inflates Trip Optimizer cost through Strata when it is the only held Citi card', () => {
    const aaPartner = transferPartners.find((p) => p.ratiosByIssuer.citi !== undefined)!;
    const soloPaths = computeRedemptionPaths({
      cards: strataOnly,
      transferPartners,
      balances: { citistrata: 100_000 },
      tripCashPrice: 500,
      pointsRequiredByPartner: { [aaPartner.id]: 30_000 },
    });
    const pooledPaths = computeRedemptionPaths({
      cards: strataPlusPremier,
      transferPartners,
      balances: { citistrata: 100_000, citistratapremier: 100_000 },
      tripCashPrice: 500,
      pointsRequiredByPartner: { [aaPartner.id]: 30_000 },
    });
    const soloCost = soloPaths.find((p) => p.issuer === 'citi' && p.kind === 'transfer')?.cost;
    const pooledCost = pooledPaths.find((p) => p.issuer === 'citi' && p.kind === 'transfer')?.cost;
    expect(soloCost).toBeGreaterThan(pooledCost!);
  });
});

describe('real data: Bank of America (no transfer partners, per-card cash-back floor)', () => {
  const travelRewards = cards.find((c) => c.id === 'boatravelrewards')!;
  const premiumRewardsElite = cards.find((c) => c.id === 'boapremiumrewardselite')!;
  const travelRewardsOnly = cards.filter((c) => c.id === 'boatravelrewards');
  const travelRewardsPlusElite = cards.filter(
    (c) => c.id === 'boatravelrewards' || c.id === 'boapremiumrewardselite',
  );

  it('gives Travel Rewards its own worse cash-back floor when held alone', () => {
    const result = computeCardValuation({
      card: travelRewards,
      balance: 50_000,
      allCards: travelRewardsOnly,
      transferPartners,
    });
    expect(result.floor).toBeCloseTo(50_000 * 0.006);
    expect(result.isPooled).toBe(false);
    // No transfer-eligible BoA card exists anywhere, so ceiling never gets
    // a transfer premium — it just equals the realistic value.
    expect(result.ceiling).toBeCloseTo(result.marker);
  });

  it('rescues Travel Rewards\' floor via pooling when Premium Rewards Elite is also held', () => {
    const result = computeCardValuation({
      card: travelRewards,
      balance: 50_000,
      allCards: travelRewardsPlusElite,
      transferPartners,
    });
    expect(result.isPooled).toBe(true);
    expect(result.pooledViaCard?.id).toBe('boapremiumrewardselite');
    // Rescued up to Premium Rewards Elite's full $0.01/point cash-back rate.
    expect(result.floor).toBeCloseTo(50_000 * 0.01);
  });

  it('gives Premium Rewards Elite its 1.25x airfare-redemption boost, with no transfer premium on top', () => {
    const result = computeCardValuation({
      card: premiumRewardsElite,
      balance: 50_000,
      allCards: travelRewardsPlusElite,
      transferPartners,
    });
    expect(result.marker).toBeCloseTo(50_000 * 0.01 * 1.25);
    expect(result.ceiling).toBeCloseTo(result.marker); // never transfer-eligible, so no premium
  });

  it('rescues Travel Rewards\' floor via Premium Rewards (not just Elite) when both tie on portal rate', () => {
    // Travel Rewards and plain Premium Rewards both have portalMultiplier
    // 1.0 and neither is transfer-eligible — a full tie on every dimension
    // except cash-back rate, which is exactly the scenario that exposed a
    // real getBestPortalCard tiebreak gap during development.
    const travelRewardsPlusPremium = cards.filter(
      (c) => c.id === 'boatravelrewards' || c.id === 'boapremiumrewards',
    );
    const result = computeCardValuation({
      card: travelRewards,
      balance: 50_000,
      allCards: travelRewardsPlusPremium,
      transferPartners,
    });
    expect(result.isPooled).toBe(true);
    expect(result.pooledViaCard?.id).toBe('boapremiumrewards');
    expect(result.floor).toBeCloseTo(50_000 * 0.01);
  });

  it('lets the no-fee Citi Strata reach American Airlines at the reduced ratio, not zero', () => {
    // Worth pinning because the published guidance genuinely conflicts, and
    // the conflict is a timeline rather than a disagreement. American was
    // added in July 2025 for premium Citi cards only (Strata Premier, Elite,
    // Prestige at 1:1), and several guides still describe that state. Later
    // in July 2025 Citi extended it to the no-annual-fee cards at 10:7. So
    // Strata DOES reach American, just badly — the blanket 0.7 is right, and
    // an { aa: 0 } "no access" entry would be wrong.
    const strataOnly = cards.filter((c) => c.id === 'citistrata');
    const paths = computeRedemptionPaths({
      cards: strataOnly,
      transferPartners,
      balances: { citistrata: 500_000 },
      tripCashPrice: 900,
      pointsRequiredByPartner: { aa: 30_000 },
    });
    const aaPath = paths.find((p) => p.kind === 'transfer' && p.partner?.id === 'aa');
    expect(aaPath).toBeDefined();
    expect(aaPath?.pointsUsed).toBeCloseTo(30_000 / 0.7);
  });

  it('produces zero transfer paths for Bank of America in Trip Optimizer (portal-only)', () => {
    const boaCards = cards.filter((c) => c.issuer === 'bankOfAmerica');
    const paths = computeRedemptionPaths({
      cards: boaCards,
      transferPartners,
      balances: Object.fromEntries(boaCards.map((c) => [c.id, 100_000])),
      tripCashPrice: 500,
      pointsRequiredByPartner: {},
    });
    expect(paths.every((p) => p.kind === 'portal')).toBe(true);
    // One collapsed portal path, not one per card, naming Premium Rewards
    // Elite — the only Bank of America card with a portal rate above 1c, and
    // therefore the one you'd always book through if you hold it.
    expect(paths).toHaveLength(1);
    expect(paths[0].card.id).toBe('boapremiumrewardselite');
    expect(paths[0].pointsUsed).toBeCloseTo(500 / (0.01 * 1.25));
  });
});

describe('real data: freshness', () => {
  // These are the only tests here designed to fail with the passage of time
  // rather than a code change, and that is the point. Every ratio and rate in
  // this app is a snapshot of terms issuers change without notice — two
  // changed within six months while it was being built, and three published
  // guides were already stale when checked. Silent staleness is the most
  // likely way this app becomes wrong, so it is made loud.
  it('records when every real partner was last verified', () => {
    for (const partner of transferPartners) {
      expect(partner.verifiedOn, `${partner.id} has no verifiedOn date`).toBeDefined();
      expect(
        isValidIsoDate(partner.verifiedOn ?? ''),
        `${partner.id} verifiedOn must be YYYY-MM-DD`,
      ).toBe(true);
    }
  });

  it('never claims to have verified anything in the future', () => {
    const today = new Date();
    for (const partner of transferPartners) {
      expect(monthsSince(partner.verifiedOn!, today), `${partner.id}`).toBeGreaterThanOrEqual(0);
    }
    expect(monthsSince(CARD_TERMS_VERIFIED_ON, today)).toBeGreaterThanOrEqual(0);
  });

  it(`has no transfer ratio older than ${MAX_VERIFICATION_AGE_MONTHS} months`, () => {
    const stale = transferPartners
      .filter((p) => isStale(p.verifiedOn!))
      .map((p) => `${p.name} (${p.verifiedOn})`);
    expect(
      stale,
      `Transfer ratios need re-checking against each issuer's published list, then ` +
        `bump verifiedOn. Stale: ${stale.join(', ')}`,
    ).toEqual([]);
  });

  it(`has card terms no older than ${MAX_VERIFICATION_AGE_MONTHS} months`, () => {
    expect(
      isStale(CARD_TERMS_VERIFIED_ON),
      `Annual fees, portal rates and cash-back rates need re-checking, then bump ` +
        `CARD_TERMS_VERIFIED_ON (currently ${CARD_TERMS_VERIFIED_ON}).`,
    ).toBe(false);
  });
});

describe('real data: transfer partner roster is complete per issuer', () => {
  // Counts verified against each issuer's published partner list. Pinned so
  // that dropping or duplicating a partner fails loudly rather than quietly
  // shrinking what Trip Optimizer can compare. Update deliberately when an
  // issuer actually adds or removes a partner.
  const EXPECTED: Record<Issuer, { airlines: number; hotels: number }> = {
    // Cathay Pacific and Qantas added November 18, 2026.
    chase: { airlines: 12, hotels: 4 },
    capitalOne: { airlines: 19, hotels: 4 },
    amex: { airlines: 16, hotels: 4 },
    citi: { airlines: 16, hotels: 5 },
    // Bank of America has no transfer partners at all — see the dedicated
    // Bank of America block above.
    bankOfAmerica: { airlines: 0, hotels: 0 },
    // Bilt is the only transferable currency that reaches Atmos (Alaska and
    // Hawaiian), which is why it's modelled at all.
    // Lufthansa Miles & More added December 10, 2026.
    bilt: { airlines: 19, hotels: 7 },
  };

  it('matches each issuer\'s published airline and hotel partner counts', () => {
    for (const issuer of ISSUER_ORDER) {
      const reachable = transferPartners.filter((p) => p.ratiosByIssuer[issuer] !== undefined);
      const airlines = reachable.filter((p) => p.type === 'airline').length;
      const hotels = reachable.filter((p) => p.type === 'hotel').length;
      expect({ issuer, airlines, hotels }).toEqual({ issuer, ...EXPECTED[issuer] });
    }
  });

  it('gives every issuer-partner pairing a positive, finite ratio', () => {
    for (const partner of transferPartners) {
      for (const [issuer, ratio] of Object.entries(partner.ratiosByIssuer)) {
        expect(Number.isFinite(ratio), `${partner.id}/${issuer}`).toBe(true);
        expect(ratio, `${partner.id}/${issuer}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('real data: Bilt is the only route to Atmos', () => {
  it('reaches Atmos from Bilt and from nowhere else', () => {
    // Alaska was the long-standing holdout among transferable currencies and
    // the Hawaiian merger into Atmos didn't change it: Bilt is the only one
    // of the six issuers here that transfers in. Adding Atmos under any other
    // issuer would offer a transfer that cannot be made.
    const atmos = transferPartners.find((p) => p.id === 'atmos');
    expect(atmos).toBeDefined();
    expect(Object.keys(atmos!.ratiosByIssuer)).toEqual(['bilt']);
    expect(atmos!.ratiosByIssuer.bilt).toBe(1);
  });

  it('offers no Atmos path to a cardholder without Bilt', () => {
    const nonBilt = cards.filter((c) => c.issuer !== 'bilt');
    const paths = computeRedemptionPaths({
      cards: nonBilt,
      transferPartners,
      balances: Object.fromEntries(nonBilt.map((c) => [c.id, 500_000])),
      tripCashPrice: 700,
      pointsRequiredByPartner: { atmos: 30_000 },
    });
    expect(paths.some((p) => p.partner?.id === 'atmos')).toBe(false);
  });

  it('gives Bilt the best guaranteed rate of any transfer-capable issuer', () => {
    // 1.25c on Bilt Travel, matched only by Bank of America Premium Rewards
    // Elite — which has no transfer partners at all. That combination is why
    // Bilt's ceiling comes out highest.
    const biltCards = cards.filter((c) => c.issuer === 'bilt');
    expect(biltCards).toHaveLength(3);
    expect(biltCards.every((c) => c.portalMultiplier === 1.25)).toBe(true);
    expect(biltCards.every((c) => c.transferEligible)).toBe(true);
  });
});

describe('real data: valuation basis holds up across every issuer', () => {
  const ALL_BASES: ValuationBasis[] = ['cashBack', 'guaranteed', 'transfer'];

  it('keeps cashBack <= guaranteed <= transfer for every real issuer', () => {
    for (const issuer of ISSUER_ORDER) {
      const issuerCards = cards.filter((c) => c.issuer === issuer);
      if (issuerCards.length === 0) continue;
      const [floor, marker, ceiling] = ALL_BASES.map((basis) =>
        getRateForBasis(issuerCards, transferPartners, issuer, basis),
      );
      expect(floor, `${issuer} floor rate`).toBeLessThanOrEqual(marker);
      expect(marker, `${issuer} marker rate`).toBeLessThanOrEqual(ceiling);
    }
  });

  it('collapses the transfer basis to the guaranteed rate for Bank of America', () => {
    // BoA has no transfer partners at all, so "best case transfer value"
    // has nothing to reach for — it must degrade to the guaranteed rate
    // rather than silently applying a premium that can't be realized.
    const boaCards = cards.filter((c) => c.issuer === 'bankOfAmerica');
    const transferRate = getRateForBasis(boaCards, transferPartners, 'bankOfAmerica', 'transfer');
    const guaranteedRate = getRateForBasis(
      boaCards,
      transferPartners,
      'bankOfAmerica',
      'guaranteed',
    );
    expect(transferRate).toBeCloseTo(guaranteedRate);
  });

  it('still applies Citi Strata\'s blanket ratio shortfall at the transfer basis', () => {
    const strataOnly = cards.filter((c) => c.id === 'citistrata');
    const strataPlusPremier = cards.filter(
      (c) => c.id === 'citistrata' || c.id === 'citistratapremier',
    );
    const soloRate = getRateForBasis(strataOnly, transferPartners, 'citi', 'transfer');
    const pooledRate = getRateForBasis(strataPlusPremier, transferPartners, 'citi', 'transfer');
    expect(soloRate).toBeLessThan(pooledRate);
  });

  it('produces usable, ordered paths at every basis for a full real portfolio', () => {
    const allBalances = Object.fromEntries(cards.map((c) => [c.id, 100_000]));
    for (const basis of ALL_BASES) {
      const paths = computeRedemptionPaths({
        cards,
        transferPartners,
        balances: allBalances,
        tripCashPrice: 500,
        pointsRequiredByPartner: { hyatt: 30_000 },
        basis,
      });
      expect(paths.length, `${basis} produced no paths`).toBeGreaterThan(0);
      for (let i = 1; i < paths.length; i++) {
        expect(paths[i].cost, `${basis} sort order`).toBeGreaterThanOrEqual(paths[i - 1].cost);
      }
      expect(paths.every((p) => Number.isFinite(p.cost)), `${basis} produced a non-finite cost`).toBe(
        true,
      );
    }
  });
});

describe('real data: every fact has a source', () => {
  it('links every card to its issuer page', () => {
    for (const card of cards) {
      expect(card.sourceUrl, card.id).toMatch(/^https:\/\//);
    }
  });

  it('links every issuer ratio to where it was checked, and nothing else', () => {
    for (const partner of transferPartners) {
      const ratioIssuers = Object.keys(partner.ratiosByIssuer).sort();
      const sourcedIssuers = Object.keys(partner.sourceUrls ?? {}).sort();
      expect(sourcedIssuers, partner.id).toEqual(ratioIssuers);
      for (const url of Object.values(partner.sourceUrls ?? {})) {
        expect(url, partner.id).toMatch(/^https:\/\//);
      }
    }
  });

  it("reflects Citi's 2026 roster changes", () => {
    const byId = (id: string) => transferPartners.find((p) => p.id === id)!;
    // Citi ended Aeromexico transfers on Jan 25, 2026 and added JAL on Sep 20, 2026.
    expect(byId('aeromexico').ratiosByIssuer.citi).toBeUndefined();
    expect(byId('jal').ratiosByIssuer.citi).toBe(1);
  });
});

describe('real data: chase-points-boost.json', () => {
  // Every rule the verdict uses, plus the not-yet-encoded Preferred legacy note.
  const rules = [
    boostData.non_boost_rate,
    boostData.reserve_legacy,
    boostData.preferred_legacy,
    ...Object.values(boostData.card_types),
  ];

  it('cites a Chase page for every rule', () => {
    for (const rule of rules) {
      expect(new URL(rule.source_url).hostname).toMatch(/(^|\.)chase\.com$/);
    }
  });

  it('dates every rule, and none is stale', () => {
    for (const rule of rules) {
      expect(isValidIsoDate(rule.verified_on), rule.source_url).toBe(true);
      expect(isStale(rule.verified_on), `${rule.source_url} last checked ${rule.verified_on}`).toBe(
        false,
      );
    }
  });

  it('names which cards Chase states the non-Boost rate for, with its own sources', () => {
    const rate = boostData.non_boost_rate;
    expect(rate.stated_for_card_types.every((t) => t in boostData.card_types)).toBe(true);
    expect(new URL(rate.also_stated.source_url).hostname).toMatch(/(^|\.)chase\.com$/);
    expect(isValidIsoDate(rate.also_stated.verified_on)).toBe(true);
  });

  it('keeps the legacy dates in order', () => {
    const { applied_before, points_earned_before, expires_on } = boostData.reserve_legacy;
    for (const date of [applied_before, points_earned_before, expires_on]) {
      expect(isValidIsoDate(date)).toBe(true);
    }
    expect(applied_before < points_earned_before).toBe(true);
    expect(points_earned_before < expires_on).toBe(true);
  });

  it('never boosts below the 1:1 rate', () => {
    for (const cardType of Object.values(boostData.card_types)) {
      if (cardType.max_multiplier !== null) expect(cardType.max_multiplier).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('real data: verdict-config.json', () => {
  it('keeps every threshold in a sensible range', () => {
    expect(verdictConfig.clearly_beats_benchmark_multiplier).toBeGreaterThanOrEqual(1);
    expect(verdictConfig.strain.min_months_of_buffer).toBeGreaterThanOrEqual(0);
    expect(verdictConfig.strain.negative_leftover_max_share_of_cash).toBeGreaterThan(0);
    expect(verdictConfig.strain.negative_leftover_max_share_of_cash).toBeLessThanOrEqual(1);
  });
});

describe('real data: fares.json', () => {
  const airlines = Object.entries(faresData.airlines);

  it("cites a source, dated and not stale, for every fare list", () => {
    for (const [code, entry] of airlines) {
      expect(TRACKED_AIRLINES.map((a) => a.code), code).toContain(code);
      expect(isValidIsoDate(entry.verified_on), code).toBe(true);
      expect(isStale(entry.verified_on), `${code} last checked ${entry.verified_on}`).toBe(false);
      const source = entry as { source_url?: string; source_note?: string };
      if (source.source_url) expect(new URL(source.source_url).protocol).toBe('https:');
      else expect(source.source_note, `${code} needs a source_url or source_note`).toMatch(/\S/);
    }
  });

  it('gives every fare a unique id and a shared cabin', () => {
    for (const [code, entry] of airlines) {
      const ids = entry.fares.map((f) => f.id);
      expect(new Set(ids).size, code).toBe(ids.length);
      for (const fare of entry.fares) expect(CABINS, `${code} ${fare.id}`).toContain(fare.cabin);
    }
  });
});

// The real file: test/setup.ts replaces a plain import with an empty list.
const realBonuses = await vi.importActual<{ default: { bonuses: TransferBonus[] } }>('./transferBonuses.json');

describe('real data: transferBonuses.json', () => {
  const { bonuses } = realBonuses.default;
  const partners = transferPartnersData as TransferPartner[];
  const today = new Date().toISOString().slice(0, 10);

  it('names a real bank and a program that bank transfers to', () => {
    for (const b of bonuses) {
      const partner = partners.find((p) => p.id === b.partnerId);
      expect(partner, `${b.issuer}→${b.partnerId}: unknown program`).toBeDefined();
      expect(partner!.ratiosByIssuer[b.issuer as keyof TransferPartner['ratiosByIssuer']], `${b.issuer} doesn't transfer to ${b.partnerId}`).toBeDefined();
    }
  });

  it('gives every bonus a sensible size, dates and at least one source', () => {
    for (const b of bonuses) {
      const id = `${b.issuer}→${b.partnerId}`;
      expect(b.bonusPercent, id).toBeGreaterThan(0);
      expect(b.bonusPercent, id).toBeLessThanOrEqual(150);
      expect(isValidIsoDate(b.endsOn), `${id} endsOn`).toBe(true);
      expect(isValidIsoDate(b.verifiedOn), `${id} verifiedOn`).toBe(true);
      if (b.startsOn !== undefined) {
        expect(isValidIsoDate(b.startsOn), `${id} startsOn`).toBe(true);
        expect(b.startsOn <= b.endsOn, `${id} starts after it ends`).toBe(true);
      }
      expect(b.sourceUrls.length, `${id} sources`).toBeGreaterThan(0);
      for (const url of b.sourceUrls) expect(url, id).toMatch(/^https:\/\//);
    }
  });

  it('has no two bonuses for the same bank and program at once', () => {
    for (const a of bonuses) {
      const overlapping = bonuses.filter(
        (b) => b !== a && b.issuer === a.issuer && b.partnerId === a.partnerId && (b.startsOn ?? '0000') <= a.endsOn && (a.startsOn ?? '0000') <= b.endsOn,
      );
      expect(overlapping, `${a.issuer}→${a.partnerId}`).toEqual([]);
    }
  });

  it('raises the ratio on each bonus\'s last day and not the day after', () => {
    const on = transferPartnersFrom(partners, bonuses);
    const usual = transferPartnersFrom(partners, []);
    const ratio = (list: TransferPartner[], b: TransferBonus) => list.find((p) => p.id === b.partnerId)!.ratiosByIssuer[b.issuer]!;
    for (const b of bonuses) {
      const id = `${b.issuer}→${b.partnerId}`;
      const next = new Date(`${b.endsOn}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      const after = next.toISOString().slice(0, 10);
      expect(ratio(on(b.endsOn), b), id).toBeCloseTo(ratio(usual(b.endsOn), b) * (1 + b.bonusPercent / 100), 3);
      const followedByAnother = bonuses.some((x) => x !== b && x.issuer === b.issuer && x.partnerId === b.partnerId && (x.startsOn ?? '') <= after && after <= x.endsOn);
      if (!followedByAnother) expect(ratio(on(after), b), id).toBe(ratio(usual(after), b));
    }
  });

  // Ended bonuses stop counting on their own; this keeps the file from
  // filling up with them. The monthly check removes them.
  it('keeps no bonus that ended more than 60 days ago', () => {
    const cutoff = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const old = bonuses.filter((b) => b.endsOn < cutoff).map((b) => `${b.issuer}→${b.partnerId} (ended ${b.endsOn})`);
    expect(old, `today is ${today}`).toEqual([]);
  });
});

describe('real data: scheduled ratio changes', () => {
  it('applies only to a bank that transfers to the program, with a date, ratio and source', () => {
    for (const p of transferPartnersData as TransferPartner[]) {
      for (const [issuer, change] of Object.entries(p.scheduledRatios ?? {})) {
        const id = `${p.id}/${issuer}`;
        expect(p.ratiosByIssuer[issuer as keyof TransferPartner['ratiosByIssuer']], id).toBeDefined();
        expect(isValidIsoDate(change!.from), id).toBe(true);
        // 0 means the route ends on that date.
        expect(change!.ratio, id).toBeGreaterThanOrEqual(0);
        expect(change!.sourceUrl, id).toMatch(/^https:\/\//);
      }
    }
  });
});
