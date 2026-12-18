/**
 * Transilvania Quantum's own properties (Stage 2). CycloneDX lets a producer
 * add `{name, value}` properties under its namespace; cbom-tools writes ours
 * under `tq:cbom:` (or `internal:cbom:` when a project sets no namespace).
 * This reads them into typed facts. A property this file doesn't know stays
 * in the raw list, so nothing in the document is hidden.
 *
 * docs/tq-properties.md describes each property and what the viewer does with it.
 */
import type { Model, Node, Property } from './types';

/** The prefixes our properties carry. The first that the document uses is read. */
export const TQ_PREFIXES = ['tq:cbom:', 'internal:cbom:'] as const;

/** How an asset is known (tq:cbom:basis), strongest first. */
export const BASIS_ORDER = ['measured', 'observed', 'inferred'] as const;
export const BASIS_WORDS: Record<string, string> = {
  measured: 'seen in a run of the release',
  observed: 'reported by the signed release',
  inferred: 'from the code and binaries only',
};

export interface LevelSource {
  text: string;
  url?: string;
}

export interface Weakness {
  id: string;
  text: string;
  /** CWE identifiers named at the end of the text, e.g. CWE-328. */
  cwe: string[];
  ptr: string;
}

/** What our properties say about one component: an asset, a library, the system. */
export interface TqFacts {
  category?: string;
  basis?: string;
  /** The builds that contain it; undefined when not stated. */
  builds?: string[];
  /** The builds whose own binaries or runs show it (builds:shown); [] for "none". */
  shown?: string[];
  /** levels:shor: Shor's algorithm breaks it. */
  shor?: boolean;
  sources: LevelSource[];
  /** levels:note: why the levels are what they are. */
  note?: string;
  /** levels:unrated: why no standard rates it. */
  unrated?: string;
  weaknesses: Weakness[];
  /** catch-all-hits: catch-all findings counted toward it, not listed. */
  catchAll?: number;
  /** evidence:outside-source (1.6 copies): occurrences this copy leaves out. */
  outsideSource?: string;
  /** Pointers of the properties read here; the raw list leaves them out. */
  read: Set<string>;
}

export interface Artifact {
  name: string;
  hash?: string;
}

export interface Pattern {
  glob: string;
  why?: string;
}

export interface Run {
  build: string;
  fields: [string, string][];
}

export interface ChecklistEntry {
  category: string;
  answer?: string;
  /** The answer is "none, because …": nothing of this kind was found. */
  none?: boolean;
  /** What isn't covered yet. */
  later?: string;
}

/** What our properties on the metadata say about the analysis. */
export interface TqDocument {
  /** Every build the analysis covers, in the document's order. */
  builds: string[];
  /** A per-build CBOM: which build, and what it is (arch, os, signing…). */
  build?: { id: string; fields: [string, string][] };
  /** The analyses that ran: code, binaries, release, runtime. */
  surfaces: string[];
  code: { inScope?: number; scanned?: number; include: Pattern[]; exclude: Pattern[] };
  release: Artifact[];
  binaries: Artifact[];
  runs: Run[];
  notRun: { build: string; why: string }[];
  checklist: ChecklistEntry[];
  unused: { what: string; text: string }[];
  sourceCommit?: string;
  read: Set<string>;
}

export interface Tq {
  /** The prefix the document uses, e.g. "tq:cbom:". */
  prefix: string;
  doc: TqDocument;
  /** By node key; only nodes with at least one of our properties. */
  nodes: Map<string, TqFacts>;
  /** Container images of the tools that ran, by tool bom-ref. */
  images: Map<string, string>;
  /** Categories in the checklist's order, then any others the assets use. */
  categories: string[];
}

function detectPrefix(model: Model): string | undefined {
  const count = new Map<string, number>();
  const see = (props: Property[] | undefined) => {
    for (const p of props ?? []) {
      for (const pre of TQ_PREFIXES) if (p.name.startsWith(pre)) count.set(pre, (count.get(pre) ?? 0) + 1);
    }
  };
  see(model.doc.properties);
  for (const n of model.nodes.values()) see(n.properties);
  let best: string | undefined;
  for (const pre of TQ_PREFIXES) if ((count.get(pre) ?? 0) > (best ? count.get(best)! : 0)) best = pre;
  return best;
}

/** Reads our properties, or returns undefined when the document has none. */
export function readTq(model: Model): Tq | undefined {
  const prefix = detectPrefix(model);
  if (!prefix) return undefined;
  const nodes = new Map<string, TqFacts>();
  for (const n of model.nodes.values()) {
    const f = readFacts(n.properties, prefix);
    if (f) nodes.set(n.key, f);
  }
  const images = new Map<string, string>();
  for (const t of model.doc.tools) {
    const img = t.properties?.find((p) => p.name === prefix + 'image');
    if (img) images.set(t.ref, img.value);
  }
  const doc = readDocument(model.doc.properties, prefix);
  const categories = doc.checklist.map((c) => c.category);
  const extra = new Set<string>();
  for (const f of nodes.values()) if (f.category && !categories.includes(f.category)) extra.add(f.category);
  categories.push(...[...extra].sort());
  return { prefix, doc, nodes, images, categories };
}

