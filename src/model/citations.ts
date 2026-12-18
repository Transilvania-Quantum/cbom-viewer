import type { Model, Node, Source } from './types';

/**
 * "Who said so": the sources CycloneDX 1.7 citations credit with a field.
 * A field is credited by a citation of its own pointer, or of the nearest
 * enclosing object that has one.
 */
export function sourcesOf(model: Model, ptr: string, stopAt?: string): Source[] {
  let p = ptr;
  for (;;) {
    const hit = model.citedBy.get(p);
    if (hit) return [...new Set(hit)].map((i) => model.sources[i]);
    if (p === stopAt || p === '') return [];
    const cut = p.lastIndexOf('/');
    if (cut < 0) return [];
    p = p.slice(0, cut);
  }
}

export interface NodeCitations {
  source: Source;
  fields: number;
}

const cache = new WeakMap<Model, Map<string, Map<number, number>>>();

/** For each node, how many cited pointers inside it each source has. Built once per model. */
function perNode(model: Model): Map<string, Map<number, number>> {
  let m = cache.get(model);
  if (m) return m;
  m = new Map();
  const ptrs = new Set<string>();
  for (const n of model.nodes.values()) ptrs.add(n.ptr);
  for (const [p, idx] of model.citedBy) {
    let q = p;
    while (q && !ptrs.has(q)) q = q.slice(0, Math.max(0, q.lastIndexOf('/')));
    const key = q || '';
    let s = m.get(key);
    if (!s) m.set(key, (s = new Map()));
    for (const i of idx) s.set(i, (s.get(i) ?? 0) + 1);
  }
  cache.set(model, m);
  return m;
}

export function citationsOfNode(model: Model, node: Node): NodeCitations[] {
  const s = perNode(model).get(node.ptr);
  if (!s) return [];
  return [...s.entries()].map(([i, fields]) => ({ source: model.sources[i], fields })).sort((a, b) => b.fields - a.fields);
}

export const SOURCE_KIND_WORDS: Record<Source['kind'], string> = {
  tool: 'Tool',
  data: 'Data',
  service: 'Service',
  person: 'Person',
  organization: 'Organisation',
  component: 'Component',
  process: 'Process',
  unknown: 'Source',
};
