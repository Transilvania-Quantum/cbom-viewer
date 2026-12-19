import { Fragment } from 'preact';
import type { Prepared } from '../../model/prepare';
import { postureOf } from '../../model/prepare';
import type { Item, Migration as MigrationData } from '../../model/deliverables';
import type { Node } from '../../model/types';
import { fmtInt, plural } from '../../format';
import { AssetToken, assetHref, NotStated, Panel, tokenParams } from '../parts/bits';
import { PostureBadge } from '../parts/posture';
import { LinkedText } from '../parts/tq';
import { capital, glossaryOf, ItemLinks, itemHref, StatusTag, statusOf, withTerms } from '../parts/migration';
import { useNarrow } from '../phone';

/**
 * Stage 3: migration.yaml's items, as cbom-tools' report orders them: by
 * group, then by status. Each is one use of cryptography: what we know, who
 * can fix it, what to move to, and the CBOM's assets it concerns.
 */
export function Migration({ prep, onList }: { prep: Prepared; onList: (item: string) => void }) {
  const d = prep.deliverables!;
  const m = d.migration!;
  const counts = m.statuses.map((s) => ({ s, items: m.items.filter((i) => i.status === s.id) })).filter((x) => x.items.length);
  const act = m.items.filter((i) => statusOf(m, i.status).act);
  const g = glossaryOf(m);
  const build = prep.tq?.doc.build?.id;
  return (
    <div class="cv-stack">
      <header>
        <div class="tq-label">Migration · from migration.yaml</div>
        <h1 class="cv-title">What to change, who can change it, and what to move to</h1>
        <p class="report-body cv-lede">
          {plural(m.items.length, 'item')}, each one use of cryptography: its status, what is known, who can fix it and what to move to, with the CBOM's
          assets it concerns. The items are TQ's decisions, reviewed by people; the posture beside each asset is the viewer's, from NIST's decisions.
        </p>
      </header>

      <Panel title="Status" right={<span class="small cv-muted">{plural(m.items.length, 'item')}</span>} bodyClass="cv-flush">
        <table class="tq-table cv-status-table cv-st cv-st--head2">
          <colgroup>
            <col class="cv-c-status" />
            <col class="cv-c-num" />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>Status</th>
              <th class="num">Items</th>
              <th>Which</th>
            </tr>
          </thead>
          <tbody>
            {counts.map(({ s, items }) => (
              <tr key={s.id}>
                <td>
                  <StatusTag m={m} status={s.id} />
                  <div class="small cv-muted">{capital(s.label)}</div>
                </td>
                <td class="num tq-mono">{fmtInt(items.length)}</td>
                <td>
                  {items.map((i, k) => (
                    <Fragment key={i.id}>
                      {k > 0 && <span class="cv-sep"> · </span>}
                      <a href={itemHref(i.id)}>
                        {i.n}. {i.title}
                      </a>
                    </Fragment>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      {act.length > 0 && (
        <Panel title={m.wording.actHeading.replace(/:$/, '')}>
          <ol class="cv-act">
            {act.map((i) => (
              <li key={i.id}>
                <a href={itemHref(i.id)}>
                  <b>{i.title}</b>
                </a>{' '}
                <StatusTag m={m} status={i.status} />
                {i.target && (
                  <p class="cv-prose report-body cv-act-target">
                    <LinkedText prep={prep} text={i.target} glossary={g} used={new Set()} />
                  </p>
                )}
              </li>
            ))}
          </ol>
        </Panel>
      )}

      {(d.unknownInItems.length > 0 || d.notInItems.length > 0) && (
        <div class={build ? 'cv-note' : 'cv-notice'} role="note">
          {d.unknownInItems.length > 0 && (
            <p>
              {build ? `Not in this build’s CBOM (${build}): ` : 'The items name assets this CBOM does not have: '}
              {[...new Set(d.unknownInItems.map((x) => x.id))].map((id, k) => (
                <Fragment key={id}>
                  {k > 0 && ', '}
                  <span class="tq-mono">{id}</span>
                </Fragment>
              ))}
              .
            </p>
          )}
          {d.notInItems.length > 0 && (
            <p>
              {plural(d.notInItems.length, 'asset')} of the CBOM {d.notInItems.length === 1 ? 'is' : 'are'} in no item:{' '}
              {d.notInItems.map((k, i) => (
                <Fragment key={k}>
                  {i > 0 && ', '}
                  <a class="tq-mono" href={assetHref(k)}>
                    {prep.model.nodes.get(k)?.ref ?? k}
                  </a>
                </Fragment>
              ))}
              .
            </p>
          )}
        </div>
      )}

      {m.groups
        .filter((gr) => m.items.some((i) => i.group === gr.id))
        .map((gr) => (
          <section key={gr.id} class="cv-stack cv-group-sec" aria-labelledby={`grp-${gr.id}`}>
            <h2 class="cv-sec-h" id={`grp-${gr.id}`}>
              {gr.label}
            </h2>
            {m.items
              .filter((i) => i.group === gr.id)
              .map((i) => (
                <ItemCard key={i.id} prep={prep} m={m} item={i} onList={onList} />
              ))}
          </section>
        ))}

      {m.terms.length > 0 && (
        <Panel title="Terms" id="terms" right={<span class="small cv-muted">marked with a dotted underline where the items use them</span>}>
          <dl class="cv-terms">
            {m.terms.map((t) => (
              <Fragment key={t.term}>
                <dt>{t.term}</dt>
                <dd>{t.text}</dd>
              </Fragment>
            ))}
          </dl>
        </Panel>
      )}
    </div>
  );
}

function ItemCard({ prep, m, item, onList }: { prep: Prepared; m: MigrationData; item: Item; onList: (item: string) => void }) {
  const g = glossaryOf(m);
  const used = new Set<string>();
  const d = prep.deliverables!;
  const nodes = item.assets.map((id) => prep.model.byRef.get(id)).filter((k): k is string => !!k).map((k) => prep.model.nodes.get(k)!);
  const missing = item.assets.filter((id) => !prep.model.byRef.get(id));
  const params = tokenParams(nodes);
  const s = statusOf(m, item.status);
  const phone = useNarrow();
  const table = (
    <table class="tq-table tq-table--compact cv-item-assets cv-st">
      <thead>
        <tr>
          <th>Asset</th>
          <th>Posture</th>
          <th class="num" title="Bits of security against classical computers (classicalSecurityLevel)">
            Classical bits
          </th>
          <th class="num" title="NIST's security category against quantum computers, 0 to 5 (nistQuantumSecurityLevel)">
            Quantum category
          </th>
          <th>How it is known</th>
          <th>Builds</th>
        </tr>
      </thead>
      <tbody>
        {nodes.map((n) => (
          <AssetLine key={n.key} prep={prep} n={n} item={item} param={params.get(n.key)} />
        ))}
      </tbody>
    </table>
  );
  return (
    <Panel
      id={`item-${item.id}`}
      title={
        <>
          <span class="cv-item-n">{item.n}.</span> {item.title}
        </>
      }
      right={<StatusTag m={m} status={item.status} />}
      foot={
        nodes.length > 0 && (
          <span class="cv-item-foot">
            <span>
              {plural(nodes.length, 'asset')} · item <span class="tq-mono">{item.id}</span>
            </span>
            <button type="button" class="tq-btn tq-btn--ghost" onClick={() => onList(item.id)}>
              List its assets
            </button>
          </span>
        )
      }
    >
      <p class="small cv-muted cv-item-status">{capital(s.label)}.</p>
      {item.state && (
        <p class="cv-prose report-body">
          <LinkedText prep={prep} text={item.state} glossary={g} used={used} />
        </p>
      )}
      <dl class="cv-item-dl">
        <dt>Who can fix it</dt>
        <dd class="cv-prose">{item.owner ? <LinkedText prep={prep} text={item.owner} glossary={g} used={used} /> : <NotStated />}</dd>
        <dt>Move to</dt>
        <dd class="cv-prose">{item.target ? <LinkedText prep={prep} text={item.target} glossary={g} used={used} /> : <NotStated />}</dd>
      </dl>
      {nodes.length > 0 &&
        (phone ? (
          <details class="cv-details cv-note">
            <summary>Its {plural(nodes.length, 'asset')}, with posture and levels</summary>
            {table}
          </details>
        ) : (
          table
        ))}
      {missing.length > 0 && (
        <p class="small cv-muted">
          {d.unknownInItems.length && prep.tq?.doc.build ? 'Not in this build: ' : 'Not in this CBOM: '}
          {missing.map((id, k) => (
            <Fragment key={id}>
              {k > 0 && ', '}
              <span class="tq-mono">{id}</span>
            </Fragment>
          ))}
        </p>
      )}
    </Panel>
  );
}

function AssetLine({ prep, n, item, param }: { prep: Prepared; n: Node; item: Item; param?: string }) {
  const alg = n.asset?.algorithm;
  const t = prep.tq?.nodes.get(n.key);
  const ev = prep.evidence.get(n.key);
  const m = prep.deliverables!.migration!;
  const others = (prep.deliverables!.itemsOf.get(n.key) ?? []).filter((i) => i !== item);
  const why = m.inferred.get(n.ref ?? n.key);
  const allBuilds = prep.tq?.doc.builds ?? [];
  const builds = !t?.builds ? undefined : t.builds.length === 0 ? 'none' : allBuilds.length > 1 && t.builds.length === allBuilds.length ? 'all' : t.builds.join(', ');
  return (
    <tr>
      <td>
        <AssetToken node={n} p={postureOf(prep, n.key)} href={assetHref(n.key)} param={param} title={n.description} />
        <div class="small cv-muted">{prep.typeLabel.get(n.key)}</div>
        {others.length > 0 && (
          <div class="small cv-muted">
            Also in <ItemLinks m={m} items={others} />
          </div>
        )}
      </td>
      <td>
        <PostureBadge p={postureOf(prep, n.key)} plain />
      </td>
      <td class="num tq-mono" data-l="Classical bits">
        {alg?.classicalLevel ?? ''}
      </td>
      <td class="num tq-mono" data-l="Quantum category">
        {alg?.quantumLevel ?? ''}
      </td>
      <td data-l="How it is known">
        {t?.basis ?? <NotStated />}
        {ev?.occurrences ? <span class="cv-muted">, {plural(ev.occurrences, 'occurrence')}</span> : null}
        {why && (
          <details class="cv-whynot">
            <summary class="small">Why not measured</summary>
            <p class="small">{withTerms(why, glossaryOf(m))}</p>
          </details>
        )}
      </td>
      <td class={builds && builds !== 'all' && builds !== 'none' ? 'tq-mono cv-builds-cell' : undefined} data-l="Builds">{builds ?? <NotStated />}</td>
    </tr>
  );
}