function list(v: string): string[] {
  const t = v.trim();
  if (!t || t === 'none') return [];
  return t
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

function int(v: string): number | undefined {
  return /^\s*\d+\s*$/.test(v) ? Number(v) : undefined;
}

function readFacts(props: Property[], prefix: string): TqFacts | undefined {
  const f: TqFacts = { sources: [], weaknesses: [], read: new Set() };
  let any = false;
  for (const p of props) {
    if (!p.name.startsWith(prefix)) continue;
    const name = p.name.slice(prefix.length);
    const v = p.value;
    let known = true;
    switch (name) {
      case 'category':
        f.category = v.trim();
        break;
      case 'basis':
        f.basis = v.trim();
        break;
      case 'builds':
        f.builds = list(v);
        break;
      case 'builds:shown':
        f.shown = list(v);
        break;
      case 'levels:shor':
        f.shor = v.trim() === 'true' ? true : v.trim() === 'false' ? false : undefined;
        break;
      case 'levels:sources':
        f.sources.push(...splitSources(v));
        break;
      case 'levels:note':
        f.note = v;
        break;
      case 'levels:unrated':
        f.unrated = v;
        break;
      case 'weakness':
        f.weaknesses.push({ ...parseWeakness(v), ptr: p.ptr });
        break;
      case 'catch-all-hits':
        f.catchAll = int(v);
        break;
      case 'evidence:outside-source':
        f.outsideSource = v;
        break;
      default:
        known = false;
    }
    if (known) {
      f.read.add(p.ptr);
      any = true;
    }
  }
  return any ? f : undefined;
}

/**
 * Level sources are one string: "Title, details, https://url; Title, …". A
 * title can itself contain "; ", so each source ends at its URL.
 */
export function splitSources(v: string): LevelSource[] {
  const out: LevelSource[] = [];
  const re = /(.+?)(https?:\/\/[^\s;]+)(?:;\s*|$)/g;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = re.exec(v))) {
    out.push({ text: m[1].trim().replace(/,\s*$/, ''), url: m[2] });
    last = re.lastIndex;
  }
  const rest = v.slice(last).trim();
  if (rest) for (const s of rest.split(/;\s+/)) if (s.trim()) out.push({ text: s.trim() });
  return out;
}

/** "id: explanation (CWE-328)" */
export function parseWeakness(v: string): Omit<Weakness, 'ptr'> {
  let text = v.trim();
  let id = '';
  const m = /^([A-Za-z0-9][\w.-]*):\s+([\s\S]*)$/.exec(text);
  if (m) {
    id = m[1];
    text = m[2];
  }
  const cwe: string[] = [];
  const c = /\s*\(((?:CWE-\d+)(?:\s*,\s*CWE-\d+)*)\)\s*$/.exec(text);
  if (c) {
    cwe.push(...c[1].split(',').map((x) => x.trim()));
    text = text.slice(0, c.index);
  }
  return { id, text, cwe };
}

/** "name sha256:hex" */
function parseArtifact(v: string): Artifact {
  const t = v.trim();
  const i = t.lastIndexOf(' ');
  if (i > 0 && /^[a-z0-9-]+:[0-9a-f]{16,}$/i.test(t.slice(i + 1))) return { name: t.slice(0, i), hash: t.slice(i + 1) };
  return { name: t };
}

/** "src/test/** (why)" */
function parsePattern(v: string): Pattern {
  const m = /^(\S+)(?:\s+\(([\s\S]*)\))?\s*$/.exec(v.trim());
  return m ? { glob: m[1], why: m[2] } : { glob: v.trim() };
}

/** "build: key=value; key=value" — values may hold ";" inside parentheses. */
export function parseRun(v: string): Run {
  const i = v.indexOf(': ');
  const build = i > 0 ? v.slice(0, i).trim() : '';
  const rest = i > 0 ? v.slice(i + 2) : v;
  const fields: [string, string][] = rest
    .split(/;\s+(?=[A-Za-z_][\w-]*=)/)
    .map((kv) => {
      const j = kv.indexOf('=');
      return j > 0 ? ([kv.slice(0, j).trim(), kv.slice(j + 1).trim()] as [string, string]) : (['', kv.trim()] as [string, string]);
    })
    .filter(([, x]) => x);
  return { build, fields };
}

function splitFirst(v: string): [string, string] {
  const i = v.indexOf(': ');
  return i > 0 ? [v.slice(0, i).trim(), v.slice(i + 2).trim()] : ['', v.trim()];
}

