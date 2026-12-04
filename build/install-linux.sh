#!/bin/sh
set -eu

color=no
if [ -t 2 ] && [ "${TERM:-dumb}" != dumb ] && [ -z "${NO_COLOR:-}" ]; then color=yes; fi

status() {
    if [ "$color" = yes ]; then printf '\033[1;36m%s\033[0m  %s\n' "$1" "$2" >&2
    else printf '%s  %s\n' "$1" "$2" >&2
    fi
}

fail() { status 'Nexio error' "$*"; exit 1; }

launch=yes
dependencies=no
for option in "$@"; do
    case "$option" in
        --no-launch) launch=no ;;
        --install-deps) dependencies=yes ;;
        *) fail "Unknown option: $option. Use --no-launch or --install-deps." ;;
    esac
done

[ "$(uname -s):$(uname -m)" = Linux:x86_64 ] || fail 'The published Linux packages require x86-64 Linux.'
[ "$(id -u)" -ne 0 ] || fail 'Run the installer as your desktop user. The --install-deps option uses sudo for system packages.'
command -v curl >/dev/null 2>&1 || fail 'Install curl with your package manager and try again.'

if [ "$dependencies" = yes ]; then
    status 'Setup' 'Checking system packages'
    [ -r /etc/os-release ] || fail 'Install the runtime dependencies with your distribution’s package manager.'
    . /etc/os-release
    case " ${ID:-} ${ID_LIKE:-} " in
        *' debian '*|*' ubuntu '*)
            sudo apt-get update
            gtk=libgtk-3-0
            audio=libasound2
            if apt-cache show libgtk-3-0t64 2>/dev/null | grep -Fxq 'Package: libgtk-3-0t64'; then gtk=libgtk-3-0t64; fi
            if apt-cache show libasound2t64 2>/dev/null | grep -Fxq 'Package: libasound2t64'; then audio=libasound2t64; fi
            sudo apt-get install ca-certificates gnupg xdg-utils "$gtk" "$audio" libnss3 libgbm1 libxss1
            ;;
        *' arch '*)
            sudo pacman -S --needed ca-certificates gnupg xdg-utils gtk3 alsa-lib nss mesa libxss
            ;;
        *' fedora '*)
            sudo dnf install ca-certificates gnupg2 xdg-utils gtk3 alsa-lib nss mesa-libgbm libXScrnSaver
            ;;
        *) fail 'Automatic dependency installation is available for Debian, Ubuntu, Arch, Fedora and compatible derivatives.' ;;
    esac
fi

for tool in gpg sha256sum tar; do
    command -v "$tool" >/dev/null 2>&1 || fail "Install $tool with your package manager or rerun with --install-deps."
done

repo=https://github.com/kaffeindecaf/Nexio
key_url=https://raw.githubusercontent.com/kaffeindecaf/Nexio/v2.11.1/docs/nexio-release-signing.asc
fingerprint=E9360B574B20577B970DDB2671439606F72C31B6
fetch() { curl --fail --silent --show-error --retry 2 --connect-timeout 15 --proto '=https' --proto-redir '=https' "$@"; }

