import {
    LOCAL_EXT,
    findVehicleFile,
    VEHICLE_FILE_PATH,
    VehicleType,
} from "../src/lang/assets";

import specialMapping from "../src/lang/mappings/specials.json";

import * as fs from "fs";
import type { AssetMap } from "../src/network";

const VEHICLE_SRC_PATH = `./src/${VEHICLE_FILE_PATH}`;

const resp = fs.readFileSync(
    // use german mappings, because this is an example file that uses Cyrillic identifiers for vehicle we test against
    "./src/lang/mappings/german.json",
    "utf8",
);

const germanMapping = JSON.parse(resp) as AssetMap;

const respEnglish = fs.readFileSync(
    "./src/lang/mappings/english.json",
    "utf8",
);

const englishMapping = JSON.parse(respEnglish) as AssetMap;

describe("find vehicle", () => {
    test("Not existing vehicle", () => {
        expect(findVehicleFile(germanMapping, "Unknown")).toBeNull();
    });

    test("Simple name", () => {
        expect(findVehicleFile(germanMapping, "2S38")).toBe(
            "./assets/img/vehicles/ground/ussr_2s38.avif",
        );
    });

    test("Name with space", () => {
        expect(findVehicleFile(germanMapping, "Magach 6M")).toBe(
            "./assets/img/vehicles/ground/il_magach_6m.avif",
        );
    });

    test("Name with dash", () => {
        expect(findVehicleFile(germanMapping, "T-80B")).toBe(
            "./assets/img/vehicles/ground/ussr_t_80b.avif",
        );
    });

    test("Name with parenthis", () => {
        expect(findVehicleFile(germanMapping, "T-72AV (TURMS-T)")).toBe(
            "./assets/img/vehicles/ground/ussr_t_72av_turms.avif",
        );
    });

    test("Name with divisor", () => {
        expect(findVehicleFile(germanMapping, "VCC-80/30 ")).toBe(
            "./assets/img/vehicles/ground/it_vcc_80_hitfist_30.avif",
        );
    });

    test("Name with dot", () => {
        expect(findVehicleFile(germanMapping, "Merkava Mk.1B")).toBe(
            "./assets/img/vehicles/ground/il_merkava_mk_1b.avif",
        );
    });

    test("Aircraft", () => {
        expect(findVehicleFile(germanMapping, "Hampden TB Mk I")).toBe(
            "./assets/img/vehicles/air/hp52_hampden_tbmk1.avif",
        );
    });

    test("Heli", () => {
        expect(findVehicleFile(germanMapping, "UH-1B")).toBe(
            "./assets/img/vehicles/air/uh_1b.avif",
        );
    });

    test("Ships", () => {
        expect(findVehicleFile(germanMapping, "Fairmile D (601)")).toBe(
            "./assets/img/vehicles/ships/uk_fairmile_d_601_616.avif",
        );
    });

    test("Special chacter before vehicle", () => {
        // japan
        expect(findVehicleFile(germanMapping, "▅UH-1B")).toBe(
            "./assets/img/vehicles/air/uh_1b_japan.avif",
        );
    });

    test("Special chacter before vehicle", () => {
        // italy
        expect(findVehicleFile(germanMapping, "◔Mi-24D")).toBe(
            "./assets/img/vehicles/air/mi_24d_hungary.avif",
        );
    });

    test("Weird spacing after name", () => {
        expect(findVehicleFile(germanMapping, "ELC bis ")).toBe(
            "./assets/img/vehicles/ground/fr_amx_elc_bis.avif",
        );
        expect(findVehicleFile(germanMapping, "C2A1 ")).toBe(
            "./assets/img/vehicles/ground/germ_leopard_c2_mexas.avif",
        );
        expect(findVehicleFile(germanMapping, "VCC-80/30 ")).toBe(
            "./assets/img/vehicles/ground/it_vcc_80_hitfist_30.avif",
        );
        expect(findVehicleFile(germanMapping, "B3C ")).toBe(
            "./assets/img/vehicles/air/saab_b3c.avif",
        );
    });

    test("Different name mapping from wiki", () => {
        expect(findVehicleFile(germanMapping, "Abrams")).toBe(
            "./assets/img/vehicles/ground/us_m1_abrams.avif",
        );
    });

    test("Pz.Kpfw. II F alias", () => {
        expect(findVehicleFile(germanMapping, "Pz.Kpfw. II F")).toBe(
            "./assets/img/vehicles/ground/germ_pzkpfw_ii_ausf_f.avif",
        );
    });

    test("Name with space instead of hyphen", () => {
        expect(findVehicleFile(germanMapping, "Chi Ha")).toBe(
            "./assets/img/vehicles/ground/jp_type_97_chi_ha.avif",
        );
    });

    test("Mod renamed vehicle alias", () => {
        expect(findVehicleFile(germanMapping, "歼7II")).toBe(
            findVehicleFile(germanMapping, "J-7II"),
        );
    });

    test("Mod renamed aircraft alias", () => {
        expect(findVehicleFile(germanMapping, "歼轰7A")).toBe(
            findVehicleFile(germanMapping, "JH-7A"),
        );
    });

    test("Mod renamed ground alias", () => {
        expect(findVehicleFile(germanMapping, "ZTZ1959式中型坦克")).toBe(
            findVehicleFile(germanMapping, "Type 59"),
        );
    });

    test("Short 1221 battle log alias", () => {
        expect(findVehicleFile(englishMapping, "1221")).toBe(
            "./assets/img/vehicles/ground/cn_object_122tm.avif",
        );
    });

    test("Ha Go with macron from battle log", () => {
        expect(findVehicleFile(englishMapping, "Ha Gō")).toBe(
            "./assets/img/vehicles/ground/jp_type_95_ha_go.avif",
        );
    });

    test("Mod renamed alias with manufacturer prefix", () => {
        expect(findVehicleFile(germanMapping, "中央构型 bureau | 歼7II型飞机")).toBe(
            findVehicleFile(germanMapping, "歼7II型飞机"),
        );
    });

    test("Decorated italian/hungarian vehicle alias", () => {
        expect(findVehicleFile(englishMapping, "◔ Leopard 2A7")).toBe(
            "./assets/img/vehicles/ground/it_leopard_2a7_hungary.avif",
        );
    });

    test("WTHLM decorated hungarian vehicle alias", () => {
        expect(findVehicleFile(englishMapping, "◔ KNDS | Leopard 2A7HU harckocsi")).toBe(
            "./assets/img/vehicles/ground/it_leopard_2a7_hungary.avif",
        );
    });

    test("WTHLM vehicle name with trailing descriptor", () => {
        expect(findVehicleFile(englishMapping, "◔ KNDS | Leopard 2A7HU main battle tank")).toBe(
            "./assets/img/vehicles/ground/it_leopard_2a7_hungary.avif",
        );
    });

    test("WTHLM aircraft name with trailing descriptor", () => {
        expect(findVehicleFile(englishMapping, "中央构型 bureau | J-7II fighter aircraft")).toBe(
            "./assets/img/vehicles/air/j_7_mk2.avif",
        );
    });

    test("Decorated vehicle wrapped in parenthesis", () => {
        expect(findVehicleFile(englishMapping, "(☀ Tè 26)")).toBe(
            "./assets/img/vehicles/ground/ussr_t_26_1940.avif",
        );
    });

    test("Decorated Oplot alias", () => {
        expect(findVehicleFile(englishMapping, "(☪ BM Oplot-M)")).toBe(
            "./assets/img/vehicles/ground/jp_oplot_t.avif",
        );
    });

    test("Tetrarch alias with punctuation", () => {
        expect(findVehicleFile(englishMapping, "Tetrarch, Mk. I")).toBe(
            "./assets/img/vehicles/ground/uk_a17_mk_1_tetrarch.avif",
        );
    });

    test("Pz II C alias with uppercase prefix", () => {
        expect(findVehicleFile(germanMapping, "PZ.Kpfw. II C")).toBe(
            "./assets/img/vehicles/ground/germ_pzkpfw_ii_ausf_c_dak.avif",
        );
    });

    test("WTHLM Pz.Kpfw. II C short name", () => {
        expect(findVehicleFile(englishMapping, "Pz.Kpfw. II C")).toBe(
            "./assets/img/vehicles/ground/germ_pzkpfw_ii_ausf_c.avif",
        );
    });

    test("WTHLM Pz.Kpfw. 38 short name", () => {
        expect(findVehicleFile(englishMapping, "Pz.Kpfw. 38")).toBe(
            "./assets/img/vehicles/ground/germ_pzkpfw_38t_ausf_a.avif",
        );
    });

    describe("IFN1 mod vehicles", () => {
        test("IFN1 German captured KV-1 756(r)", () => {
            expect(findVehicleFile(englishMapping, "▀ s.Pz.Kpfw. 756 (r)")).toBe(
                "./assets/img/vehicles/ground/germ_kv_1_kwk_40.avif",
            );
        });

        test("IFN1 Soviet Katyusha BM-13N", () => {
            expect(findVehicleFile(englishMapping, "▂ BM-13N")).toBe(
                "./assets/img/vehicles/ground/ussr_bm_13n.avif",
            );
        });

        test("IFN1 Soviet BT-7 twitch drop with trailing symbol", () => {
            expect(findVehicleFile(englishMapping, "BT-7 ⋦")).toBe(
                "./assets/img/vehicles/ground/ussr_bt_7_1937_td.avif",
            );
        });

        test("IFN1 US fighter P-400", () => {
            expect(findVehicleFile(englishMapping, "P-400")).toBe(
                "./assets/img/vehicles/air/p-400.avif",
            );
        });

        test("IFN1 Pantsir-S1 designated as 72V6", () => {
            expect(findVehicleFile(englishMapping, "72V6")).toBe(
                "./assets/img/vehicles/ground/ussr_pantsyr_s1.avif",
            );
        });

        test("IFN1 BMP-1P", () => {
            expect(findVehicleFile(englishMapping, "BMP-1P")).toBe(
                "./assets/img/vehicles/ground/ussr_bmp_1.avif",
            );
        });

        test("IFN1 German captured T-34 747(r)", () => {
            expect(findVehicleFile(englishMapping, "Pz. 747 (r)")).toBe(
                "./assets/img/vehicles/ground/germ_t_34_747.avif",
            );
        });

        test("IFN1 French EBRC Jaguar designated as Jaguar", () => {
            expect(findVehicleFile(englishMapping, "Jaguar")).toBe(
                "./assets/img/vehicles/ground/fr_jaguar_ebrc.avif",
            );
            expect(findVehicleFile(germanMapping, "Jaguar")).toBe(
                "./assets/img/vehicles/ground/fr_jaguar_ebrc.avif",
            );
            expect(findVehicleFile(englishMapping, "EBRC Jaguar")).toBe(
                "./assets/img/vehicles/ground/fr_jaguar_ebrc.avif",
            );
        });

        test("IFN1 Type 140 Jaguar boat designated as TS Typ 140", () => {
            expect(findVehicleFile(englishMapping, "TS Typ 140")).toBe(
                "./assets/img/vehicles/ships/germ_type140_jaguar.avif",
            );
        });

        test("Ground and ship entries are not falsely shadowed by aliases", () => {
            expect(findVehicleFile(englishMapping, "Ariete")).toBe(
                "./assets/img/vehicles/ground/it_c1_ariete.avif",
            );
            expect(findVehicleFile(englishMapping, "Köln")).toBe(
                "./assets/img/vehicles/ships/germ_frigate_koln.avif",
            );
            expect(findVehicleFile(englishMapping, "G-5")).toBe(
                "./assets/img/vehicles/ships/ussr_g5_mtb_shvak.avif",
            );
        });
    });

    describe("Eagle's Shadow update vehicles", () => {
        test("F-15EX", () => {
            expect(findVehicleFile(englishMapping, "F-15EX")).toBe(
                "./assets/img/vehicles/air/f_15ex.avif",
            );
        });

        test("F-15IA", () => {
            expect(findVehicleFile(englishMapping, "F-15IA")).toBe(
                "./assets/img/vehicles/air/f_15ia.avif",
            );
        });

        test("Su-15TM", () => {
            expect(findVehicleFile(englishMapping, "Su-15TM")).toBe(
                "./assets/img/vehicles/air/su_15tm.avif",
            );
        });

        test("Fulmar II", () => {
            expect(findVehicleFile(englishMapping, "Fulmar II")).toBe(
                "./assets/img/vehicles/air/fulmar_mk2.avif",
            );
        });

        test("AW249 Fenice", () => {
            expect(findVehicleFile(englishMapping, "AW249 Fenice")).toBe(
                "./assets/img/vehicles/air/aw_249_pre_serie.avif",
            );
        });

        test("Leopard 2A8", () => {
            expect(findVehicleFile(englishMapping, "Leopard 2A8")).toBe(
                "./assets/img/vehicles/ground/germ_leopard_2a8.avif",
            );
        });

        test("BTR-90", () => {
            expect(findVehicleFile(englishMapping, "BTR-90")).toBe(
                "./assets/img/vehicles/ground/ussr_btr_90_2004.avif",
            );
        });

        test("ZBD04", () => {
            expect(findVehicleFile(englishMapping, "ZBD04")).toBe(
                "./assets/img/vehicles/ground/cn_zbd_04.avif",
            );
        });

        test("Stingray II", () => {
            expect(findVehicleFile(englishMapping, "Stingray II")).toBe(
                "./assets/img/vehicles/ground/us_stingray_2.avif",
            );
        });

        test("Cheetah PRTL", () => {
            expect(findVehicleFile(englishMapping, "Cheetah PRTL")).toBe(
                "./assets/img/vehicles/ground/fr_prtl.avif",
            );
        });

        test("H-39", () => {
            expect(findVehicleFile(englishMapping, "H-39")).toBe(
                "./assets/img/vehicles/ships/germ_battleship_pr_h39.avif",
            );
        });

        test("IJN Takao", () => {
            expect(findVehicleFile(englishMapping, "IJN Takao")).toBe(
                "./assets/img/vehicles/ships/jp_cruiser_takao.avif",
            );
        });
    });
});

