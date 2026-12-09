import type {
  Allergen,
  DietaryTag,
  DonationCategory,
  StorageCondition,
} from '@/types/domain';

export const BANGALORE_BOUNDS: [[number, number], [number, number]] = [
  [77.38, 12.76],
  [77.84, 13.18],
];

export const BANGALORE_CENTER = { lat: 12.968, lng: 77.615 } as const;

export interface BangaloreClusterHub {
  id: string;
  neighborhood: string;
  lat: number;
  lng: number;
  spreadLat: number;
  spreadLng: number;
  sampleVenues: string[];
  streetHint: string;
}

export interface BangaloreOrgSeed {
  id: string;
  name: string;
  role: 'donor' | 'ngo';
  institutionType: string;
  neighborhood: string;
  addressLabel: string;
  lat: number;
  lng: number;
  dailyCapacityServings?: number;
  acceptedCategories: DonationCategory[];
  dietaryCapabilities: DietaryTag[];
  avoidedAllergens: Allergen[];
  operatingStartHour?: number;
  operatingEndHour?: number;
  hasColdChainTransport: boolean;
}

export interface BangaloreDonationSeed {
  id: string;
  donorId: string;
  title: string;
  category: DonationCategory;
  totalServings: number;
  remainingServings: number;
  expiresInMinutes: number;
  storageCondition: StorageCondition;
  requiresColdChain: boolean;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
}

