import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
});
