#!/usr/bin/env node
/*
 Simple asset fetcher for ThunderOverlay
 Usage:
  node scripts/fetch-assets.js        # dry-run: list missing vehicle images
  node scripts/fetch-assets.js --download  # actually download missing PNGs and try convert to AVIF if `sharp` is installed

 The script scans `src/lang/mappings/*.json` for vehicle filenames and checks
 `src/assets/img/vehicles/{ground,air,ships}/{name}.avif` for existence.
 If missing it reports the remote URL at War Thunder encyclopedia.
*/

const fs = require("fs");
const path = require("path");
const https = require("https");

const ROOT = path.resolve(__dirname, "..");
const MAPPINGS_DIR = path.join(ROOT, "src", "lang", "mappings");
const VEHICLE_DIR = path.join(ROOT, "src", "assets", "img", "vehicles");
const REMOTE_HOST = "https://static.encyclopedia.warthunder.com";
const REMOTE_PATH = "images";
const REMOTE_EXT = "png";
const LOCAL_EXT = "avif";
const REMOTE_AVATAR_HOST = "https://avatars.warthunder.com/img";

const args = process.argv.slice(2);
const doDownload = args.includes("--download");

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
    try {
        return fs.statSync(p).isFile();
    } catch (e) {
        return false;
    }
}

function download(url, dest) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(dest);
        https.get(url, res => {
            if (res.statusCode !== 200) {
                fs.unlinkSync(dest);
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

async function run() {
    const files = readJsonFiles(MAPPINGS_DIR);
    const missing = [];

    for (const f of files) {
        const vehicles = collectVehicles(f.content);
        for (const v of vehicles) {
            const localPath = path.join(VEHICLE_DIR, v.type, `${v.filename}.${LOCAL_EXT}`);
            if (!fileExists(localPath)) {
                const remote = `${REMOTE_HOST}/${REMOTE_PATH}/${v.filename}.${REMOTE_EXT}`;
                missing.push({ type: v.type, filename: v.filename, localPath, remote });
            }
        }
    }

    // include avatars from settings.json (if present)
    try {
        const settingsPath = path.join(ROOT, 'src', 'settings.json');
        if (fs.existsSync(settingsPath)) {
            const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
            if (Array.isArray(settings.squad)) {
                for (const member of settings.squad) {
                    if (member && member.avatar) {
                        const avatarName = member.avatar;
                        const localPath = path.join(ROOT, 'src', 'assets', 'img', 'avatars', `${avatarName}.${LOCAL_EXT}`);
                        if (!fileExists(localPath)) {
                            const remote = `${REMOTE_AVATAR_HOST}/${avatarName}.png`;
                            missing.push({ type: 'avatars', filename: avatarName, localPath, remote, isAvatar: true });
                        }
                    }
                }
            }
        }
    } catch (e) {
        console.warn('Could not read settings.json for avatars:', e.message);
    }

    // dedupe by filename + type
    const dedup = new Map();
    for (const m of missing) {
        dedup.set(`${m.type}/${m.filename}`, m);
    }

    const list = Array.from(dedup.values());
    if (list.length === 0) {
        console.log("No missing vehicle images detected.");
        return;
    }

    console.log(`Found ${list.length} missing vehicle images (sample up to 30):`);
    list.slice(0, 30).forEach(m => console.log(`${m.type}/${m.filename} -> ${m.remote}`));

    if (!doDownload) {
        console.log("Run with --download to fetch missing images into the local assets folder.");
        return;
    }

    // ensure folders exist
    for (const m of list) {
        const dir = path.dirname(m.localPath);
        fs.mkdirSync(dir, { recursive: true });
        const tmpPng = m.localPath.replace(/\.avif$/i, '.png');
        try {
            console.log(`Downloading ${m.remote} -> ${tmpPng}`);
            // eslint-disable-next-line no-await-in-loop
            await download(m.remote, tmpPng);
            // try convert to avif if sharp is available
            let converted = false;
            try {
                // eslint-disable-next-line global-require, import/no-extraneous-dependencies
                const sharp = require('sharp');
                // eslint-disable-next-line no-await-in-loop
                await sharp(tmpPng).avif({ quality: 60 }).toFile(m.localPath);
                fs.unlinkSync(tmpPng);
                converted = true;
                console.log(`Converted to AVIF: ${m.localPath}`);
            } catch (e) {
                console.warn('Conversion to AVIF skipped (sharp missing or failed). PNG saved as fallback:', tmpPng);
            }
            if (!converted) {
                // leave PNG as-is so remote fallback still works locally if the code is adapted
            }
        } catch (e) {
            console.warn(`Failed to download ${m.remote}: ${e.message}`);
        }
    }

    console.log('Done.');
}

run().catch(err => {
    console.error('Error:', err);
    process.exit(1);
});
