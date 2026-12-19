import type { Prepared } from '../../model/prepare';
import type { Node, PostureKey } from '../../model/types';
import { postureOf } from '../../model/prepare';

export interface AssetFilters {
  q: string;
  posture: Set<PostureKey>;
  kind: Set<string>;
  subtype: Set<string>;
  provider: Set<string>;
  /** Stage 2, from our properties: tq:cbom:category, basis, builds, weakness. */
  category: Set<string>;
  basis: Set<string>;
  build: Set<string>;
  weakness: Set<string>;
  /** Stage 3, from migration.yaml: the item's status, and the item. */
  status: Set<string>;
  item: Set<string>;
  groupBy: 'posture' | 'type' | 'category' | 'item' | 'none';
  compact: boolean;
}

export const NO_PROVIDER = '\u0000none';
/** The value of a facet our properties leave unstated. */
export const NOT_STATED = '\u0000not stated';
export const HAS_WEAKNESS = 'yes';
/** The value of the migration facets for an asset no item names. */
export const NO_ITEM = '\u0000no item';

export function emptyFilters(): AssetFilters {
  return {
    q: '',
    posture: new Set(),
    kind: new Set(),
    subtype: new Set(),
    provider: new Set(),
    category: new Set(),
    basis: new Set(),
    build: new Set(),
    weakness: new Set(),
    status: new Set(),
    item: new Set(),
    groupBy: 'posture',
    compact: false,
  };
}

export const FACETS = ['posture', 'status', 'item', 'kind', 'subtype', 'provider', 'category', 'basis', 'build', 'weakness'] as const;
export type Facet = (typeof FACETS)[number];

export interface Match {
  /** When the query matched occurrence locations rather than the asset's own fields. */
  where?: { location: string; count: number; more: number };
}

/** Matches a query against an asset: its own fields, then its occurrence locations and symbols. */
export function matchQuery(prep: Prepared, a: Node, q: string): Match | undefined {
  const query = q.trim().toLowerCase();
  if (!query) return {};
  if (prep.haystack.get(a.key)?.includes(query)) return {};
  const locs = new Map<string, number>();
  for (const o of a.occurrences) {
    if (o.location.toLowerCase().includes(query) || o.symbol?.toLowerCase().includes(query)) {
      locs.set(o.location, (locs.get(o.location) ?? 0) + 1);
    }
  }
  if (!locs.size) return undefined;
  const [location, count] = [...locs.entries()].sort((x, y) => y[1] - x[1])[0];
  return { where: { location, count, more: locs.size - 1 } };
}

export function facetValues(prep: Prepared, a: Node): Record<Facet, string[]> {
  const prov = prep.providers.get(a.key) ?? [];
  const t = prep.tq?.nodes.get(a.key);
  const items = prep.deliverables?.itemsOf.get(a.key) ?? [];
  return {
    posture: [postureOf(prep, a.key)],
    status: items.length ? [...new Set(items.map((i) => i.status))] : [NO_ITEM],
    item: items.length ? items.map((i) => i.id) : [NO_ITEM],
    kind: [prep.kind.get(a.key) ?? 'not stated'],
    subtype: [prep.subtype.get(a.key) ?? 'not stated'],
    provider: prov.length ? prov.map((p) => p.key) : [NO_PROVIDER],
    category: [t?.category ?? NOT_STATED],
    basis: [t?.basis ?? NOT_STATED],
    build: t?.builds?.length ? t.builds : [NOT_STATED],
    weakness: t?.weaknesses.length ? [HAS_WEAKNESS] : [],
  };
}

function passes(f: AssetFilters, values: Record<Facet, string[]>, skip?: Facet): boolean {
  for (const facet of FACETS) {
    if (facet === skip) continue;
    const sel = f[facet] as Set<string>;
    if (sel.size && !values[facet].some((v) => sel.has(v))) return false;
  }
  return true;
}

export interface Filtered {
  rows: { node: Node; match: Match }[];
  /** For each facet value: how many assets a click would leave, given the other active filters. */
  counts: Record<Facet, Map<string, number>>;
}

export function applyFilters(prep: Prepared, f: AssetFilters): Filtered {
  const counts = Object.fromEntries(FACETS.map((x) => [x, new Map<string, number>()])) as Filtered['counts'];
  const rows: Filtered['rows'] = [];
  for (const a of prep.model.assets) {
    const match = matchQuery(prep, a, f.q);
    if (!match) continue;
    const values = facetValues(prep, a);
    for (const facet of FACETS) {
      if (!passes(f, values, facet)) continue;
      for (const v of new Set(values[facet])) counts[facet].set(v, (counts[facet].get(v) ?? 0) + 1);
    }
    if (passes(f, values)) rows.push({ node: a, match });
  }
  return { rows, counts };
}

export function activeCount(f: AssetFilters): number {
  return FACETS.reduce((n, x) => n + (f[x] as Set<string>).size, 0) + (f.q.trim() ? 1 : 0);
}
