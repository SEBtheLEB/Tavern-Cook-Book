'use strict';
// Builds The Tavern Cook Book desktop app for STL Launcher (docs/desktop-app.md, docs/launcher-release.md).
// Modelled on STL Architect's scripts/package.cjs:
//   1. stage exactly what ships: desktop/ (the shell), its icon and a generated package.json;
//   2. a standalone Windows app with the STL Engine checkout's Electron (electron-builder, dir target, no ASAR);
//   3. the release ZIP STL Launcher installs (stl.app/1), written and checked by the Launcher's own app-pack.
// This repository gains no dependency: Electron and electron-builder come from the engine checkout, the ZIP
// writer from the Launcher checkout. Nothing is uploaded; publishing is a separate owner step.
//
//   node scripts/package-desktop.cjs [--out <folder>] [--channel stable|playtest] [--replace]
//
// Output: <out>/tavern-cook-book-<version>/ with app/ (the stage), dist/win-unpacked/, the ZIP and receipt.json.
// <out> defaults to Builds/ in this repository (ignored by Git). --replace deletes an earlier local build of
// the same version first; a version that has been published must be raised instead.
// Environment: STL_ENGINE_ROOT (default ../STL Engine), STL_LAUNCHER_ROOT (default ../STL Launcher).
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const APP_ID = 'tavern-cook-book';
const PRODUCT = 'The Tavern Cook Book';
const EXECUTABLE = `${PRODUCT}.exe`;
const BUNDLE_ID = 'com.stlproductionz.taverncookbook.app';
// The whole shell. Anything not listed here does not ship.
const DESKTOP_FILES = ['main.cjs', 'preload.cjs', 'app-url.cjs', 'signon-env.cjs', 'signin-receiver.cjs', 'window-state.cjs', 'smoke-report.cjs', 'shell.html'];
const ICON_SOURCE = 'src-tauri/icons/icon.ico';

/** A sibling checkout (STL Engine, STL Launcher). Also looked for beside the working directory, for a project reached through a junction. */
function sibling(name) {
  const candidates = [path.resolve(__dirname, '..', '..', name), path.resolve(process.cwd(), '..', name)];
  return candidates.find(folder => fs.existsSync(path.join(folder, 'package.json'))) || candidates[0];
}

