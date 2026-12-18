import { mainLocation } from './evidence';
import type { Model, Node } from './types';

/**
 * What tells an asset apart from others of the same name. A name is never an
 * identifier: 14 of our assets are named SHA-256. The description says it
 * best; without one, the fields that differ between same-named assets do.
 */
export function qualifiers(model: Model): Map<string, string> {
  const out = new Map<string, string>();
  const byName = new Map<string, Node[]>();
  for (const a of model.assets) {
    const k = a.name.toLowerCase();
    const l = byName.get(k);
    if (l) l.push(a);
    else byName.set(k, [a]);
  }
  for (const group of byName.values()) {
    const attrs = group.map(attributes);
    const keys = new Set(attrs.flatMap((a) => Object.keys(a)));
    const differing = group.length > 1 ? [...keys].filter((k) => new Set(attrs.map((a) => a[k] ?? '')).size > 1) : [...keys];
    group.forEach((a, i) => {
      if (a.description) {
        out.set(a.key, a.description);
        return;
      }
      const bits = differing
        .map((k) => attrs[i][k])
        .filter(Boolean)
        .slice(0, 3);
      if (group.length > 1 || bits.length === 0) {
        const loc = mainLocation(a);
        if (loc && (group.length > 1 || bits.length === 0)) bits.push(`in ${loc}`);
      }
      if (bits.length) out.set(a.key, bits.join(' · '));
    });
  }
  return out;
}

function attributes(n: Node): Record<string, string> {
  const a = n.asset!;
  const r: Record<string, string> = {};
  const al = a.algorithm;
  if (al) {
    if (al.curve) r.curve = al.curve.replace(/^[a-z]+\//, '');
    if (al.parameterSet) r.parameterSet = al.parameterSet;
    if (al.mode) r.mode = al.mode.toUpperCase();
    if (al.padding) r.padding = al.padding;
    if (al.functions.length) r.functions = al.functions.join(', ');
  }
  const m = a.material;
  if (m) {
    if (m.type) r.type = m.type;
    if (m.size) r.size = `${m.size} bits`;
    if (m.format) r.format = m.format;
  }
  const c = a.certificate;
  if (c) {
    if (c.subjectName) r.subject = c.subjectName;
    if (c.notValidAfter) r.until = `valid until ${c.notValidAfter.slice(0, 10)}`;
  }
  const p = a.protocol;
  if (p) {
    if (p.type) r.ptype = p.type.toUpperCase();
    if (p.version) r.version = `version ${p.version}`;
  }
  return r;
}
