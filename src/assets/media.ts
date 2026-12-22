export interface MissionMediaAsset {
  src: string;
  alt: string;
  caption: string;
  meta: string;
}

export const MISSION_MEDIA: Record<
  'heroOrbit' | 'cubesatCutaway' | 'punjabAerial' | 'groundStation' | 'opticsLab',
  MissionMediaAsset
> = {
  heroOrbit: {
    src: '/src/assets/images/parali_sat_hero_orbit_1797963188078.jpg',
    alt: 'PARALI-Sat 3U CubeSat in 500 km Sun-synchronous orbit above the agricultural plains of Punjab, India',
    caption: '3U CubeSat bus in 500 km Sun-synchronous orbit (97.4° inclination, 10:30 LTDN)',
    meta: 'Concept visualization · 10 × 10 × 34 cm · ≤ 6 kg',
  },
  cubesatCutaway: {
    src: '/src/assets/images/cubesat_cutaway_hardware_1797963187721.jpg',
    alt: 'Cutaway engineering view of a 3U CubeSat revealing the 150 mm optical lens, avionics stack, reaction wheels, battery cells, and S-band patch antenna',
    caption: 'Integrated 3U bus: 150 mm camera barrel, ADCS wheels, 40 Wh Li-Ion pack, OBC stack, and S-band patch',
    meta: 'Phase A cutaway concept · Table 5.2 subsystem layout',
  },
  punjabAerial: {
    src: '/src/assets/images/punjab_stubble_aerial_1797963188086.jpg',
    alt: 'Nadir-angled Earth observation view of Punjab farmland showing golden dry paddy stubble, green irrigated plots, dark charcoal burn scars, and wet ploughed soil',
    caption: 'Patchwork of 1–4 ha Punjab fields: bright dry stubble (NIR 0.30), dark burn scars (NIR 0.08–0.16), and wet soil look-alikes',
    meta: 'Representative scene · 10:30 AM solar lighting (35°–47°)',
  },
  groundStation: {
    src: '/src/assets/images/ground_station_dish_1797963188446.jpg',
    alt: 'Rooftop S-band parabolic dish antenna and crossed-Yagi UHF mast at a university ground station in Delhi-NCR',
    caption: 'Regional ground segment near SRM Delhi-NCR (28.83° N, 77.57° E) with 2.2 GHz S-band dish and UHF Yagi',
    meta: '2.8–4.5 passes/day · 191–360 MB/day downlink',
  },
  opticsLab: {
    src: '/src/assets/images/multispectral_optics_lab_1797963189618.jpg',
    alt: 'Compact 4-band multispectral CubeSat optical camera assembly mounted on a black optical breadboard in a cleanroom',
    caption: 'Assumed 4-band payload (R, G, B, NIR): f = 150 mm, 5.5 µm pitch, 4096 × 3000 px giving 18.3 m GSD',
    meta: '3 W imaging · 10 MB compressed · 75 × 55 km swath',
  },
};
