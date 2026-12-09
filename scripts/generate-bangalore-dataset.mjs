#!/usr/bin/env node
/**
 * Standalone Bengaluru dataset generator for stress-testing ZeroWaste Postgres + PostGIS
 * at 10,000+ organizations and donations.
 *
 * Usage examples:
 *   node scripts/generate-bangalore-dataset.mjs --donors=6000 --ngos=4000 --donations=10000 --format=sql --out=supabase/seed_10k.sql
 *   node scripts/generate-bangalore-dataset.mjs --donors=6000 --ngos=4000 --donations=10000 --format=json --out=tmp-10k.json
 */

import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    donors: 6000,
    ngos: 4000,
    donations: 10000,
    seed: 4209,
    format: 'sql',
    out: 'bangalore-10k.sql',
  };

  for (const token of argv.slice(2)) {
    if (!token.startsWith('--')) continue;
    const eqIdx = token.indexOf('=');
    if (eqIdx === -1) continue;
    const key = token.slice(2, eqIdx);
    const val = token.slice(eqIdx + 1);
    if (key === 'donors' || key === 'ngos' || key === 'donations' || key === 'seed') {
      const num = Number(val);
      if (Number.isFinite(num) && num >= 0) args[key] = Math.floor(num);
    } else if (key === 'format' && (val === 'sql' || val === 'json')) {
      args.format = val;
    } else if (key === 'out' && val.trim()) {
      args.out = val.trim();
    }
  }
  return args;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DONOR_HUBS = [
  { name: 'Indiranagar', lat: 12.9784, lng: 77.6408, sLat: 0.014, sLng: 0.015 },
  { name: 'Koramangala', lat: 12.9352, lng: 77.6245, sLat: 0.014, sLng: 0.016 },
  { name: 'MG Road & CBD', lat: 12.9752, lng: 77.6054, sLat: 0.011, sLng: 0.012 },
  { name: 'Jayanagar', lat: 12.9301, lng: 77.5838, sLat: 0.013, sLng: 0.014 },
  { name: 'Whitefield', lat: 12.9792, lng: 77.7274, sLat: 0.018, sLng: 0.019 },
  { name: 'Electronic City', lat: 12.8452, lng: 77.6602, sLat: 0.016, sLng: 0.018 },
  { name: 'HSR Layout', lat: 12.9121, lng: 77.6446, sLat: 0.012, sLng: 0.013 },
  { name: 'Malleswaram', lat: 13.0056, lng: 77.5689, sLat: 0.013, sLng: 0.014 },
  { name: 'Hebbal & Manyata', lat: 13.0402, lng: 77.6194, sLat: 0.015, sLng: 0.016 },
  { name: 'Marathahalli', lat: 12.9488, lng: 77.6986, sLat: 0.015, sLng: 0.016 },
  { name: 'JP Nagar', lat: 12.9078, lng: 77.5892, sLat: 0.012, sLng: 0.014 },
  { name: 'Banashankari', lat: 12.9255, lng: 77.5468, sLat: 0.014, sLng: 0.016 },
];

const NGO_HUBS = [
  { name: 'Shivajinagar', lat: 12.9857, lng: 77.6057, sLat: 0.011, sLng: 0.012 },
  { name: 'Tannery Road', lat: 13.0125, lng: 77.6142, sLat: 0.012, sLng: 0.013 },
  { name: 'KR Puram', lat: 13.0012, lng: 77.6884, sLat: 0.015, sLng: 0.016 },
  { name: 'Bommanahalli', lat: 12.9012, lng: 77.6184, sLat: 0.014, sLng: 0.015 },
  { name: 'Peenya & Yeshwanthpur', lat: 13.0285, lng: 77.5294, sLat: 0.016, sLng: 0.017 },
  { name: 'Chamrajpet', lat: 12.9569, lng: 77.5582, sLat: 0.012, sLng: 0.013 },
  { name: 'Ejipura', lat: 12.9445, lng: 77.6248, sLat: 0.010, sLng: 0.011 },
  { name: 'BTM & Wilson Garden', lat: 12.9368, lng: 77.5964, sLat: 0.011, sLng: 0.012 },
  { name: 'Yelahanka', lat: 13.0812, lng: 77.6024, sLat: 0.016, sLng: 0.017 },
  { name: 'Panathur & Varthur', lat: 12.9345, lng: 77.7072, sLat: 0.015, sLng: 0.016 },
];

const CATEGORIES = ['cooked_meals', 'bakery_pastry', 'fresh_produce', 'packaged_dry', 'dairy_chilled'];
const DISH_TITLES = [
  'Bisi bele bath & raita',
  'Millet khichdi & sambar',
  'Steamed rice & dal tadka trays',
  'Whole-wheat dinner rolls',
  'Chilled curd rice cups',
  'Ragi malt & dry ration kits',
];
const STORAGE_FOR_CAT = {
  cooked_meals: 'hot_held_above_60c',
  bakery_pastry: 'ambient_dry',
  fresh_produce: 'refrigerated_below_5c',
  packaged_dry: 'ambient_dry',
  dairy_chilled: 'refrigerated_below_5c',
};