export const BANGALORE_DONOR_HUBS: BangaloreClusterHub[] = [
  {
    id: 'indiranagar',
    neighborhood: 'Indiranagar',
    lat: 12.9784,
    lng: 77.6408,
    spreadLat: 0.011,
    spreadLng: 0.013,
    streetHint: '100 Feet Road, Indiranagar',
    sampleVenues: [
      'Empire Restaurant Indiranagar',
      'Third Wave Coffee Commissary',
      'Nagarjuna Kitchen 100ft Rd',
      'Toit Brewpub Kitchen',
      'Udupi Park Kitchen',
    ],
  },
  {
    id: 'koramangala',
    neighborhood: 'Koramangala',
    lat: 12.9352,
    lng: 77.6245,
    spreadLat: 0.012,
    spreadLng: 0.014,
    streetHint: '80 Feet Road, 4th Block',
    sampleVenues: [
      'Truffles Koramangala',
      'Meghana Foods Koramangala',
      'Stanza Living Kitchen 4th Block',
      'MTR Express Koramangala',
      'Jyoti Nivas Hostel Mess',
    ],
  },
  {
    id: 'cbd-mg-road',
    neighborhood: 'MG Road & Ashok Nagar',
    lat: 12.9752,
    lng: 77.6054,
    spreadLat: 0.009,
    spreadLng: 0.011,
    streetHint: 'Church Street / MG Road',
    sampleVenues: [
      'Koshy\'s Parade Kitchen',
      'Chancery Pavilion Banquet',
      'Indian Coffee House Kitchen',
      'Blossom Terrace Kitchen',
      'Rameshwaram Central Cafe',
    ],
  },
  {
    id: 'jayanagar',
    neighborhood: 'Jayanagar & Basavanagudi',
    lat: 12.9301,
    lng: 77.5838,
    spreadLat: 0.012,
    spreadLng: 0.013,
    streetHint: '11th Main, 4th Block Jayanagar',
    sampleVenues: [
      'Vidyarthi Bhavan Central Kitchen',
      'Maiyas Banquet Jayanagar',
      'National College Hostel Mess',
      'MTR Lalbagh Heritage Kitchen',
      'Taaza Thindi Central Prep',
    ],
  },
  {
    id: 'whitefield',
    neighborhood: 'Whitefield & ITPL',
    lat: 12.9792,
    lng: 77.7274,
    spreadLat: 0.015,
    spreadLng: 0.016,
    streetHint: 'ITPL Main Road, Brookefield',
    sampleVenues: [
      'ITPL Tech Park Food Court',
      'Sheraton Grand Convention Kitchen',
      'Marriott Whitefield Catering',
      'Zolo Tech Hostel Commissary',
      'Nandhana Palace Whitefield',
    ],
  },
  {
    id: 'electronic-city',
    neighborhood: 'Electronic City',
    lat: 12.8452,
    lng: 77.6602,
    spreadLat: 0.014,
    spreadLng: 0.016,
    streetHint: 'Hosur Road, Phase 1',
    sampleVenues: [
      'Infosys Campus Dining Hub',
      'Lemon Tree Tech Cafeteria',
      'PES South Hostel Kitchen',
      'A2B Electronic City Hub',
      'Radiant Convention Hall',
    ],
  },
  {
    id: 'hsr-layout',
    neighborhood: 'HSR Layout',
    lat: 12.9121,
    lng: 77.6446,
    spreadLat: 0.011,
    spreadLng: 0.012,
    streetHint: '27th Main, Sector 1',
    sampleVenues: [
      'Rameshwaram Cafe HSR',
      'Leon\'s Central Kitchen HSR',
      'NIFT Hostel Dining Hall',
      'Sukh Sagar HSR Sector 1',
      'Udupi Nalapaka Caterers',
    ],
  },
  {
    id: 'malleswaram',
    neighborhood: 'Malleswaram & Rajajinagar',
    lat: 13.0056,
    lng: 77.5689,
    spreadLat: 0.012,
    spreadLng: 0.013,
    streetHint: 'Sampige Road, Malleswaram',
    sampleVenues: [
      'CTR Shri Sagar Kitchen',
      'Veena Stores Heritage Prep',
      'IISc Student Dining Mess',
      'Taj Yeshwantpur Banquet',
      'Orion Mall Commissary',
    ],
  },
  {
    id: 'hebbal',
    neighborhood: 'Hebbal & Manyata',
    lat: 13.0402,
    lng: 77.6194,
    spreadLat: 0.013,
    spreadLng: 0.014,
    streetHint: 'Outer Ring Road, Nagawara',
    sampleVenues: [
      'Manyata Tech Park Cafeteria',
      'Hilton Embassy Convention',
      'GKVK Campus Canteen',
      'Paakashala Hebbal Hub',
      'Country Inn Catering Kitchen',
    ],
  },
  {
    id: 'marathahalli',
    neighborhood: 'Marathahalli & Bellandur',
    lat: 12.9488,
    lng: 77.6986,
    spreadLat: 0.013,
    spreadLng: 0.014,
    streetHint: 'Outer Ring Road, Bellandur',
    sampleVenues: [
      'Ecospace Corporate Dining',
      'Barbeque Nation Marathahalli',
      'RMZ Ecoworld Commissary',
      'NHCE Hostel Canteen',
      'Empire Kitchen Brookefield',
    ],
  },
  {
    id: 'jp-nagar',
    neighborhood: 'JP Nagar & BTM',
    lat: 12.9078,
    lng: 77.5892,
    spreadLat: 0.011,
    spreadLng: 0.012,
    streetHint: '15th Cross, 3rd Phase JP Nagar',
    sampleVenues: [
      'Bheema\'s Heritage Kitchen',
      'Brahmin\'s Kitchen JP Nagar',
      'IIMB Campus Mess',
      'Third Wave Bakehouse BTM',
      'Sattvam Banquet Kitchen',
    ],
  },
  {
    id: 'banashankari',
    neighborhood: 'Banashankari & Kengeri',
    lat: 12.9255,
    lng: 77.5468,
    spreadLat: 0.013,
    spreadLng: 0.015,
    streetHint: '80 Feet Road, 3rd Stage',
    sampleVenues: [
      'BMSCE Hostel Dining Hall',
      'SLV Ragigudda Kitchen',
      'PES Ring Road Canteen',
      'Kamat Yatriniwas Kitchen',
      'Gokul Veg Caterers BSK',
    ],
  },
];

