
import {
    type AssetMap,
    type Damage,
    fetchHUD
} from "./network";
import { getSquadAvatar, setSquadList } from "./setting/team";
import {
    addNotification,
    type Notification,
} from "./ui";
import type { Settings } from "./setting/settings";
import { LanguageService, logFailedMappings } from "./lang/locale";
import { AVATAR_FILE_PATH, LOCAL_EXT } from "./lang/assets";

let langService: LanguageService;
let nukeCounter = 0;

/**
 * Get count of deployed nukes
 * @returns number of nukes
 */
export function getNukeCount(): number {
    return nukeCounter;
}

// time in ms
const UPDATE_TIME = 1_000;
const FAIL_UPDATE_TIME = 1_000;
let emptyPollCount = 0;

/**
 * Trigger next update iteration
 * @param seenEvent last seen event id
 * @param seenDamange last seen damage id
 */
async function updateHUD(seenEvent: number, seenDamange: number) {
    let nextId = seenDamange;
    let nextDelay = UPDATE_TIME;

    try {
        const result = await fetchHUD(seenEvent, seenDamange);
        const entries = result.damage;

        if (entries && entries.length !== 0) {
            nextId = entries[entries.length - 1].id;
            console.debug(`Updating last id to ${nextId}`);
            emptyPollCount = 0;
        } else if (seenDamange > 0) {
            emptyPollCount++;
            // War Thunder can reset damage IDs on a new match without restarting the port.
            // If we receive empty damage for 5 polls, probe from zero to detect ID rewind.
            if (emptyPollCount >= 5) {
                try {
                    const probe = await fetchHUD(0, 0);
                    const probeEntries = probe.damage;
                    if (probeEntries && probeEntries.length > 0) {
                        const probeMaxId = probeEntries[probeEntries.length - 1].id;
                        if (probeMaxId < seenDamange) {
                            console.log(`[KillFeed] New match / ID rewind detected (${seenDamange} -> ${probeMaxId})`);
                            nextId = probeMaxId;
                        }
                    }
                } catch {
                    // ignore probe error
                }
                emptyPollCount = 0;
            }
        }

        // handle incoming data
        if (entries && entries.length > 0) {
            handleEvents(entries);
        }
    } catch (error) {
        nextDelay = FAIL_UPDATE_TIME;
        console.warn("[KillFeed] Update failed, retrying in 1s:", error);
    } finally {
        // ALWAYS schedule next tick to guarantee the loop never dies
        setTimeout(() => {
            updateHUD(seenEvent, nextId).catch(console.error);
        }, nextDelay);
    }
}

export async function startUpdatingLoop(setting: Settings, assetMap: AssetMap) {
    langService = new LanguageService(assetMap);
    setSquadList(setting.squad);

    // ignore first result in case we fetch the data after one match was already completed
    const events = await fetchHUD(0, 0);

    let lastId = 0;
    const entries = events.damage;
    if (entries.length !== 0) {
        lastId = entries[entries.length - 1].id;
        console.log(`Setting first id to ${lastId}`);
    }

    updateHUD(0, lastId).catch(console.error);
}

/**
 * Handle events for users
 * @param events parsed battle log events
 */
function handleEvents(events: Damage[]) {
    for (const event of events) {
        try {
            if (langService.isNukeDeployed(event.msg)) {
                nukeCounter += 1;
                continue;
            }

            const destroyEvent = langService.parseEventFromRaw(event.msg);
            if (!destroyEvent) {
                // not a destroy message likely an award?
                continue;
            }

            const killerAvatar = getSquadAvatar(destroyEvent.killer);

            const destroyerTank = destroyEvent.destroyerVehicle.assetPath ?? "";
            const destroyedTank = destroyEvent.destroyedVehicle.assetPath ?? "";

            logFailedMappings(destroyerTank, destroyedTank, killerAvatar, destroyEvent, event.msg);

            if (!killerAvatar) {
                // not squad member - ignore
                continue;
            }

            const notification: Notification = {
                killer: destroyEvent.killer,
                killerAvatar: `${AVATAR_FILE_PATH}/${killerAvatar}.${LOCAL_EXT}`,
                killerTankName: destroyEvent.destroyerVehicle.localizedName,
                killerTankIcon: destroyerTank,
                killerTankFallbackIcon: destroyEvent.destroyerVehicle.assetFallbackPath ?? "",

                destroyedTankName: destroyEvent.destroyedVehicle.localizedName,
                destroyedTank: destroyedTank,
                destroyedTankFallbackIcon: destroyEvent.destroyedVehicle.assetFallbackPath ?? "",
                killed: destroyEvent.killed,
            };

            console.log("New notification:", notification);
            addNotification(notification);
        } catch (e) {
            console.error("[KillFeed] Error handling event:", event, e);
        }
    }
}

