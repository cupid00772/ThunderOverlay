#!/usr/bin/env node
/**
 * scripts/generate-ifn1-aliases.js
 *
 * Generates src/lang/mappings/ifn1_aliases.ts from IFN1 vehicle CSV files.
 * Preserves existing manual corrections and formatting conventions.
 *
 * Usage:
 *   node scripts/generate-ifn1-aliases.js [--mod-dir <path>] [--out <path>]
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_MOD_DIR = path.join(ROOT_DIR, 'IFN1_Langmod_V77', 'lang');
const DEFAULT_OUT_PATH = path.join(ROOT_DIR, 'src', 'lang', 'mappings', 'ifn1_aliases.ts');
const VEHICLE_IMG_DIR = path.join(ROOT_DIR, 'src', 'assets', 'img', 'vehicles');

// Parse CLI args
const args = process.argv.slice(2);
function getArg(flag, defaultValue) {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : defaultValue;
}
const modDir = path.resolve(getArg('--mod-dir', DEFAULT_MOD_DIR));
const outPath = path.resolve(getArg('--out', DEFAULT_OUT_PATH));

console.log('Generating IFN1 vehicle aliases...');
console.log(`Mod directory: ${modDir}`);
console.log(`Output TS    : ${outPath}`);

// 1. Collect local vehicle image names
const localImages = new Set();
for (const subDir of ['air', 'ground', 'ships']) {
    const fullSubDir = path.join(VEHICLE_IMG_DIR, subDir);
    if (fs.existsSync(fullSubDir)) {
        for (const file of fs.readdirSync(fullSubDir)) {
            if (file.endsWith('.avif')) {
                localImages.add(file.slice(0, -5).toLowerCase());
            }
        }
    }
}
console.log(`Found ${localImages.size} vehicle images on disk.`);

// 2. Determine CSV load order from localization.blk
const blkPath = path.join(modDir, 'localization.blk');
let csvFiles = [];

if (fs.existsSync(blkPath)) {
    const blkContent = fs.readFileSync(blkPath, 'utf8');
    for (const line of blkContent.split(/\r?\n/)) {
        const trimmed = line.trim();
        // Match unit CSV files in locTable
        const match = trimmed.match(/^file:t="%lang\/((?:IFN1_01[^\"]*|IFN1_99_useroverwrite)\.csv)"/);
        if (match) {
            const fileName = match[1];
            if (fs.existsSync(path.join(modDir, fileName))) {
                csvFiles.push(fileName);
            }
        }
    }
}

// Fallback to reading all IFN1 unit files if blk wasn't found or empty
if (csvFiles.length === 0) {
    csvFiles = fs.readdirSync(modDir)
        .filter(f => f.startsWith('IFN1_01') && f.endsWith('.csv'))
        .sort();
}

console.log(`Loaded ${csvFiles.length} unit CSV files in game load order.`);

// 3. Read existing output file if present to preserve manual corrections
const existingMap = new Map();
if (fs.existsSync(outPath)) {
    const existingContent = fs.readFileSync(outPath, 'utf8').replace(/^\uFEFF/, '');
    const lines = existingContent.split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('"') && trimmed.includes('": "')) {
            const match = trimmed.match(/^"((?:[^"\\]|\\.)+)":\s*"([^"]+)",?$/);
            if (match) {
                try {
                    const key = JSON.parse(`"${match[1]}"`);
                    existingMap.set(key, match[2]);
                } catch {
                    const key = match[1].replace(/\\u0027/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\');
                    existingMap.set(key, match[2]);
                }
            }
        }
    }
}
console.log(`Loaded ${existingMap.size} existing aliases from target file.`);

// 4. Parse CSV files in order: later files overwrite earlier files for unitId -> shortName
const unitToName = new Map();

for (const fileName of csvFiles) {
    const fullPath = path.join(modDir, fileName);
    const content = fs.readFileSync(fullPath, 'utf8');
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || line.startsWith('//') || line.startsWith(';')) continue;

        const semiIdx = line.indexOf(';');
        if (semiIdx === -1) continue;

        const idPart = line.substring(0, semiIdx).trim();
        let namePart = line.substring(semiIdx + 1).trim();

        // Must end with _1 and not be an AI unit path with slashes
        if (idPart.endsWith('_1') && !idPart.includes('/')) {
            const unitId = idPart.slice(0, -2);

            // Strip wrapping quotes and unescape doubled quotes
            if (namePart.startsWith('"') && namePart.endsWith('"')) {
                namePart = namePart.slice(1, -1).trim();
            }
            namePart = namePart.replace(/""/g, '"').trim();

            if (!namePart || namePart === '...') continue;

            unitToName.set(unitId, namePart);
        }
    }
}

console.log(`Parsed ${unitToName.size} unique active units from IFN1.`);

// 5. Build shortName -> candidate unitIds
const candidates = new Map(); // shortName -> array of unitId

for (const [unitId, shortName] of unitToName.entries()) {
    if (!candidates.has(shortName)) {
        candidates.set(shortName, []);
    }
    candidates.get(shortName).push(unitId);

    // Also register clean version if shortName has leading/trailing symbols
    const cleanName = stripDecorations(shortName);
    if (cleanName && cleanName !== shortName && cleanName.length >= 2) {
        if (!candidates.has(cleanName)) {
            candidates.set(cleanName, []);
        }
        candidates.get(cleanName).push(unitId);
    }
}

function stripDecorations(name) {
    let s = name.trim();
    // remove leading symbol (e.g. "▀ ", "▂ ", "␗ ")
    s = s.replace(/^[\p{S}]+\s*/u, '').trim();
    // remove trailing symbol (e.g. "BT-7 ⋦" -> "BT-7", "P-63C ␠" -> "P-63C")
    s = s.replace(/\s*[\p{S}]+$/u, '').trim();
    return s;
}

