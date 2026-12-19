/**
 * The files the viewer was given: one CBOM, or a folder of deliverables
 * (the CBOM and what cbom-tools writes beside it). Paths are relative to
 * the folder, with / separators: `migration.yaml`, `evidence/SHA256SUMS`.
 */

export interface GivenFile {
  path: string;
  /** In bytes, when known before reading. */
  size?: number;
  /** When it was last changed (milliseconds), when the browser says. */
  modified?: number;
  /** The file's exact bytes, read when first asked for. */
  bytes(): Promise<Uint8Array<ArrayBuffer>>;
}

export interface FileSet {
  /** The folder's own name, when the files came as a folder. */
  folder?: string;
  files: Map<string, GivenFile>;
  /**
   * A served viewer cannot list a folder: without a files.json beside the CBOM
   * it fetches a file by its path when asked, and answers undefined when the
   * server has none.
   */
  fetch?: (path: string) => Promise<GivenFile | undefined>;
  /** From the server the viewer was loaded from (?cbom=), not the reader's own. */
  served?: boolean;
}

/** What cbom-tools writes in a project's folder, beside the CBOM. */
export const DECISION_FILES = ['migration.yaml', 'inventory.yaml', 'scope.yaml', 'levels.yaml', 'checklist.yaml'] as const;
export const DOCUMENT_FILES = ['summary.md', 'report.md', 'provenance.md', 'README.md'] as const;

export type FileRole = 'cbom' | 'other-cbom' | 'build-cbom' | 'decisions' | 'document' | 'findings' | 'evidence' | 'other';

/** What a file of the folder is, from its path alone. */
export function roleOf(path: string, cbomPath?: string): FileRole {
  const p = path.toLowerCase();
  if (cbomPath && path === cbomPath) return 'cbom';
  if (/^builds\/[^/]+\.(cdx\.)?json$/.test(p)) return 'build-cbom';
  if (!p.includes('/') && isCbomName(p)) return 'other-cbom';
  if ((DECISION_FILES as readonly string[]).includes(p)) return 'decisions';
  if (!p.includes('/') && p.endsWith('.md')) return 'document';
  if (/^findings\/[^/]+\.json$/.test(p)) return 'findings';
  if (p.startsWith('evidence/')) return 'evidence';
  return 'other';
}

/**
 * The list a website puts beside a CBOM, because a server can't be asked what
 * a folder holds: `{"files": [{"path": "evidence/SHA256SUMS", "size": 1234}]}`.
 */
export const LIST_FILE = 'files.json';

/** Reads that list. Only plain paths inside the folder are kept; undefined when the text is no such list. */
export function parseFileList(text: string): { path: string; size?: number }[] | undefined {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return undefined;
  }
  const files = (json as { files?: unknown } | null)?.files;
  if (!Array.isArray(files)) return undefined;
  return files
    .filter((f): f is { path: string; size?: unknown } => typeof f?.path === 'string' && f.path !== '' && resolvePath('', f.path) === f.path)
    .map((f) => ({ path: f.path, size: typeof f.size === 'number' ? f.size : undefined }));
}

function isCbomName(name: string) {
  return /\.cdx\.json$/.test(name) || /(^|[-_.])c?bom\.json$/.test(name);
}

/**
 * The CBOM among the files: `cbom.cdx.json` at the top of the folder, else
 * `bom.json` or another `*.cdx.json` there, by name; else the only JSON file.
 * Per-build CBOMs (builds/) are never the first choice.
 */
export function chooseCbom(paths: string[]): string | undefined {
  const top = paths.filter((p) => !p.includes('/'));
  const lower = (p: string) => p.toLowerCase();
  const exact = top.find((p) => lower(p) === 'cbom.cdx.json') ?? top.find((p) => lower(p) === 'bom.cdx.json') ?? top.find((p) => lower(p) === 'bom.json');
  if (exact) return exact;
  const named = top.filter((p) => isCbomName(lower(p))).sort();
  // cbom-tools writes a 1.6 copy beside the 1.7 file: the newer one first.
  const newest = named.find((p) => !/1[._-]?6/.test(p));
  if (newest) return newest;
  if (named.length) return named[0];
  const json = top.filter((p) => /\.json$/i.test(p));
  if (json.length === 1) return json[0];
  const anyCbom = paths.filter((p) => isCbomName(lower(p))).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  // One file of any other name: opened as a CBOM, unless its name says it is a document.
  return anyCbom[0] ?? (paths.length === 1 && !/\.(md|ya?ml|txt|sh|ps1|csv|html?)$/i.test(paths[0]) ? paths[0] : undefined);
}

/**
 * Files picked with their paths inside a folder (a folder input, or a folder
 * dropped on the window) all start with the folder's name: it is taken off,
 * so paths read as cbom-tools writes them.
 */
export function stripFolder(paths: string[]): { folder?: string; strip: (p: string) => string } {
  const firsts = new Set(paths.map((p) => (p.includes('/') ? p.split('/')[0] : '')));
  if (firsts.size === 1) {
    const [folder] = firsts;
    if (folder) return { folder, strip: (p) => p.slice(folder.length + 1) };
  }
  return { strip: (p) => p };
}

export function normalizePath(p: string) {
  return p.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/{2,}/g, '/');
}

/** Resolves a link inside a document to a path of the folder: `../x` from `evidence/a.txt` is `x`. Undefined above the folder. */
export function resolvePath(from: string, href: string): string | undefined {
  const base = from.includes('/') ? from.slice(0, from.lastIndexOf('/') + 1) : '';
  const parts: string[] = [];
  for (const seg of (href.startsWith('/') ? href.slice(1) : base + href).split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return undefined;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.join('/');
}

export function decodeText(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
}

/** Whether the bytes look like text: valid UTF-8 without NUL bytes or other controls than tab, line feed and carriage return. */
export function looksLikeText(bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, 8192);
  for (const b of head) if (b === 0 || (b < 9) || (b > 13 && b < 32 && b !== 27)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(head.length < bytes.length ? trimPartial(head) : head);
    return true;
  } catch {
    return false;
  }
}

/** Cuts a UTF-8 sequence that the 8 KiB sample split in two. */
function trimPartial(b: Uint8Array) {
  let end = b.length;
  for (let i = 1; i <= 3 && end - i >= 0; i++) {
    const c = b[end - i];
    if ((c & 0xc0) === 0xc0) return b.subarray(0, end - i);
    if ((c & 0xc0) !== 0x80) break;
  }
  return b;
}

/** A file held in memory: from a test, or decoded from the page. */
export function memoryFile(path: string, data: Uint8Array<ArrayBuffer> | string): GivenFile {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return { path, size: bytes.length, bytes: async () => bytes };
}

export async function readText(set: FileSet, path: string): Promise<string | undefined> {
  const f = set.files.get(path) ?? (set.fetch ? await set.fetch(path) : undefined);
  if (!f) return undefined;
  if (!set.files.has(path)) set.files.set(path, f);
  return decodeText(await f.bytes());
}
