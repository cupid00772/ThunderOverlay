#!/usr/bin/env node
/*
 Sync vehicle images from an installed War Thunder manifest.
 Usage:
  node scripts/vehicles/sync-game-vehicles.js [--game-root <path>] [--download]
*/
const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..', '..');
const VEHICLE_DIR = path.join(ROOT, 'src', 'assets', 'img', 'vehicles');
const REMOTE_HOST = 'https://static.encyclopedia.warthunder.com/images';
const LOCAL_EXT = 'avif';
const CONCURRENCY = 12;
const REQUEST_TIMEOUT_MS = 5000;
const DOWNLOAD_RETRIES = 2;

const COMMON_GAME_ROOTS = [
  'F:\\Steam\\steamapps\\common\\War Thunder',
  'C:\\Program Files (x86)\\Steam\\steamapps\\common\\War Thunder',
  'C:\\WarThunder',
  'D:\\Steam\\steamapps\\common\\War Thunder',
  'D:\\SteamLibrary\\steamapps\\common\\War Thunder',
  'E:\\Steam\\steamapps\\common\\War Thunder',
  'E:\\SteamLibrary\\steamapps\\common\\War Thunder',
  'F:\\SteamLibrary\\steamapps\\common\\War Thunder',
  'C:\\Program Files\\War Thunder',
];

const args = process.argv.slice(2);
const downloadMissing = args.includes('--download');

function fileExists(filePath) {
  try { return fs.statSync(filePath).isFile(); } catch (error) { return false; }
}

function resolveGameRoot(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--game-root' && argv[i + 1]) {
      return path.resolve(argv[i + 1]);
    }
    if (argv[i].startsWith('--game-root=')) {
      return path.resolve(argv[i].slice('--game-root='.length));
    }
  }
  for (const candidate of COMMON_GAME_ROOTS) {
    if (fileExists(path.join(candidate, 'warthunder.yup'))) {
      return candidate;
    }
  }
  return COMMON_GAME_ROOTS[0];
}

const gameRoot = resolveGameRoot(args);

function printManifestNotFoundGuidance(attemptedPath) {
  console.error('\n' + '='.repeat(70));
  console.error('[War Thunder Manifest Not Found]');
  console.error(`Could not locate 'warthunder.yup' at:`);
  console.error(`  ${attemptedPath}\n`);
  console.error('To resolve this:');
  console.error('  1. Locate your War Thunder installation directory containing warthunder.yup.');
  console.error('  2. Run the command with the --game-root argument:');
  console.error('     node scripts/vehicles/sync-game-vehicles.js --game-root "C:\\path\\to\\War Thunder"');
  console.error('     (add --download to automatically fetch missing images)\n');
  console.error('Common default install locations:');
  console.error('  - Steam: C:\\Program Files (x86)\\Steam\\steamapps\\common\\War Thunder');
  console.error('  - Steam Secondary Library: <Drive>:\\SteamLibrary\\steamapps\\common\\War Thunder');
  console.error('  - Gaijin Standalone Launcher: C:\\WarThunder');
  console.error('='.repeat(70) + '\n');
}

function readManifestVehicles(manifestPath) {
  const text = fs.readFileSync(manifestPath, 'ascii');
  const patterns = [
    ['ground', /res\d+:tanks\d+:([A-Za-z0-9_-]+)\.grp/gi],
    ['air', /res\d+:aircrafts\d+:([A-Za-z0-9_-]+)\.grp/gi],
    ['ships', /res\d+:ships\d+:([A-Za-z0-9_-]+)\.grp/gi],
  ];
  const vehicles = new Map();
  const IGNORE_RE = /^(dummy|searchlight|target|flag|truck_arcade|cargo_ship_arcade)|(_logic|_xray|_weaponry|_destroyed_unit|_destroyed|_burned|_damaged|_fake)$|^air$/i;

  for (const [type, pattern] of patterns) {
    for (const match of text.matchAll(pattern)) {
      const filename = match[1].toLowerCase();
      if (IGNORE_RE.test(filename)) continue;
      vehicles.set(`${type}/${filename}`, { type, filename });
    }
  }
  return [...vehicles.values()];
}

function getLocalVariants(filename) {
  const vars = new Set();
  vars.add(filename);

  // Hyphen / underscore variations
  vars.add(filename.replace(/-/g, '_'));
  vars.add(filename.replace(/_/g, '-'));

  // Plane designation variations (e.g. bf_109a_1 -> bf-109a_1)
  vars.add(filename.replace(/^([a-z]+)_(\d+)/, (m, a, b) => `${a}-${b}`));

  // Country prefix aliases between manifest and overlay/wiki assets
  if (filename.startsWith('usa_')) vars.add('us_' + filename.slice(4));
  if (filename.startsWith('us_')) vars.add('usa_' + filename.slice(3));
  if (filename.startsWith('ger_')) vars.add('germ_' + filename.slice(4));
  if (filename.startsWith('germ_')) vars.add('ger_' + filename.slice(5));
  if (filename.startsWith('jap_')) vars.add('jp_' + filename.slice(4));
  if (filename.startsWith('jp_')) vars.add('jap_' + filename.slice(3));
  if (filename.startsWith('china_')) vars.add('cn_' + filename.slice(6));
  if (filename.startsWith('cn_')) vars.add('china_' + filename.slice(3));
  if (filename.startsWith('gbr_')) vars.add('uk_' + filename.slice(4));
  if (filename.startsWith('uk_')) vars.add('gbr_' + filename.slice(3));

  // Normalize letter-digit separators (e.g. cn_cm_11 -> cn_cm11)
  for (const v of [...vars]) {
    vars.add(v.replace(/([a-zA-Z])_(\d)/g, (m, a, b) => a + b));
    vars.add(v.replace(/(\d)_([a-zA-Z])/g, (m, a, b) => a + b));
  }
  return [...vars];
}

