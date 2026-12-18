import { describe, expect, it } from 'vitest';
import { parseCbomText } from '../src/model/load';

const ok = (s: string) => {
  const r = parseCbomText(s);
  if (!r.ok) throw new Error(r.title);
  return r;
};
const fail = (s: string) => {
  const r = parseCbomText(s);
  if (r.ok) throw new Error('expected a failure');
  return r;
};

describe('parseCbomText', () => {
  it('reads CycloneDX 1.7 without notices', () => {
    const r = ok('{"bomFormat":"CycloneDX","specVersion":"1.7"}');
    expect(r.notices).toEqual([]);
  });

  it('strips a byte-order mark', () => {
    expect(ok('\uFEFF{"bomFormat":"CycloneDX","specVersion":"1.7"}').json.specVersion).toBe('1.7');
  });

  it('reads 1.6 with a notice about its field names', () => {
    const r = ok('{"bomFormat":"CycloneDX","specVersion":"1.6"}');
    expect(r.notices.join(' ')).toMatch(/1\.6 field names/);
  });

  it('reads a newer version as 1.7, with a notice', () => {
    const r = ok('{"bomFormat":"CycloneDX","specVersion":"1.8"}');
    expect(r.notices.join(' ')).toMatch(/newer than this viewer knows/);
  });

  it('refuses versions without cryptographic assets', () => {
    expect(fail('{"bomFormat":"CycloneDX","specVersion":"1.5"}').title).toMatch(/1\.5 has no cryptographic assets/);
  });

  it('accepts a missing bomFormat when specVersion is present, with a notice', () => {
    const r = ok('{"specVersion":"1.7"}');
    expect(r.notices.join(' ')).toMatch(/no bomFormat/);
  });

  it.each([
    ['', /empty/],
    ['   ', /empty/],
    ['<?xml version="1.0"?><bom/>', /XML/],
    ['{"bomFormat":', /not valid JSON/],
    ['[1,2]', /not a CycloneDX BOM/],
    ['{"spdxVersion":"SPDX-2.3"}', /SPDX/],
    ['{"bomFormat":"Other","specVersion":"1.7"}', /not a CycloneDX BOM/],
    ['{"bomFormat":"CycloneDX"}', /version is missing/],
    ['{"bomFormat":"CycloneDX","specVersion":"one"}', /version is missing/],
  ])('refuses %j with a message that says why', (input, title) => {
    const r = fail(input);
    expect(r.title).toMatch(title);
    expect(r.message.length).toBeGreaterThan(10);
  });
});
