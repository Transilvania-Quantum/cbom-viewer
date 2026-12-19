import type { Prepared } from '../../model/prepare';
import { KIND_ORDER } from '../../model/prepare';
import type { PostureKey } from '../../model/types';
import { countByPosture } from '../../posture/posture';
import { fmtBytes, fmtDate, fmtInt, fmtPct, fmtTimestamp, plural } from '../../format';
import { Kpis, NotStated, Panel } from '../parts/bits';
import { PostureBar } from '../parts/posture';
import { providedBy } from '../../model/links';
import { RawProperties } from '../parts/props';
import { BASIS_ORDER } from '../../model/tq';
import { assetHref, AssetToken } from '../parts/bits';
import { postureOf } from '../../model/prepare';
import { midTrunc } from '../../format';
import { WeaknessList } from '../parts/tq';
import { CategoryMultiples, categoryRows } from './Categories';
import { capital, itemHref, StatusTag, statusOf } from '../parts/migration';
import { FATE_WORDS } from '../parts/findings';
import { FATES } from '../../model/findings';
import { docHref } from './Documents';

const KIND_PLURAL: Record<string, [string, string]> = {
  algorithm: ['algorithm', 'algorithms'],
  key: ['key', 'keys'],
  'other material': ['other material', 'other material'],
  certificate: ['certificate', 'certificates'],
  protocol: ['protocol', 'protocols'],
  'not stated': ['asset of no stated type', 'assets of no stated type'],
};

