import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import type { Prepared } from '../../model/prepare';
import { postureOf } from '../../model/prepare';
import type { InventoryEntry, Matcher } from '../../model/deliverables';
import { hostOf, pyStr, type Fate, type Finding } from '../../model/findings';
import { fmtInt, plural } from '../../format';
import { AssetToken, assetHref } from './bits';
import { codeHref } from '../views/AssetDrawer';

export const FATE_WORDS: Record<Fate, { label: string; about: string }> = {
  evidence: { label: 'Evidence', about: 'cited by the CBOM as an occurrence of an asset or library' },
  'catch-all': { label: 'Catch-all', about: 'a crypto word or header name an asset’s matchers claim: counted toward the asset, not listed' },
  'false-positive': { label: 'Not cryptography', about: 'set aside by the inventory as a false positive, with its reason' },
  unused: { label: 'Present, unused', about: 'cryptography that is there but that nothing uses, with the inventory’s reason' },
  elsewhere: { label: 'Not in this CBOM', about: 'claimed for an asset this CBOM does not have: a build’s CBOM leaves out the assets of other builds' },
  'not-cited': { label: 'Not accounted for', about: 'neither cited by the CBOM nor accounted for by the inventory read here' },
};

/** What became of a number of findings, as a clause: for one, and for more. */
const FATE_CLAUSES: Record<Fate, [string, string]> = {
  evidence: ['became evidence for an asset or library', 'became evidence for an asset or library'],
  'catch-all': ['is a broad match counted toward one', 'are broad matches counted toward one'],
  'false-positive': ['is not cryptography', 'are not cryptography'],
  unused: ['is present but unused', 'are present but unused'],
  elsewhere: ['belongs to an asset of other builds', 'belong to assets of other builds'],
  'not-cited': ['is not accounted for', 'are not accounted for'],
};

/** What became of the findings, in a sentence. */
export function fatesSentence(counts: [Fate, number][]): string {
  const parts = counts.filter(([, n]) => n > 0).map(([f, n]) => `${fmtInt(n)} ${FATE_CLAUSES[f][n === 1 ? 0 : 1]}`);
  return (parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}` : (parts[0] ?? '')) + '.';
}

/** A matcher as inventory.yaml writes it: `rule` first, then each key; a pattern after ~. */
export function MatcherText({ m }: { m: Matcher }) {
  const rest = Object.entries(m).filter(([k]) => k !== 'rule');
  return (
    <span class="tq-mono cv-matcher">
      {m.rule ?? <span class="cv-muted">any rule</span>}
      {rest.map(([k, v]) => (
        <Fragment key={k}>
          {' '}
          <span class={k.endsWith('~') ? 'cv-matcher-re' : undefined}>
            {k}
            {k.endsWith('~') ? ' ' : '='}
            {v}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** The parameters of a finding, as cbom-tools writes them in an occurrence. */
export function paramsText(f: Finding): string {
  return Object.entries(f.params)
    .filter(([k]) => k !== 'host')
    .map(([k, v]) => `${k}=${pyStr(v)}`)
    .join(' ');
}

function where(prep: Prepared, f: Finding) {
  const href = f.surface === 'code' ? codeHref(prep, f.path, f.line) : undefined;
  const loc = (
    <>
      {f.path}
      {f.line !== undefined && `:${f.line}`}
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" class="tq-mono">
      {loc}
    </a>
  ) : (
    <span class="tq-mono">{loc}</span>
  );
}

/** What became of a finding: the assets it is evidence for, or the inventory entry that set it aside. */
export function FateCell({ prep, i }: { prep: Prepared; i: number }) {
  const x = prep.deliverables!.findings!;
  const fate = x.fate[i];
  const cited = x.citedBy.get(i) ?? [];
  const claimed = x.claimedBy.get(i) ?? [];
  const tokens = (keys: string[]) =>
    keys.map((k) => {
      const n = prep.model.nodes.get(k);
      if (!n) return null;
      return n.asset ? (
        <AssetToken key={k} node={n} p={postureOf(prep, k)} href={assetHref(k)} />
      ) : (
        <a key={k} href={`#/components/${encodeURIComponent(k)}`}>
          {n.name}
        </a>
      );
    });
  if (fate === 'evidence') return <span class="cv-fate">{tokens(cited)}</span>;
  if (fate === 'catch-all')
    return (
      <span class="cv-fate">
        <span class="small cv-muted">catch-all, counted toward </span>
        {tokens(claimed.filter((e) => e.kind === 'asset' || e.kind === 'library').map((e) => prep.model.byRef.get(e.id ?? '') ?? '').filter(Boolean))}
      </span>
    );
  if (fate === 'elsewhere')
    return (
      <span class="small">
        <span class="cv-muted">for </span>
        {claimed
          .filter((e) => e.kind === 'asset' || e.kind === 'library')
          .map((e, k) => (
            <Fragment key={k}>
              {k > 0 && ', '}
              <span class="tq-mono">{e.id}</span>
            </Fragment>
          ))}
        <span class="cv-muted">, not in this CBOM</span>
      </span>
    );
  const entry = claimed.find((e) => e.kind === fate);
  if (entry) return <EntryReason entry={entry} />;
  return <span class="cv-absent">{FATE_WORDS[fate].label.toLowerCase()}</span>;
}

export function EntryReason({ entry }: { entry: InventoryEntry }) {
  return (
    <span class="small">
      <span class="cv-muted">{entry.kind === 'unused' ? 'Unused' : 'Not cryptography'}: </span>
      <a href={`#/findings/${entry.kind}-${entry.index}`} title={entry.reason}>
        {entry.reason ? firstSentence(entry.reason) : `entry ${entry.index}`}
      </a>
    </span>
  );
}

export function firstSentence(s: string): string {
  const m = /^(.{20,}?[.;:])\s/.exec(s);
  const out = m ? m[1].replace(/[;:]$/, '') : s;
  return out.length > 140 ? out.slice(0, 137) + '…' : out;
}

/** Findings in a table, a page at a time. */
export function FindingTable({ prep, list, fate = true, page = 50 }: { prep: Prepared; list: number[]; fate?: boolean; page?: number }) {
  const [shown, setShown] = useState(page);
  const all = prep.deliverables!.findings!.all;
  const builds = new Set(list.map((i) => hostOf(all[i])).filter(Boolean)).size > 0;
  return (
    <>
      <table class="tq-table tq-table--compact cv-ftable cv-st">
        <thead>
          <tr>
            <th>Where</th>
            <th>Rule and parameters</th>
            {builds && <th>Build</th>}
            {fate && <th>What became of it</th>}
          </tr>
        </thead>
        <tbody>
          {list.slice(0, shown).map((i) => {
            const f = all[i];
            return (
              <tr key={i}>
                <td class="cv-f-where">{where(prep, f)}</td>
                <td class="cv-f-rule">
                  <span class="tq-mono">{f.rule}</span>
                  {f.kind === 'catch-all' && <span class="cv-tag">catch-all</span>}
                  <div class="tq-mono cv-f-params">{paramsText(f)}</div>
                </td>
                {builds && <td class="tq-mono cv-f-host" data-l="Build">{hostOf(f) ?? <span class="cv-absent">every build</span>}</td>}
                {fate && (
                  <td data-l="What became of it">
                    <FateCell prep={prep} i={i} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {list.length > shown && (
        <button type="button" class="tq-btn tq-btn--ghost cv-more" onClick={() => setShown(shown + page * 4)}>
          Show {fmtInt(Math.min(page * 4, list.length - shown))} more of {plural(list.length - shown, 'finding')}
        </button>
      )}
    </>
  );
}
