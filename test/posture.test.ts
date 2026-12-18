import { describe, expect, it } from 'vitest';
import { alg, bom, cert, classify, material, open, openFile, postureOfRef, protocol } from './helpers';
import { localDay } from '../src/posture/posture';

describe('algorithms', () => {
  it.each([
    // NIST post-quantum standards
    ['ML-KEM-768', { algorithmFamily: 'ML-KEM' }, 'safe'],
    ['ML-DSA-65', { algorithmFamily: 'ML-DSA' }, 'safe'],
    ['SLH-DSA-SHA2-128s', {}, 'safe'],
    ['LMS', { algorithmFamily: 'LMS' }, 'safe'],
    // hybrids, judged on the post-quantum part
    ['X25519MLKEM768', {}, 'hybrid'],
    ['X-Wing', {}, 'hybrid'],
    // classical public key: Shor
    ['RSA-3072', {}, 'vulnerable'],
    ['ECDSA', { ellipticCurve: 'secp256r1' }, 'vulnerable'],
    ['Ed25519', {}, 'vulnerable'],
    ['X25519', {}, 'vulnerable'],
    ['ECDH', { algorithmFamily: 'ECDH', ellipticCurve: 'brainpoolP256r1' }, 'vulnerable'],
    // below NIST's minimum today
    ['RSA-1024', {}, 'disallowed'],
    ['ECDH', { algorithmFamily: 'ECDH', ellipticCurve: 'brainpoolP160r1' }, 'disallowed'],
    ['SHA-1', {}, 'disallowed'],
    ['MD5', {}, 'disallowed'],
    ['3DES-CBC', {}, 'disallowed'],
    ['RC4', {}, 'disallowed'],
    ['HMAC-MD5', {}, 'disallowed'],
    // symmetric and hashes at 128-bit strength or more
    ['AES-128-GCM', {}, 'safe'],
    ['AES-256-CBC', {}, 'safe'],
    ['SHA-256', {}, 'safe'],
    ['SHA3-512', {}, 'safe'],
    ['HMAC-SHA256', {}, 'safe'],
    ['ChaCha20-Poly1305', {}, 'safe'],
    // nothing to go on, or no published decision
    ['MurmurHash3', {}, 'unknown'],
    ['CRC-32', {}, 'unknown'],
    ['our-own-cipher', {}, 'unknown'],
    ['', {}, 'unknown'],
  ] as const)('%s %j → %s', (name, props, expected) => {
    expect(classify(name, props).p).toBe(expected);
  });

  it('identifies by algorithmFamily before the name', () => {
    const r = classify('fast-thing', { algorithmFamily: 'AES' });
    expect(r.p).toBe('safe');
    expect(r.ident).toMatch(/algorithmFamily/);
  });

  it('identifies by OID when there is no family', () => {
    const { model, postures } = open(bom([alg('a', 'some key', {}, { oid: '1.2.840.113549.1.1.1' })]));
    expect(postures.get(model.byRef.get('a')!)?.p).toBe('vulnerable');
  });

  it('names the standing of a symmetric algorithm NIST has not standardised', () => {
    const r = classify('ChaCha20', {});
    expect(r.p).toBe('safe');
    expect(`${r.why} ${r.nist ?? ''}`).toMatch(/not a NIST standard/);
  });

  it('never takes a posture from a stated quantum level alone', () => {
    expect(classify('our-own-kem', { nistQuantumSecurityLevel: 5 }).p).toBe('unknown');
  });

  it('notes a stated quantum level that contradicts the table, and keeps the table', () => {
    const r = classify('ML-KEM-768', { algorithmFamily: 'ML-KEM', nistQuantumSecurityLevel: 0 });
    expect(r.p).toBe('safe');
    expect(r.notes.length).toBeGreaterThan(0);
  });

  it('uses a stated classicalSecurityLevel for strength', () => {
    expect(classify('ECDH', { algorithmFamily: 'ECDH', classicalSecurityLevel: 80 }).p).toBe('disallowed');
  });

  it('keeps RSA without a key size Quantum-vulnerable, and says the size is missing', () => {
    const r = classify('RSA', {});
    expect(r.p).toBe('vulnerable');
    expect(r.notes.join(' ')).toMatch(/Key size not stated/);
  });

  it('gives every result a reason', () => {
    for (const name of ['AES-128', 'RSA-2048', 'MD5', 'X25519MLKEM768', 'thing']) expect(classify(name).why.length).toBeGreaterThan(10);
  });
});

