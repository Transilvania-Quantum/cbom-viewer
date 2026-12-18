import type { Model, Node, PostureKey } from '../model/types';
import { curveStrength, familyClass, ffcStrength, nameClass, oidClass, type AlgClass } from './table';

/**
 * Quantum posture: the one security claim the viewer makes. It follows the
 * TQ visual system's scale and NIST's published decisions, and every result
 * carries its reason, so a reader can check it (docs/posture.md).
 */
export interface PostureResult {
  p: PostureKey;
  /**
   * derived: from the asset's own fields; inherited: from what it uses or is
   * for; stated: from the CBOM's own statement, where TQ's table decides nothing.
   */
  how: 'derived' | 'inherited' | 'stated';
  /** What the algorithm was identified as, and from which field. */
  ident?: string;
  /** One or two sentences: why this posture. */
  why: string;
  /** NIST's status, in plain words. */
  nist?: string;
  /** The publications the verdict rests on. */
  sources: string[];
  /** Data-quality notes: contradictions, missing parameters. */
  notes: string[];
  /** For inherited postures: each part and its posture. */
  parts: { key?: string; label: string; p: PostureKey }[];
  /** Classical security strength used, and where it came from. */
  strength?: { bits: number; from: string };
}

export const SEVERITY: Record<PostureKey, number> = { safe: 0, hybrid: 1, unknown: 2, vulnerable: 3, disallowed: 4 };

export const IR8547 = 'NIST IR 8547';
export const SP131A = 'NIST SP 800-131A Rev. 2';
export const SP57 = 'NIST SP 800-57 Part 1 Rev. 5';

/** Dates after which NIST's transition changes a posture. Compared as YYYY-MM-DD strings. */
export const LAST_DAY_112 = '2030-12-31';
export const LAST_DAY_VULNERABLE = '2035-12-31';

/** The hard problem each kind of classical public-key cryptography rests on. Shor's algorithm solves all of them. */
const PROBLEM: Record<string, string> = {
  RSA: 'integer factorisation',
  FFC: 'finite-field discrete logarithms',
  EC: 'elliptic-curve discrete logarithms',
  pairing: 'discrete logarithms on pairing-friendly curves',
  PAKE: 'Diffie-Hellman discrete logarithms',
  other: 'a problem Shor\'s algorithm solves',
};

function upperName(n: Node) {
  return n.name.toUpperCase();
}

/** Key size in bits for RSA and finite-field algorithms, from the name, the parameter set, or keys made for it. */
function keyBits(node: Node, model: Model): { bits: number; from: string } | undefined {
  const name = upperName(node);
  const m =
    /(?:RSA|DSA|DH|ELGAMAL|FFDHE?|MODP)[^0-9]{0,3}(\d{3,5})(?!\d)/.exec(name) ?? /(?:^|[-_ ])(\d{4,5})(?:$|[-_ ])/.exec(name);
  if (m) return { bits: Number(m[1]), from: 'its name' };
  const ps = node.asset?.algorithm?.parameterSet;
  if (ps && /^\d{3,5}$/.test(ps)) {
    const isHash = new RegExp(`SHA-?${ps}|SHA3-?${ps}`).test(name);
    if (!isHash && Number(ps) >= 512) return { bits: Number(ps), from: 'parameterSetIdentifier' };
  }
  const sizes = (model.incoming.get(node.key) ?? [])
    .filter((l) => l.rel === 'key-for')
    .map((l) => model.nodes.get(l.from)?.asset?.material?.size)
    .filter((s): s is number => typeof s === 'number' && s >= 256);
  if (sizes.length) return { bits: Math.min(...sizes), from: 'the size of its keys' };
  return undefined;
}

function curveOf(node: Node): { curve: string; from: string } | undefined {
  const c = node.asset?.algorithm?.curve;
  if (c) return { curve: c, from: node.asset?.algorithm?.curveField ?? 'ellipticCurve' };
  const m = /(P-?\d{3}|SECP\d{3}[RK]\d|PRIME\d{3}V\d|BRAINPOOLP\d{3}[RT]\d|25519|448)/.exec(upperName(node));
  return m ? { curve: m[1], from: 'its name' } : undefined;
}

