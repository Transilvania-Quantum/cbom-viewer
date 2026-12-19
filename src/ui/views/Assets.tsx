import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Prepared } from '../../model/prepare';
import { KIND_ORDER, postureOf } from '../../model/prepare';
import type { Node, PostureKey } from '../../model/types';
import { POSTURE_ORDER } from '../../model/types';
import { fmtInt, plural } from '../../format';
import { CloseIcon, DensityIcon, SearchIcon } from '../parts/bits';
import { useNarrow, useSheet } from '../phone';
import { Glyph, POSTURE_LABEL, PostureBadge } from '../parts/posture';
import { BASIS_ORDER, BASIS_WORDS, categoryLabel } from '../../model/tq';
import { activeCount, applyFilters, emptyFilters, HAS_WEAKNESS, NO_ITEM, NO_PROVIDER, NOT_STATED, type AssetFilters, type Facet, type Match } from './filters';
import { AssetDrawer } from './AssetDrawer';

export function Assets({
  prep,
  filters,
  setFilters,
  selected,
  setSelected,
}: {
  prep: Prepared;
  filters: AssetFilters;
  setFilters: (f: AssetFilters) => void;
  selected?: string;
  setSelected: (k?: string) => void;
}) {
  const { rows, counts } = useMemo(() => applyFilters(prep, filters), [prep, filters]);
  const search = useRef<HTMLInputElement>(null);
  const [showExcluded, setShowExcluded] = useState(false);
  // On a phone the filters are a sheet over the list, opened from the toolbar.
  const phone = useNarrow();
  const [showFilters, setShowFilters] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const closeFilters = useSheet(showFilters, () => setShowFilters(false), sheet);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
      if (e.key === '/' && !typing) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const shipped = rows.filter((r) => r.node.scope !== 'excluded');
  const excluded = rows.filter((r) => r.node.scope === 'excluded');
  const groups = useMemo(() => group(prep, shipped, filters.groupBy), [prep, shipped, filters.groupBy]);
  const total = prep.model.assets.length;
  const tq = prep.tq;
  const assetTq = prep.model.assets.map((a) => tq?.nodes.get(a.key));
  const anyTq = (pick: (t: NonNullable<(typeof assetTq)[number]>) => unknown) => assetTq.some((t) => t && pick(t));
  const unstated = (pick: (t: NonNullable<(typeof assetTq)[number]>) => unknown) => assetTq.some((t) => !t || !pick(t));
  const categories = tq ? tq.categories.filter((c) => assetTq.some((t) => t?.category === c)) : [];
  const builds = tq ? (tq.doc.builds.length ? tq.doc.builds : [...new Set(assetTq.flatMap((t) => t?.builds ?? []))]) : [];
  const mig = prep.deliverables?.migration;
  const itemsOf = prep.deliverables?.itemsOf;
  const noItem = !!mig && prep.model.assets.some((a) => !itemsOf?.has(a.key));
  const bases = [...BASIS_ORDER.filter((b) => anyTq((t) => t.basis === b)), ...[...new Set(assetTq.map((t) => t?.basis).filter((b): b is string => !!b && !(BASIS_ORDER as readonly string[]).includes(b)))].sort()];

  const toggle = (facet: Facet, v: string) => {
    const next = { ...filters, [facet]: new Set(filters[facet] as Set<string>) } as AssetFilters;
    const s = next[facet] as Set<string>;
    if (s.has(v)) s.delete(v);
    else s.add(v);
    setFilters(next);
  };

  // Keyboard: arrows move the selection along the visible rows.
  const order = [...groups.flatMap((g) => g.rows), ...(showExcluded ? excluded : [])].map((r) => r.node.key);
  const move = (key: string, d: number) => {
    const i = order.indexOf(key);
    const next = order[i + d];
    if (next) {
      setSelected(next);
      document.getElementById(rowId(next))?.focus();
    }
  };

  const chosen = activeCount(filters) - (filters.q.trim() ? 1 : 0);
  const clear = () => setFilters({ ...emptyFilters(), q: phone ? filters.q : '', groupBy: filters.groupBy, compact: filters.compact });
  const groupings: [AssetFilters['groupBy'], string][] = [
    ['posture', 'Posture'],
    ['type', 'Type'],
    ...(mig ? ([['item', 'Item']] as [AssetFilters['groupBy'], string][]) : []),
    ...(categories.length ? ([['category', 'Category']] as [AssetFilters['groupBy'], string][]) : []),
    ['none', 'None'],
  ];

  return (
    <div class={selected ? 'cv-work cv-work--drawer' : 'cv-work'}>
      <div
        class={showFilters ? 'cv-filters cv-filters--open' : 'cv-filters'}
        aria-label="Filters"
        ref={sheet}
        tabIndex={-1}
        role={phone && showFilters ? 'dialog' : 'complementary'}
        aria-modal={phone && showFilters ? 'true' : undefined}
      >
        {phone && (
          <div class="cv-sheet-h">
            <h2>Filters</h2>
            <button type="button" class="tq-btn tq-btn--ghost cv-icon-btn" onClick={closeFilters} aria-label="Close the filters">
              <CloseIcon />
            </button>
          </div>
        )}
        <FacetList
          title="Posture"
          values={POSTURE_ORDER.filter((p) => prep.model.assets.some((a) => postureOf(prep, a.key) === p))}
          counts={counts.posture}
          selected={filters.posture}
          label={(v) => POSTURE_LABEL[v as PostureKey]}
          glyph={(v) => <Glyph p={v as PostureKey} />}
          onToggle={(v) => toggle('posture', v)}
        />
        {mig && (
          <FacetList
            title="Migration status"
            values={[...mig.statuses.filter((s) => mig.items.some((i) => i.status === s.id && i.assets.length)).map((s) => s.id), ...(noItem ? [NO_ITEM] : [])]}
            counts={counts.status}
            selected={filters.status}
            label={(v) => (v === NO_ITEM ? 'In no item' : capital(mig.statuses.find((s) => s.id === v)?.short ?? v))}
            title_={(v) => mig.statuses.find((s) => s.id === v)?.label}
            hint="The status of the migration item the asset is in. An asset in two items counts under both."
            onToggle={(v) => toggle('status', v)}
          />
        )}
        {mig && (
          <FacetList
            title="Migration item"
            values={[...mig.items.filter((i) => i.assets.length).map((i) => i.id), ...(noItem ? [NO_ITEM] : [])]}
            counts={counts.item}
            selected={filters.item}
            label={(v) => {
              const i = mig.items.find((x) => x.id === v);
              return i ? `${i.n}. ${i.title}` : 'In no item';
            }}
            onToggle={(v) => toggle('item', v)}
          />
        )}
        {categories.length > 0 && (
          <FacetList
            title="Category"
            values={[...categories, ...(unstated((t) => t.category) ? [NOT_STATED] : [])]}
            counts={counts.category}
            selected={filters.category}
            label={(v) => (v === NOT_STATED ? 'No category stated' : categoryLabel(v))}
            onToggle={(v) => toggle('category', v)}
          />
        )}
        <FacetList
          title="Kind"
          values={KIND_ORDER.filter((k) => prep.model.assets.some((a) => prep.kind.get(a.key) === k))}
          counts={counts.kind}
          selected={filters.kind}
          label={(v) => v[0].toUpperCase() + v.slice(1)}
          onToggle={(v) => toggle('kind', v)}
        />
        <FacetList
          title="Primitive or type"
          values={[...new Set(prep.model.assets.map((a) => prep.subtype.get(a.key) ?? 'not stated'))].sort((a, b) =>
            a === 'not stated' ? 1 : b === 'not stated' ? -1 : a.localeCompare(b),
          )}
          counts={counts.subtype}
          selected={filters.subtype}
          label={(v) => v}
          mono
          onToggle={(v) => toggle('subtype', v)}
        />
        {prep.model.hasDependencies && (
          <FacetList
            title="Provided by"
            values={[
              ...[...new Set(prep.model.assets.flatMap((a) => (prep.providers.get(a.key) ?? []).map((p) => p.key)))].sort(
                (a, b) => (prep.model.system?.key === a ? -1 : prep.model.system?.key === b ? 1 : (prep.model.nodes.get(a)?.name ?? a).localeCompare(prep.model.nodes.get(b)?.name ?? b)),
              ),
              NO_PROVIDER,
            ]}
            counts={counts.provider}
            selected={filters.provider}
            label={(v) => (v === NO_PROVIDER ? 'No provider stated' : (prep.model.nodes.get(v)?.name ?? v))}
            onToggle={(v) => toggle('provider', v)}
          />
        )}
        {bases.length > 0 && (
          <FacetList
            title="How it is known"
            values={[...bases, ...(unstated((t) => t.basis) ? [NOT_STATED] : [])]}
            counts={counts.basis}
            selected={filters.basis}
            label={(v) => (v === NOT_STATED ? 'Not stated' : v.charAt(0).toUpperCase() + v.slice(1))}
            title_={(v) => BASIS_WORDS[v]}
            hint="Measured in a run, observed in the signed release, or inferred from code and binaries."
            onToggle={(v) => toggle('basis', v)}
          />
        )}
        {builds.length > 1 && (
          <FacetList
            title="In build"
            values={[...builds, ...(unstated((t) => t.builds?.length) ? [NOT_STATED] : [])]}
            counts={counts.build}
            selected={filters.build}
            label={(v) => (v === NOT_STATED ? 'Not stated' : v)}
            mono
            onToggle={(v) => toggle('build', v)}
          />
        )}
        {anyTq((t) => t.weaknesses.length) && (
          <FacetList
            title="Known weakness"
            values={[HAS_WEAKNESS]}
            counts={counts.weakness}
            selected={filters.weakness}
            label={() => 'Has a known weakness'}
            onToggle={(v) => toggle('weakness', v)}
          />
        )}
        {!phone && activeCount(filters) > 0 && (
          <button type="button" class="tq-btn tq-btn--ghost cv-clear" onClick={clear}>
            Clear filters
          </button>
        )}
        {phone && (
          <div class="cv-sheet-f">
            <button type="button" class="tq-btn" disabled={chosen === 0} onClick={clear}>
              Clear filters
            </button>
            <button type="button" class="tq-btn tq-btn--primary" onClick={closeFilters}>
              Show {plural(rows.length, 'asset')}
            </button>
          </div>
        )}
      </div>

      <main class="cv-main">
        <div class="cv-toolbar">
          <label class="tq-input cv-search">
            <SearchIcon />
            <input
              ref={search}
              type="search"
              placeholder="Search names, descriptions, OIDs, file paths"
              value={filters.q}
              onInput={(e) => setFilters({ ...filters, q: (e.target as HTMLInputElement).value })}
              aria-label="Search assets"
            />
            <span class="tq-kbd">/</span>
          </label>
          {phone ? (
            <>
              <button type="button" class="tq-btn" aria-haspopup="dialog" aria-expanded={showFilters} onClick={() => setShowFilters(true)}>
                Filters{chosen > 0 && <span class="tq-kbd">{fmtInt(chosen)}</span>}
              </button>
              <label class="cv-select cv-groupby">
                <span class="tq-label">Group by</span>
                <select value={filters.groupBy} onChange={(e) => setFilters({ ...filters, groupBy: (e.target as HTMLSelectElement).value as AssetFilters['groupBy'] })}>
                  {groupings.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <span class="tq-spacer" />
              <span class="tq-label" id="cv-groupby-l">
                Group by
              </span>
              <span class="tq-seg" role="group" aria-labelledby="cv-groupby-l">
                {groupings.map(([v, l]) => (
                  <button key={v} type="button" aria-pressed={filters.groupBy === v} onClick={() => setFilters({ ...filters, groupBy: v })}>
                    {l}
                  </button>
                ))}
              </span>
            </>
          )}
          <button
            type="button"
            class="cv-icon-toggle"
            aria-pressed={filters.compact}
            aria-label="Compact rows"
            onClick={() => setFilters({ ...filters, compact: !filters.compact })}
          >
            <DensityIcon compact={filters.compact} />
          </button>
        </div>

        <div class="tq-panel cv-table-panel">
          <table class={filters.compact ? 'tq-table tq-table--compact cv-assets cv-assets--list' : 'tq-table cv-assets cv-assets--list'}>
            <colgroup>
              <col class="cv-c-asset" />
              <col class="cv-c-type" />
              <col class="cv-c-posture" />
              <col class="cv-c-num" />
              {!selected && <col class="cv-c-num" />}
              <col class="cv-c-prov" />
            </colgroup>
            <thead>
              <tr>
                <th>Asset</th>
                <th>Type</th>
                <th>Posture</th>
                <th class="num">Occurrences</th>
                {!selected && <th class="num">Places</th>}
                <th>Provided by</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <Fragment key={g.id}>
                  {g.label && (
                    <tr class="cv-group" data-p={g.p} key={'g' + g.id}>
                      <td colSpan={selected ? 5 : 6}>
                        {g.p && <Glyph p={g.p} />}
                        {g.href ? (
                          <a href={g.href} class={g.mono ? 'tq-mono' : undefined}>
                            {g.label}
                          </a>
                        ) : (
                          <span class={g.mono ? 'tq-mono' : undefined}>{g.label}</span>
                        )}
                        <span class="tq-count">{fmtInt(g.rows.length)}</span>
                        {g.sub && <span class="small cv-muted cv-group-sub">{g.sub}</span>}
                      </td>
                    </tr>
                  )}
                  {g.rows.map((r) => (
                    <AssetRow key={g.id + '|' + r.node.key} prep={prep} node={r.node} match={r.match} selected={selected === r.node.key} onSelect={setSelected} onMove={move} places={!selected} />
                  ))}
                </Fragment>
              ))}
              {excluded.length > 0 && (
                <>
                  <tr class="cv-group cv-group--fold">
                    <td colSpan={selected ? 5 : 6}>
                      <button type="button" class="cv-linkbtn" aria-expanded={showExcluded} onClick={() => setShowExcluded(!showExcluded)}>
                        {showExcluded ? 'Hide' : 'Show'} {plural(excluded.length, 'excluded asset')}
                      </button>
                      <span class="small cv-muted"> · scope “excluded”: not part of what ships</span>
                    </td>
                  </tr>
                  {showExcluded &&
                    excluded.map((r) => (
                      <AssetRow key={r.node.key} prep={prep} node={r.node} match={r.match} selected={selected === r.node.key} onSelect={setSelected} onMove={move} places={!selected} />
                    ))}
                </>
              )}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={selected ? 5 : 6} class="cv-none">
                    No asset matches{filters.q.trim() ? ` “${filters.q.trim()}”` : ''}
                    {activeCount(filters) > (filters.q.trim() ? 1 : 0) ? ' with these filters' : ''}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div class="tq-panel-f">
            {fmtInt(rows.length)} of {plural(total, 'asset')}
            {excluded.length > 0 && ` (${fmtInt(excluded.length)} excluded)`}
            {filters.groupBy === 'posture'
              ? ' · grouped by posture, then type'
              : filters.groupBy === 'type'
                ? ' · grouped by type, then posture'
                : filters.groupBy === 'category'
                  ? ' · grouped by category, then posture'
                  : filters.groupBy === 'item'
                    ? ' · grouped by migration item, in the report’s order, then posture; an asset in two items is listed under both'
                    : ' · by posture, then type'}
          </div>
        </div>
      </main>

      {selected && prep.model.nodes.get(selected)?.asset && (
        <AssetDrawer prep={prep} node={prep.model.nodes.get(selected)!} onClose={() => setSelected(undefined)} />
      )}
    </div>
  );
}

