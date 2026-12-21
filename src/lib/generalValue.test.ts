import { describe, expect, it } from 'vitest';
import transferPartnersData from '../data/transferPartners.json';
import type { TransferPartner } from '../types';
import { bandFor, bandReason, generalValueCheck, scalePosition } from './generalValue';

const partners = transferPartnersData as TransferPartner[];
const partner = (id: string) => partners.find((p) => p.id === id)!;

describe('bandFor', () => {
  it('splits at 1, 1.5 and 2 cents', () => {
    expect(bandFor(0.99)).toBe('poor');
    expect(bandFor(1)).toBe('fair');
    expect(bandFor(1.49)).toBe('fair');
    expect(bandFor(1.5)).toBe('decent');
    expect(bandFor(1.99)).toBe('decent');
    expect(bandFor(2)).toBe('good');
    expect(bandFor(4.2)).toBe('good');
  });
  it('treats floating-point noise at a boundary as the boundary', () => {
    expect(bandFor(0.1 * 15)).toBe('decent');
  });
});

describe('generalValueCheck', () => {
  it('takes the taxes off before dividing, like the engine', () => {
    // ($700 - $50) x 100 / 30,000 = 2.17 cents
    const r = generalValueCheck({ tripCashPrice: 700, partner: partner('united'), pointsRequired: 30000, awardCashFees: 50 })!;
    expect(r.centsPerPoint).toBe(2.17);
    expect(r.band).toBe('good');
    expect(r.cashReplaced).toBe(650);
  });
  it('needs a program, a price and an award price', () => {
    expect(generalValueCheck({ tripCashPrice: 700, partner: null, pointsRequired: 30000, awardCashFees: 0 })).toBeNull();
    expect(generalValueCheck({ tripCashPrice: 0, partner: partner('united'), pointsRequired: 30000, awardCashFees: 0 })).toBeNull();
    expect(generalValueCheck({ tripCashPrice: 700, partner: partner('united'), pointsRequired: 0, awardCashFees: 0 })).toBeNull();
  });
  it('flags programs not every bank transfers to at 1:1', () => {
    // Made-up programs, since real ratios change.
    const program = (ratiosByIssuer: TransferPartner['ratiosByIssuer']): TransferPartner => ({ id: 'x', name: 'X', type: 'hotel', ratiosByIssuer });
    const check = (p: TransferPartner) => generalValueCheck({ tripCashPrice: 300, partner: p, pointsRequired: 15000, awardCashFees: 0 })!.notOneToOne;
    expect(check(program({ amex: 2, bilt: 1 }))).toBe(true);
    expect(check(program({ chase: 1, bilt: 1 }))).toBe(false);
  });
  it('never goes below zero when the taxes exceed the price', () => {
    const r = generalValueCheck({ tripCashPrice: 100, partner: partner('united'), pointsRequired: 10000, awardCashFees: 150 })!;
    expect(r.centsPerPoint).toBe(0);
    expect(r.band).toBe('poor');
  });
});

describe('bandReason', () => {
  it('names no bank', () => {
    const banks = /chase|capital one|amex|american express|citi|bilt|bank of america|points boost/i;
    for (const band of ['poor', 'fair', 'decent', 'good'] as const) expect(bandReason(band)).not.toMatch(banks);
  });
});

describe('scalePosition', () => {
  it('gives each rating a quarter of the scale and keeps the marker on it', () => {
    expect(scalePosition(0.5)).toBeCloseTo(12.5);
    expect(scalePosition(1)).toBeCloseTo(25);
    expect(scalePosition(1.25)).toBeCloseTo(37.5);
    expect(scalePosition(2)).toBeCloseTo(75);
    expect(scalePosition(0)).toBe(2);
    expect(scalePosition(9)).toBe(98);
  });
});