function symBits(cls: Extract<AlgClass, { k: 'sym' }>, node: Node): number | undefined {
  const name = upperName(node).replace(/[^A-Z0-9/]+/g, '-');
  const ps = node.asset?.algorithm?.parameterSet;
  if (cls.name === 'AES') {
    const m = /AES-?(128|192|256)/.exec(name) ?? (ps && /^(128|192|256)$/.exec(ps));
    return m ? Number(m[1]) : 128;
  }
  if (cls.name === 'SHA-2') {
    const m = /SHA-?512-?\/?(224|256)|SHA-?(224|256|384|512)/.exec(name);
    if (m) return Number(m[1] ?? m[2]) / 2;
    return undefined;
  }
  if (cls.name === 'SHA-3') {
    const m = /SHA3-?(224|256|384|512)/.exec(name);
    return m ? Number(m[1]) / 2 : undefined;
  }
  if (cls.name === 'RIPEMD') {
    const m = /RIPEMD-?(128|160|256|320)/.exec(name);
    return m ? Number(m[1]) / 2 : 80;
  }
  return cls.bits;
}

const PK_PRIMITIVES = new Set(['signature', 'pke', 'key-agree', 'kem', 'other', 'unknown']);

interface Ident {
  cls: AlgClass;
  from: string;
}

function identify(node: Node, model: Model, notes: string[]): Ident | undefined {
  const f = node.asset?.algorithm;
  const byName = nameClass(node.name);
  if (byName?.k === 'hybrid') return { cls: byName, from: 'its name' };
  const fam = familyClass(f?.family);
  if (f?.family && !fam) notes.push(`The algorithmFamily “${f.family}” is not in TQ's table.`);
  if (fam) return { cls: fam, from: 'algorithmFamily' };
  const byOid = oidClass(node.asset?.oid);
  if (byOid) return { cls: byOid, from: 'its OID' };
  if (byName) return { cls: byName, from: 'its name' };
  const curve = f?.curve;
  if (curve && (!f?.primitive || PK_PRIMITIVES.has(f.primitive))) {
    return { cls: { k: 'pk', kind: 'EC', name: 'elliptic-curve cryptography' }, from: `its elliptic curve (${curve})` };
  }
  void model;
  return undefined;
}

/** Post-quantum part of a combiner: from what it depends on or relates to. */
function combinerPart(node: Node, model: Model): string | undefined {
  for (const l of model.outgoing.get(node.key) ?? []) {
    const t = l.to ? model.nodes.get(l.to) : undefined;
    if (!t?.asset?.algorithm) continue;
    const fam = familyClass(t.asset.algorithm.family) ?? nameClass(t.name);
    if (fam?.k === 'pq') return t.name;
  }
  const own = nameClass(node.name);
  return own?.k === 'pq' ? own.name : undefined;
}

/**
 * What the CBOM itself states about an algorithm's strength, in properties of
 * its producer (Stage 2: tq:cbom:levels:*). Read only to fill a gap the table
 * leaves, and to note where the two disagree.
 */
export interface Stated {
  /** The CBOM states that Shor's algorithm breaks it. */
  shor?: boolean;
  /** The CBOM's reason for that, if it gives one. */
  note?: string;
  /** The property, as written: "tq:cbom:levels:shor". */
  field: string;
}

