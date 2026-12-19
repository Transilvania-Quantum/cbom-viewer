import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setFromPage } from '../src/ui/files';

/** Just enough of a document for setFromPage: the embedded script elements, found in the HTML. */
function fakeDocument(html: string): Document {
  const els = [...html.matchAll(/<script ([^>]*)>([\s\S]*?)<\/script>/g)].map(([, attrs, text]) => {
    const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&')]));
    const dataset = Object.fromEntries(
      Object.entries(a)
        .filter(([k]) => k.startsWith('data-'))
        .map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (_, c: string) => c.toUpperCase()), v]),
    );
    return { id: a.id, className: a.class ?? '', dataset, textContent: text };
  });
  return {
    getElementById: (id: string) => els.find((e) => e.id === id) ?? null,
    querySelectorAll: () => els.filter((e) => e.className.split(' ').includes('cbom-file') && e.dataset.path),
  } as unknown as Document;
}

describe('scripts/embed.mjs', () => {
  it('puts the CBOM inside the page byte for byte, where nothing in it can close the script element', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cbom-embed-'));
    const viewer = join(dir, 'viewer.html');
    const cbom = join(dir, 'a&b.cdx.json');
    writeFileSync(viewer, '<!doctype html><html><head></head><body><div id="app"></div></body></html>');
    const doc = { bomFormat: 'CycloneDX', specVersion: '1.7', components: [{ type: 'library', name: '</script><script>alert(1)</script>' }] };
    // CRLF line endings and a byte-order mark: the viewer must give back exactly these bytes.
    const original = Buffer.from('\uFEFF' + JSON.stringify(doc, null, 2).replace(/\n/g, '\r\n'), 'utf8');
    writeFileSync(cbom, original);
    const out = join(dir, 'out.html');
    execFileSync(process.execPath, ['scripts/embed.mjs', cbom, out, '--viewer', viewer]);
    const html = readFileSync(out, 'utf8');
    const m = /<script type="application\/json" id="cbom-data" data-name="([^"]*)" data-encoding="base64">([\s\S]*?)<\/script>/.exec(html);
    expect(m).not.toBeNull();
    expect(m![1]).toBe('a&amp;b.cdx.json');
    expect(m![2]).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(Buffer.from(m![2], 'base64').equals(original)).toBe(true);
    expect(html.indexOf('cbom-data')).toBeLessThan(html.indexOf('</body>'));
  });

  it('refuses a file that is not JSON', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cbom-embed-'));
    const viewer = join(dir, 'viewer.html');
    writeFileSync(viewer, '<html><body></body></html>');
    const bad = join(dir, 'bad.json');
    writeFileSync(bad, '{ nope');
    expect(() => execFileSync(process.execPath, ['scripts/embed.mjs', bad, join(dir, 'o.html'), '--viewer', viewer], { stdio: 'pipe' })).toThrow();
  });

  it('puts a whole folder in, gzipped, and the viewer reads back every file byte for byte', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cbom-embed-'));
    const viewer = join(dir, 'viewer.html');
    writeFileSync(viewer, '<!doctype html><html><head></head><body><div id="app"></div></body></html>');
    const folder = join(dir, 'v1 & two');
    mkdirSync(join(folder, 'findings'), { recursive: true });
    mkdirSync(join(folder, 'builds'), { recursive: true });
    mkdirSync(join(folder, '.git'), { recursive: true });
    const files: Record<string, Buffer> = {
      'cbom.cdx.json': Buffer.from('{"bomFormat":"CycloneDX","specVersion":"1.7","metadata":{"component":{"name":"</script>"}}}\r\n'),
      'cbom-1.6.cdx.json': Buffer.from('{"bomFormat":"CycloneDX","specVersion":"1.6"}'),
      'summary.md': Buffer.from('# Summary\n\n</script><script>alert(1)</script>\n'),
      'findings/code.json': Buffer.from(JSON.stringify({ findings: Array.from({ length: 200 }, (_, i) => ({ rule: 'r', path: `src/${i}.c` })) })),
      'builds/x.cdx.json': Buffer.from('{}'),
      'evidence.p7': Buffer.from([0, 1, 2, 255, 254, 0x1f, 0x8b]),
    };
    for (const [p, b] of Object.entries(files)) writeFileSync(join(folder, p), b);
    writeFileSync(join(folder, '.DS_Store'), 'x');
    writeFileSync(join(folder, '.git', 'HEAD'), 'ref: refs/heads/main');
    const out = join(dir, 'out.html');
    execFileSync(process.execPath, ['scripts/embed.mjs', folder, out, '--viewer', viewer, '--exclude', 'builds/']);
    const html = readFileSync(out, 'utf8');
    expect(html).not.toContain('</script><script>alert');
    expect(html).not.toContain('.DS_Store');
    expect(html).not.toContain('.git/');
    expect(html).not.toContain('builds/x.cdx.json');

    const got = setFromPage(fakeDocument(html))!;
    expect(got.cbomPath).toBe('cbom.cdx.json');
    expect(got.set.folder).toBe('v1 & two');
    expect([...got.set.files.keys()].sort()).toEqual(Object.keys(files).filter((p) => !p.startsWith('builds/')).sort());
    for (const [p, b] of Object.entries(files)) {
      if (p.startsWith('builds/')) continue;
      const f = got.set.files.get(p)!;
      expect(f.size).toBe(b.length);
      expect(Buffer.from(await f.bytes()).equals(b)).toBe(true);
    }
  });

  it('refuses a folder without a CBOM it can tell, unless told which', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cbom-embed-'));
    const viewer = join(dir, 'viewer.html');
    writeFileSync(viewer, '<html><body></body></html>');
    const folder = join(dir, 'f');
    mkdirSync(folder);
    writeFileSync(join(folder, 'a.cdx.json'), '{}');
    writeFileSync(join(folder, 'b.cdx.json'), '{}');
    expect(() => execFileSync(process.execPath, ['scripts/embed.mjs', folder, join(dir, 'o.html'), '--viewer', viewer], { stdio: 'pipe' })).toThrow();
    execFileSync(process.execPath, ['scripts/embed.mjs', folder, join(dir, 'o.html'), '--viewer', viewer, '--cbom', 'b.cdx.json'], { stdio: 'pipe' });
    expect(readFileSync(join(dir, 'o.html'), 'utf8')).toContain('data-path="b.cdx.json"');
  });

  it('refuses a viewer whose script has a raw NUL character, which a browser would read as U+FFFD', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cbom-embed-'));
    const viewer = join(dir, 'viewer.html');
    writeFileSync(viewer, '<html><body><script>const end = `\u0000`;</script></body></html>');
    const cbom = join(dir, 'c.json');
    writeFileSync(cbom, '{}');
    expect(() => execFileSync(process.execPath, ['scripts/embed.mjs', cbom, join(dir, 'o.html'), '--viewer', viewer], { stdio: 'pipe' })).toThrow();
  });
});
