import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openText, type Prepared } from '../src/model/prepare';
import { categoryLabel, parseRun, parseWeakness, refSegments, splitSources } from '../src/model/tq';
import { applyFilters, emptyFilters } from '../src/ui/views/filters';
import { alg, bom, REF } from './helpers';

type J = Record<string, unknown>;

function prep(json: J, refDate = REF): Prepared {
  const r = openText(JSON.stringify(json), 'test.cdx.json', refDate);
  if (!r.ok) throw new Error(r.message);
  return r.prepared;
}

function prepFile(path: string): Prepared {
  const r = openText(readFileSync(path, 'utf8'), path.split('/').pop()!, REF);
  if (!r.ok) throw new Error(r.message);
  return r.prepared;
}

const props = (pairs: [string, string][]) => ({ properties: pairs.map(([name, value]) => ({ name, value })) });
const keyOf = (p: Prepared, ref: string) => p.model.byRef.get(ref)!;
const factsOf = (p: Prepared, ref: string) => p.tq!.nodes.get(keyOf(p, ref))!;

describe('parsing values', () => {
  it('splits level sources at their URLs, keeping a title that holds "; "', () => {
    const v =
      'NIST SP 800-57 Part 1 Rev. 5, Table 2, https://doi.org/10.6028/NIST.SP.800-57pt1r5; NIST IR 8547, Tables 2, 4 and 8; quantum-vulnerable signatures are deprecated after 2030, https://doi.org/10.6028/NIST.IR.8547';
    const s = splitSources(v);
    expect(s).toHaveLength(2);
    expect(s[0]).toEqual({ text: 'NIST SP 800-57 Part 1 Rev. 5, Table 2', url: 'https://doi.org/10.6028/NIST.SP.800-57pt1r5' });
    expect(s[1].text).toBe('NIST IR 8547, Tables 2, 4 and 8; quantum-vulnerable signatures are deprecated after 2030');
    expect(s[1].url).toBe('https://doi.org/10.6028/NIST.IR.8547');
  });

  it('keeps sources without a URL', () => {
    expect(splitSources('SEC 2, section 2.4.1; RFC 7748')).toEqual([{ text: 'SEC 2, section 2.4.1' }, { text: 'RFC 7748' }]);
  });

  it('reads a weakness: id, text and CWE', () => {
    expect(parseWeakness('sha1-collisions: SHA-1 collisions are practical (SHAttered, 2017). (CWE-328)')).toEqual({
      id: 'sha1-collisions',
      text: 'SHA-1 collisions are practical (SHAttered, 2017).',
      cwe: ['CWE-328'],
    });
    expect(parseWeakness('no id or CWE here')).toEqual({ id: '', text: 'no id or CWE here', cwe: [] });
    expect(parseWeakness('x: two (CWE-1, CWE-22)').cwe).toEqual(['CWE-1', 'CWE-22']);
  });

  it('reads a run, with ";" inside a value', () => {
    const r = parseRun('aarch64-linux-gnu: runner=docker linux/arm64 (emulated); sha256_implementation=arm_shani(1way;2way); cpu_entropy=none');
    expect(r.build).toBe('aarch64-linux-gnu');
    expect(r.fields).toEqual([
      ['runner', 'docker linux/arm64 (emulated)'],
      ['sha256_implementation', 'arm_shani(1way;2way)'],
      ['cpu_entropy', 'none'],
    ]);
  });

  it('names categories in words', () => {
    expect(categoryLabel('consensus-signatures')).toBe('Consensus signatures');
    expect(categoryLabel('p2p-transport')).toBe('P2P transport');
    expect(categoryLabel('tls')).toBe('TLS');
  });

  it('links ids only inside parentheses, exactly and case-sensitively', () => {
    const ids: Record<string, string> = { sha256: 'k1', 'sha256-x86-avx2': 'k2', sha1: 'k3' };
    const segs = refSegments('SHA-256 (sha256) and sha1, with (sha256-x86-avx2 and SHA1 in x86_64 builds) and (wallet-encryption).', (id) =>
      ids[id] ? { key: ids[id] } : id === 'wallet-encryption' ? { category: id } : undefined,
    );
    expect(segs).toEqual([
      'SHA-256 (',
      { ref: 'sha256', key: 'k1' },
      ') and sha1, with (',
      { ref: 'sha256-x86-avx2', key: 'k2' },
      ' and SHA1 in x86_64 builds) and (',
      { ref: 'wallet-encryption', category: 'wallet-encryption' },
      ').',
    ]);
  });
});

