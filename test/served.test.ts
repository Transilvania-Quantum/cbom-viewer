import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseFileList } from '../src/model/files';
import { readDeliverables } from '../src/model/folder';
import { openText } from '../src/model/prepare';
import { folderDownload, setFromServer } from '../src/ui/files';
import { REF } from './helpers';

const DIR = 'cboms/v32.1';
const ORIGIN = 'https://example.test';
const CBOM = new URL(`${ORIGIN}/cbom/data/bitcoin-core/v32.1/cbom.cdx.json`);

const paths: string[] = [];
(function walk(d: string) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else paths.push(relative(DIR, p).replace(/\\/g, '/'));
  }
})(DIR);

/** What the server has below the CBOM's folder, beside the files of DIR. */
let extra: Record<string, string>;
/** Files of DIR the server fails to give. */
let broken: Set<string>;
let asked: string[];

beforeEach(() => {
  extra = {};
  broken = new Set();
  asked = [];
  vi.stubGlobal('location', { origin: ORIGIN, href: `${ORIGIN}/cbom/viewer/` });
  vi.stubGlobal('fetch', async (url: URL) => {
    const p = decodeURIComponent(url.pathname.slice('/cbom/data/bitcoin-core/v32.1/'.length));
    asked.push(p);
    if (p in extra) return new Response(extra[p]);
    if (broken.has(p)) return new Response('', { status: 503, statusText: 'Unavailable' });
    return paths.includes(p) ? new Response(readFileSync(join(DIR, p))) : new Response('', { status: 404, statusText: 'Not Found' });
  });
});
afterEach(() => void vi.unstubAllGlobals());

const list = () => JSON.stringify({ files: paths.map((path) => ({ path, size: statSync(join(DIR, path)).size })) });
async function openServed() {
  const text = readFileSync(join(DIR, 'cbom.cdx.json'), 'utf8');
  const { set, cbomPath } = await setFromServer(CBOM, new Blob([text]));
  const r = openText(text, cbomPath, REF);
  if (!r.ok) throw new Error(r.message);
  return { set, d: (await readDeliverables(set, cbomPath, r.prepared))! };
}

describe('a CBOM served with files.json beside it', () => {
  it('shows every file of the folder, builds and evidence included, and offers the whole folder', async () => {
    extra['files.json'] = list();
    const { set, d } = await openServed();
    expect(set.folder).toBe('v32.1');
    expect(d.files.map((f) => f.path).sort()).toEqual([...paths].sort());
    expect(d.files.filter((f) => f.role === 'build-cbom')).toHaveLength(8);
    expect(d.files.some((f) => f.role === 'evidence')).toBe(true);
    expect(d.migration!.items).toHaveLength(24);
    expect(d.findings).toBeDefined();
    expect(folderDownload(set).label).toBe('Download folder');
  });

  it('fetches a file only when it is read, once, with its exact bytes', async () => {
    extra['files.json'] = list();
    const { set } = await openServed();
    const p = 'evidence/SHA256SUMS';
    expect(asked.filter((a) => /^(evidence|builds)\//.test(a))).toEqual([]);
    await set.files.get(p)!.bytes();
    expect(Buffer.from(await set.files.get(p)!.bytes()).equals(readFileSync(join(DIR, p)))).toBe(true);
    expect(asked.filter((a) => a === p)).toHaveLength(1);
  });

  it('says when the server fails to give a listed file, and asks again the next time', async () => {
    extra['files.json'] = list();
    broken.add('scope.yaml');
    const { set, d } = await openServed();
    expect(d.notices).toContainEqual({ path: 'scope.yaml', message: 'could not be read: the server answered 503 Unavailable' });
    broken.clear();
    expect((await set.files.get('scope.yaml')!.bytes()).length).toBeGreaterThan(0);
  });
});

describe('a CBOM served alone with its known files', () => {
  it('still finds them by path when there is no list, or the answer is not one', async () => {
    for (const answer of [undefined, '<!doctype html>', '{"files": "none"}']) {
      if (answer) extra['files.json'] = answer;
      const { set, d } = await openServed();
      expect(set.fetch).toBeDefined();
      expect(d.migration!.items).toHaveLength(24);
      expect(d.files.some((f) => f.role === 'build-cbom')).toBe(false);
      expect(folderDownload(set).label).toBe('Download files');
    }
  });
});

describe('files.json', () => {
  it('keeps only plain paths inside the folder', () => {
    const bad = ['', '/etc/passwd', '../other/cbom.cdx.json', 'a/../../b', './a', 'a//b', 'https://elsewhere.test/a', 3];
    const text = JSON.stringify({ files: [...bad.map((path) => ({ path })), null, { path: 'evidence/a b.txt', size: 4 }, { path: 'report.md', size: 'x' }] });
    expect(parseFileList(text)).toEqual([{ path: 'evidence/a b.txt', size: 4 }, { path: 'report.md', size: undefined }]);
    expect(parseFileList('null')).toBeUndefined();
    expect(parseFileList('[]')).toBeUndefined();
  });
});
