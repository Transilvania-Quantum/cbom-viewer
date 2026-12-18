import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { openText } from '../src/model/prepare';
import { REF } from './helpers';

/**
 * Every example we have must open, and every asset in it must get a posture
 * and a type label: the CycloneDX project's own test files and examples, and
 * the CBOMs in cboms/.
 */
const files = [
  ...readdirSync('test/fixtures/cyclonedx')
    .filter((f) => f.endsWith('.json'))
    .map((f) => `test/fixtures/cyclonedx/${f}`),
  ...readdirSync('cboms')
    .filter((f) => f.endsWith('.json'))
    .map((f) => `cboms/${f}`),
  ...readdirSync('cboms/v32.1')
    .filter((f) => f.endsWith('.json'))
    .map((f) => `cboms/v32.1/${f}`),
  ...readdirSync('cboms/v32.1/builds')
    .filter((f) => f.endsWith('.json'))
    .map((f) => `cboms/v32.1/builds/${f}`),
];

describe.each(files)('%s', (path) => {
  it('opens, and every asset has a posture, a reason and a type', () => {
    const r = openText(readFileSync(path, 'utf8'), path, REF);
    if (!r.ok) throw new Error(`${r.title}: ${r.message}`);
    const p = r.prepared;
    for (const a of p.model.assets) {
      const post = p.postures.get(a.key);
      expect(post, a.key).toBeDefined();
      expect(post!.why.length, a.key).toBeGreaterThan(0);
      expect(p.typeLabel.get(a.key), a.key).toBeTruthy();
    }
  });
});

describe('CycloneDX test files', () => {
  it('classifies the PQC families as post-quantum', () => {
    const r = openText(readFileSync('test/fixtures/cyclonedx/valid-cryptography-pqc-families-1.7.json', 'utf8'), 'pqc', REF);
    if (!r.ok) throw new Error(r.title);
    const ps = r.prepared.model.assets.map((a) => r.prepared.postures.get(a.key)!.p);
    expect(ps.length).toBeGreaterThan(0);
    expect(ps.every((p) => p === 'safe' || p === 'hybrid')).toBe(true);
  });

  it('reads citations', () => {
    const r = openText(readFileSync('test/fixtures/cyclonedx/valid-citations-1.7.json', 'utf8'), 'citations', REF);
    if (!r.ok) throw new Error(r.title);
    expect(r.prepared.model.sources.length).toBeGreaterThan(0);
  });
});
