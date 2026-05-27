#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const SETTINGS = path.join(ROOT, 'src', 'settings.json');
const AVATAR_DIR = path.join(ROOT, 'src', 'assets', 'img', 'avatars');
const REMOTE_AVATAR_HOST = 'https://avatars.warthunder.com/img';
const LOCAL_EXT = 'avif';

const args = process.argv.slice(2);
const doDownload = args.includes('--download');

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

function readSettings() {
  if (!fs.existsSync(SETTINGS)) return null;
  try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch (e) { return null; }
}

async function run() {
  const settings = readSettings();
  if (!settings || !Array.isArray(settings.squad)) {
    console.log('No squad avatars found in src/settings.json');
    return;
  }

  const avatars = new Set();
  for (const m of settings.squad) {
    if (m && m.avatar) avatars.add(m.avatar);
  }

  const list = Array.from(avatars).map(name => {
    const localPath = path.join(AVATAR_DIR, `${name}.${LOCAL_EXT}`);
    const remote = `${REMOTE_AVATAR_HOST}/${name}.png`;
    return { name, localPath, remote };
  }).filter(item => !fileExists(item.localPath));

  if (list.length === 0) {
    console.log('No missing avatars to download.');
    return;
  }

  console.log(`Found ${list.length} missing avatars:`);
  list.forEach(i => console.log(`- ${i.name} -> ${i.remote}`));

  if (!doDownload) {
    console.log('Run with --download to actually fetch and save avatars.');
    return;
  }

  fs.mkdirSync(AVATAR_DIR, { recursive: true });

  for (const item of list) {
    const tmpPng = item.localPath.replace(/\.avif$/i, '.png');
    try {
      console.log(`Downloading ${item.remote} -> ${tmpPng}`);
      // eslint-disable-next-line no-await-in-loop
      await download(item.remote, tmpPng);
      let converted = false;
      try {
        const sharp = require('sharp');
        // eslint-disable-next-line no-await-in-loop
        await sharp(tmpPng).avif({ quality: 60 }).toFile(item.localPath);
        fs.unlinkSync(tmpPng);
        converted = true;
        console.log(`Converted to AVIF: ${item.localPath}`);
      } catch (e) {
        console.warn('sharp missing or conversion failed, leaving PNG:', tmpPng);
      }
      if (!converted) {
        // leave PNG as fallback (caller can use PNG if desired)
      }
    } catch (e) {
      console.warn(`Failed to download ${item.remote}: ${e.message}`);
    }
  }

  console.log('Avatars fetch complete.');
}

run().catch(e => { console.error('Error:', e); process.exit(1); });