export const BANGALORE_NGO_HUBS: BangaloreClusterHub[] = [
  {
    id: 'shivajinagar',
    neighborhood: 'Shivajinagar & Russell Market',
    lat: 12.9857,
    lng: 77.6057,
    spreadLat: 0.008,
    spreadLng: 0.009,
    streetHint: 'Bowring Hospital Road, Shivajinagar',
    sampleVenues: [
      'Shivajinagar Night Shelter',
      'Mercy Home Community Kitchen',
      'KR Market Relief Canteen',
      'Majestic Transit Shelter',
    ],
  },
  {
    id: 'tannery-road',
    neighborhood: 'Tannery Road & DJ Halli',
    lat: 13.0125,
    lng: 77.6142,
    spreadLat: 0.009,
    spreadLng: 0.011,
    streetHint: 'Tannery Road Cross, Frazer Town',
    sampleVenues: [
      'DJ Halli Welfare Kitchen',
      'Pulikeshi Nagar Youth Shelter',
      'KG Halli Care Foundation',
      'Cox Town Community Pantry',
    ],
  },
  {
    id: 'kr-puram',
    neighborhood: 'KR Puram & Mahadevapura',
    lat: 13.0012,
    lng: 77.6884,
    spreadLat: 0.012,
    spreadLng: 0.014,
    streetHint: 'Old Madras Road, KR Puram',
    sampleVenues: [
      'KR Puram Railway Relief Hub',
      'Mahadevapura Worker Kitchen',
      'Hoodi Migrant Family Care',
      'Benniganahalli Community Hall',
    ],
  },
  {
    id: 'bommanahalli',
    neighborhood: 'Bommanahalli & Madiwala',
    lat: 12.9012,
    lng: 77.6184,
    spreadLat: 0.012,
    spreadLng: 0.013,
    streetHint: 'Begur Main Road, Bommanahalli',
    sampleVenues: [
      'Madiwala Labor Welfare Shelter',
      'Bommanahalli Anna Dana Trust',
      'Hongasandra Children Home',
      'Singasandra Relief Center',
    ],
  },
  {
    id: 'peenya',
    neighborhood: 'Peenya & Yeshwanthpur',
    lat: 13.0285,
    lng: 77.5294,
    spreadLat: 0.014,
    spreadLng: 0.015,
    streetHint: 'Tumkur Road, Peenya Stage II',
    sampleVenues: [
      'Peenya Industrial Worker Canteen',
      'Yeshwanthpur Freight Shelter',
      'Laggere Community Kitchen',
      'Goraguntepalya Night Care',
    ],
  },
  {
    id: 'chamrajpet',
    neighborhood: 'Chamrajpet & Mysore Road',
    lat: 12.9569,
    lng: 77.5582,
    spreadLat: 0.010,
    spreadLng: 0.011,
    streetHint: '5th Main, Chamrajpet',
    sampleVenues: [
      'Chamrajpet Senior Meal Trust',
      'Victoria Hospital Attendant Kitchen',
      'Goripalya Community Center',
      'Bapuji Nagar Welfare Home',
    ],
  },
  {
    id: 'ejipura',
    neighborhood: 'Ejipura & Viveknagar',
    lat: 12.9445,
    lng: 77.6248,
    spreadLat: 0.008,
    spreadLng: 0.009,
    streetHint: 'Ejipura Main Road, Koramangala',
    sampleVenues: [
      'Ejipura Community Feeding Hub',
      'Viveknagar Orphanage Trust',
      'Neelasandra Relief Kitchen',
      'Adugodi Shelter Home',
    ],
  },
  {
    id: 'btm-nimhans',
    neighborhood: 'BTM & Wilson Garden',
    lat: 12.9368,
    lng: 77.5964,
    spreadLat: 0.010,
    spreadLng: 0.011,
    streetHint: 'Hosur Road, Lakkasandra',
    sampleVenues: [
      'NIMHANS Attendant Meal Kitchen',
      'Kidwai Caregiver Relief Desk',
      'Wilson Garden Night Home',
      'Tilak Nagar Family Trust',
    ],
  },
  {
    id: 'yelahanka',
    neighborhood: 'Yelahanka & Thanisandra',
    lat: 13.0812,
    lng: 77.6024,
    spreadLat: 0.014,
    spreadLng: 0.015,
    streetHint: 'Jakkur Main Road, Yelahanka',
    sampleVenues: [
      'Yelahanka Old Town Kitchen',
      'Kogilu Transit Relief Shelter',
      'Thanisandra Migrant Care',
      'Byatarayanapura Seva Hall',
    ],
  },
  {
    id: 'bellandur-east',
    neighborhood: 'Panathur & Varthur',
    lat: 12.9345,
    lng: 77.7072,
    spreadLat: 0.013,
    spreadLng: 0.015,
    streetHint: 'Panathur Main Road, Bellandur',
    sampleVenues: [
      'Panathur Settlement Kitchen',
      'Varthur Lake Care Shelter',
      'Kadubeesanahalli Relief Hub',
      'Munnekollal Community Table',
    ],
  },
];

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundCoord(value: number): number {
  return Math.round(value * 100000) / 100000;
}