export function Overview({
  prep,
  onPosture,
  onKind,
  onWeakness,
}: {
  prep: Prepared;
  onPosture: (p: PostureKey) => void;
  onKind: (kind: string) => void;
  onWeakness: () => void;
}) {
  const { model } = prep;
  const assets = model.assets;
  const counts = countByPosture(
    assets.map((a) => a.key),
    prep.postures,
  );
  const total = assets.length;
  const kinds = KIND_ORDER.filter((k) => assets.some((a) => prep.kind.get(a.key) === k));
  const kindLine = kinds
    .map((k) => {
      const n = assets.filter((a) => prep.kind.get(a.key) === k).length;
      return `${fmtInt(n)} ${KIND_PLURAL[k][n === 1 ? 0 : 1]}`;
    })
    .join(' · ');
  const sys = model.system;
  const title = sys ? `${sys.name}${sys.version ? ' ' + sys.version : ''}` : prep.fileName;
  const doc = model.doc;
  const tq = prep.tq;
  const unratedUnknown = tq ? assets.filter((a) => prep.postures.get(a.key)?.p === 'unknown' && tq.nodes.get(a.key)?.unrated).length : 0;
  const cats = categoryRows(prep);

  if (total === 0) {
    return (
      <div class="cv-stack">
        <Header prep={prep} title={title} />
        <div class="tq-empty">
          <h3>This BOM has no cryptographic assets</h3>
          <p>
            It is a CycloneDX {doc.specVersion} document with {plural(model.others.length, 'other component')}, but none of type cryptographic-asset. The
            Components view lists what it has.
          </p>
          <a class="tq-btn" href="#/components">
            Show components
          </a>
        </div>
        <DocumentPanels prep={prep} />
      </div>
    );
  }

  return (
    <div class="cv-stack">
      <Header prep={prep} title={title} />
      <Kpis
        items={[
          { label: 'Cryptographic assets', value: fmtInt(total), context: kindLine },
          {
            label: 'Not assessed',
            value: fmtInt(counts.unknown),
            context: counts.unknown
              ? unratedUnknown
                ? `${fmtPct(counts.unknown, total)}% · ${fmtInt(unratedUnknown)} rated by no standard, and the CBOM says why`
                : `${fmtPct(counts.unknown, total)}% · no rule identifies them; reviewed first`
              : 'every asset is identified',
          },
          {
            label: 'Quantum-vulnerable',
            value: (
              <>
                {fmtPct(counts.vulnerable, total)}
                <small>%</small>
              </>
            ),
            context: `${plural(counts.vulnerable, 'asset')} · NIST deprecates them after 2030`,
          },
          {
            label: 'Disallowed',
            value: fmtInt(counts.disallowed),
            context: counts.disallowed ? 'below NIST’s minimum today, independent of PQC' : 'none below NIST’s minimum today',
          },
        ]}
      />

      <Panel title="Posture" right={<span class="small cv-muted">evaluated at {fmtDate(prep.refDate)}</span>}>
        <div class="tq-label">Posture · {plural(total, 'cryptographic asset')}</div>
        <div class="cv-gap-2" />
        <PostureBar counts={counts} onPick={onPosture} label="Posture of all assets" />
        <table class="cv-multiples">
          <caption class="tq-label">By kind of asset</caption>
          <tbody>
            {kinds.map((k) => {
              const keys = assets.filter((a) => prep.kind.get(a.key) === k).map((a) => a.key);
              const c = countByPosture(keys, prep.postures);
              return (
                <tr key={k}>
                  <th scope="row">
                    <button type="button" class="cv-linkbtn" onClick={() => onKind(k)}>
                      {KIND_PLURAL[k][1][0].toUpperCase() + KIND_PLURAL[k][1].slice(1)}
                    </button>
                  </th>
                  <td class="num tq-mono">{fmtInt(keys.length)}</td>
                  <td class="cv-mult-bar">
                    <PostureBar counts={c} inline legend={false} label={KIND_PLURAL[k][1]} />
                  </td>
                  <td class="small cv-muted">
                    {(['unknown', 'disallowed', 'vulnerable', 'hybrid', 'safe'] as PostureKey[])
                      .filter((p) => c[p])
                      .map((p) => `${fmtInt(c[p])} ${p === 'unknown' ? 'not assessed' : p === 'safe' ? 'quantum-safe' : p === 'vulnerable' ? 'quantum-vulnerable' : p}`)
                      .join(' · ')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p class="small cv-muted cv-note">
          Algorithms are classified from their family, name or OID; keys, certificates and protocols take the worst posture of what they are for or use. The
          Methodology view gives every rule. Select a posture or a kind to list its assets.
        </p>
      </Panel>

      {prep.deliverables?.migration && <MigrationPanel prep={prep} />}

      {cats.length > 0 && (
        <Panel title="By category" right={<a href="#/categories" class="small">The checklist, category by category</a>}>
          <CategoryMultiples prep={prep} rows={cats} />
        </Panel>
      )}

      {(tq || prep.deliverables?.findings) && <AnalysisPanels prep={prep} onWeakness={onWeakness} />}

      <DocumentPanels prep={prep} />
    </div>
  );
}

/** What our metadata properties say about the analysis, the weaknesses found, and what is there but unused. */
function AnalysisPanels({ prep, onWeakness }: { prep: Prepared; onWeakness: () => void }) {
  const d: NonNullable<Prepared['tq']>['doc'] = prep.tq?.doc ?? { builds: [], surfaces: [], code: { include: [], exclude: [] }, release: [], binaries: [], runs: [], notRun: [], checklist: [], unused: [], read: new Set() };
  const model = prep.model;
  const weak = model.assets.flatMap((a) => (prep.tq?.nodes.get(a.key)?.weaknesses ?? []).map((w) => ({ a, w })));
  const ran = d.runs.length + d.notRun.length;
  const dl = prep.deliverables;
  const x = dl?.findings;
  const scope = dl?.scope;
  const hasAnalysis = d.builds.length || d.build || d.surfaces.length || d.code.inScope !== undefined || d.release.length || d.binaries.length || ran || d.sourceCommit || x || scope;
  if (!hasAnalysis && !weak.length && !d.unused.length) return null;
  return (
    <>
    <div class="cv-cols">
      {hasAnalysis ? (
        <Panel title="How it was analysed">
          <dl class="cv-dl">
            {d.sourceCommit && (
              <>
                <dt>Source</dt>
                <dd>
                  commit{' '}
                  {model.repo?.commitUrl ? (
                    <a class="tq-mono" href={model.repo.commitUrl} target="_blank" rel="noopener noreferrer">
                      {d.sourceCommit.slice(0, 12)}
                    </a>
                  ) : (
                    <span class="tq-mono">{d.sourceCommit.slice(0, 12)}</span>
                  )}
                </dd>
              </>
            )}
            {d.build && (
              <>
                <dt>This CBOM</dt>
                <dd>
                  one build, <span class="tq-mono">{d.build.id}</span>
                  {d.build.fields.length > 0 && (
                    <ul class="cv-plain small cv-kv">
                      {d.build.fields.map(([k, v]) => (
                        <li key={k}>
                          <span class="cv-muted">{k}</span> <span class="tq-mono">{v}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </dd>
              </>
            )}
            {d.builds.length > 0 && !d.build && (
              <>
                <dt>Builds</dt>
                <dd>
                  {fmtInt(d.builds.length)}: <span class="tq-mono cv-wrap">{d.builds.join(', ')}</span>
                  {scope && scope.builds.length > 0 && (
                    <details class="cv-details">
                      <summary>What each is (scope.yaml)</summary>
                      <table class="tq-table tq-table--compact cv-scope-builds cv-st">
                        <thead>
                          <tr>
                            <th>Build</th>
                            <th>System</th>
                            <th>Release file</th>
                            <th>Signed with</th>
                          </tr>
                        </thead>
                        <tbody>
                          {scope.builds.map((b) => (
                            <tr key={b.host}>
                              <td class="tq-mono">{b.host}</td>
                              <td>{[b.os, b.arch].filter(Boolean).join(', ')}</td>
                              <td class="tq-mono small">
                                {b.artifact}
                                {b.installer && <div>{b.installer}</div>}
                              </td>
                              <td data-l="Signed with">{b.signing ?? <span class="cv-absent">not signed</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </details>
                  )}
                </dd>
              </>
            )}
            {d.surfaces.length > 0 && (
              <>
                <dt>Analyses</dt>
                <dd>{d.surfaces.join(', ')}</dd>
              </>
            )}
            {(d.code.inScope !== undefined || d.code.include.length > 0) && (
              <>
                <dt>Code</dt>
                <dd>
                  {d.code.scanned !== undefined && d.code.inScope !== undefined
                    ? `${fmtInt(d.code.scanned)} of ${plural(d.code.inScope, 'file')} in scope scanned`
                    : d.code.inScope !== undefined
                      ? `${plural(d.code.inScope, 'file')} in scope`
                      : 'scope stated'}
                  {(d.code.include.length > 0 || d.code.exclude.length > 0) && (
                    <details class="cv-details">
                      <summary>
                        Scope: {plural(d.code.include.length, 'pattern')} in, {fmtInt(d.code.exclude.length)} out
                      </summary>
                      <table class="tq-table tq-table--compact cv-scope cv-st">
                        <tbody>
                          {d.code.include.map((p, i) => (
                            <tr key={'i' + i}>
                              <td class="cv-muted">in</td>
                              <td class="tq-mono">{p.glob}</td>
                              <td class="small cv-muted">{p.why}</td>
                            </tr>
                          ))}
                          {d.code.exclude.map((p, i) => (
                            <tr key={'e' + i}>
                              <td class="cv-muted">out</td>
                              <td class="tq-mono">{p.glob}</td>
                              <td class="small cv-muted">{p.why}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </details>
                  )}
                </dd>
              </>
            )}
            {d.binaries.length > 0 && (
              <>
                <dt>Binaries</dt>
                <dd>
                  <Artifacts list={d.binaries} what="archive scanned" whats="archives scanned" />
                </dd>
              </>
            )}
            {d.release.length > 0 && (
              <>
                <dt>Release</dt>
                <dd>
                  <Artifacts list={d.release} what="release file read" whats="release files read" />
                </dd>
              </>
            )}
            {ran > 0 && (
              <>
                <dt>Runs</dt>
                <dd>
                  {d.builds.length > 1 ? `${fmtInt(d.runs.length)} of ${plural(d.builds.length, 'build')} run` : plural(d.runs.length, 'run')}
                  <details class="cv-details">
                    <summary>Each build</summary>
                    <ul class="cv-plain cv-runs">
                      {d.runs.map((r, i) => (
                        <li key={'r' + i}>
                          <span class="tq-mono cv-ink">{r.build}</span>
                          <div class="small cv-muted cv-wrap">
                            {r.fields.map(([k, v]) => (k ? `${k.replace(/_/g, ' ')} ${k === 'image' ? midTrunc(v, 20) : v}` : v)).join(' · ')}
                          </div>
                        </li>
                      ))}
                      {d.notRun.map((r, i) => (
                        <li key={'n' + i}>
                          <span class="tq-mono cv-ink">{r.build}</span> <span class="cv-absent">not run: {r.why}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </dd>
              </>
            )}
            {x && (
              <>
                <dt>Findings</dt>
                <dd>
                  <a href="#/findings">{plural(x.all.length, 'finding')}</a>:{' '}
                  {FATES.filter((f) => x.fate.includes(f))
                    .map((f) => `${fmtInt(x.fate.filter((y) => y === f).length)} ${FATE_WORDS[f].label.toLowerCase()}`)
                    .join(', ')}
                </dd>
              </>
            )}
            {scope && (scope.outputPolicy.never.length > 0 || scope.outputPolicy.only.length > 0) && (
              <>
                <dt>Output policy</dt>
                <dd>
                  {scope.outputPolicy.never.length > 0 && <>The tools never record {joinWords(scope.outputPolicy.never)}. </>}
                  {scope.outputPolicy.only.length > 0 && <>They record only {joinWords(scope.outputPolicy.only)}.</>}
                </dd>
              </>
            )}
          </dl>
        </Panel>
      ) : (
        <div />
      )}
      {d.unused.length > 0 ? (
        <Panel title="There, but unused" foot="Cryptography in the code or the binaries that the system never uses, so it is not an asset.">
          <ul class="cv-plain cv-unused">
            {d.unused.map((u, i) => (
              <li key={i}>
                {u.what && <b class="cv-ink">{u.what}: </b>}
                <span class="cv-ink2">{u.text}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : (
        <div />
      )}
    </div>
    {weak.length > 0 && (
      <Panel
        title={`Known weaknesses · ${fmtInt(weak.length)}`}
        right={
          <button type="button" class="tq-btn tq-btn--ghost" onClick={onWeakness}>
            List their assets
          </button>
        }
        foot="Weaknesses the CBOM states, apart from quantum posture."
        bodyClass="cv-flush"
      >
        <table class="tq-table tq-table--compact cv-weak-table cv-st">
          <thead>
            <tr>
              <th>Asset</th>
              <th>Weakness</th>
            </tr>
          </thead>
          <tbody>
            {weak.map(({ a, w }) => (
              <tr key={w.ptr}>
                <td>
                  <AssetToken node={a} p={postureOf(prep, a.key)} href={assetHref(a.key)} />
                </td>
                <td>
                  <WeaknessList list={[w]} compact />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    )}
    </>
  );
}

function joinWords(l: string[]) {
  return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`;
}

/** Stage 3: migration.yaml in brief: the items by status, and the work, most exposed first. */
function MigrationPanel({ prep }: { prep: Prepared }) {
  const d = prep.deliverables!;
  const m = d.migration!;
  const counts = m.statuses.map((s) => ({ s, items: m.items.filter((i) => i.status === s.id) })).filter((x) => x.items.length);
  const act = m.items.filter((i) => statusOf(m, i.status).act);
  const assetsIn = (items: typeof m.items) => new Set(items.flatMap((i) => i.assets)).size;
  return (
    <Panel title="Migration" right={<a href="#/migration" class="small">All {plural(m.items.length, 'item')}</a>} foot="TQ’s decisions, from migration.yaml: one item per use of cryptography, each with what to do and who can do it.">
      <div class="cv-cols cv-cols--tight">
        <table class="tq-table tq-table--compact cv-status-sum">
          <thead>
            <tr>
              <th>Status</th>
              <th class="num">Items</th>
              <th class="num">Assets</th>
            </tr>
          </thead>
          <tbody>
            {counts.map(({ s, items }) => (
              <tr key={s.id}>
                <td title={capital(s.label)}>
                  <StatusTag m={m} status={s.id} />
                </td>
                <td class="num tq-mono">{fmtInt(items.length)}</td>
                <td class="num tq-mono">{fmtInt(assetsIn(items))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {act.length > 0 && (
          <div>
            <div class="tq-label">{m.wording.actHeading.replace(/:$/, '')}</div>
            <ol class="cv-act cv-act--brief">
              {act.map((i) => (
                <li key={i.id}>
                  <a href={itemHref(i.id)}>{i.title}</a> <StatusTag m={m} status={i.status} />
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </Panel>
  );
}

function Artifacts({ list, what, whats }: { list: { name: string; hash?: string }[]; what: string; whats: string }) {
  return (
    <>
      {plural(list.length, what, whats)}
      <details class="cv-details">
        <summary>Names and hashes</summary>
        <ul class="cv-plain cv-artifacts">
          {list.map((x, i) => (
            <li key={i}>
              <span class="tq-mono cv-wrap">{x.name}</span>
              {x.hash && <span class="tq-mono cv-muted"> {midTrunc(x.hash, 14)}</span>}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

function Header({ prep, title }: { prep: Prepared; title: string }) {
  const { model } = prep;
  const sys = model.system;
  return (
    <div class="cv-head">
      <div class="tq-label">
        CycloneDX {model.doc.specVersion}
        {model.doc.version !== undefined && <> · version {model.doc.version}</>}
        {model.doc.timestamp && <> · {fmtDate(model.doc.timestamp)}</>}
      </div>
      <h1 class="report-title cv-title">{title}</h1>
      {sys?.description && <p class="report-body cv-lede">{sys.description}</p>}
      {prep.deliverables && <FolderLine prep={prep} />}
      {model.notices.map((n) => (
        <p key={n} class="small cv-notice">
          {n}
        </p>
      ))}
    </div>
  );
}

/** Rows of "What the CBOM states" for our properties. */
function TqCoverage({ prep }: { prep: Prepared }) {
  const tq = prep.tq!;
  const assets = prep.model.assets;
  const algs = assets.filter((a) => a.asset!.assetType === 'algorithm');
  const facts = assets.map((a) => tq.nodes.get(a.key));
  const of = (n: number, d: number) => `${fmtInt(n)} of ${fmtInt(d)}`;
  const basis = new Map<string, number>();
  for (const f of facts) if (f?.basis) basis.set(f.basis, (basis.get(f.basis) ?? 0) + 1);
  const basisLine = [...BASIS_ORDER.filter((b) => basis.has(b)), ...[...basis.keys()].filter((b) => !(BASIS_ORDER as readonly string[]).includes(b))]
    .map((b) => `${fmtInt(basis.get(b)!)} ${b}`)
    .join(', ');
  const levels = algs.filter((a) => tq.nodes.get(a.key)?.sources.length).length;
  const unrated = algs.filter((a) => tq.nodes.get(a.key)?.unrated).length;
  const shor = assets.filter((a) => tq.nodes.get(a.key)?.shor).length;
  const catchAll = facts.reduce((n, f) => n + (f?.catchAll ?? 0), 0);
  const withCatchAll = facts.filter((f) => f?.catchAll).length;
  const rows: [string, string, string][] = [];
  const withCat = facts.filter((f) => f?.category).length;
  if (withCat) rows.push(['Category', of(withCat, assets.length), `assets; ${plural(tq.categories.length, 'category', 'categories')}`]);
  if (basis.size) rows.push(['Basis', of(facts.filter((f) => f?.basis).length, assets.length), `assets; ${basisLine}`]);
  const withBuilds = facts.filter((f) => f?.builds).length;
  if (withBuilds) rows.push(['Builds', of(withBuilds, assets.length), 'assets; which builds contain each, and which show it']);
  if (levels || unrated) rows.push(['Levels cited', of(levels, algs.length), `algorithms; ${fmtInt(unrated)} rated by no standard, with the reason; ${fmtInt(shor)} broken by Shor`]);
  if (withCatchAll) rows.push(['Catch-all hits', fmtInt(catchAll), `on ${plural(withCatchAll, 'asset')}; counted, not listed`]);
  return (
    <>
      {rows.map(([k, v, d]) => (
        <tr key={k}>
          <td>{k}</td>
          <td class="num">{v}</td>
          <td class="cv-muted">{d}</td>
        </tr>
      ))}
    </>
  );
}

function DocumentPanels({ prep }: { prep: Prepared }) {
  const { model } = prep;
  const doc = model.doc;
  const sys = model.system;
  const assets = model.assets;
  const algs = assets.filter((a) => a.asset!.assetType === 'algorithm');
  const occ = assets.reduce((s, a) => s + a.occurrences.length, 0);
  const occLine = assets.reduce((s, a) => s + a.occurrences.filter((o) => o.line !== undefined).length, 0);
  const withProvider = assets.filter((a) => (prep.providers.get(a.key) ?? []).length > 0).length;
  const providers = [...(sys ? [sys] : []), ...model.others]
    .map((n) => ({ n, k: providedBy(model, n).length }))
    .filter((x) => x.k > 0)
    .sort((a, b) => b.k - a.k);
  const pointers = model.sources.reduce((s, x) => s + x.pointerCount, 0);
  const comp = new Map<string, number>();
  for (const v of model.compositionOf.values()) comp.set(v, (comp.get(v) ?? 0) + 1);

  const of = (n: number, d: number) => (d ? `${fmtInt(n)} of ${fmtInt(d)}` : '—');
  const warnings = model.findings.filter((f) => f.level === 'warning');
  const notices = model.findings.filter((f) => f.level === 'notice');

  return (
    <div class="cv-cols">
      <Panel title="This document">
        <dl class="cv-dl">
          <dt>Describes</dt>
          <dd>
            {sys ? (
              <>
                {sys.name}
                {sys.version && ` ${sys.version}`} <span class="cv-muted">({sys.type})</span>
                {sys.purl && <div class="tq-mono cv-muted cv-wrap">{sys.purl}</div>}
              </>
            ) : (
              <NotStated what="not stated (no metadata.component)" />
            )}
          </dd>
          <dt>File</dt>
          <dd>
            {prep.fileName}
            {model.bytes !== undefined && <span class="cv-muted"> · {fmtBytes(model.bytes)}</span>}
          </dd>
          <dt>Format</dt>
          <dd>
            {doc.bomFormat ?? 'CycloneDX'} {doc.specVersion}
          </dd>
          <dt>Serial number</dt>
          <dd class="tq-mono cv-wrap">{doc.serialNumber ?? <NotStated />}</dd>
          <dt>Version</dt>
          <dd>{doc.version ?? <NotStated />}</dd>
          <dt>Made</dt>
          <dd>{fmtTimestamp(doc.timestamp) ?? <NotStated />}</dd>
          <dt>Lifecycles</dt>
          <dd>{doc.lifecycles.length ? doc.lifecycles.join(', ') : <NotStated />}</dd>
          <dt>Manufacturer</dt>
          <dd>{doc.manufacturer ?? <NotStated />}</dd>
          {doc.supplier && (
            <>
              <dt>Supplier</dt>
              <dd>{doc.supplier}</dd>
            </>
          )}
          <dt>Authors</dt>
          <dd>{doc.authors.length ? doc.authors.join(', ') : <NotStated />}</dd>
          <dt>Licence</dt>
          <dd>{doc.licenses.length ? doc.licenses.join(', ') : <NotStated />}</dd>
          <dt>Distribution</dt>
          <dd>{doc.tlp ? `TLP:${doc.tlp.replace(/_/g, '+')}` : <NotStated />}</dd>
          <dt>Tools</dt>
          <dd>
            {doc.tools.length ? (
              <details class="cv-details">
                <summary>{plural(doc.tools.length, 'tool or data source', 'tools and data sources')}</summary>
                <ul class="cv-plain">
                  {doc.tools.map((t) => (
                    <li key={t.ref}>
                      {t.name}
                      {t.version && <span class="tq-mono cv-muted"> {t.version}</span>}
                      {t.kind === 'data' && <span class="cv-muted"> · data</span>}
                      {prep.tq?.images.get(t.ref) && <div class="tq-mono cv-muted small cv-wrap">{midTrunc(prep.tq.images.get(t.ref)!, 28)}</div>}
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <NotStated />
            )}
          </dd>
          {doc.properties.some((p) => !prep.tq?.doc.read.has(p.ptr)) && (
            <>
              <dt>Properties</dt>
              <dd>
                <details class="cv-details">
                  <summary>
                    {prep.tq?.doc.read.size
                      ? `${plural(doc.properties.length - prep.tq.doc.read.size, 'other property', 'other properties')} on the metadata`
                      : `${plural(doc.properties.length, 'property', 'properties')} on the metadata`}
                  </summary>
                  <RawProperties props={doc.properties} model={model} hide={prep.tq?.doc.read} />
                </details>
              </dd>
            </>
          )}
        </dl>
      </Panel>

      <Panel title="What the CBOM states">
        <table class="tq-table tq-table--compact cv-coverage cv-st cv-st--head2">
          <tbody>
            <tr>
              <td>Descriptions</td>
              <td class="num">{of(assets.filter((a) => a.description).length, assets.length)}</td>
              <td class="cv-muted">assets; a description is what tells same-named assets apart</td>
            </tr>
            <tr>
              <td>Algorithm family</td>
              <td class="num">{of(algs.filter((a) => a.asset!.algorithm?.family).length, algs.length)}</td>
              <td class="cv-muted">algorithms</td>
            </tr>
            <tr>
              <td>NIST quantum level</td>
              <td class="num">{of(algs.filter((a) => a.asset!.algorithm?.quantumLevel !== undefined).length, algs.length)}</td>
              <td class="cv-muted">algorithms; shown, never used alone for posture</td>
            </tr>
            <tr>
              <td>Evidence</td>
              <td class="num">{of(assets.filter((a) => a.occurrences.length).length, assets.length)}</td>
              <td class="cv-muted">
                assets; {plural(occ, 'occurrence')}, {fmtInt(occLine)} with a line
              </td>
            </tr>
            <tr>
              <td>Provider</td>
              <td class="num">{model.hasDependencies ? of(withProvider, assets.length) : '—'}</td>
              <td class="cv-muted">
                {model.hasDependencies
                  ? providers.length
                    ? `assets; ${providers
                        .slice(0, 3)
                        .map((x) => `${x.n.name} ${x.k}`)
                        .join(', ')}${providers.length > 3 ? ', …' : ''}`
                    : 'assets; no dependencies entry provides one'
                  : 'no dependencies section: providers unknown'}
              </td>
            </tr>
            <tr>
              <td>Completeness</td>
              <td class="num">{comp.size ? fmtInt([...comp.values()].reduce((a, b) => a + b, 0)) : '—'}</td>
              <td class="cv-muted">
                {comp.size
                  ? [...comp.entries()].map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', ')
                  : 'no compositions: how complete the lists are is unknown'}
              </td>
            </tr>
            {prep.tq && <TqCoverage prep={prep} />}
            <tr>
              <td>Citations</td>
              <td class="num">{model.sources.length ? fmtInt(model.sources.length) : '—'}</td>
              <td class="cv-muted">{model.sources.length ? `sources credited with ${fmtInt(pointers)} fields` : 'none: who supplied each field is not stated'}</td>
            </tr>
          </tbody>
        </table>
        {(warnings.length > 0 || notices.length > 0) && (
          <div class="cv-findings">
            <div class="tq-label">Checks</div>
            <ul class="cv-plain">
              {[...warnings, ...notices].map((f, i) => (
                <li key={i}>
                  <span class="cv-flag">{f.level === 'warning' ? 'Check' : 'Note'}</span> {f.text}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
    </div>
  );
}

/** Stage 3: what came beside the CBOM, and where to start reading. */
function FolderLine({ prep }: { prep: Prepared }) {
  const d = prep.deliverables!;
  const summary = d.files.find((f) => f.path.toLowerCase() === 'summary.md');
  const report = d.files.find((f) => f.path.toLowerCase() === 'report.md');
  const parts = [
    d.migration && <a href="#/migration">{plural(d.migration.items.length, 'migration item')}</a>,
    d.findings && <a href="#/findings">{plural(d.findings.all.length, 'finding')}</a>,
    d.files.some((f) => f.role === 'document') && <a href="#/documents">{plural(d.files.filter((f) => f.role === 'document').length, 'document')}</a>,
  ].filter(Boolean);
  return (
    <p class="cv-folder-line">
      Opened with {d.folder ? <>its folder, <span class="tq-mono">{d.folder}</span></> : 'the files beside it'}
      {parts.length > 0 && (
        <>
          :{' '}
          {parts.map((p, i) => (
            <span key={i}>
              {i > 0 && (i === parts.length - 1 ? ' and ' : ', ')}
              {p}
            </span>
          ))}
        </>
      )}
      .
      {summary && (
        <>
          {' '}
          Start with <a href={docHref(summary.path)}>the summary</a>, written by people
          {report && (
            <>
              , then <a href={docHref(report.path)}>the report</a>
            </>
          )}
          .
        </>
      )}
      {d.notices.length > 0 && (
        <span class="cv-notice cv-block small">
          {d.notices.map((n, i) => (
            <span key={i} class="cv-block">
              <span class="tq-mono">{n.path}</span> {n.message}
            </span>
          ))}
        </span>
      )}
    </p>
  );
}
