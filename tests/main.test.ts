import { LanguageService } from "../src/lang/locale";
import type { AssetMap, HudEvents } from "../src/network";
import type { DestroyedEvent } from "../src/lang/types";

import * as fs from "fs";

const resp = fs.readFileSync(
    // use german mappings, because it contains umlaute
    "./src/lang/mappings/german.json",
    "utf8",
);

const germanMapping = JSON.parse(resp) as AssetMap;

const respEnglish = fs.readFileSync(
    "./src/lang/mappings/english.json",
    "utf8",
);

const englishMapping = JSON.parse(respEnglish) as AssetMap;

describe("Test file parsing", () => {
    /**
     * Load file async and parse it
     * @param path file name in events folder
     * @returns loaded file
     */
    async function loadFile(path: string) {
        const resp = await fs.promises.readFile(
            `./tests/resources/events/${path}`,
            "utf8",
        );

        const raw = JSON.parse(resp) as HudEvents;
        return raw;
    }

    test("Simple single event", async () => {
        const damage = {
            id: 1,
            msg: "-GFF7- Somebody (IT-1) zerstört -GFF7- CassualTux (Magach 6M)",
            sender: "",
            enemy: false,
            mode: "",
            time: 13,
        };

        const expected: HudEvents = {
            events: [],
            damage: [damage],
        };

        const events = await loadFile("simple.json");
        expect(events).toStrictEqual(expected);
    });

    test("Empty", async () => {
        const events = await loadFile("empty.json");

        const expected: HudEvents = {
            events: [],
            damage: [],
        };

        expect(events).toStrictEqual(expected);
    });

    test("Multiple events", async () => {
        const events = await loadFile("multiple.json");

        const expected: HudEvents = {
            events: [],
            damage: [
                {
                    id: 76,
                    msg: '=ZV0RU= ⋇MiOKO69 (Typ 90 (B) "Fuji") zerstört -HUB- jorken12 (LAV-AD)',
                    sender: "",
                    enemy: false,
                    mode: "",
                    time: 232,
                },
                {
                    id: 77,
                    msg: "=RMTS= ⋇Extaz1kk LT (BMP-2M) zerstört CorporaIRex (Christian II)",
                    sender: "",
                    enemy: false,
                    mode: "",
                    time: 234,
                },
            ],
        };

        expect(events).toStrictEqual(expected);
    });
});

