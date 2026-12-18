/**
 * TQ's classification table: what an algorithm is, for the purpose of
 * quantum posture. Keyed by the CycloneDX 1.7 algorithmFamily values
 * (cryptography-defs.schema.json), with name patterns for CBOMs that
 * leave the family out.
 *
 * The posture itself is decided in classify.ts from these classes; this file
 * only says what each algorithm is. docs/posture.md explains the choices.
 */

export type PkKind = 'RSA' | 'FFC' | 'EC' | 'pairing' | 'PAKE' | 'other';

export type AlgClass =
  /** Post-quantum public-key algorithm. */
  | { k: 'pq'; std?: string; name: string }
  /** Classical public-key cryptography: Shor's algorithm breaks it. */
  | { k: 'pk'; kind: PkKind; name: string }
  /** Symmetric, hash or derived-key algorithm. approved: a NIST standard. */
  | { k: 'sym'; approved: boolean; std?: string; name: string; bits?: number }
  /** Broken or too weak classically, whatever a quantum computer does. */
  | { k: 'weak'; name: string; why: string }
  /** Combines a post-quantum and a classical algorithm. */
  | { k: 'hybrid'; name: string; pq: string }
  /** Not something NIST rates: non-cryptographic checksums, generic constructions. */
  | { k: 'unrated'; name: string; why: string };

const pq = (name: string, std?: string): AlgClass => ({ k: 'pq', name, std });
const pk = (name: string, kind: PkKind): AlgClass => ({ k: 'pk', name, kind });
const sym = (name: string, approved: boolean, std?: string, bits?: number): AlgClass => ({ k: 'sym', name, approved, std, bits });
const weak = (name: string, why: string): AlgClass => ({ k: 'weak', name, why });
const unrated = (name: string, why: string): AlgClass => ({ k: 'unrated', name, why });

const BLOCK64 = 'A 64-bit block cipher: SP 800-131A disallows TDEA, the 64-bit block cipher NIST approved, for encryption after 2023.';

