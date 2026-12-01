Tor browser proxy
=================

Automatic mode tries direct Tor, any configured custom bridges, then the
built-in Snowflake, obfs4 and meek HTTPS routes in that order. Bridges only
skips the direct attempt. Custom bridges only accepts obfs4 and WebTunnel
lines from https://bridges.torproject.org/. The panel shows the current route,
bootstrap progress and reason for fallback.

Nexio blocks browser web requests during startup and if the connection fails.
Tor mode assigns regular tabs, private tabs, Google tabs and the browser UI
separate SOCKS listeners, each with destination isolation. Check IP uses the
Tor Project endpoint while Tor is enabled.

The Windows x64 files come from the signed Tor Expert Bundle 16.0.1:
https://archive.torproject.org/tor-package-archive/torbrowser/16.0.1/

  tor/tor.exe                         Tor client
  pluggable_transports/lyrebird.exe   Pluggable transports
  data/geoip and data/geoip6           Tor country lookup data
  LICENSE-tor.txt, LICENSE-lyrebird.txt

The built-in bridge lines in lib/snowflake-bridges.json and
lib/tor-fallback-bridges.json come from the bundle's
tor/pluggable_transports/pt_config.json. For an update, verify the
new Expert Bundle's detached signature and SHA-256, then refresh the Tor and
Lyrebird binaries, licenses, GeoIP data, and bridge lines together.

On Linux, install Tor through your package manager. For bridges, install
Lyrebird in /usr/bin or /usr/local/bin from a trusted package or a verified
Tor Expert Bundle. Nexio can also use Lyrebird placed in its bundled
pluggable_transports directory.
