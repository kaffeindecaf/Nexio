import schema from '../lib/error-report-schema.js';

const MAX_BODY_BYTES = 1024;
const { isErrorReport } = schema;

async function readReport(body) {
  if (!body) return null;
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/v1/errors') return new Response(null, { status: 404 });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
      Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) return new Response(null, { status: 400 });
    const report = await readReport(request.body);
    if (!isErrorReport(report)) return new Response(null, { status: 400 });
    try {
      env.ERRORS.writeDataPoint({
        indexes: [report.event],
        blobs: [report.reason, report.platform, report.version, report.osVersion, report.arch, report.backend]
      });
    } catch { return new Response(null, { status: 503 }); }
    return new Response(null, { status: 204 });
  }
};