async function packageDesktop({
  projectRoot = path.resolve(__dirname, '..'),
  engineRoot = process.env.STL_ENGINE_ROOT || sibling('STL Engine'),
  launcherRoot = process.env.STL_LAUNCHER_ROOT || sibling('STL Launcher'),
  output, channel = 'stable', replace = false,
} = {}) {
  const root = fs.realpathSync(projectRoot);
  for (const [name, folder] of [['STL Engine', engineRoot], ['STL Launcher', launcherRoot]]) {
    if (!fs.existsSync(path.join(folder, 'package.json'))) throw Error(`The ${name} checkout was not found at ${folder}. Set ${name === 'STL Engine' ? 'STL_ENGINE_ROOT' : 'STL_LAUNCHER_ROOT'}.`);
  }
  const engine = fs.realpathSync(engineRoot), launcher = fs.realpathSync(launcherRoot);
  const engineRequire = createRequire(path.join(engine, 'package.json')), launcherRequire = createRequire(path.join(launcher, 'package.json'));
  const { packApplication } = launcherRequire('./scripts/app-pack.cjs');
  const project = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const version = project.version;
  if (!/^\d+\.\d+\.\d+$/.test(version || '')) throw Error('package.json has no x.y.z version.');

  const destination = path.resolve(output || path.join(root, 'Builds'), `${APP_ID}-${version}`);
  if (fs.existsSync(destination)) {
    if (!replace) throw Error(`${destination} already exists. Raise the version (published versions are immutable), or pass --replace for a local build that was never published.`);
    fs.rmSync(destination, { recursive: true, force: true, maxRetries: 5 });
  }
  fs.mkdirSync(destination, { recursive: true });
  const stage = path.join(destination, 'app');
  let finished = false;
  try {
    // 1. Stage exactly what ships.
    fs.mkdirSync(path.join(stage, 'desktop'), { recursive: true });
    for (const name of DESKTOP_FILES) fs.copyFileSync(path.join(root, 'desktop', name), path.join(stage, 'desktop', name));
    const extra = fs.readdirSync(path.join(root, 'desktop')).filter(name => !DESKTOP_FILES.includes(name) && name !== 'icon.ico');
    if (extra.length) throw Error(`desktop/ has files this script does not ship: ${extra.join(', ')}. Add them to DESKTOP_FILES or remove them.`);
    fs.copyFileSync(path.join(root, ...ICON_SOURCE.split('/')), path.join(stage, 'desktop', 'icon.ico'));
    fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({
      name: project.name, productName: PRODUCT, version, private: true,
      description: 'The Tavern Cook Book desktop app: the team Cook Book in its own window, with STL Launcher sign-on.',
      author: 'STL Productionz', main: 'desktop/main.cjs',
    }, null, 2));
    // The staged shell must at least parse, and must not carry anything that looks like a secret.
    for (const name of DESKTOP_FILES.filter(file => file.endsWith('.cjs'))) {
      const source = fs.readFileSync(path.join(stage, 'desktop', name), 'utf8');
      new (require('node:vm').Script)(`(function (exports, require, module, __filename, __dirname) {${source}\n})`, { filename: name });
      if (/TAVERN_SESSION_SECRET|TAVERN_STL_SIGNON_SECRET|SERVICE_ROLE_KEY|BEGIN [A-Z ]*PRIVATE KEY/.test(source)) throw Error(`${name} mentions a backend secret; the desktop app must not know any.`);
    }

    // 2. A standalone app with the engine's Electron.
    const builder = engineRequire('electron-builder'), dist = path.join(destination, 'dist');
    const electronVersion = engineRequire('electron/package.json').version;
    await builder.build({
      projectDir: stage, publish: 'never', targets: builder.Platform.WINDOWS.createTarget('dir', builder.Arch.x64),
      config: {
        appId: BUNDLE_ID, productName: PRODUCT, asar: false, npmRebuild: false, nodeGypRebuild: false,
        electronVersion, electronDist: path.join(engine, 'node_modules/electron/dist'),
        directories: { output: dist }, files: ['**/*'], win: { executableName: PRODUCT, icon: path.join(stage, 'desktop/icon.ico') },
      },
    });
    const unpacked = path.join(dist, 'win-unpacked');
    if (!fs.existsSync(path.join(unpacked, EXECUTABLE))) throw Error(`The app did not build: ${EXECUTABLE} is missing.`);

    // 3. The Launcher's package: inventory, policy checks, ZIP.
    const zip = path.join(destination, `The-Tavern-Cook-Book-${version}.zip`);
    const packed = await packApplication({ directory: unpacked, destination: zip, appId: APP_ID, version, channel, executable: EXECUTABLE });
    const receipt = {
      ...packed, entryPoint: `Application/${EXECUTABLE}`, unpacked, builtAt: new Date().toISOString(),
      shell: DESKTOP_FILES.map(name => `desktop/${name}`).concat('desktop/icon.ico'),
      engine: { root: engine, electron: electronVersion }, launcher: { root: launcher },
    };
    fs.writeFileSync(path.join(destination, 'receipt.json'), JSON.stringify(receipt, null, 2));
    finished = true;
    return receipt;
  } finally {
    // A failed build leaves nothing behind that could be mistaken for a package.
    if (!finished) fs.rmSync(destination, { recursive: true, force: true, maxRetries: 5 });
  }
}

if (require.main === module) {
  const arg = name => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  packageDesktop({ channel: arg('--channel') || 'stable', output: arg('--out'), replace: process.argv.includes('--replace') })
    .then(receipt => console.log(JSON.stringify(receipt, null, 2)))
    .catch(error => { console.error(error.message || error); process.exit(1); });
}
module.exports = { packageDesktop, APP_ID, PRODUCT, EXECUTABLE, DESKTOP_FILES };
