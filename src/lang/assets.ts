// Local storage path
export const VEHICLE_FILE_PATH = "./assets/img/vehicles";
export const AVATAR_FILE_PATH = "./assets/img/avatars";

// File extension
export const LOCAL_EXT = "avif";

import { type AssetMap } from "../network";
// mappings will be loaded into Javascript bundle by using resolveJSON from Typescript
import ifn1AliasMapping from "./mappings/ifn1_aliases";
import modAliasMapping from "./mappings/mod_aliases";

/**
 * Types for mapping vehicle name to file name
 * For example: 2C (from battle log) translates to fr_char_2c (that includes nation and is file system friendly)
 */
export type Mapping = Record<string, string>;

/**
 * Vehicle name from battle log like "Panzerbefehlswagen VI (P)"
 */
type LocalizedVehicle = keyof Mapping;

/** vehicle types with their respective folders */
export enum VehicleType {
    Ground = "ground",
    Air = "air",
    Ship = "ships",
}

// mapping that is different from the wiki definition
// so we don't need to modify the original files
// content is sorted by
interface SpecialLocation {
    type: VehicleType,
    file: string
}

export type SpecialMap = Record<string, SpecialLocation>
import specialMapping from "./mappings/specials.json";

const vehicleAliasMapping: Mapping = {
    ...ifn1AliasMapping,
    ...modAliasMapping,
};
const vehicleAliasEntries = [
    ...Object.entries(ifn1AliasMapping),
    ...Object.entries(modAliasMapping),
];



/**
 * Get file path or null
 * @param vehicle localized battle log vehicle name
 * @returns file name with extension and path or null if not existing
 */
export function findVehicleFile(assetMap: AssetMap, vehicle: LocalizedVehicle): string | null {
    if (!vehicle) {
        return null;
    }

    // vehicles are translated to local languages
    // some vehicles (i.e. russian) use cyrillic characters.
    // however they should not be cleaned, because then we would have duplicates see for example T-34-85
    // RIGHT SINGLE QUOTATION MARK Ra’am Sagol -> Ra'am Sagol
    // Somehow the game uses NO-BREAK SPACE in localhost and wiki
    // Although it appears to be consistent across both
    // However the usuage is inconsistent across different vehicles like 'A6M2 mod. 11' has a normal space while 'A6M3 mod. 22' had not
    // see: 'Bf 109 F' and only used in aircraft
    const cleanVehicleName = vehicle
        // clean up crlf that somehow got into game files and are therefore used
        .replace("\r", "");

    const imagePaths = findVehicleImagePaths(assetMap, cleanVehicleName);
    if (imagePaths.localPath) {
        return imagePaths.localPath;
    }

    return null;
}

/**
 * Get local and remote file path for a vehicle
 * @param assetMap asset mappings
 * @param vehicle localized vehicle name
 * @returns local and remote path if existing
 */
export function findVehicleImagePaths(assetMap: AssetMap, vehicle: LocalizedVehicle): {
    localPath: string | null;
    remotePath: string | null;
} {
    const fileName = findLocalMapping(assetMap, vehicle);
    if (!fileName) {
        return {
            localPath: null,
            remotePath: null,
        };
    }

    return {
        localPath: `${VEHICLE_FILE_PATH}/${fileName}`,
        remotePath: findRemoteMapping(assetMap, vehicle),
    };
}

/**
 * Get file from log name
 * @param vehicle localized vehicle name
 * @returns folder name and file name if existing
 */
function findLocalMapping(assetMap: AssetMap, vehicle: LocalizedVehicle): string | null {
    const mapping = findMapping(assetMap, vehicle);
    if (mapping) {
        const [typeFolder, normalizedFileName] = mapping;

        const fullFileName = normalizedFileName + "." + LOCAL_EXT;
        return typeFolder ? `${typeFolder}/${fullFileName}` : fullFileName;
    }

    return null;
}

const REMOTE_HOST = "https://static.encyclopedia.warthunder.com";
const REMOTE_PATH = "images";
const REMOTE_EXT = "png";

/**
 * Find address to vehicle image for a given localized vehicle name
 * @param vehicle localized vehicle name
 * @returns full path to vehicle file
 */
export function findRemoteMapping(assetMap: AssetMap, vehicle: LocalizedVehicle): string | null {
    const mapping = findMapping(assetMap, vehicle);
    if (mapping) {
        // images are organized here in a flatten folder structure
        const [, normalizedFileName] = mapping;
        return `${REMOTE_HOST}/${REMOTE_PATH}/${normalizedFileName}.${REMOTE_EXT}`;
    }

    return null;
}

