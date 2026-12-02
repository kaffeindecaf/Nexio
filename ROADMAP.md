# Nexio roadmap

Nexio’s priorities are timely security updates, clear privacy boundaries, and a browser that feels responsive on modest Windows and Linux machines. Each item includes a way to tell when the work is ready.

## Critical

### Triage the local security audit before the next release

Use the gitignored `securityreport.md` as the remediation checklist. Work through high-priority findings first. Replace console-based gesture commands, enforce per-window ownership of tab and download operations, and verify extension packages before activation. Review the proxy and profile-boundary findings alongside that work.

**Done when** each high-priority item has an owner, a fix or an explicit release decision, and a recorded verification result. Keep detailed findings in `securityreport.md` and track implementation progress here.

Downloaded executables now require confirmation in the owning window before Nexio opens them. The Windows two-window fixture covers cancel and confirm with an inert download.

**Progress · 2026-12-01.** The code for NX-01 (gestures now go through an isolated preload and IPC, not console output), NX-03 (CRX3 verification), and NX-06 (private-session teardown) is in place. The remaining high-priority work is runtime and release verification. NX-09 is fixed: source view now streams with an 8 MB cap and a 30-second deadline. NX-08 is partly fixed: settings import is size- and shape-bounded and its merge can no longer reach `Object.prototype`. Both have unit tests in CI, and versioned settings schemas remain open.

Opening external apps and starting screen sharing now require approval for each request. Ad-block updates use streamed size limits, reject redirects, and preserve the last working cache when a refresh fails.

### Ship signed browser-engine updates

The release workflow now defines Windows installer signature checks, signed release checksums, pinned actions, and a write token scoped to publishing. Verify those controls on a tagged build and document the trusted signing key and manual verification steps. Extend the existing dependency automation with Chromium patch triage and clean-profile and upgraded-profile smoke tests. Protect release tags and signing environments, and add a signed update channel wherever the package format supports it.

Nexio checks `kaffeindecaf/Nexio` for newer stable releases after startup. It verifies signed manifests and package bytes before offering an in-app download. Unsigned releases and builds without a trusted key link to GitHub. Verify the signed notification and upgrade path with a published release and an existing profile on Windows and Linux.

**Done when** a patched release can reach installed users through a verified update path and the release pipeline rejects tampered artifacts. A known exploited browser-engine issue should have a same-day triage owner.

### Verify and harden password save and autofill

The current password flow uses a sandboxed preload and exact HTTPS origin checks. Move account selection into trusted browser UI and bind fill and save requests to the originating document and user interaction. Keep passwords out of DevTools output, crash diagnostics, IPC traces, and logs. Preserve OS-backed encryption and cover locked vaults, encrypted recovery, and unavailable Linux keyrings in regression tests.

**Done when** test credentials do not appear in DevTools or application logs and the tests cover locked, incognito, Google, cross-origin navigation, and Linux keyring cases.

### Verify proxy privacy under failure

Tor mode authenticates the launched process over a loopback control connection and checks bootstrap and the SOCKS listener before routing. On exit, Nexio blocks web requests and closes cached connections. Before adding explicit bypass rules, Nexio checks Chromium’s proxy resolution for IPv4 loopback, IPv6 loopback, and an ordinary HTTPS URL in each session. The settings label SOCKS4 as using local DNS. Packet captures and cross-platform privacy checks are still pending.

Nexio now blocks new HTTP requests and closes existing connections before enabling or restoring a proxy. It waits until proxy setup finishes before opening restored sites. The mode remains a browser proxy. Tor Browser has its own fingerprinting defenses, and browser traffic paths such as WebRTC, DNS, extensions, and system integrations still need end-to-end verification. Use packet capture and controlled network endpoints to test startup, reconnects, Tor crashes, IPv6, WebRTC, DNS, direct bypass, and concurrent windows. Audit external shell requests and how Electron applies proxy bypass rules. Label the feature as a browser proxy throughout the UI and document what each bypass entry exposes.

**Done when** documented proxy policies match the observed traffic on Windows and Linux, and the settings UI gives an accurate account of blocked, bypassed, and proxied traffic.

