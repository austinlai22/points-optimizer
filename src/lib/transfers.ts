import transferPartnersData from '../data/transferPartners.json';
import bonusesData from '../data/transferBonuses.json';
import type { Issuer, TransferPartner } from '../types';

// Transfer ratios as they stand on a given day: the usual ratios, any change
// or removal a bank has scheduled (scheduledRatios; ratio 0 ends that route),
// and any transfer bonus running
// (transferBonuses.json) multiplied in. Everything that prices a transfer
// asks this, so a bonus counts everywhere while it runs and stops on its own
// the day after it ends, even if nobody updates the data.

export interface TransferBonus {
  issuer: Issuer;
  partnerId: string;
  bonusPercent: number;
  // Inclusive, as YYYY-MM-DD in US Eastern time, the way banks state them.
  startsOn?: string;
  endsOn: string;
  sourceUrls: string[];
  verifiedOn: string;
}

export const BASE_TRANSFER_PARTNERS = transferPartnersData as TransferPartner[];
export const TRANSFER_BONUSES = (bonusesData as { bonuses: TransferBonus[] }).bonuses;

// Today's date in US Eastern time. Banks end bonuses at 11:59 pm Eastern, and
// the server runs on UTC, which would otherwise end them five hours early.
export function easternIsoDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const runningOn = (bonuses: TransferBonus[], day: string) => bonuses.filter((b) => (!b.startsOn || b.startsOn <= day) && day <= b.endsOn);

export function activeBonuses(day: string): TransferBonus[] {
  return runningOn(TRANSFER_BONUSES, day);
}

// Ratios for any list of programs and bonuses, by day (cached per day). The
// app uses transferPartnersOn below; tests can pass their own lists.
export function transferPartnersFrom(base: TransferPartner[], allBonuses: TransferBonus[]) {
  const cache = new Map<string, TransferPartner[]>();
  // Accepts a Date (read in Eastern time) or a YYYY-MM-DD day.
  return (when: Date | string = new Date()): TransferPartner[] => {
    const day = typeof when === 'string' ? when : easternIsoDate(when);
    const hit = cache.get(day);
    if (hit) return hit;
    const bonuses = runningOn(allBonuses, day);
    const result = base.map((partner) => {
      const ratios: Partial<Record<Issuer, number>> = { ...partner.ratiosByIssuer };
      for (const [issuer, change] of Object.entries(partner.scheduledRatios ?? {}) as [Issuer, { ratio: number; from: string }][]) {
        if (ratios[issuer] === undefined || change.from > day) continue;
        // A ratio of 0 means the bank stops transferring there from that date.
        if (change.ratio === 0) delete ratios[issuer];
        else ratios[issuer] = change.ratio;
      }
      const active: NonNullable<TransferPartner['activeBonuses']> = {};
      for (const b of bonuses) {
        if (b.partnerId !== partner.id || ratios[b.issuer] === undefined) continue;
        const baseRatio = ratios[b.issuer]!;
        ratios[b.issuer] = Math.round(baseRatio * (1 + b.bonusPercent / 100) * 10000) / 10000;
        active[b.issuer] = { percent: b.bonusPercent, endsOn: b.endsOn, baseRatio, sourceUrl: b.sourceUrls[0], verifiedOn: b.verifiedOn };
      }
      return Object.keys(active).length ? { ...partner, ratiosByIssuer: ratios, activeBonuses: active } : { ...partner, ratiosByIssuer: ratios };
    });
    cache.set(day, result);
    return result;
  };
}

export const transferPartnersOn = transferPartnersFrom(BASE_TRANSFER_PARTNERS, TRANSFER_BONUSES);

// "Dec 30" for a YYYY-MM-DD day, for short labels.
export function shortDate(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
