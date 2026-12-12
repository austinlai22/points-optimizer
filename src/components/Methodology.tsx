import type { ReactNode } from 'react';
import { BASE_CPP, CASH_BACK_RATE, TRANSFER_PREMIUM_FACTOR } from '../utils/valuation';
import { formatUSDPerPoint } from '../utils/format';
import {
  CARD_TERMS_VERIFIED_ON,
  MAX_VERIFICATION_AGE_MONTHS,
  formatVerifiedOn,
  oldestVerifiedOn,
} from '../utils/freshness';
import transferPartnersData from '../data/transferPartners.json';
import verdictConfig from '../data/verdict-config.json';
import { FOCUS_RING, TAP_TARGET } from '../styles/constants';
import { activeBonuses, easternIsoDate } from '../lib/transfers';
import { ISSUER_LABELS } from '../utils/issuers';
import type { TransferPartner } from '../types';

// The oldest partner date, not the newest: the app is only as current as its
// weakest datum, and quoting the best one would flatter the data.
const ratiosVerifiedOn = oldestVerifiedOn(
  (transferPartnersData as TransferPartner[])
    .map((partner) => partner.verifiedOn)
    .filter((date): date is string => Boolean(date)),
);

const rate = (dollarsPerPoint: number) => formatUSDPerPoint(dollarsPerPoint);
const strain = verdictConfig.strain;
const clearlyBeatsPercent = Math.round((verdictConfig.clearly_beats_benchmark_multiplier - 1) * 100);
const bands = verdictConfig.general_value_bands;
const running = activeBonuses(easternIsoDate());
const partnerNames = new Map((transferPartnersData as TransferPartner[]).map((p) => [p.id, p.name]));

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="font-display text-base font-medium text-navy-950">{title}</h3>
      <div className="mt-1.5 space-y-2">{children}</div>
    </section>
  );
}

function Term({ children }: { children: ReactNode }) {
  return <span className="font-medium text-navy-950/80">{children}</span>;
}

