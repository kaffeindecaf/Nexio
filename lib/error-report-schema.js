'use strict';

const platforms = ['win32', 'darwin', 'linux'];
const architectures = ['x64', 'arm64', 'ia32', 'arm'];
const backends = ['default', 'wayland', 'x11', 'auto', 'software'];
const crashes = ['abnormal-exit', 'crashed', 'oom', 'launch-failed', 'integrity-failure'];
const catastrophic = {
  'main-crash': ['uncaught-exception', 'native-crash'],
  'startup-failure': ['profile-unavailable', 'shell-unavailable', 'initialization-failed']
};
const detailed = {
  'shell-crash': crashes,
  'renderer-crash': crashes,
  'graphics-failure': crashes,
  'utility-failure': crashes,
  'keyring-failure': ['secure-storage-unavailable'],
  'desktop-integration-failure': ['default-browser-registration']
};
const reportFields = ['event', 'reason', 'platform', 'version', 'osVersion', 'arch', 'backend'];

const isCrashReason = reason => crashes.includes(reason);

function isErrorReport(report) {
  if (!report || typeof report !== 'object' || Object.keys(report).length !== reportFields.length ||
    !reportFields.every(key => Object.hasOwn(report, key) && typeof report[key] === 'string')) return false;
  if (!platforms.includes(report.platform) || !architectures.includes(report.arch) || !backends.includes(report.backend) ||
    !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(report.version) || !/^\d{1,3}(?:\.\d{1,3})?$/.test(report.osVersion)) return false;
  const allowed = Object.hasOwn(catastrophic, report.event) ? catastrophic[report.event]
    : report.platform !== 'win32' && Object.hasOwn(detailed, report.event) ? detailed[report.event] : null;
  return allowed?.includes(report.reason) === true;
}

function errorReportEndpoint(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.pathname === '/v1/errors' && !url.username && !url.password &&
      !url.search && !url.hash && url.hostname) return url.href;
  } catch { }
  return null;
}

module.exports = { errorReportEndpoint, isErrorReport, isCrashReason };
