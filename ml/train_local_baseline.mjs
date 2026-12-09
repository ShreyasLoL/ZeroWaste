#!/usr/bin/env node
/**
 * Trains ZeroWaste's calibrated 2-hidden-layer MLP (17 -> 32 -> 16 -> 1)
 * for donation expiry / uncollected-spoilage risk prediction on 12,000 simulated
 * Bengaluru food-redistribution outcomes, and exports weights + scaler + metrics
 * to `frontend/src/lib/models/spoilageRiskWeights.json`.
 *
 * Run:
 *   node ml/train_local_baseline.mjs
 *
 * For GPU training + curves + 25k dataset in Python/PyTorch, open:
 *   ml/train_spoilage_risk_colab.ipynb
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(REPO_ROOT, 'frontend', 'src', 'lib', 'models', 'spoilageRiskWeights.json');

const CATEGORIES = [
  'cooked_meals',
  'bakery_pastry',
  'fresh_produce',
  'packaged_dry',
  'dairy_chilled',
];

const STORAGES = [
  'hot_held_above_60c',
  'refrigerated_below_5c',
  'ambient_dry',
  'frozen_below_minus18c',
];

const FEATURE_NAMES = [
  'remainingWindowHours',
  'prepAgeHours',
  'logServings',
  'nearestNgoDistanceKm',
  'compatibleNgoCount',
  'hasColdChainMatch',
  'hourSin',
  'hourCos',
  'cat_cooked_meals',
  'cat_bakery_pastry',
  'cat_fresh_produce',
  'cat_packaged_dry',
  'cat_dairy_chilled',
  'sto_hot_held_above_60c',
  'sto_refrigerated_below_5c',
  'sto_ambient_dry',
  'sto_frozen_below_minus18c',
];

const CONTINUOUS_INDICES = [0, 1, 2, 3, 4, 5, 6, 7];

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

function randNormal(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function sigmoid(z) {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

function generateNgoFleet(rng, count = 40) {
  const fleet = [];
  for (let i = 0; i < count; i++) {
    const hub = NGO_HUBS[i % NGO_HUBS.length];
    const lat = hub.lat + randNormal(rng) * hub.sLat * 0.65;
    const lng = hub.lng + randNormal(rng) * hub.sLng * 0.65;
    const hasColdChain = rng() < 0.58;
    const acceptedCategories = new Set();
    for (const cat of CATEGORIES) {
      if (rng() < 0.72) acceptedCategories.add(cat);
    }
    if (acceptedCategories.size === 0) acceptedCategories.add('cooked_meals');
    const opStart = 7 + Math.floor(rng() * 3); // 7..9
    const opEnd = 20 + Math.floor(rng() * 4); // 20..23
    fleet.push({ lat, lng, hasColdChain, acceptedCategories, opStart, opEnd });
  }
  return fleet;
}

function pickCategory(rng) {
  const r = rng();
  if (r < 0.44) return 'cooked_meals';
  if (r < 0.64) return 'bakery_pastry';
  if (r < 0.78) return 'fresh_produce';
  if (r < 0.90) return 'packaged_dry';
  return 'dairy_chilled';
}

function pickStorageForCategory(cat, rng) {
  if (cat === 'cooked_meals') {
    const r = rng();
    if (r < 0.72) return 'hot_held_above_60c';
    if (r < 0.92) return 'refrigerated_below_5c';
    return 'frozen_below_minus18c';
  }
  if (cat === 'bakery_pastry') return rng() < 0.85 ? 'ambient_dry' : 'refrigerated_below_5c';
  if (cat === 'fresh_produce') return rng() < 0.78 ? 'refrigerated_below_5c' : 'ambient_dry';
  if (cat === 'packaged_dry') return 'ambient_dry';
  return rng() < 0.84 ? 'refrigerated_below_5c' : 'frozen_below_minus18c';
}

function generateDataset(totalSamples = 12000, seed = 20261210) {
  const rng = mulberry32(seed);
  const ngos = generateNgoFleet(rng, 40);
  const rows = [];

  for (let i = 0; i < totalSamples; i++) {
    const hub = DONOR_HUBS[Math.floor(rng() * DONOR_HUBS.length)];
    const dLat = hub.lat + randNormal(rng) * hub.sLat * 0.75;
    const dLng = hub.lng + randNormal(rng) * hub.sLng * 0.75;

    const category = pickCategory(rng);
    const storage = pickStorageForCategory(category, rng);
    const needsColdChain =
      storage === 'refrigerated_below_5c' || storage === 'frozen_below_minus18c';

    // Window & age realistic ranges conditioned loosely on category
    let remainingWindowHours;
    let prepAgeHours;
    if (storage === 'hot_held_above_60c') {
      remainingWindowHours = Math.max(0.25, Math.min(8, 0.35 + rng() * 4.4));
      prepAgeHours = Math.max(0.15, Math.min(6, 0.25 + rng() * 3.4));
    } else if (storage === 'refrigerated_below_5c') {
      remainingWindowHours = Math.max(0.35, Math.min(18, 0.5 + rng() * 12));
      prepAgeHours = Math.max(0.2, Math.min(14, 0.4 + rng() * 9));
    } else if (storage === 'frozen_below_minus18c') {
      remainingWindowHours = Math.max(1.0, Math.min(24, 2.0 + rng() * 18));
      prepAgeHours = Math.max(0.5, Math.min(20, 1.0 + rng() * 12));
    } else {
      remainingWindowHours = Math.max(0.5, Math.min(24, 1.0 + rng() * 17));
      prepAgeHours = Math.max(0.3, Math.min(16, 0.5 + rng() * 10));
    }

    const totalServings = Math.round(15 + Math.exp(rng() * Math.log(14)));
    const servingsClamped = Math.min(600, Math.max(12, totalServings));
    const logServings = Math.log1p(servingsClamped);

    const hourOfDay = Math.floor(rng() * 24);
    const angle = (2 * Math.PI * hourOfDay) / 24;
    const hourSin = Math.sin(angle);
    const hourCos = Math.cos(angle);

    let nearestDist = 25;
    let compatibleCount = 0;
    let coldMatch = needsColdChain ? 0 : 1;

    for (const ngo of ngos) {
      if (!ngo.acceptedCategories.has(category)) continue;
      if (hourOfDay < ngo.opStart || hourOfDay > ngo.opEnd) continue;
      const dist = haversineKm(dLat, dLng, ngo.lat, ngo.lng);
      if (dist < nearestDist) nearestDist = dist;
      if (dist <= 8.0) {
        if (!needsColdChain || ngo.hasColdChain) {
          compatibleCount++;
        }
        if (needsColdChain && ngo.hasColdChain) {
          coldMatch = 1;
        }
      }
    }

    // Domain-grounded log-odds model for expiry/uncollected outcome
    const isPeakTraffic =
      (hourOfDay >= 13 && hourOfDay <= 14) ||
      (hourOfDay >= 18 && hourOfDay <= 21) ||
      hourOfDay >= 22 ||
      hourOfDay < 6;
    const catBias =
      category === 'cooked_meals'
        ? 0.55
        : category === 'dairy_chilled'
          ? 0.45
          : category === 'fresh_produce'
            ? 0.25
            : category === 'bakery_pastry'
              ? -0.20
              : -0.90;
    const stoBias =
      storage === 'hot_held_above_60c'
        ? 0.90
        : storage === 'refrigerated_below_5c'
          ? 0.05
          : storage === 'frozen_below_minus18c'
            ? -1.15
            : -0.65;

    const shortWindowBoost = remainingWindowHours < 1.25 ? (1.25 - remainingWindowHours) * 2.1 : 0;
    const oldHotBoost =
      storage === 'hot_held_above_60c' && prepAgeHours > 2.0 ? (prepAgeHours - 2.0) * 1.15 : 0;

    const logit =
      -0.35 +
      -0.78 * Math.min(remainingWindowHours, 10) +
      shortWindowBoost +
      0.42 * Math.min(prepAgeHours, 10) +
      oldHotBoost +
      0.24 * Math.max(0, logServings - 3.6) +
      0.29 * Math.min(nearestDist, 18) +
      -0.32 * Math.min(compatibleCount, 8) +
      (needsColdChain && coldMatch === 0 ? 1.85 : 0) +
      (isPeakTraffic ? 0.55 : -0.15) +
      catBias +
      stoBias +
      randNormal(rng) * 0.45;

    const prob = sigmoid(logit);
    const label = rng() < prob ? 1 : 0;

    const x = new Array(FEATURE_NAMES.length).fill(0);
    x[0] = remainingWindowHours;
    x[1] = prepAgeHours;
    x[2] = logServings;
    x[3] = nearestDist;
    x[4] = compatibleCount;
    x[5] = coldMatch;
    x[6] = hourSin;
    x[7] = hourCos;
    x[8 + CATEGORIES.indexOf(category)] = 1;
    x[13 + STORAGES.indexOf(storage)] = 1;

    rows.push({ x, y: label });
  }

  return rows;
}

function fitScaler(trainRows) {
  const mean = [];
  const std = [];
  for (const idx of CONTINUOUS_INDICES) {
    let s = 0;
    for (const r of trainRows) s += r.x[idx];
    const m = s / trainRows.length;
    let sq = 0;
    for (const r of trainRows) {
      const d = r.x[idx] - m;
      sq += d * d;
    }
    const sd = Math.max(1e-6, Math.sqrt(sq / trainRows.length));
    mean.push(m);
    std.push(sd);
  }
  return { continuousIndices: CONTINUOUS_INDICES, mean, std };
}

function applyScaler(rows, scaler) {
  return rows.map((r) => {
    const out = r.x.slice();
    for (let k = 0; k < scaler.continuousIndices.length; k++) {
      const idx = scaler.continuousIndices[k];
      out[idx] = (out[idx] - scaler.mean[k]) / scaler.std[k];
    }
    return { x: out, y: r.y };
  });
}

function makeMatrix(rows, cols, rng, scale) {
  const m = [];
  for (let i = 0; i < rows; i++) {
    const row = [];
    for (let j = 0; j < cols; j++) {
      row.push(randNormal(rng) * scale);
    }
    m.push(row);
  }
  return m;
}

function forwardSingle(x, w) {
  // x: [17], w1: [32][17], b1: [32], w2: [16][32], b2: [16], w3: [1][16], b3: [1]
  const h1Pre = new Array(32);
  const h1 = new Array(32);
  for (let i = 0; i < 32; i++) {
    let sum = w.b1[i];
    const row = w.w1[i];
    for (let j = 0; j < 17; j++) sum += row[j] * x[j];
    h1Pre[i] = sum;
    h1[i] = sum > 0 ? sum : 0;
  }

  const h2Pre = new Array(16);
  const h2 = new Array(16);
  for (let i = 0; i < 16; i++) {
    let sum = w.b2[i];
    const row = w.w2[i];
    for (let j = 0; j < 32; j++) sum += row[j] * h1[j];
    h2Pre[i] = sum;
    h2[i] = sum > 0 ? sum : 0;
  }

  let z3 = w.b3[0];
  const row3 = w.w3[0];
  for (let j = 0; j < 16; j++) z3 += row3[j] * h2[j];
  const p = sigmoid(z3);
  return { h1Pre, h1, h2Pre, h2, z3, p };
}

function createAdamState(w) {
  const zeroMat = (rows, cols) => Array.from({ length: rows }, () => new Array(cols).fill(0));
  const zeroVec = (n) => new Array(n).fill(0);
  return {
    t: 0,
    m: {
      w1: zeroMat(32, 17), b1: zeroVec(32),
      w2: zeroMat(16, 32), b2: zeroVec(16),
      w3: zeroMat(1, 16), b3: zeroVec(1),
    },
    v: {
      w1: zeroMat(32, 17), b1: zeroVec(32),
      w2: zeroMat(16, 32), b2: zeroVec(16),
      w3: zeroMat(1, 16), b3: zeroVec(1),
    },
  };
}

function evalBceLoss(rows, w) {
  let loss = 0;
  for (const r of rows) {
    const { p } = forwardSingle(r.x, w);
    const pc = Math.min(1 - 1e-7, Math.max(1e-7, p));
    loss -= r.y * Math.log(pc) + (1 - r.y) * Math.log(1 - pc);
  }
  return loss / rows.length;
}

function cloneWeights(w) {
  return {
    w1: w.w1.map((r) => r.slice()),
    b1: w.b1.slice(),
    w2: w.w2.map((r) => r.slice()),
    b2: w.b2.slice(),
    w3: w.w3.map((r) => r.slice()),
    b3: w.b3.slice(),
  };
}

function trainMlp(trainRows, valRows, seed = 99123) {
  const rng = mulberry32(seed);
  const w = {
    w1: makeMatrix(32, 17, rng, Math.sqrt(2 / 17)),
    b1: new Array(32).fill(0),
    w2: makeMatrix(16, 32, rng, Math.sqrt(2 / 32)),
    b2: new Array(16).fill(0),
    w3: makeMatrix(1, 16, rng, Math.sqrt(1 / 16)),
    b3: [0],
  };

  const adam = createAdamState(w);
  const lr = 0.004;
  const weightDecay = 1e-4;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;
  const batchSize = 128;
  const maxEpochs = 45;

  let bestValLoss = Infinity;
  let bestWeights = cloneWeights(w);
  let patience = 0;

  const indices = trainRows.map((_, i) => i);

  for (let epoch = 1; epoch <= maxEpochs; epoch++) {
    // Fisher-Yates shuffle
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }

    for (let start = 0; start < indices.length; start += batchSize) {
      const end = Math.min(indices.length, start + batchSize);
      const bLen = end - start;

      const gw1 = Array.from({ length: 32 }, () => new Array(17).fill(0));
      const gb1 = new Array(32).fill(0);
      const gw2 = Array.from({ length: 16 }, () => new Array(32).fill(0));
      const gb2 = new Array(16).fill(0);
      const gw3 = [new Array(16).fill(0)];
      const gb3 = [0];

      for (let bi = start; bi < end; bi++) {
        const sample = trainRows[indices[bi]];
        const { h1Pre, h1, h2Pre, h2, p } = forwardSingle(sample.x, w);
        const dz3 = p - sample.y;

        gb3[0] += dz3;
        const dh2 = new Array(16).fill(0);
        for (let j = 0; j < 16; j++) {
          gw3[0][j] += dz3 * h2[j];
          dh2[j] = dz3 * w.w3[0][j] * (h2Pre[j] > 0 ? 1 : 0);
        }

        const dh1 = new Array(32).fill(0);
        for (let i = 0; i < 16; i++) {
          const d2 = dh2[i];
          if (d2 === 0) continue;
          gb2[i] += d2;
          for (let j = 0; j < 32; j++) {
            gw2[i][j] += d2 * h1[j];
            dh1[j] += d2 * w.w2[i][j];
          }
        }

        for (let i = 0; i < 32; i++) {
          if (h1Pre[i] <= 0 || dh1[i] === 0) continue;
          const d1 = dh1[i];
          gb1[i] += d1;
          for (let j = 0; j < 17; j++) {
            gw1[i][j] += d1 * sample.x[j];
          }
        }
      }

      adam.t += 1;
      const b1Corr = 1 - Math.pow(beta1, adam.t);
      const b2Corr = 1 - Math.pow(beta2, adam.t);

      const stepMat = (param, grad, mArr, vArr, rows, cols, decay) => {
        for (let i = 0; i < rows; i++) {
          for (let j = 0; j < cols; j++) {
            const g = grad[i][j] / bLen + decay * param[i][j];
            mArr[i][j] = beta1 * mArr[i][j] + (1 - beta1) * g;
            vArr[i][j] = beta2 * vArr[i][j] + (1 - beta2) * g * g;
            const mHat = mArr[i][j] / b1Corr;
            const vHat = vArr[i][j] / b2Corr;
            param[i][j] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
          }
        }
      };

      const stepVec = (param, grad, mArr, vArr, n) => {
        for (let i = 0; i < n; i++) {
          const g = grad[i] / bLen;
          mArr[i] = beta1 * mArr[i] + (1 - beta1) * g;
          vArr[i] = beta2 * vArr[i] + (1 - beta2) * g * g;
          const mHat = mArr[i] / b1Corr;
          const vHat = vArr[i] / b2Corr;
          param[i] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
        }
      };

      stepMat(w.w1, gw1, adam.m.w1, adam.v.w1, 32, 17, weightDecay);
      stepVec(w.b1, gb1, adam.m.b1, adam.v.b1, 32);
      stepMat(w.w2, gw2, adam.m.w2, adam.v.w2, 16, 32, weightDecay);
      stepVec(w.b2, gb2, adam.m.b2, adam.v.b2, 16);
      stepMat(w.w3, gw3, adam.m.w3, adam.v.w3, 1, 16, weightDecay);
      stepVec(w.b3, gb3, adam.m.b3, adam.v.b3, 1);
    }

    const valLoss = evalBceLoss(valRows, w);
    if (valLoss < bestValLoss - 1e-5) {
      bestValLoss = valLoss;
      bestWeights = cloneWeights(w);
      patience = 0;
    } else {
      patience++;
      if (patience >= 7) break;
    }
  }

  return bestWeights;
}

function computeMetrics(testRows, w) {
  const preds = testRows.map((r) => ({ y: r.y, p: forwardSingle(r.x, w).p }));
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let brier = 0;

  for (const { y, p } of preds) {
    const yhat = p >= 0.5 ? 1 : 0;
    if (yhat === 1 && y === 1) tp++;
    else if (yhat === 1 && y === 0) fp++;
    else if (yhat === 0 && y === 0) tn++;
    else fn++;
    brier += (p - y) ** 2;
  }

  const accuracy = (tp + tn) / preds.length;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const brierScore = brier / preds.length;

  // Exact ROC-AUC & PR-AUC over sorted score predictions
  const sorted = preds.slice().sort((a, b) => b.p - a.p);
  const totalPos = preds.filter((d) => d.y === 1).length;
  const totalNeg = preds.length - totalPos;

  let curTp = 0;
  let curFp = 0;
  let prevFpr = 0;
  let prevTpr = 0;
  let rocAuc = 0;
  let prAuc = 0;
  let prevRec = 0;

  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].y === 1) curTp++;
    else curFp++;
    const tpr = totalPos > 0 ? curTp / totalPos : 0;
    const fpr = totalNeg > 0 ? curFp / totalNeg : 0;
    rocAuc += ((fpr - prevFpr) * (tpr + prevTpr)) / 2;
    prevFpr = fpr;
    prevTpr = tpr;

    if (sorted[i].y === 1) {
      const precAtK = curTp / (curTp + curFp);
      const recAtK = tpr;
      prAuc += precAtK * (recAtK - prevRec);
      prevRec = recAtK;
    }
  }

  const round4 = (n) => Math.round(n * 10000) / 10000;
  return {
    rocAuc: round4(rocAuc),
    prAuc: round4(prAuc),
    accuracy: round4(accuracy),
    precision: round4(precision),
    recall: round4(recall),
    f1: round4(f1),
    brierScore: round4(brierScore),
    confusionMatrix: { tp, fp, tn, fn },
  };
}

function roundMatrix(mat) {
  return mat.map((row) => row.map((v) => Math.round(v * 1e6) / 1e6));
}

function roundVec(vec) {
  return vec.map((v) => Math.round(v * 1e6) / 1e6);
}

const rawRows = generateDataset(12000, 20261210);
const trainEnd = Math.floor(rawRows.length * 0.7);
const valEnd = Math.floor(rawRows.length * 0.85);

const rawTrain = rawRows.slice(0, trainEnd);
const rawVal = rawRows.slice(trainEnd, valEnd);
const rawTest = rawRows.slice(valEnd);

const scaler = fitScaler(rawTrain);
const trainScaled = applyScaler(rawTrain, scaler);
const valScaled = applyScaler(rawVal, scaler);
const testScaled = applyScaler(rawTest, scaler);

const weights = trainMlp(trainScaled, valScaled, 99123);
const metrics = computeMetrics(testScaled, weights);
const positiveRate =
  Math.round((rawRows.filter((r) => r.y === 1).length / rawRows.length) * 10000) / 10000;

const artifact = {
  version: '2026.12.1',
  modelType: 'mlp_binary_classifier',
  trainedWith: 'Node.js AdamW baseline (Colab PyTorch GPU equivalent: ml/train_spoilage_risk_colab.ipynb)',
  trainedAt: new Date().toISOString(),
  architecture: [17, 32, 16, 1],
  featureNames: FEATURE_NAMES,
  scaler: {
    continuousIndices: scaler.continuousIndices,
    mean: roundVec(scaler.mean),
    std: roundVec(scaler.std),
  },
  weights: {
    w1: roundMatrix(weights.w1),
    b1: roundVec(weights.b1),
    w2: roundMatrix(weights.w2),
    b2: roundVec(weights.b2),
    w3: roundMatrix(weights.w3),
    b3: roundVec(weights.b3),
  },
  dataset: {
    totalSamples: rawRows.length,
    trainSamples: rawTrain.length,
    valSamples: rawVal.length,
    testSamples: rawTest.length,
    positiveRate,
    region: 'Bengaluru urban hubs (12 donor hubs, 10 NGO hubs)',
  },
  metrics,
};

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, `${JSON.stringify(artifact, null, 2)}\n`, 'utf8');

console.log('Trained ZeroWaste Expiry-Risk MLP ->', path.relative(REPO_ROOT, OUT_PATH));
console.log('Dataset:', JSON.stringify(artifact.dataset));
console.log('Held-out Test Metrics:', JSON.stringify(metrics, null, 2));