const DONOR_TYPES = [
  'Restaurant chain',
  'Hostel dining hall',
  'Event caterer',
  'Corporate cafeteria',
  'Artisan bakery',
] as const;

const NGO_TYPES = [
  'Community kitchen',
  'Night shelter & relief',
  'Hospital attendant kitchen',
  'Migrant worker pantry',
] as const;

const ALL_CATEGORIES: DonationCategory[] = [
  'cooked_meals',
  'bakery_pastry',
  'fresh_produce',
  'packaged_dry',
  'dairy_chilled',
];

function buildSeededDonors(): BangaloreOrgSeed[] {
  const rng = mulberry32(420901);
  const donors: BangaloreOrgSeed[] = [];
  let idx = 1;

  for (const hub of BANGALORE_DONOR_HUBS) {
    for (let i = 0; i < hub.sampleVenues.length; i++) {
      const id = `blg-donor-${String(idx).padStart(3, '0')}`;
      const angle = (i / hub.sampleVenues.length) * Math.PI * 2 + rng() * 0.45;
      const radiusFactor = 0.35 + rng() * 0.65;
      const lat = roundCoord(hub.lat + Math.sin(angle) * hub.spreadLat * radiusFactor);
      const lng = roundCoord(hub.lng + Math.cos(angle) * hub.spreadLng * radiusFactor);

      donors.push({
        id,
        name: hub.sampleVenues[i]!,
        role: 'donor',
        institutionType: DONOR_TYPES[(idx - 1) % DONOR_TYPES.length]!,
        neighborhood: hub.neighborhood,
        addressLabel: `${hub.streetHint}, Bengaluru`,
        lat,
        lng,
        acceptedCategories: [],
        dietaryCapabilities: [],
        avoidedAllergens: [],
        hasColdChainTransport: idx % 3 === 0,
      });
      idx += 1;
    }
  }
  return donors;
}

function buildSeededNgos(): BangaloreOrgSeed[] {
  const rng = mulberry32(420902);
  const ngos: BangaloreOrgSeed[] = [];
  let idx = 1;

  for (const hub of BANGALORE_NGO_HUBS) {
    for (let i = 0; i < hub.sampleVenues.length; i++) {
      const id = `blg-ngo-${String(idx).padStart(3, '0')}`;
      const angle = (i / hub.sampleVenues.length) * Math.PI * 2 + rng() * 0.5;
      const radiusFactor = 0.3 + rng() * 0.65;
      const lat = roundCoord(hub.lat + Math.sin(angle) * hub.spreadLat * radiusFactor);
      const lng = roundCoord(hub.lng + Math.cos(angle) * hub.spreadLng * radiusFactor);
      const coldChain = idx % 2 === 1;
      const catCount = 3 + (idx % 3);
      const acceptedCategories = ALL_CATEGORIES.slice(0, catCount);
      if (coldChain && !acceptedCategories.includes('dairy_chilled')) {
        acceptedCategories.push('dairy_chilled');
      }

      const dietaryCapabilities: DietaryTag[] =
        idx % 3 === 0
          ? ['vegetarian', 'vegan']
          : idx % 3 === 1
            ? ['vegetarian', 'halal_friendly', 'jain_friendly']
            : ['vegetarian', 'gluten_free'];

      const avoidedAllergens: Allergen[] =
        idx % 5 === 0 ? ['nuts'] : idx % 7 === 0 ? ['shellfish'] : [];

      ngos.push({
        id,
        name: hub.sampleVenues[i]!,
        role: 'ngo',
        institutionType: NGO_TYPES[(idx - 1) % NGO_TYPES.length]!,
        neighborhood: hub.neighborhood,
        addressLabel: `${hub.streetHint}, Bengaluru`,
        lat,
        lng,
        dailyCapacityServings: 90 + ((idx * 35) % 210),
        acceptedCategories,
        dietaryCapabilities,
        avoidedAllergens,
        operatingStartHour: 6 + (idx % 3),
        operatingEndHour: 21 + (idx % 3),
        hasColdChainTransport: coldChain,
      });
      idx += 1;
    }
  }
  return ngos;
}