function rowId(key: string) {
  return 'row-' + key.replace(/[^A-Za-z0-9_-]/g, (c) => '_' + c.charCodeAt(0).toString(16));
}

function AssetRow({
  prep,
  node,
  match,
  selected,
  onSelect,
  onMove,
  places,
}: {
  prep: Prepared;
  node: Node;
  match: Match;
  selected: boolean;
  onSelect: (k: string) => void;
  onMove: (k: string, d: number) => void;
  /** The Places column, left out while the drawer is open. */
  places: boolean;
}) {
  const p = postureOf(prep, node.key);
  const ev = prep.evidence.get(node.key)!;
  const prov = prep.providers.get(node.key) ?? [];
  const qual = prep.qualifiers.get(node.key);
  const weak = prep.tq?.nodes.get(node.key)?.weaknesses ?? [];
  return (
    <tr
      id={rowId(node.key)}
      class="cv-row"
      tabIndex={0}
      aria-selected={selected}
      onClick={() => onSelect(node.key)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(node.key);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          onMove(node.key, 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          onMove(node.key, -1);
        }
      }}
    >
      <td class="cv-cell-asset">
        <span class="cv-name-line">
          <span class="cv-name">{node.name}</span>
          {weak.length > 0 && (
            <span class="cv-tag" title={`Known ${weak.length === 1 ? 'weakness' : 'weaknesses'}: ${weak.map((w) => w.id || w.text).join(', ')}`}>
              {weak.length > 1 ? `${weak.length} weaknesses` : 'weakness'}
            </span>
          )}
        </span>
        {match.where ? (
          <span class="cv-qual cv-qual--hit">
            {plural(match.where.count, 'occurrence')} in <span class="tq-mono">{match.where.location}</span>
            {match.where.more > 0 && ` and ${fmtInt(match.where.more)} more`}
          </span>
        ) : (
          qual && <span class="cv-qual">{qual}</span>
        )}
      </td>
      <td class="cv-ellipsis">{prep.typeLabel.get(node.key)}</td>
      <td>
        <PostureBadge p={p} plain />
      </td>
      <td class="num tq-mono">{ev.occurrences ? fmtInt(ev.occurrences) : <span class="cv-absent">none</span>}</td>
      {places && <td class="num tq-mono">{ev.places ? fmtInt(ev.places) : ''}</td>}
      <td class="cv-ellipsis">
        {prov.length ? prov.map((x) => x.name).join(', ') : <span class="cv-absent">{prep.model.hasDependencies ? 'none stated' : 'not stated'}</span>}
      </td>
    </tr>
  );
}

