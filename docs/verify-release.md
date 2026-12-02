# Verifying a release

Do this before you install an update.

Nexio checks `kaffeindecaf/Nexio` for newer stable releases and prereleases with a published package for your platform. It runs a background check after startup and offers **Settings → About → Check for updates**. Checks use the browser's proxy configuration and send neither browsing cookies nor credentials.

**Download update** verifies the package size and SHA-256 digest before saving it. Builds with a trusted release key use the publisher-signed manifest and offer **View release** for legacy unsigned releases. Builds without an embedded key use the checksum published by GitHub when available. Choose a local downloads folder and a new file name.

For signed packages downloaded from the release page, use the steps below.

1. From the release page, download the asset you want plus `SHA256SUMS` and `SHA256SUMS.asc`.
2. Get the release public key and confirm its fingerprint through a channel the maintainers control before you import it.
3. In the download folder, run:

```sh
gpg --verify SHA256SUMS.asc SHA256SUMS
sha256sum --check --ignore-missing --strict SHA256SUMS
```

Only continue if GPG reports a valid signature from the expected key and your asset is marked `OK`.

Signed releases also publish `update-manifest.json` and `update-manifest.json.asc`. The manifest records the release version, package sizes, and the same SHA-256 digests by package type. Use `gpg --verify update-manifest.json.asc update-manifest.json` to verify the version and digest together.

Nexio 2.10.0 uses OpenPGP-signed checksums and an update manifest. Its Windows installer has no Authenticode signature, so Windows may show a SmartScreen warning. For installers with an Authenticode signature, run the following command in PowerShell 7. Expect `Valid` and compare the second line with the certificate fingerprint published for that release.

```powershell
$signature = Get-AuthenticodeSignature .\Nexio-Setup.exe
$signature.Status
if ($signature.Status -eq 'Valid') {
    $signature.SignerCertificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256)
}
```

Close Nexio before updating. Use the same installation scope on Windows, replace Nexio in Applications from the new DMG on macOS, or replace the AppImage or extracted files on Linux. An in-place upgrade under the same OS account keeps your existing profile. If the executable path changed on Linux, run the [desktop integration script](linux.md) again.
