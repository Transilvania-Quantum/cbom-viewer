import type { ComponentChildren } from 'preact';
import type { PostureKey } from '../../model/types';
import { POSTURE_ORDER } from '../../model/types';
import { fmtInt, fmtPct } from '../../format';

/** The fixed posture labels. Never paraphrased (visual system, Content fundamentals). */
export const POSTURE_LABEL: Record<PostureKey, string> = {
  unknown: 'Not assessed',
  disallowed: 'Disallowed',
  vulnerable: 'Quantum-vulnerable',
  hybrid: 'Hybrid',
  safe: 'Quantum-safe',
};

/** Glyph shapes, as drawn in the visual system's previews: angular means action is needed, round means none. */
function shape(p: PostureKey) {
  switch (p) {
    case 'unknown':
      return <circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.6 2.2" />;
    case 'disallowed':
      return <rect x="1.5" y="1.5" width="9" height="9" fill="currentColor" />;
    case 'vulnerable':
      return <path d="M6 .6 11.4 6 6 11.4 .6 6Z" fill="currentColor" />;
    case 'hybrid':
      return (
        <>
          <circle cx="6" cy="6" r="4.7" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M6 1.3A4.7 4.7 0 0 0 6 10.7Z" fill="currentColor" />
        </>
      );
    case 'safe':
      return <circle cx="6" cy="6" r="5.2" fill="currentColor" />;
  }
}

export function Glyph({ p, sm }: { p: PostureKey; sm?: boolean }) {
  return (
    <svg class={sm ? 'tq-glyph tq-glyph--sm' : 'tq-glyph'} data-p={p} viewBox="0 0 12 12" aria-hidden="true">
      {shape(p)}
    </svg>
  );
}

export function PostureBadge({ p, plain }: { p: PostureKey; plain?: boolean }) {
  return (
    <span class={plain ? 'tq-posture tq-posture--plain' : 'tq-posture'} data-p={p}>
      <Glyph p={p} />
      {POSTURE_LABEL[p]}
    </span>
  );
}

/**
 * The stacked bar in canonical order, Not assessed set apart; a posture with
 * no assets is left out of bar and legend. The legend is always shown.
 */
export function PostureBar({
  counts,
  inline,
  legend = true,
  onPick,
  label,
}: {
  counts: Record<PostureKey, number>;
  inline?: boolean;
  legend?: boolean;
  onPick?: (p: PostureKey) => void;
  label?: string;
}) {
  const total = POSTURE_ORDER.reduce((s, p) => s + counts[p], 0);
  const present = POSTURE_ORDER.filter((p) => counts[p] > 0);
  const aria = `${label ? label + ': ' : ''}${present.map((p) => `${fmtPct(counts[p], total)}% ${POSTURE_LABEL[p].toLowerCase()}`).join(', ')}`;
  return (
    <div>
      <div class={inline ? 'tq-pbar tq-pbar--inline' : 'tq-pbar'} role="img" aria-label={total ? aria : 'No assets'}>
        {present.map((p) => (
          <span key={p} data-p={p} style={{ flex: counts[p] }} />
        ))}
      </div>
      {legend && present.length > 0 && (
        <div class="tq-legend">
          {present.map((p) =>
            onPick ? (
              <button key={p} type="button" class="cv-legend-btn" onClick={() => onPick(p)}>
                <Glyph p={p} />
                {POSTURE_LABEL[p]} <b>{fmtInt(counts[p])}</b>
              </button>
            ) : (
              <div key={p}>
                <Glyph p={p} />
                {POSTURE_LABEL[p]} <b>{fmtInt(counts[p])}</b>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export function Label({ children }: { children: ComponentChildren }) {
  return <div class="tq-label">{children}</div>;
}