export const BANGALORE_DONORS: BangaloreOrgSeed[] = buildSeededDonors(); // 60 donors across 12 hubs
export const BANGALORE_NGOS: BangaloreOrgSeed[] = buildSeededNgos(); // 40 NGOs across 10 hubs

const SAMPLE_DISHES: Array<{
  title: string;
  category: DonationCategory;
  storage: StorageCondition;
  requiresColdChain: boolean;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
}> = [
  {
    title: 'Bisi bele bath & raita',
    category: 'cooked_meals',
    storage: 'hot_held_above_60c',
    requiresColdChain: false,
    allergens: ['dairy', 'nuts'],
    dietaryTags: ['vegetarian'],
  },
  {
    title: 'Millet khichdi & sambar trays',
    category: 'cooked_meals',
    storage: 'hot_held_above_60c',
    requiresColdChain: false,
    allergens: [],
    dietaryTags: ['vegetarian', 'vegan'],
  },
  {
    title: 'Whole-wheat dinner rolls & buns',
    category: 'bakery_pastry',
    storage: 'ambient_dry',
    requiresColdChain: false,
    allergens: ['gluten'],
    dietaryTags: ['vegetarian'],
  },
  {
    title: 'Chilled curd rice & fruit cups',
    category: 'dairy_chilled',
    storage: 'refrigerated_below_5c',
    requiresColdChain: true,
    allergens: ['dairy'],
    dietaryTags: ['vegetarian'],
  },
  {
    title: 'Steamed rice, dal tadka & palya',
    category: 'cooked_meals',
    storage: 'hot_held_above_60c',
    requiresColdChain: false,
    allergens: [],
    dietaryTags: ['vegetarian', 'vegan', 'jain_friendly'],
  },
  {
    title: 'Fresh market tomatoes & greens crates',
    category: 'fresh_produce',
    storage: 'refrigerated_below_5c',
    requiresColdChain: true,
    allergens: [],
    dietaryTags: ['vegetarian', 'vegan'],
  },
  {
    title: 'Packaged ragi malt & dry ration kits',
    category: 'packaged_dry',
    storage: 'ambient_dry',
    requiresColdChain: false,
    allergens: [],
    dietaryTags: ['vegetarian', 'vegan', 'halal_friendly'],
  },
];

export function createBangaloreHeroDonations(): BangaloreDonationSeed[] {
  const rng = mulberry32(20261210);
  const donations: BangaloreDonationSeed[] = [];

  for (let i = 0; i < 44; i++) {
    const donor = BANGALORE_DONORS[(i * 7) % BANGALORE_DONORS.length]!;
    const dish = SAMPLE_DISHES[i % SAMPLE_DISHES.length]!;
    const servings = 35 + Math.floor(rng() * 85);
    const expiresInMinutes = 55 + Math.floor(rng() * 240);

    donations.push({
      id: `blg-don-${String(i + 1).padStart(3, '0')}`,
      donorId: donor.id,
      title: dish.title,
      category: dish.category,
      totalServings: servings,
      remainingServings: servings,
      expiresInMinutes,
      storageCondition: dish.storage,
      requiresColdChain: dish.requiresColdChain,
      allergens: dish.allergens,
      dietaryTags: dish.dietaryTags,
    });
  }
  return donations;
}

