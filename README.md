<p align="center">
  <img src="build/icon.png" width="92" height="92" alt="">
</p>

<h1 align="center">Nexio</h1>

<p align="center">A customizable desktop browser for Windows, macOS, and Linux, with split view, built-in tracker blocking, and a theme editor.</p>

<p align="center">
  <a href="https://github.com/kaffeindecaf/Nexio/releases"><strong>Download Nexio</strong></a>
  · <a href="#screenshots">Screenshots</a>
  · <a href="#privacy-and-security">Privacy and security</a>
  · <a href="#build-from-source">Build from source</a>
</p>

<p align="center">
  <img src="docs/screenshots/new-tab.webp" alt="Nexio’s Vice Sunset new-tab theme with a retro sunset, search field, and shortcut tiles">
  <br>
  <em>The new tab page with the Vice Sunset theme.</em>
</p>

## Download

Choose a package from [GitHub Releases](https://github.com/kaffeindecaf/Nexio/releases).

| Platform | Package |
| --- | --- |
| Windows 10 or 11, x64 | `Nexio-Setup.exe` |
| macOS 26 on Intel or Apple Silicon, macOS 27 on Apple Silicon | `Nexio-<version>-mac.dmg` |
| Linux, x64 | `Nexio-<version>.AppImage` or `Nexio-<version>.tar.gz` |

On Windows, choose **Only for me** for a per-user installation or **For all users** for a shared installation that requires administrator access. For an unattended per-user install, run `Nexio-Setup.exe /S /currentuser`.

On Windows 10, enable **Light glass (Windows 10)** under **Settings → Appearance → Glass** for a soft, static backdrop based on your desktop wallpaper. It starts off and pauses in Extreme mode or with a custom background covering Nexio.

Nexio checks for newer GitHub releases in the background after startup. The update notice offers a verified download when available, and you can also check in **Settings → About**. Install with the same OS account and profile to keep your browser data, persistent cookies, and saved passwords. [Update and verification instructions](docs/verify-release.md)

## Screenshots

### Split view

Read two pages side by side and drag the divider to resize them. Use **Workspaces** to save and reopen related tabs. Groups, vertical tabs, and tab search help you move between larger sets of pages.

![Nexio showing a sample trail journal and route guide side by side, with a draggable divider](docs/screenshots/split-view.webp)

### Theme Studio

Start with a built-in theme or write your own CSS, preview it live, and save it as a theme. You can also customize the new-tab background, fonts, cursor, and shortcut tiles.

![Theme Studio in Nexio Settings, with a CSS editor and buttons for live preview and saving a theme](docs/screenshots/theme-studio.webp)

### Browser proxy

Open **Settings → Browser proxy** to configure Tor or a custom proxy. The Tor panel shows which route it’s trying, why it switched, and its connection progress.

On a managed network, select **Custom proxy** and enter the protocol, host, and port supplied by the network administrator. Enable the proxy, then use **Proxy sign-in** if the HTTP or HTTPS proxy requires credentials. Nexio keeps those credentials in memory until the proxy changes or the app closes. Use **Check IP** to test the route after signing in.

Roblox lists Web Play Beta for eligible signed-in accounts in the latest Google Chrome on Windows, macOS, and Android. The regular **Play** button uses Roblox Player, which connects separately from Nexio. [Web Play Beta requirements](https://en.help.roblox.com/hc/en-us/articles/56268653893524-Play-Roblox-in-Your-Web-Browser-Web-Play-Beta) · [Roblox Player setup](https://en.help.roblox.com/hc/en-us/articles/204473560-How-to-Install-and-Play-Roblox)

Nexio’s browser proxy carries HTTPS and secure WebSocket traffic. Chromium’s HTTP/3 WebTransport requires a direct route from the browser. For permitted multiplayer traffic on a managed network, use the route provided by the network administrator, such as a system VPN that carries UDP. [Chromium WebTransport proxy handling](https://github.com/chromium/chromium/blob/main/net/quic/dedicated_web_transport_http3_client.cc#L761-L775) · [Roblox guidance for managed networks](https://en.help.roblox.com/hc/en-us/articles/115005744663-Troubleshooting-Education-Networks)

![Nexio’s Browser proxy settings showing Tor, custom proxy, and automatic Snowflake fallback controls](docs/screenshots/browser-proxy.webp)

## Everyday tools

| Task | Tool |
| --- | --- |
| Work across many tabs | Pin, group, search, or sleep tabs. Drag a tab into another Nexio window. |
| Read and review | Open local and web PDFs, switch to reader mode, or open the reading list with `Ctrl+Shift+L` to search saved pages, add study notes, and schedule reviews. |
| Resume a class or project | Open Workspaces with `Ctrl+Shift+Y`. Link a saved workspace to a reading-list topic to see its sources and notes, copy source links, and choose which tabs load when you reopen it. |
| Keep notes beside your work | Open **Notes** from the new-tab page, Bookmark Library, or Site Graph. Each sticky note saves its language setting. Choose **Plain text** for regular notes or a language like **Python** for syntax highlighting. Sidebar Quick notes also have a language selector. Use **Tab** to indent and **Shift+Tab** to outdent in code mode. |
| Talk to Slop | Enable Slop in **Settings → Slop**, then right-click him and choose **Say something**. Choose **Set weather city** to share a manually entered city with the weather provider for this Nexio window. [Weather data by Open-Meteo](https://open-meteo.com/) |
| Chat beside a page | Open **AI chat** with `Ctrl+Alt+A`, then choose ChatGPT, Gemini, or DeepSeek. Each provider’s web chat runs in your regular Nexio session. Use **Open in a tab** for more room or to sign in. |
| Capture and inspect | Use the screenshot editor, source viewer, or responsive viewport with phone, tablet, desktop, and custom sizes. |
| Work with JSON | Open **JSON scratchpad** from the Dev kit (`Ctrl+Shift+D`) or the command palette to validate, format, minify, and copy JSON locally. |
| Stay focused | Start a focus session, snooze tabs, or use the task manager to inspect memory and CPU. |
| Organize bookmarks and tabs | Open the bookmark library with `Ctrl+Shift+O`. Nest folders, search across the library, move bookmarks in bulk, and save open tabs or workspaces. Reopen a folder as one tab group or give each subfolder its own group. |
| Connect related sites | Open the local [site graph](docs/site-graph.md) with `Ctrl+Alt+G`. Explore learned connections and bookmark folders, tune the graph’s filters and layout, or build your own graph tabs. |
| Move an existing setup | Import bookmarks and their folder paths from supported Chromium browsers, Firefox, or a bookmarks HTML file. |

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd> | Open the command palette |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>A</kbd> | Search open and recently closed tabs |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd> | Capture, annotate, or blur a screenshot |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | Toggle the responsive viewport |
| <kbd>F7</kbd> | Toggle reader mode |

## Privacy and security

- **Browsing defaults.** Ad and tracker blocking is enabled by default. Nexio uses the Ghostery matching engine with public filter lists, upgrades page and frame navigations with HTTPS-only mode, and trims outgoing cross-origin referrers.
- **Site controls.** Use the address bar’s site info to review permissions and clear site data. Cross-site cookie access requests are blocked by default.
- **Passwords.** Regular tabs can use an encrypted password vault with autofill, a password generator, and an optional PIN.
- **Error reporting.** Builds with a reporting service send anonymous error codes by default. Windows sends catastrophic failures. macOS and Linux include selected renderer and system integration errors. Change this during setup or in **Settings → Privacy & data**. [What reports contain](docs/error-reporting.md)

### Where site data lives

Regular tabs, incognito tabs, and the Google session use separate Chromium storage. Nexio opens YouTube, Gmail and Drive in the Google session when you enter their addresses in the address bar. The profile menu opens those services and Google sign-in in the same session. To use that session on another HTTPS site or on a page you reached through a link, right-click its tab and choose **Open in Google session**. The session runs without Chrome extensions or Nexio password capture.

If a site rejects sign-in in an embedded browser, right-click the tab where you started sign-in and choose **Open in default browser**. You can also use **Copy address** and open the page in a supported browser. The sign-in session stays in the browser where you complete it. [Google Account Help](https://support.google.com/accounts/answer/7675428)

```mermaid
flowchart LR
    Window["Nexio window"]
    Window --> Regular["Regular tabs"]
    Window --> Private["Incognito tabs"]
    Window --> Google["Google session tabs"]
    Regular --> MainStore["Persistent browsing storage"]
    Private --> MemoryStore["In-memory browsing storage"]
    Google --> GoogleStore["Separate persistent Google storage"]
```

### How Tor fallback works

Automatic mode tries direct Tor for up to 30 seconds, then tries the Snowflake bridge for up to 90 seconds. **Snowflake bridge only** starts with the bridge. Nexio blocks browser web requests during connection attempts and after a failed connection. Other apps keep their own network settings. See the [Tor Project’s guidance on using Tor with other browsers](https://support.torproject.org/tor-browser/security/using-tor-with-other-browsers/).

```mermaid
flowchart TD
    Enable["Enable Tor in Browser proxy"] --> Mode{"Tor connection mode"}
    Mode -->|"Automatic"| Direct["Try direct Tor"]
    Mode -->|"Snowflake bridge only"| Bridge["Try Snowflake through Lyrebird"]
    Direct -->|"Connected"| Ready["Route browser web requests through Tor"]
    Direct -->|"Failed or timed out"| Bridge
    Bridge -->|"Connected"| Ready
    Bridge -->|"Failed or unavailable"| Blocked["Browser web requests stay blocked"]
```

Windows bundles Tor and Lyrebird. On Linux and macOS, install Tor and add Lyrebird to use Snowflake. [Tor setup and bundle notes](tor/README.txt)

## Build from source

The release workflow uses Node.js 24. From the repository root, install dependencies and start Nexio.

```bash
npm ci
npm start
```

| Command | Output |
| --- | --- |
| `npm run dist` | Windows installer at `dist/Nexio-Setup.exe` |
| `npm run dist:portable` | Portable Windows executable at `dist/Nexio.exe` |
| `npm run dist:linux` | Linux AppImage and tarball. Run on Linux. |
| `npm run dist:mac` | Universal macOS disk image in `dist/`. Run on a Mac. For a test build, add `-- --config.mac.identity=-` to use an ad hoc signature. |

On macOS, open the disk image and drag Nexio into Applications. The CI package uses an ad hoc signature, so downloaded copies may require approval in [Privacy & Security](https://support.apple.com/en-us/102445). In **Settings → Appearance → Glass**, choose **Adaptive** for macOS vibrancy and glass search fields or **Solid** for an opaque window.

If the Windows installer build reports that it cannot open a file, try a shorter checkout path such as `C:\Nexio`.

| Path | Contents |
| --- | --- |
| `main.js` and `preload.js` | Window and session policies, proxy setup, and the browser UI’s IPC bridge |
| `src/` | Browser chrome, settings, themes, and tab tools |
| `lib/` | Password vault, tracking protection, plugins, and extension loader |
| `tests/` | Unit tests and Windows browser tours |
| `build/` and `tor/` | Installer assets and bundled Windows Tor components |

## Contribute

Start with the [contribution guide](CONTRIBUTING.md) and check the [roadmap](ROADMAP.md) for security, performance, and Linux work. The [release workflow](.github/workflows/release.yml) builds the Windows, Linux, and macOS packages and signs the update manifest and checksums.

The static download site is maintained separately from this repository and links to GitHub release assets for all three platforms.

Nexio was made by emilio p (and kaffein). It uses [Electron](https://www.electronjs.org/), [Ghostery’s ad-blocking engine](https://github.com/ghostery/adblocker), [uBlock Origin filter lists](https://github.com/uBlockOrigin/uAssets), and software from the [Tor Project](https://www.torproject.org/).

[MIT License](LICENSE)

## Keyboard shortcuts

### Tabs and navigation

| Shortcut | Action |
| --- | --- |
| `Ctrl+T` | New tab |
| `Ctrl+N` | New window |
| `Ctrl+Shift+N` | New incognito tab |
| `Ctrl+W` | Close the current tab |
| `Ctrl+Shift+T` | Reopen the last closed tab |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next or previous tab |
| `Ctrl+1`–`Ctrl+8` / `Ctrl+9` | Select a tab by position or jump to the last tab |
| `Ctrl+Shift+A` | Search open and recently closed tabs |
| `Ctrl+Shift+G` | Create a tab group or remove the current tab from its group |
| `Ctrl+L` / `Ctrl+K` | Focus the address bar |
| `Alt+Enter` | Open the address bar entry in a new tab |
| `Alt+←` / `Alt+→` | Back or forward |
| `Alt+Home` | Open the home page |
| `Ctrl+R` / `F5` | Reload |
| `Ctrl+Shift+R` / `Ctrl+Shift+F5` | Reload without using the cache |

### Reading, study, and saved pages

| Shortcut | Action |
| --- | --- |
| `Ctrl+Shift+Y` | Open Workspaces |
| `Ctrl+Shift+L` | Open the reading list |
| `Ctrl+Shift+F` | Open the focus-session menu |
| `F7` | Toggle reader mode |
| `Alt+R` | Open Read aloud |
| `Ctrl+F` | Find in the current page or viewer |
| `Ctrl+O` | Open local PDFs |
| `Ctrl+D` | Bookmark or unbookmark the current page |
| `Ctrl+Shift+B` | Show or hide the bookmarks bar |
| `Ctrl+Shift+O` | Open the bookmark library |
| `Ctrl+Alt+G` | Open or close the site graph |
| `Ctrl+H` | Open history |
| `Ctrl+J` | Open downloads |
| `Ctrl+P` | Print the current web page |

### View and browser tools

| Shortcut | Action |
| --- | --- |
| `Ctrl+=` / `Ctrl+Shift+=` | Zoom in |
| `Ctrl+-` / `Ctrl+0` | Zoom out or reset zoom |
| `F11` / `F9` | Toggle full screen or Zen mode |
| `Ctrl+Shift+←` / `Ctrl+Shift+→` | Cycle to the previous or next theme |
| `Ctrl+Shift+E` | Show or hide the sidebar |
| `Ctrl+Shift+S` | Open the screenshot editor |
| `Ctrl+Shift+X` | Toggle picture-in-picture video |
| `Ctrl+,` | Open Settings |
| `Ctrl+Shift+Delete` | Open browsing-data settings |
| `Ctrl+Shift+P` | Open the command palette |
| `Ctrl+/` | Open the shortcut sheet |
| `Shift+Esc` | Open the browser task manager |
| `Alt+F` | Toggle keyboard link hints |
| `F12` / `Ctrl+Shift+I` | Toggle Developer Tools |
| `Ctrl+Shift+D` | Open Dev Kit |
| `Ctrl+Shift+M` | Toggle the responsive viewport |
| `Ctrl+U` | View page source |
| `Esc` | Dismiss the current overlay, exit Zen or full screen, or stop loading, depending on context |

### Shortcuts inside tools

| Where | Shortcut | Action |
| --- | --- | --- |
| Address bar, command palette, tab search | `↑` / `↓`, `Enter`, `Esc` | Move between suggestions, choose one, or dismiss the list |
| Find bar | `Enter` / `Shift+Enter` | Next or previous match |
| Source viewer | `Ctrl+G` / `Alt+Z` | Go to line or toggle line wrapping |
| Screenshot editor | `Ctrl+Z` / `Ctrl+Y` | Undo or redo |
| Screenshot editor | `Ctrl+C` / `Ctrl+S` / `Ctrl+Shift+S` | Copy, save, or save as |
| Screenshot editor | `C`, `P`, `H`, `A`, `R`, `O`, `T`, `B` | Crop, pen, highlighter, arrow, rectangle, ellipse, text, or blur |
| Screenshot editor | `Enter` / `Esc` while editing text | Apply or cancel the text |
| Keyboard link hints | Hint letters, `Shift` with the last letter, `Backspace` | Follow the hint, open a link in a new tab, or erase the last letter |
| Theme editor | `Ctrl+S` / `Esc` | Save or close |
| CSS editors | `Tab` | Insert indentation |
| Responsive viewport size field | `Enter` / `Esc` | Apply the size or exit the preview controls |
| Setup | `←` / `→` | Previous or next setup step |
| Video Speed Controller plug-in | `D` / `S` / `R` | Increase, decrease, or reset playback speed when the plug-in is enabled |
