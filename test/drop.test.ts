import { describe, expect, it } from 'vitest';
import { setFromDrop } from '../src/ui/files';

type Tree = { [name: string]: string | Tree };
const TREE: Tree = { 'cbom.cdx.json': '{}', '.DS_Store': 'x', '.git': { HEAD: 'x' }, builds: { 'a.cdx.json': '{"a":1}' } };
const fileOf = (name: string, text: string) => new File([text], name);

function handle(name: string, node: string | Tree): unknown {
  if (typeof node === 'string') return { kind: 'file', name, getFile: async () => fileOf(name, node) };
  return {
    kind: 'directory',
    name,
    async *values() {
      for (const [n, c] of Object.entries(node)) yield handle(n, c);
    },
  };
}

/** The older API. `refuse` is Chrome on a file: page: the tree can be listed, but no file is given. */
function entry(path: string, node: string | Tree, refuse = false): unknown {
  const name = path.split('/').pop()!;
  if (typeof node === 'string')
    return { isFile: true, isDirectory: false, name, fullPath: path, file: (ok: (f: File) => void, no: (e: Error) => void) => (refuse ? no(new Error('A URI supplied to the API was malformed')) : ok(fileOf(name, node))) };
  return {
    isFile: false,
    isDirectory: true,
    name,
    fullPath: path,
    createReader() {
      const batches = [Object.entries(node).map(([n, c]) => entry(`${path}/${n}`, c, refuse)), []];
      return { readEntries: (ok: (e: unknown[]) => void) => ok(batches.shift()!) };
    },
  };
}

const drop = (item: object) => ({ items: [{ kind: 'file', ...item }], files: [] }) as unknown as DataTransfer;
const read = async (dt: DataTransfer) => {
  const set = await setFromDrop(dt);
  const files = await Promise.all([...set.files].map(async ([p, f]) => [p, new TextDecoder().decode(await f.bytes())] as const));
  return { folder: set.folder, files: Object.fromEntries(files) };
};
const WANT = { folder: 'v1', files: { 'cbom.cdx.json': '{}', 'builds/a.cdx.json': '{"a":1}' } };

describe('a dropped folder', () => {
  it('is read through handles where the entries refuse, as Chrome does on a page opened from disk', async () => {
    expect(await read(drop({ webkitGetAsEntry: () => entry('/v1', TREE, true), getAsFileSystemHandle: async () => handle('v1', TREE) }))).toEqual(WANT);
  });
  it('is read through entries in a browser without handles', async () => {
    expect(await read(drop({ webkitGetAsEntry: () => entry('/v1', TREE) }))).toEqual(WANT);
  });
  it('falls back to entries when the handles are refused', async () => {
    expect(await read(drop({ webkitGetAsEntry: () => entry('/v1', TREE), getAsFileSystemHandle: () => Promise.reject(new Error('no')) }))).toEqual(WANT);
  });
  it('says what to do instead when neither gives the files', async () => {
    await expect(setFromDrop(drop({ webkitGetAsEntry: () => entry('/v1', TREE, true) }))).rejects.toThrow('Open a folder');
  });
});