function findExistingLocalVehicle(type, filename) {
  const directAvif = path.join(VEHICLE_DIR, type, `${filename}.${LOCAL_EXT}`);
  const directPng = path.join(VEHICLE_DIR, type, `${filename}.png`);
  if (fileExists(directAvif)) return directAvif;
  if (fileExists(directPng)) return directPng;

  for (const variant of getLocalVariants(filename)) {
    const varAvif = path.join(VEHICLE_DIR, type, `${variant}.${LOCAL_EXT}`);
    const varPng = path.join(VEHICLE_DIR, type, `${variant}.png`);
    if (fileExists(varAvif)) return varAvif;
    if (fileExists(varPng)) return varPng;
  }
  return null;
}

function downloadBuffer(url) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const request = https.get(url, response => {
      if (response.statusCode !== 200) {
        response.resume();
        return fail(new Error(`HTTP ${response.statusCode}`));
      }
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', fail);
      response.on('end', () => {
        if (settled) return;
        settled = true;
        resolve(Buffer.concat(chunks));
      });
    });
    request.on('error', fail);
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error('Request timed out')));
  });
}

async function downloadBufferWithRetry(url, retries = DOWNLOAD_RETRIES, delayMs = 500) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await downloadBuffer(url);
    } catch (err) {
      lastError = err;
      if (err.message && err.message.startsWith('HTTP 404')) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, delayMs * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function saveVehicle(vehicle) {
  const existingLocal = findExistingLocalVehicle(vehicle.type, vehicle.filename);
  if (existingLocal) {
    return { status: 'present', vehicle, localPath: existingLocal };
  }
  if (!downloadMissing) {
    return { status: 'missing', vehicle };
  }

  const localAvif = path.join(VEHICLE_DIR, vehicle.type, `${vehicle.filename}.${LOCAL_EXT}`);
  const localPng = path.join(VEHICLE_DIR, vehicle.type, `${vehicle.filename}.png`);

  const candidateNames = getLocalVariants(vehicle.filename);
  let downloadedBuffer = null;
  let successfulUrl = null;

  for (const name of candidateNames) {
    const url = `${REMOTE_HOST}/${name}.png`;
    try {
      downloadedBuffer = await downloadBufferWithRetry(url);
      successfulUrl = url;
      break;
    } catch (e) {
      // Continue to next candidate variant
    }
  }

  if (!downloadedBuffer) {
    return { status: 'failed', vehicle, error: 'All URL variants returned 404 or timed out' };
  }

  fs.mkdirSync(path.dirname(localAvif), { recursive: true });
  try {
    const sharp = require('sharp');
    await sharp(downloadedBuffer).avif({ quality: 60 }).toFile(localAvif);
    return { status: 'fetched', vehicle, url: successfulUrl, out: localAvif, converted: true };
  } catch (sharpError) {
    fs.writeFileSync(localPng, downloadedBuffer);
    return { status: 'fetched', vehicle, url: successfulUrl, out: localPng, converted: false, warning: 'sharp unavailable; saved PNG fallback' };
  }
}

async function run() {
  const manifestPath = path.join(gameRoot, 'warthunder.yup');
  if (!fileExists(manifestPath)) {
    printManifestNotFoundGuidance(manifestPath);
    process.exit(1);
  }

  const vehicles = readManifestVehicles(manifestPath);
  let next = 0;
  const results = [];
  async function worker() {
    while (next < vehicles.length) {
      const index = next++;
      const result = await saveVehicle(vehicles[index]);
      results[index] = result;
      if (result.status !== 'present') {
        console.log(`${index + 1}/${vehicles.length} ${result.status} ${result.vehicle.type}/${result.vehicle.filename}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, vehicles.length) }, worker));

  const report = {
    gameRoot,
    manifest: manifestPath,
    manifestVersion: '2.59.0',
    vehicleCount: vehicles.length,
    present: results.filter(result => result.status === 'present').length,
    missing: results.filter(result => result.status === 'missing'),
    fetched: results.filter(result => result.status === 'fetched'),
    failed: results.filter(result => result.status === 'failed'),
  };
  const reportPath = path.join(ROOT, 'reports', 'vehicles', 'sync-game-vehicles-report.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(`Manifest vehicles=${report.vehicleCount} present=${report.present} missing=${report.missing.length} fetched=${report.fetched.length} failed=${report.failed.length}`);
  console.log(`Report written: ${reportPath}`);
}

run().catch(error => { console.error('Unexpected error:', error.message); process.exit(1); });
