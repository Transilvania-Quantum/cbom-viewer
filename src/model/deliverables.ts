/**
 * Stage 3: what cbom-tools writes beside the CBOM, read as its README and
 * report.py define the files. migration.yaml (the items: what to change,
 * who, what to), inventory.yaml (the matchers that bind findings to assets,
 * and the findings set aside), scope.yaml (the checklist's questions, the
 * builds, the output policy). levels.yaml and checklist.yaml are in the CBOM
 * already; they are shown as written, not read again.
 */
import { load } from 'js-yaml';

// ── Shared helpers ──────────────────────────────────────────────────────────

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** A scalar as text: YAML reads 2048 as a number and true as a boolean. */
export function asText(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return undefined;
}

function str(v: unknown): string | undefined {
  const s = asText(v)?.trim();
  return s ? s : undefined;
}

function list(v: unknown): unknown[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

function strings(v: unknown): string[] {
  return list(v)
    .map(str)
    .filter((s): s is string => !!s);
}

export interface Parsed<T> {
  value?: T;
  problems: string[];
}

function parseYaml(text: string, file: string): { data?: Obj; problems: string[] } {
  try {
    const data = load(text);
    if (data === undefined || data === null) return { problems: [`${file} is empty.`] };
    if (!isObj(data)) return { problems: [`${file} does not hold a mapping at its top.`] };
    return { data, problems: [] };
  } catch (e) {
    return { problems: [`${file} is not valid YAML: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`] };
  }
}

// ── migration.yaml ──────────────────────────────────────────────────────────

export interface Status {
  id: string;
  /** Under an item: "needs a soft fork: a change to the consensus rules, …" */
  label: string;
  /** In counts: "need a soft fork". */
  short: string;
  /** A status the summary lists as the work (wording.act). */
  act: boolean;
}

export interface Group {
  id: string;
  label: string;
}

export interface Item {
  id: string;
  /** Its number in the report: by group, then by status. */
  n: number;
  group: string;
  status: string;
  title: string;
  assets: string[];
  state?: string;
  owner?: string;
  target?: string;
}

export interface Migration {
  groups: Group[];
  statuses: Status[];
  /** In the report's order. */
  items: Item[];
  /** Why an inferred asset isn't measured, by bom-ref. */
  inferred: Map<string, string>;
  /** In the report's order: by term, case ignored. */
  terms: { term: string; text: string }[];
  wording: { observed?: string; inferred?: string; actHeading: string; columns: Record<string, string> };
}

/** report.py's defaults, for a migration.yaml that leaves them out. */
const DEFAULT_STATUSES: Record<string, { label: string; short: string }> = {
  'to-do': { label: 'to do: ours to change', short: 'ours to change' },
  later: { label: 'later: ours to change, not urgent', short: 'ours but not urgent' },
  watch: { label: 'to watch: nothing to change until a supplier offers it', short: 'to watch' },
  theirs: { label: "someone else's to change", short: "someone else's" },
  done: { label: 'already safe', short: 'already safe' },
};
const DEFAULT_ACT = ['to-do'];
const DEFAULT_ACT_HEADING = 'Ours to change, in order:';

export function parseMigration(text: string, file = 'migration.yaml'): Parsed<Migration> {
  const { data, problems } = parseYaml(text, file);
  if (!data) return { problems };
  const wordingIn = isObj(data.wording) ? data.wording : {};
  const act = new Set(data.wording && 'act' in wordingIn ? strings(wordingIn.act) : DEFAULT_ACT);

  const statuses: Status[] = [];
  const statusIn = isObj(data.statuses) ? data.statuses : DEFAULT_STATUSES;
  for (const [id, v] of Object.entries(statusIn)) {
    const label = isObj(v) ? str(v.label) : str(v);
    const short = isObj(v) ? str(v.short) : undefined;
    statuses.push({ id, label: label ?? id, short: short ?? label ?? id, act: act.has(id) });
  }

  const groups: Group[] = [];
  if (isObj(data.groups)) for (const [id, v] of Object.entries(data.groups)) groups.push({ id, label: str(v) ?? id });

  const raw: Omit<Item, 'n'>[] = [];
  list(data.items).forEach((v, i) => {
    if (!isObj(v)) {
      problems.push(`${file}: item ${i + 1} is not a mapping.`);
      return;
    }
    const id = str(v.id) ?? `item-${i + 1}`;
    const group = str(v.group) ?? 'other';
    const status = str(v.status) ?? 'unknown';
    if (!groups.some((g) => g.id === group)) {
      if (isObj(data.groups)) problems.push(`${file}: item ${id} is in group ${group}, which groups does not name.`);
      groups.push({ id: group, label: group });
    }
    if (!statuses.some((s) => s.id === status)) {
      problems.push(`${file}: item ${id} has status ${status}, which statuses does not name.`);
      statuses.push({ id: status, label: status, short: status, act: false });
    }
    raw.push({ id, group, status, title: str(v.title) ?? id, assets: strings(v.assets), state: str(v.state), owner: str(v.owner), target: str(v.target) });
  });
  const gi = (g: string) => groups.findIndex((x) => x.id === g);
  const si = (s: string) => statuses.findIndex((x) => x.id === s);
  const items = raw
    .map((it, i) => ({ it, i }))
    .sort((a, b) => gi(a.it.group) - gi(b.it.group) || si(a.it.status) - si(b.it.status) || a.i - b.i)
    .map(({ it }, n) => ({ ...it, n: n + 1 }));

  const inferred = new Map<string, string>();
  if (Array.isArray(data.inferred)) {
    for (const v of data.inferred) {
      if (!isObj(v)) continue;
      const why = str(v.why);
      if (why) for (const a of strings(v.assets)) inferred.set(a, why);
    }
  } else if (isObj(data.inferred)) {
    for (const [a, why] of Object.entries(data.inferred)) if (str(why)) inferred.set(a, str(why)!);
  }

  const terms = isObj(data.terms)
    ? Object.entries(data.terms)
        .map(([term, v]) => ({ term, text: str(v) ?? '' }))
        .filter((t) => t.text)
        .sort((a, b) => a.term.toLowerCase().localeCompare(b.term.toLowerCase()))
    : [];

  const columns: Record<string, string> = {};
  if (isObj(wordingIn.columns)) for (const [k, v] of Object.entries(wordingIn.columns)) if (str(v)) columns[k] = str(v)!;

  return {
    value: {
      groups,
      statuses,
      items,
      inferred,
      terms,
      wording: { observed: str(wordingIn.observed), inferred: str(wordingIn.inferred), actHeading: str(wordingIn.act_heading) ?? DEFAULT_ACT_HEADING, columns },
    },
    problems,
  };
}

// ── inventory.yaml ──────────────────────────────────────────────────────────

/** A matcher: `rule`, `path`, and the rule's parameters; a key ending in ~ holds a regular expression. */
export type Matcher = Record<string, string>;

export interface InventoryEntry {
  /** For assets and libraries: the id, which is the component's bom-ref. */
  id?: string;
  kind: 'asset' | 'library' | 'false-positive' | 'unused';
  name?: string;
  matchers: Matcher[];
  /** For false positives and unused entries. */
  reason?: string;
  /** Its place in its list, from 1. */
  index: number;
}

export interface Inventory {
  assets: InventoryEntry[];
  libraries: InventoryEntry[];
  falsePositives: InventoryEntry[];
  unused: InventoryEntry[];
  /** By id, assets and libraries. */
  byId: Map<string, InventoryEntry>;
}

function matchersOf(v: unknown): Matcher[] {
  return list(v)
    .filter(isObj)
    .map((m) => {
      const out: Matcher = {};
      for (const [k, val] of Object.entries(m)) {
        const t = asText(val);
        if (t !== undefined) out[k] = t;
      }
      return out;
    });
}

export function parseInventory(text: string, file = 'inventory.yaml'): Parsed<Inventory> {
  const { data, problems } = parseYaml(text, file);
  if (!data) return { problems };
  const entries = (key: string, kind: InventoryEntry['kind']): InventoryEntry[] =>
    list(data[key])
      .filter(isObj)
      .map((v, i) => ({ id: str(v.id), kind, name: str(v.name), matchers: matchersOf(v.match), reason: str(v.reason), index: i + 1 }));
  const assets = entries('assets', 'asset');
  const libraries = entries('libraries', 'library');
  const byId = new Map<string, InventoryEntry>();
  for (const e of [...assets, ...libraries]) if (e.id) byId.set(e.id, e);
  return { value: { assets, libraries, falsePositives: entries('false_positives', 'false-positive'), unused: entries('unused', 'unused'), byId }, problems };
}

// ── scope.yaml ──────────────────────────────────────────────────────────────

export interface ScopeBuild {
  host: string;
  os?: string;
  arch?: string;
  artifact?: string;
  installer?: string;
  debug?: string;
  runtime?: string;
  signing?: string;
}

export interface Scope {
  system?: string;
  goal?: string;
  /** The checklist's question for each category. */
  questions: Map<string, string>;
  builds: ScopeBuild[];
  outputPolicy: { never: string[]; only: string[] };
  analysis: { date?: string; authors: string[]; organization?: string; organizationUrl?: string; license?: string };
  tlp?: string;
  source?: { tag?: string; commit?: string; url?: string };
  /** `list` or `count`: whether catch-all findings are listed as evidence or only counted. */
  catchAll?: string;
}

export function parseScope(text: string, file = 'scope.yaml'): Parsed<Scope> {
  const { data, problems } = parseYaml(text, file);
  if (!data) return { problems };
  const questions = new Map<string, string>();
  const checklist = isObj(data.checklist) ? data.checklist : undefined;
  if (checklist && isObj(checklist.categories)) for (const [k, v] of Object.entries(checklist.categories)) if (str(v)) questions.set(k, str(v)!);
  const builds = list(data.builds)
    .filter(isObj)
    .map((b) => ({
      host: str(b.host) ?? '',
      os: str(b.os),
      arch: str(b.arch),
      artifact: str(b.artifact),
      installer: str(b.installer),
      debug: str(b.debug),
      runtime: str(b.runtime),
      signing: str(b.signing),
    }))
    .filter((b) => b.host);
  const policy = isObj(data.output_policy) ? data.output_policy : {};
  const analysis = isObj(data.analysis) ? data.analysis : {};
  const org = isObj(analysis.organization) ? analysis.organization : undefined;
  const source = isObj(data.source) ? data.source : undefined;
  const evidence = isObj(data.evidence) ? data.evidence : undefined;
  const distribution = isObj(data.distribution) ? data.distribution : undefined;
  return {
    value: {
      system: str(data.system),
      goal: str(data.goal),
      questions,
      builds,
      outputPolicy: { never: strings(policy.never), only: strings(policy.only) },
      analysis: {
        date: str(analysis.date),
        authors: list(analysis.authors)
          .map((a) => (isObj(a) ? str(a.name) : str(a)))
          .filter((a): a is string => !!a),
        organization: org ? str(org.name) : str(analysis.organization),
        organizationUrl: org ? strings(org.url)[0] : undefined,
        license: str(analysis.license),
      },
      tlp: distribution ? str(distribution.tlp) : undefined,
      source: source ? { tag: str(source.tag), commit: str(source.commit), url: str(source.url) } : undefined,
      catchAll: evidence ? str(evidence.catch_all) : undefined,
    },
    problems,
  };
}
