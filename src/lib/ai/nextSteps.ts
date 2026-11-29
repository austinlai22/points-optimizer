import { ISSUER_LABELS } from '../../utils/issuers';
import type { ToolContext } from './tools';

// What the assistant panel offers to do next, decided here from what the
// tools returned rather than left to the AI, so the nudge appears every time
// it applies. Each is offered at most once a conversation.

export type NextStepId = 'portfolio' | 'cash';

export interface NextStep {
  id: NextStepId;
  text: string;
  action: string;
}

export const NEXT_STEPS: Record<NextStepId, NextStep> = {
  portfolio: {
    id: 'portfolio',
    text: 'For a complete recommendation, add your cards and points. Until then, PointCompass can only rate the points price.',
    action: 'Go to Portfolio',
  },
  cash: {
    id: 'cash',
    text: 'Add your cash details to also check whether paying cash would leave you short.',
    action: 'Add cash details',
  },
};

// The next step after a turn, from its tool results: adding cards when there
// are none, else adding cash details when a recommendation went without them.
export function nextStepAfter(results: unknown[], hasCards: boolean, offered: ReadonlySet<NextStepId>): NextStep | null {
  const text = results.map((r) => JSON.stringify(r) ?? '').join(' ');
  if (!hasCards && /"no_cards_added":true|haven't added any cards/.test(text)) {
    return offered.has('portfolio') ? null : NEXT_STEPS.portfolio;
  }
  if (hasCards && text.includes('"cash_check":"cash position not given"')) {
    return offered.has('cash') ? null : NEXT_STEPS.cash;
  }
  return null;
}

const EXAMPLE_TRIP = 'Set up a $900 trip for 60k United miles plus $85';

// Questions to start with, fitted to what's on the page: a trip in the form,
// saved trips, and the banks whose points they hold. At most four.
export function starterQuestions(ctx: ToolContext): string[] {
  const hasTrip = (ctx.currentTrip?.tripCashPrice ?? 0) > 0;
  const hasPointsPrice = hasTrip && (ctx.currentTrip?.pointsRequired ?? 0) > 0;
  const banks = [...new Set(ctx.trip.ownedCards.map((c) => c.issuer))];
  if (banks.length === 0) {
    return [
      hasPointsPrice ? 'Is this a good use of points?' : 'Is 60k United miles for a $900 flight a good use of points?',
      EXAMPLE_TRIP,
      'What do I get by adding my cards?',
    ];
  }
  const questions = [
    hasTrip ? 'Should I use points for this trip?' : EXAMPLE_TRIP,
    ctx.savedTrips.length >= 2 ? 'Which of my saved trips should I spend points on?' : null,
    hasTrip ? `What if I had 20,000 more ${ISSUER_LABELS[banks[0]]} points?` : null,
    hasTrip ? EXAMPLE_TRIP : 'Which airlines can my points go to?',
  ];
  return questions.filter((q): q is string => q !== null).slice(0, 4);
}
