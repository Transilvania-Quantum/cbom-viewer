import { Fragment, type ComponentChildren } from 'preact';
import type { Item, Migration, Status } from '../../model/deliverables';

export function itemHref(id: string) {
  return `#/migration/${encodeURIComponent(id)}`;
}

export function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function statusOf(m: Migration, id: string): Status {
  return m.statuses.find((s) => s.id === id) ?? { id, label: id, short: id, act: false };
}

/**
 * An item's status: neutral words in an outline, never a posture colour (a
 * status is TQ's judgement of what to do, not NIST's of the algorithm). The
 * statuses the summary lists as the work are set in ink, the rest muted.
 */
export function StatusTag({ m, status }: { m: Migration; status: string }) {
  const s = statusOf(m, status);
  return (
    <span class={s.act ? 'cv-status cv-status--act' : 'cv-status'} title={capital(s.label)}>
      {capital(s.short)}
    </span>
  );
}

/** "5. Who can spend a coin…", linked; for each item an asset is in. */
export function ItemLinks({ m, items, status }: { m: Migration; items: Item[]; status?: boolean }) {
  return (
    <>
      {items.map((i, k) => (
        <Fragment key={i.id}>
          {k > 0 && <br />}
          <a href={itemHref(i.id)}>
            {i.n}. {i.title}
          </a>
          {status && (
            <>
              {' '}
              <StatusTag m={m} status={i.status} />
            </>
          )}
        </Fragment>
      ))}
    </>
  );
}

// ── Terms ──────────────────────────────────────────────────────────────────

export interface Glossary {
  re?: RegExp;
  /** By the words as matched, lower-cased, with straight apostrophes. */
  byWords: Map<string, { term: string; text: string }>;
}

const glossaries = new WeakMap<Migration, Glossary>();

const norm = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'");

/**
 * The terms of migration.yaml as one pattern. A term that lists several
 * ("P2PK, P2PKH, P2WPKH") is found by each; an all-capitals term only as
 * written (BIP, PSBT), others whatever their first letter's case.
 */
export function glossaryOf(m: Migration): Glossary {
  const have = glossaries.get(m);
  if (have) return have;
  const byWords = new Map<string, { term: string; text: string }>();
  const alts: { src: string; len: number }[] = [];
  for (const t of m.terms) {
    const names = /^[\w-]+(, [\w-]+)+$/.test(t.term) ? t.term.split(', ') : [t.term];
    for (const n of names) {
      byWords.set(norm(n), t);
      let src = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['\u2019]");
      if (n !== n.toUpperCase() && /^[a-z]/i.test(n)) src = `[${n[0].toLowerCase()}${n[0].toUpperCase()}]${src.slice(1)}`;
      alts.push({ src, len: n.length });
    }
  }
  alts.sort((a, b) => b.len - a.len);
  const g: Glossary = {
    byWords,
    re: alts.length ? new RegExp(`(?<![\\w-])(${alts.map((a) => a.src).join('|')})(?![\\w]|-[A-Za-z])`, 'g') : undefined,
  };
  glossaries.set(m, g);
  return g;
}

/**
 * Text with each term of the glossary marked the first time it appears: a
 * dotted underline, its meaning in the tooltip. `used` carries over between
 * the texts of one item, so a term is marked once per item.
 */
export function withTerms(text: string, g: Glossary | undefined, used?: Set<string>): ComponentChildren {
  if (!g?.re) return text;
  const out: ComponentChildren[] = [];
  let at = 0;
  g.re.lastIndex = 0;
  let mm: RegExpExecArray | null;
  while ((mm = g.re.exec(text))) {
    const def = g.byWords.get(norm(mm[1]));
    if (!def || used?.has(def.term)) continue;
    used?.add(def.term);
    out.push(text.slice(at, mm.index));
    out.push(
      <span class="cv-term" title={`${def.term}: ${def.text}`} key={mm.index}>
        {mm[1]}
      </span>,
    );
    at = mm.index + mm[1].length;
  }
  if (!out.length) return text;
  out.push(text.slice(at));
  return out;
}