export function classifyAlgorithm(node: Node, model: Model, refDate: string, stated?: Stated): PostureResult {
  const r = classifyByTable(node, model, refDate);
  if (!stated?.shor) return r;
  if (r.p === 'unknown') {
    // The table decides nothing; the CBOM states, with its sources, that Shor's algorithm breaks it.
    const what = `TQ's table does not rate “${node.name}”; the CBOM states that Shor's algorithm breaks it (${stated.field})`;
    const after = refDate > LAST_DAY_VULNERABLE;
    return {
      ...r,
      p: after ? 'disallowed' : 'vulnerable',
      how: 'stated',
      why: after ? `${what}, and NIST disallows quantum-vulnerable algorithms after 2035.` : `${what}.`,
      nist: after ? 'Disallowed after 2035' : 'Not identified by TQ’s table',
      sources: after ? [IR8547] : [],
    };
  }
  if (r.p === 'safe') {
    r.notes.push(`The CBOM states that Shor's algorithm breaks it (${stated.field}), but TQ's table identifies ${r.ident ?? 'it'} as Quantum-safe. The table wins.`);
  }
  return r;
}

function classifyByTable(node: Node, model: Model, refDate: string): PostureResult {
  const notes: string[] = [];
  const f = node.asset?.algorithm;
  const q = f?.quantumLevel;
  let ident = identify(node, model, notes);

  if (f?.primitive === 'combiner' && ident?.cls.k !== 'hybrid') {
    const part = combinerPart(node, model);
    if (part) ident = { cls: { k: 'hybrid', name: 'combiner', pq: part }, from: 'primitive combiner and what it combines' };
  }

  const base = (p: PostureKey, why: string, extra: Partial<PostureResult> = {}): PostureResult => {
    const r: PostureResult = {
      p,
      how: 'derived',
      ident: ident ? `${ident.cls.name}, from ${ident.from}` : undefined,
      why,
      sources: [],
      notes,
      parts: [],
      ...extra,
    };
    contradictions(r, ident?.cls, q);
    return r;
  };

  if (!ident) {
    if (f?.primitive === 'combiner') {
      return base('unknown', 'A combiner, but the CBOM names no post-quantum algorithm it combines.');
    }
    const stated = [
      f?.classicalLevel !== undefined ? `classical level ${f.classicalLevel}` : '',
      q !== undefined ? `NIST quantum level ${q}` : '',
    ].filter(Boolean);
    const what = f?.primitive && !['other', 'unknown'].includes(f.primitive) ? ` (primitive ${f.primitive})` : '';
    let why = `TQ's table does not identify “${node.name}”${what}.`;
    if (f?.primitive === 'drbg') why = `A random number generator TQ's table does not identify; NIST rates only its own DRBGs (SP 800-90A).`;
    if (stated.length) why += ` The CBOM states ${stated.join(' and ')}, but posture is never taken from a level alone.`;
    return base('unknown', why);
  }

  const cls = ident.cls;

  // 1. Hybrids, judged on their post-quantum part.
  if (cls.k === 'hybrid') {
    return base('hybrid', `Combines ${cls.pq} with a classical algorithm; judged on its post-quantum part, ${cls.pq}.`, {
      nist: `Post-quantum part: ${cls.pq}`,
      sources: [IR8547],
    });
  }

  // 2. Broken or too weak, whatever else is true.
  if (cls.k === 'weak') {
    return base('disallowed', cls.why, { nist: 'Disallowed', sources: [SP131A] });
  }

  let strength: PostureResult['strength'];
  if (f?.classicalLevel !== undefined) strength = { bits: f.classicalLevel, from: 'the stated classicalSecurityLevel' };
  else if (cls.k === 'pk') {
    if (cls.kind === 'EC') {
      const c = curveOf(node);
      const bits = c ? curveStrength(c.curve) : undefined;
      if (c && bits !== undefined) strength = { bits, from: `its curve, from ${c.from}` };
    } else if (cls.kind === 'RSA' || cls.kind === 'FFC') {
      const k = keyBits(node, model);
      if (k) strength = { bits: ffcStrength(k.bits), from: `a ${k.bits}-bit key, from ${k.from}` };
    }
  } else if (cls.k === 'sym') {
    const bits = symBits(cls, node);
    if (bits !== undefined) strength = { bits, from: cls.name === 'SHA-2' || cls.name === 'SHA-3' || cls.name === 'RIPEMD' ? 'its digest size (collision resistance)' : 'its key size' };
  }

  if (strength && strength.bits < 112) {
    return base('disallowed', `${strength.bits} bits of classical security, from ${strength.from}: below the 112 bits SP 800-131A requires.`, {
      nist: 'Disallowed',
      sources: [SP131A, SP57],
      strength,
    });
  }
  if (strength && strength.bits < 128 && refDate > LAST_DAY_112 && cls.k !== 'pq') {
    return base('disallowed', `${strength.bits} bits of classical security, from ${strength.from}: SP 800-131A disallows 112-bit security after 2030.`, {
      nist: 'Disallowed after 2030',
      sources: [SP131A, SP57],
      strength,
    });
  }

  // 3. Classical public key: Shor's algorithm.
  if (cls.k === 'pk') {
    if (!strength) {
      const min = cls.kind === 'EC' ? '224-bit curves' : cls.kind === 'RSA' || cls.kind === 'FFC' ? '2048-bit keys' : undefined;
      if (min) notes.push(`Key size not stated: below ${min} it would also be Disallowed.`);
    }
    const who = cls.name === 'elliptic-curve cryptography' ? 'Elliptic-curve cryptography' : cls.name;
    const what = `${who} rests on ${PROBLEM[cls.kind]}, which Shor's algorithm solves`;
    if (refDate > LAST_DAY_VULNERABLE) {
      return base('disallowed', `${what}; NIST disallows quantum-vulnerable algorithms after 2035.`, {
        nist: 'Disallowed after 2035',
        sources: [IR8547],
        strength,
      });
    }
    return base('vulnerable', `${what}: broken at any key size.`, {
      nist: 'Deprecated after 2030, disallowed after 2035',
      sources: [IR8547],
      strength,
    });
  }

  // 4. Post-quantum, approved symmetric and hash.
  if (cls.k === 'pq') {
    const std = cls.std ? ` (${cls.std})` : '';
    return base('safe', `${cls.name} is a post-quantum algorithm${std}.`, {
      nist: cls.std && /^(FIPS|NIST)/.test(cls.std) ? `Approved: ${cls.std}` : cls.std ? cls.std[0].toUpperCase() + cls.std.slice(1) : 'Not a NIST standard',
      sources: cls.std && /^(FIPS|NIST)/.test(cls.std) ? [cls.std] : [],
      strength,
    });
  }
  if (cls.k === 'sym') {
    if (f?.primitive === 'drbg' && !cls.approved) {
      return base('unknown', `A random number generator built on ${cls.name}; NIST rates only its own DRBGs (SP 800-90A).`, { strength });
    }
    if (cls.approved) {
      return base('safe', `${cls.name} is a symmetric or hash algorithm that NIST keeps approved${cls.std ? ` (${cls.std})` : ''}; Grover's algorithm does not change that.`, {
        nist: cls.std ? `Approved: ${cls.std}` : 'Approved',
        sources: cls.std ? [cls.std, IR8547] : [IR8547],
        strength,
      });
    }
    return base('safe', `${cls.name} is a symmetric or hash algorithm: Grover's algorithm only halves its effective key length. It is not a NIST standard.`, {
      nist: 'Not a NIST standard',
      sources: [IR8547],
      strength,
    });
  }
  // unrated
  return base('unknown', cls.why);
}

function contradictions(r: PostureResult, cls: AlgClass | undefined, q: number | undefined) {
  if (q === undefined || !cls) return;
  if ((r.p === 'vulnerable' || (r.p === 'disallowed' && cls.k === 'pk')) && q >= 1) {
    r.notes.push(`The CBOM states NIST quantum level ${q}, but ${cls.name} is broken by Shor's algorithm. The table wins.`);
  } else if ((r.p === 'safe' || r.p === 'hybrid') && q === 0) {
    r.notes.push(`The CBOM states NIST quantum level 0, which contradicts ${r.p === 'hybrid' ? 'its post-quantum part' : cls.name}. The table wins.`);
  }
}