interface Group {
  id: string;
  label?: string;
  /** A line after the label: the item's status. */
  sub?: string;
  href?: string;
  p?: PostureKey;
  mono?: boolean;
  rows: { node: Node; match: Match }[];
}

function group(prep: Prepared, rows: { node: Node; match: Match }[], by: AssetFilters['groupBy']): Group[] {
  const kindRank = (n: Node) => KIND_ORDER.indexOf(prep.kind.get(n.key) ?? 'not stated');
  const pRank = (n: Node) => POSTURE_ORDER.indexOf(postureOf(prep, n.key));
  const sub = (n: Node) => prep.subtype.get(n.key) ?? '';
  const byType = (a: Node, b: Node) => kindRank(a) - kindRank(b) || sub(a).localeCompare(sub(b));
  const byName = (a: Node, b: Node) => a.name.localeCompare(b.name);
  const mig = prep.deliverables?.migration;
  if (by === 'item' && mig) {
    const itemsOf = prep.deliverables!.itemsOf;
    const sortRows = (l: typeof rows) => [...l].sort((a, b) => pRank(a.node) - pRank(b.node) || byType(a.node, b.node) || byName(a.node, b.node));
    const out: Group[] = mig.items.map((i) => ({
      id: 'i:' + i.id,
      label: `${i.n}. ${i.title}`,
      sub: mig.statuses.find((s) => s.id === i.status)?.short,
      href: `#/migration/${encodeURIComponent(i.id)}`,
      rows: sortRows(rows.filter((r) => itemsOf.get(r.node.key)?.includes(i))),
    }));
    out.push({ id: 'i:none', label: 'In no item', rows: sortRows(rows.filter((r) => !itemsOf.has(r.node.key))) });
    return out.filter((g) => g.rows.length);
  }
  if (by === 'category' && prep.tq) {
    const cat = (n: Node) => prep.tq!.nodes.get(n.key)?.category ?? NOT_STATED;
    const order = [...prep.tq.categories, NOT_STATED];
    return order
      .map((c) => ({
        id: 'c:' + c,
        label: c === NOT_STATED ? 'No category stated' : categoryLabel(c),
        rows: rows.filter((r) => cat(r.node) === c).sort((a, b) => pRank(a.node) - pRank(b.node) || byType(a.node, b.node) || byName(a.node, b.node)),
      }))
      .filter((g) => g.rows.length);
  }
  if (by === 'none') {
    const sorted = [...rows].sort((a, b) => pRank(a.node) - pRank(b.node) || byType(a.node, b.node) || byName(a.node, b.node));
    return [{ id: 'all', rows: sorted }];
  }
  if (by === 'posture') {
    return POSTURE_ORDER.map((p) => ({
      id: p,
      p,
      label: POSTURE_LABEL[p],
      rows: rows.filter((r) => postureOf(prep, r.node.key) === p).sort((a, b) => byType(a.node, b.node) || byName(a.node, b.node)),
    })).filter((g) => g.rows.length);
  }
  const labels = [...new Set(rows.map((r) => prep.typeLabel.get(r.node.key) ?? ''))];
  const rep = (l: string) => rows.find((r) => prep.typeLabel.get(r.node.key) === l)!.node;
  labels.sort((a, b) => byType(rep(a), rep(b)) || a.localeCompare(b));
  return labels.map((l) => ({
    id: l,
    label: l,
    mono: true,
    rows: rows.filter((r) => prep.typeLabel.get(r.node.key) === l).sort((a, b) => pRank(a.node) - pRank(b.node) || byName(a.node, b.node)),
  }));
}

