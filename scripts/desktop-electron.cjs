'use strict';
// Runs the desktop app from source with the STL Engine checkout's Electron (docs/desktop-app.md).
// This repository has no Electron of its own.
//
//   node scripts/desktop-electron.cjs [--devtools] [--hidden]
//
// Against the local web app instead of production (start `npm run dev` first):
//   PowerShell:  $env:TAVERN_COOKBOOK_URL = 'http://127.0.0.1:5173'; npm.cmd run desktop:electron
// Environment: TAVERN_COOKBOOK_ELECTRON (an electron executable), STL_ENGINE_ROOT (default ../STL Engine).
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const binary = process.platform === 'win32' ? 'electron.exe' : 'electron';

function findElectron() {
  const candidates = [
    process.env.TAVERN_COOKBOOK_ELECTRON,
    process.env.STL_ENGINE_ROOT && path.join(process.env.STL_ENGINE_ROOT, 'node_modules', 'electron', 'dist', binary),
    path.join(root, '..', 'STL Engine', 'node_modules', 'electron', 'dist', binary),
    path.join(process.cwd(), '..', 'STL Engine', 'node_modules', 'electron', 'dist', binary),
    path.join(root, 'node_modules', 'electron', 'dist', binary),
  ].filter(Boolean);
  return candidates.find(file => fs.existsSync(file)) || null;
}

function start(extra = [], { env = {}, stdio = 'inherit', windowsHide = false } = {}) {
  const electron = findElectron();
  if (!electron) throw new Error('Electron was not found. Run npm ci in the STL Engine checkout, or set TAVERN_COOKBOOK_ELECTRON to an electron executable.');
  const childEnv = { ...process.env, ...env };
  // Electron must not think it is running as plain Node.
  delete childEnv.ELECTRON_RUN_AS_NODE;
  return spawn(electron, [path.join(root, 'desktop', 'main.cjs'), ...extra], { cwd: root, stdio, windowsHide, env: childEnv });
}

module.exports = { start, findElectron, root };

if (require.main === module) {
  try {
    const child = start(process.argv.slice(2));
    child.on('exit', code => process.exit(code ?? 0));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
