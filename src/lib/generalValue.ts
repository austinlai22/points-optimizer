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
