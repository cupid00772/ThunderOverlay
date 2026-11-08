#!/usr/bin/env node
/**
 * scripts/generate-wthlm-aliases.js
 *
 * Generates src/lang/mappings/wthlm_aliases.ts from WTHLM_units.csv.
 * Preserves existing manual corrections and formatting conventions.
 *
 * Usage:
 *   node scripts/generate-wthlm-aliases.js [--csv <path>] [--out <path>]
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_CSV_PATH = path.join(ROOT_DIR, 'WTHLM_1.19.02', 'Mod files', 'WTHLM_units.csv');
const DEFAULT_OUT_PATH = path.join(ROOT_DIR, 'src', 'lang', 'mappings', 'wthlm_aliases.ts');
const VEHICLE_IMG_DIR = path.join(ROOT_DIR, 'src', 'assets', 'img', 'vehicles');

// Parse CLI args
const args = process.argv.slice(2);
function getArg(flag, defaultValue) {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : defaultValue;
}
const csvPath = path.resolve(getArg('--csv', DEFAULT_CSV_PATH));
const outPath = path.resolve(getArg('--out', DEFAULT_OUT_PATH));

console.log('Generating WTHLM aliases...');
console.log(`Input CSV : ${csvPath}`);
console.log(`Output TS : ${outPath}`);

// 1. Collect local vehicle image names
const localImages = new Set();
for (const subDir of ['air', 'ground', 'ships']) {
    const fullSubDir = path.join(VEHICLE_IMG_DIR, subDir);
    if (fs.existsSync(fullSubDir)) {
        for (const file of fs.readdirSync(fullSubDir)) {
            if (file.endsWith('.avif')) {
                localImages.add(file.slice(0, -5));
            }
        }
    }
}
console.log(`Found ${localImages.size} vehicle images on disk.`);

// 2. Read existing TS file to preserve manual corrections and legacy aliases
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
                    // Fallback unescape
                    const key = match[1].replace(/\\u0027/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\');
                    existingMap.set(key, match[2]);
                }
            }
        }
    }
}
console.log(`Loaded ${existingMap.size} existing aliases from ${outPath}.`);

// 3. Parse WTHLM_units.csv
if (!fs.existsSync(csvPath)) {
    console.error(`Error: CSV file not found at ${csvPath}`);
    process.exit(1);
}

const csvContent = fs.readFileSync(csvPath, 'utf8');
const csvLines = csvContent.split(/\r?\n/);

let isAiSection = false;
const csvCandidates = new Map(); // shortName -> array of unitId

for (let i = 0; i < csvLines.length; i++) {
    const line = csvLines[i].trim();
    if (!line) continue;

    // Track AI section
    if (line.startsWith('//AI UNITS')) {
        isAiSection = true;
        continue;
    }
    if (line.startsWith('//')) {
        isAiSection = false;
        continue;
    }
    if (isAiSection) continue;

    // We only care about `<unit_id>_1;<short_name>`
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
        namePart = namePart.replace(/""/g, '"');

        // Skip empty names or dummy placeholders
        if (!namePart || namePart === '...') continue;

        if (!csvCandidates.has(namePart)) {
            csvCandidates.set(namePart, []);
        }
        csvCandidates.get(namePart).push(unitId);
    }
}

console.log(`Parsed ${csvCandidates.size} unique vehicle short names from CSV.`);

// 4. Merge: Preserve all existing mappings, add new entries from CSV
const finalMap = new Map();
let preservedCount = 0;
let newCount = 0;

// Step 4a: Retain all existing entries (preserves manual fixes, previous duplicate choices)
for (const [key, val] of existingMap.entries()) {
    finalMap.set(key, val);
    preservedCount++;
}

// Step 4b: Add new entries from CSV
for (const [shortName, unitIds] of csvCandidates.entries()) {
    if (!finalMap.has(shortName)) {
        // Pick best unitId: prioritize candidate that has a local image file
        let chosen = unitIds[0];
        for (const u of unitIds) {
            if (localImages.has(u)) {
                chosen = u;
                break;
            }
        }
        finalMap.set(shortName, chosen);
        newCount++;
    }
}

console.log(`Merged results: ${preservedCount} preserved, ${newCount} newly added. Total: ${finalMap.size}`);

// 5. Sort keys (using Windows PowerShell Sort-Object for full fidelity with existing file, or localeCompare)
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

// 6. Format and write output
function escapeKey(str) {
    return str
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/'/g, '\\u0027');
}

const outputLines = [
    "\uFEFF// Generated from War Tinder's Historical Localization Mod v1.19.02 WTHLM_units.csv.",
    "// Maps WTHLM battle-log short names (*_1 rows) to local vehicle image ids.",
    "const wthlmAliasMapping: Record<string, string> = {"
];

for (const key of sortedKeys) {
    const val = finalMap.get(key);
    outputLines.push(`    "${escapeKey(key)}": "${val}",`);
}

outputLines.push("};");
outputLines.push("");
outputLines.push("export default wthlmAliasMapping;");
outputLines.push("");

fs.writeFileSync(outPath, outputLines.join('\n'), 'utf8');

console.log(`Successfully written ${outputLines.length} lines to ${outPath}.`);
