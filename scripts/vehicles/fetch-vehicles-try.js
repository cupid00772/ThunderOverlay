#!/usr/bin/env node
/*
 Enhanced vehicle fetcher: tries multiple filename and path variants
 Usage:
  node scripts/vehicles/fetch-vehicles-try.js --download
*/
const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..', '..');
const MAPPINGS_DIR = path.join(ROOT, 'src', 'lang', 'mappings');
const VEHICLE_DIR = path.join(ROOT, 'src', 'assets', 'img', 'vehicles');
const REMOTE_HOST = 'https://static.encyclopedia.warthunder.com';
const REMOTE_PATHS = ['images', 'images/vehicles', 'images/encyclopedia'];
const REMOTE_EXTS = ['png', 'webp'];
const LOCAL_EXT = 'avif';
const CANDIDATE_CONCURRENCY = 12;
const VEHICLE_CONCURRENCY = 6;
const REQUEST_TIMEOUT_MS = 5000;
const DOWNLOAD_RETRIES = 1;

const args = process.argv.slice(2);
const doDownload = args.includes('--download');

function readJsonFiles(dir) {
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .map(f => ({ name: f, content: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
}

function collectVehicles(mappingJson) {
  const vehicles = [];
  if (!mappingJson.vehicles) return vehicles;
  for (const [type, map] of Object.entries(mappingJson.vehicles)) {
    for (const [localized, filename] of Object.entries(map)) {
      vehicles.push({ type, filename });
    }
  }
  return vehicles;
}

function fileExists(p) {
  try { return fs.statSync(p).isFile(); } catch (e) { return false; }
}

function downloadBuffer(url) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = err => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const request = https.get(url, res => {
      if (res.statusCode !== 200) {
        res.resume();
        return fail(new Error(`HTTP ${res.statusCode}`));
      }
      res.on('error', fail);
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        if (settled) return;
        settled = true;
        resolve(Buffer.concat(chunks));
      });
    });
    request.on('error', fail);
    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new Error('Request timed out'));
    });
  });
}

