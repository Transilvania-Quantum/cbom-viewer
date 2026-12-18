#!/bin/sh
# Does GnuPG accept a signature made by a signing subkey that has since
# expired? A throwaway key in a throwaway keyring, with faked clocks:
# an RSA-4096 primary key without expiry, an RSA-2048 signing subkey that
# expires after a year, a signature made while the subkey was valid, then
# verification today. Then the two builders' keys from guix.sigs, listed.
#   sh expired-subkey-test.sh <guix.sigs checkout>
set -eu
guix_sigs=$1
home=$(mktemp -d)
work=$(mktemp -d)
trap 'gpgconf --homedir "$home" --kill all 2>/dev/null; rm -rf "$home" "$work"' EXIT
g() { gpg --homedir "$home" --batch --pinentry-mode loopback --passphrase "" "$@"; }

echo "# Does GnuPG accept a signature from an expired signing subkey?"
echo "#"
echo "# Made $(date -u +%Y-%m-%d) with $(gpg --version | head -1), by expired-subkey-test.sh"
echo "# next to this file, in a throwaway keyring with a throwaway key; no builder's"
echo "# key signed anything."
echo
echo "## 1. A key made 2020-01-01: RSA-4096 primary (certify only), RSA-2048 signing subkey expiring 2021-01-01"
g --faked-system-time 20200101T120000 --quick-generate-key "Test Builder <test@example.invalid>" rsa4096 cert never 2>/dev/null
fpr=$(g --with-colons --list-keys test@example.invalid | awk -F: '/^fpr/ {print $10; exit}')
g --faked-system-time 20200102T120000 --quick-add-key "$fpr" rsa2048 sign 2021-01-01 2>/dev/null
g --with-colons --list-keys "$fpr" | awk -F: '/^(pub|sub)/ {
  printf "%s  %s bits  created %s  expires %s  usage %s\n", $1, $3, strftime("%Y-%m-%d", $6, 1), ($7 == "" ? "never" : strftime("%Y-%m-%d", $7, 1)), $12 }'
echo
echo "## 2. A signature made 2020-06-01, while the subkey was valid"
printf 'SHA256SUMS stand-in\n' > "$work/file"
g --faked-system-time 20200601T120000 --detach-sign --output "$work/file.asc" "$work/file" 2>/dev/null
g --list-packets "$work/file.asc" | grep -E "^:signature packet|digest algo|version 4|created" | sed 's/^/    /' | head -3
echo
echo "## 3. Verified today: the status lines verify.py reads (fingerprints shortened)"
g --status-fd 1 --verify "$work/file.asc" "$work/file" 2>"$work/err" \
  | grep -E "^\[GNUPG:\] (NEWSIG|GOODSIG|EXPKEYSIG|REVKEYSIG|BADSIG|ERRSIG|VALIDSIG|KEYEXPIRED|KEY_CONSIDERED)" \
  | awk '{ for (i = 1; i <= NF; i++) if (length($i) == 40 || length($i) == 16) $i = substr($i, 1, 8) "..."; print "    " $0 }' || true
echo "  and what a person sees:"
grep -E "Good signature|BAD signature|expired|Note" "$work/err" | sed -e 's/"Test Builder.*"/"Test Builder"/' -e 's/^/    /'
echo
echo "## 4. A new signature with the expired subkey, today"
if g --detach-sign --local-user "$fpr" --output "$work/new.asc" "$work/file" 2>"$work/err2"; then
  echo "    made (unexpected)"
else
  echo "    refused: $(grep -m1 -E 'skipped|unusable|No secret|expired|signing failed' "$work/err2" | sed 's/^gpg: //')"
fi
echo
echo "So GnuPG reports EXPKEYSIG for a signature made by a subkey that was valid"
echo "when it signed, with VALIDSIG and \"Good signature\"; it refuses only to make"
echo "new signatures with that subkey. contrib/verify-binaries/verify.py counts"
echo "EXPKEYSIG (and REVKEYSIG) as a good signature and logs a warning (lines"
echo "185-193 and 395-396 at v32.1), toward its default of three good signatures."
echo "A forger who recovers an expired subkey's private key can therefore date a"
echo "signature before the expiry, and it counts."
echo
echo "## 5. The two builders' keys in guix.sigs ($(git -C "$guix_sigs" rev-parse --short=8 HEAD), $(git -C "$guix_sigs" log -1 --format=%cs))"
for name in guggero benthecarman; do
  echo "### builder-keys/$name.gpg"
  gpg --with-colons --show-keys "$guix_sigs/builder-keys/$name.gpg" 2>/dev/null | awk -F: '
    /^(pub|sub)/ { kind = $1; valid = ($2 == "e" ? "expired" : $2 == "r" ? "revoked" : "valid"); bits = $3; algo = ($4 == 1 ? "RSA" : $4 == 22 ? "EdDSA" : $4 == 18 ? "ECDH" : "algo " $4);
                   created = strftime("%Y-%m-%d", $6, 1); expires = ($7 == "" ? "never" : strftime("%Y-%m-%d", $7, 1)); use = $12; next }
    /^fpr/ && kind != "" { printf "    %s  %s-%s  %s  created %s  expires %s  %s  usage %s\n", kind, algo, bits, $10, created, expires, valid, (use == "" ? "-" : use); kind = "" }'
done
echo
echo "Usage letters: c certify, s sign, e encrypt, a authenticate; capitals, on pub,"
echo "sum up the key's usable subkeys; - is none. GnuPG checks a signature by any of these"
echo "subkeys that has s; guggero's RSA-2048 signing subkey 03DB6322267C373B is the"
echo "smallest. The release signatures were made with RSA-4096 and RSA-3072 keys"
echo "(SHA256SUMS.asc.list-packets.txt)."
