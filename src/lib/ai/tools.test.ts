import { describe, expect, it } from 'vitest';
import cardsData from '../../data/cards.json';
import type { CardConfig } from '../../types';
import { evaluateTrip, type SavedTrip, type TripInputs } from '../trips';
import { EMPTY_CHASE_INPUTS } from '../../utils/verdictInputs';
import { runTool, tripFromParsed, type Proposal, type ToolContext } from './tools';
import { parseAiReply, type ParsedTrip } from './protocol';

const cards = cardsData as CardConfig[];
const trip = (price: number, extra: Partial<TripInputs> = {}): TripInputs => ({
  tripCashPrice: price,
  selectedPartnerId: '',
  pointsRequired: 0,
  partnerPointsHeld: 0,
  awardCashFees: 0,
  chaseTravelPoints: 0,
  ...extra,
});

// Distinctive figures, so a leak would show in the JSON.
const BALANCE = 123_457;
const CASH = { available: '857', leftover: '-123', spend: '1987' };

function context(savedTrips: SavedTrip[] = []): ToolContext {
  return {
    trip: { ownedCards: cards.filter((c) => c.id === 'csr'), balances: { csr: BALANCE }, basis: 'guaranteed', cash: CASH, chase: EMPTY_CHASE_INPUTS },
    savedTrips,
    currentTrip: trip(1000, { selectedPartnerId: 'united', pointsRequired: 40000 }),
  };
}

const leaks = (result: unknown) => {
  const text = JSON.stringify(result);
  return [String(BALANCE), '123,457', '857', '1987', '1,987', '-123'].filter((n) => text.includes(n));
};