/**
 * Find type and normalized vehicle identifier for a given localized vehicle name
 * @param searchVehicle localized vehicle name
 * @returns vehicle type and vehicle identifier in an array
 */
function findMapping(assetMap: AssetMap, searchVehicle: LocalizedVehicle) {
    const candidates = getSearchCandidates(searchVehicle);

    const primaryVehicleTypes: [string, Mapping][] = [
        [VehicleType.Ground, assetMap.vehicles.ground],
        [VehicleType.Air, assetMap.vehicles.air],
    ];

    // search ground vehicles first, because it is mostly played
    const vehicleTypes: [string, Mapping][] = [
        ...primaryVehicleTypes,
        [VehicleType.Ship, assetMap.vehicles.ships],
    ];

    // Pass 1a: exact matches in ground and air
    const primaryMatch = findExactMapping(primaryVehicleTypes, candidates);
    if (primaryMatch) {
        return primaryMatch;
    }

    // Pass 1b: exact matches in special overrides
    const specialMap = specialMapping as SpecialMap;
    for (const candidate of candidates) {
        for (const specialVehicleName in specialMap) {
            if (specialVehicleName === candidate) {
                const vehicleType = specialMap[specialVehicleName].type;
                const vehicleFileName = specialMap[specialVehicleName].file.toLowerCase();

                return [vehicleType, vehicleFileName];
            }
        }
    }

    // Pass 1c: exact mod aliases that resolve to ground or air take precedence over ships
    for (const candidate of candidates) {
        const exactAlias = findExactAliasVehicle(candidate);
        if (exactAlias && exactAlias !== candidate) {
            const primaryAliasMapping = resolveDirectVehicleMapping(
                primaryVehicleTypes,
                exactAlias,
            );
            if (primaryAliasMapping) {
                return primaryAliasMapping;
            }
        }
    }

    // Pass 1d: exact matches in ships
    const shipMatch = findExactMapping([[VehicleType.Ship, assetMap.vehicles.ships]], candidates);
    if (shipMatch) {
        return shipMatch;
    }

    // Pass 1e: general alias lookup across all vehicle types (including ships and loose aliases)
    for (const candidate of candidates) {
        const aliasVehicle = findAliasVehicle(candidate);
        if (aliasVehicle && aliasVehicle !== candidate) {
            const directAliasMapping = findMappingByFileId(vehicleTypes, aliasVehicle);
            if (directAliasMapping) {
                return directAliasMapping;
            }

            return findMapping(assetMap, aliasVehicle);
        }
    }

    // Pass 2: normalized matches across all vehicle types
    for (const vehicleType of vehicleTypes) {
        const [pathType, map] = vehicleType;

        for (const candidate of candidates) {
            const normalizedName = findNormalizedMappingName(map, candidate);
            if (normalizedName) {
                const normalizedFileName = normalizedName.toLowerCase();
                return [pathType, normalizedFileName];
            }
        }
    }

    for (const vehicleType of vehicleTypes) {
        const [pathType, map] = vehicleType;

        for (const candidate of candidates) {
            const normalizedName = findLooseNormalizedMappingName(map, normalizeVehicleName(candidate));
            if (normalizedName) {
                const normalizedFileName = normalizedName.toLowerCase();
                return [pathType, normalizedFileName];
            }
        }
    }

    return null;
}

function findExactMapping(
    vehicleTypes: [string, Mapping][],
    candidates: string[],
): [string, string] | null {
    for (const [pathType, map] of vehicleTypes) {
        for (const candidate of candidates) {
            const name = map[candidate];
            if (name) {
                // UNIX file systems are case-sensitive
                return [pathType, name.toLowerCase()];
            }
        }
    }

    return null;
}

function resolveDirectVehicleMapping(
    vehicleTypes: [string, Mapping][],
    aliasTarget: string,
): [string, string] | null {
    const directIdMatch = findMappingByFileId(vehicleTypes, aliasTarget);
    if (directIdMatch) {
        return directIdMatch;
    }

    for (const [pathType, map] of vehicleTypes) {
        const name = map[aliasTarget];
        if (name) {
            return [pathType, name.toLowerCase()];
        }
    }

    return null;
}

