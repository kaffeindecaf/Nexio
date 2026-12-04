'use strict';

const { spawn } = require('node:child_process');
const { accessSync, constants, realpathSync, statSync } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');

function installableUpdateTarget(platform, env = process.env) {
  if (platform === 'win32' && !env.PORTABLE_EXECUTABLE_FILE) return 'windows-nsis-x64';
  if (platform === 'linux' && writableAppImage(env.APPIMAGE)) return 'linux-appimage-x64';
  return null;
}

function writableAppImage(file) {
  if (!file || !path.isAbsolute(file)) return false;
  try {
    const image = realpathSync(file);
    if (!statSync(image).isFile()) return false;
    accessSync(path.dirname(image), constants.W_OK | constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function appImageRelaunchArgs(commandLine) {
  const args = [];
  const ozone = commandLine.getSwitchValue('ozone-platform');
  if (['auto', 'wayland', 'x11'].includes(ozone)) args.push('--ozone-platform=' + ozone);
  if (commandLine.hasSwitch('disable-gpu')) args.push('--disable-gpu');
  return args;
}

// Wait outside Nexio so NSIS can replace the installed files after all windows close.
const waitForWindowsInstaller = `
$ErrorActionPreference = 'Stop'
$ready = $env:NEXIO_UPDATE_PACKAGE + '.ready'
try {
  $browser = Get-Process -Id ([int]$env:NEXIO_UPDATE_PARENT) -ErrorAction SilentlyContinue
  [System.IO.File]::WriteAllText($ready, 'ready')
  if ($browser -and !$browser.WaitForExit(30000)) { exit 1 }
  $digest = (Get-FileHash -LiteralPath $env:NEXIO_UPDATE_PACKAGE -Algorithm SHA256).Hash
  if ($digest -ne $env:NEXIO_UPDATE_SHA256) { throw 'The downloaded package changed.' }
  $setup = Start-Process -FilePath $env:NEXIO_UPDATE_PACKAGE -ArgumentList '/S', '--updated', '--force-run' -WindowStyle Hidden -Wait -PassThru
  if ($setup.ExitCode -ne 0) { throw 'The installer did not complete.' }
} catch {
  Start-Process -FilePath $env:NEXIO_UPDATE_BROWSER
} finally {
  Remove-Item -LiteralPath $ready -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $env:NEXIO_UPDATE_PACKAGE -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Split-Path -LiteralPath $env:NEXIO_UPDATE_PACKAGE) -ErrorAction SilentlyContinue
}
`;

function startWindowsInstaller(file, digest, browser) {
  const systemRoot = process.env.SystemRoot;
  if (!systemRoot || !path.isAbsolute(systemRoot)) throw new Error('Windows PowerShell is unavailable');
  const powershell = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return new Promise((resolve, reject) => {
    const child = spawn(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand',
      Buffer.from(waitForWindowsInstaller, 'utf16le').toString('base64')], {
      windowsHide: true, detached: true, stdio: 'ignore',
      env: { ...process.env, NEXIO_UPDATE_PARENT: String(process.pid), NEXIO_UPDATE_PACKAGE: file,
        NEXIO_UPDATE_SHA256: digest, NEXIO_UPDATE_BROWSER: browser }
    });
    const timer = setTimeout(() => {
      child.kill();
      finish(new Error('The Windows update helper did not start'));
    }, 5000);
    const poll = setInterval(async () => {
      if (await fs.access(file + '.ready').then(() => true, () => false)) finish();
    }, 60);
    let finished = false;
    function finish(error) {
      if (finished) return;
      finished = true;
      clearInterval(poll);
      clearTimeout(timer);
      child.unref();
      if (error) reject(error);
      else resolve();
    }
    child.once('error', finish);
    child.once('exit', () => finish(new Error('The Windows update helper exited early')));
  });
}

async function installAppImage(file, image) {
  // The download is staged on the same filesystem so replacement is atomic.
  const installed = await fs.stat(image);
  if (!installed.isFile()) throw new Error('The AppImage is unavailable');
  await fs.chmod(file, installed.mode & 0o777);
  await fs.rename(file, image);
}

module.exports = { installableUpdateTarget, startWindowsInstaller, installAppImage, appImageRelaunchArgs };
