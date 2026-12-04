# Nexio on Linux

## Install from a terminal

The installer downloads the latest stable x86-64 release from GitHub, verifies its OpenPGP signature and SHA-256 checksum, registers Nexio for links and PDFs, and opens it so you can finish first-run setup. It installs under your user account and uses the tarball, which starts without FUSE.

```sh
(
  installer=$(mktemp) || exit 1
  trap 'rm -f -- "$installer"' EXIT
  curl -fsSL https://raw.githubusercontent.com/kaffeindecaf/Nexio/refs/heads/codex/nexio-startup-updates/build/install-linux.sh -o "$installer" &&
    sh "$installer" --install-deps
)
```

Install `curl` first if it is missing. On Debian 12 or 13, Ubuntu, Arch, and Fedora, `--install-deps` uses `sudo` and your system package manager to set up runtime libraries and GnuPG. Omit it if you already have the dependencies. Add `--no-launch` to install from a terminal without a graphical session.

Run the same command again to upgrade. When Nexio is already running, close and reopen it to use the newly installed version. Your profile stays in its existing location.

## Hyprland, dwm, and other desktops

- **Hyprland and Sway** use native Wayland. Launch Nexio from your launcher or bind `~/.local/bin/nexio` in your compositor. For screen sharing, run the session’s XDG Desktop Portal backend and PipeWire. Hyprland documents its [portal and screen sharing setup](https://wiki.hypr.land/Hypr-Ecosystem/xdg-desktop-portal-hyprland/).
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

## Passwords

Nexio stores passwords through your desktop's unlocked Secret Service keyring (such as GNOME Keyring) or KWallet.

## If it won't start

- **Chromium can't start because of the sandbox.** Some distributions restrict unprivileged user namespaces. Check your distribution's Electron sandbox and AppArmor guidance for allowing the Nexio executable. Keep the sandbox enabled.
- **The window is blank.** Launch with `--disable-gpu`, or run under X11 with `--ozone-platform=x11`.
