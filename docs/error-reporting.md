# Anonymous error reporting

Reporting is on by default in Nexio builds that include a receiver address. Turn it off during setup or under **Settings → Privacy & data → Anonymous error reporting**. Turning it off cancels pending uploads and clears queued reports. Its preference is stored separately from settings imports and profile backups.

Windows reports a browser process crash or a failure that prevents the browser from starting. On the next launch, Nexio can detect a native Windows crash when Windows records an Application Error entry for the previous browser process. macOS and Linux also report selected browser shell, tab renderer, graphics, utility, keyring, and desktop integration failures. Reports use predefined codes and include Nexio’s version, the OS version bucket, architecture, and graphics backend. They contain no memory dumps, logs, browsing information, paths, or device identifiers. A local queue retains up to 16 reports for up to seven days. Uploads pause while Nexio’s browser proxy is enabled.

## Deploy the receiver

The receiver uses Cloudflare Workers Analytics Engine. The checked-in configuration disables Worker observability. The Worker writes only validated report fields to the dataset. It never writes request headers or source IP addresses. Cloudflare still processes connection metadata to accept the HTTPS request. Analytics Engine currently retains data for three months. [Cloudflare retention](https://developers.cloudflare.com/analytics/analytics-engine/limits/#data-retention)

From the repository root, sign in to a Cloudflare account with Workers access and deploy the receiver.

```sh
npx wrangler login
npx wrangler deploy --config error-receiver/wrangler.toml
```

Set the GitHub Actions repository variable `NEXIO_ERROR_REPORT_URL` to the deployed Worker URL with `/v1/errors` appended. The Windows, Linux, and macOS release jobs embed that address. For a local packaged build, set the same environment variable and run `node build/embed-error-reporting-endpoint.js` before packaging. The generated endpoint is ignored by Git. Remove it before packaging a build that should have no receiver.

The Analytics Engine dataset is `nexio_errors`. To review trends, query it through the account’s Analytics Engine SQL API and group by `index1` for the event type and `blob2` for the platform. Use `SUM(_sample_interval)` for the estimated count. `blob1` is the reason, then `blob3` through `blob6` are the Nexio version, OS version, architecture, and backend. Keep the query credentials on the operator side. [Analytics Engine queries](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/)