/** Every algorithmFamily of CycloneDX 1.7 (and later additions known to the viewer). */
export const FAMILIES: Record<string, AlgClass> = {
  // post-quantum
  'ML-KEM': pq('ML-KEM', 'FIPS 203'),
  'ML-DSA': pq('ML-DSA', 'FIPS 204'),
  'SLH-DSA': pq('SLH-DSA', 'FIPS 205'),
  LMS: pq('LMS', 'NIST SP 800-208'),
  XMSS: pq('XMSS', 'NIST SP 800-208'),
  Falcon: pq('Falcon (FN-DSA)', 'selected by NIST; FIPS 206 (FN-DSA)'),
  HQC: pq('HQC', 'selected by NIST for standardisation (2025)'),
  'Classic-McEliece': pq('Classic McEliece'),
  FrodoKEM: pq('FrodoKEM'),
  BIKE: pq('BIKE'),
  'Composite-ML-DSA': { k: 'hybrid', name: 'Composite ML-DSA', pq: 'ML-DSA' },

  // classical public key
  DSA: pk('DSA', 'FFC'),
  ECDH: pk('ECDH', 'EC'),
  ECDSA: pk('ECDSA', 'EC'),
  ECIES: pk('ECIES', 'EC'),
  EdDSA: pk('EdDSA', 'EC'),
  ElGamal: pk('ElGamal', 'FFC'),
  FFDH: pk('FFDH', 'FFC'),
  MQV: pk('MQV', 'FFC'),
  'RSAES-OAEP': pk('RSAES-OAEP', 'RSA'),
  'RSAES-PKCS1': pk('RSAES-PKCS1', 'RSA'),
  'RSASSA-PKCS1': pk('RSASSA-PKCS1', 'RSA'),
  'RSASSA-PSS': pk('RSASSA-PSS', 'RSA'),
  'RSA-X931': pk('RSA-X931', 'RSA'),
  SM2: pk('SM2', 'EC'),
  SM9: pk('SM9', 'pairing'),
  BLS: pk('BLS', 'pairing'),
  X3DH: pk('X3DH', 'EC'),
  HPKE: pk('HPKE', 'EC'),
  'J-PAKE': pk('J-PAKE', 'PAKE'),
  SPAKE2: pk('SPAKE2', 'PAKE'),
  SPAKE2PLUS: pk('SPAKE2+', 'PAKE'),
  SRP: pk('SRP', 'PAKE'),
  OPAQUE: pk('OPAQUE', 'PAKE'),

  // NIST-approved symmetric, hash and key derivation
  AES: sym('AES', true, 'FIPS 197'),
  'SHA-2': sym('SHA-2', true, 'FIPS 180-4'),
  'SHA-3': sym('SHA-3', true, 'FIPS 202'),
  HMAC: sym('HMAC', true, 'FIPS 198-1'),
  CMAC: sym('CMAC', true, 'NIST SP 800-38B'),
  HKDF: sym('HKDF', true, 'NIST SP 800-56C'),
  PBKDF2: sym('PBKDF2', true, 'NIST SP 800-132'),
  SP800_108: sym('SP 800-108 KDF', true, 'NIST SP 800-108'),
  'SP800-108': sym('SP 800-108 KDF', true, 'NIST SP 800-108'),
  CTR_DRBG: sym('CTR_DRBG', true, 'NIST SP 800-90A'),
  HMAC_DRBG: sym('HMAC_DRBG', true, 'NIST SP 800-90A'),
  Hash_DRBG: sym('Hash_DRBG', true, 'NIST SP 800-90A'),
  Ascon: sym('Ascon', true, 'NIST SP 800-232', 128),
  PBMAC1: sym('PBMAC1', true, 'NIST SP 800-132'),
  PBES2: sym('PBES2', true, 'NIST SP 800-132'),
  'IKE-PRF': sym('IKE PRF', true),

  // symmetric and hash, not NIST standards, sound at their usual sizes
  ChaCha: sym('ChaCha', false, undefined, 256),
  ChaCha20: sym('ChaCha20', false, undefined, 256),
  Salsa20: sym('Salsa20', false, undefined, 256),
  Poly1305: sym('Poly1305', false),
  BLAKE2: sym('BLAKE2', false),
  BLAKE3: sym('BLAKE3', false),
  CAMELLIA: sym('Camellia', false),
  ARIA: sym('ARIA', false),
  SEED: sym('SEED', false, undefined, 128),
  SM3: sym('SM3', false, undefined, 128),
  SM4: sym('SM4', false, undefined, 128),
  Serpent: sym('Serpent', false),
  Twofish: sym('Twofish', false),
  RC6: sym('RC6', false),
  CAST6: sym('CAST6', false),
  Whirlpool: sym('Whirlpool', false, undefined, 256),
  UMAC: sym('UMAC', false),
  ZUC: sym('ZUC', false),
  SNOW3G: sym('SNOW 3G', false, undefined, 128),
  MILENAGE: sym('MILENAGE', false, undefined, 128),
  TUAK: sym('TUAK', false),
  HC: sym('HC', false),
  RABBIT: sym('Rabbit', false, undefined, 128),
  Argon2: sym('Argon2', false),
  scrypt: sym('scrypt', false),
  yescrypt: sym('yescrypt', false),
  bcrypt: sym('bcrypt', false),
  RIPEMD: sym('RIPEMD', false),

  // broken or too weak
  'SHA-1': weak('SHA-1', 'SHA-1 collisions are practical. SP 800-131A disallows SHA-1 for digital signatures, and NIST retires SHA-1 after 2030.'),
  MD2: weak('MD2', 'MD2 is broken and was never approved by NIST.'),
  MD4: weak('MD4', 'MD4 is broken and was never approved by NIST.'),
  MD5: weak('MD5', 'MD5 collisions are practical; it was never approved by NIST.'),
  DES: weak('DES', 'DES has a 56-bit key; NIST withdrew it in 2005.'),
  '3DES': weak('3DES', 'SP 800-131A disallows TDEA (3DES) for encryption after 2023.'),
  RC2: weak('RC2', BLOCK64),
  RC4: weak('RC4', 'RC4 has practical biases; RFC 7465 prohibits it in TLS.'),
  RC5: unrated('RC5', 'RC5 has variable parameters and no NIST rating.'),
  Blowfish: weak('Blowfish', BLOCK64),
  CAST5: weak('CAST5', BLOCK64),
  IDEA: weak('IDEA', BLOCK64),
  Skipjack: weak('Skipjack', 'Skipjack has an 80-bit key; SP 800-131A disallows it.'),
  'A5/1': weak('A5/1', 'A5/1 is broken in practice.'),
  'A5/2': weak('A5/2', 'A5/2 is broken in practice.'),
  CMEA: weak('CMEA', 'CMEA is broken in practice.'),
  PBES1: weak('PBES1', 'PBES1 uses DES or RC2 with MD2, MD5 or SHA-1; RFC 8018 recommends PBES2.'),
  PBKDF1: weak('PBKDF1', 'PBKDF1 uses MD2, MD5 or SHA-1 and limits its output; RFC 8018 recommends PBKDF2.'),
  '3GPP-XOR': weak('3GPP XOR', 'The 3GPP XOR algorithm is a test algorithm with no security.'),

  // not rated
  SipHash: unrated('SipHash', 'SipHash is a keyed hash for hash tables; no NIST publication rates it.'),
  Fortuna: unrated('Fortuna', 'A generator construction: its strength depends on the cipher and entropy behind it.'),
  Yarrow: unrated('Yarrow', 'A generator construction: its strength depends on the cipher and entropy behind it.'),
  GOST: unrated('GOST', 'GOST names several algorithms; the table rates the public-key ones only.'),
};

