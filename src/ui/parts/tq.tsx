import { Fragment } from 'preact';
import { withTerms, type Glossary } from './migration';
import type { Prepared } from '../../model/prepare';
import { postureOf } from '../../model/prepare';
import { BASIS_WORDS, categoryLabel, refSegments, type LevelSource, type TqFacts, type Weakness } from '../../model/tq';
import { fmtInt, plural } from '../../format';
import { assetHref, EvidenceRef } from './bits';
import { Glyph } from './posture';

/** The MITRE page of a CWE, e.g. CWE-328. */
export function cweHref(id: string): string | undefined {
  const m = /^CWE-(\d+)$/.exec(id);
  return m ? `https://cwe.mitre.org/data/definitions/${m[1]}.html` : undefined;
}

export function WeaknessList({ list, compact }: { list: Weakness[]; compact?: boolean }) {
  return (
    <ul class={compact ? 'cv-plain cv-weak cv-weak--compact' : 'cv-plain cv-weak'}>
      {list.map((w) => (
        <li key={w.ptr}>
          {w.id && <span class="tq-mono cv-weak-id">{w.id}</span>}
          <span class="cv-weak-text">
            {w.text}
            {w.cwe.map((c) => {
              const href = cweHref(c);
              return (
                <Fragment key={c}>
                  {' '}
                  {href ? (
                    <a class="tq-mono cv-cwe" href={href} target="_blank" rel="noopener noreferrer">
                      {c}
                    </a>
                  ) : (
                    <span class="tq-mono cv-cwe">{c}</span>
                  )}
                </Fragment>
              );
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The CBOM's own sources for its levels, each a Src reference, linked when it has a URL. */
export function LevelSources({ sources }: { sources: LevelSource[] }) {
  return (
    <div class="cv-level-sources">
      {sources.map((s, i) => (
        <EvidenceRef key={i} src="Src" href={s.url}>
          {s.text}
        </EvidenceRef>
      ))}
    </div>
  );
}

/** "Measured: seen in a run of the release" */
export function basisWords(basis: string | undefined): string | undefined {
  if (!basis) return undefined;
  const w = BASIS_WORDS[basis];
  return w ? `${basis.charAt(0).toUpperCase() + basis.slice(1)}: ${w}` : basis;
}

/** "in 8 of 8 builds; 6 show it" */
export function buildsLine(prep: Prepared, f: TqFacts): string | undefined {
  if (!f.builds) return undefined;
  const all = prep.tq?.doc.builds.length ?? 0;
  const n = f.builds.length;
  if (n === 0) return 'in no build';
  const inN = all > 1 ? `in ${fmtInt(n)} of ${fmtInt(all)} builds` : n === 1 ? `in ${f.builds[0]}` : `in ${plural(n, 'build')}`;
  if (!f.shown) return inN;
  const s = f.shown.length;
  const shown = s === n ? (n === 1 ? 'its binaries or runs show it' : 'all show it') : s === 0 ? 'none shows it in its own binaries or runs' : `${fmtInt(s)} show it in their own binaries or runs`;
  return `${inN}; ${shown}`;
}

/**
 * Which builds contain the asset and which show it: one row per build of the
 * analysis, so a build that lacks it is visible too.
 */
export function BuildsTable({ prep, f }: { prep: Prepared; f: TqFacts }) {
  const all = prep.tq?.doc.builds.length ? prep.tq.doc.builds : (f.builds ?? []);
  if (!all.length || !f.builds) return null;
  const has = new Set(f.builds);
  const shows = new Set(f.shown ?? []);
  return (
    <table class="tq-table tq-table--compact cv-builds">
      <thead>
        <tr>
          <th>Build</th>
          <th>Contains it</th>
          <th>Shown by its own binaries or runs</th>
        </tr>
      </thead>
      <tbody>
        {all.map((b) => (
          <tr key={b}>
            <td class="tq-mono">{b}</td>
            <td>{has.has(b) ? 'yes' : <span class="cv-absent">no</span>}</td>
            <td>{!has.has(b) ? '' : f.shown === undefined ? <span class="cv-absent">not stated</span> : shows.has(b) ? 'yes' : <span class="cv-absent">no</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Text that names ids in parentheses, each linked to its asset, component or
 * category. The punctuation around a link stays on its line: "(", "),".
 */
export function LinkedText({ prep, text, glossary, used }: { prep: Prepared; text: string; glossary?: Glossary; used?: Set<string> }) {
  const m = prep.model;
  const cats = new Set(prep.tq?.categories ?? []);
  const segs = refSegments(text, (id) => {
    const key = m.byRef.get(id);
    if (key) return { key };
    return cats.has(id) ? { category: id } : undefined;
  });
  // Move the punctuation touching each link into the link's unbreakable span.
  const parts: { text?: string; seg?: Exclude<(typeof segs)[number], string>; before?: string; after?: string }[] = segs.map((s) =>
    typeof s === 'string' ? { text: s } : { seg: s, before: '', after: '' },
  );
  parts.forEach((p, i) => {
    if (!p.seg) return;
    const prev = parts[i - 1];
    if (prev?.text !== undefined) {
      const b = /\S*$/.exec(prev.text)![0];
      prev.text = prev.text.slice(0, prev.text.length - b.length);
      p.before = b;
    }
    const next = parts[i + 1];
    if (next?.text !== undefined) {
      const a = /^[^\s\w]*/.exec(next.text)![0];
      next.text = next.text.slice(a.length);
      p.after = a;
    }
  });
  return (
    <>
      {parts.map((p, i) => {
        if (!p.seg) return <Fragment key={i}>{glossary ? withTerms(p.text ?? '', glossary, used) : p.text}</Fragment>;
        const s = p.seg;
        let link;
        if ('category' in s) {
          link = (
            <a class="tq-mono cv-ref" href={`#/categories/${encodeURIComponent(s.category)}`} title={`The ${categoryLabel(s.category)} category`}>
              {s.ref}
            </a>
          );
        } else {
          const n = m.nodes.get(s.key)!;
          link = n.asset ? (
            <a class="tq-mono cv-ref" href={assetHref(n.key)} title={n.name}>
              <Glyph p={postureOf(prep, n.key)} sm />
              {s.ref}
            </a>
          ) : (
            <a class="tq-mono cv-ref" href={`#/components/${encodeURIComponent(n.key)}`} title={n.name}>
              {s.ref}
            </a>
          );
        }
        return (
          <span key={i} class="cv-nowrap">
            {p.before}
            {link}
            {p.after}
          </span>
        );
      })}
    </>
  );
}
