import type { Link, Model, Node, Rel } from './types';

/**
 * Every link in words, in both directions, read from what the field means.
 * Links point to assets, never to their occurrences.
 */
export interface Connection {
  label: string;
  /** The other end, when it resolves. */
  node?: Node;
  /** The reference as written, for ends that resolve to nothing. */
  ref: string;
  link: Link;
  direction: 'out' | 'in';
}

function forward(rel: Rel, from: Node, to?: Node): string {
  switch (rel) {
    case 'uses':
      return 'Uses';
    case 'key-for':
      return /key/.test(from.asset?.material?.type ?? '') ? 'A key for' : 'Made with';
    case 'signed-with':
      return 'Signed with';
    case 'certifies-key':
      return 'Certifies key';
    case 'issued-by':
      return 'Issued by';
    case 'secured-by':
      return 'Secured by';
    case 'provides':
      return 'Provides';
    case 'depends-on':
      return to?.asset && from.asset ? 'Depends on asset' : 'Depends on';
    case 'related':
      return 'Related to';
  }
}

function backward(rel: Rel, from: Node): string {
  switch (rel) {
    case 'uses':
      return from.asset?.assetType === 'protocol' ? 'Part of protocol' : 'Used by';
    case 'key-for':
      return /key/.test(from.asset?.material?.type ?? '') ? 'Its keys' : 'Material made with it';
    case 'signed-with':
      return 'Signs certificates';
    case 'certifies-key':
      return 'Certified by';
    case 'issued-by':
      return 'Issued';
    case 'secured-by':
      return 'Secures';
    case 'provides':
      return 'Provided by';
    case 'depends-on':
      return from.asset ? 'Required by asset' : 'Required by';
    case 'related':
      return 'Related to';
  }
}

export function connectionsOf(model: Model, node: Node): Connection[] {
  const out: Connection[] = [];
  for (const l of model.outgoing.get(node.key) ?? []) {
    const to = l.to ? model.nodes.get(l.to) : undefined;
    out.push({ label: forward(l.rel, node, to), node: to, ref: l.toRef, link: l, direction: 'out' });
  }
  for (const l of model.incoming.get(node.key) ?? []) {
    const from = model.nodes.get(l.from);
    if (!from) continue;
    out.push({ label: backward(l.rel, from), node: from, ref: from.ref ?? from.key, link: l, direction: 'in' });
  }
  return out;
}

/** Connections grouped by label, each group's ends de-duplicated, in a stable reading order. */
export function groupedConnections(model: Model, node: Node): { label: string; items: Connection[] }[] {
  const order = [
    'Provided by',
    'Uses',
    'A key for',
    'Made with',
    'Signed with',
    'Certifies key',
    'Issued by',
    'Secured by',
    'Depends on asset',
    'Depends on',
    'Part of protocol',
    'Used by',
    'Its keys',
    'Material made with it',
    'Signs certificates',
    'Certified by',
    'Issued',
    'Secures',
    'Required by asset',
    'Required by',
    'Provides',
    'Related to',
  ];
  const groups = new Map<string, Connection[]>();
  for (const c of connectionsOf(model, node)) {
    const l = groups.get(c.label) ?? [];
    const id = c.node?.key ?? `?${c.ref}`;
    if (!l.some((x) => (x.node?.key ?? `?${x.ref}`) === id)) l.push(c);
    groups.set(c.label, l);
  }
  return [...groups.entries()]
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([label, items]) => ({ label, items }));
}

/** Providers of an asset: the components whose dependencies entry provides it. */
export function providersOf(model: Model, node: Node): Node[] {
  return (model.incoming.get(node.key) ?? [])
    .filter((l) => l.rel === 'provides')
    .map((l) => model.nodes.get(l.from))
    .filter((n): n is Node => !!n);
}

/** Assets a component provides. */
export function providedBy(model: Model, node: Node): Node[] {
  return (model.outgoing.get(node.key) ?? [])
    .filter((l) => l.rel === 'provides' && l.to)
    .map((l) => model.nodes.get(l.to!))
    .filter((n): n is Node => !!n?.asset);
}