/** Families compared case-insensitively. */
const FAMILY_LOWER = new Map(Object.entries(FAMILIES).map(([k, v]) => [k.toLowerCase(), v]));
export function familyClass(family: string | undefined): AlgClass | undefined {
  return family ? FAMILY_LOWER.get(family.toLowerCase()) : undefined;
}

/**
 * Name patterns, tried in order on the upper-cased name with separators
 * removed ("compact": X25519MLKEM768) and with separators kept as "-" ("dashed").
 * Order matters: hybrids before their parts, HMAC before SHA-1, ECDSA before DSA.
 */
type NameRule = { re: RegExp; on: 'compact' | 'dashed'; cls: (m: RegExpExecArray) => AlgClass };

const PQ_KEM = '(?:MLKEM|KYBER)';
const PQ_SIG = '(?:MLDSA|DILITHIUM)';
const CLASSIC_KEX = '(?:X25519|X448|CURVE25519|CURVE448|SECP\\d+R1|P256|P384|P521|ECDHE?|BRAINPOOL\\w*?)';
const CLASSIC_SIG = '(?:RSA|ECDSA|ED25519|ED448|P256|P384|P521|BRAINPOOL)';

export const NAME_RULES: NameRule[] = [
  { re: /XWING/, on: 'compact', cls: () => ({ k: 'hybrid', name: 'X-Wing', pq: 'ML-KEM-768' }) },
  { re: new RegExp(`${CLASSIC_KEX}${PQ_KEM}|${PQ_KEM}\\d*${CLASSIC_KEX}`), on: 'compact', cls: (m) => ({ k: 'hybrid', name: 'hybrid key exchange', pq: /KYBER/.test(m[0]) ? 'Kyber' : 'ML-KEM' }) },
  { re: new RegExp(`${PQ_SIG}\\d*\\w*?${CLASSIC_SIG}|${CLASSIC_SIG}\\w*?${PQ_SIG}`), on: 'compact', cls: () => ({ k: 'hybrid', name: 'composite signature', pq: 'ML-DSA' }) },

  { re: /MLKEM/, on: 'compact', cls: () => pq('ML-KEM', 'FIPS 203') },
  { re: /KYBER/, on: 'compact', cls: () => pq('Kyber', 'the pre-standard form of ML-KEM (FIPS 203)') },
  { re: /MLDSA/, on: 'compact', cls: () => pq('ML-DSA', 'FIPS 204') },
  { re: /DILITHIUM/, on: 'compact', cls: () => pq('Dilithium', 'the pre-standard form of ML-DSA (FIPS 204)') },
  { re: /SLHDSA/, on: 'compact', cls: () => pq('SLH-DSA', 'FIPS 205') },
  { re: /SPHINCS/, on: 'compact', cls: () => pq('SPHINCS+', 'the pre-standard form of SLH-DSA (FIPS 205)') },
  { re: /FNDSA|FALCON/, on: 'compact', cls: () => pq('Falcon (FN-DSA)', 'selected by NIST; FIPS 206 (FN-DSA)') },
  { re: /XMSS/, on: 'compact', cls: () => pq('XMSS', 'NIST SP 800-208') },
  { re: /(^|-)(LMS|HSS)(-|$)/, on: 'dashed', cls: () => pq('LMS', 'NIST SP 800-208') },
  { re: /(^|-)HQC(-|\d|$)/, on: 'dashed', cls: () => pq('HQC', 'selected by NIST for standardisation (2025)') },
  { re: /FRODO/, on: 'compact', cls: () => pq('FrodoKEM') },
  { re: /MCELIECE/, on: 'compact', cls: () => pq('Classic McEliece') },
  { re: /(^|-)BIKE(-|$)/, on: 'dashed', cls: () => pq('BIKE') },
  { re: /NTRU/, on: 'compact', cls: () => pq('NTRU') },

  { re: /HMAC.*MD[245]|MD[245].*HMAC/, on: 'compact', cls: () => weak('HMAC-MD5', 'HMAC with MD5: MD5 was never approved by NIST.') },
  { re: /HMAC|HKDF|PBKDF2|KMAC|CMAC|GMAC/, on: 'compact', cls: (m) => sym(m[0], true, { HMAC: 'FIPS 198-1', HKDF: 'NIST SP 800-56C', PBKDF2: 'NIST SP 800-132', KMAC: 'NIST SP 800-185', CMAC: 'NIST SP 800-38B', GMAC: 'NIST SP 800-38D' }[m[0]]) },
  { re: /(CTR|HMAC|HASH)DRBG/, on: 'compact', cls: (m) => sym(`${m[1]}_DRBG`, true, 'NIST SP 800-90A') },

  { re: /(^|-)MD[245](-|$)|^MD[245]|WITHMD5|MD5WITH/, on: 'dashed', cls: () => weak('MD5', 'MD5 collisions are practical; it was never approved by NIST.') },
  { re: /SHA-?1(?!\d)|SHA1(?!\d)/, on: 'dashed', cls: () => weak('SHA-1', 'SHA-1 collisions are practical. SP 800-131A disallows SHA-1 for digital signatures, and NIST retires SHA-1 after 2030.') },
  { re: /(^|-)(3DES|TDEA|TRIPLEDES|DESEDE|DES-?EDE3?|DES3)(-|$)/, on: 'dashed', cls: () => FAMILIES['3DES'] },
  { re: /(^|-)DES(-|$)/, on: 'dashed', cls: () => FAMILIES.DES },
  { re: /(^|-)(RC4|ARCFOUR)(-|$)/, on: 'dashed', cls: () => FAMILIES.RC4 },
  { re: /(^|-)RC2(-|$)/, on: 'dashed', cls: () => FAMILIES.RC2 },
  { re: /BLOWFISH/, on: 'compact', cls: () => FAMILIES.Blowfish },
  { re: /(^|-)(CAST5|CAST-128|CAST128)(-|$)/, on: 'dashed', cls: () => FAMILIES.CAST5 },
  { re: /(^|-)IDEA(-|$)/, on: 'dashed', cls: () => FAMILIES.IDEA },

  { re: /ECDSA/, on: 'compact', cls: () => pk('ECDSA', 'EC') },
  { re: /ECDHE?|X25519|X448|CURVE25519|CURVE448/, on: 'compact', cls: () => pk('ECDH', 'EC') },
  { re: /ED25519|ED448|EDDSA/, on: 'compact', cls: () => pk('EdDSA', 'EC') },
  { re: /ECIES/, on: 'compact', cls: () => pk('ECIES', 'EC') },
  { re: /ECMQV|MQV/, on: 'compact', cls: () => pk('MQV', 'FFC') },
  { re: /SCHNORR|MUSIG|SECP\d+[RK]\d|PRIME\d+V\d|BRAINPOOL|(^|[^A-Z])EC(DSA|DH|C)?($|[^A-Z])/, on: 'compact', cls: () => pk('elliptic-curve cryptography', 'EC') },
  { re: /RSA/, on: 'compact', cls: () => pk('RSA', 'RSA') },
  { re: /(^|-)(DSA|DSS)(-|$)|DSAWITH|WITHDSA/, on: 'dashed', cls: () => pk('DSA', 'FFC') },
  { re: /ELGAMAL/, on: 'compact', cls: () => pk('ElGamal', 'FFC') },
  { re: /(^|-)(DH|DHE|FFDH|FFDHE\d*|DIFFIE-?HELLMAN)(-|$)/, on: 'dashed', cls: () => pk('FFDH', 'FFC') },
  { re: /(^|-)SM2(-|$)/, on: 'dashed', cls: () => pk('SM2', 'EC') },
  { re: /(^|-)BLS(\d|-|$)/, on: 'dashed', cls: () => pk('BLS', 'pairing') },

  { re: /AES/, on: 'compact', cls: () => FAMILIES.AES },
  { re: /SHA-?(224|256|384|512)|SHA2/, on: 'dashed', cls: () => FAMILIES['SHA-2'] },
  { re: /SHA3|SHAKE|CSHAKE|TUPLEHASH|PARALLELHASH/, on: 'compact', cls: () => FAMILIES['SHA-3'] },
  { re: /ASCON/, on: 'compact', cls: () => FAMILIES.Ascon },
  { re: /CHACHA/, on: 'compact', cls: () => FAMILIES.ChaCha20 },
  { re: /SALSA20|XSALSA/, on: 'compact', cls: () => FAMILIES.Salsa20 },
  { re: /POLY1305/, on: 'compact', cls: () => FAMILIES.Poly1305 },
  { re: /BLAKE3/, on: 'compact', cls: () => FAMILIES.BLAKE3 },
  { re: /BLAKE2/, on: 'compact', cls: () => FAMILIES.BLAKE2 },
  { re: /CAMELLIA/, on: 'compact', cls: () => FAMILIES.CAMELLIA },
  { re: /(^|-)ARIA(-|\d|$)/, on: 'dashed', cls: () => FAMILIES.ARIA },
  { re: /(^|-)SM3(-|$)/, on: 'dashed', cls: () => FAMILIES.SM3 },
  { re: /(^|-)SM4(-|$)/, on: 'dashed', cls: () => FAMILIES.SM4 },
  { re: /SERPENT/, on: 'compact', cls: () => FAMILIES.Serpent },
  { re: /TWOFISH/, on: 'compact', cls: () => FAMILIES.Twofish },
  { re: /WHIRLPOOL/, on: 'compact', cls: () => FAMILIES.Whirlpool },
  { re: /RIPEMD/, on: 'compact', cls: () => FAMILIES.RIPEMD },
  { re: /ARGON2/, on: 'compact', cls: () => FAMILIES.Argon2 },
  { re: /YESCRYPT/, on: 'compact', cls: () => FAMILIES.yescrypt },
  { re: /SCRYPT/, on: 'compact', cls: () => FAMILIES.scrypt },
  { re: /BCRYPT/, on: 'compact', cls: () => FAMILIES.bcrypt },

  { re: /SIPHASH/, on: 'compact', cls: () => FAMILIES.SipHash },
  {
    re: /(^|-)(CRC|CRC-?\d+C?|ADLER-?32|MURMUR\w*|XXHASH\w*|XXH\d+|FNV\w*|CITYHASH|FARMHASH|XOSHIRO\w*|XORSHIFT\w*|MT19937|MERSENNE\w*)(-|$)/,
    on: 'dashed',
    cls: () => unrated('non-cryptographic algorithm', 'Not a cryptographic algorithm: a checksum, non-cryptographic hash or statistical generator.'),
  },
];

