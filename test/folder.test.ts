import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chooseCbom, memoryFile, resolvePath, roleOf, stripFolder, type FileSet } from '../src/model/files';
import { parseInventory, parseMigration, parseScope } from '../src/model/deliverables';
import { compileMatcher, contextOf, pyRegex, type Finding, checkPasses } from '../src/model/findings';
import { readDeliverables, withDeliverables, type Deliverables } from '../src/model/folder';
import { openText, type Prepared } from '../src/model/prepare';
import { REF } from './helpers';

const DIR = 'cboms/v32.1';

function folderSet(dir: string): FileSet {
  const files: FileSet['files'] = new Map();
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else {
        const rel = relative(dir, p).replace(/\\/g, '/');
        files.set(rel, { path: rel, size: statSync(p).size, bytes: async () => new Uint8Array(readFileSync(p)) });
      }
    }
  };
  walk(dir);
  return { folder: 'v32.1', files };
}

let cached: { prep: Prepared; d: Deliverables } | undefined;
async function v321() {
  if (cached) return cached;
  const set = folderSet(DIR);
  const cbomPath = chooseCbom([...set.files.keys()])!;
  const r = openText(readFileSync(join(DIR, cbomPath), 'utf8'), cbomPath, REF);
  if (!r.ok) throw new Error(r.message);
  const d = (await readDeliverables(set, cbomPath, r.prepared))!;
  cached = { prep: withDeliverables(r.prepared, d), d };
  return cached;
}

describe('a folder of deliverables', () => {
  it('finds the CBOM: cbom.cdx.json at the top, not its 1.6 copy or a build’s', () => {
    expect(chooseCbom(['builds/x.cdx.json', 'cbom-1.6.cdx.json', 'cbom.cdx.json', 'report.md'])).toBe('cbom.cdx.json');
    expect(chooseCbom(['builds/x.cdx.json', 'cbom-1.6.cdx.json', 'app.cdx.json'])).toBe('app.cdx.json');
    expect(chooseCbom(['notes.md', 'export.json'])).toBe('export.json');
    expect(chooseCbom(['builds/x86.cdx.json', 'notes.md'])).toBe('builds/x86.cdx.json');
    expect(chooseCbom(['notes.md'])).toBeUndefined();
    expect(chooseCbom(['export.cdx'])).toBe('export.cdx');
  });

  it('knows each file by its path', () => {
    expect(roleOf('cbom.cdx.json', 'cbom.cdx.json')).toBe('cbom');
    expect(roleOf('cbom-1.6.cdx.json', 'cbom.cdx.json')).toBe('other-cbom');
    expect(roleOf('builds/arm64-apple-darwin.cdx.json')).toBe('build-cbom');
    expect(roleOf('migration.yaml')).toBe('decisions');
    expect(roleOf('summary.md')).toBe('document');
    expect(roleOf('findings/code.json')).toBe('findings');
    expect(roleOf('findings/code/semgrep.json')).toBe('other');
    expect(roleOf('evidence/SHA256SUMS')).toBe('evidence');
  });

  it('takes the folder’s name off paths picked with it, and resolves links inside it', () => {
    const s = stripFolder(['v32.1/cbom.cdx.json', 'v32.1/evidence/a.txt']);
    expect(s.folder).toBe('v32.1');
    expect(s.strip('v32.1/evidence/a.txt')).toBe('evidence/a.txt');
    expect(stripFolder(['a.json', 'b.yaml']).folder).toBeUndefined();
    expect(resolvePath('provenance.md', 'evidence/SHA256SUMS')).toBe('evidence/SHA256SUMS');
    expect(resolvePath('evidence/a.txt', '../summary.md')).toBe('summary.md');
    expect(resolvePath('README.md', '../METHOD.md')).toBeUndefined();
  });

  it('opens with the CBOM alone, and gives no deliverables', async () => {
    const set: FileSet = { files: new Map([['cbom.cdx.json', memoryFile('cbom.cdx.json', '{}')]]) };
    const r = openText(readFileSync(join(DIR, 'cbom.cdx.json'), 'utf8'), 'cbom.cdx.json', REF);
    if (!r.ok) throw new Error(r.message);
    expect(await readDeliverables(set, 'cbom.cdx.json', r.prepared)).toBeUndefined();
  });
});

