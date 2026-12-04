#!/bin/sh
set -eu

temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
export HOME="$temp/home"
export XDG_DATA_HOME="$temp/data"
export NEXIO_INSTALL_FIXTURE="$temp/release"
export MSYS=winsymlinks:nativestrict
export PATH="$temp/tools:$PATH"
mkdir -p "$HOME" "$temp/tools" "$temp/keys" "$temp/package/Nexio-9.9.9" "$NEXIO_INSTALL_FIXTURE"
chmod 700 "$temp/keys"

cat > "$temp/tools/curl" <<'CURL'
#!/bin/sh
set -eu
while [ "$#" -gt 0 ]; do
    case "$1" in
        -o) output=$2; shift ;;
        https://*) url=$1 ;;
    esac
    shift
done
case "$url" in
    */latest) printf '%s' 'https://github.com/kaffeindecaf/Nexio/releases/tag/v9.9.9' ;;
    *) cp "$NEXIO_INSTALL_FIXTURE/${url##*/}" "$output" ;;
esac
CURL

# Test shell behavior from Git Bash when working on Windows.
if [ "$(uname -s)" != Linux ]; then
    cat > "$temp/tools/uname" <<'UNAME'
#!/bin/sh
case "$1" in
    -s) printf '%s\n' Linux ;;
    -m) printf '%s\n' x86_64 ;;
esac
UNAME
fi
printf '#!/bin/sh\nexit 0\n' > "$temp/tools/ldd"
chmod +x "$temp/tools/"*
cp build/linux-desktop.sh "$temp/package/Nexio-9.9.9/"
cat > "$temp/package/Nexio-9.9.9/nexio" <<'NEXIO'
#!/bin/sh
printf '%s\n' "${XDG_SESSION_TYPE:-unset}" "$@"
NEXIO
chmod +x "$temp/package/Nexio-9.9.9/nexio"
tar -czf "$NEXIO_INSTALL_FIXTURE/Nexio-9.9.9.tar.gz" -C "$temp/package" Nexio-9.9.9
(cd "$NEXIO_INSTALL_FIXTURE" && sha256sum Nexio-9.9.9.tar.gz | awk '{print $1 "  Nexio-9.9.9.tar.gz"}' > SHA256SUMS)

gpg --batch --homedir "$temp/keys" --pinentry-mode loopback --passphrase '' \
    --quick-generate-key 'Nexio Installer Fixture <fixture@example.test>' ed25519 sign 1d
gpg --batch --homedir "$temp/keys" --armor --export > "$NEXIO_INSTALL_FIXTURE/nexio-release-signing.asc"
gpg --batch --homedir "$temp/keys" --armor --detach-sign "$NEXIO_INSTALL_FIXTURE/SHA256SUMS"
fingerprint=$(gpg --batch --homedir "$temp/keys" --with-colons --list-keys | awk -F: '$1=="fpr" {print $10; exit}')
sed "s/^fingerprint=.*/fingerprint=$fingerprint/" build/install-linux.sh > "$temp/installer"

# Production rejects packages signed by the fixture key.
if sh build/install-linux.sh --no-launch > "$temp/rejected" 2>&1; then exit 1; fi
grep -q 'fingerprint does not match' "$temp/rejected" || { cat "$temp/rejected"; exit 1; }
cp "$NEXIO_INSTALL_FIXTURE/SHA256SUMS" "$temp/good-sums"
printf 'tampered\n' >> "$NEXIO_INSTALL_FIXTURE/SHA256SUMS"
if sh "$temp/installer" --no-launch > "$temp/rejected" 2>&1; then exit 1; fi
grep -q 'checksum signature is invalid' "$temp/rejected" || { cat "$temp/rejected"; exit 1; }
mv "$temp/good-sums" "$NEXIO_INSTALL_FIXTURE/SHA256SUMS"
archive="$NEXIO_INSTALL_FIXTURE/Nexio-9.9.9.tar.gz"
cp "$archive" "$temp/good.tar.gz"
printf 'tampered\n' >> "$archive"
if sh "$temp/installer" --no-launch > "$temp/rejected" 2>&1; then exit 1; fi
grep -q 'FAILED' "$temp/rejected" || { cat "$temp/rejected"; exit 1; }
test ! -e "$XDG_DATA_HOME/nexio-install/current"
mv "$temp/good.tar.gz" "$archive"

sh "$temp/installer" --no-launch
launcher="$XDG_DATA_HOME/nexio-install/nexio"
grep -Fxq "Exec=\"$launcher\" %U" "$XDG_DATA_HOME/applications/nexio.desktop"
unset XDG_SESSION_TYPE
expected=$(printf '%s\n' wayland 'https://example.test/?q=two words')
test "$(WAYLAND_DISPLAY=wayland-fixture "$launcher" 'https://example.test/?q=two words')" = "$expected"
test "$(XDG_SESSION_TYPE=x11 WAYLAND_DISPLAY=wayland-fixture "$launcher")" = x11

# A repeated install checks the signature and reuses the installed archive contents.
rm -- "$archive"
sh "$temp/installer" --no-launch
test -x "$launcher"
printf '%s\n' 'Linux installer verification, registration, and launcher passed.'
