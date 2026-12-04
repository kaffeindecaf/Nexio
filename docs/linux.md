# Nexio on Linux

## Install from a terminal

The installer downloads the latest stable x86-64 release from GitHub, verifies its OpenPGP signature and SHA-256 checksum, registers Nexio for links and PDFs, and opens it so you can finish first-run setup. It installs under your user account and uses the tarball, which starts without FUSE.

```sh
(
  installer=$(mktemp) || exit 1
  trap 'rm -f -- "$installer"' EXIT
  curl -fsSL https://raw.githubusercontent.com/kaffeindecaf/Nexio/v2.11.2/build/install-linux.sh -o "$installer" &&
    sh "$installer" --install-deps
)
```

Install `curl` first if it is missing. On Debian 12 or 13, Ubuntu, Arch, and Fedora, `--install-deps` uses `sudo` and your system package manager to set up runtime libraries and GnuPG. Omit it if you already have the dependencies. Add `--no-launch` to install from a terminal without a graphical session.

Run the same command again to upgrade. When Nexio is already running, close and reopen it to use the newly installed version. Your profile stays in its existing location.

## Hyprland, dwm, and other desktops

- **Hyprland and Sway** use native Wayland. Launch Nexio from your launcher or bind `~/.local/bin/nexio` in your compositor. For screen sharing, run the session’s XDG Desktop Portal backend and PipeWire. Hyprland documents its [portal and screen sharing setup](https://wiki.hypr.land/useful-utilities/screen-sharing/).
- **dwm and other X11 window managers** can run `~/.local/bin/nexio` directly. Put `$HOME/.local/bin` on your session’s `PATH` to launch it by name from dmenu.
- **GNOME, Plasma, and Xfce** can use the registered desktop launcher. Use the desktop’s default application settings to make Nexio your browser.

Use `~/.local/bin/nexio --ozone-platform=x11` to troubleshoot Wayland through XWayland. Use `--disable-gpu` if rendering fails. The installer writes its first launch output to `${XDG_DATA_HOME:-$HOME/.local/share}/nexio-install/launch.log`.

## Desktop integration

Extract the tarball into a permanent folder, then run `sh linux-desktop.sh` from that folder.

For an AppImage, download the script from this repository, make the AppImage executable, and run:

```sh
sh linux-desktop.sh "/path/to/Nexio.AppImage"
```

The desktop entry registers Nexio for HTTP, HTTPS and PDFs. Choose Nexio in your desktop's default applications to make it your browser or PDF viewer. Run `sh linux-desktop.sh --uninstall` to remove the entry, then pick a new default if you need one.

The tarball includes the Nexio launcher icon. To use it with an AppImage, run the helper from the extracted tarball and pass the full AppImage path as shown above.

## Updating

The in-app updater can replace a writable AppImage in place and reopen Nexio with the same X11, Wayland, or software-rendering flags. If Nexio is installed in a system-managed folder or extracted from the tarball, download the verified update and replace the package through the same installation method.

## Importing bookmarks and history

Settings lists Snap Chromium and Flatpak Chromium or Brave separately from native installations when their profiles contain bookmarks or history. Firefox profiles from native, Snap, and Flatpak installations are also supported.

## Passwords

Nexio stores passwords through your desktop's unlocked Secret Service keyring (such as GNOME Keyring) or KWallet.

## If it won't start

- **Chromium can't start because of the sandbox.** Ubuntu 24.04 and some other distributions restrict unprivileged user namespaces. If your system uses that restriction, extract the tarball to a permanent folder and ask your administrator to allow `userns` for that exact `nexio` executable with a local AppArmor profile. The permanent path lets the profile match launches consistently. Follow the [Ubuntu AppArmor guidance](https://documentation.ubuntu.com/release-notes/24.04/#unprivileged-user-namespace-restrictions).
- **The window is blank.** Launch with `--disable-gpu`, or run under X11 with `--ozone-platform=x11`.
- **The AppImage cannot mount.** Launch it with `APPIMAGE_EXTRACT_AND_RUN=1 ./Nexio-<version>.AppImage` or use the tarball.
