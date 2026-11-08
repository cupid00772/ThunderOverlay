/**
 * Notification displaying from destroy msg
 */
export interface Notification {
    /** killer name with clan */
    readonly killer: string;
    /** avatar location */
    readonly killerAvatar: string;
    /** killer vehicle location */
    readonly killerTankIcon: string;
    /** killer vehicle fallback location */
    readonly killerTankFallbackIcon: string;
    /** killer vehicle name */
    readonly killerTankName: string;

    /** killed player name with clan */
    readonly killed: string;
    /** destroyed vehicle location */
    readonly destroyedTank: string;
    /** destroyed vehicle fallback location */
    readonly destroyedTankFallbackIcon: string;
    /** destroyed vehicle name */
    readonly destroyedTankName: string;
}

let notificationQueueRunning = false;

/**
 * Trigger the notification loop if not running
 */
export function startNotificationLoop() {
    // loop entry start loop if not running
    if (notificationQueueRunning) {
        // already running
        return;
    }

    notificationQueueRunning = true;
    console.debug("Starting notification loop");
    // Fire and forget, loop will handle itself asynchronously
    void notificationLoop();
}

/** Queue of not delivered notifications */
const notificationQueue: Notification[] = [];

// Helper function for delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function addNotification(notification: Notification) {
    notificationQueue.push(notification);

    if (notificationQueue.length !== 0) {
        // trigger the notification runtime if not running yet
        startNotificationLoop();
    }
}

// HTML ids
const NOTIFICATION_CONTAINER_ELEMENT = "notification";
const KILLER_TEXT_ELEMENT = "killer-name";
const KILLED_TEXT_ELEMENT = "killed-name";

const KILLER_AVATAR_ELEMENT = "killer-avatar";
const KILLER_TANK_NAME_ELEMENT = "killer-tank-name";
const KILLER_VEHICLE_ELEMENT = "killer-tank";

const DESTROYED_TANK_NAME_ELEMENT = "destroyed-tank-name";
const DESTROYED_VEHICLE_ELEMENT = "destroyed-tank";


/**
 * Runtime loop for showing the next notification
 */
async function notificationLoop() {
    console.debug("Notification loop iteration");

    const lastNot = notificationQueue.shift();
    if (!lastNot) {
        // do not schedule another iteration if there are no new entries
        notificationQueueRunning = false;
        return;
    }

    console.debug("Showing notification: ", lastNot);
    await showNotification(lastNot);
    
    // Continue to the next notification in the queue
    void notificationLoop();
}

// HTML tags
const VIDEO_HTML_TAG = "video";
const IMG_HTML_TAG = "img";

// Timings
const IN_SECONDS = 1;
const SHOW_SECONDS = 4;
const OUT_SECONDS = 1;

const FIRE_START_EARLY = 300;

/**
 * Show notification contents to the user
 * @param notification notification content
 */
export async function showNotification(notification: Notification) {
    /**
     * Get type safe html image element
     * @param id html id
     * @returns html image
     */
    function getImageElement(id: string): HTMLImageElement | null {
        // drops the usuage of unchecked type casting
        return document.getElementsByTagName(IMG_HTML_TAG).namedItem(id);
    }

    const container = document.getElementById(NOTIFICATION_CONTAINER_ELEMENT);

    const killerEl = document.getElementById(KILLER_TEXT_ELEMENT);
    const killedEl = document.getElementById(KILLED_TEXT_ELEMENT);

    const killerAvatar = getImageElement(KILLER_AVATAR_ELEMENT);
    const killerTankName = document.getElementById(KILLER_TANK_NAME_ELEMENT);
    const killerTank = getImageElement(KILLER_VEHICLE_ELEMENT);

    const destroyedTankName = document.getElementById(DESTROYED_TANK_NAME_ELEMENT);
    const destroyedTank = getImageElement(DESTROYED_VEHICLE_ELEMENT);
    if (
        !container ||
        !killerEl ||
        !killedEl ||
        !killerAvatar ||
        !killerTankName ||
        !killerTank ||
        !destroyedTankName ||
        !destroyedTank
    ) {
        console.warn("HTML elements not found");
        return;
    }

    // update document
    killerEl.textContent = notification.killer;
    killedEl.textContent = notification.killed;

    // images
    killerAvatar.style.opacity = "1";
    killerAvatar.src = notification.killerAvatar;

    killerTankName.textContent = notification.killerTankName;
    if ("dataset" in killerTank && killerTank.dataset) {
        killerTank.dataset["fallbackSrc"] = notification.killerTankFallbackIcon;
    }
    killerTank.style.opacity = "1";
    killerTank.src = notification.killerTankIcon || notification.killerTankFallbackIcon;
    destroyedTankName.textContent = notification.destroyedTankName;
    if ("dataset" in destroyedTank && destroyedTank.dataset) {
        destroyedTank.dataset["fallbackSrc"] = notification.destroyedTankFallbackIcon;
    }
    destroyedTank.style.opacity = "1";
    destroyedTank.src = notification.destroyedTank || notification.destroyedTankFallbackIcon;

    // Wait for the browser to render the updated DOM content
    await new Promise(resolve => typeof requestAnimationFrame !== "undefined" ? requestAnimationFrame(resolve) : setTimeout(resolve, 0));

    // start the popup animation sequence and wait for it to finish
    await popup(container, IN_SECONDS, SHOW_SECONDS, OUT_SECONDS);
}