**Tor bridge fallback · 2026-12-02.** Automatic and bridge-only modes try the last successful route permitted by the selected mode. A new automatic connection gives a stalled direct route 15 seconds and offers up to 30 seconds if bootstrap is progressing. Fallbacks include both Snowflake endpoints, obfs4, meek, and user-provided obfs4 or WebTunnel bridges. An authenticated control connection verifies a route before Chromium uses it. Windows includes Lyrebird from the signed Tor Expert Bundle. Linux uses installed Tor and Lyrebird. Keep the transport binaries and bridge lines on the same review schedule. Measure first search and page-load latency across Snowflake, WebTunnel, and direct Tor separately from connection setup time.

## High

### Add pass-or-fail security regression checks

Use the verification criteria in `securityreport.md` to extend the existing security tour and add checks for window ownership, navigation-bound permissions, private-session cleanup, bounded source reads, and release-only packaging. Make assertion failures fail CI on Windows and Linux.

**Done when** CI reports a failure for a broken security assertion and release artifacts pass the packaged-build checks.

### Carry over lightweight LibreWolf protections

Nexio trims cross-origin referrers, upgrades embedded HTTP navigations, limits HTTP exceptions to one tab and origin for five minutes, and avoids speculative connections from the address bar and browser chrome. Cross-site cookie access requests default to blocked. Verify the remaining permissions and navigation findings against synthetic fixtures before release. Review Firefox-specific tracking defenses separately for Chromium support. [LibreWolf features](https://librewolf.net/docs/features/) · [LibreWolf settings](https://librewolf.net/docs/settings/)

### Verify Google sessions and tighten the browser trust boundary

The profile menu opens fixed Google destinations in a dedicated Chromium session. Confirmed local clearing closes this session and removes its site data. Legacy profile metadata is scrubbed from Nexio’s local store and backups. Windows synthetic fixtures verified clearing and isolation from regular tabs. Verify Google sign-in, account switching, MFA, passkeys, sign-out, and persistence with a dedicated test account on Windows and Linux. Finish the audit of popups, sidebar panels, session export, recent items, and permission prompts. Restrict all main-process operations that accept a guest ID to the requesting window’s own guest and check input types and payload sizes.

**Done when** Google’s signed-in session remains behind its own storage boundary from sign-in to deletion, and regressions are covered with synthetic accounts or local fixtures.

### Verify extension packages before loading

New Chrome Web Store installs require CRX3 publisher and extension identity proofs before extraction. Nexio bounds downloads and archive expansion, rejects ambiguous paths and file types, and shows declared access before activating a staged package. It checks the signed archive again at startup and restores the previous extension after a failed update. Older unverified packages remain disabled until reinstalled. Developer folders require separate consent.

The signed fixture covers publisher and developer proofs, identity mismatch, byte changes, rollback, startup, and removal. Continue checking real extension compatibility across Windows and Linux.

**Done when** valid packages install and modified or mismatched packages cannot reach the active profile, including through a failed update.

### Finish incognito, permissions, and local-data retention

Private and Google downloads now stay out of the persistent download list. Downloaded files still live wherever the user saves them, and older download entries have no privacy marker. Audit remaining URL, title, favicon, permission, clipboard, workspace, and recently closed caches. Clear the in-memory session after its final private window or tab closes, after pending downloads finish. Make guest permission checks account for the requesting frame and top-level origin. Default sensitive hardware and clipboard permissions to deny where a meaningful prompt is unavailable. Profile snapshots now use OS-backed authenticated encryption, and Settings offers a targeted purge. Verify Linux recovery and set an age policy for profile snapshots and cleartext active history.

**Done when** closing a private session leaves only user-requested files and the app can explain how to clear older download and history records.

### Make Linux a supported release target

The Linux packages advertise HTTP, HTTPS, and PDF handlers. The desktop install script and application argument handling cover AppImage and tarball launches. Desktop and keyring testing across distributions is still pending.

Test the AppImage and tarball on representative Ubuntu, Fedora, and Debian versions under Wayland and X11. Add installable desktop and MIME registration with safe argument handling. Verify opening PDFs and URLs from the file manager, default browser registration, keyring behavior, GPU fallback, portals for dialogs and screen sharing, and system Tor discovery. Measure startup before adding more distribution formats. Keep the Chromium sandbox enabled, with a documented recovery path for distributions that restrict unprivileged namespaces.

**Done when** a fresh Linux install can open a link and a PDF, save credentials with a supported keyring, update, and uninstall without a desktop integration workaround.

## Medium

### Set budgets for startup, memory, and PDF rendering

Restored background web pages and local files now wait for selection regardless of startup duration. Find the restore toggle, idle timeout, and awake-tab target in Settings → Performance. Background tab sleeping protects both split-view panes and tabs playing media. Hover previews release their image when dismissed and limit concurrent captures to one per window.

Linux Balanced mode skips automatic animated wallpaper and uses simpler chrome surfaces. Setup shows immediately and scans for other browsers asynchronously when the Import step is opened. Settings → Performance exposes available X11 and Wayland backends, a software rendering fallback, and Chromium’s acceleration status. Compare AppImage startup, setup interaction, and scroll frame times on Linux Mint Cinnamon under each backend. Include CPU/GPU usage and the software fallback.

Windows 10 wallpaper glass remains opt-in under Appearance and has Clear, Light, and Heavy modes with adjustable tint. Windows 11 can use the same cached wallpapers or Adaptive Mica and Acrylic. Nexio prepares the wallpaper textures once on a worker and reuses them while moving or resizing the window. Windows 10 uses title-only tab previews by default and avoids live blur under menus, dialogs, and search fields. Benchmark both cached and native modes on representative hardware.

Run `node tests/tab-performance.js` to compare restore modes with 30 tabs split between local HTML files and pages served over loopback. A Windows development run on 2026-11-30 loaded 1 guest with deferred restore enabled and 30 with it disabled. The sum of Electron process working sets was 744 MiB and 3,408 MiB, respectively, sampled 1.5 seconds after the awake pages finished loading. Use repeated runs on representative machines before setting release budgets.

Measure cold and warm startup, tab switching, steady-state memory after sleeping and reopening tabs, and PDF first-page and scrolling performance on modest Windows and Linux machines. Include scanned, large, encrypted, and malformed PDFs and authenticated HTTP range delivery. Keep the native viewer sandboxed and measure CPU and GPU load before changing its defaults. Compare Off, Light, and Heavy acrylic during normal browsing and window resizing. Profile cached ad-block rule loading and image encoding on the main thread. Measure the renderer process limit’s effect on isolation, latency, and memory before making a change.

**Done when** CI records reproducible results and significant regressions block releases or require a documented exception.

### Make ad blocking reliable on a fresh or offline install

The blocker defaults to official uBlock Origin lists through Ghostery’s matching engine. The full uBlock extension has a broader feature set. Ship a licensed, reproducibly built list snapshot so the complete default policy works offline from first launch, update it in the background, and keep the previous valid cache on failure. Compare representative blocking, exception, and cosmetic rules with upstream expectations. Show list age and add a per-site broken-page report that strips URLs and account data by default. Keep active third-party scriptlets out of privileged contexts.

**Done when** the default rules pass a fixed compatibility suite online and offline, with measured download and compile costs.

### Simplify the first ten minutes

Keep onboarding short and start with a usable tab. Offer theme preview, browser-data import, and privacy choices in a resumable checklist. Explain what the importer reads and show counts before saving. Surface the Google session, PDF opener, vertical tabs, and focus features once the user can browse. Test keyboard-only navigation, screen-reader names, high contrast, scaling, and reduced motion before expanding the wizard.

**Done when** a new user can import chosen data and begin browsing with two or three clear decisions, including with assistive technology.

### Match slop's tips to the user's experience level (implemented)

When the setup's developer option ("I build websites") is on, add one optional question that asks whether the user considers themselves a beginner, intermediate, or advanced developer. Store the answer as a plain setting and let slop choose dev tips that fit: more explanation at beginner, terser and deeper notes at advanced. Keep the question skippable, default to intermediate, and make the level editable later in Settings. Do not gate any feature behind the answer.

**Done when** a developer can pick a level during setup (or skip it) and slop's developer tips visibly shift to match the chosen level, with the choice changeable afterwards.

### Organize study sources in the reading list (implemented)

Saved pages can carry a topic and a multiline study note. Search matches titles, URLs, topics, and notes, alongside topic and unread filters. Study details ship with the local reading list in settings exports and backups. Nexio excludes Incognito and Google-session pages from reading-list saves.

**Done when** an existing saved page can be labeled, annotated, and found by its note, and the details are still available after restarting Nexio.

### Build a review queue for study sources (implemented)

Saved items support a review date in the study details editor. The reading list shows a count and an oldest-first queue of due pages. Completing a review or rescheduling it preserves the page’s read status. Dates persist with the local reading list.

**Done when** someone can schedule two sources, find the one due today, and reschedule it without changing either source’s reading status.

### Resume a study session from Workspaces (implemented)

A workspace can link to a reading-list topic. On reopen, matching sources and study notes appear alongside saved tabs. Choose which tabs to load now and leave the others asleep. Copy source titles and URLs or open the reading list filtered to that topic.

**Done when** someone can reopen a workspace after restarting Nexio and continue with the chosen tabs and reading-list sources for that topic.

### Add a JSON scratchpad to the Dev kit (implemented)

Paste or type JSON to validate, format, minify, or copy it on any tab, including the new-tab page. Formatting changes whitespace so large numbers, escape sequences, and repeated keys survive. Closing the scratchpad discards its text.

**Done when** valid input can be formatted and minified offline, invalid input stays visible for correction, and reopening the scratchpad starts with an empty editor.

## Low

### Compare two API payloads locally (implemented)

Open Compare JSON from the Dev kit or the command palette and paste a before and an after payload. The diff lists added, removed, changed, and moved paths, with the old and new values beside each path. Copy the paths in the current filter without copying either payload. The comparison runs in memory, and closing the dialog discards both texts.

- **Numbers and strings keep their literals.** Numbers compare by exact decimal value, so a 20-digit integer never rounds and `1` equals `1.0`. A difference in spelling alone (`1` against `1.0`, `"A"` against `"A"`) shows as a quiet "Spelling" change.
- **Duplicate keys** pair by occurrence. The first `a` is `$.a`, the second is `$.a#2`, and each object that repeats a key gets a notice.
- **Object key order is ignored. Array order is not.** A reordered element appears as one moved entry with its old and new index. "Ignore array order" treats arrays as sets and reports no moves.
- **Limits.** Each side may hold 500,000 characters, nest 200 levels deep, and hold 300,000 values. The list stops at 2,000 changes, and the counts stay complete.

**Done when** a developer can identify a changed field and a reordered array offline and copy the changed paths without copying either payload.

### Prototype features with a distinct reason to switch

- **Offline research board.** Pin a quote from a web page next to a rectangle on a PDF page. Save stable source anchors, page number, capture time, and a local note. Reopen split view at both anchors and export a citation bundle. Keep all snapshots local by default.
- **Privacy rehearsal.** Before opening a shared workspace, show the domains it would contact, which tabs would use a signed-in session, and which permission grants would carry over. Let the user open a clean preview with a separate session and no network until they choose a tab.
- **Transfer a single task to a clean session.** Move selected tabs and notes into a disposable session with an explicit review of what crosses the boundary. Include a deliberate “discard session” action with a plain-language list of local data it will remove.
- **Compare page changes in split view.** Capture a local text baseline for selected page regions and compare it with a later visit. Show what changed and retain source links. Request account-page captures explicitly and keep the data on the device.

**Done when** each prototype has a short demo, a clear privacy model, and feedback from users who regularly perform the task. Evaluate similar tools before making claims about exclusivity.

### Maintain the small things that build trust

Explain which optional features contact search providers, weather services, favicon hosts, or IP checks. Add simple controls for those requests. Track the remaining build-only npm advisory, remove stale packaging dependencies, and keep the package manifest and lockfile in sync. Document where profiles live, how to report a security issue privately, and what encrypted data can be recovered after reinstalling.
