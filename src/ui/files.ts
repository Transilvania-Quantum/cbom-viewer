/**
 * Where the viewer's files come from in the browser: files or a folder
 * picked, files or a folder dropped, the page itself (scripts/embed.mjs),
 * or the server the viewer was loaded from (?cbom=). And how they are saved
 * again: a file as it is, a folder as a zip.
 */
import { normalizePath, stripFolder, type FileSet, type GivenFile } from '../model/files';
import { zipFiles } from '../model/zip';

function fromFile(path: string, file: File): GivenFile {
  return { path, size: file.size, modified: file.lastModified, bytes: async () => new Uint8Array(await file.arrayBuffer()) };
}

/** Files picked one by one, or a folder picked whole (each with its webkitRelativePath). */
export function setFromFiles(list: ArrayLike<File>): FileSet {
  const files = [...Array.from(list)].map((f) => ({ f, path: normalizePath(f.webkitRelativePath || f.name) }));
  const { folder, strip } = stripFolder(files.map((x) => x.path));
  const map = new Map<string, GivenFile>();
  for (const { f, path } of files) {
    const p = strip(path);
    map.set(p, fromFile(p, f));
  }
  return { folder, files: map };
}

type Found = { path: string; file: File }[];

/** A dropped folder through the File System API: the only way Chrome gives its files to a page opened from disk. */
async function readHandles(handles: FileSystemHandle[]): Promise<Found> {
  const found: Found = [];
  const walk = async (h: FileSystemHandle, above: string): Promise<void> => {
    const path = above + h.name;
    if (h.kind === 'file') {
      found.push({ path: normalizePath(path), file: await (h as FileSystemFileHandle).getFile() });
    } else {
      for await (const c of (h as FileSystemDirectoryHandle).values()) if (!c.name.startsWith('.')) await walk(c, `${path}/`);
    }
  };
  for (const h of handles) await walk(h, '');
  return found;
}

/** A dropped folder through the older entries API, for browsers without handles. Chrome refuses it on file: pages. */
async function readEntries(entries: FileSystemEntry[]): Promise<Found> {
  const found: Found = [];
  const walk = async (e: FileSystemEntry): Promise<void> => {
    if (e.isFile) {
      const file = await new Promise<File>((res, rej) => (e as FileSystemFileEntry).file(res, rej));
      found.push({ path: normalizePath(e.fullPath), file });
    } else if (e.isDirectory) {
      const reader = (e as FileSystemDirectoryEntry).createReader();
      // readEntries answers in batches until it answers none.
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const c of batch) if (!c.name.startsWith('.')) await walk(c);
      }
    }
  };
  for (const e of entries) await walk(e);
  return found;
}

/** What was dropped on the window: files, or folders. */
export async function setFromDrop(dt: DataTransfer): Promise<FileSet> {
  const items = [...Array.from(dt.items)].filter((i) => i.kind === 'file') as (DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> })[];
  const entries = items.map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (!entries.some((e) => e.isDirectory)) return setFromFiles(dt.files);
  // Both are asked for before any await: the items are empty once the drop event is over.
  const asked = items.map((i) => i.getAsFileSystemHandle?.() ?? Promise.resolve(null));
  let found: Found;
  try {
    const handles = (await Promise.all(asked)).filter((h): h is FileSystemHandle => !!h);
    found = await (handles.length === items.length ? readHandles(handles) : readEntries(entries));
  } catch {
    found = await readEntries(entries).catch(() => {
      throw new Error('This browser did not give the page the files of the dropped folder. Open a folder, below, does the same.');
    });
  }
  const { folder, strip } = stripFolder(found.map((x) => x.path));
  const map = new Map<string, GivenFile>();
  for (const { path, file } of found) {
    const p = strip(path);
    map.set(p, fromFile(p, file));
  }
  return { folder, files: map };
}

// ── Embedded in the page ───────────────────────────────────────────────────

