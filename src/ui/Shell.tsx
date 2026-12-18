import markWhite from '@visuals/assets/Logos/tq-mark-white.png';
import type { ComponentChildren } from 'preact';
import { DATES, dateStatus } from './dates';
import { fmtDate, fmtInt } from '../format';
import { ThemeIcon } from './parts/bits';

export type Theme = 'light' | 'dark';
export type TabId = 'overview' | 'assets' | 'categories' | 'components' | 'methodology';

export function AppBar({
  crumb,
  onOpen,
  onDownload,
  theme,
  onTheme,
}: {
  crumb?: { file: string; scope: string; date?: string };
  onOpen: () => void;
  /** Present when a CBOM is open: saves it as it was read. */
  onDownload?: () => void;
  theme: Theme;
  onTheme: () => void;
}) {
  const to = theme === 'light' ? 'dark' : 'light';
  return (
    <header class="tq-appbar">
      <img class="tq-logo" src={markWhite} alt="" />
      <span class="tq-wordmark">Transilvania Quantum</span>
      <span class="tq-sep" />
      <span class="tq-brand">CBOM Viewer</span>
      {crumb && (
        <span class="tq-crumb cv-crumb">
          {crumb.file} · <b>{crumb.scope}</b>
          {crumb.date && <> · {crumb.date}</>}
        </span>
      )}
      <span class="tq-spacer" />
      <button type="button" class="tq-btn" onClick={onOpen}>
        Open CBOM
      </button>
      {onDownload && (
        <button type="button" class="tq-btn" onClick={onDownload}>
          Download CBOM
        </button>
      )}
      <button
        type="button"
        class="cv-shell-icon"
        onClick={onTheme}
        aria-label={to === 'dark' ? 'Switch to the Console (dark) theme' : 'Switch to the Paper (light) theme'}
      >
        <ThemeIcon to={to} />
      </button>
    </header>
  );
}

/** The views. Categories is there only when the CBOM states categories (tq:cbom:category). */
export function Tabs({
  active,
  counts,
  enabled,
  categories,
}: {
  active?: TabId;
  counts?: Partial<Record<TabId, number>>;
  enabled: boolean;
  categories?: boolean;
}) {
  const tabs: [TabId, string][] = [
    ['overview', 'Overview'],
    ['assets', 'Assets'],
    ...(categories ? ([['categories', 'Categories']] as [TabId, string][]) : []),
    ['components', 'Components'],
    ['methodology', 'Methodology'],
  ];
  return (
    <div class="tq-tabs" role="tablist" aria-label="Views">
      {tabs.map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={active === id}
          disabled={!enabled && id !== 'methodology'}
          onClick={() => (location.hash = `#/${id}`)}
        >
          {label}
          {counts?.[id] !== undefined && <span class="tq-count">{fmtInt(counts[id]!)}</span>}
        </button>
      ))}
    </div>
  );
}

/** The full timeline, for the Methodology view: date, label, kind, source. */
export function Timeline({ refDate }: { refDate: string }) {
  const RULE = { past: 'var(--ink)', next: 'var(--accent)', future: 'var(--line-strong)' };
  const KIND = { obligation: 'Obligation', milestone: 'Roadmap milestone' };
  return (
    <div class="cv-timeline">
      {dateStatus(DATES, refDate).map((d) => (
        <div key={d.due + d.short} class="cv-tl-seg" style={{ borderLeftColor: RULE[d.status] }}>
          <div class="figure-md" style={{ color: d.status === 'next' ? 'var(--accent)' : 'var(--ink)' }}>
            {d.date}
          </div>
          <div class="small cv-ink2">{d.label}</div>
          <div class="small cv-muted">{KIND[d.kind]}</div>
          <div class="tq-ev cv-block">
            <span class="tq-ev-src">Src</span>
            {d.source}
          </div>
        </div>
      ))}
      <p class="small cv-muted cv-tl-note">Evaluated at {fmtDate(refDate)}, today's date where the viewer runs.</p>
    </div>
  );
}

export function Workspace({ children, wide }: { children: ComponentChildren; wide?: boolean }) {
  return <div class={wide ? 'cv-page cv-page--wide' : 'cv-page'}>{children}</div>;
}
