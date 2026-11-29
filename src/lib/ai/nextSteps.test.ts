import { describe, expect, it } from 'vitest';
import cardsData from '../../data/cards.json';
import type { CardConfig } from '../../types';
import { EMPTY_CHASE_INPUTS } from '../../utils/verdictInputs';
import type { SavedTrip, TripInputs } from '../trips';
import { nextStepAfter, starterQuestions } from './nextSteps';
import type { ToolContext } from './tools';

const cards = cardsData as CardConfig[];
const trip = (price: number, extra: Partial<TripInputs> = {}): TripInputs => ({
  tripCashPrice: price, selectedPartnerId: '', pointsRequired: 0, partnerPointsHeld: 0, awardCashFees: 0, chaseTravelPoints: 0, ...extra,
});
const ctx = (owned: string[], currentTrip: TripInputs | null, saved = 0): ToolContext => ({
  trip: { ownedCards: cards.filter((c) => owned.includes(c.id)), balances: {}, basis: 'guaranteed', cash: { available: '', leftover: '', spend: '' }, chase: EMPTY_CHASE_INPUTS },
  savedTrips: Array.from({ length: saved }, (_, i) => ({ id: String(i), name: `T${i}`, inputs: trip(500), savedOn: '2026-11-29', snapshot: null }) as SavedTrip),
  currentTrip,
});

describe('nextStepAfter', () => {
  it('offers Portfolio after a value check with no cards, and only once', () => {
    expect(nextStepAfter([{ no_cards_added: true }], false, new Set())?.id).toBe('portfolio');
    expect(nextStepAfter([{ error: "They haven't added any cards in Portfolio" }], false, new Set())?.id).toBe('portfolio');
    expect(nextStepAfter([{ no_cards_added: true }], false, new Set(['portfolio']))).toBeNull();
  });
  it('offers cash details after a recommendation made without them', () => {
    expect(nextStepAfter([{ would_show: { cash_check: 'cash position not given' } }], true, new Set())?.id).toBe('cash');
    expect(nextStepAfter([{ cash_check: 'paying cash is affordable' }], true, new Set())).toBeNull();
  });
  it('offers nothing after a turn with no tools', () => {
    expect(nextStepAfter([], false, new Set())).toBeNull();
  });
});

describe('starterQuestions', () => {
  it('fits the examples to what is on the page', () => {
    expect(starterQuestions(ctx([], null))[0]).toMatch(/60k United miles for a \$900 flight/);
    expect(starterQuestions(ctx([], trip(700, { selectedPartnerId: 'united', pointsRequired: 30000 })))[0]).toBe('Is this a good use of points?');
    const withCards = starterQuestions(ctx(['venturex'], trip(700), 2));
    expect(withCards).toContain('Should I use points for this trip?');
    expect(withCards).toContain('Which of my saved trips should I spend points on?');
    expect(withCards).toContain('What if I had 20,000 more Capital One points?');
    expect(withCards.length).toBeLessThanOrEqual(4);
  });
});