describe('reading our properties', () => {
  it('reads nothing from a CBOM without them', () => {
    const p = prep(bom([alg('a', 'AES-128', {}, {}, props([['acme:cbom:category', 'x']]))]));
    expect(p.tq).toBeUndefined();
  });

  it('reads the internal:cbom: prefix, cbom-tools’ default', () => {
    const p = prep(bom([alg('a', 'AES-128', {}, {}, props([['internal:cbom:category', 'randomness']]))]));
    expect(p.tq?.prefix).toBe('internal:cbom:');
    expect(factsOf(p, 'a').category).toBe('randomness');
  });

  it('reads asset facts, and marks what it read', () => {
    const p = prep(
      bom([
        alg(
          'a',
          'Thing',
          {},
          {},
          props([
            ['tq:cbom:category', 'signing'],
            ['tq:cbom:basis', 'measured'],
            ['tq:cbom:builds', 'x86_64-linux-gnu, arm64-apple-darwin'],
            ['tq:cbom:builds:shown', 'none'],
            ['tq:cbom:catch-all-hits', '46'],
            ['tq:cbom:weakness', 'w1: Text. (CWE-306)'],
            ['tq:cbom:something-new', 'kept raw'],
          ]),
        ),
      ]),
    );
    const f = factsOf(p, 'a');
    expect(f.category).toBe('signing');
    expect(f.basis).toBe('measured');
    expect(f.builds).toEqual(['x86_64-linux-gnu', 'arm64-apple-darwin']);
    expect(f.shown).toEqual([]);
    expect(f.catchAll).toBe(46);
    expect(f.weaknesses.map((w) => w.id)).toEqual(['w1']);
    expect(f.read.size).toBe(6);
    const node = p.model.nodes.get(keyOf(p, 'a'))!;
    expect(node.properties.filter((x) => !f.read.has(x.ptr)).map((x) => x.name)).toEqual(['tq:cbom:something-new']);
  });

  it('orders categories by the checklist, then any others', () => {
    const p = prep(
      bom(
        [
          alg('a', 'AES-128', {}, {}, props([['tq:cbom:category', 'zeta']])),
          alg('b', 'AES-256', {}, {}, props([['tq:cbom:category', 'beta']])),
        ],
        {
          metadata: props([
            ['tq:cbom:checklist:beta', 'Answer (b).'],
            ['tq:cbom:checklist:tls', 'none, because no part speaks TLS.'],
            ['tq:cbom:checklist:beta:later', 'Not yet.'],
          ]),
        },
      ),
    );
    expect(p.tq!.categories).toEqual(['beta', 'tls', 'zeta']);
    expect(p.tq!.doc.checklist).toEqual([
      { category: 'beta', answer: 'Answer (b).', later: 'Not yet.' },
      { category: 'tls', answer: 'No part speaks TLS.', none: true },
    ]);
  });
});

describe('posture from the CBOM’s own statement', () => {
  const shor = (v = 'true') => props([['tq:cbom:levels:shor', v]]);

  it('makes an algorithm the table cannot rate Quantum-vulnerable, marked as stated', () => {
    const p = prep(bom([alg('a', 'MuHash3072', { primitive: 'hash' }, {}, shor())]));
    const r = p.postures.get(keyOf(p, 'a'))!;
    expect(r.p).toBe('vulnerable');
    expect(r.how).toBe('stated');
    expect(r.why).toContain('tq:cbom:levels:shor');
  });

  it('makes it Disallowed after 2035, like any quantum-vulnerable algorithm', () => {
    const p = prep(bom([alg('a', 'MuHash3072', { primitive: 'hash' }, {}, shor())]), '2036-01-01');
    expect(p.postures.get(keyOf(p, 'a'))!.p).toBe('disallowed');
  });

  it('never overrides the table; a contradiction is noted', () => {
    const p = prep(bom([alg('a', 'AES-256-GCM', {}, {}, shor())]));
    const r = p.postures.get(keyOf(p, 'a'))!;
    expect(r.p).toBe('safe');
    expect(r.how).toBe('derived');
    expect(r.notes.join(' ')).toContain('The table wins');
  });

  it('ignores levels:shor=false and other prefixes', () => {
    const p = prep(bom([alg('a', 'MuHash3072', { primitive: 'hash' }, {}, shor('false')), alg('b', 'MuHash3072', { primitive: 'hash' }, {}, props([['acme:levels:shor', 'true']]))]));
    expect(p.postures.get(keyOf(p, 'a'))!.p).toBe('unknown');
    expect(p.postures.get(keyOf(p, 'b'))!.p).toBe('unknown');
  });

  it('carries to keys made for that algorithm', () => {
    const p = prep(
      bom([
        alg('a', 'MuHash3072', { primitive: 'hash' }, {}, shor()),
        {
          type: 'cryptographic-asset',
          'bom-ref': 'k',
          name: 'key',
          cryptoProperties: { assetType: 'related-crypto-material', relatedCryptoMaterialProperties: { type: 'secret-key', algorithmRef: 'a' } },
        },
      ]),
    );
    expect(p.postures.get(keyOf(p, 'k'))!.p).toBe('vulnerable');
  });
});

