import type { ComponentChildren } from 'preact';
import type { Node, PostureKey, Source } from '../../model/types';
import { Glyph } from './posture';
import { SOURCE_KIND_WORDS } from '../../model/citations';

export function assetHref(key: string) {
  return `#/asset/${encodeURIComponent(key)}`;
}

/**
 * AlgoToken: a cryptographic identifier in mono with its posture glyph. Used
 * for every asset named in a list or a connection; the token stays neutral,
 * only the glyph carries posture.
 */
export function AssetToken({ node, p, href, param, title }: { node: Node; p: PostureKey; href?: string; param?: string; title?: string }) {
  const body = (
    <>
      <Glyph p={p} sm />
      {node.name}
      {param && <span class="tq-param"> {param}</span>}
    </>
  );
  return href ? (
    <a class="tq-algo cv-token-link" href={href} title={title}>
      {body}
    </a>
  ) : (
    <span class="tq-algo" title={title}>
      {body}
    </span>
  );
}

/**
 * For tokens in one list: what tells same-named assets apart. A name is not an
 * identifier (nine assets of one category are named SHA-256), so a repeated
 * name gets its bom-ref beside it, when the bom-ref is short enough to read.
 */
export function tokenParams(nodes: Node[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const n of nodes) count.set(n.name, (count.get(n.name) ?? 0) + 1);
  const out = new Map<string, string>();
  for (const n of nodes) {
    if ((count.get(n.name) ?? 0) < 2 || !n.ref) continue;
    const uuidish = /^(urn:uuid:)?[0-9a-f-]{20,}$/i.test(n.ref);
    if (!uuidish && n.ref.length <= 40 && n.ref !== n.name) out.set(n.key, n.ref);
  }
  return out;
}

/** EvidenceRef: a source-type label and a location. */
export function EvidenceRef({ src, children, href }: { src: string; children: ComponentChildren; href?: string }) {
  return (
    <span class="tq-ev">
      <span class="tq-ev-src">{src}</span>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      ) : (
        children
      )}
    </span>
  );
}

/** The small mark beside a field: which source a CycloneDX citation credits with it. */
export function SourceMarks({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <span class="cv-marks">
      {sources.map((s) => (
        <span key={s.id} class="cv-mark" title={`${SOURCE_KIND_WORDS[s.kind]}: ${s.name}`}>
          <span class="cv-sr">Cited source: </span>
          {s.label}
        </span>
      ))}
    </span>
  );
}

export function Panel({
  title,
  children,
  right,
  foot,
  id,
  bodyClass,
}: {
  title?: ComponentChildren;
  children: ComponentChildren;
  right?: ComponentChildren;
  foot?: ComponentChildren;
  id?: string;
  bodyClass?: string;
}) {
  return (
    <section class="tq-panel" id={id}>
      {title !== undefined && (
        <div class="tq-panel-h">
          <h3>{title}</h3>
          <span class="tq-spacer" />
          {right}
        </div>
      )}
      <div class={bodyClass ?? 'tq-panel-b'}>{children}</div>
      {foot && <div class="tq-panel-f">{foot}</div>}
    </section>
  );
}

/** A value the CBOM leaves out: to anyone judging a CBOM, an absence is information. */
export function NotStated({ what = 'not stated' }: { what?: string }) {
  return <span class="cv-absent">{what}</span>;
}

export function Kpis({ items }: { items: { label: string; value: ComponentChildren; context: ComponentChildren }[] }) {
  return (
    <div class="tq-kpis">
      {items.map((k) => (
        <div class="tq-kpi" key={k.label}>
          <div class="tq-label">{k.label}</div>
          <div class="tq-kpi-v">{k.value}</div>
          <div class="tq-kpi-d">{k.context}</div>
        </div>
      ))}
    </div>
  );
}

export function Chevron({ open }: { open: boolean }) {
  return (
    <svg class="cv-chev" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      {open ? <path d="M4 6l4 4 4-4" /> : <path d="M6 4l4 4-4 4" />}
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14" />
    </svg>
  );
}

/** Rows, spaced as the table is: three when compact, two when not. */
export function DensityIcon({ compact }: { compact: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      {compact ? <path d="M2.5 3.5h11M2.5 6.5h11M2.5 9.5h11M2.5 12.5h11" /> : <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />}
    </svg>
  );
}

/** The theme a click switches to: a moon for Console (dark), a sun for Paper (light). */
export function ThemeIcon({ to }: { to: 'light' | 'dark' }) {
  return to === 'dark' ? (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <path d="M13 9.8A5.5 5.5 0 0 1 6.2 3a5.5 5.5 0 1 0 6.8 6.8Z" stroke-linejoin="round" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" stroke-linecap="round" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

/** A definition list row that shows "not stated" for absent values. */
export function Row({ k, v, marks, mono }: { k: string; v: ComponentChildren | undefined | null; marks?: Source[]; mono?: boolean }) {
  const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
  return (
    <>
      <dt>{k}</dt>
      <dd class={mono && !empty ? 'tq-mono cv-dd-mono' : undefined}>
        {empty ? <NotStated /> : v}
        {marks && <SourceMarks sources={marks} />}
      </dd>
    </>
  );
}