describe("the assistant's tools", () => {
  it('say whether cash is tight in words, never with amounts, even where the engine quotes them', () => {
    const v = evaluateTrip(context().currentTrip!, context().trip)!;
    // The engine's own reason does quote the shortfall...
    expect(v.reason).toMatch(/\$143 short/);
    // ...but what the AI gets doesn't.
    const result = runTool('current_trip', {}, context()) as Record<string, unknown>;
    expect(result.cash_check).toBe('paying cash would leave them stretched');
    expect(leaks(result)).toEqual([]);
  });

  it('check trips, list and plan saved trips, without balances', () => {
    const saved: SavedTrip[] = [
      { id: 'a', name: 'Lisbon', savedOn: '', updatedOn: null, snapshot: null, inputs: trip(600, { selectedPartnerId: 'united', pointsRequired: 30000 }) },
      { id: 'b', name: 'Tokyo', savedOn: '', updatedOn: null, snapshot: null, inputs: trip(1500, { selectedPartnerId: 'united', pointsRequired: 60000 }) },
    ];
    const ctx = context(saved);
    for (const [name, args] of [
      ['check_trip', { trip_cash_price_usd: 900, program: 'united', award_points: 50000 }],
      ['list_saved_trips', {}],
      ['plan_points', {}],
    ] as const) {
      const result = runTool(name, args, ctx);
      expect(result, name).not.toHaveProperty('error');
      expect(leaks(result), name).toEqual([]);
    }
    const plan = runTool('plan_points', {}, ctx) as { total_saved_usd: number; plan: { trip: string }[] };
    expect(plan.plan.map((p) => p.trip)).toEqual(['Lisbon', 'Tokyo']);
  });

  it('refuse to suggest a form that is not on the page, and unknown tools', () => {
    expect(runTool('propose_trip', { trip_cash_price_usd: 500 }, context())).toHaveProperty('error');
    expect(runTool('rm_rf', {}, context())).toHaveProperty('error');
  });

  it('only suggest changes, collecting them for the person to apply', () => {
    const saved: SavedTrip[] = [
      { id: 'a', name: 'Lisbon', savedOn: '', updatedOn: null, snapshot: null, inputs: trip(600) },
      { id: 'b', name: 'Tokyo', savedOn: '', updatedOn: null, snapshot: null, inputs: trip(1500) },
    ];
    const proposals: Proposal[] = [];
    const ctx = { ...context(saved), reachablePrograms: new Set(['united']), proposals };

    const result = runTool('propose_trip', { trip_cash_price_usd: 700, program: 'united', award_points: 30000, based_on: '$700 or 30k United' }, ctx);
    expect(result).toMatchObject({ proposed: true });
    expect(leaks(result)).toEqual([]);
    // A second trip suggestion replaces the first.
    runTool('propose_trip', { trip_cash_price_usd: 800, program: 'united', award_points: 30000 }, ctx);
    runTool('propose_save_trip', { name: 'Lisbon in May', based_on: 'save it' }, ctx);
    runTool('propose_compare', { trip_names: ['lisbon', 'Tokyo'] }, ctx);
    expect(proposals.map((p) => p.kind)).toEqual(['trip', 'save', 'compare']);
    expect(proposals[0]).toMatchObject({ summary: '$800 cash, or 30,000 United MileagePlus points', basedOn: 'what you asked' });
    expect(proposals[1]).toMatchObject({ name: 'Lisbon in May', trip: { tripCashPrice: 800 } });
    expect(proposals[2]).toMatchObject({ tripIds: ['a', 'b'] });

    // What can't be applied is refused up front.
    expect(runTool('propose_trip', { trip_cash_price_usd: 700, program: 'delta', award_points: 30000 }, ctx)).toHaveProperty('error');
    expect(runTool('propose_trip', { program: 'united', award_points: 30000 }, { ...ctx, currentTrip: null })).toHaveProperty('error');
    expect(runTool('propose_compare', { trip_names: ['Paris'] }, ctx)).toHaveProperty('error');
    // Another program with no price isn't given the form's price.
    expect(runTool('propose_trip', { program: 'united', award_points: 30000 }, { ...ctx, currentTrip: trip(900) })).toMatchObject({ error: /cash price of this trip/ });
    // The same program with no price is a change to the trip in the form.
    expect(runTool('propose_trip', { award_points: 45000 }, { ...ctx, currentTrip: trip(900, { selectedPartnerId: 'united', pointsRequired: 40000 }) })).toMatchObject({ proposed: true });
    expect(proposals).toHaveLength(3);
    expect(proposals.find((p) => p.kind === 'trip')).toMatchObject({ trip: { tripCashPrice: 900, pointsRequired: 45000 } });
  });

  it('try a what-if without revealing balances', () => {
    const result = runTool('what_if', { add_cards: ['venturex', 'not-a-card'], extra_points: { chase: 50000, nope: 5 } }, context()) as Record<string, unknown>;
    expect(result).toHaveProperty('recommendation_changes');
    expect(result).toHaveProperty('what_if.options');
    expect(leaks(result)).toEqual([]);
    expect(runTool('what_if', { add_cards: ['not-a-card'] }, context())).toHaveProperty('error');
  });

  it('work out a value per point, never below zero', () => {
    expect(runTool('cents_per_point', { cash_price_usd: 702, points: 25000, taxes_usd: 121.5 }, context())).toMatchObject({ cents_per_point: 2.322 });
    expect(runTool('cents_per_point', { cash_price_usd: 100, points: 10000, taxes_usd: 200 }, context())).toMatchObject({ cents_per_point: 0 });
  });
});

describe('a trip from words, on top of the one in the form', () => {
  const form = trip(500, { selectedPartnerId: 'united', pointsRequired: 40000, awardCashFees: 50, chaseTravelPoints: 45000 });
  const words = (p: Partial<ParsedTrip>): ParsedTrip => ({
    trip_cash_price_usd: null, program: null, award_points: null, award_taxes_usd: null, partner_points_held: null, chase_travel_points: null, ...p,
  });

  it('starts afresh for a whole new trip, keeping nothing of the old one', () => {
    expect(tripFromParsed(words({ trip_cash_price_usd: 700, program: 'atmos', award_points: 30000 }), form)).toEqual(
      trip(700, { selectedPartnerId: 'atmos', pointsRequired: 30000 }),
    );
    expect(tripFromParsed(words({ trip_cash_price_usd: 700, chase_travel_points: 50000 }), form)).toEqual(trip(700, { chaseTravelPoints: 50000 }));
  });

  it('changes just what was said otherwise', () => {
    expect(tripFromParsed(words({ trip_cash_price_usd: 550 }), form)).toEqual({ ...form, tripCashPrice: 550 });
    expect(tripFromParsed(words({ award_points: 35000 }), form)).toEqual({ ...form, pointsRequired: 35000 });
    // A different program alone brings none of the old award with it.
    expect(tripFromParsed(words({ program: 'aeroplan', award_points: 35000 }), form)).toEqual({ ...form, selectedPartnerId: 'aeroplan', pointsRequired: 35000, awardCashFees: 0 });
  });
});

