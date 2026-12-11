export interface DayBackdropAsset {
  id: string;
  src: string;
  alt: string;
  objectPosition?: string;
}

export const BACKDROP_ASSETS = {
  keralaRailDawn: {
    id: 'kerala-rail-dawn',
    src: '/assets/aistudio/kerala_rail_dawn_0ab1ae45.jpg',
    alt: 'Dawn railway corridor through misty Kerala palms',
    objectPosition: 'center 42%',
  },
  agraTajDusk: {
    id: 'agra-taj-dusk',
    src: '/assets/aistudio/agra_taj_dusk_d0237e70.jpg',
    alt: 'Agra skyline and sandstone glow at dusk',
    objectPosition: 'center 38%',
  },
  jaisalmerDunesNight: {
    id: 'jaisalmer-dunes-night',
    src: '/assets/aistudio/jaisalmer_dunes_night_dcd2cd0d.jpg',
    alt: 'Jaisalmer Thar desert sand dunes under twilight stars',
    objectPosition: 'center 45%',
  },
  manaliAlpineMist: {
    id: 'manali-alpine-mist',
    src: '/assets/aistudio/manali_alpine_mist_c3ee3772.jpg',
    alt: 'Manali pine valley and misty Himalayan peaks',
    objectPosition: 'center 35%',
  },
  triundRidgeTwilight: {
    id: 'triund-ridge-twilight',
    src: '/assets/aistudio/triund_ridge_twilight_2e449b22.jpg',
    alt: 'Triund high-altitude Dhauladhar ridge at twilight',
    objectPosition: 'center 32%',
  },
  delhiAfter: {
    id: 'delhi-after',
    src: '/assets/aistudio/delhiafter_d661a14e.jpg',
    alt: 'Golden hour sunset over Delhi rooftops',
    objectPosition: 'center 36%',
  },
  goaCoastTwilight: {
    id: 'goa-coast-twilight',
    src: '/assets/aistudio/goa_coast_twilight_7fdedead.jpg',
    alt: 'Goa Arabian Sea coastline at twilight',
    objectPosition: 'center 48%',
  },
} as const satisfies Record<string, DayBackdropAsset>;

export const ALL_BACKDROP_ASSETS: DayBackdropAsset[] = Object.values(BACKDROP_ASSETS);

/**
 * Exact 16-day background image schedule:
 * Day 1-2:  kerala_rail_dawn.jpg
 * Day 3-4:  agra_taj_dusk.jpg
 * Day 5-6:  jaisalmer_dunes_night.jpg
 * Day 7:    kerala_rail_dawn.jpg
 * Day 8-9:  manali_alpine_mist.jpg
 * Day 10-11: triund_ridge_twilight.jpg
 * Day 12:   delhiafter.jpg
 * Day 13:   kerala_rail_dawn (workspace .jpg)
 * Day 14-15: goa_coast_twilight.jpg
 * Day 16:   kerala_rail_dawn.jpg
 */
export function getBackdropForDay(dayNumber: number): DayBackdropAsset {
  switch (dayNumber) {
    case 1:
    case 2:
    case 7:
    case 13:
    case 16:
      return BACKDROP_ASSETS.keralaRailDawn;
    case 3:
    case 4:
      return BACKDROP_ASSETS.agraTajDusk;
    case 5:
    case 6:
      return BACKDROP_ASSETS.jaisalmerDunesNight;
    case 8:
    case 9:
      return BACKDROP_ASSETS.manaliAlpineMist;
    case 10:
    case 11:
      return BACKDROP_ASSETS.triundRidgeTwilight;
    case 12:
      return BACKDROP_ASSETS.delhiAfter;
    case 14:
    case 15:
      return BACKDROP_ASSETS.goaCoastTwilight;
    default:
      return BACKDROP_ASSETS.keralaRailDawn;
  }
}
