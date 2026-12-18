import { describe, expect, it } from 'vitest';
import { alg, bom, cert, material, open, openFile, protocol } from './helpers';
import { repoFromPurl } from '../src/model/build';
import { groupedConnections, providedBy, providersOf } from '../src/model/links';
import { sourcesOf } from '../src/model/citations';

describe('nodes and keys', () => {
  it('keys assets by bom-ref, never by name', () => {
    const { model } = open(bom([alg('a1', 'SHA-256'), alg('a2', 'SHA-256')]));
    expect(model.assets.map((a) => a.key)).toEqual(['a1', 'a2']);
    expect(model.assets.map((a) => a.name)).toEqual(['SHA-256', 'SHA-256']);
  });

  it('keeps both objects of a duplicated bom-ref, and says so', () => {
    const { model } = open(bom([alg('x', 'AES-128'), alg('x', 'AES-256')]));
    expect(model.assets.map((a) => a.key)).toEqual(['x', 'x#2']);
    expect(model.byRef.get('x')).toBe('x');
    const f = model.findings.find((f) => /used by 2 objects/.test(f.text));
    expect(f?.level).toBe('warning');
    expect(f?.keys).toEqual(['x', 'x#2']);
  });

  it('gives an object without bom-ref a key from its position, and notes that nothing can link to it', () => {
    const { model } = open(bom([{ type: 'cryptographic-asset', name: 'AES', cryptoProperties: { assetType: 'algorithm' } }]));
    expect(model.assets[0].key).toBe('@/components/0');
    expect(model.findings.some((f) => /no bom-ref/.test(f.text))).toBe(true);
  });

  it('reads nested components and services, and the system from metadata.component', () => {
    const { model } = open(
      bom(
        [{ type: 'library', 'bom-ref': 'lib', name: 'libcrypto', components: [alg('inner', 'AES-256-GCM')] }],
        {
          metadata: { component: { type: 'application', 'bom-ref': 'app', name: 'App', version: '1.0' } },
          services: [{ 'bom-ref': 'svc', name: 'API', services: [{ 'bom-ref': 'svc2', name: 'Inner API' }] }],
        },
      ),
    );
    expect(model.system?.key).toBe('app');
    expect(model.assets.map((a) => a.key)).toEqual(['inner']);
    expect(model.assets[0].parent).toBe('lib');
    expect(model.others.map((n) => n.key).sort()).toEqual(['lib', 'svc', 'svc2']);
  });

  it('marks an asset with no assetType as unknown, with a finding', () => {
    const { model } = open(bom([{ type: 'cryptographic-asset', 'bom-ref': 'q', name: 'Q' }]));
    expect(model.assets[0].asset?.assetType).toBe('unknown');
    expect(model.findings.some((f) => /no cryptoProperties\.assetType/.test(f.text))).toBe(true);
  });

  it('shows absent fields as absent, not as empty strings', () => {
    const { model } = open(bom([alg('a', 'AES', { primitive: '', mode: 'gcm' })]));
    expect(model.assets[0].asset?.algorithm?.primitive).toBeUndefined();
    expect(model.assets[0].asset?.algorithm?.mode).toBe('gcm');
  });
});

describe('links', () => {
  const doc = bom([
    alg('rsa', 'RSA-2048', { primitive: 'signature' }),
    alg('sha256rsa', 'sha256WithRSAEncryption', { primitive: 'signature' }),
    material('pub', 'Server public key', { type: 'public-key', size: 2048 }, [{ type: 'algorithm', ref: 'rsa' }]),
    cert('ca', 'Root CA', { subjectName: 'CN=Root CA, O=Example', issuerName: 'CN=Root CA, O=Example' }),
    cert('leaf', 'Leaf', { subjectName: 'CN=leaf', issuerName: 'O=Example,CN=Root CA', signatureAlgorithmRef: 'sha256rsa', subjectPublicKeyRef: 'pub' }, [
      { type: 'certificate', ref: 'ca' },
    ]),
    protocol('tls', 'TLS 1.3', { type: 'tls', version: '1.3', cipherSuites: [{ name: 'TLS_AES_128_GCM_SHA256', algorithms: ['nowhere'] }] }, [
      { type: 'certificate', ref: 'leaf' },
    ]),
  ]);

  it('reads what each link means from the field and the types at both ends', () => {
    const { model } = open(doc);
    const rels = (from: string) => model.links.filter((l) => l.from === from).map((l) => `${l.rel}:${l.toRef}`);
    expect(rels('pub')).toEqual(['key-for:rsa']);
    expect(rels('leaf')).toEqual(['issued-by:ca', 'signed-with:sha256rsa', 'certifies-key:pub']);
    expect(rels('tls')).toContain('uses:leaf');
  });

  it('keeps a reference that resolves to nothing, and reports it', () => {
    const { model } = open(doc);
    const d = model.links.find((l) => l.toRef === 'nowhere');
    expect(d?.to).toBeUndefined();
    expect(d?.detail).toBe('TLS_AES_128_GCM_SHA256');
    expect(model.findings.some((f) => /nothing in the document has/.test(f.text) && f.text.includes('“nowhere”'))).toBe(true);
  });

  it('computes back-links, named for the direction they are read in', () => {
    const { model } = open(doc);
    const rsa = model.nodes.get('rsa')!;
    const groups = groupedConnections(model, rsa).map((g) => g.label);
    expect(groups).toContain('Its keys');
  });

  it('reads the deprecated 1.6 reference fields as the same links', () => {
    const v16 = bom(
      [
        alg('rsa', 'RSA-2048'),
        {
          type: 'cryptographic-asset',
          'bom-ref': 'key',
          name: 'key',
          cryptoProperties: { assetType: 'related-crypto-material', relatedCryptoMaterialProperties: { type: 'public-key', algorithmRef: 'rsa' } },
        },
        {
          type: 'cryptographic-asset',
          'bom-ref': 'p',
          name: 'TLS',
          cryptoProperties: { assetType: 'protocol', protocolProperties: { type: 'tls', cryptoRefArray: ['rsa'] } },
        },
      ],
      {},
      '1.6',
    );
    const { model } = open(v16);
    expect(model.links.map((l) => `${l.from}-${l.rel}-${l.toRef}`)).toEqual(['key-key-for-rsa', 'p-uses-rsa']);
    expect(model.notices.join(' ')).toMatch(/1\.6/);
  });

  it('notes deprecated fields in a 1.7 document', () => {
    const { model } = open(bom([alg('rsa', 'RSA-2048', { curve: 'P-256' })]));
    expect(model.findings.some((f) => /curve/.test(f.text))).toBe(true);
  });
});

