import type { Model, Node, PostureKey } from '../model/types';
import { POSTURE_ORDER } from '../model/types';
import { classifyAlgorithm, SEVERITY, SP131A, SP57, type PostureResult, type Stated } from './classify';
import { familyClass, ffcStrength, nameClass } from './table';

export type { PostureResult, Stated } from './classify';

/** Today's local calendar day as YYYY-MM-DD (never toISOString, which is UTC). */
export function localDay(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Postures of every asset of a model, evaluated at a reference date.
 * Algorithms are classified from their own fields; keys, certificates and
 * protocols inherit the worst posture of what they are for or use. `stated`
 * gives what the CBOM itself states about an algorithm (Stage 2), if anything.
 */
export function computePostures(
  model: Model,
  refDate: string = localDay(),
  stated?: (node: Node) => Stated | undefined,
): Map<string, PostureResult> {
  const out = new Map<string, PostureResult>();
  const busy = new Set<string>();

  function of(key: string): PostureResult | undefined {
    const done = out.get(key);
    if (done) return done;
    if (busy.has(key)) return undefined; // a cycle: this path adds nothing
    const node = model.nodes.get(key);
    if (!node?.asset) return undefined;
    busy.add(key);
    const r = compute(node);
    busy.delete(key);
    out.set(key, r);
    return r;
  }

  function compute(node: Node): PostureResult {
    const t = node.asset!.assetType;
    if (t === 'algorithm') return classifyAlgorithm(node, model, refDate, stated?.(node));
    const outs = model.outgoing.get(node.key) ?? [];
    const pick = (rels: string[]) => outs.filter((l) => rels.includes(l.rel) && l.to && model.nodes.get(l.to)?.asset).map((l) => l.to!);
    let keys: string[] = [];
    let what = '';
    if (t === 'related-crypto-material') {
      keys = pick(['key-for']);
      what = isKey(node) ? 'the algorithms it is a key for' : 'the algorithms it is made with';
      if (!keys.length) {
        keys = pick(['related']);
        what = 'the assets it relates to';
      }
    } else if (t === 'certificate') {
      keys = pick(['signed-with', 'certifies-key']);
      what = 'its signature algorithm and key';
      if (!keys.length) {
        keys = pick(['issued-by', 'related']);
        what = 'the certificates it relates to';
      }
    } else if (t === 'protocol') {
      keys = pick(['uses', 'related']);
      what = 'what it uses';
    }

    const parts: PostureResult['parts'] = [];
    const seen = new Set<string>();
    for (const k of keys) {
      if (seen.has(k)) continue;
      seen.add(k);
      const r = of(k);
      if (r) parts.push({ key: k, label: model.nodes.get(k)!.name, p: r.p });
    }
    if (t === 'protocol') {
      let publicKeyPart = keys.some((k) => isPublicKey(model.nodes.get(k)!));
      for (const s of protocolStrings(node, model)) {
        const cls = nameClass(s.text);
        const p: PostureKey | undefined = cls ? postureOfClass(cls) : undefined;
        if (p) parts.push({ label: `${s.text} (${s.field})`, p });
        if (cls && (cls.k === 'pk' || cls.k === 'pq' || cls.k === 'hybrid')) publicKeyPart = true;
      }
      // A handshake protocol always establishes keys. When the CBOM doesn't say
      // how (TLS 1.3 cipher suites don't name the key exchange), the protocol
      // can't be called safe: missing data is never safe.
      const handshake = ['tls', 'dtls', 'quic', 'ssh', 'ipsec', 'ike'].includes(node.asset!.protocol?.type ?? '');
      if (parts.length && handshake && !publicKeyPart) {
        parts.push({ label: 'key exchange (not stated)', p: 'unknown' });
      }
    }

    if (!parts.length) {
      // Nothing linked: try the name, as a last resort.
      const cls = nameClass(node.name);
      if (cls && cls.k !== 'unrated') {
        const p = postureOfClass(cls);
        if (p) {
          return {
            p,
            how: 'derived',
            ident: `${cls.name}, from its name`,
            why: `The CBOM links it to no algorithm; its name identifies ${cls.name}.`,
            sources: [],
            notes: [],
            parts: [],
          };
        }
      }
      const dangling = outs.some((l) => !l.to);
      const none = dangling
        ? 'Its references point to bom-refs that nothing in the document has, so there is nothing to assess.'
        : t === 'protocol'
          ? 'The CBOM states no algorithms, keys or cipher suites for this protocol.'
          : t === 'certificate'
            ? 'The CBOM links this certificate to no signature algorithm, key or other certificate.'
            : t === 'related-crypto-material'
              ? 'The CBOM links this material to no algorithm.'
              : 'The asset type is not stated, so the viewer cannot tell what to assess.';
      return { p: 'unknown', how: 'inherited', why: none, sources: [], notes: [], parts: [] };
    }

    const worst = parts.reduce((w, x) => (SEVERITY[x.p] > SEVERITY[w] ? x.p : w), parts[0].p);
    const top = parts.filter((x) => x.p === worst);
    const first = top[0].key ? out.get(top[0].key) : undefined;
    const names = top.map((x) => x.label);
    const result: PostureResult = {
      p: worst,
      how: 'inherited',
      why: `Takes the worst posture of ${what}: ${listWords(names)}.`,
      nist: first?.nist,
      sources: first?.sources ?? [],
      notes: [],
      parts,
    };

    // A key's own size can make it weaker than its algorithm says.
    const size = node.asset!.material?.size;
    if (t === 'related-crypto-material' && size && worst === 'vulnerable') {
      const rsaLike = top.some((x) => {
        const n = x.key ? model.nodes.get(x.key) : undefined;
        const c = n ? (familyClass(n.asset?.algorithm?.family) ?? nameClass(n.name)) : undefined;
        return c?.k === 'pk' && (c.kind === 'RSA' || c.kind === 'FFC');
      });
      if (rsaLike) {
        const bits = ffcStrength(size);
        if (bits < 112) {
          result.p = 'disallowed';
          result.why = `A ${size}-bit key: ${bits} bits of classical security, below the 112 bits SP 800-131A requires.`;
          result.nist = 'Disallowed';
          result.sources = [SP131A, SP57];
          result.strength = { bits, from: `its stated size, ${size} bits` };
        }
      }
    }
    return result;
  }

  for (const a of model.assets) of(a.key);
  return out;
}

function isKey(n: Node) {
  const t = n.asset?.material?.type ?? '';
  return /key/.test(t);
}

/** Whether an asset is public-key cryptography: what a protocol's key exchange or authentication is made of. */
function isPublicKey(n: Node): boolean {
  const a = n.asset;
  if (!a) return false;
  if (a.assetType === 'certificate') return true;
  if (a.assetType === 'related-crypto-material') return a.material?.type === 'public-key' || a.material?.type === 'private-key';
  if (a.assetType === 'algorithm') {
    const prim = a.algorithm?.primitive;
    if (prim && ['key-agree', 'kem', 'pke', 'signature', 'combiner'].includes(prim)) return true;
    const cls = familyClass(a.algorithm?.family) ?? nameClass(n.name);
    return cls?.k === 'pk' || cls?.k === 'pq' || cls?.k === 'hybrid';
  }
  return false;
}

function listWords(names: string[]): string {
  const uniq = [...new Set(names)];
  if (uniq.length <= 3) return uniq.join(', ');
  return `${uniq.slice(0, 3).join(', ')} and ${uniq.length - 3} more`;
}

/** Strings a protocol states besides references: cipher suite names, TLS groups and signature schemes, IKEv2 transforms. */
function protocolStrings(node: Node, model: Model): { text: string; field: string }[] {
  const p = node.asset?.protocol;
  if (!p) return [];
  const out: { text: string; field: string }[] = [];
  for (const cs of p.cipherSuites) {
    const linked = cs.algorithms.some((r) => model.byRef.has(r));
    if (cs.name && !linked) out.push({ text: cs.name, field: 'cipher suite' });
    for (const g of cs.tlsGroups) out.push({ text: g, field: 'TLS group' });
    for (const s of cs.tlsSignatureSchemes) out.push({ text: s, field: 'TLS signature scheme' });
  }
  for (const t of p.ikev2) if (!t.ref && t.transform !== 'esn') out.push({ text: t.text, field: `IKEv2 ${t.transform}` });
  const seen = new Set<string>();
  return out.filter((x) => (seen.has(x.text + x.field) ? false : (seen.add(x.text + x.field), true)));
}

/** The posture a class gives with no parameters known (for names in protocols and unlinked assets). */
function postureOfClass(cls: ReturnType<typeof nameClass>): PostureKey | undefined {
  switch (cls?.k) {
    case 'pq':
    case 'sym':
      return 'safe';
    case 'hybrid':
      return 'hybrid';
    case 'pk':
      return 'vulnerable';
    case 'weak':
      return 'disallowed';
    case 'unrated':
      return 'unknown';
  }
  return undefined;
}

export function countByPosture(keys: Iterable<string>, postures: Map<string, PostureResult>): Record<PostureKey, number> {
  const c = Object.fromEntries(POSTURE_ORDER.map((p) => [p, 0])) as Record<PostureKey, number>;
  for (const k of keys) {
    const p = postures.get(k)?.p;
    if (p) c[p]++;
  }
  return c;
}