// 6. Select best unitId for each shortName
function pickBestUnitId(unitIds) {
    // 1. Direct match with local image
    for (const u of unitIds) {
        if (localImages.has(u.toLowerCase())) {
            // Prefer non-race / non-event variants if possible
            if (!u.includes('_race') && !u.includes('_event') && !u.includes('_td')) {
                return u;
            }
        }
    }
    // 2. Any match with local image
    for (const u of unitIds) {
        if (localImages.has(u.toLowerCase())) {
            return u;
        }
    }
    // 3. Prefer simpler canonical id
    return unitIds[0];
}

const finalMap = new Map();
let preservedCount = 0;
let newCount = 0;

// Step 6a: Retain existing entries
for (const [key, val] of existingMap.entries()) {
    finalMap.set(key, val);
    preservedCount++;
}

// Step 6b: Add new entries from IFN1
for (const [shortName, unitIds] of candidates.entries()) {
    if (!finalMap.has(shortName)) {
        const chosen = pickBestUnitId(unitIds);
        finalMap.set(shortName, chosen);
        newCount++;
    }
}

console.log(`Merged: ${preservedCount} preserved, ${newCount} newly added. Total: ${finalMap.size}`);

// 7. Sort keys
function sortKeys(keys) {
    if (process.platform === 'win32') {
        try {
            const tmpIn = path.join(__dirname, `_temp_keys_in_${Date.now()}.json`);
            const tmpOut = path.join(__dirname, `_temp_keys_out_${Date.now()}.json`);
            fs.writeFileSync(tmpIn, JSON.stringify(keys), 'utf8');
            execSync(`powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; $data = Get-Content -LiteralPath '${tmpIn}' -Raw | ConvertFrom-Json; $data | Sort-Object | ConvertTo-Json -Compress | Set-Content -LiteralPath '${tmpOut}' -Encoding UTF8"`, { stdio: 'pipe' });
            if (fs.existsSync(tmpOut)) {
                let sortedContent = fs.readFileSync(tmpOut, 'utf8').replace(/^\uFEFF/, '');
                fs.unlinkSync(tmpIn);
                fs.unlinkSync(tmpOut);
                const parsed = JSON.parse(sortedContent);
                const sortedArray = Array.isArray(parsed) ? parsed : (parsed && parsed.value);
                if (Array.isArray(sortedArray) && sortedArray.length === keys.length) {
                    return sortedArray;
                }
            }
        } catch (err) {
            console.warn('PowerShell sort fallback to localeCompare:', err.message);
        }
    }
    return [...keys].sort((a, b) => a.localeCompare(b, 'en'));
}

const allKeys = Array.from(finalMap.keys());
const sortedKeys = sortKeys(allKeys);

// 8. Format and write output
function escapeKey(str) {
    return str
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/'/g, '\\u0027');
}

const outputLines = [
    "\uFEFF// Generated from IFN1 Vehicle Re-Name Mod V77.",
    "// Maps IFN1 battle-log short names (*_1 rows) to vehicle identifiers.",
    "const ifn1AliasMapping: Record<string, string> = {"
];

for (const key of sortedKeys) {
    const val = finalMap.get(key);
    outputLines.push(`    "${escapeKey(key)}": "${val}",`);
}

outputLines.push("};");
outputLines.push("");
outputLines.push("export default ifn1AliasMapping;");
outputLines.push("");

fs.writeFileSync(outPath, outputLines.join('\n'), 'utf8');
console.log(`Successfully written ${outputLines.length} lines to ${outPath}.`);
