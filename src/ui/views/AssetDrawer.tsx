import { Fragment } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Prepared } from '../../model/prepare';
import type { Node } from '../../model/types';
import { splitLocation } from '../../model/evidence';
import { fmtInt, plural } from '../../format';
import { assetHref, CloseIcon, EvidenceRef, NotStated } from '../parts/bits';
import { Glyph, PostureBadge } from '../parts/posture';
import { categoryLabel } from '../../model/tq';
import { basisWords, buildsLine, WeaknessList } from '../parts/tq';
import { ItemLinks } from '../parts/migration';
import { useSheet } from '../phone';

/** One line of evidence: its source type for the EvidenceRef label. */
export function evidenceKind(location: string, line?: number): string {
  const s = splitLocation(location);
  if (s.kind === 'archive') return 'Binary';
  if (s.kind === 'url') return 'URL';
  return line !== undefined ? 'Code' : 'File';
}

export function codeHref(prep: Prepared, location: string, line?: number): string | undefined {
  const repo = prep.model.repo;
  if (!repo || line === undefined) return undefined;
  const s = splitLocation(location);
  if (s.kind !== 'files' || s.path.startsWith('/') || /^[a-z]:/i.test(s.path)) return undefined;
  return `${repo.base}${s.path.split('/').map(encodeURIComponent).join('/')}#L${line}`;
}

/** Who uses an asset, in a few words: protocols, certificates, keys. */
export function usedIn(prep: Prepared, node: Node): Node[] {
  const m = prep.model;
  const rels = new Set(['uses', 'signed-with', 'key-for', 'certifies-key', 'secured-by', 'depends-on', 'related']);
  const seen = new Set<string>();
  const out: Node[] = [];
  for (const l of m.incoming.get(node.key) ?? []) {
    if (!rels.has(l.rel) || seen.has(l.from)) continue;
    const n = m.nodes.get(l.from);
    if (n?.asset) {
      seen.add(l.from);
      out.push(n);
    }
  }
  return out;
}

