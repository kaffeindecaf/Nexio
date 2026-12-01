# Contributing to Nexio

Thanks for helping out! Nexio is an Electron browser with a hand-written UI (no framework), so you can jump in with just HTML, CSS and JavaScript.

## Get it running

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone <this repo>
cd Nexio
npm install
npm start
```

If `npm start` says Electron is missing, run `node node_modules/electron/install.js` once (some npm setups block Electron's download script).

## How the code is laid out

| Path | What it is |
| --- | --- |
| `main.js` | Main process: windows (including torn-off tab windows), sessions, ad blocking, browser proxy, downloads, permissions, password vault and every IPC handler. |
| `preload.js` | The only bridge between the UI and the main process (`window.emi`). New IPC calls need a wrapper here. |
| `lib/` | Ad-block engine, built-in plugins (`plugins.js`), Chrome-extension loader, encrypted password vault, reader mode. |
| `src/index.html` | The browser window's layout and script order. |
| `src/renderer.js` | The core: tabs, navigation, address bar, settings and the internal pages (`emi://newtab`, `emi://settings`â€¦). |
| `src/nexio.js` â€¦ `src/nexio10.js` | Feature layers, one per release. Each one is a classic script that **wraps** earlier functions, for example `const base = updateTab; updateTab = function (t) { base(t); /* more */ };`. Add new features in the newest layer (or a new `nexioN.js`, added at the end of `index.html`). |
| `src/fx.js` | Canvas effects: live wallpapers (`FX.register(name, drawFn)`), the intro and the outro. |
| `src/styles.css` | All styles, appended per version. Every colour is a CSS variable so themes and Settings can restyle it live. |
| `build/` | App icon, installer artwork and the NSIS installer script. |
| `tests/` | Automated UI tours (see below). |
| `tor/` | The bundled Tor client for the browser proxy on Windows. |

### Rules of thumb

- Scripts share globals, so `const`/`let` names must be unique across all `src/*.js` files.
- Don't use a CSS class that already means something else (`pop` is the popover class, `tab` is a tab in the strip).
- Themes live in `THEMES` (colours) and `THEME_STYLES` (a `th-<style>` class on `<body>` for anything beyond colours). See `src/nexio6.js` and `src/nexio8.js` for full examples with their own new-tab scene (`FX.register` in `src/fx.js`).
- Never put user data in URLs, and keep pages sandboxed (`will-attach-webview` in `main.js`).

## Testing

`tests/run-tour.ps1` launches Nexio with a throwaway profile, runs a list of steps, saves a screenshot after each one and prints any errors:

```powershell
powershell -File tests\run-tour.ps1                                  # the main tour
powershell -File tests\run-tour.ps1 -Steps tests\tour26.json -Name t26
powershell -File tests\run-tour.ps1 -Steps tests\tour-security.json -Name security
```

Screenshots land in `tests/out/<name>/`. Look at them: a tour can pass while something looks wrong. Your real Nexio profile is never touched.

The security tour uses a local fixture and prints `SECURITY-TOUR-END` on completion. Check the log for any `step error` entries.

Run `node tests/credential-tour.js` in a desktop session with working secure storage to exercise password save and fill over HTTPS. Install OpenSSL or set `NEXIO_OPENSSL` to its executable path. The tour uses a temporary certificate and profile and checks the guest console for the fixture password.

## Building

```bash
npm run dist        # Windows installer -> dist/Nexio-Setup.exe
npm run dist:linux  # Linux AppImage + tar.gz (run on Linux)
```

Before cutting a release, protect the `v*` tags and require reviewers on the GitHub environments `windows-signing` and `release`. Set the Windows signing certificate and password as `WINDOWS_CERT` and `WINDOWS_CERT_PASSWORD` in `windows-signing`. In that environment, set `WINDOWS_SIGNER_SHA256` to the 64 hexadecimal digits of the signing certificate's SHA-256 fingerprint. Renew the fingerprint when rotating the certificate.

Set an ASCII-armored private signing key in the `RELEASE_GPG_PRIVATE_KEY` secret in `release`. If it has a passphrase, set `RELEASE_GPG_PASSPHRASE` there too. Set the repository variables `RELEASE_GPG_PUBLIC_KEY` to the ASCII-armored public key and `RELEASE_GPG_FINGERPRINT` to its 40-character fingerprint. Tagged builds embed the public key before packaging. Use the same fingerprint for signing and remove any conflicting environment variable. Publish the GPG public key, its fingerprint, and the Windows signing certificate fingerprint through a maintainer-controlled channel.

The [OpenPGP key for `kaffeindecaf/Nexio`](docs/nexio-release-signing.asc) has fingerprint `E936 0B57 4B20 577B 970D DB26 7143 9606 F72C 31B6`. Use it to verify that fork’s signed release metadata and checksums. The Windows installer has a separate code-signing identity.

Dependabot tracks Electron updates daily. The maintainer handling releases should triage known exploited engine issues the same day and test an upgrade with a copy of a profile from the previous release before tagging. Use a stable tag such as `v2.9.1` that matches `package.json`. The tag builds the Windows and Linux packages, verifies the Windows signatures, and signs the checksums and versioned update manifest before publication.

## Pull requests

1. Fork, then make a branch (`feature/tab-stacks`, `fix/split-view-resize`).
2. Keep each pull request to one thing, and describe what changed and how you tested it (a before/after screenshot helps a lot).
3. Run the main tour before you open it.

Made by emilio p (and kaffein), with help from everyone who contributes.