export function nameClass(name: string): AlgClass | undefined {
  const upper = name.toUpperCase();
  const dashed = upper.replace(/[^A-Z0-9]+/g, '-');
  const compact = upper.replace(/[^A-Z0-9]/g, '');
  for (const r of NAME_RULES) {
    const m = r.re.exec(r.on === 'compact' ? compact : dashed);
    if (m) return r.cls(m);
  }
  return undefined;
}

/** A few well-known OIDs, for CBOMs that identify algorithms by OID only. */
const OIDS: [RegExp, () => AlgClass][] = [
  [/^1\.2\.840\.113549\.1\.1\.(1|7|10|11|12|13|14)$/, () => pk('RSA', 'RSA')],
  [/^1\.2\.840\.113549\.1\.1\.(4|3|2)$/, () => FAMILIES.MD5],
  [/^1\.2\.840\.113549\.1\.1\.5$/, () => FAMILIES['SHA-1']],
  [/^1\.2\.840\.10045\.(2\.1|4\.\d+(\.\d+)?)$/, () => pk('ECDSA', 'EC')],
  [/^1\.3\.132\.0\.\d+$/, () => pk('elliptic-curve cryptography', 'EC')],
  [/^1\.3\.101\.(110|111)$/, () => pk('ECDH', 'EC')],
  [/^1\.3\.101\.(112|113)$/, () => pk('EdDSA', 'EC')],
  [/^1\.2\.840\.10040\.4\.[13]$/, () => pk('DSA', 'FFC')],
  [/^1\.2\.840\.10046\.2\.1$/, () => pk('FFDH', 'FFC')],
  [/^2\.16\.840\.1\.101\.3\.4\.4\.[1-3]$/, () => FAMILIES['ML-KEM']],
  [/^2\.16\.840\.1\.101\.3\.4\.3\.(1[7-9])$/, () => FAMILIES['ML-DSA']],
  [/^2\.16\.840\.1\.101\.3\.4\.3\.(2\d|3[0-5])$/, () => FAMILIES['SLH-DSA']],
  [/^2\.16\.840\.1\.101\.3\.4\.1\.\d+$/, () => FAMILIES.AES],
  [/^2\.16\.840\.1\.101\.3\.4\.2\.([1-6])$/, () => FAMILIES['SHA-2']],
  [/^2\.16\.840\.1\.101\.3\.4\.2\.([7-9]|1[0-2])$/, () => FAMILIES['SHA-3']],
  [/^1\.3\.14\.3\.2\.26$/, () => FAMILIES['SHA-1']],
  [/^1\.2\.840\.113549\.2\.5$/, () => FAMILIES.MD5],
  [/^1\.2\.840\.113549\.2\.(7|8|9|10|11)$/, () => FAMILIES.HMAC],
];