describe('dependencies and compositions', () => {
  const doc = bom([{ type: 'library', 'bom-ref': 'lib', name: 'libcrypto' }, { type: 'library', 'bom-ref': 'other', name: 'zlib' }, alg('aes', 'AES-256-GCM')], {
    metadata: { component: { type: 'application', 'bom-ref': 'app', name: 'App' } },
    dependencies: [
      { ref: 'app', dependsOn: ['lib', 'ghost'] },
      { ref: 'lib', provides: ['aes'] },
    ],
    compositions: [{ aggregate: 'complete', assemblies: ['app'], dependencies: ['app'] }],
  });

  it('reads providers in both directions', () => {
    const { model } = open(doc);
    expect(providersOf(model, model.nodes.get('aes')!).map((n) => n.key)).toEqual(['lib']);
    expect(providedBy(model, model.nodes.get('lib')!).map((n) => n.key)).toEqual(['aes']);
  });

  it('tells a component with no graph entry (unknown) from one with an empty entry', () => {
    const { model } = open(doc);
    expect(model.hasDependencies).toBe(true);
    expect(model.inGraph.has('lib')).toBe(true);
    expect(model.inGraph.has('other')).toBe(false);
  });

  it('reads composition completeness', () => {
    const { model } = open(doc);
    expect(model.compositionOf.get('app')).toBe('complete');
  });

  it('reports a dependency on a bom-ref nothing has', () => {
    const { model } = open(doc);
    expect(model.findings.some((f) => f.text.includes('“ghost”'))).toBe(true);
  });
});

describe('citations', () => {
  it('finds the source of a field by its JSON Pointer, or the nearest cited ancestor', () => {
    const { model } = open(
      bom([alg('a', 'AES', { primitive: 'ae' })], {
        metadata: { tools: { components: [{ type: 'application', 'bom-ref': 'tool:scanner', name: 'Scanner' }] } },
        citations: [{ 'bom-ref': 'c1', pointers: ['/components/0/cryptoProperties'], attributedTo: 'tool:scanner', timestamp: '2026-12-01T00:00:00Z' }],
      }),
    );
    const s = sourcesOf(model, '/components/0/cryptoProperties/algorithmProperties/primitive');
    expect(s.map((x) => x.name)).toEqual(['Scanner']);
    expect(s[0].label).toBe('scanner');
    expect(sourcesOf(model, '/components/0/name')).toEqual([]);
  });
});

describe('repository links', () => {
  it('builds a blob URL from a versioned GitHub, GitLab or Bitbucket purl', () => {
    expect(repoFromPurl('pkg:github/bitcoin/bitcoin@v32.1')?.base).toBe('https://github.com/bitcoin/bitcoin/blob/v32.1/');
    expect(repoFromPurl('pkg:gitlab/group/project@1.0')?.base).toMatch(/^https:\/\/gitlab\.com\/group\/project\/-\/blob\/1\.0\/$/);
    expect(repoFromPurl('pkg:github/bitcoin/bitcoin')).toBeUndefined();
    expect(repoFromPurl('pkg:npm/left-pad@1.0.0')).toBeUndefined();
  });
});

describe('the real CBOMs', () => {
  it('reads the 1.6 edition of a CBOM into the same assets, and its 1.6 reference fields into links the 1.7 edition also has', () => {
    const a = openFile('cboms/v32.1/cbom.cdx.json').model;
    const b = openFile('cboms/v32.1/cbom-1.6.cdx.json').model;
    expect(b.assets.map((x) => x.key)).toEqual(a.assets.map((x) => x.key));
    // 1.6 has one algorithmRef where 1.7 lists several, and this edition has no dependencies,
    // so the 1.6 links are a subset of the 1.7 ones.
    const crypto = (m: typeof a) =>
      new Set(m.links.filter((l) => l.rel !== 'related' && l.rel !== 'provides' && l.rel !== 'depends-on').map((l) => `${l.from} ${l.rel} ${l.toRef}`));
    const in16 = crypto(b);
    const in17 = crypto(a);
    expect(in16.size).toBeGreaterThan(20);
    expect([...in16].filter((x) => !in17.has(x))).toEqual([]);
  });
});