describe("find vehicles with special names", () => {
    test("if vehicle found with non-break spaces", () => {
        expect(findVehicleFile(germanMapping, "Fw 190 D")).toBe(
            "./assets/img/vehicles/air/fw-190d-13.avif",
        );
    });

    test("if localized name is found", () => {
        expect(findVehicleFile(germanMapping, "Typ 90")).toBe(
            "./assets/img/vehicles/ground/jp_type_90.avif",
        );
        expect(findVehicleFile(germanMapping, "Objekt 292")).toBe(
            "./assets/img/vehicles/ground/ussr_object_292.avif",
        );
    });

    test("if spaces trimmed", () => {
        expect(findVehicleFile(germanMapping, "Vickers Mk. 3")).toBe(
            "./assets/img/vehicles/ground/uk_vickers_mbt_mk_3.avif",
        );
    });

    test("if quote is normalized", () => {
        expect(findVehicleFile(germanMapping, "Ra’am Sagol")).toBe(
            "./assets/img/vehicles/ground/il_merkava_mk_3_raam_segol.avif",
        );
    });

    test("if cyrillic vehicle are found", () => {
        // Warning the Cyrillic identifiers are language specific
        // they are not found in english, but in german locales for some reason
        expect(findVehicleFile(germanMapping, "Т-10М")).toBe(
            "./assets/img/vehicles/ground/ussr_t_10m.avif",
        );
    });

    test("if nuke vehicles are found", () => {
        expect(findVehicleFile(germanMapping, "☢Jaguar A")).toBe(
            "./assets/img/vehicles/air/jaguar_a.avif",
        );
        expect(findVehicleFile(germanMapping, "☢Tu-4")).toBe(
            "./assets/img/vehicles/air/tu_4.avif",
        );
        expect(findVehicleFile(germanMapping, "☢IL-28")).toBe(
            "./assets/img/vehicles/air/il_28.avif",
        );
        expect(findVehicleFile(germanMapping, "☢B-29A")).toBe(
            "./assets/img/vehicles/air/b-29.avif",
        );
        expect(findVehicleFile(germanMapping, "☢Su-7BKL")).toBe(
            "./assets/img/vehicles/air/su-7bkl.avif",
        );

        // yes really both exist
        expect(findVehicleFile(germanMapping, "☢Canberra B")).toBe(
            "./assets/img/vehicles/air/canberra_bimk6.avif",
        );
        expect(findVehicleFile(germanMapping, "☢Canberra B Mk 6")).toBe(
            "./assets/img/vehicles/air/canberra_bimk6.avif",
        );
    });

    test("if duplicate mapping", () => {
        expect(findVehicleFile(germanMapping, "Milan")).toBe(
            "./assets/img/vehicles/air/mirage_milan.avif",
        );
        // expect(findVehicleFile("Milan")).toBe("./assets/img/vehicles/ships/fr_destroyer_aigle_class_milan.avif");
    });

    test("Q-5A/B", () => {
        expect(findVehicleFile(germanMapping, "Q-5A/B\r\n")).toBe(
            "./assets/img/vehicles/air/q_5a.avif",
        );
    });
});