/** Decodes the base64 that scripts/embed.mjs writes, back to the file's exact bytes. */
export function fromBase64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function embedded(el: HTMLElement, path: string): GivenFile {
  let cached: Promise<Uint8Array<ArrayBuffer>> | undefined;
  const enc = el.dataset.encoding;
  const size = el.dataset.size ? Number(el.dataset.size) : undefined;
  return {
    path,
    size,
    bytes: () =>
      (cached ??= (async () => {
        const raw = el.textContent?.trim() ?? '';
        if (enc === 'gzip-base64') return gunzip(fromBase64(raw));
        if (enc === 'base64') return fromBase64(raw);
        return new TextEncoder().encode(raw);
      })()),
  };
}

/**
 * The CBOM scripts/embed.mjs put in the page (#cbom-data), with the other
 * files of its folder when it embedded one (.cbom-file, each with its path).
 */
export function setFromPage(doc: Document = document): { set: FileSet; cbomPath: string } | undefined {
  const el = doc.getElementById('cbom-data');
  if (!el || !el.textContent?.trim()) return undefined;
  const cbomPath = el.dataset.path || el.dataset.name || 'embedded CBOM';
  const files = new Map<string, GivenFile>([[cbomPath, embedded(el, cbomPath)]]);
  for (const f of Array.from(doc.querySelectorAll<HTMLElement>('script.cbom-file[data-path]'))) {
    const p = normalizePath(f.dataset.path!);
    files.set(p, embedded(f, p));
  }
  return { set: { folder: el.dataset.folder || undefined, files }, cbomPath };
}

// ── Served ─────────────────────────────────────────────────────────────────

/**
 * A CBOM on the server the viewer came from, and the files of its folder,
 * fetched by path when asked. Only the same origin, and only below the CBOM's
 * folder: resolvePath never climbs above it.
 */
export function setFromServer(cbom: URL, blob: Blob): { set: FileSet; cbomPath: string } {
  const name = decodeURIComponent(cbom.pathname.split('/').pop() || 'cbom.json');
  const base = new URL('.', cbom);
  const folder = decodeURIComponent(base.pathname.replace(/\/$/, '').split('/').pop() || '') || undefined;
  const files = new Map<string, GivenFile>([[name, { path: name, size: blob.size, bytes: async () => new Uint8Array(await blob.arrayBuffer()) }]]);
  const fetchFile = async (path: string): Promise<GivenFile | undefined> => {
    const url = new URL(path.split('/').map(encodeURIComponent).join('/'), base);
    if (url.origin !== location.origin || !url.pathname.startsWith(base.pathname)) return undefined;
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) return undefined;
      const b = await res.blob();
      // A server that answers every path with its index page has no such file.
      if (/text\/html/.test(res.headers.get('content-type') ?? '') && !/\.html?$/i.test(path)) return undefined;
      return { path, size: b.size, bytes: async () => new Uint8Array(await b.arrayBuffer()) };
    } catch {
      return undefined;
    }
  };
  return { set: { folder, files, fetch: fetchFile }, cbomPath: name };
}

// ── Saved again ────────────────────────────────────────────────────────────

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * What the download of several files is called. A server can't be asked what a
 * folder holds, so from there it is the files found, not the folder.
 */
export function folderDownload(set: FileSet): { label: string; title: string } {
  if (set.fetch) return { label: 'Download files', title: 'A zip of the files the viewer found on the server' };
  return set.folder ? { label: 'Download folder', title: 'A zip of the folder, each file as it was opened' } : { label: 'Download files', title: 'A zip of the files opened, each as it was' };
}

/** Saves the files opened, or those of one folder inside (`evidence`), as a zip. */
export async function saveFolder(set: FileSet, cbomPath: string, inside?: string) {
  const all = [...set.files.values()];
  if (inside) {
    const name = inside.split('/').pop()!;
    const files = all.filter((f) => f.path.startsWith(`${inside}/`)).map((f) => ({ ...f, path: f.path.slice(inside.length + 1) }));
    return saveBlob(await zipFiles(files, name), `${name}.zip`);
  }
  const name = set.folder ?? cbomPath.split('/').pop()!.replace(/(\.cdx)?\.json$/i, '');
  saveBlob(await zipFiles(all, set.folder), `${name}.zip`);
}
