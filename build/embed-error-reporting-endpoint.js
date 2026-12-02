'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { errorReportEndpoint } = require('../lib/error-report-schema');

const configured = process.env.NEXIO_ERROR_REPORT_URL;
if (configured) {
  const url = errorReportEndpoint(configured);
  if (!url) throw new Error('NEXIO_ERROR_REPORT_URL must be an HTTPS URL ending in /v1/errors');
  fs.writeFileSync(path.join(__dirname, '../lib/error-reporting-endpoint.json'), JSON.stringify({ url }) + '\n');
}
