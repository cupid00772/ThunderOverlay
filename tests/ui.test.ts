import { addNotification, type Notification } from "../src/ui";

function createClassList() {
    const classes = new Set<string>();

    return {
        add: (...tokens: string[]) => {
            for (const token of tokens) {
                classes.add(token);
            }
        },
        remove: (...tokens: string[]) => {
            for (const token of tokens) {
                classes.delete(token);
            }
        },
        replace: (oldToken: string, newToken: string) => {
            const removed = classes.delete(oldToken);
            if (removed) {
                classes.add(newToken);
            }
            return removed;
        },
        contains: (token: string) => classes.has(token),
    };
}

interface MockElement {
    classList: ReturnType<typeof createClassList>;
    style: Record<string, string>;
    textContent: string;
    src: string;
    offsetWidth?: number;
    dataset?: Record<string, string | undefined>;
    addEventListener: jest.Mock;
    pause: jest.Mock;
    play: jest.Mock<Promise<void>, []>;
}

function createElement(): MockElement {
    return {
        classList: createClassList(),
        style: {},
        textContent: "",
        src: "",
        offsetWidth: 0,
        dataset: {},
        addEventListener: jest.fn(),
        pause: jest.fn(),
        play: jest.fn(() => Promise.resolve()),
    };
}

describe("kill feed notification flow", () => {
    beforeEach(() => {
        jest.useFakeTimers();

        const container = createElement();
        container.classList.add("container");

        const killerName = createElement();
        const killedName = createElement();
        const killerAvatar = createElement();
        const killerTankName = createElement();
        const killerTank = createElement();
        const destroyedTankName = createElement();
        const destroyedTank = createElement();
        const ammunition = createElement();
        const smoke = createElement();

        const byId = new Map<string, MockElement>([
            ["notification", container],
            ["killer-name", killerName],
            ["killed-name", killedName],
            ["killer-avatar", killerAvatar],
            ["killer-tank-name", killerTankName],
            ["killer-tank", killerTank],
            ["destroyed-tank-name", destroyedTankName],
            ["destroyed-tank", destroyedTank],
            ["ammunition", ammunition],
            ["smoke", smoke],
        ]);

        const byTag = new Map<string, Map<string, MockElement>>([
            ["img", new Map([
                ["killer-avatar", killerAvatar],
                ["killer-tank", killerTank],
                ["destroyed-tank", destroyedTank],
                ["ammunition", ammunition],
            ])],
            ["video", new Map([["smoke", smoke]])],
        ]);

        Object.defineProperty(globalThis, "document", {
            configurable: true,
            value: {
                getElementById: (id: string): HTMLElement | null =>
                    (byId.get(id) as unknown as HTMLElement) ?? null,
                getElementsByTagName: (tagName: string) => ({
                    namedItem: (id: string): Element | null =>
                        (byTag.get(tagName)?.get(id) as unknown as Element) ?? null,
                }),
            },
        });
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        delete (globalThis as { document?: Document }).document;
    });

    test("queues notifications until the current animation cycle completes", async () => {
        const first: Notification = {
            killer: "alpha",
            killerAvatar: "avatar-a",
            killerTankIcon: "tank-a",
            killerTankFallbackIcon: "tank-a-fallback",
            killerTankName: "Tank A",
            killed: "bravo",
            destroyedTank: "destroyed-a",
            destroyedTankFallbackIcon: "destroyed-a-fallback",
            destroyedTankName: "Tank B",
        };

        const second: Notification = {
            killer: "charlie",
            killerAvatar: "avatar-b",
            killerTankIcon: "tank-b",
            killerTankFallbackIcon: "tank-b-fallback",
            killerTankName: "Tank C",
            killed: "delta",
            destroyedTank: "destroyed-b",
            destroyedTankFallbackIcon: "destroyed-b-fallback",
            destroyedTankName: "Tank D",
        };

        addNotification(first);
        addNotification(second);

        await jest.advanceTimersByTimeAsync(1);

        const container = document.getElementById("notification");
        const smoke = document.getElementsByTagName("video").namedItem("smoke");
        if (!container || !smoke) {
            throw new Error("Test DOM is incomplete");
        }

        expect(document.getElementById("killer-name")?.textContent).toBe("alpha");
        expect(document.getElementById("killed-name")?.textContent).toBe("bravo");
        expect(container.classList.contains("pop-in")).toBeTruthy();

        await jest.advanceTimersByTimeAsync(5_998);

        expect(document.getElementById("killer-name")?.textContent).toBe("alpha");
        expect(document.getElementById("killed-name")?.textContent).toBe("bravo");
        expect(container.classList.contains("pop-out")).toBeTruthy();
        expect((smoke as unknown as MockElement).play).toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(1);

        expect(document.getElementById("killer-name")?.textContent).toBe("charlie");
        expect(document.getElementById("killed-name")?.textContent).toBe("delta");

        // Allow second notification cycle to complete cleanly
        await jest.advanceTimersByTimeAsync(6_001);
    });
});