describe('migration.yaml', () => {
  it('reads the 24 items in the report’s order: by group, then by status', async () => {
    const { d } = await v321();
    const m = d.migration!;
    expect(m.items).toHaveLength(24);
    expect(m.groups.map((g) => g.id)).toEqual(['key-exchange', 'signatures', 'symmetric', 'other']);
    expect(m.statuses.map((s) => s.id)).toEqual(['soft-fork', 'to-do', 'later', 'watch', 'theirs', 'done', 'note']);
    expect(m.statuses.filter((s) => s.act).map((s) => s.id)).toEqual(['soft-fork', 'to-do']);
    const n = (id: string) => m.items.find((i) => i.id === id)!.n;
    // The report's numbers.
    expect(n('p2p-v2-transport')).toBe(1);
    expect(n('i2p-lease-set-encryption')).toBe(2);
    expect(n('tor')).toBe(3);
    expect(n('consensus-signatures')).toBe(5);
    expect(n('exposed-public-keys')).toBe(7);
    expect(n('muhash')).toBe(12);
    expect(n('git-sha1')).toBe(13);
    expect(n('hash160-and-sha1')).toBe(21);
    expect(n('qt-hashes')).toBe(24);
    expect(m.wording.actHeading).toBe('What to change, most exposed first:');
    expect(m.wording.columns.wallet_iterations).toBe('Wallet key derivation rounds');
  });

  it('accounts for every asset of the CBOM, two of them in two items', async () => {
    const { d, prep } = await v321();
    expect(d.notInItems).toEqual([]);
    expect(d.unknownInItems).toEqual([]);
    expect(d.itemsOf.size).toBe(prep.model.assets.length);
    const twice = [...d.itemsOf].filter(([, l]) => l.length > 1).map(([k]) => k).sort();
    expect(twice).toEqual(['ed25519', 'secp256k1-public-keys', 'x25519']);
  });

  it('gives each inferred asset its reason, and the terms in order', async () => {
    const { d, prep } = await v321();
    const m = d.migration!;
    const inferred = prep.model.assets.filter((a) => prep.tq?.nodes.get(a.key)?.basis === 'inferred');
    expect(inferred).toHaveLength(70);
    expect(inferred.filter((a) => !m.inferred.has(a.key))).toEqual([]);
    expect(m.inferred.get('zmq-null')).toBe('No run configured a ZMQ endpoint.');
    expect(m.terms).toHaveLength(27);
    expect(m.terms[0].term).toBe('assumeutxo');
    expect(m.terms.map((t) => t.term)).toContain("Shor's algorithm");
  });

  it('puts the item’s words in the asset search', async () => {
    const { prep } = await v321();
    expect(prep.haystack.get('ellswift-ecdh')).toContain('encrypted connections between nodes');
  });

  it('falls back to report.py’s statuses, and keeps an item whose status is not named', () => {
    const r = parseMigration('groups: {a: A}\nitems:\n  - {id: x, group: a, status: to-do, title: X, assets: [k]}\n  - {id: y, group: a, status: odd, title: Y, assets: []}\n');
    expect(r.value!.statuses.map((s) => s.id)).toEqual(['to-do', 'later', 'watch', 'theirs', 'done', 'odd']);
    expect(r.value!.statuses[0].act).toBe(true);
    expect(r.problems).toHaveLength(1);
    expect(parseMigration('items: [').problems[0]).toMatch(/not valid YAML/);
    expect(parseMigration('- a\n- b\n').problems[0]).toMatch(/mapping/);
  });
});

