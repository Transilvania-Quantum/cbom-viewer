import { Fragment } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { Prepared } from '../../model/prepare';
import { postureOf } from '../../model/prepare';
import type { Node, Occurrence } from '../../model/types';
import { citationsOfNode, sourcesOf, SOURCE_KIND_WORDS } from '../../model/citations';
import { groupOccurrences, type OriginGroup } from '../../model/evidence';
import { groupedConnections } from '../../model/links';
import { ptrJoin } from '../../model/read';
import { fmtDate, fmtInt, fmtTimestamp, midTrunc, plural } from '../../format';
import { assetHref, AssetToken, Chevron, EvidenceRef, NotStated, Panel, Row } from '../parts/bits';
import { Glyph, PostureBadge } from '../parts/posture';
import { RawProperties } from '../parts/props';
import { codeHref } from './AssetDrawer';
import { categoryLabel, type TqFacts } from '../../model/tq';
import { basisWords, BuildsTable, LevelSources, WeaknessList } from '../parts/tq';
import { glossaryOf, ItemLinks, withTerms } from '../parts/migration';
import { FindingTable, MatcherText } from '../parts/findings';

export function AssetPage({ prep, node }: { prep: Prepared; node: Node }) {
  const r = prep.postures.get(node.key)!;
  const f = node.asset!;
  const m = prep.model;
  const sub = f.assetType === 'unknown' ? undefined : { algorithm: 'algorithmProperties', 'related-crypto-material': 'relatedCryptoMaterialProperties', certificate: 'certificateProperties', protocol: 'protocolProperties' }[f.assetType];
  const fieldPtr = (field: string) => (sub ? ptrJoin(node.ptr, 'cryptoProperties', sub, field) : ptrJoin(node.ptr, 'cryptoProperties', field));
  const marks = (field: string) => sourcesOf(m, fieldPtr(field), node.ptr);
  const own = (field: string) => sourcesOf(m, ptrJoin(node.ptr, field), node.ptr);
  const prov = prep.providers.get(node.key) ?? [];
  const parent = node.parent ? m.nodes.get(node.parent) : undefined;
  const t = prep.tq?.nodes.get(node.key);
  const mig = prep.deliverables?.migration;
  const items = prep.deliverables?.itemsOf.get(node.key) ?? [];
  const whyInferred = mig?.inferred.get(node.ref ?? node.key);

  return (
    <div class="cv-page">
      <nav class="cv-back small">
        <a href="#/assets">Assets</a> <span class="cv-muted">/</span> <span class="tq-mono">{node.name}</span>
      </nav>
      <header class="cv-asset-head tq-panel">
        <div class="tq-label">
          {prep.typeLabel.get(node.key)}
          {t?.category && (
            <>
              {' · '}
              <a href={`#/categories/${encodeURIComponent(t.category)}`}>{categoryLabel(t.category)}</a>
            </>
          )}
          {prov.length > 0 && <> · provided by {prov.map((p) => p.name).join(', ')}</>}
          {node.scope && <> · scope {node.scope}</>}
        </div>
        <h1 class="cv-asset-title">{node.name}</h1>
        <div class="cv-asset-badges">
          <PostureBadge p={r.p} />
          <span class="tq-mono cv-muted">{node.ref ? `bom-ref ${node.ref}` : 'no bom-ref'}</span>
          {parent && (
            <span class="small cv-muted">
              nested in <a href={parent.asset ? assetHref(parent.key) : '#/components'}>{parent.name}</a>
            </span>
          )}
        </div>
        {mig && (
          <div class="cv-asset-items">
            <span class="tq-label">{items.length > 1 ? 'Migration items' : 'Migration item'}</span>
            <span>{items.length ? <ItemLinks m={mig} items={items} status /> : <span class="cv-absent">in no item of migration.yaml</span>}</span>
          </div>
        )}
        {node.description ? (
          <p class="report-body cv-lede">
            {node.description}
            <SourceMarksInline sources={own('description')} />
          </p>
        ) : (
          <p class="small cv-muted">The CBOM gives no description.</p>
        )}
      </header>

      <div class="cv-cols cv-cols--wide-left">
        <Panel title="Properties">
          <dl class="cv-dl">
            <Row k="Name" v={node.unnamed ? undefined : node.name} marks={own('name')} mono />
            <Row k="Asset type" v={f.statedAssetType} marks={sources(m, ptrJoin(node.ptr, 'cryptoProperties', 'assetType'), node.ptr)} mono />
            {f.assetType === 'algorithm' && f.algorithm && (
              <>
                <Row k="Primitive" v={f.algorithm.primitive} marks={marks('primitive')} mono />
                <Row k="Family" v={f.algorithm.family} marks={marks('algorithmFamily')} mono />
                <Row
                  k="Elliptic curve"
                  v={f.algorithm.curve && (f.algorithm.curveField === 'curve' ? <>{f.algorithm.curve} <span class="cv-muted cv-sans">(curve, the 1.6 field)</span></> : f.algorithm.curve)}
                  marks={marks(f.algorithm.curveField ?? 'ellipticCurve')}
                  mono
                />
                <Row k="Parameter set" v={f.algorithm.parameterSet} marks={marks('parameterSetIdentifier')} mono />
                <Row k="Mode" v={f.algorithm.mode} marks={marks('mode')} mono />
                <Row k="Padding" v={f.algorithm.padding} marks={marks('padding')} mono />
                <Row k="Functions" v={f.algorithm.functions.join(', ')} marks={marks('cryptoFunctions')} mono />
                <Row k="Classical security" v={f.algorithm.classicalLevel !== undefined ? `${f.algorithm.classicalLevel} bits` : undefined} marks={marks('classicalSecurityLevel')} />
                <Row
                  k="NIST quantum level"
                  v={f.algorithm.quantumLevel !== undefined ? `${f.algorithm.quantumLevel}${f.algorithm.quantumLevel === 0 ? ' (meets none of NIST’s categories)' : ''}` : undefined}
                  marks={marks('nistQuantumSecurityLevel')}
                />
                <Row k="Execution environment" v={f.algorithm.executionEnvironment} marks={marks('executionEnvironment')} mono />
                <Row k="Implementation platform" v={f.algorithm.implementationPlatform} marks={marks('implementationPlatform')} mono />
                <Row k="Certification" v={f.algorithm.certificationLevel.join(', ')} marks={marks('certificationLevel')} mono />
              </>
            )}
            {f.assetType === 'related-crypto-material' && f.material && <MaterialRows prep={prep} node={node} marks={marks} />}
            {f.assetType === 'certificate' && f.certificate && <CertificateRows prep={prep} node={node} marks={marks} />}
            {f.assetType === 'protocol' && f.protocol && (
              <>
                <Row k="Protocol type" v={f.protocol.type} marks={marks('type')} mono />
                <Row k="Version" v={f.protocol.version} marks={marks('version')} mono />
                <Row k="Cipher suites" v={f.protocol.cipherSuites.length ? plural(f.protocol.cipherSuites.length, 'suite') + ', below' : undefined} marks={marks('cipherSuites')} />
                {f.protocol.ikev2.length > 0 && <Row k="IKEv2 transforms" v={plural(f.protocol.ikev2.length, 'transform') + ', below'} marks={marks('ikev2TransformTypes')} />}
              </>
            )}
            <Row k="OID" v={f.oid} marks={sources(m, ptrJoin(node.ptr, 'cryptoProperties', 'oid'), node.ptr)} mono />
            {node.version && <Row k="Version" v={node.version} marks={own('version')} mono />}
          </dl>
          {f.assetType === 'protocol' && f.protocol && f.protocol.cipherSuites.length > 0 && <CipherSuites prep={prep} node={node} />}
          {f.assetType === 'protocol' && f.protocol && f.protocol.ikev2.length > 0 && (
            <div class="cv-sub">
              <div class="tq-label">IKEv2 transforms</div>
              <ul class="cv-plain">
                {f.protocol.ikev2.map((t, i) => (
                  <li key={i}>
                    <span class="tq-label cv-inline-label">{t.transform}</span> <span class="tq-mono">{t.text}</span>
                    {t.ref && <RefLink prep={prep} refStr={t.ref} />}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title="Quantum posture">
          <PostureBadge p={r.p} />
          <p class="cv-desc cv-why">{r.why}</p>
          <dl class="cv-dl cv-dl--narrow">
            <dt>How</dt>
            <dd>
              {r.how === 'derived'
                ? 'Derived from its own fields'
                : r.how === 'stated'
                  ? 'Stated by the CBOM, where TQ’s table decides nothing'
                  : 'Inherited from what it is for or uses'}
            </dd>
            {r.ident && (
              <>
                <dt>Identified as</dt>
                <dd>{r.ident}</dd>
              </>
            )}
            <dt>NIST status</dt>
            <dd>{r.nist ?? <NotStated what="not assessed" />}</dd>
            {r.strength && (
              <>
                <dt>Classical strength</dt>
                <dd>
                  {r.strength.bits} bits, from {r.strength.from}
                </dd>
              </>
            )}
          </dl>
          {r.parts.length > 0 && (
            <div class="cv-sub">
              <div class="tq-label">Worst of</div>
              <ul class="cv-parts">
                {r.parts.map((x, i) => (
                  <li key={i}>
                    <Glyph p={x.p} sm /> {x.key ? <a href={assetHref(x.key)}>{x.label}</a> : <span class="tq-mono">{x.label}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.notes.map((n) => (
            <p key={n} class="small cv-notice">
              {n}
            </p>
          ))}
          <div class="cv-sub cv-sources">
            {r.sources.map((s) => (
              <EvidenceRef key={s} src="Src">
                {s}
              </EvidenceRef>
            ))}
          </div>
          {t && <CbomRating t={t} prefix={prep.tq!.prefix} />}
        </Panel>
      </div>

      {t && (t.basis || t.builds || t.weaknesses.length > 0) && (
        <div class="cv-cols">
          <Panel title="How it is known">
            <dl class="cv-dl">
              <Row k="Basis" v={basisWords(t.basis)} />
              {whyInferred && <Row k="Why not measured" v={withTerms(whyInferred, mig && glossaryOf(mig))} />}
              {t.catchAll !== undefined && <Row k="Catch-all hits" v={`${fmtInt(t.catchAll)}, counted and not listed: crypto words and header names that point to it`} />}
            </dl>
            {t.builds && (
              <div class="cv-sub">
                <div class="tq-label">Builds</div>
                <BuildsTable prep={prep} f={t} />
              </div>
            )}
          </Panel>
          <Panel title="Known weaknesses">
            {t.weaknesses.length ? (
              <WeaknessList list={t.weaknesses} />
            ) : (
              <p class="small cv-muted">The CBOM states none for this asset.</p>
            )}
          </Panel>
        </div>
      )}

      <Connections prep={prep} node={node} />
      <WhereFound prep={prep} node={node} />
      <FindingsOfAsset prep={prep} node={node} />

      <div class="cv-cols">
        <WhoSaidSo prep={prep} node={node} />
        <OtherProperties prep={prep} node={node} t={t} />
      </div>
    </div>
  );
}

/** What the CBOM itself states about the asset's strength (tq:cbom:levels:*), beside the viewer's verdict. */
function CbomRating({ t, prefix }: { t: TqFacts; prefix: string }) {
  if (t.shor === undefined && !t.note && !t.unrated && !t.sources.length) return null;
  return (
    <div class="cv-sub cv-cbom-rating">
      <div class="tq-label">What the CBOM states</div>
      <dl class="cv-dl cv-dl--narrow">
        {t.shor !== undefined && (
          <>
            <dt>Shor's algorithm</dt>
            <dd>{t.shor ? 'breaks it' : 'does not break it'}</dd>
          </>
        )}
        {t.note && (
          <>
            <dt>Why</dt>
            <dd>{t.note}</dd>
          </>
        )}
        {t.unrated && (
          <>
            <dt>Unrated</dt>
            <dd>{t.unrated}</dd>
          </>
        )}
      </dl>
      {t.sources.length > 0 && <LevelSources sources={t.sources} />}
      <p class="small cv-muted cv-tight">From the CBOM's {prefix}levels properties: the producer's rating and its sources, not the viewer's.</p>
    </div>
  );
}

function OtherProperties({ prep, node, t }: { prep: Prepared; node: Node; t?: TqFacts }) {
  const m = prep.model;
  const rest = node.properties.filter((p) => !t?.read.has(p.ptr));
  return (
    <Panel title="Other properties">
      {rest.length ? (
        <RawProperties props={rest} model={m} />
      ) : (
        <p class="small cv-muted">{node.properties.length ? 'The viewer shows all of this asset’s properties above.' : 'The CBOM gives this asset no properties.'}</p>
      )}
      {t && t.read.size > 0 && (
        <details class="cv-details cv-gap-top">
          <summary>{plural(t.read.size, 'property', 'properties')} shown above, as written</summary>
          <RawProperties props={node.properties.filter((p) => t.read.has(p.ptr))} model={m} />
        </details>
      )}
    </Panel>
  );
}

function sources(m: Prepared['model'], ptr: string, stop: string) {
  return sourcesOf(m, ptr, stop);
}

function SourceMarksInline({ sources: s }: { sources: ReturnType<typeof sourcesOf> }) {
  return s.length ? (
    <span class="cv-marks">
      {s.map((x) => (
        <span key={x.id} class="cv-mark">
          {x.label}
        </span>
      ))}
    </span>
  ) : null;
}

function RefLink({ prep, refStr }: { prep: Prepared; refStr: string }) {
  const key = prep.model.byRef.get(refStr);
  const n = key ? prep.model.nodes.get(key) : undefined;
  if (!n) return <span class="cv-absent"> → “{refStr}” (resolves to nothing)</span>;
  return (
    <>
      {' '}
      <AssetToken node={n} p={postureOf(prep, n.key)} href={assetHref(n.key)} />
    </>
  );
}

function MaterialRows({ prep, node, marks }: { prep: Prepared; node: Node; marks: (f: string) => ReturnType<typeof sourcesOf> }) {
  const mt = node.asset!.material!;
  return (
    <>
      <Row k="Material type" v={mt.type} marks={marks('type')} mono />
      <Row k="Size" v={mt.size !== undefined ? `${mt.size} bits` : undefined} marks={marks('size')} />
      <Row k="State" v={mt.state} marks={marks('state')} mono />
      <Row k="Format" v={mt.format} marks={marks('format')} mono />
      <Row k="Identifier" v={mt.id} marks={marks('id')} mono />
      {mt.value && <Row k="Value" v={midTrunc(mt.value.replace(/\s+/g, ' '), 24)} marks={marks('value')} mono />}
      {mt.fingerprint && <Row k="Fingerprint" v={`${mt.fingerprint.alg ?? ''} ${midTrunc(mt.fingerprint.content ?? '')}`} marks={marks('fingerprint')} mono />}
      <Row k="Created" v={fmtTimestamp(mt.creationDate)} marks={marks('creationDate')} />
      <Row k="Activated" v={fmtTimestamp(mt.activationDate)} marks={marks('activationDate')} />
      {mt.updateDate && <Row k="Updated" v={fmtTimestamp(mt.updateDate)} marks={marks('updateDate')} />}
      <Row k="Expires" v={fmtTimestamp(mt.expirationDate)} marks={marks('expirationDate')} />
      <Row
        k="Secured by"
        v={
          mt.securedBy && (
            <>
              {mt.securedBy.mechanism}
              {mt.securedBy.algorithmRef && <RefLink prep={prep} refStr={mt.securedBy.algorithmRef} />}
            </>
          )
        }
        marks={marks('securedBy')}
      />
    </>
  );
}

function CertificateRows({ prep, node, marks }: { prep: Prepared; node: Node; marks: (f: string) => ReturnType<typeof sourcesOf> }) {
  const c = node.asset!.certificate!;
  const expired = c.notValidAfter && c.notValidAfter.slice(0, 10) < prep.refDate;
  return (
    <>
      <Row k="Subject" v={c.subjectName} marks={marks('subjectName')} />
      <Row k="Issuer" v={c.issuerName} marks={marks('issuerName')} />
      <Row k="Serial number" v={c.serialNumber} marks={marks('serialNumber')} mono />
      <Row k="Valid from" v={fmtTimestamp(c.notValidBefore)} marks={marks('notValidBefore')} />
      <Row
        k="Valid until"
        v={c.notValidAfter && (expired ? <>{fmtTimestamp(c.notValidAfter)} <span class="cv-muted">(expired before {fmtDate(prep.refDate)})</span></> : fmtTimestamp(c.notValidAfter))}
        marks={marks('notValidAfter')}
      />
      <Row k="Format" v={c.certificateFormat} marks={marks('certificateFormat')} mono />
      <Row k="File extension" v={c.fileExtension} marks={marks('certificateFileExtension')} mono />
      <Row k="Fingerprint" v={c.fingerprint && `${c.fingerprint.alg ?? ''} ${midTrunc(c.fingerprint.content ?? '')}`} marks={marks('fingerprint')} mono />
      <Row
        k="State"
        v={c.states.length ? c.states.map((s) => `${s.state}${s.reason ? ` (${s.reason})` : ''}`).join('; ') : undefined}
        marks={marks('certificateState')}
      />
      {c.extensions.length > 0 && (
        <Row
          k="Extensions"
          v={
            <ul class="cv-plain">
              {c.extensions.map((e, i) => (
                <li key={i}>
                  <span class="tq-mono">{e.name}</span>: {e.value}
                </li>
              ))}
            </ul>
          }
          marks={marks('certificateExtensions')}
        />
      )}
      {(
        [
          ['Created', c.creationDate, 'creationDate'],
          ['Activated', c.activationDate, 'activationDate'],
          ['Deactivated', c.deactivationDate, 'deactivationDate'],
          ['Revoked', c.revocationDate, 'revocationDate'],
          ['Destroyed', c.destructionDate, 'destructionDate'],
        ] as const
      )
        .filter(([, v]) => v)
        .map(([k, v, field]) => (
          <Row key={k} k={k} v={fmtTimestamp(v)} marks={marks(field)} />
        ))}
    </>
  );
}

function CipherSuites({ prep, node }: { prep: Prepared; node: Node }) {
  const p = node.asset!.protocol!;
  return (
    <div class="cv-sub">
      <div class="tq-label">Cipher suites</div>
      <table class="tq-table tq-table--compact cv-suites cv-st">
        <thead>
          <tr>
            <th>Suite</th>
            <th>Algorithms</th>
            <th>Groups and signature schemes</th>
          </tr>
        </thead>
        <tbody>
          {p.cipherSuites.map((cs, i) => (
            <tr key={i}>
              <td class="tq-mono">
                {cs.name ?? <NotStated what="no name" />}
                {cs.identifiers.length > 0 && <div class="cv-muted tq-mono">{cs.identifiers.join(', ')}</div>}
              </td>
              <td>
                {cs.algorithms.length ? (
                  cs.algorithms.map((a) => (
                    <div key={a}>
                      <RefLink prep={prep} refStr={a} />
                    </div>
                  ))
                ) : (
                  <NotStated />
                )}
              </td>
              <td class="tq-mono cv-wrap" data-l="Groups and signature schemes">
                {[...cs.tlsGroups, ...cs.tlsSignatureSchemes].join(', ') || <NotStated />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Connections({ prep, node }: { prep: Prepared; node: Node }) {
  const groups = groupedConnections(prep.model, node);
  return (
    <Panel title="Connections" right={<span class="small cv-muted">each link says what its field means, in both directions</span>}>
      {groups.length === 0 ? (
        <p class="small cv-muted">
          Nothing in the CBOM links to or from this asset.
          {!prep.model.hasDependencies && ' The document has no dependencies section, so its provider is unknown.'}
        </p>
      ) : (
        <div class="cv-conn">
          {groups.map((g) => (
            <div key={g.label} class="cv-conn-group">
              <div class="cv-conn-label">{g.label}</div>
              <ul class="cv-plain cv-conn-list">
                {g.items.map((c, i) => (
                  <li key={i}>
                    {c.node ? (
                      c.node.asset ? (
                        <>
                          <AssetToken node={c.node} p={postureOf(prep, c.node.key)} href={assetHref(c.node.key)} />
                          <span class="cv-muted small"> {prep.typeLabel.get(c.node.key)}</span>
                          {prep.qualifiers.get(c.node.key) && <span class="cv-conn-qual small">{prep.qualifiers.get(c.node.key)}</span>}
                        </>
                      ) : (
                        <>
                          <a href={`#/components/${encodeURIComponent(c.node.key)}`}>{c.node.name}</a>
                          {c.node.version && <span class="tq-mono cv-muted"> {c.node.version}</span>}
                          <span class="cv-muted small"> {c.node.kind === 'system' ? 'the system this BOM describes' : c.node.type}</span>
                        </>
                      )
                    ) : (
                      <span class="cv-absent">
                        “<span class="tq-mono">{c.ref}</span>”, which nothing in the document has
                      </span>
                    )}
                    <span class="cv-via tq-mono">
                      {c.link.field}
                      {c.link.detail ? ` · ${c.link.detail}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function WhereFound({ prep, node }: { prep: Prepared; node: Node }) {
  const origins = useMemo(() => groupOccurrences(node.occurrences), [node]);
  const ev = prep.evidence.get(node.key)!;
  const t = prep.tq?.nodes.get(node.key);
  const [open, setOpen] = useState<Set<string>>(() => new Set(origins.length <= 3 ? origins.map((o) => o.id) : []));
  const all = open.size === origins.length;
  return (
    <Panel
      title="Where it is found"
      right={
        origins.length > 1 && (
          <button type="button" class="tq-btn tq-btn--ghost" onClick={() => setOpen(all ? new Set() : new Set(origins.map((o) => o.id)))}>
            {all ? 'Collapse all' : 'Expand all'}
          </button>
        )
      }
      foot={
        prep.model.repo
          ? `Lines link to ${prep.model.repo.label}, from the system's purl. Counts are assignments of findings, not importance.`
          : 'Counts are assignments of findings, not importance. Lines are not linked: the system has no GitHub, GitLab or Bitbucket purl with a version.'
      }
    >
      {t?.outsideSource && <p class="small cv-notice cv-tight">{t.outsideSource}</p>}
      {ev.occurrences === 0 ? (
        <p class="small cv-muted">The CBOM records no occurrence of this asset (evidence.occurrences is empty or absent).</p>
      ) : (
        <>
          <p class="small cv-muted cv-tight">
            {plural(ev.occurrences, 'occurrence')} in {plural(ev.places, 'place')}
            {ev.withLine ? `, ${fmtInt(ev.withLine)} with a line` : ''}, from {plural(origins.length, 'origin')}.
            {t?.catchAll ? ` Also ${plural(t.catchAll, 'catch-all hit')}, counted and not listed.` : ''}
          </p>
          {origins.map((o) => (
            <Origin
              key={o.id}
              prep={prep}
              origin={o}
              open={open.has(o.id)}
              onToggle={() => {
                const n = new Set(open);
                if (n.has(o.id)) n.delete(o.id);
                else n.add(o.id);
                setOpen(n);
              }}
            />
          ))}
        </>
      )}
    </Panel>
  );
}

function Origin({ prep, origin, open, onToggle }: { prep: Prepared; origin: OriginGroup; open: boolean; onToggle: () => void }) {
  const [openFiles, setOpenFiles] = useState<Set<string> | 'all'>(origin.files.length <= 6 ? 'all' : new Set());
  const isOpen = (p: string) => openFiles === 'all' || openFiles.has(p);
  return (
    <div class="cv-origin">
      <button type="button" class="cv-origin-h" aria-expanded={open} onClick={onToggle}>
        <Chevron open={open} />
        <span class={origin.kind === 'files' ? 'cv-origin-l' : 'cv-origin-l tq-mono'}>{origin.label}</span>
        <span class="small cv-muted">
          {origin.kind === 'archive' ? 'archive · ' : ''}
          {plural(origin.files.length, 'file')} · {plural(origin.count, 'occurrence')}
        </span>
      </button>
      {open && (
        <div class="cv-files">
          {origin.files.map((f) => (
            <div key={f.path} class="cv-file">
              <button
                type="button"
                class="cv-file-h"
                aria-expanded={isOpen(f.path)}
                onClick={() => {
                  const cur = openFiles === 'all' ? new Set(origin.files.map((x) => x.path)) : new Set(openFiles);
                  if (cur.has(f.path)) cur.delete(f.path);
                  else cur.add(f.path);
                  setOpenFiles(cur);
                }}
              >
                <Chevron open={isOpen(f.path)} />
                <span class="tq-mono cv-file-path">{f.path || '(the archive itself)'}</span>
                <span class="small cv-muted">{fmtInt(f.occurrences.length)}</span>
              </button>
              {isOpen(f.path) && (
                <table class="cv-occ">
                  <tbody>
                    {f.occurrences.map((o, i) => (
                      <OccurrenceRow key={i} prep={prep} o={o} />
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function OccurrenceRow({ prep, o }: { prep: Prepared; o: Occurrence }) {
  const href = codeHref(prep, o.location, o.line);
  const srcs = sourcesOf(prep.model, o.ptr);
  return (
    <tr>
      <td class="cv-occ-line tq-mono">
        {o.line !== undefined ? (
          href ? (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {o.line}
            </a>
          ) : (
            o.line
          )
        ) : o.offset !== undefined ? (
          `+${o.offset}`
        ) : (
          ''
        )}
      </td>
      <td class="cv-occ-ctx">
        {o.symbol && <span class="tq-mono cv-occ-sym">{o.symbol}</span>}
        {o.additionalContext ? <span class="cv-occ-text">{o.additionalContext}</span> : !o.symbol && <span class="cv-absent">no context</span>}
        {o.line !== undefined && o.offset !== undefined && <span class="cv-muted tq-mono"> offset {o.offset}</span>}
      </td>
      <td class="cv-occ-src">
        {srcs.map((s) => (
          <span key={s.id} class="cv-mark">
            {s.label}
          </span>
        ))}
      </td>
    </tr>
  );
}

function WhoSaidSo({ prep, node }: { prep: Prepared; node: Node }) {
  const cites = citationsOfNode(prep.model, node);
  return (
    <Panel title="Who said so">
      {cites.length === 0 ? (
        <p class="small cv-muted">
          {prep.model.sources.length
            ? 'No citation credits any field of this asset.'
            : 'The document has no citations (CycloneDX 1.7), so who supplied each field is not stated.'}
        </p>
      ) : (
        <ul class="cv-plain cv-who">
          {cites.map(({ source, fields }) => (
            <li key={source.id}>
              <div>
                <span class="cv-mark">{source.label}</span> <b class="cv-ink">{source.name}</b>{' '}
                <span class="small cv-muted">
                  {SOURCE_KIND_WORDS[source.kind]} · {plural(fields, 'field')} of this asset
                  {source.timestamps.length === 1 && ` · ${fmtDate(source.timestamps[0])}`}
                </span>
              </div>
              {source.notes.map((n, i) => (
                <Fragment key={i}>
                  <p class="small cv-ink2 cv-tight">{n}</p>
                </Fragment>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/**
 * Stage 3, with the inventory and the findings files: the matchers that bind
 * findings to the asset, and its catch-all hits, which the CBOM counts but
 * doesn't list.
 */
function FindingsOfAsset({ prep, node }: { prep: Prepared; node: Node }) {
  const d = prep.deliverables;
  const entry = node.ref ? d?.inventory?.byId.get(node.ref) : undefined;
  const x = d?.findings;
  const [showHits, setShowHits] = useState(false);
  if (!entry && !x) return null;
  const hits = x?.byNode.get(node.key)?.catchAll ?? [];
  return (
    <Panel title="How its findings were chosen" right={<span class="small cv-muted">inventory.yaml{x ? ' and the findings files' : ''}</span>}>
      {entry ? (
        <>
          <p class="small cv-muted cv-tight">
            The inventory's matchers for <span class="tq-mono">{entry.id}</span>: a finding is its evidence when it fits one of them (the rule, a file or a folder ending in /, every parameter; a key ending in ~ is a pattern the whole value must fit).
          </p>
          <table class="tq-table tq-table--compact cv-matchers">
            <thead>
              <tr>
                <th>Matcher</th>
                {x && <th class="num">Findings</th>}
              </tr>
            </thead>
            <tbody>
              {entry.matchers.map((m, i) => (
                <tr key={i}>
                  <td>
                    <MatcherText m={m} />
                  </td>
                  {x && <td class="num tq-mono">{fmtInt(x.matcherHits.get(m) ?? 0)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p class="small cv-muted">The inventory has no entry with this bom-ref.</p>
      )}
      {x && hits.length > 0 && (
        <div class="cv-sub">
          <button type="button" class="cv-linkbtn" aria-expanded={showHits} onClick={() => setShowHits(!showHits)}>
            <Chevron open={showHits} /> {plural(hits.length, 'catch-all hit')}
          </button>
          <span class="small cv-muted"> · crypto words and header names its matchers claim, which the CBOM counts and doesn't list</span>
          {showHits && <FindingTable prep={prep} list={hits} fate={false} />}
        </div>
      )}
    </Panel>
  );
}