// not really a best practice, because it's implementation specific, but it's a automated way to verify this
describe("Special handling unnecessary", () => {
    const specialVehicleNames = Object.keys(specialMapping);

    /**
     * Check if the file is found in any mapping
     * @param vehicle vehicle identifier like the file is named
     * @returns true if found anywhere
     */
    function isFoundInDefaultMap(vehicle: string): boolean {
        const vehicleTypes: Record<string, string>[] = [
            germanMapping.vehicles.ground,
            germanMapping.vehicles.air,
            germanMapping.vehicles.ships,
        ];

        for (const map of vehicleTypes) {
            const name = map[vehicle];
            if (name) {
                return true;
            }
        }

        return false;
    }

    test.each(specialVehicleNames)(
        "if special case handling is now uncessary (%s)",
        (specialVehicleName) => {
            expect(isFoundInDefaultMap(specialVehicleName)).toBeFalsy();
        },
    );
});

let assetExtracted;
// check only one folder seems enough
const files = fs.readdirSync(`${VEHICLE_SRC_PATH}/${VehicleType.Ground}`);
if (files.length > 1) {
    // only check for avatars if at least one file except .gitkeep is downloaded
    assetExtracted = true;
}

const describeCond = assetExtracted ? describe : describe.skip;
describeCond("Vehicle image available", () => {
    async function testImageExists(assetPath: string) {
        const path = `${VEHICLE_SRC_PATH}/${assetPath}.${LOCAL_EXT}`;

        const exists = await fs.promises.stat(path);
        expect(exists.isFile()).toBeTruthy();
    }

    function merge(vehicles: [string, Record<string, string>][]) {
        let length = 0;
        for (const type of vehicles) {
            const map = type[1];
            length += Object.keys(map).length;
        }

        // pre allocate array to prevent memory allocation spam
        const mergedMap = new Array<string>(length);

        let position = 0;
        for (const type of vehicles) {
            const [prefix, map] = type;

            for (const vehicle of Object.keys(map)) {
                // unix is case-senstive
                const file = map[vehicle].toLowerCase();

                const path = `${prefix}/${file}`;
                mergedMap[position++] = path;
            }
        }

        return mergedMap;
    }

    // merge into single array with only the paths
    const vehicleTypes: [string, Record<string, string>][] = [
        [VehicleType.Ground, germanMapping.vehicles.ground],
        [VehicleType.Air, germanMapping.vehicles.air],
        [VehicleType.Ship, germanMapping.vehicles.ships]
    ];

    const mergedMap = merge(vehicleTypes);
    test.each(mergedMap)(
        "Vehicle image not downloaded (%s)",
        async (filePath) => await testImageExists(filePath),
    );

    const specialKeys = Object.entries(specialMapping);
    test.each(specialKeys)(
        "Special case image not downloaded (%s)",
        async (_, value) => {
            const vehicleType = value.type;
            const vehicleFileName = value.file;

            const filePath = `${vehicleType}/${vehicleFileName}`;
            await testImageExists(filePath);
        }
    );
});
