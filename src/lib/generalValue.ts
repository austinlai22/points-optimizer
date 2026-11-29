import verdictConfig from '../data/verdict-config.json';
import transferPartnersData from '../data/transferPartners.json';
import type { TransferPartner } from '../types';

// For someone who hasn't added any cards: how good a use of points an award
// price is, from the prices alone. No bank is named and nothing about the
// person is used, so it can't say what *they* should do; that needs their
// cards (Portfolio) and goes through the verdict engine instead.
//
// The bands are heuristics kept in verdict-config.json. They assume one card
// point becomes one program point; for a program some cards transfer to at
// another rate, the result says so.

export type ValueBand = 'poor' | 'fair' | 'decent' | 'good';

export interface GeneralValueResult {
  centsPerPoint: number;
  band: ValueBand;
  // Whether some bank transfers to this program at other than 1:1, so the
  // value for a given card can differ from the one shown.
  notOneToOne: boolean;
  // The cash the points replace: the cash price less the award's taxes.
  cashReplaced: number;
}

const BANDS = verdictConfig.general_value_bands;

export function bandFor(centsPerPoint: number): ValueBand {
  // A hair of tolerance so 1.4999… from floating point counts as 1.5.
  const at = (from: number) => centsPerPoint + 1e-9 >= from;
  if (at(BANDS.good_from_cents)) return 'good';
  if (at(BANDS.decent_from_cents)) return 'decent';
  if (at(BANDS.fair_from_cents)) return 'fair';
  return 'poor';
}

export const BAND_LABELS: Record<ValueBand, string> = {
  poor: 'Poor use of points',
  fair: 'Fair use of points',
  decent: 'Decent use of points',
  good: 'Good use of points',
};

const cents = (n: number) => `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2).replace(/0$/, '')} cent${n === 1 ? '' : 's'}`;

// One plain sentence on what the band means.
export function bandReason(band: ValueBand): string {
  switch (band) {
    case 'poor':
      return `That's less than the ${cents(BANDS.fair_from_cents)} a point most cards give when you book travel through the card. Paying cash and keeping the points is usually better.`;
    case 'fair':
      return `That's about what most cards give when you book travel through the card, so the points aren't doing anything special here.`;
    case 'decent':
      return `That's clearly more than booking travel through a card usually gives.`;
    case 'good':
      return `That's as much as, or more than, the best rate for booking travel through a card.`;
  }
}

export function notOneToOneNote(programName: string): string {
  return `This assumes 1 card point becomes 1 ${programName} point. Some cards transfer to ${programName} at a different rate, so the value for you could be higher or lower.`;
}

export function generalValueCheck(input: {
  tripCashPrice: number;
  partner: TransferPartner | null;
  pointsRequired: number;
  awardCashFees: number;
}): GeneralValueResult | null {
  const { tripCashPrice, partner, pointsRequired, awardCashFees } = input;
  if (!partner || !(tripCashPrice > 0) || !(pointsRequired > 0)) return null;
  const cashReplaced = Math.max(0, tripCashPrice - Math.max(0, awardCashFees));
  // The engine's own formula: taxes are paid in cash either way, so they
  // aren't value the points bought.
  const centsPerPoint = Math.round(((cashReplaced * 100) / pointsRequired) * 100) / 100;
  const notOneToOne = Object.values(partner.ratiosByIssuer).some((ratio) => ratio !== 1);
  return { centsPerPoint, band: bandFor(centsPerPoint), notOneToOne, cashReplaced };
}

const transferPartners = transferPartnersData as TransferPartner[];

// The value check for a trip as entered (Check a trip or a saved trip), for
// places that show trips when no cards are saved.
export function generalValueForTrip(trip: { tripCashPrice: number; selectedPartnerId: string; pointsRequired: number; awardCashFees: number }): GeneralValueResult | null {
  const partner = transferPartners.find((p) => p.id === trip.selectedPartnerId) ?? null;
  return generalValueCheck({ tripCashPrice: trip.tripCashPrice, partner, pointsRequired: trip.pointsRequired, awardCashFees: trip.awardCashFees });
}

// One colour per value-check rating, from red (poor) to teal (good), so the
// rating reads at a glance. The words always sit beside the colour, so it
// never relies on colour alone. Text shades are chosen for contrast: darker
// on white, lighter on the dark answer card.
export const BAND_COLORS: Record<ValueBand, { onLight: string; onDark: string; fill: string }> = {
  poor: { onLight: '#B91C1C', onDark: '#FCA5A5', fill: '#EF4444' },
  fair: { onLight: '#B45309', onDark: '#FCD34D', fill: '#F59E0B' },
  decent: { onLight: '#4D7C0F', onDark: '#BEF264', fill: '#84CC16' },
  good: { onLight: '#0F766E', onDark: '#5EEAD4', fill: '#14B8A6' },
};

export const BAND_SHORT: Record<ValueBand, string> = { poor: 'Poor', fair: 'Fair', decent: 'Decent', good: 'Good' };

// The scale's labels, as "1¢" rather than "1 cent".
const centsText = (n: number) => `${Number(n.toFixed(2))}¢`;

// Each rating's range in cents, for the scale. The last one is open-ended,
// so the scale stops at 3¢ and anything above sits at its end.
export const SCALE: { band: ValueBand; from: number; to: number; range: string }[] = [
  { band: 'poor', from: 0, to: BANDS.fair_from_cents, range: `under ${centsText(BANDS.fair_from_cents)}` },
  { band: 'fair', from: BANDS.fair_from_cents, to: BANDS.decent_from_cents, range: `${centsText(BANDS.fair_from_cents)}+` },
  { band: 'decent', from: BANDS.decent_from_cents, to: BANDS.good_from_cents, range: `${centsText(BANDS.decent_from_cents)}+` },
  { band: 'good', from: BANDS.good_from_cents, to: 3, range: `${centsText(BANDS.good_from_cents)}+` },
];

// Where a value sits on the scale, as a percentage: each rating gets a
// quarter of the width, whatever its range in cents.
export function scalePosition(cents: number): number {
  const i = SCALE.findIndex((s) => cents < s.to);
  const index = i === -1 ? SCALE.length - 1 : i;
  const s = SCALE[index];
  const within = Math.min(1, Math.max(0, (cents - s.from) / (s.to - s.from)));
  return Math.min(98, Math.max(2, ((index + within) / SCALE.length) * 100));
}