function findMappingByFileId(vehicleTypes: [string, Mapping][], searchFileId: string): [string, string] | null {
    const normalizedSearchFileId = searchFileId.toLowerCase();

    for (const [pathType, map] of vehicleTypes) {
        for (const normalizedFileName of Object.values(map)) {
            if (normalizedFileName.toLowerCase() === normalizedSearchFileId) {
                return [pathType, normalizedSearchFileId];
            }
        }
    }

    return null;
}

function getSearchCandidates(searchVehicle: string): string[] {
    const stripped = stripDecoratedVehicleName(searchVehicle);
    const candidates = [searchVehicle, stripped]
        .map(candidate => candidate.trim())
        .filter(candidate => candidate.length > 0);

    return [...new Set(candidates)];
}

function findNormalizedMappingName(map: Mapping, searchVehicle: string): string | null {
    const normalizedSearch = normalizeVehicleName(searchVehicle);
    for (const [vehicleName, normalizedFileName] of Object.entries(map)) {
        if (normalizeVehicleName(vehicleName) === normalizedSearch) {
            return normalizedFileName;
        }
    }

    return null;
}

function findLooseNormalizedMappingName(map: Mapping, normalizedSearch: string): string | null {
    let bestMatch: {
        length: number;
        file: string;
    } | null = null;

    for (const [vehicleName, normalizedFileName] of Object.entries(map)) {
        const normalizedVehicle = normalizeVehicleName(vehicleName);
        if (normalizedVehicle.length < 4) {
            continue;
        }

        const isLooseMatch =
            normalizedSearch.startsWith(normalizedVehicle) ||
            normalizedSearch.endsWith(normalizedVehicle);

        if (
            isLooseMatch &&
            (!bestMatch || normalizedVehicle.length > bestMatch.length)
        ) {
            bestMatch = {
                length: normalizedVehicle.length,
                file: normalizedFileName,
            };
        }
    }

    return bestMatch?.file ?? null;
}

function findExactAliasVehicle(searchVehicle: string): string | null {
    const exactAlias = vehicleAliasMapping[searchVehicle];
    if (exactAlias) {
        return exactAlias;
    }

    const localizedName = stripDecoratedVehicleName(searchVehicle);
    if (localizedName !== searchVehicle) {
        const strippedAlias = vehicleAliasMapping[localizedName];
        if (strippedAlias) {
            return strippedAlias;
        }
    }

    return null;
}

function findAliasVehicle(searchVehicle: string): string | null {
    const exactAlias = findExactAliasVehicle(searchVehicle);
    if (exactAlias) {
        return exactAlias;
    }

    const normalizedSearch = normalizeVehicleName(searchVehicle);
    let bestLooseAlias: {
        length: number;
        canonicalName: string;
    } | null = null;

    for (const [aliasName, canonicalName] of vehicleAliasEntries) {
        const normalizedAlias = normalizeVehicleName(aliasName);
        if (normalizedAlias === normalizedSearch) {
            return canonicalName;
        }
        if (
            normalizedAlias.length >= 4 &&
            (
                normalizedSearch.startsWith(normalizedAlias) ||
                normalizedSearch.endsWith(normalizedAlias)
            )
        ) {
            if (!bestLooseAlias || normalizedAlias.length >= bestLooseAlias.length) {
                bestLooseAlias = {
                    length: normalizedAlias.length,
                    canonicalName,
                };
            }
        }
    }

    return bestLooseAlias?.canonicalName ?? null;
}

function stripDecoratedVehicleName(vehicle: string): string {
    let cleaned = vehicle.trim();

    const pipeIndex = cleaned.lastIndexOf("|");
    if (pipeIndex >= 0) {
        cleaned = cleaned.slice(pipeIndex + 1).trim();
    }

    // unwrap wrappers like "(☀ Tè 26)"
    const wrappedGroup = /^\(([^()]+)\)$/u.exec(cleaned);
    if (wrappedGroup?.[1]) {
        cleaned = wrappedGroup[1].trim();
    }

    // remove leading faction or mode symbols like "◔", "☀", "☪"
    cleaned = cleaned.replace(/^[\p{S}\p{P}]+\s*/u, "").trim();

    return cleaned;
}

function normalizeVehicleName(vehicle: string): string {
    return vehicle
        .normalize("NFKD")
        .replace(/[\p{Mn}\p{Me}\p{Cf}]/gu, "")
        .replace(/\s+/g, "")
        .replace(/[\p{P}\p{S}]/gu, "")
        .toLowerCase();
}