async function downloadBufferWithRetry(url, retries = DOWNLOAD_RETRIES, delayMs = 300) {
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

function generateVariants(filename) {
  const v = new Set();
  const base = filename.toLowerCase();
  v.add(base);

  // Swap hyphens and underscores
  v.add(base.replace(/-/g, '_'));
  v.add(base.replace(/_/g, '-'));
  v.add(base.replace(/__+/g, '_'));
  v.add(base.replace(/--+/g, '-'));

  // Common plane prefixes: bf_109 -> bf-109, fw_190 -> fw-190
  v.add(base.replace(/^([a-z]+)_(\d+)/, (m, a, b) => `${a}-${b}`));
  v.add(base.replace(/^([a-z]+)-(\d+)/, (m, a, b) => `${a}_${b}`));

  // Normalize letter-digit separators (e.g. cn_cm_11 -> cn_cm11, a_10 -> a10)
  v.add(base.replace(/([a-zA-Z])_(\d)/g, (m, a, b) => a + b));
  v.add(base.replace(/(\d)_([a-zA-Z])/g, (m, a, b) => a + b));

  // Uppercase
  v.add(base.toUpperCase());

  // Country prefix aliases (manifest vs wiki CDN)
  const prefixSwaps = [
    [/^ger_/, 'germ_'], [/^germ_/, 'ger_'],
    [/^usa_/, 'us_'], [/^us_/, 'usa_'],
    [/^uk_/, 'gbr_'], [/^gbr_/, 'uk_'],
    [/^jp_/, 'jap_'], [/^jap_/, 'jp_'],
    [/^it_/, 'ita_'], [/^ita_/, 'it_'],
    [/^cn_/, 'china_'], [/^china_/, 'cn_'],
    [/^ussr_/, 'su_'], [/^su_/, 'ussr_'],
  ];
  for (const [re, rep] of prefixSwaps) {
    if (re.test(base)) {
      const swapped = base.replace(re, rep);
      v.add(swapped);
      v.add(swapped.replace(/-/g, '_'));
      v.add(swapped.replace(/_/g, '-'));
    }
  }

  // Strip common suffixes
  const suffixes = [
    '_event', '_tutorial', '_test', '_killstreak', '_destroyed_unit',
    '_destroyed', '_burned', '_damaged', '_fake', '_gear_test', '_ns23',
    '_missile_test', '_noguns', '_searchlight_top', '_hockey', '_skeleton_turrets',
    '_tent', '_empty', '_target', '_arcade', '_ec', '_uparmor', '_sm_ling'
  ];
  for (const s of suffixes) {
    if (base.endsWith(s)) {
      const stripped = base.slice(0, -s.length);
      v.add(stripped);
      v.add(stripped.replace(/_/g, '-'));
      v.add(stripped.replace(/-/g, '_'));
    }
  }

  // Drop trailing segment if looks like country/variant tag
  const parts = base.split('_');
  if (parts.length > 2) {
    v.add(parts.slice(0, parts.length - 1).join('_'));
    v.add(parts.slice(0, parts.length - 1).join('-'));
  }

  return Array.from(v).filter(Boolean);
}

async function tryFetchFor(entry) {
  const candidates = [];
  const variants = generateVariants(entry.filename);
  for (const p of REMOTE_PATHS) {
    for (const name of variants) {
      for (const ext of REMOTE_EXTS) {
        candidates.push(`${REMOTE_HOST}/${p}/${name}.${ext}`);
      }
    }
    // Also try type-specific folder
    for (const name of variants) {
      for (const ext of REMOTE_EXTS) {
        candidates.push(`${REMOTE_HOST}/${p}/${entry.type}/${name}.${ext}`);
      }
    }
  }

  const dir = path.dirname(entry.localPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPng = entry.localPath.replace(/\.avif$/i, '.png');

  let nextCandidate = 0;
  let winningResult;
  async function worker() {
    while (!winningResult) {
      const index = nextCandidate;
      nextCandidate += 1;
      if (index >= candidates.length) return;
      try {
        const buffer = await downloadBufferWithRetry(candidates[index]);
        if (!winningResult) winningResult = { url: candidates[index], buffer };
      } catch (e) {
        // Try the next candidate in this worker.
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(CANDIDATE_CONCURRENCY, candidates.length) },
    () => worker(),
  );
  await Promise.all(workers);
  if (!winningResult) return { ok: false };

  let converted = false;
  try {
    const sharp = require('sharp');
    await sharp(winningResult.buffer).avif({ quality: 60 }).toFile(entry.localPath);
    converted = true;
  } catch (e) {
    fs.writeFileSync(tmpPng, winningResult.buffer);
    console.warn(`    [Warning] sharp conversion to AVIF unavailable or failed (${e.message}); saved PNG fallback to ${tmpPng}`);
  }
  return {
    ok: true,
    url: winningResult.url,
    converted,
    out: converted ? entry.localPath : tmpPng,
  };
}

async function run() {
  const files = readJsonFiles(MAPPINGS_DIR);
  const missingMap = new Map();

  for (const f of files) {
    const vehicles = collectVehicles(f.content);
    for (const v of vehicles) {
      const localAvif = path.join(VEHICLE_DIR, v.type, `${v.filename}.${LOCAL_EXT}`);
      const localPng = path.join(VEHICLE_DIR, v.type, `${v.filename}.png`);
      if (!fileExists(localAvif) && !fileExists(localPng)) {
        const key = `${v.type}/${v.filename}`;
        if (!missingMap.has(key)) {
          missingMap.set(key, { type: v.type, filename: v.filename, localPath: localAvif });
        }
      }
    }
  }

  const missing = [...missingMap.values()];

  if (missing.length === 0) {
    console.log('No missing vehicle images detected.');
    return;
  }

  console.log(`Found ${missing.length} unique missing vehicle images. Will try variants when --download.`);
  if (!doDownload) {
    console.log('Run with --download to attempt fetching with multiple variants.');
    return;
  }

  const results = { fetched: [], failed: [] };
  let nextEntry = 0;
  let completed = 0;
  async function processEntries() {
    while (true) {
      const index = nextEntry;
      nextEntry += 1;
      if (index >= missing.length) return;
      const entry = missing[index];
      console.log(`(${index + 1}/${missing.length}) Trying ${entry.type}/${entry.filename} ...`);
      const res = await tryFetchFor(entry);
      completed += 1;
      if (res.ok) {
        console.log(`  Success: ${res.url} -> ${res.out}`);
        results.fetched.push({ entry, url: res.url, out: res.out, converted: res.converted });
      } else {
        console.warn(`  Failed: no variant found for ${entry.filename}`);
        results.failed.push(entry);
      }
      if (completed % 25 === 0) console.log(`Progress: ${completed}/${missing.length}`);
    }
  }

  await Promise.all(Array.from(
    { length: Math.min(VEHICLE_CONCURRENCY, missing.length) },
    () => processEntries(),
  ));

  console.log(`Done. fetched=${results.fetched.length} failed=${results.failed.length}`);
  const outReport = path.join(ROOT, 'reports', 'vehicles', 'fetch-vehicles-report.json');
  fs.mkdirSync(path.dirname(outReport), { recursive: true });
  fs.writeFileSync(outReport, JSON.stringify(results, null, 2), 'utf8');
  console.log(`Report written: ${outReport}`);
}

run().catch(e => { console.error('Error:', e); process.exit(1); });