export interface SyntheticScenarioDonor {
  id: string;
  lat: number;
  lng: number;
}

export interface SyntheticScenarioDonation {
  id: string;
  donorId: string;
  lat: number;
  lng: number;
  category: DonationCategory;
  remainingServings: number;
  expiresInMinutes: number;
  requiresColdChain: boolean;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
}

export interface SyntheticScenarioNgo {
  id: string;
  name: string;
  lat: number;
  lng: number;
  remainingCapacity: number;
  hasColdChain: boolean;
  acceptedCategories: DonationCategory[];
  dietaryCapabilities: DietaryTag[];
  avoidedAllergens: Allergen[];
}

export interface SyntheticBangaloreScenario {
  ngos: SyntheticScenarioNgo[];
  donations: SyntheticScenarioDonation[];
}

/**
 * Generates deterministic Bengaluru clustered supply/demand scenarios from 100 to 100,000+ donations.
 */
export function generateSyntheticBangaloreScenario(
  numDonations: number,
  seed: number = 4209,
): SyntheticBangaloreScenario {
  const rng = mulberry32(seed + numDonations);
  const targetNgoCount = Math.min(600, Math.max(40, Math.round(Math.sqrt(numDonations) * 2)));
  const scaleCapacity = Math.max(1, Math.round((numDonations * 55) / (targetNgoCount * 165)));

  const ngos: SyntheticScenarioNgo[] = new Array(targetNgoCount);
  for (let i = 0; i < targetNgoCount; i++) {
    const baseNgo = BANGALORE_NGOS[i % BANGALORE_NGOS.length]!;
    const jitterScale = i < BANGALORE_NGOS.length ? 0 : 0.012;
    const lat = roundCoord(baseNgo.lat + (rng() - 0.5) * 2 * jitterScale);
    const lng = roundCoord(baseNgo.lng + (rng() - 0.5) * 2 * jitterScale);
    const baseCap = baseNgo.dailyCapacityServings ?? 150;

    ngos[i] = {
      id: `sim-ngo-${i}`,
      name: i < BANGALORE_NGOS.length ? baseNgo.name : `${baseNgo.name} Annex ${Math.floor(i / BANGALORE_NGOS.length)}`,
      lat,
      lng,
      remainingCapacity: Math.round(baseCap * scaleCapacity * (0.85 + rng() * 0.35)),
      hasColdChain: baseNgo.hasColdChainTransport,
      acceptedCategories: baseNgo.acceptedCategories,
      dietaryCapabilities: baseNgo.dietaryCapabilities,
      avoidedAllergens: baseNgo.avoidedAllergens,
    };
  }

  const donations: SyntheticScenarioDonation[] = new Array(numDonations);
  for (let i = 0; i < numDonations; i++) {
    const hub = BANGALORE_DONOR_HUBS[i % BANGALORE_DONOR_HUBS.length]!;
    const dish = SAMPLE_DISHES[i % SAMPLE_DISHES.length]!;
    const u1 = Math.max(1e-6, rng());
    const u2 = rng();
    // Bounded Gaussian-like radial jitter around real Bangalore kitchen hubs
    const mag = Math.min(2.2, Math.sqrt(-2 * Math.log(u1)) * 0.55);
    const ang = 2 * Math.PI * u2;
    const lat = roundCoord(hub.lat + Math.sin(ang) * hub.spreadLat * mag);
    const lng = roundCoord(hub.lng + Math.cos(ang) * hub.spreadLng * mag);

    donations[i] = {
      id: `sim-don-${i}`,
      donorId: `sim-donor-${i % (BANGALORE_DONORS.length * 4)}`,
      lat,
      lng,
      category: dish.category,
      remainingServings: 25 + Math.floor(rng() * 75),
      expiresInMinutes: 40 + Math.floor(rng() * 280),
      requiresColdChain: dish.requiresColdChain,
      allergens: dish.allergens,
      dietaryTags: dish.dietaryTags,
    };
  }

  return { ngos, donations };
}