function gaussianJitter(rng, stdLat, stdLng) {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  const mag = Math.min(2.2, Math.sqrt(-2 * Math.log(u1)) * 0.55);
  const ang = 2 * Math.PI * u2;
  return {
    dLat: Math.sin(ang) * stdLat * mag,
    dLng: Math.cos(ang) * stdLng * mag,
  };
}

function roundCoord(v) {
  return Math.round(v * 100000) / 100000;
}

function sqlStr(v) {
  return `'${String(v).replace(/'/g, "''")}'`;
}

function sqlArr(arr) {
  if (!arr || arr.length === 0) return "'{}'::text[]";
  return `ARRAY[${arr.map(sqlStr).join(',')}]::text[]`;
}

const args = parseArgs(process.argv);
const rng = mulberry32(args.seed);
const organizations = [];
const donations = [];

for (let i = 1; i <= args.donors; i++) {
  const hub = DONOR_HUBS[(i - 1) % DONOR_HUBS.length];
  const { dLat, dLng } = gaussianJitter(rng, hub.sLat, hub.sLng);
  const lat = roundCoord(hub.lat + dLat);
  const lng = roundCoord(hub.lng + dLng);
  organizations.push({
    id: `scale-donor-${String(i).padStart(5, '0')}`,
    name: `${hub.name} Surplus Kitchen #${i}`,
    role: 'donor',
    institution_type: i % 3 === 0 ? 'Hostel dining hall' : i % 2 === 0 ? 'Event caterer' : 'Restaurant kitchen',
    neighborhood: hub.name,
    address_label: `${hub.name} Cluster Block ${(i % 12) + 1}, Bengaluru`,
    contact_name: `Kitchen Lead ${i}`,
    contact_phone: `+91 98450 ${String(10000 + (i % 89999))}`,
    lat,
    lng,
    schematic_x: Math.max(10, Math.min(35, 18 + (lng - 77.5946) * 85)),
    schematic_y: Math.max(10, Math.min(90, 50 - (lat - 12.9716) * 420)),
    daily_capacity_servings: null,
    accepted_categories: [],
    dietary_capabilities: [],
    avoided_allergens: [],
    operating_window_label: null,
    operating_start_hour: null,
    operating_end_hour: null,
    has_cold_chain_transport: i % 3 === 0,
  });
}

for (let i = 1; i <= args.ngos; i++) {
  const hub = NGO_HUBS[(i - 1) % NGO_HUBS.length];
  const { dLat, dLng } = gaussianJitter(rng, hub.sLat, hub.sLng);
  const lat = roundCoord(hub.lat + dLat);
  const lng = roundCoord(hub.lng + dLng);
  const cold = i % 2 === 1;
  organizations.push({
    id: `scale-ngo-${String(i).padStart(5, '0')}`,
    name: `${hub.name} Community Relief #${i}`,
    role: 'ngo',
    institution_type: i % 2 === 0 ? 'Night shelter & pantry' : 'Community kitchen',
    neighborhood: hub.name,
    address_label: `${hub.name} Relief Center ${(i % 9) + 1}, Bengaluru`,
    contact_name: `Relief Coordinator ${i}`,
    contact_phone: `+91 99001 ${String(10000 + (i % 89999))}`,
    lat,
    lng,
    schematic_x: Math.max(65, Math.min(92, 78 + (lng - 77.5946) * 85)),
    schematic_y: Math.max(10, Math.min(90, 50 - (lat - 12.9716) * 420)),
    daily_capacity_servings: 100 + ((i * 25) % 240),
    accepted_categories: cold ? CATEGORIES : CATEGORIES.slice(0, 4),
    dietary_capabilities: i % 3 === 0 ? ['vegetarian', 'vegan'] : ['vegetarian'],
    avoided_allergens: i % 7 === 0 ? ['nuts'] : [],
    operating_window_label: '07:00 – 22:00',
    operating_start_hour: 7,
    operating_end_hour: 22,
    has_cold_chain_transport: cold,
  });
}