describe("Message parsing", () => {
    let langService: LanguageService;

    beforeEach(() => {
        langService = new LanguageService(germanMapping);
    });

    test("Ignore suicide", () => {
        expect(
            langService.parseEventFromRaw("╀CroDD╀ NoPrisoners_ (Q-5A/B) wurde zerstört"),
        ).toBeNull();
    });

    test("Ignore test drive", () => {
        expect(
            langService.parseEventFromRaw("-GFF7- Lukasxox (IT-1) zerstört Magach 6M"),
        ).toBeNull();
    });

    test("Ignore non destroy messages", () => {
        expect(
            langService.parseEventFromRaw(
                "=VNPAi= babyTurtle (Christian II) in Brand gesetzt [MVolk] Sam9841 (Objekt 292)",
            ),
        ).toBeNull();
    });

    test("Detect nuke deployment", () => {
        expect(
            langService.isNukeDeployed("Tag des jüngsten Gerichts!"),
        ).toBeTruthy();
    });

    const expected: DestroyedEvent = {
        killer: "-GFF7- Somebody",
        destroyerVehicle: {
            assetPath: "./assets/img/vehicles/ground/ussr_it_1.avif",
            assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/ussr_it_1.png",
            localizedName: "IT-1"
        },
        destroyedVehicle: {
            assetPath: "./assets/img/vehicles/ground/il_magach_6m.avif",
            assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/il_magach_6m.png",
            localizedName: "Magach 6M"
        },
        killed: "-GFF7- CassualTux",
    };

    test("Destroy ground message parsing", () => {
        expect(
            langService.parseEventFromRaw(
                "-GFF7- Somebody (IT-1) zerstört -GFF7- CassualTux (Magach 6M)",
            ),
        ).toStrictEqual(expected);
    });

    test("Destroy air message parsing", () => {
        expect(
            langService.parseEventFromRaw(
                "-GFF7- Somebody (IT-1) abgeschossen -GFF7- CassualTux (Magach 6M)",
            ),
        ).toStrictEqual(expected);
    });

    test("Destroy parsing parenthesis", () => {
        const expected_parenthesis: DestroyedEvent = {
            killer: "-GFF7- SGTCross96",
            destroyerVehicle: {
                assetPath: "./assets/img/vehicles/air/bo_105pah1.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/bo_105pah1.png",
                localizedName: "BO 105 PAH-1"
            },
            destroyedVehicle: {
                assetPath: "./assets/img/vehicles/ground/us_xm1_gm.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/us_xm1_gm.png",
                localizedName: "XM1 (GM)"
            },
            killed: "sevenarchangel",
        };

        expect(
            langService.parseEventFromRaw(
                "-GFF7- SGTCross96 (BO 105 PAH-1) zerstört sevenarchangel (XM1 (GM))",
            ),
        ).toStrictEqual(expected_parenthesis);
    });

    test("Destroy parsing parenthesis", () => {
        const expected_parenthesis2: DestroyedEvent = {
            killer: "SCHIZAPHRENIK",
            destroyerVehicle: {
                assetPath: "./assets/img/vehicles/ground/germ_th_800_bismark.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/germ_th_800_bismark.png",
                localizedName: "Class 3 (P)"
            },
            destroyedVehicle: {
                assetPath: "./assets/img/vehicles/ground/sw_strv_103c.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/sw_strv_103c.png",
                localizedName: "Strv 103С"
            },
            killed: "[GARD6] ⋇Brotmann89",
        };

        expect(
            langService.parseEventFromRaw(
                "SCHIZAPHRENIK (Class 3 (P)) zerstört [GARD6] ⋇Brotmann89 (Strv 103С)",
            ),
        ).toStrictEqual(expected_parenthesis2);
    });

    test("Destroy parsing parenthesis without clan", () => {
        const expect_no_clan: DestroyedEvent = {
            killer: "SCHIZAPHRENIK",
            destroyerVehicle: {
                assetPath: "./assets/img/vehicles/ground/germ_th_800_bismark.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/germ_th_800_bismark.png",
                localizedName: "Class 3 (P)"
            },
            destroyedVehicle: {
                assetPath: "./assets/img/vehicles/ground/sw_strv_103c.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/sw_strv_103c.png",
                localizedName: "Strv 103С"
            },
            killed: "⋇Brotmann89",
        };

        expect(
            langService.parseEventFromRaw(
                "SCHIZAPHRENIK (Class 3 (P)) zerstört ⋇Brotmann89 (Strv 103С)",
            ),
        ).toStrictEqual(expect_no_clan);
    });

    test("English 1221 battle log message parsing", () => {
        const englishService = new LanguageService(englishMapping);

        expect(
            englishService.parseEventFromRaw(
                "=ILLIT= cupid00772 (1221) destroyed Wenzel (Chi Ha)",
            ),
        ).toStrictEqual({
            killer: "=ILLIT= cupid00772",
            destroyerVehicle: {
                assetPath: "./assets/img/vehicles/ground/cn_object_122tm.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/cn_object_122tm.png",
                localizedName: "1221"
            },
            destroyedVehicle: {
                assetPath: "./assets/img/vehicles/ground/jp_type_97_chi_ha.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/jp_type_97_chi_ha.png",
                localizedName: "Chi Ha"
            },
            killed: "Wenzel",
        });
    });

    test("English IFN1 EBRC Jaguar battle log message parsing", () => {
        const englishService = new LanguageService(englishMapping);

        expect(
            englishService.parseEventFromRaw(
                "cupid00772 (Jaguar) destroyed Enemy (T-80BVM)",
            ),
        ).toStrictEqual({
            killer: "cupid00772",
            destroyerVehicle: {
                assetPath: "./assets/img/vehicles/ground/fr_jaguar_ebrc.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/fr_jaguar_ebrc.png",
                localizedName: "Jaguar"
            },
            destroyedVehicle: {
                assetPath: "./assets/img/vehicles/ground/ussr_t_80bvm.avif",
                assetFallbackPath: "https://static.encyclopedia.warthunder.com/images/ussr_t_80bvm.png",
                localizedName: "T-80BVM"
            },
            killed: "Enemy",
        });
    });
});
