import markWhite from '@visuals/assets/Logos/tq-mark-white.png';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { DATES, dateStatus } from './dates';
import { fmtDate, fmtInt } from '../format';
import { ThemeIcon } from './parts/bits';

/** Our website's page about CBOMs: where the mark in the header leads, from any copy of the viewer. */
const HOME = 'https://transilvania-quantum.com/cbom/';

export type Theme = 'light' | 'dark';
export type TabId = 'overview' | 'assets' | 'categories' | 'components' | 'migration' | 'findings' | 'documents' | 'methodology';

export function AppBar({
  crumb,
  service,
  onOpen,
  onOpenFolder,
  download,
  theme,
  onTheme,
}: {
  crumb?: { file: string; scope: string; date?: string };
  /** Our service's page, in the copy on our website (service.ts). */
  service?: string;
  onOpen: () => void;
  /** Opens a folder: the CBOM with the deliverables beside it. */
  onOpenFolder: () => void;
  /** Present when a CBOM is open: saves what was opened, the file or its folder. */
  download?: { label: string; title: string; busy: boolean; run: () => void };
  theme: Theme;
  onTheme: () => void;
}) {
  const to = theme === 'light' ? 'dark' : 'light';
  return (
    <header class="tq-appbar">
      <a class="cv-home" href={HOME} title="To transilvania-quantum.com" aria-label="Transilvania Quantum, our website">
        <img class="tq-logo" src={markWhite} alt="" />
        <span class="tq-wordmark">Transilvania Quantum</span>
      </a>
      <span class="tq-sep" />
      <span class="tq-brand">CBOM Viewer</span>
      {crumb && (
        <span class="tq-crumb cv-crumb">
          {crumb.file} · <b>{crumb.scope}</b>
          {crumb.date && <> · {crumb.date}</>}
        </span>
      )}
      <span class="tq-spacer" />
      {service && (
        <a class="cv-service" href={service}>
          Want this for your systems?
        </a>
      )}
      <OpenMenu onFile={onOpen} onFolder={onOpenFolder} />
      {download && (
        <button type="button" class="tq-btn" title={download.title} aria-label={download.label} disabled={download.busy} onClick={download.run}>
          <span>
            Download<span class="cv-wide">{download.label.replace('Download', '')}</span>
          </span>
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

/** Open CBOM: a file, or a folder with the deliverables beside the CBOM. */
function OpenMenu({ onFile, onFolder }: { onFile: () => void; onFolder: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as globalThis.Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const pick = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  return (
    <span class="cv-menu-box" ref={box}>
      <button type="button" class="tq-btn" aria-haspopup="menu" aria-expanded={open} aria-label="Open CBOM" onClick={() => setOpen(!open)}>
        <span>
          Open<span class="cv-wide"> CBOM</span>
        </span>
      </button>
      {open && (
        <div class="cv-menu" role="menu">
          <button type="button" role="menuitem" onClick={pick(onFile)}>
            <b>A CBOM file</b>
            <span class="small cv-muted">CycloneDX JSON, alone</span>
          </button>
          <button type="button" role="menuitem" onClick={pick(onFolder)}>
            <b>A folder</b>
            <span class="small cv-muted">The CBOM with its deliverables: migration items, findings, documents</span>
          </button>
        </div>
      )}
    </span>
  );
}

/** The views. Those that show a file of the folder, or our categories, are there only when it is. */
export function Tabs({
  active,
  counts,
  enabled,
  has,
}: {
  active?: TabId;
  counts?: Partial<Record<TabId, number>>;
  enabled: boolean;
  has: Partial<Record<'categories' | 'migration' | 'findings' | 'documents', boolean>>;
}) {
  const all: [TabId, string, boolean][] = [
    ['overview', 'Overview', true],
    ['assets', 'Assets', true],
    ['categories', 'Categories', !!has.categories],
    ['components', 'Components', true],
    ['migration', 'Migration', !!has.migration],
    ['findings', 'Findings', !!has.findings],
    ['documents', 'Documents', !!has.documents],
    ['methodology', 'Methodology', true],
  ];
  const tabs = all.filter(([, , on]) => on);
  // Where the tabs don't all fit they scroll sideways: keep the open one in sight.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && on && el.scrollWidth > el.clientWidth) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, [active, tabs.length]);
  return (
    <div class="tq-tabs" role="tablist" aria-label="Views" ref={bar}>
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
