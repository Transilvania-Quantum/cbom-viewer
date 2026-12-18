# Bitcoin Core 32.1: post-quantum readiness, summary

**Sorin Boloș, Transilvania Quantum** · [transilvania-quantum.com](https://transilvania-quantum.com)
15 December 2026 · Draft for review, revised after a first review · TLP:CLEAR · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

This summary is written for people. The [detailed report](report.md), and the CBOM it rests on, are generated from reviewed decision files and the collected evidence; [METHOD.md](../METHOD.md) explains how.

## What was analysed

Bitcoin Core 32.1, the release published on 27 October 2026 (tag `v32.1`, commit `f0de87f`), as it is shipped: the source at the signed tag, all eight release builds (Linux on five architectures, Windows, macOS on two), their release signatures, and five of the builds running on a private test network. The result is a Cryptography Bill of Materials (CBOM) in CycloneDX 1.7 with 98 cryptographic assets, each with its evidence, the builds that contain it and who can change it.

The source, the source tarball and every release file were verified against the maintainers' and builders' signatures before the analysis ([provenance.md](provenance.md)).

## What matters

*Context.* On 2 December 2026, the NSA, CISA and the White House's Office of the National Cyber Director said that AI companies had disclosed discoveries affecting some cryptography in use. They assessed these as no immediate and widespread threat, and urged a faster move to post-quantum cryptography. The NSA's companion advisory, "Immediate Actions to Push Toward Post-Quantum", makes an inventory of the algorithms each system uses its first action; this CBOM is that inventory for Bitcoin Core. On 5 December, Anthropic and OpenAI said their researchers had found weaknesses in some of the cryptography that protects the internet; they named no algorithms and published no details. Bitcoin developers are responding as if secp256k1 may be affected (point 1). The security levels in this CBOM are NIST's published ones. If the claimed weaknesses apply to elliptic curves or RSA, the same assets this CBOM lists as breakable by a quantum computer could be exposed sooner, and by classical means.

**1. Coins whose public key is visible can be stolen once a large quantum computer exists, or sooner if secp256k1 is weakened classically, and no release of Bitcoin Core can fix that alone.**
Every spend is authorised by an ECDSA or Schnorr signature on the secp256k1 curve, which Shor's algorithm breaks. Coins whose public key is already on the chain are exposed for as long as they sit there: early pay-to-public-key outputs, every Taproot output, and every address that has been spent from before. Coins behind a hash (P2PKH, P2WPKH, P2SH, P2WSH) reveal their key only when they are spent, and are then exposed until the spend confirms. The fix is a soft fork that adds a post-quantum signature scheme, followed by owners moving their coins, and a decision about coins nobody moves. BIP 360 (P2MR, a Draft) defines an output type with no public key in it, and a group of Bitcoin developers, responding to the claimed breakthrough, is drafting the signatures to go in it: SHRINCS, a hash-based scheme, with P-521 options ("Design for a Bitcoin cryptography upgrade", Delving Bitcoin, December 2026). This needs the whole network, not one project.

**2. The wallet sometimes reveals public keys earlier than it has to, and that is within Bitcoin Core's reach today.**
New addresses hide their key by default (P2WPKH, confirmed on every build that ran), with four exceptions:
- signing a message with an address (`signmessage`) reveals that address's public key;
- an extended public key (xpub), given to a watch-only wallet or printed by `listdescriptors`, reveals every key below it;
- a PSBT the wallet makes names the public keys of its inputs and of the outputs it owns, change included, to whoever receives it;
- after paying a Taproot address, the change goes to a Taproot output.

Warnings and documentation would reduce the first three. The fourth is a deliberate privacy choice, so changing it is a trade-off for the wallet's developers.

**3. Peer-to-peer traffic recorded today can be decrypted later, but what it reveals is limited.**
Bitcoin Core encrypts connections between nodes by default (BIP324), with a key exchange on secp256k1. Someone who records that traffic now could decrypt it with a future quantum computer. It would reveal which node first sent a transaction, and when, which an observer running many nodes can often learn today without breaking anything. So it is not urgent. Unlike signatures, it needs no soft fork: nodes can negotiate a new transport with a hybrid key exchange (ML-KEM-768 beside the current one), as TLS already does. The design discussion started on the bitcoin-dev list in May 2026; there is no BIP yet.

## Also worth knowing

- **The release's signatures all rest on RSA**, which a quantum computer could forge: the builders' and maintainers' OpenPGP keys (RSA-3072 and RSA-4096), Windows code signing (RSA-4096) and macOS code signing (RSA-2048). One builder's key also holds an RSA-2048 signing subkey that expired in 2021, and GnuPG still accepts a signature from it if the signature is dated before the expiry, so the weakest key a verifier accepts is RSA-2048. Moving these depends on GnuPG, Microsoft, Apple and the certificate authorities. Meanwhile, Bitcoin Core's reproducible builds let anyone rebuild the release and compare hashes without trusting a signature.
- **Tor, I2P and CJDNS connections** rest on Ed25519 and X25519, and, for older I2P routers, ElGamal, all of which Shor's algorithm breaks. Their migration is mostly for the Tor, I2P and cjdns projects. Bitcoin Core chooses which key and encryption types it asks for: it can drop ElGamal, and ask for I2P's hybrid ML-KEM types once routers support them.
- **What is already safe**: SHA-256 in consensus and proof of work, wallet encryption (AES-256), the transport's ChaCha20-Poly1305, and the HMAC-based RPC passwords. Grover's algorithm at most weakens them, and they keep a comfortable margin.
- **Timelines**: NIST's final transition report (IR 8547, October 2026) deprecates every quantum-vulnerable signature and key exchange after 2030 and disallows them after 2035, whatever the key size.

## Found on the way, not about quantum computers

- **The Windows installer is signed, but the programs it installs are not**: they are the unsigned builds, byte for byte, so Windows can't check them once installed. The executables in the zip archive are signed.
- **The macOS signing certificate and the Apple CA that issued it both expire on 1 February 2027**, so releases signed after that need a new certificate.
- **Connections to older peers are unencrypted** (the v1 protocol).
- **RPC, REST and ZMQ are unencrypted**, so RPC credentials cross the network in the clear if RPC is opened to other hosts.
- **The wallet's passphrase derivation is not memory-hard**, so weak passphrases are cheap to guess.
- **160-bit address hashes give only 80-bit collision resistance** when several parties build one P2SH script.

## Limits

- One release, as shipped. Other node software, wallets, hardware wallets, Lightning and exchanges are out of scope.
- Five of the eight builds were run, on regtest and offline: the macOS and POWER builds could not run here, and no Tor, I2P or cjdns router took part. Assets that were not seen at work are marked "inferred", with the reason.
- How much bitcoin sits in outputs with an exposed public key is not measured yet; it needs a synced mainnet node.
- Security levels follow NIST (SP 800-57, IR 8547, FIPS 186-5 and 203–205), SEC 2 and RFC 7748, each cited in `levels.yaml`. For tools reading the CBOM: NIST's category 0 also covers hashes weak for classical reasons, such as SHA-1, so to list what a quantum computer breaks, select on the `tq:cbom:levels:shor` property, not on category 0.
- This is a draft. It has not been reviewed by Bitcoin Core's developers. Corrections are welcome, and anything that looks like a security problem goes to the Bitcoin Core project privately first.
