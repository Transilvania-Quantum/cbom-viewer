import { Fragment } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { Prepared } from '../../model/prepare';
import type { InventoryEntry } from '../../model/deliverables';
import { checkPasses, FATES, hostOf, type Fate, type FindingsFile } from '../../model/findings';
import { fmtBytes, fmtInt, midTrunc, plural } from '../../format';
import { NotStated, Panel } from '../parts/bits';
import { Chevron, SearchIcon } from '../parts/bits';
import { FATE_WORDS, fatesSentence, FindingTable, MatcherText, paramsText } from '../parts/findings';

/**
 * Stage 3: every finding of the findings files, and what became of it:
 * evidence in the CBOM, a catch-all hit counted toward an asset, not
 * cryptography, or present but unused.
 */
export function Findings({ prep }: { prep: Prepared }) {
  const d = prep.deliverables!;
  const x = d.findings!;
  const count = (fate: Fate, l?: number[]) => (l ? l.filter((i) => x.fate[i] === fate).length : x.fate.filter((f) => f === fate).length);
  const fates = FATES.filter((f) => count(f) > 0);
  const inv = d.inventory;
  const build = prep.tq?.doc.build?.id;
  return (
    <div class="cv-stack">
      <header>
        <div class="tq-label">Findings · from {x.files.map((f) => f.path).join(', ')}</div>
        <h1 class="cv-title">What the tools found, and what became of each finding</h1>
        <p class="report-body cv-lede">
          <b>These are raw tool results, not problems.</b> The tools recorded {plural(x.all.length, 'place')} where cryptography may be used
          {build ? `, in this build (${build}) or in every build` : ''}. {fatesSentence(fates.map((f) => [f, count(f)]))}{' '}
          {inv ? (
            <>
              These decisions are in <a href="#/documents/inventory.yaml">inventory.yaml</a>, reviewed by people.
            </>
          ) : (
            'Without inventory.yaml, the rest is not explained.'
          )}
          {d.migration && (
            <>
              {' '}
              What needs attention is in <a href="#/migration">Migration</a>.
            </>
          )}
        </p>
      </header>

      <SelfCheckPanel prep={prep} />

      <Panel title="By surface" bodyClass="cv-flush">
        <table class="tq-table cv-fate-table cv-st cv-st--pairs">
          <thead>
            <tr>
              <th>Surface</th>
              <th class="num">Findings</th>
              {fates.map((f) => (
                <th key={f} class="num" title={FATE_WORDS[f].about}>
                  {FATE_WORDS[f].label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {x.files.map((file) => {
              const l = range(file);
              return (
                <tr key={file.path}>
                  <td>
                    <a href={`#/findings/surface-${file.surface}`}>{file.surface}</a>
                    <span class="small cv-muted"> · {file.tools.map((t) => t.name + (t.version ? ' ' + t.version : '')).join(', ')}</span>
                  </td>
                  <td class="num tq-mono" data-l="Findings">{fmtInt(file.count)}</td>
                  {fates.map((f) => (
                    <td key={f} class="num tq-mono" data-l={FATE_WORDS[f].label}>
                      {count(f, l) ? fmtInt(count(f, l)) : <span class="cv-absent">·</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {x.files.length > 1 && (
            <tfoot>
              <tr>
                <td>All</td>
                <td class="num tq-mono" data-l="Findings">{fmtInt(x.all.length)}</td>
                {fates.map((f) => (
                  <td key={f} class="num tq-mono" data-l={FATE_WORDS[f].label}>
                    {fmtInt(count(f))}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </Panel>

      {inv && (inv.falsePositives.length > 0 || inv.unused.length > 0) && (
        <Panel title="Set aside by the inventory" id="fnd-set-aside" right={<span class="small cv-muted">inventory.yaml: false_positives and unused</span>}>
          <p class="small cv-muted cv-tight">
            Each entry is one decision, with its reason; its matchers pick the findings it covers, here and in every later analysis. Unused entries are in the
            CBOM too (Overview: There, but unused).
          </p>
          {[...inv.unused, ...inv.falsePositives].map((e) => (
            <SetAside key={`${e.kind}-${e.index}`} prep={prep} entry={e} />
          ))}
        </Panel>
      )}

      <AllFindings prep={prep} />

      {x.files.map((f) => (
        <SurfacePanel key={f.path} prep={prep} file={f} />
      ))}
    </div>
  );
}

function range(f: FindingsFile): number[] {
  return Array.from({ length: f.count }, (_, k) => f.start + k);
}

function SelfCheckPanel({ prep }: { prep: Prepared }) {
  const d = prep.deliverables!;
  const x = d.findings!;
  const c = x.check;
  if (!c) return null;
  if (checkPasses(c))
    return (
      <p class="cv-note" role="note">
        <b>The CBOM and the findings agree.</b> All {fmtInt(c.occurrences)} occurrences of the CBOM name a finding of these files, and the inventory's matchers,
        applied by the viewer as cbom-tools' README defines them, bind the same findings to the same components and count the same catch-all hits.
      </p>
    );
  const name = (k: string) => prep.model.nodes.get(k)?.ref ?? k;
  return (
    <div class="cv-notice" role="note">
      <b>The viewer's reading of the findings differs from the CBOM.</b> The CBOM is shown as it is; these differences say the findings files, the inventory
      or the CBOM changed apart, or that the viewer reads a matcher differently from cbom-tools.
      <ul>
        {c.unmatched.length > 0 && (
          <li>
            {plural(c.unmatched.length, 'occurrence')} of the CBOM name no finding, e.g. <span class="tq-mono">{c.unmatched[0].location}</span> on{' '}
            <span class="tq-mono">{name(c.unmatched[0].ref)}</span>.
          </li>
        )}
        {c.claimedNotCited.length > 0 && (
          <li>
            {plural(c.claimedNotCited.length, 'finding')} the inventory binds to a component the CBOM doesn't cite there, e.g. on{' '}
            <span class="tq-mono">{name(c.claimedNotCited[0].ref)}</span>.
          </li>
        )}
        {c.citedNotClaimed.length > 0 && (
          <li>
            {plural(c.citedNotClaimed.length, 'finding')} the CBOM cites that the inventory's matchers don't bind there, e.g. on{' '}
            <span class="tq-mono">{name(c.citedNotClaimed[0].ref)}</span>.
          </li>
        )}
        {c.catchAll.map((a) => (
          <li key={a.ref}>
            <span class="tq-mono">{name(a.ref)}</span>: the CBOM states {plural(a.stated, 'catch-all hit')}, the matchers find {fmtInt(a.counted)}.
          </li>
        ))}
        {c.badPatterns.map((p) => (
          <li key={p}>
            A pattern the viewer can't read: <span class="tq-mono">{p}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SetAside({ prep, entry }: { prep: Prepared; entry: InventoryEntry }) {
  const x = prep.deliverables!.findings!;
  const list = (x.claims.get(entry) ?? []).filter((i) => x.fate[i] === entry.kind);
  const [open, setOpen] = useState(false);
  return (
    <div class="cv-setaside" id={`fnd-${entry.kind}-${entry.index}`}>
      <div class="cv-setaside-h">
        <span class="cv-tag">{entry.kind === 'unused' ? 'unused' : 'not cryptography'}</span>
        <span class="cv-setaside-reason">{entry.reason ?? <NotStated what="no reason given" />}</span>
      </div>
      <div class="cv-setaside-m">
        {entry.matchers.map((m, k) => (
          <div key={k}>
            <MatcherText m={m} /> <span class="small cv-muted">· {plural(x.matcherHits.get(m) ?? 0, 'finding')}</span>
          </div>
        ))}
      </div>
      {list.length > 0 && (
        <button type="button" class="cv-linkbtn small" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Chevron open={open} /> {open ? 'Hide' : 'Show'} its {plural(list.length, 'finding')}
        </button>
      )}
      {open && <FindingTable prep={prep} list={list} fate={false} />}
    </div>
  );
}

/** Every finding, by rule, with filters for surface, what became of it, and build. */
function AllFindings({ prep }: { prep: Prepared }) {
  const x = prep.deliverables!.findings!;
  const [q, setQ] = useState('');
  const [surface, setSurface] = useState<string>();
  const [fate, setFate] = useState<Fate>();
  const [host, setHost] = useState<string>();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const hosts = useMemo(() => [...new Set(x.all.map(hostOf).filter((h): h is string => !!h))].sort(), [x]);
  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    return x.all
      .filter((f) => (!surface || f.surface === surface) && (!fate || x.fate[f.i] === fate) && (!host || hostOf(f) === host))
      .filter((f) => !query || f.path.toLowerCase().includes(query) || f.rule.toLowerCase().includes(query) || paramsText(f).toLowerCase().includes(query))
      .map((f) => f.i);
  }, [x, q, surface, fate, host]);
  const byRule = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const i of shown) {
      const r = x.all[i].rule;
      const l = m.get(r);
      if (l) l.push(i);
      else m.set(r, [i]);
    }
    return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }, [shown]);
  const chip = <T extends string>(cur: T | undefined, v: T | undefined, set: (v: T | undefined) => void, label: string) => (
    <button key={label} type="button" class="tq-chip" aria-pressed={cur === v} onClick={() => set(v)}>
      {label}
    </button>
  );
  return (
    <Panel title="All findings" id="fnd-all" right={<span class="small cv-muted">{plural(shown.length, 'finding')} · {plural(byRule.length, 'rule')}</span>}>
      <div class="cv-fnd-filters">
        <label class="tq-input cv-search">
          <SearchIcon />
          <input type="search" placeholder="Search paths, rules, parameters" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search findings" />
        </label>
        <span class="cv-chips" role="group" aria-label="Surface">
          {chip(surface, undefined, setSurface, 'Every surface')}
          {x.files.map((f) => chip(surface, f.surface, setSurface, f.surface))}
        </span>
        <span class="cv-chips" role="group" aria-label="What became of it">
          {chip(fate, undefined, setFate, 'Every fate')}
          {FATES.filter((f) => x.fate.includes(f)).map((f) => chip(fate, f, setFate, FATE_WORDS[f].label))}
        </span>
        {hosts.length > 1 && (
          <label class="cv-select">
            <span class="tq-label">Build</span>
            <select value={host ?? ''} onChange={(e) => setHost((e.target as HTMLSelectElement).value || undefined)}>
              <option value="">every build</option>
              {hosts.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <table class="tq-table cv-rule-table cv-st cv-st--pairs">
        <thead>
          <tr>
            <th>Rule</th>
            <th class="num">Findings</th>
            {FATES.filter((f) => x.fate.includes(f)).map((f) => (
              <th key={f} class="num" title={FATE_WORDS[f].about}>
                {FATE_WORDS[f].label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {byRule.map(([rule, list]) => {
            const isOpen = open.has(rule);
            const toggle = () => {
              const n = new Set(open);
              if (isOpen) n.delete(rule);
              else n.add(rule);
              setOpen(n);
            };
            const kinds = new Set(list.map((i) => x.all[i].kind));
            return (
              <Fragment key={rule}>
                <tr class="cv-rule-row">
                  <td>
                    <button type="button" class="cv-linkbtn" aria-expanded={isOpen} onClick={toggle}>
                      <Chevron open={isOpen} /> <span class="tq-mono">{rule}</span>
                    </button>
                    {kinds.has('catch-all') && <span class="cv-tag">catch-all</span>}
                    <span class="small cv-muted"> · {x.all[list[0]].surface}</span>
                  </td>
                  <td class="num tq-mono" data-l="Findings">{fmtInt(list.length)}</td>
                  {FATES.filter((f) => x.fate.includes(f)).map((f) => {
                    const n = list.filter((i) => x.fate[i] === f).length;
                    return (
                      <td key={f} class="num tq-mono" data-l={FATE_WORDS[f].label}>
                        {n ? fmtInt(n) : <span class="cv-absent">·</span>}
                      </td>
                    );
                  })}
                </tr>
                {isOpen && (
                  <tr class="cv-rule-open">
                    <td colSpan={2 + FATES.filter((f) => x.fate.includes(f)).length}>
                      <FindingTable prep={prep} list={list} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {byRule.length === 0 && (
            <tr>
              <td colSpan={9} class="cv-none">
                No finding matches.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Panel>
  );
}

/** What one findings file says about its own run: tools, commit, files, artifacts, executables, runs. */
function SurfacePanel({ prep, file }: { prep: Prepared; file: FindingsFile }) {
  const columns = prep.deliverables!.migration?.wording.columns ?? {};
  const runKeys = [...new Set(file.runs.flatMap((r) => Object.keys(r)))].filter((k) => k !== 'host');
  const label = (k: string) => columns[k] ?? k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');
  const shortHash = (h?: string) => (h ? midTrunc(h, 10) : '');
  return (
    <Panel title={`Surface: ${file.surface}`} id={`fnd-surface-${file.surface}`} right={<span class="tq-mono small cv-muted">{file.path}</span>}>
      <dl class="cv-dl">
        <dt>Tools</dt>
        <dd>
          {file.tools.map((t) => (
            <div key={t.name}>
              <span class="tq-mono">
                {t.name}
                {t.version ? ' ' + t.version : ''}
              </span>
              {t.image && <div class="tq-mono small cv-muted cv-wrap">{t.image}</div>}
            </div>
          ))}
        </dd>
        <dt>Commit</dt>
        <dd>
          {file.commit ? <span class="tq-mono">{file.commit.slice(0, 12)}</span> : <NotStated />}
          {file.dirty !== undefined && <span class="small cv-muted"> · {file.dirty ? 'with uncommitted changes' : 'clean working tree'}</span>}
        </dd>
        {file.toolsVersion && (
          <>
            <dt>cbom-tools</dt>
            <dd class="tq-mono">{file.toolsVersion}</dd>
          </>
        )}
        {file.rules.length > 0 && (
          <>
            <dt>Rule sets</dt>
            <dd class="tq-mono">{file.rules.join(', ')}</dd>
          </>
        )}
        {file.files && (
          <>
            <dt>Files</dt>
            <dd>
              {file.files.scanned !== undefined && file.files.inScope !== undefined
                ? `${fmtInt(file.files.scanned)} of ${fmtInt(file.files.inScope)} in scope scanned`
                : file.files.scanned !== undefined
                  ? `${fmtInt(file.files.scanned)} scanned`
                  : ''}
              {file.files.notScanned.length > 0 && (
                <details class="cv-details">
                  <summary>Not scanned: {plural(file.files.notScanned.length, 'file')}</summary>
                  <ul class="cv-plain tq-mono small">
                    {file.files.notScanned.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </details>
              )}
            </dd>
          </>
        )}
      </dl>
      {file.artifacts.length > 0 && (
        <details class="cv-details">
          <summary>{plural(file.artifacts.length, 'artifact')} read</summary>
          <table class="tq-table tq-table--compact">
            <thead>
              <tr>
                <th>Artifact</th>
                {file.artifacts.some((a) => a.host) && <th>Build</th>}
                <th>SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {file.artifacts.map((a) => (
                <tr key={a.name}>
                  <td class="tq-mono">{a.name}</td>
                  {file.artifacts.some((x) => x.host) && <td class="tq-mono">{a.host}</td>}
                  <td class="tq-mono small" title={a.sha256}>
                    {shortHash(a.sha256)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {file.executables.length > 0 && (
        <details class="cv-details">
          <summary>{plural(file.executables.length, 'executable')} read</summary>
          <table class="tq-table tq-table--compact cv-exes">
            <thead>
              <tr>
                <th>Executable</th>
                <th>Build</th>
                <th>Format</th>
                <th class="num">Size</th>
                <th class="num">Symbols</th>
                <th>Debug file</th>
                <th>SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {file.executables.map((e) => (
                <tr key={e.path}>
                  <td class="tq-mono">{e.path.split('/').pop()}</td>
                  <td class="tq-mono">{e.host}</td>
                  <td class="tq-mono">
                    {e.format}
                    {e.arch ? ' ' + e.arch : ''}
                  </td>
                  <td class="num tq-mono">{fmtBytes(e.size)}</td>
                  <td class="num tq-mono">{e.symbols !== undefined ? fmtInt(e.symbols) : ''}</td>
                  <td>{e.debugFile ? 'yes' : <span class="cv-absent">none</span>}</td>
                  <td class="tq-mono small" title={e.sha256}>
                    {shortHash(e.sha256)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {file.runs.length > 0 && (
        <div class="cv-sub">
          <div class="tq-label">Runs</div>
          <div class="cv-md-table">
            <table class="tq-table tq-table--compact">
              <thead>
                <tr>
                  <th>Build</th>
                  {runKeys.map((k) => (
                    <th key={k}>{label(k)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {file.runs.map((r, i) => (
                  <tr key={i}>
                    <td class="tq-mono">{String(r.host ?? '')}</td>
                    {runKeys.map((k) => (
                      <td key={k} class="tq-mono small cv-wrap">
                        {Array.isArray(r[k]) ? (r[k] as unknown[]).join(', ') : r[k] === undefined || r[k] === null ? '' : String(r[k])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {file.skipped.length > 0 && (
            <p class="small cv-muted">
              Not run:{' '}
              {file.skipped.map((s, i) => (
                <Fragment key={i}>
                  {i > 0 && '; '}
                  <span class="tq-mono">{s.host}</span> ({s.why})
                </Fragment>
              ))}
              .
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
