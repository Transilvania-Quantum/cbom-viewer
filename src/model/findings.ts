/**
 * Stage 3: the findings files (findings/<surface>.json), what the tools
 * found before anyone decided anything, and what became of each finding.
 *
 * Two independent readings meet here. The CBOM cites findings as occurrences:
 * cbom-tools writes each as its path, line and "rule: key=value …", so a
 * finding is evidence for every component whose occurrences name it exactly.
 * The inventory's matchers claim findings by rule, path and parameters, as
 * cbom-tools' README defines them; the viewer applies them itself, to tell
 * the findings the CBOM leaves out apart (catch-all, not cryptography,
 * present but unused) and to list an asset's catch-all hits. The two must
 * agree, and the self-check says where they don't.
 */
import type { Inventory, InventoryEntry, Matcher } from './deliverables';
import type { Model, Node } from './types';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);

export interface Finding {
  /** Index in FindingsIndex.all. */
  i: number;
  surface: string;
  rule: string;
  /** `precise` or `catch-all`. */
  kind: string;
  category?: string;
  path: string;
  line?: number;
  endLine?: number;
  params: Obj;
  tool?: string;
}

export interface Tool {
  name: string;
  version?: string;
  image?: string;
}

export interface Executable {
  host?: string;
  path: string;
  format?: string;
  arch?: string;
  sha256?: string;
  size?: number;
  debugFile?: string;
  symbols?: number;
  imports?: number;
  libraries: string[];
}

export interface FindingsFile {
  path: string;
  surface: string;
  commit?: string;
  dirty?: boolean;
  toolsVersion?: string;
  tools: Tool[];
  rules: string[];
  files?: { inScope?: number; scanned?: number; notScanned: string[] };
  artifacts: { name: string; host?: string; sha256?: string }[];
  executables: Executable[];
  runs: Obj[];
  skipped: { host: string; why: string }[];
  /** Where its findings start in FindingsIndex.all, and how many. */
  start: number;
  count: number;
}

/** Reads a findings file into `into`; `keep` leaves out findings of other builds, for one build's CBOM. */
export function parseFindingsFile(json: unknown, path: string, start: number, into: Finding[], keep?: (params: Obj) => boolean): FindingsFile | string {
  if (!isObj(json)) return `${path} does not hold a findings object.`;
  if (!Array.isArray(json.findings)) return `${path} has no findings list.`;
  const surface = text(json.surface) ?? path.replace(/^.*\//, '').replace(/\.json$/i, '');
  const toolsIn = Array.isArray(json.tools) ? json.tools : isObj(json.tool) ? [json.tool] : [];
  const tools = toolsIn.filter(isObj).map((t) => ({ name: text(t.name) ?? 'tool', version: text(t.version), image: text(t.image) }));
  const filesIn = isObj(json.files) ? json.files : undefined;
  let count = 0;
  for (const f of json.findings) {
    if (!isObj(f) || typeof f.rule !== 'string' || typeof f.path !== 'string') continue;
    if (keep && !keep(isObj(f.params) ? f.params : {})) continue;
    into.push({
      i: start + count,
      surface,
      rule: f.rule,
      kind: text(f.kind) ?? 'precise',
      category: text(f.category),
      path: f.path,
      line: num(f.line),
      endLine: num(f.end_line),
      params: isObj(f.params) ? f.params : {},
      tool: text(f.tool),
    });
    count++;
  }
  return {
    path,
    surface,
    commit: text(json.commit),
    dirty: typeof json.dirty === 'boolean' ? json.dirty : undefined,
    toolsVersion: text(json.tools_version),
    tools,
    rules: Array.isArray(json.rules) ? json.rules.filter((r): r is string => typeof r === 'string') : [],
    files: filesIn
      ? {
          inScope: num(filesIn.in_scope),
          scanned: num(filesIn.scanned),
          notScanned: Array.isArray(filesIn.not_scanned) ? filesIn.not_scanned.filter((x): x is string => typeof x === 'string') : [],
        }
      : undefined,
    artifacts: (Array.isArray(json.artifacts) ? json.artifacts : [])
      .filter(isObj)
      .map((a) => ({ name: text(a.name) ?? '', host: text(a.host), sha256: text(a.sha256) }))
      .filter((a) => a.name),
    executables: (Array.isArray(json.executables) ? json.executables : [])
      .filter(isObj)
      .map((e) => ({
        host: text(e.host),
        path: text(e.path) ?? '',
        format: text(e.format),
        arch: text(e.arch),
        sha256: text(e.sha256),
        size: num(e.size),
        debugFile: text(e.debug_file),
        symbols: num(e.symbols),
        imports: num(e.imports),
        libraries: Array.isArray(e.libraries) ? e.libraries.filter((x): x is string => typeof x === 'string') : [],
      }))
      .filter((e) => e.path),
    runs: (Array.isArray(json.runs) ? json.runs : []).filter(isObj),
    skipped: (Array.isArray(json.skipped) ? json.skipped : [])
      .filter(isObj)
      .map((s) => ({ host: text(s.host) ?? '', why: text(s.why) ?? '' })),
    start,
    count,
  };
}

// ── How cbom-tools writes values ───────────────────────────────────────────

/** A value as Python's str() writes it, which is how cbom-tools puts parameters into text. */
export function pyStr(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v === null || v === undefined) return 'None';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  if (Array.isArray(v)) return `[${v.map((x) => (typeof x === 'string' ? `'${x}'` : pyStr(x))).join(', ')}]`;
  return JSON.stringify(v);
}