describe('the reference date', () => {
  it('disallows 112-bit strength after 2030', () => {
    expect(classify('RSA-2048', {}, '2030-12-31').p).toBe('vulnerable');
    expect(classify('RSA-2048', {}, '2031-01-01').p).toBe('disallowed');
  });

  it('disallows quantum-vulnerable algorithms after 2035', () => {
    expect(classify('RSA-3072', {}, '2035-12-31').p).toBe('vulnerable');
    expect(classify('RSA-3072', {}, '2036-01-01').p).toBe('disallowed');
  });

  it('leaves quantum-safe algorithms alone', () => {
    expect(classify('AES-256-GCM', {}, '2040-01-01').p).toBe('safe');
  });

  it('is the local calendar day, not the UTC one', () => {
    expect(localDay(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31');
  });
});

describe('keys, certificates and protocols', () => {
  it('a key takes the posture of the algorithm it is for', () => {
    const m = open(bom([alg('ec', 'ECDSA', { ellipticCurve: 'secp256k1' }), material('k', 'wallet key', { type: 'private-key' }, [{ type: 'algorithm', ref: 'ec' }])]));
    const r = postureOfRef(m, 'k');
    expect(r.p).toBe('vulnerable');
    expect(r.how).toBe('inherited');
  });

  it('an RSA key below 112 bits of strength is Disallowed whatever its algorithm says', () => {
    const m = open(bom([alg('rsa', 'RSA'), material('k', 'old key', { type: 'public-key', size: 1024 }, [{ type: 'algorithm', ref: 'rsa' }])]));
    expect(postureOfRef(m, 'k').p).toBe('disallowed');
  });

  it('a certificate takes the worst of its signature algorithm and its key', () => {
    const m = open(
      bom([
        alg('sig', 'sha1WithRSAEncryption'),
        alg('rsa', 'RSA-2048'),
        material('pub', 'pub', { type: 'public-key', size: 2048 }, [{ type: 'algorithm', ref: 'rsa' }]),
        cert('c', 'Old root', { signatureAlgorithmRef: 'sig', subjectPublicKeyRef: 'pub' }),
      ]),
    );
    const r = postureOfRef(m, 'c');
    expect(r.p).toBe('disallowed');
    expect(r.parts.map((x) => x.p).sort()).toEqual(['disallowed', 'vulnerable']);
  });

  it('a handshake protocol whose key exchange is not stated is never Quantum-safe', () => {
    const m = open(bom([alg('aes', 'AES-128-GCM'), protocol('p', 'TLS 1.3', { type: 'tls', version: '1.3', cipherSuites: [{ name: 'TLS_AES_128_GCM_SHA256', algorithms: ['aes'] }] })]));
    const r = postureOfRef(m, 'p');
    expect(r.p).toBe('unknown');
    expect(r.parts.some((x) => x.label === 'key exchange (not stated)')).toBe(true);
  });

  it('a protocol with a hybrid group is Hybrid', () => {
    const m = open(
      bom([alg('aes', 'AES-128-GCM'), protocol('p', 'TLS 1.3', { type: 'tls', cipherSuites: [{ name: 'TLS_AES_128_GCM_SHA256', algorithms: ['aes'], tlsGroups: ['X25519MLKEM768'] }] })]),
    );
    expect(postureOfRef(m, 'p').p).toBe('hybrid');
  });

  it('classifies cipher suites by name when their algorithm references resolve to nothing', () => {
    const m = open(bom([protocol('p', 'TLS 1.2', { type: 'tls', cipherSuites: [{ name: 'TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256', algorithms: ['x', 'y'] }] })]));
    expect(postureOfRef(m, 'p').p).toBe('vulnerable');
  });

  it('a protocol with nothing linked is Not assessed, never safe', () => {
    const m = open(bom([protocol('p', 'Custom transport', { type: 'other' })]));
    expect(postureOfRef(m, 'p').p).toBe('unknown');
  });

  it('survives reference cycles', () => {
    const m = open(
      bom([
        material('a', 'a', { type: 'secret-key' }, [{ type: 'related-crypto-material', ref: 'b' }]),
        material('b', 'b', { type: 'secret-key' }, [{ type: 'related-crypto-material', ref: 'a' }]),
      ]),
    );
    expect(postureOfRef(m, 'a').p).toBe('unknown');
  });
});

describe('the Bitcoin Core CBOM', () => {
  const m = openFile('cboms/v32.1/cbom.cdx.json');
  it.each([
    ['ecdsa-verify', 'vulnerable'],
    ['sha1', 'disallowed'],
    ['x509-rsa-sha1-2048', 'disallowed'],
    ['cert-apple-root', 'disallowed'],
    ['x509-rsa-sha256-4096', 'vulnerable'],
    ['bip324-transport', 'vulnerable'],
    ['zmq-null', 'unknown'],
  ])('%s → %s', (ref, p) => {
    expect(postureOfRef(m, ref).p).toBe(p);
  });

  it('gives every asset a posture', () => {
    for (const a of m.model.assets) expect(m.postures.get(a.key)).toBeDefined();
  });
});