export function AssetDrawer({ prep, node, onClose }: { prep: Prepared; node: Node; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const close = useSheet(true, onClose, ref);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const r = prep.postures.get(node.key)!;
  const f = node.asset!;
  const prov = prep.providers.get(node.key) ?? [];
  const ev = prep.evidence.get(node.key)!;
  const users = usedIn(prep, node);
  const t = prep.tq?.nodes.get(node.key);
  const mig = prep.deliverables?.migration;
  const items = prep.deliverables?.itemsOf.get(node.key) ?? [];
  const whyInferred = mig?.inferred.get(node.ref ?? node.key);
  const places = new Map<string, number>();
  for (const o of node.occurrences) {
    const k = o.line !== undefined ? `${o.location}:${o.line}` : o.location;
    places.set(k, (places.get(k) ?? 0) + 1);
  }
  const top = [...node.occurrences]
    .sort((a, b) => (b.line !== undefined ? 1 : 0) - (a.line !== undefined ? 1 : 0))
    .filter((o, i, all) => all.findIndex((x) => x.location === o.location && x.line === o.line) === i)
    .slice(0, 5);

  return (
    <aside class="tq-drawer cv-drawer" ref={ref} tabIndex={-1} aria-label={`Details of ${node.name}`}>
      <div class="tq-drawer-h">
        <div class="cv-drawer-top">
          <div class="tq-label">
            {prep.typeLabel.get(node.key)}
            {prov.length > 0 && <> · {prov.map((p) => p.name).join(', ')}</>}
          </div>
          <button type="button" class="tq-btn tq-btn--ghost cv-icon-btn" onClick={close} aria-label="Close details (Esc)">
            <CloseIcon />
          </button>
        </div>
        <h3>{node.name}</h3>
        <PostureBadge p={r.p} />
      </div>
      {node.description && (
        <div class="tq-drawer-sec">
          <p class="cv-desc">{node.description}</p>
        </div>
      )}
      <dl>
        {mig && (
          <>
            <dt>{items.length > 1 ? 'Migration items' : 'Migration item'}</dt>
            <dd>{items.length ? <ItemLinks m={mig} items={items} status /> : <NotStated what="in no item" />}</dd>
          </>
        )}
        {f.assetType === 'algorithm' && (
          <>
            <dt>Primitive</dt>
            <dd class="tq-mono">{f.algorithm?.primitive ?? <NotStated />}</dd>
          </>
        )}
        {f.assetType === 'related-crypto-material' && (
          <>
            <dt>Type</dt>
            <dd class="tq-mono">{f.material?.type ?? <NotStated />}</dd>
          </>
        )}
        {f.assetType === 'certificate' && (
          <>
            <dt>Subject</dt>
            <dd>{f.certificate?.subjectName ?? <NotStated />}</dd>
          </>
        )}
        {f.assetType === 'protocol' && (
          <>
            <dt>Protocol</dt>
            <dd class="tq-mono">{[f.protocol?.type, f.protocol?.version && `v${f.protocol.version}`].filter(Boolean).join(' ') || <NotStated />}</dd>
          </>
        )}
        <dt>Used in</dt>
        <dd>
          {users.length ? (
            <>
              {users.slice(0, 4).map((u, i) => (
                <Fragment key={u.key}>
                  {i > 0 && ', '}
                  <a href={assetHref(u.key)}>{u.name}</a>
                </Fragment>
              ))}
              {users.length > 4 && ` and ${fmtInt(users.length - 4)} more`}
            </>
          ) : (
            <NotStated what="nothing in the CBOM links to it" />
          )}
        </dd>
        <dt>NIST status</dt>
        <dd>{r.nist ?? <NotStated what="not assessed" />}</dd>
        {r.ident && (
          <>
            <dt>Identified as</dt>
            <dd>{r.ident}</dd>
          </>
        )}
        <dt>Provided by</dt>
        <dd>
          {prov.length ? (
            prov.map((p) => p.name).join(', ')
          ) : (
            <NotStated what={prep.model.hasDependencies ? 'none stated' : 'not stated (no dependency graph)'} />
          )}
        </dd>
        {t?.category && (
          <>
            <dt>Category</dt>
            <dd>
              <a href={`#/categories/${encodeURIComponent(t.category)}`}>{categoryLabel(t.category)}</a>
            </dd>
          </>
        )}
        {t?.basis && (
          <>
            <dt>How it is known</dt>
            <dd>
              {basisWords(t.basis)}
              {whyInferred && <div class="small cv-muted">Not measured: {whyInferred}</div>}
            </dd>
          </>
        )}
        {t?.builds && (
          <>
            <dt>Builds</dt>
            <dd>{buildsLine(prep, t)}</dd>
          </>
        )}
        <dt>bom-ref</dt>
        <dd class="tq-mono cv-wrap">{node.ref ?? <NotStated what="none" />}</dd>
      </dl>
      {t && t.weaknesses.length > 0 && (
        <div class="tq-drawer-sec">
          <div class="tq-label">Known {t.weaknesses.length === 1 ? 'weakness' : 'weaknesses'}</div>
          <WeaknessList list={t.weaknesses} compact />
        </div>
      )}
      <div class="tq-drawer-sec">
        <div class="tq-label">Why {r.p === 'unknown' ? 'not assessed' : 'this posture'}</div>
        <p class="cv-desc">{r.why}</p>
        {t?.unrated && (
          <p class="small cv-ink2 cv-tight">
            <span class="cv-flag">CBOM</span> {t.unrated}
          </p>
        )}
        {t?.note && (
          <p class="small cv-ink2 cv-tight">
            <span class="cv-flag">CBOM</span> {t.note}
          </p>
        )}
        {r.how === 'inherited' && r.parts.length > 1 && (
          <ul class="cv-parts">
            {r.parts.slice(0, 8).map((x, i) => (
              <li key={i}>
                <Glyph p={x.p} sm /> {x.key ? <a href={assetHref(x.key)}>{x.label}</a> : <span class="tq-mono">{x.label}</span>}
              </li>
            ))}
            {r.parts.length > 8 && <li class="cv-muted">and {fmtInt(r.parts.length - 8)} more</li>}
          </ul>
        )}
        {r.notes.map((n) => (
          <p key={n} class="small cv-notice">
            {n}
          </p>
        ))}
      </div>
      <div class="tq-drawer-sec">
        <div class="tq-label">Evidence</div>
        {ev.occurrences ? (
          <>
            <p class="small cv-muted cv-tight">
              {plural(ev.occurrences, 'occurrence')} in {plural(ev.places, 'place')}
              {ev.withLine ? `, ${fmtInt(ev.withLine)} with a line` : ''}
            </p>
            {top.map((o, i) => (
              <EvidenceRef key={i} src={evidenceKind(o.location, o.line)} href={codeHref(prep, o.location, o.line)}>
                {o.location}
                {o.line !== undefined && `:${o.line}`}
              </EvidenceRef>
            ))}
          </>
        ) : (
          <p class="small cv-muted cv-tight">The CBOM records no occurrence of this asset.</p>
        )}
        {r.sources.map((s) => (
          <EvidenceRef key={s} src="Src">
            {s}
          </EvidenceRef>
        ))}
      </div>
      <div class="tq-drawer-sec">
        <a class="tq-btn" href={assetHref(node.key)}>
          Open asset page
        </a>
      </div>
    </aside>
  );
}