// HTML animation classes
const FIRING_ANIMATION_CLASS = "ammu-firing";
const POP_IN_ANIMATION_CLASS = "pop-in";
const POP_OUT_ANIMATION_CLASS = "pop-out";

// HTML Effect ids
const AMMUNITION_ELEMENT = "ammunition";
const SMOKE_VIDEO_ELEMENT = "smoke";

/**
 * Start popup animation for the container
 * @param container html div element of the notification
 * @param startSec animation showing seconds
 * @param showSec showing seconds without any animation
 * @param endSec disappear animation
 */
async function popup(
    container: HTMLElement,
    startSec: number,
    showSec: number,
    endSec: number,
) {
    // reset the last animation position
    const ammunitionEl = typeof document !== "undefined" ? document.getElementById(AMMUNITION_ELEMENT) : null;
    ammunitionEl?.classList.remove(FIRING_ANIMATION_CLASS);
    container.classList.remove(POP_OUT_ANIMATION_CLASS);
    container.classList.remove(POP_IN_ANIMATION_CLASS);

    // Force browser to recalculate layout to ensure animations restart cleanly
    void container.offsetWidth;

    // 1. Activate pop-in animation
    container.classList.add(POP_IN_ANIMATION_CLASS);
    container.style.animationDuration = `${startSec}s`;

    // Wait for the pop-in animation to progress before triggering fire effect
    const popInDurationMs = startSec * 1_000;
    await delay(popInDurationMs - FIRE_START_EARLY);

    // 2. Trigger firing effect (smoke & shell)
    onShow(ammunitionEl);

    // Wait the remaining pop-in time plus the show time
    await delay(FIRE_START_EARLY + (showSec * 1_000));

    // 3. Hide animation
    container.classList.replace(POP_IN_ANIMATION_CLASS, POP_OUT_ANIMATION_CLASS);
    container.style.animationDuration = `${endSec}s`;

    // Wait for hide animation to complete
    await delay(endSec * 1_000);
}

/**
 * Trigger when element is fully visible
 * @param ammunitionEl animation container
 */
function onShow(ammunitionEl: HTMLElement | null) {
    // animate shell
    ammunitionEl?.classList.add(FIRING_ANIMATION_CLASS);

    if (typeof document === "undefined") {
        return;
    }

    // start firing video
    const smokeVideoEl = document
        .getElementsByTagName(VIDEO_HTML_TAG)
        .namedItem(SMOKE_VIDEO_ELEMENT);
    if (smokeVideoEl) {
        smokeVideoEl.pause();
        smokeVideoEl.currentTime = 0;
        void smokeVideoEl.play().catch((error) => {
            // Videos would stop playing if the window is not visible for browser energy savings
            console.debug("Video paused, because window is not in focus", error);
        });
    }
}

/**
 * Add missing image file handler so that they are empty and not show broken placeholder icons
 */
export function addErrorHandlerImg() {
    /**
     * Restore visibility
     * @param this html container
     */
    function restore(this: HTMLElement) {
        this.style.opacity = "1";
    }

    /**
     * Disable images if they are not found without showing browser default missing icon
     * @param this html container
     */
    function hideImg(this: HTMLImageElement) {
        const fallbackSrc = this.dataset?.["fallbackSrc"];
        if (fallbackSrc && this.src !== fallbackSrc) {
            if (this.dataset) {
                this.dataset["fallbackSrc"] = "";
            }
            this.src = fallbackSrc;
            return;
        }

        console.error(`Failed to load image for: ${this.src}`);
        this.style.opacity = "0";
    }

    // document id of flaky images
    const imgIcons = [
        DESTROYED_VEHICLE_ELEMENT,
        KILLER_VEHICLE_ELEMENT,
        KILLER_AVATAR_ELEMENT,
    ];

    for (const id of imgIcons) {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener("load", restore);
            el.onerror = hideImg;
        } else {
            console.warn(
                `Couldn't find img element "${id}" for error handling`,
            );
        }
    }
}
