'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { writeAtomic } = require('./profile-backups');

// Match the previous browser process against Windows Application Error events.
// The command emits only a yes/no result. Kills, power loss and normal exits are not crash evidence.
const CHECK_APPLICATION_ERROR = String.raw`
$started = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$env:NEXIO_CRASH_START)
$filter = @{LogName='Application'; ProviderName='Application Error'; Id=1000; StartTime=$started.LocalDateTime}
$events = Get-WinEvent -FilterHashtable $filter -MaxEvents 512 -ErrorAction SilentlyContinue
foreach ($event in $events) {
  $fields = @{}
  foreach ($field in ([xml]$event.ToXml()).Event.EventData.Data) {
    $fields[$field.Name] = $field.'#text'
  }
  if ($fields.AppName -ne $env:NEXIO_CRASH_APP -or $fields.ProcessId -notmatch '^0x[0-9a-f]{1,8}$' -or
      $fields.ProcessCreationTime -notmatch '^0x[0-9a-f]{1,16}$') { continue }
  try {
    $eventPid = [Convert]::ToUInt32($fields.ProcessId.Substring(2), 16)
    $created = [DateTime]::FromFileTimeUtc([Convert]::ToInt64($fields.ProcessCreationTime.Substring(2), 16))
    if ($eventPid -eq [long]$env:NEXIO_CRASH_PID -and [Math]::Abs(($created - $started.UtcDateTime).TotalSeconds) -le 15) {
      Write-Output 'crash'
      break
    }
  } catch { }
}
`;

function watchWindowsCrash(directory, executable, onCrash) {
  const file = path.join(directory, 'browser-process.json');
  let stopped = false;
  const clear = () => {
    stopped = true;
    try { fs.rmSync(file, { force: true }); } catch { }
  };
  let prior;
  try {
    if (fs.statSync(file).size < 256) prior = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { }
  try {
    fs.mkdirSync(directory, { recursive: true });
    const started = process.getCreationTime?.() ?? Math.round(Date.now() - process.uptime() * 1000);
    writeAtomic(file, JSON.stringify({ pid: process.pid, started: Math.trunc(started) }));
  } catch { }
  if (Number.isSafeInteger(prior?.pid) && prior.pid > 0 && prior.pid <= 0xffffffff &&
    Number.isSafeInteger(prior.started) && Date.now() >= prior.started && Date.now() - prior.started < 7 * 86400000) {
    const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    execFile(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', CHECK_APPLICATION_ERROR], {
      timeout: 8000, maxBuffer: 1024, windowsHide: true,
      env: { ...process.env, NEXIO_CRASH_START: String(prior.started), NEXIO_CRASH_PID: String(prior.pid), NEXIO_CRASH_APP: path.basename(executable) }
    }, (error, output) => { if (!stopped && !error && output.trim() === 'crash') onCrash(); });
  }
  return clear;
}

module.exports = { watchWindowsCrash };
