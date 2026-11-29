import { BAND_COLORS, BAND_LABELS, BAND_SHORT, bandFor, bandReason, notOneToOneNote, SCALE, scalePosition, type GeneralValueResult } from '../lib/generalValue';
import { linkHandler } from '../lib/router';
import { formatCents } from '../lib/verdict';
import { HERO_SURFACE, LABEL_ON_DARK } from '../styles/constants';
import { formatPoints, formatUSD } from '../utils/format';
import { BandBadgeOnDark } from './ValueBand';

const PORTFOLIO_LINK =
  'mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-slate-50 px-5 text-sm font-semibold text-navy-950 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-50 motion-reduce:transition-none';

// The answer on Check a trip when no cards are saved: how good a use of
// points this award is, from the prices alone. Or, before there's an award
// price, what to enter to see it.
export function GeneralValueCard({
  result,
  programName,
  tripCashPrice,
  pointsRequired,
  awardCashFees,
}: {
  result: GeneralValueResult | null;
  programName: string | null;
  tripCashPrice: number;
  pointsRequired: number;
  awardCashFees: number;
}) {
  if (!result) {
    return (
      <section aria-labelledby="general-heading" className={`${HERO_SURFACE} mb-10 p-6 sm:p-8`}>
        <p className={LABEL_ON_DARK}>Value check</p>
        <h2 id="general-heading" className="mt-1 font-display text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
          {programName ? `Add the ${programName} points price` : 'Add an airline or hotel points price'}
        </h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-slate-50/75">
          Choose the program and enter how many points the same trip costs. You'll see how much each
          point is worth on this trip, and whether that's a good use of points.
        </p>
        <Scale />
        <PortfolioPrompt />
      </section>
    );
  }

  const { centsPerPoint, band, notOneToOne, cashReplaced } = result;
  const color = BAND_COLORS[band];
  return (
    <section aria-labelledby="general-heading" className={`${HERO_SURFACE} mb-10 p-6 sm:p-8`}>
      <div className="flex flex-wrap items-center gap-3">
        <p className={LABEL_ON_DARK}>Value check</p>
        <BandBadgeOnDark band={band} />
      </div>
      <h2 id="general-heading" className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
        {BAND_LABELS[band]}
      </h2>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="font-display text-5xl font-semibold tracking-tight" style={{ color: color.onDark }}>
          {formatCents(centsPerPoint)}
        </span>
        <span className="text-sm text-slate-50/60">per point on this trip</span>
      </p>
      <p className="mt-3 max-w-2xl leading-relaxed text-slate-50/75">{bandReason(band)}</p>

      <Scale cents={centsPerPoint} />
      <p className="mt-3 font-mono text-xs text-slate-50/50">
        {awardCashFees > 0
          ? `(${formatUSD(tripCashPrice)} cash price − ${formatUSD(awardCashFees)} taxes) ÷ ${formatPoints(pointsRequired)} points`
          : `${formatUSD(cashReplaced)} cash price ÷ ${formatPoints(pointsRequired)} points`}
      </p>

      {notOneToOne && programName && <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-50/65">{notOneToOneNote(programName)}</p>}
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-50/65">
        This is a general rule of thumb. It doesn't know which cards you have, how many points you hold,
        or whether paying cash would leave you short.
      </p>
      <PortfolioPrompt />
    </section>
  );
}

// The four ratings as one coloured bar, with a marker where this trip sits.
function Scale({ cents }: { cents?: number }) {
  const at = cents === undefined ? null : scalePosition(cents);
  return (
    <div className="mt-6 rounded-2xl bg-slate-50/[0.06] p-4 sm:p-5">
      <p className={`mb-3 ${LABEL_ON_DARK}`}>How the ratings work</p>
      <div className="relative pt-7">
        {at !== null && (
          <div className="absolute top-0 -translate-x-1/2" style={{ left: `${at}%` }} aria-hidden="true">
            <span className="block rounded-full bg-slate-50 px-2 py-0.5 font-mono text-[0.7rem] font-semibold text-navy-950">
              {formatCents(cents!)}
            </span>
          </div>
        )}
        <ol className="grid grid-cols-4 gap-1" aria-label="Value scale, in cents per point">
          {SCALE.map((s) => {
            const active = cents !== undefined && s.band === bandFor(cents);
            return (
              <li key={s.band} aria-current={active ? 'true' : undefined}>
                <div className="h-2.5 rounded-full" style={{ backgroundColor: BAND_COLORS[s.band].fill, opacity: cents === undefined || active ? 1 : 0.35 }} />
                <p className="mt-2 text-xs font-semibold" style={{ color: cents === undefined || active ? BAND_COLORS[s.band].onDark : 'rgba(248,250,252,0.5)' }}>
                  {BAND_SHORT[s.band]}
                </p>
                <p className="font-mono text-[0.7rem] text-slate-50/45">{s.range}</p>
              </li>
            );
          })}
        </ol>
        {at !== null && (
          <div className="pointer-events-none absolute top-7 h-2.5 w-1 -translate-x-1/2 rounded-full bg-slate-50 ring-2 ring-navy-950" style={{ left: `${at}%` }} aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

function PortfolioPrompt() {
  return (
    <a href="/portfolio" onClick={linkHandler('/portfolio')} className={PORTFOLIO_LINK}>
      Add your cards for an answer for you
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </a>
  );
}
