import { BAND_COLORS, BAND_LABELS, BAND_SHORT, type ValueBand } from '../lib/generalValue';

// A small symbol per rating, so it differs by shape as well as colour.
function BandIcon({ band }: { band: ValueBand }) {
  const paths: Record<ValueBand, string> = {
    poor: 'M8 8l8 8M16 8l-8 8',
    fair: 'M7 12h10',
    decent: 'M7 12.5l3.5 3.5L17 9',
    good: 'M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.6L12 16.2 6.9 19l1.2-5.6L4 9.6l5.6-.6z',
  };
  return (
    <svg viewBox="0 0 24 24" fill={band === 'good' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <path d={paths[band]} />
    </svg>
  );
}

// "● Good use of points" as a tinted pill, for white surfaces.
export function BandBadge({ band, short = false, cents }: { band: ValueBand; short?: boolean; cents?: string }) {
  const c = BAND_COLORS[band];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ color: c.onLight, backgroundColor: `${c.fill}1f`, boxShadow: `inset 0 0 0 1px ${c.fill}55` }}
    >
      <BandIcon band={band} />
      {short ? BAND_SHORT[band] : BAND_LABELS[band]}
      {cents && <span className="font-mono font-medium opacity-80">{cents}</span>}
    </span>
  );
}

// The same, for the dark answer card.
export function BandBadgeOnDark({ band }: { band: ValueBand }) {
  const c = BAND_COLORS[band];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide"
      style={{ color: c.onDark, backgroundColor: `${c.fill}26`, boxShadow: `inset 0 0 0 1px ${c.fill}66` }}
    >
      <BandIcon band={band} />
      {BAND_SHORT[band]}
    </span>
  );
}