function readDocument(props: Property[], prefix: string): TqDocument {
  const d: TqDocument = {
    builds: [],
    surfaces: [],
    code: { include: [], exclude: [] },
    release: [],
    binaries: [],
    runs: [],
    notRun: [],
    checklist: [],
    unused: [],
    read: new Set(),
  };
  const check = (cat: string) => {
    let e = d.checklist.find((c) => c.category === cat);
    if (!e) d.checklist.push((e = { category: cat }));
    return e;
  };
  const buildFields: [string, string][] = [];
  let buildId: string | undefined;
  for (const p of props) {
    if (!p.name.startsWith(prefix)) continue;
    const name = p.name.slice(prefix.length);
    const v = p.value;
    let known = true;
    if (name === 'builds') d.builds = list(v);
    else if (name === 'surface') d.surfaces.push(v.trim());
    else if (name === 'code:files-in-scope') d.code.inScope = int(v);
    else if (name === 'code:files-scanned') d.code.scanned = int(v);
    else if (name === 'scope:code:include') d.code.include.push(parsePattern(v));
    else if (name === 'scope:code:exclude') d.code.exclude.push(parsePattern(v));
    else if (name === 'release:artifact') d.release.push(parseArtifact(v));
    else if (name === 'binaries:artifact') d.binaries.push(parseArtifact(v));
    else if (name === 'runtime:run') d.runs.push(parseRun(v));
    else if (name === 'runtime:not-run') {
      const [build, why] = splitFirst(v);
      d.notRun.push({ build, why });
    } else if (name === 'unused') {
      const [what, text] = splitFirst(v);
      d.unused.push({ what, text });
    } else if (name === 'source-commit') d.sourceCommit = v.trim();
    else if (name === 'build') buildId = v.trim();
    else if (name.startsWith('build:')) buildFields.push([name.slice(6), v.trim()]);
    else if (name.startsWith('checklist:')) {
      const rest = name.slice('checklist:'.length);
      if (rest.endsWith(':later')) check(rest.slice(0, -':later'.length)).later = v;
      else {
        const e = check(rest);
        const none = /^none,\s*because\s+/i.exec(v);
        if (none) {
          e.none = true;
          const r = v.slice(none[0].length);
          e.answer = r.charAt(0).toUpperCase() + r.slice(1);
        } else e.answer = v;
      }
    } else known = false;
    if (known) d.read.add(p.ptr);
  }
  if (buildId) d.build = { id: buildId, fields: buildFields };
  return d;
}

/** A category id in words: "p2p-transport" → "P2P transport". */
export function categoryLabel(id: string): string {
  const UPPER: Record<string, string> = {
    p2p: 'P2P',
    tls: 'TLS',
    ssh: 'SSH',
    rng: 'RNG',
    pgp: 'PGP',
    rpc: 'RPC',
    api: 'API',
    pki: 'PKI',
    hsm: 'HSM',
    kms: 'KMS',
    vpn: 'VPN',
    os: 'OS',
    iot: 'IoT',
  };
  const words = id.split(/[-_\s]+/).filter(Boolean);
  return words
    .map((w, i) => UPPER[w.toLowerCase()] ?? (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** A piece of text, or an id it names: a bom-ref the document has, or a category. */
export type Segment = string | { ref: string; key: string } | { ref: string; category: string };
export type Target = { key: string } | { category: string };

/**
 * Splits a checklist answer so that the ids it names in parentheses,
 * "(ecdsa-verify)" or "(sha256-x86-sse4, sha256-x86-avx2 and …)", can link
 * to their assets, or to a category: "(wallet-encryption)". Only exact,
 * case-sensitive matches inside parentheses.
 */
export function refSegments(text: string, resolve: (id: string) => Target | undefined): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  const push = (s: string) => {
    if (!s) return;
    const last = out[out.length - 1];
    if (typeof last === 'string') out[out.length - 1] = last + s;
    else out.push(s);
  };
  const paren = /\(([^()]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = paren.exec(text))) {
    const start = m.index + 1;
    const inner = m[1];
    const tok = /[A-Za-z0-9][A-Za-z0-9._:-]*[A-Za-z0-9]|[A-Za-z0-9]/g;
    let t: RegExpExecArray | null;
    while ((t = tok.exec(inner))) {
      const target = resolve(t[0]);
      if (!target) continue;
      push(text.slice(at, start + t.index));
      out.push({ ref: t[0], ...target });
      at = start + t.index + t[0].length;
    }
  }
  push(text.slice(at));
  return out;
}

/** Our facts on a node, if any. */
export function tqOf(tq: Tq | undefined, n: Node | string): TqFacts | undefined {
  if (!tq) return undefined;
  return tq.nodes.get(typeof n === 'string' ? n : n.key);
}