latest=$(fetch -o /dev/null -w '%{redirect_url}' "$repo/releases/latest")
tag=${latest#"$repo/releases/tag/"}
[ "$tag" != "$latest" ] && printf '%s\n' "$tag" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$' ||
    fail 'GitHub did not return a stable Nexio release.'
asset="Nexio-${tag#v}.tar.gz"
release="$repo/releases/download/$tag"

case "${XDG_DATA_HOME:-}" in
    /*) data_home=$XDG_DATA_HOME ;;
    *) data_home="$HOME/.local/share" ;;
esac
root="$data_home/nexio-install"
mkdir -p -- "$root/releases"
mkdir -- "$root/.install-lock" 2>/dev/null || fail "Another installer is using $root."
stage=
cleanup() {
    if [ -n "$stage" ]; then rm -rf -- "$stage"; fi
    rmdir -- "$root/.install-lock"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
stage=$(mktemp -d "$root/.stage.XXXXXXXX")
(umask 077; mkdir -- "$stage/gpg")
release_gpg() { gpg --no-options --batch --homedir "$stage/gpg" "$@"; }

status '[1/4]' "Verifying Nexio ${tag#v} release metadata"
fetch -L -o "$stage/key.asc" "$key_url"
if ! key_info=$(release_gpg --with-colons --show-keys "$stage/key.asc" 2>"$stage/gpg.log"); then
    cat "$stage/gpg.log" >&2
    fail 'Could not read the release key.'
fi
primary_keys=$(printf '%s\n' "$key_info" | awk -F: '$1=="pub"{primary=1; next} $1=="fpr" && primary {print $10; primary=0}')
[ "$primary_keys" = "$fingerprint" ] || fail 'The release key fingerprint does not match.'
if ! release_gpg --quiet --import "$stage/key.asc" 2>"$stage/gpg.log"; then
    cat "$stage/gpg.log" >&2
    fail 'Could not import the release key.'
fi
fetch -L -o "$stage/SHA256SUMS" "$release/SHA256SUMS"
fetch -L -o "$stage/SHA256SUMS.asc" "$release/SHA256SUMS.asc"
if ! release_gpg --verify "$stage/SHA256SUMS.asc" "$stage/SHA256SUMS" 2>"$stage/gpg.log"; then
    cat "$stage/gpg.log" >&2
    fail 'The release checksum signature is invalid.'
fi

digest=$(awk -v asset="$asset" '$2 == asset {print $1}' "$stage/SHA256SUMS")
case "$digest" in *[!0-9a-f]*|'') fail 'The signed checksums do not identify the Linux archive.' ;; esac
[ "${#digest}" -eq 64 ] || fail 'The signed archive checksum has the wrong length.'
destination="$root/releases/$tag-$digest"
if [ ! -x "$destination/nexio" ] || [ ! -f "$destination/linux-desktop.sh" ]; then
    status '[2/4]' "Downloading $asset"
    if [ -t 2 ]; then
        fetch --no-silent --progress-bar -L -o "$stage/$asset" "$release/$asset"
    else
        fetch -L -o "$stage/$asset" "$release/$asset"
    fi
    (cd -- "$stage" && printf '%s *%s\n' "$digest" "$asset" | sha256sum --check --strict)
    mkdir -- "$stage/extracted"
    tar -xzf "$stage/$asset" --no-same-owner --no-same-permissions -C "$stage/extracted"
    helper=$(find "$stage/extracted" -maxdepth 2 -type f -name linux-desktop.sh -print)
    [ -f "$helper" ] && [ -x "$(dirname -- "$helper")/nexio" ] || fail 'The Linux archive has an unexpected layout.'
    mv -T -- "$(dirname -- "$helper")" "$destination"
else
    status '[2/4]' 'Using the installed package'
fi

if command -v ldd >/dev/null 2>&1; then
    missing=$(ldd "$destination/nexio" | awk '/=> not found/{print $1}')
    [ -z "$missing" ] || fail "Missing runtime libraries: $missing. Rerun with --install-deps or use your package manager."
fi

status '[3/4]' 'Registering the desktop and terminal launchers'
cat > "$stage/launcher" <<'LAUNCHER'
#!/bin/sh
set -eu
root=$(dirname -- "$(readlink -f -- "$0")")
if [ -z "${XDG_SESSION_TYPE:-}" ] && [ -n "${WAYLAND_DISPLAY:-}" ]; then
    export XDG_SESSION_TYPE=wayland
fi
exec "$root/current/nexio" "$@"
LAUNCHER
chmod 755 "$stage/launcher"
mv -Tf -- "$stage/launcher" "$root/nexio"
sh "$destination/linux-desktop.sh" "$root/nexio"
ln -s -- "$destination" "$stage/current"
mv -Tf -- "$stage/current" "$root/current"

bin="$HOME/.local/bin"
mkdir -p -- "$bin"
if [ ! -e "$bin/nexio" ] && [ ! -L "$bin/nexio" ]; then
    ln -s -- "$root/nexio" "$bin/nexio"
fi
status '[4/4]' "Nexio ${tag#v} is ready"
printf 'Launcher: %s\n' "$root/nexio"

if [ "$launch" = yes ] && { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; }; then
    nohup "$root/nexio" </dev/null >"$root/launch.log" 2>&1 &
    printf 'Opening Nexio. Startup log: %s\n' "$root/launch.log"
fi