/** The occurrence cbom-tools writes for a finding: "rule: key=value key=value". */
export function contextOf(f: Pick<Finding, 'rule' | 'params'>): string {
  const params = Object.entries(f.params)
    .map(([k, v]) => `${k}=${pyStr(v)}`)
    .join(' ');
  return params ? `${f.rule}: ${params}` : f.rule;
}

const occKey = (location: string, line: number | undefined, context: string | undefined) => `${location}\u0000${line ?? ''}\u0000${context ?? ''}`;

/** The parameter a finding's build is in, for findings from released binaries and runs. */
export function hostOf(f: Finding): string | undefined {
  const h = f.params.host;
  return typeof h === 'string' && h ? h : undefined;
}

// ── Matchers ───────────────────────────────────────────────────────────────

/** A Python regular expression as JavaScript reads it, for re.fullmatch. */
export function pyRegex(pattern: string): RegExp {
  let p = pattern;
  let flags = '';
  const lead = /^\(\?([aiLmsux]+)\)/.exec(p);
  if (lead) {
    p = p.slice(lead[0].length);
    for (const c of lead[1]) if ('ims'.includes(c) && !flags.includes(c)) flags += c;
  }
  p = p
    .replace(/\(\?P<(\w+)>/g, '(?<$1>')
    .replace(/\(\?P=(\w+)\)/g, '\\k<$1>')
    .replace(/\\A/g, '^')
    .replace(/\\Z/g, '$');
  return new RegExp(`^(?:${p})$`, flags);
}

type Test = (f: Finding) => boolean;

/** cbom-tools' matches(): the same rule; a path that is the file or, ending in /, a folder above it; the same parameter values; a key ending in ~ is a regular expression the whole value must fit. */
export function compileMatcher(m: Matcher): Test {
  const tests: Test[] = [];
  for (const [key, want] of Object.entries(m)) {
    const regex = key.endsWith('~');
    const name = regex ? key.slice(0, -1) : key;
    const get = name === 'rule' || name === 'path' ? (f: Finding) => f[name] : (f: Finding) => f.params[name];
    if (regex) {
      let re: RegExp;
      try {
        re = pyRegex(want);
      } catch {
        return () => false;
      }
      tests.push((f) => {
        const v = get(f);
        return v !== undefined && v !== null && re.test(pyStr(v));
      });
    } else if (name === 'path') {
      tests.push((f) => f.path === want || (want.endsWith('/') && f.path.startsWith(want)));
    } else {
      tests.push((f) => get(f) === want);
    }
  }
  return (f) => tests.every((t) => t(f));
}

// ── What became of each finding ────────────────────────────────────────────

/**
 * What became of a finding: cited by the CBOM; a catch-all hit counted toward
 * a component; set aside by the inventory (not cryptography, or present but
 * unused); claimed for an asset this CBOM doesn't have (a build's CBOM lacks
 * the assets of other builds); or none of these.
 */
export type Fate = 'evidence' | 'catch-all' | 'false-positive' | 'unused' | 'elsewhere' | 'not-cited';
export const FATES: Fate[] = ['evidence', 'catch-all', 'false-positive', 'unused', 'elsewhere', 'not-cited'];

export interface SelfCheck {
  /** The CBOM's occurrences, and those that name no finding of the files. */
  occurrences: number;
  unmatched: { ref: string; location: string; line?: number; context?: string }[];
  /** Findings an asset's or library's matchers claim that the CBOM doesn't cite on it (catch-all aside, when counted), and the reverse. */
  claimedNotCited: { i: number; ref: string }[];
  citedNotClaimed: { i: number; ref: string }[];
  /** Assets whose catch-all hits differ from the count the CBOM states. */
  catchAll: { ref: string; stated: number; counted: number }[];
  /** Matchers whose regular expression the viewer could not read. */
  badPatterns: string[];
}

export interface FindingsIndex {
  files: FindingsFile[];
  all: Finding[];
  fate: Fate[];
  /** Keys of the components whose CBOM occurrences cite each finding. */
  citedBy: Map<number, string[]>;
  /** The inventory entries whose matchers claim each finding. */
  claimedBy: Map<number, InventoryEntry[]>;
  /** For each inventory entry, the findings its matchers claim. */
  claims: Map<InventoryEntry, number[]>;
  /** For each matcher, how many findings it claims. */
  matcherHits: Map<Matcher, number>;
  /** For each component key: findings cited as its evidence, and catch-all findings counted toward it. */
  byNode: Map<string, { cited: number[]; catchAll: number[] }>;
  /** Present when the inventory was read too. */
  check?: SelfCheck;
  /** How catch-all findings go into the CBOM: listed, or counted (scope.yaml's evidence.catch_all). */
  catchAllCounted: boolean;
}

export function indexFindings(
  files: FindingsFile[],
  all: Finding[],
  model: Model,
  inventory: Inventory | undefined,
  catchAllStated: (key: string) => number | undefined,
  catchAllMode?: string,
): FindingsIndex {
  // The CBOM's citations.
  const byKey = new Map<string, number[]>();
  for (const f of all) {
    const k = occKey(f.path, f.line, contextOf(f));
    const l = byKey.get(k);
    if (l) l.push(f.i);
    else byKey.set(k, [f.i]);
  }
  const citedBy = new Map<number, string[]>();
  const byNode = new Map<string, { cited: number[]; catchAll: number[] }>();
  const slot = (key: string) => {
    let s = byNode.get(key);
    if (!s) byNode.set(key, (s = { cited: [], catchAll: [] }));
    return s;
  };
  const nodes: Node[] = [...model.nodes.values()];
  let occurrences = 0;
  const unmatched: SelfCheck['unmatched'] = [];
  for (const n of nodes) {
    const seen = new Set<number>();
    for (const o of n.occurrences) {
      occurrences++;
      const hit = byKey.get(occKey(o.location, o.line, o.additionalContext));
      if (!hit) {
        unmatched.push({ ref: n.key, location: o.location, line: o.line, context: o.additionalContext });
        continue;
      }
      for (const i of hit) {
        if (seen.has(i)) continue;
        seen.add(i);
        slot(n.key).cited.push(i);
        const l = citedBy.get(i);
        if (l) l.push(n.key);
        else citedBy.set(i, [n.key]);
      }
    }
  }

  // The inventory's claims.
  const claimedBy = new Map<number, InventoryEntry[]>();
  const claims = new Map<InventoryEntry, number[]>();
  const matcherHits = new Map<Matcher, number>();
  const badPatterns: string[] = [];
  if (inventory) {
    const byRule = new Map<string, { entry: InventoryEntry; m: Matcher; test: Test }[]>();
    const anyRule: { entry: InventoryEntry; m: Matcher; test: Test }[] = [];
    for (const entry of [...inventory.assets, ...inventory.libraries, ...inventory.falsePositives, ...inventory.unused]) {
      claims.set(entry, []);
      for (const m of entry.matchers) {
        for (const [k, v] of Object.entries(m)) {
          if (!k.endsWith('~')) continue;
          try {
            pyRegex(v);
          } catch {
            badPatterns.push(`${entry.id ?? entry.kind + ' ' + entry.index}: ${k} ${v}`);
          }
        }
        matcherHits.set(m, 0);
        const c = { entry, m, test: compileMatcher(m) };
        if (typeof m.rule === 'string') {
          const l = byRule.get(m.rule);
          if (l) l.push(c);
          else byRule.set(m.rule, [c]);
        } else anyRule.push(c);
      }
    }
    for (const f of all) {
      const cands = byRule.get(f.rule);
      for (const c of cands ? (anyRule.length ? [...cands, ...anyRule] : cands) : anyRule) {
        if (!c.test(f)) continue;
        matcherHits.set(c.m, (matcherHits.get(c.m) ?? 0) + 1);
        const l = claimedBy.get(f.i);
        if (!l) claimedBy.set(f.i, [c.entry]);
        else if (!l.includes(c.entry)) l.push(c.entry);
        else continue;
        claims.get(c.entry)!.push(f.i);
      }
    }
  }

  const catchAllCounted = catchAllMode ? catchAllMode === 'count' : true;
  const keyOf = (id: string | undefined) => (id ? model.byRef.get(id) : undefined);
  const fate: Fate[] = all.map((f) => {
    if (citedBy.has(f.i)) return 'evidence';
    const by = claimedBy.get(f.i) ?? [];
    if (by.some((e) => e.kind === 'false-positive')) return 'false-positive';
    if (by.some((e) => e.kind === 'unused')) return 'unused';
    const owners = by.filter((e) => e.kind === 'asset' || e.kind === 'library');
    const here = owners.some((e) => keyOf(e.id));
    if (f.kind === 'catch-all' && (here || (!inventory && catchAllCounted))) return 'catch-all';
    if (owners.length && !here) return 'elsewhere';
    return 'not-cited';
  });
  for (const f of all) {
    if (f.kind !== 'catch-all') continue;
    for (const e of claimedBy.get(f.i) ?? []) {
      const key = (e.kind === 'asset' || e.kind === 'library') && keyOf(e.id);
      if (key && !citedBy.get(f.i)?.includes(key)) slot(key).catchAll.push(f.i);
    }
  }

  let check: SelfCheck | undefined;
  if (inventory) {
    const claimedNotCited: SelfCheck['claimedNotCited'] = [];
    const citedNotClaimed: SelfCheck['citedNotClaimed'] = [];
    const catchAll: SelfCheck['catchAll'] = [];
    const inInventory = new Set<string>();
    for (const entry of [...inventory.assets, ...inventory.libraries]) {
      const key = keyOf(entry.id);
      // An entry the CBOM doesn't have, such as an asset of another build in one build's CBOM, has nothing to compare.
      if (!entry.id || !key) continue;
      inInventory.add(key);
      const cited = new Set((key && byNode.get(key)?.cited) || []);
      let counted = 0;
      for (const i of claims.get(entry) ?? []) {
        if (all[i].kind === 'catch-all' && catchAllCounted) counted++;
        else if (!cited.has(i)) claimedNotCited.push({ i, ref: key });
      }
      const claimed = new Set(claims.get(entry) ?? []);
      for (const i of cited) if (!claimed.has(i)) citedNotClaimed.push({ i, ref: key });
      const stated = key ? catchAllStated(key) : undefined;
      // cbom-tools counts an asset's catch-all hits in the CBOM; a library's it leaves out, uncounted.
      if (catchAllCounted && key && entry.kind === 'asset' && (stated ?? 0) !== counted) catchAll.push({ ref: key, stated: stated ?? 0, counted });
    }
    // Components the CBOM cites findings on that the inventory doesn't have.
    for (const [key, s] of byNode) if (!inInventory.has(key)) for (const i of s.cited) citedNotClaimed.push({ i, ref: key });
    check = { occurrences, unmatched, claimedNotCited, citedNotClaimed, catchAll, badPatterns };
  } else if (unmatched.length) {
    check = { occurrences, unmatched, claimedNotCited: [], citedNotClaimed: [], catchAll: [], badPatterns };
  }

  return { files, all, fate, citedBy, claimedBy, claims, matcherHits, byNode, check, catchAllCounted };
}

export function checkPasses(c: SelfCheck | undefined): boolean {
  return !c || (!c.unmatched.length && !c.claimedNotCited.length && !c.citedNotClaimed.length && !c.catchAll.length && !c.badPatterns.length);
}
