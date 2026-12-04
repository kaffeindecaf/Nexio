#!/bin/sh
set -eu

case "${XDG_DATA_HOME:-}" in
    /*) data_home="$XDG_DATA_HOME" ;;
    *) data_home="$HOME/.local/share" ;;
esac
applications="$data_home/applications"
entry="$applications/nexio.desktop"
icons="$data_home/icons/hicolor/256x256/apps"
icon="$icons/nexio.png"

if [ "${1:-}" = --uninstall ]; then
    rm -f -- "$entry" "$icon"
else
    candidate="${1:-$(dirname -- "$0")/nexio}"
    directory=$(CDPATH='' cd -- "$(dirname -- "$candidate")" && pwd -P)
    executable="$directory/$(basename -- "$candidate")"
    if [ ! -f "$executable" ] || [ ! -x "$executable" ]; then
        printf '%s\n' 'Pass the path to an executable Nexio AppImage or unpacked nexio binary.' >&2
        exit 1
    fi

    # Exec has its own quoting rules.
    case "$executable" in
        *[[:cntrl:]]*|*'%'*|*'\'*|*'"'*|*'$'*|*'`'*)
            printf '%s\n' 'Move Nexio to a path without control characters, %, backslash, double quote, dollar sign or backtick.' >&2
            exit 1 ;;
    esac

    install -d -- "$applications"
    # The tarball supplies the icon beside the helper. The same helper can register an AppImage.
    source_icon="$(dirname -- "$0")/nexio-desktop-icon.png"
    if [ -f "$source_icon" ]; then
        install -d -- "$icons"
        install -m 644 -- "$source_icon" "$icon"
    fi
    icon_name=web-browser
    if [ -f "$icon" ]; then icon_name=nexio; fi
    temp=$(mktemp "$applications/.nexio.XXXXXXXX")
    trap 'rm -f -- "$temp"' EXIT
    trap 'exit 1' HUP INT TERM
    cat > "$temp" <<EOF
[Desktop Entry]
Type=Application
Name=Nexio
Comment=Browse the web and open PDFs
Exec="$executable" %U
Icon=$icon_name
Terminal=false
Categories=Network;WebBrowser;
MimeType=x-scheme-handler/http;x-scheme-handler/https;application/pdf;
StartupWMClass=Nexio
EOF
    chmod 644 "$temp"
    mv -f -- "$temp" "$entry"
fi

if [ -d "$applications" ] && command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$applications"
fi