const nowMs = Date.now();
for (let i = 1; i <= args.donations; i++) {
  const donorIdx = ((i - 1) % Math.max(1, args.donors)) + 1;
  const donorId = `scale-donor-${String(donorIdx).padStart(5, '0')}`;
  const category = CATEGORIES[i % CATEGORIES.length];
  const servings = 30 + Math.floor(rng() * 90);
  const expiresMins = 60 + Math.floor(rng() * 240);
  const preparedAt = new Date(nowMs - 40 * 60_000).toISOString();
  const pickupStart = new Date(nowMs + 10 * 60_000).toISOString();
  const pickupEnd = new Date(nowMs + expiresMins * 60_000).toISOString();
  const expiresAt = new Date(nowMs + (expiresMins + 25) * 60_000).toISOString();

  donations.push({
    id: `scale-don-${String(i).padStart(6, '0')}`,
    donor_id: donorId,
    title: DISH_TITLES[i % DISH_TITLES.length],
    category,
    quantity_value: Math.round(servings * 0.35),
    quantity_unit: 'portions',
    total_servings: servings,
    remaining_servings: servings,
    prepared_at: preparedAt,
    pickup_window_start: pickupStart,
    pickup_window_end: pickupEnd,
    expires_at: expiresAt,
    storage_condition: STORAGE_FOR_CAT[category],
    allergens: category === 'dairy_chilled' ? ['dairy'] : [],
    dietary_tags: ['vegetarian'],
    location_label: `Loading Bay ${(i % 5) + 1}`,
    handling_notes: 'Sealed food-grade insulated containers.',
    status: 'available',
    screening: {
      id: `scr-scale-${i}`,
      evaluatedAt: preparedAt,
      outcome: 'eligible_for_consideration',
      summary: 'Eligible under baseline safety thresholds.',
      disclaimer: 'Preliminary check only.',
      rules: [],
    },
  });
}

const outPath = path.resolve(process.cwd(), args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });

if (args.format === 'json') {
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        meta: {
          donors: args.donors,
          ngos: args.ngos,
          donations: args.donations,
          seed: args.seed,
        },
        organizations,
        donations,
      },
      null,
      2,
    ),
    'utf8',
  );
} else {
  const chunks = [
    `-- Generated Bengaluru dataset: ${args.donors} donors, ${args.ngos} NGOs, ${args.donations} donations (seed ${args.seed})\n`,
    'begin;\n',
  ];

  const batchSize = 500;
  for (let start = 0; start < organizations.length; start += batchSize) {
    const slice = organizations.slice(start, start + batchSize);
    chunks.push(
      'insert into public.organizations (id, name, role, institution_type, neighborhood, address_label, contact_name, contact_phone, lat, lng, schematic_x, schematic_y, daily_capacity_servings, accepted_categories, dietary_capabilities, avoided_allergens, operating_window_label, operating_start_hour, operating_end_hour, has_cold_chain_transport) values\n',
    );
    chunks.push(
      slice
        .map(
          (o) =>
            `  (${sqlStr(o.id)}, ${sqlStr(o.name)}, ${sqlStr(o.role)}, ${sqlStr(o.institution_type)}, ${sqlStr(o.neighborhood)}, ${sqlStr(o.address_label)}, ${sqlStr(o.contact_name)}, ${sqlStr(o.contact_phone)}, ${o.lat}, ${o.lng}, ${o.schematic_x.toFixed(2)}, ${o.schematic_y.toFixed(2)}, ${o.daily_capacity_servings ?? 'null'}, ${sqlArr(o.accepted_categories)}, ${sqlArr(o.dietary_capabilities)}, ${sqlArr(o.avoided_allergens)}, ${o.operating_window_label ? sqlStr(o.operating_window_label) : 'null'}, ${o.operating_start_hour ?? 'null'}, ${o.operating_end_hour ?? 'null'}, ${o.has_cold_chain_transport})`,
        )
        .join(',\n'),
    );
    chunks.push('\non conflict (id) do nothing;\n\n');
  }

  for (let start = 0; start < donations.length; start += batchSize) {
    const slice = donations.slice(start, start + batchSize);
    chunks.push(
      'insert into public.donations (id, donor_id, title, category, quantity_value, quantity_unit, total_servings, remaining_servings, prepared_at, pickup_window_start, pickup_window_end, expires_at, storage_condition, allergens, dietary_tags, location_label, handling_notes, status, screening) values\n',
    );
    chunks.push(
      slice
        .map(
          (d) =>
            `  (${sqlStr(d.id)}, ${sqlStr(d.donor_id)}, ${sqlStr(d.title)}, ${sqlStr(d.category)}, ${d.quantity_value}, ${sqlStr(d.quantity_unit)}, ${d.total_servings}, ${d.remaining_servings}, ${sqlStr(d.prepared_at)}, ${sqlStr(d.pickup_window_start)}, ${sqlStr(d.pickup_window_end)}, ${sqlStr(d.expires_at)}, ${sqlStr(d.storage_condition)}, ${sqlArr(d.allergens)}, ${sqlArr(d.dietary_tags)}, ${sqlStr(d.location_label)}, ${sqlStr(d.handling_notes)}, ${sqlStr(d.status)}, ${sqlStr(JSON.stringify(d.screening))}::jsonb)`,
        )
        .join(',\n'),
    );
    chunks.push('\non conflict (id) do nothing;\n\n');
  }

  chunks.push('commit;\n');
  fs.writeFileSync(outPath, chunks.join(''), 'utf8');
}

console.log(
  `Generated ${organizations.length} organizations (${args.donors} donors, ${args.ngos} NGOs) and ${donations.length} donations -> ${args.out}`,
);