describe('the Bitcoin Core v32.1 CBOM', () => {
  const p = prepFile('cboms/v32.1/cbom.cdx.json');
  const tq = p.tq!;
  const assetFacts = p.model.assets.map((a) => tq.nodes.get(a.key));

  it('uses tq:cbom: on every asset', () => {
    expect(tq.prefix).toBe('tq:cbom:');
    expect(assetFacts.every((f) => f?.category && f.basis && f.builds)).toBe(true);
  });

  it('has 15 categories in the checklist’s order, TLS among them with none found', () => {
    expect(tq.categories).toHaveLength(15);
    expect(tq.categories[0]).toBe('consensus-signatures');
    expect(tq.doc.checklist.find((c) => c.category === 'tls')).toMatchObject({ none: true });
    expect(tq.doc.checklist.find((c) => c.category === 'consensus-signatures')?.later).toMatch(/macOS and POWER/);
  });

  it('knows 23 assets by a run, 5 by the release and 70 from code and binaries', () => {
    const n = (b: string) => assetFacts.filter((f) => f?.basis === b).length;
    expect([n('measured'), n('observed'), n('inferred')]).toEqual([23, 5, 70]);
  });

  it('states 13 weaknesses, 12 with a CWE', () => {
    const w = assetFacts.flatMap((f) => f?.weaknesses ?? []);
    expect(w).toHaveLength(13);
    expect(w.filter((x) => x.cwe.length)).toHaveLength(12);
  });

  it('reads the analysis from the metadata', () => {
    const d = tq.doc;
    expect(d.builds).toHaveLength(8);
    expect(d.surfaces).toEqual(['binaries', 'code', 'release', 'runtime']);
    expect(d.code).toMatchObject({ inScope: 1216, scanned: 1210 });
    expect(d.code.include).toHaveLength(31);
    expect(d.code.exclude).toHaveLength(54);
    expect(d.release).toHaveLength(28);
    expect(d.release.every((a) => a.hash?.startsWith('sha256:'))).toBe(true);
    expect(d.binaries).toHaveLength(15);
    expect(d.runs.map((r) => r.build)).toHaveLength(5);
    expect(d.notRun.map((r) => r.build).sort()).toEqual(['arm64-apple-darwin', 'powerpc64-linux-gnu', 'x86_64-apple-darwin']);
    expect(d.unused).toHaveLength(4);
    expect(d.sourceCommit).toBe('f0de87f040621468b956f01f526a43a010310501');
    expect(d.read.size).toBe(p.model.doc.properties.length);
  });

  it('reads the tool image', () => {
    expect([...tq.images.values()][0]).toMatch(/^semgrep\/semgrep:/);
  });

  it('pins code links to the source commit', () => {
    expect(p.model.repo?.base).toBe('https://github.com/bitcoin/bitcoin/blob/f0de87f040621468b956f01f526a43a010310501/');
  });

  it('rates MuHash3072 Quantum-vulnerable from the CBOM’s statement, and nothing else changes', () => {
    const stated = p.model.assets.filter((a) => p.postures.get(a.key)!.how === 'stated');
    expect(stated.map((a) => a.ref)).toEqual(['muhash3072']);
  });

  it('links the assets a checklist answer names', () => {
    const answer = tq.doc.checklist.find((c) => c.category === 'consensus-signatures')!.answer!;
    const linked = refSegments(answer, (id) => (p.model.byRef.has(id) ? { key: p.model.byRef.get(id)! } : undefined)).filter((s) => typeof s !== 'string');
    expect(linked.map((s) => s.ref)).toEqual(['ecdsa-verify', 'schnorr-verify']);
  });

  it('filters by category, build and weakness', () => {
    const f = emptyFilters();
    f.category = new Set(['consensus-signatures']);
    expect(applyFilters(p, f).rows).toHaveLength(2);
    const g = emptyFilters();
    g.weakness = new Set(['yes']);
    expect(applyFilters(p, g).rows).toHaveLength(13);
    const h = emptyFilters();
    h.build = new Set(['x86_64-w64-mingw32']);
    const r = applyFilters(p, h);
    expect(r.rows.length).toBeGreaterThan(0);
    expect(r.rows.length).toBeLessThan(p.model.assets.length);
  });

  it('finds assets by category and weakness id', () => {
    expect(p.haystack.get(keyOf(p, 'sha1'))).toContain('sha1-collisions');
    expect(p.haystack.get(keyOf(p, 'ecdsa-verify'))).toContain('consensus signatures');
  });
});

describe('other deliverables', () => {
  it('reads a per-build CBOM’s build', () => {
    const p = prepFile('cboms/v32.1/builds/x86_64-w64-mingw32.cdx.json');
    expect(p.tq!.doc.build?.id).toBe('x86_64-w64-mingw32');
    expect(Object.fromEntries(p.tq!.doc.build!.fields)).toMatchObject({ os: 'windows', arch: 'x86_64', signing: 'Authenticode' });
  });

  it('reads the 1.6 copy’s note on evidence it leaves out', () => {
    const p = prepFile('cboms/v32.1/cbom-1.6.cdx.json');
    expect(factsOf(p, 'ecdsa-verify').outsideSource).toMatch(/^143 of 154 occurrences/);
  });
});
