import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Prepared } from '../../model/prepare';
import { postureOf } from '../../model/prepare';
import type { Json, Node } from '../../model/types';
import { arr, obj, str } from '../../model/read';
import { providedBy } from '../../model/links';
import { countByPosture } from '../../posture/posture';
import { fmtInt, midTrunc, plural } from '../../format';
import { assetHref, AssetToken, CloseIcon, NotStated, Row, tokenParams } from '../parts/bits';
import { PostureBar } from '../parts/posture';
import { RawProperties } from '../parts/props';
import { buildsLine } from '../parts/tq';
import { useSheet } from '../phone';
import { sourcesOf } from '../../model/citations';
import { ptrJoin } from '../../model/read';

const COMPOSITION_WORDS: Record<string, string> = {
  complete: 'complete',
  incomplete: 'incomplete',
  unknown: 'unknown',
  not_specified: 'not specified',
};

export function Components({ prep, selected, setSelected }: { prep: Prepared; selected?: string; setSelected: (k?: string) => void }) {
  const m = prep.model;
  const [showRest, setShowRest] = useState(false);
  const rows = useMemo(() => {
    const list = [...(m.system ? [m.system] : []), ...m.others].map((n) => ({
      n,
      provides: providedBy(m, n),
      deps: (m.outgoing.get(n.key) ?? []).filter((l) => l.rel === 'depends-on'),
      ev: prep.evidence.get(n.key)?.occurrences ?? 0,
    }));
    const crypto = list.filter((r) => r.n.kind === 'system' || r.provides.length > 0 || r.ev > 0);
    const rest = list.filter((r) => !crypto.includes(r));
    crypto.sort((a, b) => (a.n.kind === 'system' ? -1 : b.n.kind === 'system' ? 1 : b.provides.length - a.provides.length || b.ev - a.ev || a.n.name.localeCompare(b.n.name)));
    rest.sort((a, b) => a.n.name.localeCompare(b.n.name));
    return { crypto, rest };
  }, [prep]);

  const selNode = selected ? m.nodes.get(selected) : undefined;
  const total = rows.crypto.length + rows.rest.length;

  if (total === 0) {
    return (
      <div class="cv-page">
        <div class="tq-empty">
          <h3>No components besides the cryptographic assets</h3>
          <p>The document names no system (metadata.component), library, application or service, so who provides each asset is not stated.</p>
        </div>
      </div>
    );
  }

  const row = (r: (typeof rows.crypto)[number]) => {
    const c = countByPosture(
      r.provides.map((a) => a.key),
      prep.postures,
    );
    const comp = m.compositionOf.get(r.n.key);
    return (
      <tr
        key={r.n.key}
        class="cv-row"
        tabIndex={0}
        aria-selected={selected === r.n.key}
        onClick={() => setSelected(r.n.key)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelected(r.n.key);
          }
        }}
      >
        <td class="cv-cell-asset">
          <span class="cv-name cv-name--sans">{r.n.name}</span>
          {r.n.kind === 'system' ? <span class="cv-qual">the system this BOM describes</span> : r.n.description && <span class="cv-qual">{r.n.description}</span>}
        </td>
        <td class="cv-ellipsis">{r.n.kind === 'system' ? `${r.n.type} · system` : r.n.type}</td>
        <td class="tq-mono cv-ellipsis">{r.n.version ?? <span class="cv-absent">—</span>}</td>
        <td class="num tq-mono" data-l="Provides">{r.provides.length ? fmtInt(r.provides.length) : <span class="cv-absent">0</span>}</td>
        <td>{r.provides.length > 0 && <PostureBar counts={c} inline legend={false} label={`Assets ${r.n.name} provides`} />}</td>
        <td class="num tq-mono">{r.ev ? fmtInt(r.ev) : ''}</td>
        <td class="cv-ellipsis">
          {m.inGraph.has(r.n.ref ?? '\u0000') ? (
            <>
              {r.deps.length ? fmtInt(r.deps.length) : 'none'}
              {comp && <span class="cv-muted"> · {COMPOSITION_WORDS[comp] ?? comp.replace(/_/g, ' ')}</span>}
            </>
          ) : (
            <span class="cv-absent">unknown</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div class={selNode ? 'cv-work cv-work--nofilter cv-work--drawer' : 'cv-work cv-work--nofilter'}>
      <main class="cv-main">
        <p class="cv-intro small cv-ink2">
          Who provides the cryptography, from the dependency graph (dependencies.provides): whose code would have to change.{' '}
          {m.hasDependencies ? '' : 'This document has no dependencies section, so no provider is stated and every dependency is unknown.'}
        </p>
        <div class="tq-panel cv-table-panel">
          <table class="tq-table cv-assets cv-comps">
            <colgroup>
              <col class="cv-c-comp" />
              <col class="cv-c-ctype" />
              <col class="cv-c-ver" />
              <col class="cv-c-num" />
              <col class="cv-c-bar" />
              <col class="cv-c-num" />
              <col class="cv-c-deps" />
            </colgroup>
            <thead>
              <tr>
                <th>Component</th>
                <th>Type</th>
                <th>Version</th>
                <th class="num">Provides</th>
                <th>Their posture</th>
                <th class="num">Occurrences</th>
                <th>Depends on</th>
              </tr>
            </thead>
            <tbody>
              {rows.crypto.map(row)}
              {rows.rest.length > 0 && (
                <>
                  <tr class="cv-group cv-group--fold">
                    <td colSpan={7}>
                      <button type="button" class="cv-linkbtn" aria-expanded={showRest} onClick={() => setShowRest(!showRest)}>
                        {showRest ? 'Hide' : 'Show'} {plural(rows.rest.length, 'other component')}
                      </button>
                      <span class="small cv-muted"> · no cryptography attributed: they provide no asset and carry no evidence</span>
                    </td>
                  </tr>
                  {showRest && rows.rest.map(row)}
                </>
              )}
            </tbody>
          </table>
          <div class="tq-panel-f">
            {plural(total, 'component')}
            {m.system ? ', the system first' : ''} · {fmtInt(rows.crypto.length - (m.system ? 1 : 0))} with cryptography attributed
          </div>
        </div>
      </main>
      {selNode && <ComponentDrawer prep={prep} node={selNode} onClose={() => setSelected(undefined)} />}
    </div>
  );
}

function ComponentDrawer({ prep, node, onClose }: { prep: Prepared; node: Node; onClose: () => void }) {
  const m = prep.model;
  const ref = useRef<HTMLElement>(null);
  const close = useSheet(true, onClose, ref, true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const provides = providedBy(m, node);
  const deps = (m.outgoing.get(node.key) ?? []).filter((l) => l.rel === 'depends-on');
  const req = (m.incoming.get(node.key) ?? []).filter((l) => l.rel === 'depends-on');
  const comp = m.compositionOf.get(node.key);
  const hashes = arr(node.raw.hashes as Json)
    .map((h) => obj(h))
    .filter(Boolean)
    .map((h) => `${str(h!.alg) ?? ''} ${midTrunc(str(h!.content) ?? '')}`);
  const refs = arr(node.raw.externalReferences as Json)
    .map((r) => obj(r))
    .filter(Boolean)
    .map((r) => ({ type: str(r!.type) ?? 'other', url: str(r!.url) ?? '', comment: str(r!.comment) }));
  const licenses = arr(node.raw.licenses as Json)
    .map((l) => {
      const o = obj(l);
      const lic = o && obj(o.license);
      return o ? (str(o.expression) ?? (lic ? (str(lic.id) ?? str(lic.name)) : undefined)) : undefined;
    })
    .filter(Boolean) as string[];
  const own = (f: string) => sourcesOf(m, ptrJoin(node.ptr, f), node.ptr);
  const ev = prep.evidence.get(node.key);
  const t = prep.tq?.nodes.get(node.key);
  const rest = node.properties.filter((p) => !t?.read.has(p.ptr));
  const notShown = t?.builds && t.shown ? t.builds.filter((b) => !t.shown!.includes(b)) : [];

  return (
    <aside class="tq-drawer cv-drawer" ref={ref} tabIndex={-1} aria-label={`Details of ${node.name}`}>
      <div class="tq-drawer-h">
        <div class="cv-drawer-top">
          <div class="tq-label">{node.kind === 'system' ? `${node.type} · the system this BOM describes` : node.type}</div>
          <button type="button" class="tq-btn tq-btn--ghost cv-icon-btn" onClick={close} aria-label="Close details (Esc)">
            <CloseIcon />
          </button>
        </div>
        <h3>{node.name}</h3>
      </div>
      {node.description && (
        <div class="tq-drawer-sec">
          <p class="cv-desc">{node.description}</p>
        </div>
      )}
      <dl>
        <Row k="Version" v={node.version} marks={own('version')} mono />
        {node.group && <Row k="Group" v={node.group} mono />}
        <Row k="purl" v={node.purl && <span class="cv-wrap">{node.purl}</span>} marks={own('purl')} mono />
        {node.cpe && <Row k="CPE" v={<span class="cv-wrap">{node.cpe}</span>} mono />}
        {hashes.length > 0 && <Row k="Hashes" v={hashes.join(', ')} mono />}
        {licenses.length > 0 && <Row k="Licence" v={licenses.join(', ')} />}
        {node.scope && <Row k="Scope" v={node.scope} mono />}
        <Row k="bom-ref" v={node.ref && <span class="cv-wrap">{node.ref}</span>} mono />
        {t?.builds && (
          <Row
            k="Builds"
            v={
              <>
                {buildsLine(prep, t)}
                {notShown.length > 0 && <div class="small cv-muted">not shown in {notShown.join(', ')}</div>}
              </>
            }
          />
        )}
      </dl>
      {refs.length > 0 && (
        <div class="tq-drawer-sec">
          <div class="tq-label">External references</div>
          <ul class="cv-plain">
            {refs.map((r, i) => (
              <li key={i} class="small">
                <span class="tq-label cv-inline-label">{r.type}</span>{' '}
                {/^https?:\/\//.test(r.url) ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" class="cv-wrap">
                    {r.url}
                  </a>
                ) : (
                  <span class="tq-mono cv-wrap">{r.url}</span>
                )}
                {r.comment && <div class="cv-muted">{r.comment}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div class="tq-drawer-sec">
        <div class="tq-label">Provides {provides.length > 0 && <span class="tq-count">{provides.length}</span>}</div>
        {provides.length ? (
          <div class="cv-tokens">
            {(() => {
              const params = tokenParams(provides);
              return provides.map((a) => (
                <AssetToken key={a.key} node={a} p={postureOf(prep, a.key)} href={assetHref(a.key)} param={params.get(a.key)} title={a.description} />
              ));
            })()}
          </div>
        ) : (
          <p class="small cv-muted cv-tight">
            {m.inGraph.has(node.ref ?? '\u0000') ? 'Its dependencies entry provides no asset.' : 'It has no dependencies entry, so what it provides is unknown.'}
          </p>
        )}
      </div>
      <div class="tq-drawer-sec">
        <div class="tq-label">Depends on</div>
        {m.inGraph.has(node.ref ?? '\u0000') ? (
          <>
            {deps.length ? (
              <ul class="cv-plain">
                {deps.map((l) => {
                  const t = l.to ? m.nodes.get(l.to) : undefined;
                  return (
                    <li key={l.toRef}>
                      {t ? <a href={`#/components/${encodeURIComponent(t.key)}`}>{t.name}</a> : <span class="cv-absent">“{l.toRef}”, which nothing has</span>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p class="small cv-muted cv-tight">Nothing stated.</p>
            )}
            <p class="small cv-muted cv-tight">
              {comp
                ? `Compositions call this list ${COMPOSITION_WORDS[comp] ?? comp.replace(/_/g, ' ')}.`
                : 'No composition says how complete this list is.'}
            </p>
          </>
        ) : (
          <p class="small cv-muted cv-tight">Unknown: the component has no entry in the dependency graph.</p>
        )}
        {req.length > 0 && (
          <>
            <div class="tq-label cv-gap-label">Required by</div>
            <ul class="cv-plain">
              {req.map((l) => {
                const f = m.nodes.get(l.from);
                return f ? (
                  <li key={l.from}>
                    <a href={f.asset ? assetHref(f.key) : `#/components/${encodeURIComponent(f.key)}`}>{f.name}</a>
                  </li>
                ) : (
                  <Fragment key={l.from} />
                );
              })}
            </ul>
          </>
        )}
      </div>
      {ev && ev.occurrences > 0 && (
        <div class="tq-drawer-sec">
          <div class="tq-label">Evidence</div>
          <p class="small cv-muted cv-tight">
            {plural(ev.occurrences, 'occurrence')} in {plural(ev.places, 'place')}
          </p>
        </div>
      )}
      {rest.length > 0 && (
        <div class="tq-drawer-sec">
          <div class="tq-label">{t ? 'Other properties' : 'Properties'}</div>
          <RawProperties props={rest} model={m} />
        </div>
      )}
      {!node.description && !node.version && !node.purl && provides.length === 0 && <div class="tq-drawer-sec"><NotStated what="The CBOM says little about this component." /></div>}
    </aside>
  );
}