describe('inventory.yaml and scope.yaml', () => {
  it('reads the inventory’s entries and their matchers', async () => {
    const { d } = await v321();
    const inv = d.inventory!;
    expect(inv.assets).toHaveLength(98);
    expect(inv.libraries).toHaveLength(16);
    expect(inv.falsePositives).toHaveLength(12);
    expect(inv.unused).toHaveLength(4);
    const ecdsa = inv.byId.get('ecdsa-verify')!;
    expect(ecdsa.matchers).toHaveLength(8);
    expect(ecdsa.matchers[0]).toEqual({ rule: 'c-secp256k1-call', 'fn~': 'secp256k1_ecdsa_(verify|signature_parse_compact|signature_normalize)', 'path~': '(?!src/key\\.cpp$).*' });
  });

  it('reads matcher values as text, as findings hold them', () => {
    const inv = parseInventory('assets:\n  - id: a\n    match: {rule: r, bits: 2048, on: true}\n').value!;
    expect(inv.assets[0].matchers[0]).toEqual({ rule: 'r', bits: '2048', on: 'true' });
  });

  it('reads the scope: the checklist’s questions, the builds, the output policy', async () => {
    const { d } = await v321();
    const s = d.scope!;
    expect(s.questions.size).toBe(15);
    expect(s.questions.get('tls')).toMatch(/^Does any part of the release terminate or originate TLS/);
    expect(s.builds).toHaveLength(8);
    expect(s.builds.find((b) => b.host === 'x86_64-w64-mingw32')).toMatchObject({ os: 'windows', installer: 'bitcoin-32.1-win64-setup.exe', signing: 'Authenticode' });
    expect(s.outputPolicy.never).toEqual(['key material', 'secret values', 'credentials', 'user data']);
    expect(s.analysis).toMatchObject({ date: '2026-12-16', authors: ['Sorin Boloș'], organization: 'Transilvania Quantum SRL', license: 'CC-BY-4.0' });
    expect(s.tlp).toBe('CLEAR');
    expect(s.catchAll).toBe('count');
    expect(parseScope('').problems[0]).toMatch(/empty/);
  });
});

