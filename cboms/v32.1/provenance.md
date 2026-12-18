# Provenance: Bitcoin Core v32.1

Verified 2026-12-13 by Sorin Boloș, Transilvania Quantum. The release collector
(`v32.1/findings/release.json`) reads the outputs in `evidence/`; what the CBOM covers is in
[scope.yaml](scope.yaml), and the plan in [../PLAN.md](../PLAN.md).

## 1. Target

| Item | Value |
|---|---|
| Project | Bitcoin Core (`https://github.com/bitcoin/bitcoin`) |
| Release | v32.1, published 2026-10-27 |
| Tag | `v32.1` |
| Commit | `f0de87f040621468b956f01f526a43a010310501` |
| Tree-SHA512 (from tag message) | `2f756ad29ce1760c7fd23321e89c1ee3d5374faefc8ebc6238ad139a568f0aac4d82fba7589e8b48ad4075b29ddeeb66a51c12199ed46a5786f6d64d58e7bdc7` |

Why v32.1: it is the latest release at the time of analysis. v32.0 was tagged but never released
because of last-minute issues, so it is excluded.

## 2. Provenance

### 2.1 Tag signature

- Verified with `git tag -v v32.1`: good signature from "Michael Ford (bitcoin-otc) <fanquake@gmail.com>".
- Signature (from `gpg --list-packets`, see `evidence/tag-v32.1.list-packets.txt`):
  - OpenPGP v4 signature, sigclass 0x00
  - Public-key algorithm 1 = RSA (PKCS#1 v1.5), signing subkey RSA-4096
  - Digest algorithm 8 = SHA-256
  - Created 2026-10-26
  - Notation `manu=2,2.5+1.12,0,3` (meaning not confirmed; not used in the analysis)
- Signing key:
  - Primary: `E777299FC265DD04793070EB944D35F9AC3DB76A` (rsa4096, created 2013-04-10)
  - Signing subkey: `CFB16E21C950F67FA95E558F2EEB9F5CC09526C1` (rsa4096, created 2013-04-10)

### 2.2 How the key was checked

| Source | Primary fingerprint | Subkey | Result |
|---|---|---|---|
| A. `bitcoin-core/guix.sigs`, `builder-keys/fanquake.gpg` | `E777299F…AC3DB76A` | `CFB16E21…C09526C1` | Match |
| B. `https://github.com/fanquake.gpg` | Key ID `944D35F9AC3DB76A` only; GitHub could not export the key | n/a | Partial (64-bit ID matches) |
| C. `keys.openpgp.org` (retrieved into a separate keyring) | `E777299F…AC3DB76A` | `CFB16E21…C09526C1` | Match |
| D. `contrib/verify-commits/trusted-keys` in the Bitcoin repository | `E777299F…AC3DB76A` listed | (lists primaries only) | Match |

Limitation: A, B and D are all hosted on GitHub. C is an independent channel.

### 2.3 Git object hashes

Git identifies commits with SHA-1. Bitcoin Core's merge and release tooling adds a `Tree-SHA512`
line to signed merges and tags, so the signature also covers a SHA-512 hash of the whole source tree.

### 2.4 Release source tarball

Verified 2026-12-13. Files: `evidence/SHA256SUMS`, `SHA256SUMS.asc`, `SHA256SUMS.verify.txt`.

| Check | Result |
|---|---|
| Source | `https://bitcoincore.org/bin/bitcoin-core-32.1/bitcoin-32.1.tar.gz` (15,149,856 bytes) |
| SHA-256 | `a5f2f61e32cf7f790641c9ec306a3c88ca7b5a556946956b1f35ffd7e27813f9` |
| Matches `SHA256SUMS` | Yes (`sha256sum --check`: OK) |
| Signatures on `SHA256SUMS` | 8 in `SHA256SUMS.asc`, 8 good, 0 failed or unchecked |
| Matches the signed tag | Yes: byte-identical to `git archive --format=tar.gz --prefix=bitcoin-32.1/ v32.1` (same SHA-256, `cmp` reports no difference) |

Builders who signed. Evidence: `evidence/SHA256SUMS.asc.list-packets.txt` and `evidence/builder-keys.txt`.
Every signature is OpenPGP v4, RSA (PKCS#1 v1.5) with SHA-256, created 2026-10-27.

| Builder | Primary fingerprint | Signing key (size) | In `trusted-keys` | GitHub account key matches | Keyserver |
|---|---|---|---|---|---|
| Ava Chow (achow101) | `152812300785C96444D3334D17565732E08E5E41` | primary (RSA-4096) | Yes | No key published on GitHub | Match (keys.openpgp.org) |
| Ben Carman | `0AD83877C1F0CD1EE9BD660AD7CC770B81FD22A8` | primary (RSA-3072) | No | Yes | Match (keys.openpgp.org) |
| Michael Ford (fanquake) | `E777299FC265DD04793070EB944D35F9AC3DB76A` | subkey `CFB16E21…C09526C1` (RSA-4096) | Yes | Export failed (ID only) | Match (keys.openpgp.org) |
| Oliver Gugger | `F4FC70F07310028424EFC20A8E4256593F177720` | primary (RSA-4096) | No | Yes | Match (keys.openpgp.org) |
| Matthew Zipkin (pinheadmz) | `E61773CD6E01040E2F1BD78CE7E2984B6289C93A` | primary (RSA-4096) | No | Yes | Match (keys.openpgp.org) |
| Sebastian Kung (TheCharlatan / sedited) | `A8FC55F3B04BA3146F3492E79303B33A305224CB` | subkey `F2CFC4AB…91DB4173` (RSA-4096) | Yes | No key published on GitHub | Match (keys.openpgp.org) |
| Sjors Provoost | `ED9BDF7AD6A55E232E84524257FF9BDBCC301009` | primary (RSA-4096) | No | Yes | Match (keys.openpgp.org) |
| Will Clark (willcl-ark) | `67AA5B46E7AF78053167FE343B8F814A784218F8` | subkey `A0083660…45C17EA6` (RSA-4096) | No | Yes (incl. signing subkey) | Match (keys.openpgp.org) |

Notes:
- All 8 primary fingerprints match on keys.openpgp.org, retrieved by fingerprint into a separate
  keyring on a separate machine (`evidence/builder-keys-keyserver.txt`). The keyserver is the
  only source here not hosted on GitHub.
- Every builder's key is also confirmed by a GitHub-hosted source besides guix.sigs: the maintainers'
  `trusted-keys` list or the key on the builder's own GitHub account.
- Ben Carman's key: the keyserver copy carries an expiry of 2023-01-04, while the guix.sigs copy has
  no expiry (a newer self-signature). Verifying with the keyserver copy alone would report an expired
  key, although the release was signed on 2026-10-27. The guix.sigs copy is the current one.
- Oliver Gugger's key in guix.sigs also contains RSA-2048 signing and authentication subkeys; they
  expired in 2021. This release was signed with his RSA-4096 primary. The expired signing subkey
  still matters: GnuPG accepts a signature from an expired subkey if the signature is dated before
  the expiry (status `EXPKEYSIG`, "Good signature", with a note), and `verify-binaries` counts it as
  good, with a warning. So whoever recovers that RSA-2048 private key can forge his signature on any
  release, dated 2019–2021, and the weakest key verification accepts is RSA-2048 (112 bits), not
  RSA-3072. Tested 2026-12-15 with a throwaway key: `evidence/expired-subkey-test.txt`, made by
  `evidence/expired-subkey-test.sh`.
- Expiry dates of the signing keys range from none (fanquake, pinheadmz, Ben Carman) to 2034. Expiry
  limits how long a stolen key is useful classically; it does not reduce quantum exposure, because a
  forged signature can be dated inside the validity window.
- TheCharlatan's key appears twice in guix.sigs (`TheCharlatan.gpg` and `sedited.gpg`), same key.
- The notation `manu=2,2.5+1.12,0,3` appears on both fanquake's and pinheadmz's signatures, so it is
  not specific to one signer (likely added by signing software or a device; meaning not confirmed).

### 2.5 Release binaries

Verified 2026-12-13. macOS binaries are out of scope.

**Hashes.** All 22 non-debug artifacts listed in `SHA256SUMS` were downloaded from
`https://bitcoincore.org/bin/bitcoin-core-32.1/` and match (`sha256sum --check`: OK for all), so
every artifact is covered by the 8 builder signatures of section 2.4. Debug archives were not downloaded.

**Linux binaries** (x86_64, aarch64, ARM, RISC-V, POWER64): no code signature. Integrity rests only on
`SHA256SUMS` and the builders' OpenPGP signatures.

**Windows installer** `bitcoin-32.1-win64-setup.exe`: Authenticode signature, status Valid
(`Get-AuthenticodeSignature`). Evidence: `evidence/win64-setup.authenticode.txt` and `.p7`.

| Element | Value |
|---|---|
| File digest (Authenticode) | SHA-256 |
| Signing time | 2026-10-27 12:40:27 UTC |
| Signer | CN=Bitcoin Core Code Signing LLC (Lewes, Delaware, US); RSA-4096; certificate signed sha256WithRSA; valid 2024-05-22 to 2027-05-31; thumbprint `3A31CC9595E7A30096A8EA77F9DA2A6CB63F766F` |
| Issuing CA | DigiCert Trusted G4 Code Signing RSA4096 SHA384 2021 CA1; RSA-4096; sha384WithRSA; valid to 2036-04-28 |
| Root | DigiCert Trusted Root G4; RSA-4096; sha384WithRSA; valid to 2038-01-15 |
| Timestamp | Authenticode countersignature (PKCS#9), SHA-384 + RSA, 2026-10-27 12:40:28 UTC |
| Timestamp chain | Sectigo Public Time Stamping Signer R37 → CA R41 → Root R46 (cross-signed by USERTrust RSA Certification Authority); all RSA-4096, sha384WithRSA |

**Signed vs unsigned installer.** Cutting the signed installer back to the length of
`bitcoin-32.1-win64-setup-unsigned.exe` and zeroing the two header fields that signing changes
(PE checksum, security-directory entry) gives a file identical to the unsigned installer. So the
signed installer is exactly the reproducibly built unsigned installer plus an appended signature.

Notes:
- Every element of the Windows signing chain is RSA, so the whole chain is broken by Shor. Moving it
  to post-quantum signatures depends on Microsoft (Authenticode verification in Windows), the CAs
  (DigiCert, Sectigo) and the certificate holder, not on Bitcoin Core's code.
- The signing certificate expires on 2027-05-31; the timestamp keeps existing signatures valid after
  that date. A quantum attacker could forge both the code signature and the timestamp.

**Executables in `bitcoin-32.1-win64.zip`.** Windows binaries are not released as separate files, only
inside the installer and this zip (each with an `-unsigned` twin). The zip itself has no signature;
each executable inside it is signed individually. Evidence: `evidence/win64-zip-executables.txt`.

- All 8 executables (`bitcoin.exe`, `bitcoind.exe`, `bitcoin-qt.exe`, `bitcoin-cli.exe`,
  `bitcoin-wallet.exe`, `bitcoin-tx.exe`, `bitcoin-util.exe`, `libexec/test_bitcoin.exe`) carry an
  Authenticode signature from the same certificate as the installer (thumbprint `3A31CC95…B63F766F`),
  each with its own Sectigo timestamp, signed between 12:40:28 and 12:40:49 UTC on 2026-10-27.
- Each signed executable equals its unsigned twin plus the appended signature (same check as for the installer).
- On 2026-12-13 the signatures were parsed here, not cryptographically validated. Since then, the
  binaries collector's LIEF check found each signature consistent with its file, and on 2026-12-15
  Windows (`Get-AuthenticodeSignature`) found all 8 Valid, chains and timestamps included
  (`evidence/win64-authenticode-windows.txt`).
- The zip also ships `share/rpcauth/rpcauth.py`, the helper that generates salted HMAC-SHA256 RPC
  credentials (belongs with the RPC row in 4.5).

**Executables inside the installer** (resolved 2026-12-15; it was an open question). The installer
was signed at 12:40:27 UTC, before every executable in the zip, which suggested that the executables
it packs are the unsigned builds. They are. Unpacked with 7-Zip (not run), none of the installer's 7
executables, nor NSIS's 3 plugin DLLs, has a signature (`Get-AuthenticodeSignature`: NotSigned),
and each executable is byte for byte identical to its twin in `bitcoin-32.1-win64-unsigned.zip`.
`contrib/guix/libexec/codesign.sh` signs only the installer and the zip's executables. So a user who
installs with the installer gets unsigned programs: the installer's signature, checked when it runs,
is what vouches for them, and Windows can't check them once installed. The installer and all
8 executables of the zip are Valid. Evidence: `evidence/win64-authenticode-windows.txt`, made by
`evidence/win64-authenticode-windows.ps1`. On that machine Windows built the timestamp chain to the
self-signed Sectigo Public Time Stamping Root R46 in its own store (valid to 2046-03-22), not
through the USERTrust cross-certificate the signature carries.
