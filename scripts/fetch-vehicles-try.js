#!/usr/bin/env node
/*
 Enhanced vehicle fetcher: tries multiple filename and path variants
 Usage:
  node scripts/fetch-vehicles-try.js --download
*/
const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const MAPPINGS_DIR = path.join(ROOT, 'src', 'lang', 'mappings');
const VEHICLE_DIR = path.join(ROOT, 'src', 'assets', 'img', 'vehicles');
const REMOTE_HOST = 'https://static.encyclopedia.warthunder.com';
const REMOTE_PATHS = ['images', 'images/vehicles', 'images/encyclopedia'];
const REMOTE_EXTS = ['png', 'webp'];
const LOCAL_EXT = 'avif';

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

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, res => {
      if (res.statusCode !== 200) {
        try { fs.unlinkSync(dest); } catch (e) {}
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve()));
    }).on('error', err => {
      try { fs.unlinkSync(dest); } catch (e) {}
      reject(err);
    });
  });
}

function generateVariants(filename) {
  const v = new Set();
  const base = filename;
  v.add(base);
  // swap - and _
  v.add(base.replace(/-/g, '_'));
  v.add(base.replace(/_/g, '-'));
  // remove double separators
  v.add(base.replace(/__+/g, '_'));
  // lowercase
  v.add(base.toLowerCase());
  v.add(base.toUpperCase());

  // strip common suffixes
  const suffixes = ['_event','_tutorial','_test','_killstreak','_destroyed_unit','_destroyed','_burned','_damaged','_fake','_gear_test','_ns23'];
  for (const s of suffixes) {
    if (base.endsWith(s)) {
      v.add(base.slice(0, -s.length));
      v.add(base.slice(0, -s.length).replace(/_/g,'-'));
    }
  }

  // short variants: drop country tags after last underscore if looks like suffix
  const parts = base.split('_');
  if (parts.length > 2) {
    v.add(parts.slice(0, parts.length-1).join('_'));
    v.add(parts.slice(0, parts.length-1).join('-'));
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
    // also try type-specific folder
    for (const name of variants) {
      for (const ext of REMOTE_EXTS) {
        candidates.push(`${REMOTE_HOST}/${p}/${entry.type}/${name}.${ext}`);
      }
    }
  }

  const dir = path.dirname(entry.localPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPng = entry.localPath.replace(/\.avif$/i, '.png');

  for (const url of candidates) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await download(url, tmpPng);
      // success
      let converted = false;
      try {
        const sharp = require('sharp');
        // eslint-disable-next-line no-await-in-loop
        await sharp(tmpPng).avif({ quality: 60 }).toFile(entry.localPath);
        fs.unlinkSync(tmpPng);
        converted = true;
      } catch (e) {
        // conversion failed or sharp not present - keep PNG
      }
      return { ok: true, url, converted, out: converted ? entry.localPath : tmpPng };
    } catch (e) {
      // continue to next candidate
    }
  }
  return { ok: false };
}

async function run() {
  const files = readJsonFiles(MAPPINGS_DIR);
  const missing = [];

  for (const f of files) {
    const vehicles = collectVehicles(f.content);
    for (const v of vehicles) {
      const localPath = path.join(VEHICLE_DIR, v.type, `${v.filename}.${LOCAL_EXT}`);
      if (!fileExists(localPath)) {
        missing.push({ type: v.type, filename: v.filename, localPath });
      }
    }
  }

  if (missing.length === 0) {
    console.log('No missing vehicle images detected.');
    return;
  }

  console.log(`Found ${missing.length} missing vehicle images. Will try variants when --download.`);
  if (!doDownload) {
    console.log('Run with --download to attempt fetching with multiple variants.');
    return;
  }

  const results = { fetched: [], failed: [] };
  let i = 0;
  for (const entry of missing) {
    i += 1;
    console.log(`(${i}/${missing.length}) Trying ${entry.type}/${entry.filename} ...`);
    // eslint-disable-next-line no-await-in-loop
    const res = await tryFetchFor(entry);
    if (res.ok) {
      console.log(`  Success: ${res.url} -> ${res.out}`);
      results.fetched.push({ entry, url: res.url, out: res.out });
    } else {
      console.warn(`  Failed: no variant found for ${entry.filename}`);
      results.failed.push(entry);
    }
  }

  console.log(`Done. fetched=${results.fetched.length} failed=${results.failed.length}`);
  const outReport = path.join(ROOT, 'scripts', 'fetch-vehicles-report.json');
  fs.writeFileSync(outReport, JSON.stringify(results, null, 2), 'utf8');
  console.log(`Report written: ${outReport}`);
}

run().catch(e => { console.error('Error:', e); process.exit(1); });
