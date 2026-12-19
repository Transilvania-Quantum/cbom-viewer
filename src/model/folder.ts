/**
 * Stage 3: reads the deliverables in a CBOM's folder, once the CBOM itself
 * is open, and ties them to it.
 */
import { DECISION_FILES, DOCUMENT_FILES, decodeText, readText, roleOf, type FileRole, type FileSet } from './files';
import { parseInventory, parseMigration, parseScope, type Inventory, type Item, type Migration, type Scope } from './deliverables';
import { indexFindings, parseFindingsFile, type Finding, type FindingsFile, type FindingsIndex } from './findings';
import type { Prepared } from './prepare';

export interface FolderFile {
  path: string;
  size?: number;
  role: FileRole;
}

export interface Deliverables {
  folder?: string;
  cbomPath: string;
  set: FileSet;
  /** Every file given, in path order. A served viewer lists those it found. */
  files: FolderFile[];
  migration?: Migration;
  inventory?: Inventory;
  scope?: Scope;
  findings?: FindingsIndex;
  /** Text of the files read: decisions and documents. */
  texts: Map<string, string>;
  /** Files that could not be read as they should, and why. */
  notices: { path: string; message: string }[];
  /** By asset key: the migration items it is in. */
  itemsOf: Map<string, Item[]>;
  /** Asset ids the items name that the CBOM doesn't have; assets of the CBOM in no item. */
  unknownInItems: { item: Item; id: string }[];
  notInItems: string[];
}

/** Surfaces cbom-tools collects, for a served folder that can't be listed. */
const DEFAULT_SURFACES = ['code', 'binaries', 'release', 'runtime'];

export async function readDeliverables(
  set: FileSet,
  cbomPath: string,
  prep: Prepared,
  onStep?: (step: string) => Promise<void> | void,
): Promise<Deliverables | undefined> {
  const notices: Deliverables['notices'] = [];
  const texts = new Map<string, string>();
  const surfaces = prep.tq?.doc.surfaces.length ? prep.tq.doc.surfaces : DEFAULT_SURFACES;
  const listed = [...set.files.keys()];
  const wanted = set.fetch
    ? [...DECISION_FILES, ...DOCUMENT_FILES, ...surfaces.map((s) => `findings/${s}.json`)]
    : listed.filter((p) => {
        const r = roleOf(p, cbomPath);
        return r === 'decisions' || r === 'document' || r === 'findings';
      });

  await onStep?.('Reading the files beside the CBOM');
  const read = await Promise.all(
    wanted.map(async (p) => {
      try {
        return [p, await readText(set, p)] as const;
      } catch (e) {
        notices.push({ path: p, message: `could not be read: ${e instanceof Error ? e.message : String(e)}` });
        return [p, undefined] as const;
      }
    }),
  );
  const found = new Map(read.filter((x): x is readonly [string, string] => x[1] !== undefined));
  if (!found.size && set.files.size <= 1) return undefined;

  const lowerFind = (name: string) => [...found.keys()].find((p) => p.toLowerCase() === name.toLowerCase());
  const take = <T,>(name: string, parse: (t: string, f: string) => { value?: T; problems: string[] }): T | undefined => {
    const p = lowerFind(name);
    if (!p) return undefined;
    const r = parse(found.get(p)!, p);
    for (const m of r.problems) notices.push({ path: p, message: m });
    return r.value;
  };
  for (const [p, t] of found) if (roleOf(p) !== 'findings') texts.set(p, t);

  const migration = take('migration.yaml', parseMigration);
  const inventory = take('inventory.yaml', parseInventory);
  const scope = take('scope.yaml', parseScope);

  let findings: FindingsIndex | undefined;
  const findingPaths = [...found.keys()].filter((p) => roleOf(p) === 'findings').sort(bySurface);
  if (findingPaths.length) {
    await onStep?.('Matching the findings to the CBOM');
    const files: FindingsFile[] = [];
    const all: Finding[] = [];
    // One build's CBOM cites the findings of that build, and those that hold for every build.
    const build = prep.tq?.doc.build?.id;
    const keep = build ? (params: Record<string, unknown>) => typeof params.host !== 'string' || !params.host || params.host === build : undefined;
    for (const p of findingPaths) {
      let json: unknown;
      try {
        json = JSON.parse(found.get(p)!);
      } catch (e) {
        notices.push({ path: p, message: `is not valid JSON: ${e instanceof Error ? e.message : String(e)}` });
        continue;
      }
      const f = parseFindingsFile(json, p, all.length, all, keep);
      if (typeof f === 'string') notices.push({ path: p, message: f });
      else files.push(f);
    }
    if (files.length) findings = indexFindings(files, all, prep.model, inventory, (key) => prep.tq?.nodes.get(key)?.catchAll, scope?.catchAll);
  }

  const itemsOf = new Map<string, Item[]>();
  const unknownInItems: Deliverables['unknownInItems'] = [];
  if (migration) {
    for (const item of migration.items) {
      for (const id of item.assets) {
        const key = prep.model.byRef.get(id);
        const n = key ? prep.model.nodes.get(key) : undefined;
        if (!n?.asset) {
          unknownInItems.push({ item, id });
          continue;
        }
        const l = itemsOf.get(n.key);
        if (l) {
          if (!l.includes(item)) l.push(item);
        } else itemsOf.set(n.key, [item]);
      }
    }
  }
  const notInItems = migration ? prep.model.assets.filter((a) => !itemsOf.has(a.key)).map((a) => a.key) : [];

  const files: FolderFile[] = (set.fetch ? [...found.keys(), cbomPath] : listed)
    .filter((p, i, a) => a.indexOf(p) === i)
    .map((p) => ({ path: p, size: set.files.get(p)?.size, role: roleOf(p, cbomPath) }))
    .sort((a, b) => a.path.localeCompare(b.path));

  return { folder: set.folder, cbomPath, set, files, migration, inventory, scope, findings, texts, notices, itemsOf, unknownInItems, notInItems };
}

const SURFACE_ORDER = ['code', 'binaries', 'release', 'runtime'];
function bySurface(a: string, b: string) {
  const s = (p: string) => {
    const i = SURFACE_ORDER.indexOf(p.replace(/^findings\//, '').replace(/\.json$/i, ''));
    return i < 0 ? SURFACE_ORDER.length : i;
  };
  return s(a) - s(b) || a.localeCompare(b);
}

/** The prepared CBOM, with its deliverables: their words join the asset search. */
export function withDeliverables(prep: Prepared, d: Deliverables | undefined): Prepared {
  if (!d) return prep;
  const haystack = new Map(prep.haystack);
  for (const [key, items] of d.itemsOf) {
    const extra = items.flatMap((i) => [i.id, i.title]).join('\n').toLowerCase();
    haystack.set(key, `${haystack.get(key) ?? ''}\n${extra}`);
  }
  return { ...prep, haystack, deliverables: d };
}

/** Reads a file of the folder as text, once, for a document view. */
export async function documentText(d: Deliverables, path: string): Promise<string | undefined> {
  const have = d.texts.get(path);
  if (have !== undefined) return have;
  const f = d.set.files.get(path) ?? (d.set.fetch ? await d.set.fetch(path) : undefined);
  if (!f) return undefined;
  const t = decodeText(await f.bytes());
  d.texts.set(path, t);
  return t;
}
