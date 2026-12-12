import { describe, expect, it } from 'vitest';
import cardsData from '../data/cards.json';
import type { CardConfig } from '../types';
import { evaluateVerdict } from './verdict';
import { activeBonuses, easternIsoDate, TRANSFER_BONUSES, transferPartnersFrom, transferPartnersOn } from './transfers';

const cards = cardsData as CardConfig[];
const ratio = (day: string, partner: string, issuer: 'chase' | 'bilt' | 'capitalOne') =>
  transferPartnersOn(day).find((p) => p.id === partner)!.ratiosByIssuer[issuer];

describe('transfer ratios on a given day', () => {
  it('counts a bonus only from its start to its end date, inclusive', () => {
    expect(ratio('2026-11-16', 'virginatlantic', 'chase')).toBe(1);
    expect(ratio('2026-11-17', 'virginatlantic', 'chase')).toBe(1.4);
    expect(ratio('2026-12-30', 'virginatlantic', 'chase')).toBe(1.4);
    expect(ratio('2026-12-31', 'virginatlantic', 'chase')).toBe(1);
  });

  it('multiplies a bonus into a ratio below 1:1', () => {
    // Capital One to Copa is 4:3 (0.75); a 30% bonus makes it 0.975.
    expect(ratio('2026-12-12', 'copa', 'capitalOne')).toBe(0.975);
    expect(ratio('2027-01-01', 'copa', 'capitalOne')).toBe(0.75);
  });

  it('notes the bonus, with the usual ratio, on the partner', () => {
    const virgin = transferPartnersOn('2026-12-12').find((p) => p.id === 'virginatlantic')!;
    expect(virgin.activeBonuses?.chase).toMatchObject({ percent: 40, endsOn: '2026-12-30', baseRatio: 1 });
    expect(virgin.activeBonuses?.capitalOne).toBeUndefined();
  });

  it('applies a scheduled ratio change from its date', () => {
    expect(ratio('2026-12-31', 'hyatt', 'bilt')).toBe(1);
    expect(ratio('2027-01-01', 'hyatt', 'bilt')).toBe(0.75);
    // Only Bilt's ratio changes.
    expect(ratio('2027-01-01', 'hyatt', 'chase')).toBe(1);
  });

  it('drops a route a bank has scheduled to end, from that date', () => {
    const partners = transferPartnersFrom(
      [{ id: 'x', name: 'X Miles', type: 'airline', ratiosByIssuer: { chase: 1, amex: 1 }, scheduledRatios: { amex: { ratio: 0, from: '2027-02-01', sourceUrl: 'https://example.com' } } }],
      [],
    );
    expect(partners('2027-01-31')[0].ratiosByIssuer).toEqual({ chase: 1, amex: 1 });
    expect(partners('2027-02-01')[0].ratiosByIssuer).toEqual({ chase: 1 });
  });

  it('reads the day in US Eastern time, as banks state end dates', () => {
    // 10 pm Eastern on Dec 30 is already Dec 31 in UTC.
    expect(easternIsoDate(new Date('2026-12-31T03:00:00Z'))).toBe('2026-12-30');
    expect(ratio(easternIsoDate(new Date('2026-12-31T03:00:00Z')), 'virginatlantic', 'chase')).toBe(1.4);
    expect(ratio(easternIsoDate(new Date('2026-12-31T06:00:00Z')), 'virginatlantic', 'chase')).toBe(1);
  });

  it('lists nothing as running once every bonus has ended', () => {
    const last = TRANSFER_BONUSES.map((b) => b.endsOn).sort().at(-1)!;
    const after = new Date(`${last}T12:00:00Z`);
    after.setUTCDate(after.getUTCDate() + 1);
    expect(activeBonuses(after.toISOString().slice(0, 10))).toEqual([]);
  });
});

describe('the recommendation with a transfer bonus', () => {
  const run = (day: string) =>
    evaluateVerdict({
      tripCashPrice: 700,
      awardTaxes: 50,
      ownedCards: cards.filter((c) => c.id === 'csr'),
      balances: { csr: 200_000 },
      transferPartners: transferPartnersOn(day),
      award: { partnerId: 'virginatlantic', pointsRequired: 30_000 },
      cash: { available: 10_000, monthlyLeftover: 500, monthlySpend: 2_000 },
      today: day,
    });

  it('spends fewer bank points while the bonus runs, and says so', () => {
    const during = run('2026-12-12');
    const transfer = during.options.find((o) => o.kind === 'transfer')!;
    expect(transfer.pointsUsed).toBeCloseTo(30_000 / 1.4);
    expect(during.assumptions.join(' ')).toMatch(/Chase's 40% transfer bonus to Virgin Atlantic.*ends December 30, 2026/);
  });

  it('goes back to the usual ratio after it ends, without a mention', () => {
    const after = run('2027-01-05');
    expect(after.options.find((o) => o.kind === 'transfer')!.pointsUsed).toBe(30_000);
    expect(after.assumptions.join(' ')).not.toMatch(/transfer bonus/);
  });
});
