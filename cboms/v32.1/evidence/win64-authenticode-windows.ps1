# Windows' own verdict on the release's Authenticode signatures, and
# whether the executables inside the installer are signed. Run on Windows:
#   powershell -ExecutionPolicy Bypass -File win64-authenticode-windows.ps1 `
#     -Release <folder with the release files> -Scratch <empty work folder> `
#     -SumsFile SHA256SUMS -Out win64-authenticode-windows.txt
# It unpacks the installer and both zips with 7-Zip into -Scratch; it never
# runs them.
param([string]$Release, [string]$Scratch, [string]$SumsFile, [string]$Out)
$ErrorActionPreference = "Stop"
$lines = New-Object System.Collections.Generic.List[string]
function Add([string]$t) { $lines.Add($t) }
$sevenZip = "C:\Program Files\7-Zip\7z.exe"

Add "# Windows' verification of the v32.1 Authenticode signatures"
Add "# (made by win64-authenticode-windows.ps1, next to this file)"
Add "#"
Add "# Made $(Get-Date -Format 'yyyy-MM-dd') on $((Get-CimInstance Win32_OperatingSystem).Caption) $([Environment]::OSVersion.Version),"
Add "# with Get-AuthenticodeSignature (Windows PowerShell $($PSVersionTable.PSVersion)), which checks"
Add "# each signature against its file and the chain against Windows' trust store."
Add "# Files from the release folder, each checked against evidence/SHA256SUMS first;"
Add "# the archives unpacked with 7-Zip ($((Get-Item $sevenZip).VersionInfo.ProductVersion))."
Add ""

$sums = @{}
foreach ($l in Get-Content $SumsFile) {
  if ($l -match '^([0-9a-f]{64})\s+\*?(.+)$') { $sums[$Matches[2]] = $Matches[1] }
}

Add "## Release files"
foreach ($n in "bitcoin-32.1-win64-setup.exe", "bitcoin-32.1-win64.zip", "bitcoin-32.1-win64-unsigned.zip") {
  $h = (Get-FileHash (Join-Path $Release $n) -Algorithm SHA256).Hash.ToLower()
  $ok = if ($sums[$n] -eq $h) { "matches SHA256SUMS" } else { "DOES NOT MATCH SHA256SUMS" }
  Add "$n  $h  $ok"
}
Add ""

function Show-Signature($files, $base) {
  foreach ($f in $files) {
    $sig = Get-AuthenticodeSignature $f.FullName
    $rel = $f.FullName.Substring($base.Length).TrimStart('\')
    $signer = if ($sig.SignerCertificate) { $sig.SignerCertificate.GetNameInfo("SimpleName", $false) } else { "-" }
    $stamp = if ($sig.TimeStamperCertificate) { $sig.TimeStamperCertificate.GetNameInfo("SimpleName", $false) } else { "-" }
    Add ("{0,-34} {1,-10} signer: {2}; timestamp: {3}" -f $rel, $sig.Status, $signer, $stamp)
  }
}

$signedZip = Join-Path $Scratch "win64-signed"
if (-not (Test-Path $signedZip)) { & $sevenZip x -y "-o$signedZip" (Join-Path $Release "bitcoin-32.1-win64.zip") | Out-Null }

Add "## The installer"
Show-Signature @(Get-Item (Join-Path $Release "bitcoin-32.1-win64-setup.exe")) $Release
$sig = Get-AuthenticodeSignature (Join-Path $Release "bitcoin-32.1-win64-setup.exe")
Add ""
Add "Signer chain (as Windows built it):"
$chain = New-Object System.Security.Cryptography.X509Certificates.X509Chain
$chain.ChainPolicy.RevocationMode = "NoCheck"
[void]$chain.Build($sig.SignerCertificate)
foreach ($e in $chain.ChainElements) {
  $c = $e.Certificate
  Add ("  {0}  key: {1} {2} bits  signed with: {3}  valid to: {4:yyyy-MM-dd}" -f $c.Subject, $c.PublicKey.Oid.FriendlyName, $c.PublicKey.Key.KeySize, $c.SignatureAlgorithm.FriendlyName, $c.NotAfter)
}
Add "Timestamp chain:"
$chain = New-Object System.Security.Cryptography.X509Certificates.X509Chain
$chain.ChainPolicy.RevocationMode = "NoCheck"
[void]$chain.Build($sig.TimeStamperCertificate)
foreach ($e in $chain.ChainElements) {
  $c = $e.Certificate
  Add ("  {0}  key: {1} {2} bits  signed with: {3}  valid to: {4:yyyy-MM-dd}" -f $c.Subject, $c.PublicKey.Oid.FriendlyName, $c.PublicKey.Key.KeySize, $c.SignatureAlgorithm.FriendlyName, $c.NotAfter)
}
Add ""

Add "## Executables in bitcoin-32.1-win64.zip"
Show-Signature @(Get-ChildItem $signedZip -Recurse -Include *.exe, *.dll | Sort-Object FullName) $signedZip
Add ""

$nsis = Join-Path $Scratch "nsis-extract"
if (-not (Test-Path $nsis)) { & $sevenZip x -y "-o$nsis" (Join-Path $Release "bitcoin-32.1-win64-setup.exe") | Out-Null }
Add "## Files inside the installer (unpacked, not run)"
Show-Signature @(Get-ChildItem $nsis -Recurse -Include *.exe, *.dll | Sort-Object FullName) $nsis
Add ""

$unsigned = Join-Path $Scratch "win64-unsigned"
if (-not (Test-Path $unsigned)) { & $sevenZip x -y "-o$unsigned" (Join-Path $Release "bitcoin-32.1-win64-unsigned.zip") | Out-Null }
Add "## The installer's executables against bitcoin-32.1-win64-unsigned.zip's (SHA-256)"
foreach ($f in Get-ChildItem $nsis -Recurse -Filter *.exe | Sort-Object Name) {
  $h = (Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLower()
  $twin = Get-ChildItem $unsigned -Recurse -Filter $f.Name | Select-Object -First 1
  if ($twin) {
    $t = (Get-FileHash $twin.FullName -Algorithm SHA256).Hash.ToLower()
    $same = if ($t -eq $h) { "identical" } else { "DIFFERENT" }
    Add ("{0,-20} {1}  {2} to the unsigned zip's" -f $f.Name, $h, $same)
  } else {
    Add ("{0,-20} {1}  not in the unsigned zip" -f $f.Name, $h)
  }
}
Add ""
Add "contrib/guix/libexec/codesign.sh signs the installer and the zip's executables only;"
Add "the installer packs the unsigned builds. The `$PLUGINSDIR DLLs are NSIS's own plugins,"
Add "which the installer unpacks to a temporary folder while it runs."
Add ""
Add "The chains above are the ones Windows built from its own store. The signature itself"
Add "carries Sectigo Public Time Stamping Root R46 as cross-signed by USERTrust RSA"
Add "Certification Authority (valid to 2038-01-18; win64-setup.authenticode.txt), for"
Add "Windows installations without the self-signed R46; this one used the self-signed R46."

[IO.File]::WriteAllText($Out, (($lines -join "`n") + "`n"), (New-Object System.Text.UTF8Encoding($false)))