export function oidClass(oid: string | undefined): AlgClass | undefined {
  if (!oid) return undefined;
  const o = oid.replace(/^(urn:)?oid:/i, '').trim();
  for (const [re, cls] of OIDS) if (re.test(o)) return cls();
  return undefined;
}

/** Bits of classical security of an elliptic curve, from its name (half its size). */
export function curveStrength(curve: string): number | undefined {
  const c = curve.toLowerCase();
  if (/25519/.test(c)) return 128;
  if (/448/.test(c)) return 224;
  const m = /(?:p|secp|prime|brainpoolp|sect|c2pnb|c2tnb|wap-wsg-idm-ecid-wtls|bn|frp|gost|sm2p?)(\d{3})/.exec(c) ?? /(\d{3})/.exec(c);
  if (!m) return c.includes('sm2') ? 128 : undefined;
  const bits = Number(m[1]);
  return bits >= 160 && bits <= 640 ? Math.floor(bits / 2) : undefined;
}

/** Bits of classical security of an RSA or finite-field key (NIST SP 800-57 Part 1, Table 2). */
export function ffcStrength(bits: number): number {
  if (bits >= 15360) return 256;
  if (bits >= 7680) return 192;
  if (bits >= 3072) return 128;
  if (bits >= 2048) return 112;
  if (bits >= 1024) return 80;
  return Math.max(0, Math.round(bits / 16));
}