export function Methodology() {
  return (
    <details className="group mt-16 rounded-3xl border border-navy/10 bg-white">
      <summary
        className={`flex cursor-pointer select-none items-center justify-between gap-3 rounded-3xl px-6 py-4 text-sm font-medium text-navy-950/70 ${TAP_TARGET} ${FOCUS_RING}`}
      >
        How the figures are calculated
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4 shrink-0 transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </summary>
      <div className="max-w-3xl space-y-6 px-6 pb-8 text-sm leading-relaxed text-navy-950/65">
        <Topic title="The recommendation">
          <p>
            For each way of paying with points, PointCompass works out what each point is worth:
            the cash price, minus any taxes you'd still pay in cash, divided by the points used. It
            compares that with what those points are usually worth, based on the "Value points at"
            setting.
          </p>
          <p>
            It also checks whether paying cash would leave you stretched. That is the case if less
            than {strain.min_months_of_buffer} month of your usual spending would remain, or if the
            trip would cost more than {strain.negative_leftover_max_share_of_cash * 100}% of your
            cash while you spend more than you earn each month. Both limits are this app's own
            rules of thumb. This check needs your cash details. Without them, PointCompass assumes
            paying cash is fine and decides on value alone.
          </p>
          <p>
            Then four rules decide. If no points option is worth at least the usual value, pay
            cash, or wait if paying cash would leave you stretched. If paying cash would leave you
            stretched and a points option is worth at least the usual value, use points. Otherwise,
            points must beat their usual value by at least {clearlyBeatsPercent}% to be worth
            spending. If they don't, pay cash and keep them.
          </p>
          <p>
            The most worth paying in Chase Travel is the highest points price at which Chase
            Travel would become the recommendation: the cash price times 100, divided by the cents
            per point Chase Travel needs to reach, rounded down. It uses the same test as the
            recommendation, so the two always agree.
          </p>
        </Topic>

        <Topic title="With no cards added">
          <p>
            Without your cards, PointCompass can't say what you should do, so it shows a general
            value check instead: the cents per point the points price gets, rated poor (under{' '}
            {bands.fair_from_cents}¢), fair (from {bands.fair_from_cents}¢), decent (from{' '}
            {bands.decent_from_cents}¢) or good (from {bands.good_from_cents}¢). Fair starts at what
            most cards give on their own travel site. Decent starts at {clearlyBeatsPercent}% above
            the best such rate in the app, rounded to {bands.decent_from_cents}¢. Good starts at the
            highest Points Boost rate. These are this app's rules of thumb. The check assumes one
            card point becomes one airline or hotel point, and says so when some cards move points
            to that program at a different rate.
          </p>
        </Topic>

        <Topic title="Three ways to value points">
          <p>
            <Term>Cash value.</Term> What the points would pay out as cash. Chase and Bank of
            America pay {rate(CASH_BACK_RATE.chase)} per point, the same as their travel rate. The
            others pay less in cash than in travel: Capital One {rate(CASH_BACK_RATE.capitalOne)},
            Amex {rate(CASH_BACK_RATE.amex)}, Citi {rate(CASH_BACK_RATE.citi)} and Bilt{' '}
            {rate(CASH_BACK_RATE.bilt)}. Bank of America's Travel Rewards card pays{' '}
            {rate(0.006)}, less than the bank's other cards.
          </p>
          <p>
            <Term>Travel value.</Term> What the points buy on the bank's own travel site, for any
            trip, without hunting for seats you can book with points. This is {rate(BASE_CPP)} per
            point for most cards. Bilt's travel site pays {rate(0.0125)}, and Bank of America's Premium
            Rewards Elite takes 20% off airfare, which is worth {rate(0.0125)}.
          </p>
          <p>
            Chase is treated separately in the recommendation. Chase states that Sapphire Reserve points
            are worth 1¢ each in Chase Travel outside Points Boost; it publishes no such figure for its
            other cards, so PointCompass assumes the same 1¢ for them. Points Boost offers can raise the
            value to as much as 2× on the Sapphire Reserve and 1.5× on the Sapphire Preferred.
            Reserve cardmembers who applied before June 23, 2025 also receive 1.5× on points earned
            before October 26, 2025, until October 26, 2027. Because no Boost offer is guaranteed
            for a particular trip, Portfolio and the ranked options use the standard rate.
          </p>
          <p>
            <Term>Transfer estimate.</Term> This app's own estimate of what moving points to an
            airline or hotel can get: {TRANSFER_PREMIUM_FACTOR}× the travel value. Airlines and
            hotels often price a seat or room at a fixed number of points while cash prices rise
            with demand, which is where the extra value comes from. No bank publishes this figure,
            so it's labelled as an estimate and is never the default. Getting more than one
            airline or hotel point per bank point isn't counted as extra value, because those
            programs' points are usually worth less. Getting fewer is counted in full. Bank of
            America points can't be moved to airlines or hotels, so their transfer estimate equals
            their travel value.
          </p>
        </Topic>

        <Topic title="Pricing each option">
          <p>
            Each option's cost is the points it uses, valued at the chosen rate, plus any taxes and
            fees you'd pay in cash. A lower cost is better, and "Poor deal" means the cost is more
            than the cash price. Each bank gives one option per airline or hotel it can move points
            to, and one for its travel site. The card named is the one to use: the one with the best
            rate, and if rates tie, the lowest annual fee. Annual fees don't change the ranking,
            since you pay them either way.
          </p>
          <p>
            Taxes and fees only apply when you move points to an airline or hotel. A booking on a
            card's travel site is paid entirely in points at the cash price, which already includes
            taxes. That's often why it beats an airline booking with large surcharges.
          </p>
          <p>
            Points you already have with an airline or hotel mean you need to move fewer, but they
            aren't free: they're valued at what it would cost to move the same amount from your
            card. So a cheap trip doesn't look like a bargain just because it uses points you
            already have.
          </p>
        </Topic>

        <Topic title="Combining points">
          <p>
            Banks let you combine points across their own cards, and PointCompass assumes you'd
            move them to your best card before using them. Chase Freedom points, for example, can
            be moved to airlines and hotels once combined with a Sapphire card. Points never combine
            across banks: Chase, Capital One, Amex, Citi, Bank of America and Bilt points are
            separate, even when they can go to the same airline.
          </p>
          <p>
            Where a card moves points at a worse rate, the cost reflects it. The Sapphire Preferred
            moves 4 points into 3 World of Hyatt points rather than 1 for 1, and the no-fee Citi
            Strata card moves 10 points into 7 everywhere. Having a better card from the same bank
            removes the penalty.
          </p>
        </Topic>

        <Topic title="A note on Bilt">
          <p>
            Bilt is included because its points are the only bank points you can move to Atmos
            Rewards, the combined Alaska and Hawaiian program. Its best fixed-value use is paying rent or a
            mortgage, at about 1.5¢ per point, which is more than its travel rate. A use of Bilt
            points that seems to break even here is likely a small loss compared with putting the
            same points toward rent.
          </p>
        </Topic>

        <Topic title="Comparison with published valuations">
          <p>
            Published guides such as The Points Guy and NerdWallet usually value points above the
            1¢ they get on a card's own travel site. Their figures assume skilled use of airline
            and hotel transfers, often for business and first class valued at their full cash
            price, and they change from month to month. PointCompass starts from the travel value
            and leaves the higher figure as a choice. For Chase, its transfer estimate is{' '}
            {rate(BASE_CPP * TRANSFER_PREMIUM_FACTOR)}. That is this app's own rule of thumb, not
            matched to any guide.
          </p>
        </Topic>

        <Topic title="Transfer bonuses">
          <p>
            Banks sometimes add a bonus when you move points to one program for a few weeks, such as
            40% more airline miles per point. While a bonus runs, PointCompass counts it in every
            answer and says so in the assumptions. From the day after it ends, the usual rate applies
            again on its own. Bonuses are checked at the start of each month against published
            trackers.
          </p>
          {running.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5">
              {running.map((b) => (
                <li key={`${b.issuer}-${b.partnerId}`}>
                  {ISSUER_LABELS[b.issuer]} to {partnerNames.get(b.partnerId) ?? b.partnerId}: {b.bonusPercent}% more, until{' '}
                  {new Date(`${b.endsOn}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
                </li>
              ))}
            </ul>
          ) : (
            <p>No bonuses are running right now.</p>
          )}
        </Topic>

        <Topic title="How current the data is">
          <p>
            Transfer rates were last checked in{' '}
            {ratiosVerifiedOn ? formatVerifiedOn(ratiosVerifiedOn) : 'an unrecorded month'}, against
            Capital One's published list and, for Chase, Amex, Citi and Bilt, which show their lists
            only to signed-in cardholders, against recent public guides. Card terms were last fully
            checked in {formatVerifiedOn(CARD_TERMS_VERIFIED_ON)}. Every transfer rate and card is linked to
            its source, and PointCompass's automated checks fail if anything goes{' '}
            {MAX_VERIFICATION_AGE_MONTHS} months without a check.
          </p>
          <p>
            Banks change these terms without notice. In 2026 alone, Chase added Cathay Pacific and
            Qantas, Bilt added Lufthansa and announced a lower World of Hyatt rate from January 2027,
            Citi stopped transfers to Aeromexico and added Japan Airlines and Copa, and Amex cut its
            Cathay Pacific rate and stopped transfers to Etihad. Treat every figure as a snapshot, and check current terms with the
            bank before using your points.
          </p>
        </Topic>
      </div>
    </details>
  );
}