function FacetList({
  title,
  values,
  counts,
  selected,
  label,
  title_,
  hint,
  glyph,
  mono,
  onToggle,
}: {
  title: string;
  values: string[];
  counts: Map<string, number>;
  selected: Set<string>;
  label: (v: string) => string;
  /** A tooltip for a value. */
  title_?: (v: string) => string | undefined;
  /** One line under the title, saying what the values mean. */
  hint?: string;
  glyph?: (v: string) => ComponentChildren;
  mono?: boolean;
  onToggle: (v: string) => void;
}) {
  const [all, setAll] = useState(false);
  if (values.length === 0) return null;
  const limit = 8;
  const shown = all || values.length <= limit + 2 ? values : values.filter((v, i) => i < limit || selected.has(v));
  return (
    <fieldset class="cv-facet">
      <legend class="tq-label">{title}</legend>
      {hint && <p class="small cv-muted cv-facet-hint">{hint}</p>}
      {shown.map((v) => {
        const n = counts.get(v) ?? 0;
        return (
          <button
            key={v}
            type="button"
            class="tq-chip cv-chip"
            aria-pressed={selected.has(v)}
            disabled={n === 0 && !selected.has(v)}
            title={title_?.(v)}
            onClick={() => onToggle(v)}
          >
            {glyph?.(v)}
            <span class={mono ? 'cv-chip-l tq-mono' : 'cv-chip-l'}>{label(v)}</span>
            <span class="tq-count">{fmtInt(n)}</span>
          </button>
        );
      })}
      {shown.length < values.length && (
        <button type="button" class="tq-btn tq-btn--ghost cv-more" onClick={() => setAll(true)}>
          Show all {fmtInt(values.length)}
        </button>
      )}
    </fieldset>
  );
}

function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
