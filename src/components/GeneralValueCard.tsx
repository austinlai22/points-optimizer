import verdictConfig from '../data/verdict-config.json';
import { BAND_LABELS, bandReason, notOneToOneNote, type GeneralValueResult, type ValueBand } from '../lib/generalValue';
import { linkHandler } from '../lib/router';
import { formatCents } from '../lib/verdict';
import { HERO_SURFACE, LABEL_ON_DARK } from '../styles/constants';
import { formatPoints, formatUSD } from '../utils/format';

const BANDS = verdictConfig.general_value_bands;
const SCALE: { band: ValueBand; label: string; range: string }[] = [
  { band: 'poor', label: 'Poor', range: `under ${formatCents(BANDS.fair_from_cents)}` },
  { band: 'fair', label: 'Fair', range: `${formatCents(BANDS.fair_from_cents)}+` },
  { band: 'decent', label: 'Decent', range: `${formatCents(BANDS.decent_from_cents)}+` },
  { band: 'good', label: 'Good', range: `${formatCents(BANDS.good_from_cents)}+` },
];

const PORTFOLIO_LINK =
  'mt-5 inline-flex min-h-11 items-center rounded-full bg-slate-50 px-5 text-sm font-semibold text-navy-950 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-50 motion-reduce:transition-none';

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
        <PortfolioPrompt />
      </section>
    );
  }

  const { centsPerPoint, band, notOneToOne, cashReplaced } = result;
  return (
    <section aria-labelledby="general-heading" className={`${HERO_SURFACE} mb-10 p-6 sm:p-8`}>
      <p className={LABEL_ON_DARK}>Value check</p>
      <h2 id="general-heading" className="mt-1 font-display text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
        {BAND_LABELS[band]}
      </h2>
      <p className="mt-3 max-w-2xl leading-relaxed text-slate-50/75">
        Each point is worth about <strong className="font-semibold text-slate-50">{formatCents(centsPerPoint)}</strong> on
        this trip. {bandReason(band)}
      </p>

      <div className="mt-6 rounded-2xl bg-slate-50/[0.06] p-4 sm:p-5">
        <p className={`mb-3 ${LABEL_ON_DARK}`}>Cents per point</p>
        <ol className="grid grid-cols-4 gap-1.5" aria-label="Value scale">
          {SCALE.map((s) => (
            <li key={s.band} aria-current={s.band === band ? 'true' : undefined}>
              <div className={`h-2 rounded-full ${s.band === band ? 'bg-slate-50' : 'bg-slate-50/20'}`} />
              <p className={`mt-2 text-xs font-medium ${s.band === band ? 'text-slate-50' : 'text-slate-50/55'}`}>{s.label}</p>
              <p className="font-mono text-[0.7rem] text-slate-50/45">{s.range}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 font-mono text-xs text-slate-50/55">
          {awardCashFees > 0
            ? `(${formatUSD(tripCashPrice)} cash price − ${formatUSD(awardCashFees)} taxes) ÷ ${formatPoints(pointsRequired)} points`
            : `${formatUSD(cashReplaced)} cash price ÷ ${formatPoints(pointsRequired)} points`}
        </p>
      </div>

      {notOneToOne && programName && <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-50/65">{notOneToOneNote(programName)}</p>}
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-50/65">
        This is a general rule of thumb. It doesn't know which cards you have, how many points you hold,
        or whether paying cash would leave you short.
      </p>
      <PortfolioPrompt />
    </section>
  );
}

function PortfolioPrompt() {
  return (
    <a href="/portfolio" onClick={linkHandler('/portfolio')} className={PORTFOLIO_LINK}>
      Add your cards for an answer for you
    </a>
  );
}