describe('the findings', () => {
  it('matches as cbom-tools does: rule, file or folder, parameters, and patterns that fit the whole value', () => {
    const f = (path: string, params: Record<string, unknown>, rule = 'r'): Finding => ({ i: 0, surface: 'code', rule, kind: 'precise', path, params });
    expect(compileMatcher({ rule: 'r', path: 'src/leveldb/' })(f('src/leveldb/db.cc', {}))).toBe(true);
    expect(compileMatcher({ rule: 'r', path: 'src/leveldb' })(f('src/leveldb/db.cc', {}))).toBe(false);
    expect(compileMatcher({ rule: 'r', api: 'Hash' })(f('a', { api: 'Hash' }))).toBe(true);
    expect(compileMatcher({ rule: 'r', api: 'Hash' })(f('a', { api: 'HashX' }))).toBe(false);
    expect(compileMatcher({ rule: 'r', 'api~': 'Hash' })(f('a', { api: 'HashX' }))).toBe(false);
    expect(compileMatcher({ rule: 'r', 'api~': 'Hash.*' })(f('a', { api: 'HashX' }))).toBe(true);
    expect(compileMatcher({ rule: 'r', 'path~': '(?!src/key\\.cpp$).*' })(f('src/key.cpp', {}))).toBe(false);
    expect(compileMatcher({ rule: 'r', 'path~': '(?!src/key\\.cpp$).*' })(f('src/pubkey.cpp', {}))).toBe(true);
    expect(compileMatcher({ rule: 'q' })(f('a', {}))).toBe(false);
    expect(compileMatcher({ rule: 'r', 'n~': '\\d+' })(f('a', {}))).toBe(false);
    expect(pyRegex('(?i)sha(?P<n>\\d+)').test('SHA256')).toBe(true);
    expect(contextOf({ rule: 'r', params: { a: 'x', b: true, c: 3 } })).toBe('r: a=x b=True c=3');
    expect(contextOf({ rule: 'r', params: {} })).toBe('r');
  });

  it('finds every occurrence of the CBOM among the findings, and the inventory’s matchers agree', async () => {
    const { d } = await v321();
    const x = d.findings!;
    expect(x.files.map((f) => f.surface)).toEqual(['code', 'binaries', 'release', 'runtime']);
    expect(x.all).toHaveLength(10873);
    expect(x.check!.occurrences).toBe(9278);
    expect(x.check!.unmatched).toEqual([]);
    expect(x.check!.claimedNotCited).toEqual([]);
    expect(x.check!.citedNotClaimed).toEqual([]);
    expect(x.check!.catchAll).toEqual([]);
    expect(x.check!.badPatterns).toEqual([]);
    expect(checkPasses(x.check)).toBe(true);
  });

  it('says what became of each finding', async () => {
    const { d } = await v321();
    const x = d.findings!;
    const count = (fate: string) => x.fate.filter((f) => f === fate).length;
    expect(count('not-cited')).toBe(0);
    expect(count('evidence') + count('catch-all') + count('false-positive') + count('unused')).toBe(10873);
    expect(count('evidence')).toBe(8581);
    expect([count('catch-all'), count('false-positive'), count('unused')]).toEqual([1612, 496, 184]);
    // Catch-all findings counted toward an asset: as many as the CBOM's catch-all hits, less those also cited.
    expect(count('catch-all')).toBeGreaterThan(0);
    const fp = d.inventory!.falsePositives;
    expect(x.claims.get(fp[fp.length - 1])!.length).toBeGreaterThan(0);
    expect(d.inventory!.unused.every((u) => x.claims.get(u)!.length > 0)).toBe(true);
  });

  it('lists an asset’s catch-all hits, as many as the CBOM counts, and a library’s, which it doesn’t', async () => {
    const { d, prep } = await v321();
    for (const a of prep.model.assets) {
      const stated = prep.tq?.nodes.get(a.key)?.catchAll ?? 0;
      expect([a.key, d.findings!.byNode.get(a.key)?.catchAll.length ?? 0]).toEqual([a.key, stated]);
    }
    expect(d.findings!.byNode.get('libsecp256k1')!.catchAll).toHaveLength(71);
    expect(prep.tq?.nodes.get('libsecp256k1')?.catchAll).toBeUndefined();
  });

  it('reads the tools, files, executables and runs of each surface', async () => {
    const { d } = await v321();
    const [code, binaries, release, runtime] = d.findings!.files;
    expect(code.tools[0]).toMatchObject({ name: 'semgrep', version: '1.182.1' });
    expect(code.files).toMatchObject({ inScope: 1216, scanned: 1210 });
    expect(code.files!.notScanned).toHaveLength(6);
    expect(binaries.executables).toHaveLength(79);
    expect(binaries.artifacts).toHaveLength(15);
    expect(release.artifacts).toHaveLength(28);
    expect(runtime.runs).toHaveLength(5);
    expect(runtime.skipped).toHaveLength(3);
  });

  it('reads one build’s CBOM with the same folder: that build’s findings, and the self-check still holds', async () => {
    const set = folderSet(DIR);
    const path = 'builds/x86_64-w64-mingw32.cdx.json';
    const r = openText(readFileSync(join(DIR, path), 'utf8'), path, REF);
    if (!r.ok) throw new Error(r.message);
    const d = (await readDeliverables(set, path, r.prepared))!;
    expect(r.prepared.tq?.doc.build?.id).toBe('x86_64-w64-mingw32');
    const x = d.findings!;
    expect(x.all.every((f) => typeof f.params.host !== 'string' || f.params.host === 'x86_64-w64-mingw32')).toBe(true);
    expect(x.all.length).toBeLessThan(10873);
    expect(checkPasses(x.check)).toBe(true);
    // Findings claimed for assets of other builds are said to be so, not left unaccounted for.
    expect(x.fate.filter((f) => f === 'not-cited')).toHaveLength(0);
    const elsewhere = x.all.filter((f) => x.fate[f.i] === 'elsewhere');
    expect(elsewhere.length).toBeGreaterThan(0);
    expect(elsewhere.every((f) => (x.claimedBy.get(f.i) ?? []).some((e) => e.id && !r.prepared.model.byRef.has(e.id)))).toBe(true);
    expect(elsewhere.some((f) => x.claimedBy.get(f.i)!.some((e) => e.id === 'sha256-arm-shani'))).toBe(true);
    // Assets of other builds are in items but not in this CBOM.
    expect(d.unknownInItems.map((u) => u.id)).toContain('sha256-arm-shani');
    expect(d.notInItems).toEqual([]);
  });
});