describe("the assistant's replies", () => {
  it('may offer a few short replies to tap', () => {
    expect(parseAiReply({ type: 'answer', text: 'What does it cost in cash?', options: ['$500', ' $500 ', '', 7, 'x'.repeat(90), 'b', 'c', 'd'] })).toEqual({
      type: 'answer',
      text: 'What does it cost in cash?',
      options: ['$500', 'x'.repeat(60), 'b', 'c'],
    });
    expect(parseAiReply({ type: 'answer', text: 'Pay cash.', options: 'nope' })).toEqual({ type: 'answer', text: 'Pay cash.' });
  });
});

describe("the assistant's tools with no cards saved", () => {
  const noCards = (savedTrips: SavedTrip[] = []): ToolContext => ({
    trip: { ownedCards: [], balances: {}, basis: 'guaranteed', cash: { available: '', leftover: '', spend: '' }, chase: EMPTY_CHASE_INPUTS },
    savedTrips,
    currentTrip: trip(700, { selectedPartnerId: 'united', pointsRequired: 30000, awardCashFees: 50 }),
  });
  const saved = (name: string, inputs: TripInputs): SavedTrip => ({ id: name, name, inputs, savedOn: '2026-11-29', snapshot: null }) as SavedTrip;

  it('give the value check instead of "Pay cash"', () => {
    const result = runTool('current_trip', {}, noCards()) as Record<string, unknown>;
    expect(result).toMatchObject({ no_cards_added: true, value_check: { rating: 'Good use of points', cents_per_point: 2.17 } });
    expect(JSON.stringify(result)).not.toMatch(/"recommendation"/);
    const checked = runTool('check_trip', { trip_cash_price_usd: 300, program: 'hilton', award_points: 60000 }, noCards()) as { value_check: { rating: string; caveat?: string } };
    expect(checked.value_check.rating).toBe('Poor use of points');
    expect(checked.value_check.caveat).toMatch(/1 card point becomes 1 Hilton Honors point/);
  });

  it('say what is missing when there is no points price to rate', () => {
    const result = runTool('check_trip', { trip_cash_price_usd: 300 }, noCards()) as Record<string, unknown>;
    expect(result).toMatchObject({ no_cards_added: true, value_check: null });
    expect(result.needs).toMatch(/points price/);
  });

  it('rate saved trips, and decline to plan points there are none of', () => {
    const ctx = noCards([saved('Lisbon', trip(700, { selectedPartnerId: 'united', pointsRequired: 30000 })), saved('Paris', trip(500))]);
    const list = runTool('list_saved_trips', {}, ctx) as { no_cards_added: boolean; saved_trips: { name: string; value_check: unknown }[] };
    expect(list.no_cards_added).toBe(true);
    expect(list.saved_trips).toEqual([
      expect.objectContaining({ name: 'Lisbon', value_check: { rating: 'Good use of points', cents_per_point: 2.33 } }),
      expect.objectContaining({ name: 'Paris', value_check: null }),
    ]);
    expect(runTool('plan_points', {}, ctx)).toMatchObject({ error: expect.stringMatching(/haven't added any cards/) });
  });

  it('run a what-if only with cards to add, and compare it with the value check', () => {
    expect(runTool('what_if', { extra_points: { chase: 50000 } }, noCards())).toMatchObject({ error: expect.stringMatching(/add_cards/) });
    const r = runTool('what_if', { add_cards: ['csr'], extra_points: { chase: 50000 } }, noCards()) as Record<string, { no_cards_added?: boolean; recommendation?: string }>;
    expect(r.now.no_cards_added).toBe(true);
    expect(r.what_if.recommendation).toBe('Transfer points');
  });
});
