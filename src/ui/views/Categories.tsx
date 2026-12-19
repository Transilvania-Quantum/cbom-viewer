import type { Prepared } from '../../model/prepare';
import { postureOf } from '../../model/prepare';
import type { Node, PostureKey } from '../../model/types';
import { POSTURE_ORDER } from '../../model/types';
import { categoryLabel, type ChecklistEntry } from '../../model/tq';
import { countByPosture } from '../../posture/posture';
import { fmtInt, plural } from '../../format';
import { assetHref, AssetToken, Panel, tokenParams } from '../parts/bits';
import { PostureBar } from '../parts/posture';
import { LinkedText } from '../parts/tq';
import { itemHref, StatusTag } from '../parts/migration';

const WORD: Record<PostureKey, string> = {
  unknown: 'not assessed',
  disallowed: 'disallowed',
  vulnerable: 'quantum-vulnerable',
  hybrid: 'hybrid',
  safe: 'quantum-safe',
};

export interface CategoryRow {
  id: string;
  label: string;
  assets: Node[];
  check?: ChecklistEntry;
  weaknesses: number;
}

/** Categories in the checklist's order, each with its assets and checklist answer. */
export function categoryRows(prep: Prepared): CategoryRow[] {
  const tq = prep.tq;
  if (!tq) return [];
  return tq.categories.map((id) => {
    const assets = prep.model.assets.filter((a) => tq.nodes.get(a.key)?.category === id);
    return {
      id,
      label: categoryLabel(id),
      assets,
      check: tq.doc.checklist.find((c) => c.category === id),
      weaknesses: assets.reduce((n, a) => n + (tq.nodes.get(a.key)?.weaknesses.length ?? 0), 0),
    };
  });
}

export function categoryHref(id: string) {
  return `#/categories/${encodeURIComponent(id)}`;
}

function countsLine(c: Record<PostureKey, number>) {
  return POSTURE_ORDER.filter((p) => c[p])
    .map((p) => `${fmtInt(c[p])} ${WORD[p]}`)
    .join(' · ');
}

/** One row per category: name, count, posture bar, counts in words. The Overview and the Categories view share it. */
export function CategoryMultiples({ prep, rows, caption }: { prep: Prepared; rows: CategoryRow[]; caption?: string }) {
  return (
    <table class="cv-multiples cv-multiples--cats">
      {caption && <caption class="tq-label">{caption}</caption>}
      <tbody>
        {rows.map((r) => {
          const c = countByPosture(
            r.assets.map((a) => a.key),
            prep.postures,
          );
          return (
            <tr key={r.id}>
              <th scope="row">
                <a href={categoryHref(r.id)}>{r.label}</a>
              </th>
              <td class="num tq-mono">{fmtInt(r.assets.length)}</td>
              <td class="cv-mult-bar">{r.assets.length > 0 && <PostureBar counts={c} inline legend={false} label={r.label} />}</td>
              <td class="small cv-muted">
                {r.assets.length ? countsLine(c) : r.check?.none ? 'none found' : 'no assets'}
                {r.weaknesses > 0 && ` · ${plural(r.weaknesses, 'known weakness', 'known weaknesses')}`}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Categories({ prep, onList }: { prep: Prepared; onList: (category: string) => void }) {
  const rows = categoryRows(prep);
  const assigned = rows.reduce((n, r) => n + r.assets.length, 0);
  const total = prep.model.assets.length;
  const answered = rows.filter((r) => r.check?.answer).length;
  return (
    <div class="cv-stack">
      <div class="cv-head">
        <div class="tq-label">
          {plural(rows.length, 'category', 'categories')} · {fmtInt(assigned)} of {plural(total, 'asset')}
          {answered > 0 && <> · {fmtInt(answered)} answered in the checklist</>}
        </div>
        <h1 class="report-title cv-title">Where the cryptography is</h1>
        <p class="report-body cv-lede">
          Every asset belongs to one category: one of the places the analysis looks for cryptography, decided before the analysis so that no kind is skipped.
          Each category has the checklist's answer: what was found there, with the assets it names linked, and what isn't covered yet.
        </p>
      </div>
      <Panel title="Categories">
        <CategoryMultiples prep={prep} rows={rows} />
        {assigned < total && (
          <p class="small cv-muted cv-note">
            {plural(total - assigned, 'asset')} {total - assigned === 1 ? 'has' : 'have'} no category.
          </p>
        )}
      </Panel>
      {rows.map((r) => (
        <CategorySection key={r.id} prep={prep} row={r} onList={onList} />
      ))}
    </div>
  );
}

function CategorySection({ prep, row, onList }: { prep: Prepared; row: CategoryRow; onList: (category: string) => void }) {
  const c = countByPosture(
    row.assets.map((a) => a.key),
    prep.postures,
  );
  const sorted = [...row.assets].sort(
    (a, b) =>
      POSTURE_ORDER.indexOf(postureOf(prep, a.key)) - POSTURE_ORDER.indexOf(postureOf(prep, b.key)) ||
      a.name.localeCompare(b.name) ||
      (a.ref ?? '').localeCompare(b.ref ?? ''),
  );
  const params = tokenParams(sorted);
  const d = prep.deliverables;
  const question = d?.scope?.questions.get(row.id);
  const m = d?.migration;
  const items = m ? m.items.filter((i) => row.assets.some((a) => d!.itemsOf.get(a.key)?.includes(i))) : [];
  return (
    <Panel
      id={`cat-${row.id}`}
      title={row.label}
      right={
        row.assets.length > 0 && (
          <button type="button" class="tq-btn tq-btn--ghost" onClick={() => onList(row.id)}>
            List {plural(row.assets.length, 'asset')}
          </button>
        )
      }
    >
      <div class="tq-mono cv-muted small cv-cat-id">{row.id}</div>
      {row.assets.length > 0 && (
        <div class="cv-cat-bar">
          <PostureBar counts={c} inline legend={false} label={row.label} />
          <span class="small cv-muted">{countsLine(c)}</span>
        </div>
      )}
      {question && (
        <p class="cv-question">
          <span class="tq-label">Question</span> {question}
        </p>
      )}
      {row.check?.answer ? (
        <p class="report-body cv-answer">
          {row.check.none && <b class="cv-ink">None found. </b>}
          <LinkedText prep={prep} text={row.check.answer} />
        </p>
      ) : (
        <p class="small cv-muted">The CBOM has no checklist answer for this category.</p>
      )}
      {row.check?.later && (
        <p class="small cv-notice">
          <span class="cv-flag">Not covered yet</span> <LinkedText prep={prep} text={row.check.later} />
        </p>
      )}
      {sorted.length > 0 && (
        <div class="cv-sub">
          <div class="tq-label">Its assets</div>
          <div class="cv-tokens">
            {sorted.map((a) => (
              <AssetToken key={a.key} node={a} p={postureOf(prep, a.key)} href={assetHref(a.key)} param={params.get(a.key)} title={a.description} />
            ))}
          </div>
        </div>
      )}
      {m && items.length > 0 && (
        <div class="cv-sub">
          <div class="tq-label">Its migration items</div>
          <ul class="cv-plain cv-cat-items">
            {items.map((i) => {
              const n = row.assets.filter((a) => d!.itemsOf.get(a.key)?.includes(i)).length;
              return (
                <li key={i.id}>
                  <a href={itemHref(i.id)}>
                    {i.n}. {i.title}
                  </a>{' '}
                  <StatusTag m={m} status={i.status} /> <span class="small cv-muted">{n === i.assets.length ? `all ${plural(n, 'asset')}` : `${fmtInt(n)} of its ${plural(i.assets.length, 'asset')}`}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}
