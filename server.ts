import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const RAILENGINE_BASE_URL = 'https://railway-engine.apkscope.workers.dev';
const RAILENGINE_API_KEY = (process.env.RAILENGINE_API_KEY || '').trim();

interface WeatherPointConfig {
  id: string;
  name: string;
  lat: number;
  lon: number;
  elevation?: number;
}

const WEATHER_POINTS: WeatherPointConfig[] = [
  {id: 'tvc', name: 'Thiruvananthapuram', lat: 8.4875, lon: 76.9525, elevation: 16},
  {id: 'ers', name: 'Ernakulam', lat: 9.9699, lon: 76.2914, elevation: 8},
  {id: 'agra', name: 'Agra', lat: 27.1751, lon: 78.0421, elevation: 171},
  {id: 'jaisalmer', name: 'Jaisalmer (Sam Dunes)', lat: 26.8286, lon: 70.5422, elevation: 225},
  {id: 'delhi', name: 'New Delhi', lat: 28.6139, lon: 77.209, elevation: 216},
  {id: 'manali', name: 'Manali (Solang)', lat: 32.2432, lon: 77.1892, elevation: 2050},
  {id: 'triund', name: 'Dharamshala (Triund)', lat: 32.2602, lon: 76.3514, elevation: 2850},
  {id: 'goa', name: 'Goa (Calangute)', lat: 15.5439, lon: 73.7553, elevation: 12},
];

interface WeatherSnapshot {
  id: string;
  name: string;
  elevationM: number;
  currentTempC: number;
  feelsLikeC: number;
  weatherCode: number;
  windKmh: number;
  precipProb: number;
  snowfallCm: number;
  minC: number;
  maxC: number;
  precipMaxProb: number;
  snowfallSumCm: number;
  sunrise: string;
  sunset: string;
  fetchedAt: number;
  source: 'live' | 'cached' | 'seasonal-fallback';
}

interface TrainEvent {
  station: string;
  status: string;
  time: string;
  raw?: string;
}

interface StationRef {
  code: string;
  name: string;
}

interface LiveTrainLocation {
  latitude: number;
  longitude: number;
  precision: 'gps' | 'station';
  stationCode?: string;
  stationName?: string;
  observedAt: string | null;
  source?: string;
}

interface TrainFreshness {
  state: 'LIVE' | 'RECENT' | 'STALE';
  observedAt: string | null;
  updatedAt: string | null;
  ageSeconds: number | null;
}

interface TrainRouteProgress {
  completedStops: number | null;
  remainingStops: number | null;
  totalStops: number | null;
  percent: number | null;
}

interface TrainStatusSnapshot {
  trainNumber: string;
  trainName?: string | null;
  journeyDate?: string | null;
  runStatus?: string | null;
  envelopeStatus?: 'SUCCESS' | 'STALE_DATA' | 'ERROR';
  source: 'live' | 'cached' | 'scheduled-fallback';
  fetchedAt: number;
  stale: boolean;
  delayMinutes: number | null;
  speedKmph?: number | null;
  currentStation?: StationRef | null;
  previousStation?: StationRef | null;
  nextStation?: StationRef | null;
  eta?: {
    stationCode: string | null;
    timeIst: string | null;
    rawValue: string | null;
    source: string | null;
  } | null;
  routeProgress?: TrainRouteProgress | null;
  liveLocation?: LiveTrainLocation | null;
  freshness?: TrainFreshness | null;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  exceptions?: string[];
  errorCode?: string | null;
  currentStatus: string;
  events: TrainEvent[];
  upstreamConfigured: boolean;
  notice?: string;
}

interface PlatformAssignment {
  platform: string;
  confidence: string | null;
  feedbackCount: number | null;
}

interface StationPlatformEntry {
  station: StationRef;
  assignments: PlatformAssignment[];
}

interface TrainPlatformsSnapshot {
  trainNumber: string;
  trainName: string | null;
  journeyDate: string | null;
  envelopeStatus: 'SUCCESS' | 'STALE_DATA' | 'ERROR';
  source: 'live' | 'cached' | 'unavailable';
  fetchedAt: number;
  observedAt: string | null;
  stations: StationPlatformEntry[];
  upstreamConfigured: boolean;
  errorCode?: string | null;
  notice?: string;
}

interface StationBoardTrain {
  trainNumber: string;
  trainName: string;
  trainType: string | null;
  origin: StationRef | null;
  destination: StationRef | null;
  arrival: string | null;
  departure: string | null;
  expectedArrivalIst: string | null;
  expectedDepartureIst: string | null;
  platform: string | null;
  liveStatus: 'at-station' | 'upcoming' | 'departed' | 'scheduled' | 'unknown';
  delayMinutes: number | null;
}

interface StationLiveBoardSnapshot {
  stationCode: string;
  stationName: string;
  hours: 2 | 4 | 6 | 8;
  windowFrom: string | null;
  windowTo: string | null;
  count: number;
  trains: StationBoardTrain[];
  envelopeStatus: 'SUCCESS' | 'STALE_DATA' | 'ERROR';
  source: 'live' | 'cached' | 'unavailable';
  fetchedAt: number;
  observedAt: string | null;
  freshness: TrainFreshness | null;
  upstreamConfigured: boolean;
  errorCode?: string | null;
  notice?: string;
}

const WEATHER_TTL_MS = 30 * 60 * 1000;
const WEATHER_STALE_MS = 6 * 60 * 60 * 1000;

// Shared server-side cache TTLs tuned for ~100 concurrent students under RailEngine rate limits:
// Only 3 RailEngine endpoints are ever called: live status, platforms, and live station board.
const TRAIN_STATUS_TTL_MS = 3 * 60 * 1000; // 3 min shared cache for live train status
const TRAIN_STATUS_STALE_MS = 20 * 60 * 1000;
const TRAIN_FORCE_MIN_INTERVAL_MS = 30 * 1000; // Prevent force-refresh spam under 30s
const PLATFORMS_TTL_MS = 10 * 60 * 1000; // 10 min per RailEngine platforms spec
const PLATFORMS_STALE_MS = 60 * 60 * 1000;
const STATION_BOARD_TTL_MS = 3 * 60 * 1000; // 3 min shared cache for station live boards
const STATION_BOARD_STALE_MS = 20 * 60 * 1000;

// Sliding-window server rate guard (max 36 upstream calls / 60s, safely under 60 req/min limit)
const RAILENGINE_MAX_CALLS_PER_MIN = 36;
const railEngineCallTimestamps: number[] = [];

let weatherCache: {data: Record<string, WeatherSnapshot>; fetchedAt: number} | null = null;
let weatherInFlight: Promise<Record<string, WeatherSnapshot>> | null = null;

const trainCache = new Map<string, TrainStatusSnapshot>();
const trainInFlight = new Map<string, Promise<TrainStatusSnapshot>>();
const platformsCache = new Map<string, TrainPlatformsSnapshot>();
const platformsInFlight = new Map<string, Promise<TrainPlatformsSnapshot>>();
const stationBoardCache = new Map<string, StationLiveBoardSnapshot>();
const stationBoardInFlight = new Map<string, Promise<StationLiveBoardSnapshot>>();
let railEngineRateLimitedUntil = 0;

// Pre-seeded coordinates for stops along the 6 IV MCET 2026 rail corridors
// so station-level fallback position resolution uses zero extra RailEngine API quota.
const KNOWN_STATION_COORDS: Record<string, {name: string; lat: number; lng: number}> = {
  TVC: {name: 'Thiruvananthapuram Central', lat: 8.4875, lng: 76.9525},
  VAK: {name: 'Varkala Sivagiri', lat: 8.7379, lng: 76.7163},
  QLN: {name: 'Kollam Jn', lat: 8.8879, lng: 76.5955},
  KYJ: {name: 'Kayamkulam Jn', lat: 9.1795, lng: 76.5067},
  CNGR: {name: 'Chengannur', lat: 9.3183, lng: 76.6152},
  TRVL: {name: 'Tiruvalla', lat: 9.3834, lng: 76.5741},
  KTYM: {name: 'Kottayam', lat: 9.5931, lng: 76.5326},
  ERS: {name: 'Ernakulam Jn', lat: 9.9699, lng: 76.2914},
  ERN: {name: 'Ernakulam Town', lat: 9.9912, lng: 76.2886},
  AWY: {name: 'Aluva', lat: 10.1076, lng: 76.3516},
  TCR: {name: 'Thrissur', lat: 10.5159, lng: 76.2078},
  SRR: {name: 'Shoranur Jn', lat: 10.7611, lng: 76.2712},
  CLT: {name: 'Kozhikode', lat: 11.2468, lng: 75.7804},
  CAN: {name: 'Kannur', lat: 11.8745, lng: 75.3704},
  MAJN: {name: 'Mangaluru Jn', lat: 12.8698, lng: 74.8861},
  UD: {name: 'Udupi', lat: 13.3347, lng: 74.7695},
  MAO: {name: 'Madgaon Jn', lat: 15.2689, lng: 73.9697},
  THVM: {name: 'Thivim', lat: 15.6177, lng: 73.8414},
  RN: {name: 'Ratnagiri', lat: 17.0012, lng: 73.3324},
  PNVL: {name: 'Panvel Jn', lat: 18.9901, lng: 73.1206},
  TNA: {name: 'Thane', lat: 19.186, lng: 72.9759},
  LTT: {name: 'Lokmanya Tilak Terminus', lat: 19.0699, lng: 72.8919},
  KYN: {name: 'Kalyan Jn', lat: 19.2351, lng: 73.1305},
  NK: {name: 'Nashik Road', lat: 19.9478, lng: 73.8419},
  BSL: {name: 'Bhusaval Jn', lat: 21.0468, lng: 75.7873},
  ET: {name: 'Itarsi Jn', lat: 22.6134, lng: 77.7647},
  BPL: {name: 'Bhopal Jn', lat: 23.2687, lng: 77.4126},
  VGLB: {name: 'Virangana Lakshmibai Jhansi Jn', lat: 25.4484, lng: 78.5567},
  JHS: {name: 'Jhansi Jn', lat: 25.4484, lng: 78.5567},
  GWL: {name: 'Gwalior Jn', lat: 26.2144, lng: 78.1844},
  AGC: {name: 'Agra Cantt', lat: 27.1579, lng: 77.9896},
  MTJ: {name: 'Mathura Jn', lat: 27.4744, lng: 77.6746},
  BTE: {name: 'Bharatpur Jn', lat: 27.2305, lng: 77.4899},
  JP: {name: 'Jaipur Jn', lat: 26.9196, lng: 75.7878},
  AII: {name: 'Ajmer Jn', lat: 26.4565, lng: 74.6377},
  JU: {name: 'Jodhpur Jn', lat: 26.2838, lng: 73.0226},
  FL: {name: 'Phalodi Jn', lat: 27.131, lng: 72.368},
  AQG: {name: 'Ashapura Gomat', lat: 26.953, lng: 71.883},
  JSM: {name: 'Jaisalmer', lat: 26.9124, lng: 70.9229},
  DEC: {name: 'Delhi Cantt', lat: 28.5919, lng: 77.1157},
  NZM: {name: 'Hazrat Nizamuddin', lat: 28.5878, lng: 77.2537},
  NDLS: {name: 'New Delhi', lat: 28.6424, lng: 77.2201},
  DLI: {name: 'Delhi Jn', lat: 28.6619, lng: 77.2274},
  SSB: {name: 'Shakurbasti', lat: 28.6853, lng: 77.1292},
  KOTA: {name: 'Kota Jn', lat: 25.2244, lng: 75.8819},
  RTM: {name: 'Ratlam Jn', lat: 23.3342, lng: 75.0487},
  BRC: {name: 'Vadodara Jn', lat: 22.3107, lng: 73.1812},
  ST: {name: 'Surat', lat: 21.2049, lng: 72.8411},
};

function parseRetryAfterMs(headerVal: string | null): number {
  if (!headerVal) return 15_000;
  const secs = Number.parseInt(headerVal, 10);
  if (Number.isFinite(secs) && secs > 0) {
    return Math.min(60_000, Math.max(5_000, secs * 1000));
  }
  return 15_000;
}

const SEASONAL_DEC_FALLBACK: Record<string, Omit<WeatherSnapshot, 'fetchedAt' | 'source'>> = {
  tvc: {
    id: 'tvc',
    name: 'Thiruvananthapuram',
    elevationM: 16,
    currentTempC: 27,
    feelsLikeC: 30,
    weatherCode: 2,
    windKmh: 11,
    precipProb: 15,
    snowfallCm: 0,
    minC: 23,
    maxC: 31,
    precipMaxProb: 20,
    snowfallSumCm: 0,
    sunrise: '06:24',
    sunset: '18:06',
  },
  ers: {
    id: 'ers',
    name: 'Ernakulam',
    elevationM: 8,
    currentTempC: 28,
    feelsLikeC: 31,
    weatherCode: 2,
    windKmh: 10,
    precipProb: 15,
    snowfallCm: 0,
    minC: 24,
    maxC: 32,
    precipMaxProb: 20,
    snowfallSumCm: 0,
    sunrise: '06:30',
    sunset: '18:08',
  },
  agra: {
    id: 'agra',
    name: 'Agra',
    elevationM: 171,
    currentTempC: 15,
    feelsLikeC: 14,
    weatherCode: 45,
    windKmh: 8,
    precipProb: 5,
    snowfallCm: 0,
    minC: 8,
    maxC: 22,
    precipMaxProb: 10,
    snowfallSumCm: 0,
    sunrise: '07:03',
    sunset: '17:27',
  },
  jaisalmer: {
    id: 'jaisalmer',
    name: 'Jaisalmer (Sam Dunes)',
    elevationM: 225,
    currentTempC: 18,
    feelsLikeC: 17,
    weatherCode: 0,
    windKmh: 13,
    precipProb: 0,
    snowfallCm: 0,
    minC: 7,
    maxC: 24,
    precipMaxProb: 5,
    snowfallSumCm: 0,
    sunrise: '07:28',
    sunset: '17:58',
  },
  delhi: {
    id: 'delhi',
    name: 'New Delhi',
    elevationM: 216,
    currentTempC: 14,
    feelsLikeC: 13,
    weatherCode: 45,
    windKmh: 9,
    precipProb: 5,
    snowfallCm: 0,
    minC: 7,
    maxC: 21,
    precipMaxProb: 10,
    snowfallSumCm: 0,
    sunrise: '07:10',
    sunset: '17:29',
  },
  manali: {
    id: 'manali',
    name: 'Manali (Solang)',
    elevationM: 2050,
    currentTempC: 4,
    feelsLikeC: 1,
    weatherCode: 3,
    windKmh: 12,
    precipProb: 30,
    snowfallCm: 0.4,
    minC: -2,
    maxC: 9,
    precipMaxProb: 45,
    snowfallSumCm: 1.5,
    sunrise: '07:19',
    sunset: '17:23',
  },
  triund: {
    id: 'triund',
    name: 'Dharamshala (Triund)',
    elevationM: 2850,
    currentTempC: 2,
    feelsLikeC: -2,
    weatherCode: 3,
    windKmh: 16,
    precipProb: 35,
    snowfallCm: 0.8,
    minC: -3,
    maxC: 7,
    precipMaxProb: 50,
    snowfallSumCm: 2.2,
    sunrise: '07:22',
    sunset: '17:26',
  },
  goa: {
    id: 'goa',
    name: 'Goa (Calangute)',
    elevationM: 12,
    currentTempC: 28,
    feelsLikeC: 30,
    weatherCode: 1,
    windKmh: 14,
    precipProb: 5,
    snowfallCm: 0,
    minC: 21,
    maxC: 32,
    precipMaxProb: 10,
    snowfallSumCm: 0,
    sunrise: '06:58',
    sunset: '18:10',
  },
};

function buildSeasonalFallback(now: number): Record<string, WeatherSnapshot> {
  const out: Record<string, WeatherSnapshot> = {};
  for (const [id, item] of Object.entries(SEASONAL_DEC_FALLBACK)) {
    out[id] = {...item, fetchedAt: now, source: 'seasonal-fallback'};
  }
  return out;
}

function extractHHMM(isoStr: unknown): string {
  if (typeof isoStr !== 'string') return '--:--';
  const match = isoStr.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : isoStr.slice(0, 5);
}

async function fetchAllWeatherFromOpenMeteo(): Promise<Record<string, WeatherSnapshot>> {
  const now = Date.now();
  const lats = WEATHER_POINTS.map((p) => p.lat).join(',');
  const lons = WEATHER_POINTS.map((p) => p.lon).join(',');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
    `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,snowfall` +
    `&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,snowfall_sum` +
    `&timezone=Asia%2FKolkata&forecast_days=2`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {Accept: 'application/json'},
    });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const raw = await res.json();
    const list = Array.isArray(raw) ? raw : [raw];
    const result: Record<string, WeatherSnapshot> = {};

    WEATHER_POINTS.forEach((pt, idx) => {
      const entry = list[idx];
      if (!entry || !entry.current || !entry.daily) {
        result[pt.id] = {
          ...SEASONAL_DEC_FALLBACK[pt.id],
          fetchedAt: now,
          source: 'seasonal-fallback',
        };
        return;
      }

      const elev =
        typeof entry.elevation === 'number' ? Math.round(entry.elevation) : pt.elevation || 0;
      const tempRaw = Number(entry.current.temperature_2m ?? 20);
      const feelsRaw = Number(entry.current.apparent_temperature ?? tempRaw);
      const targetElev = pt.elevation ?? elev;
      const lapseOffset = pt.id === 'triund' && elev < 2400 ? -((targetElev - elev) / 1000) * 6.5 : 0;

      result[pt.id] = {
        id: pt.id,
        name: pt.name,
        elevationM: pt.id === 'triund' ? targetElev : elev,
        currentTempC: Math.round((tempRaw + lapseOffset) * 10) / 10,
        feelsLikeC: Math.round((feelsRaw + lapseOffset) * 10) / 10,
        weatherCode: Number(entry.current.weather_code ?? 0),
        windKmh: Math.round(Number(entry.current.wind_speed_10m ?? 0)),
        precipProb: Number(entry.daily.precipitation_probability_max?.[0] ?? 0),
        snowfallCm: Number(entry.current.snowfall ?? 0),
        minC:
          Math.round((Number(entry.daily.temperature_2m_min?.[0] ?? tempRaw - 4) + lapseOffset) * 10) /
          10,
        maxC:
          Math.round((Number(entry.daily.temperature_2m_max?.[0] ?? tempRaw + 4) + lapseOffset) * 10) /
          10,
        precipMaxProb: Number(entry.daily.precipitation_probability_max?.[0] ?? 0),
        snowfallSumCm: Number(entry.daily.snowfall_sum?.[0] ?? 0),
        sunrise: extractHHMM(entry.daily.sunrise?.[0]),
        sunset: extractHHMM(entry.daily.sunset?.[0]),
        fetchedAt: now,
        source: 'live',
      };
    });

    weatherCache = {data: result, fetchedAt: now};
    return result;
  } catch {
    if (weatherCache && now - weatherCache.fetchedAt < WEATHER_STALE_MS) {
      const staleCopy: Record<string, WeatherSnapshot> = {};
      for (const [k, v] of Object.entries(weatherCache.data)) {
        staleCopy[k] = {...v, source: 'cached'};
      }
      return staleCopy;
    }
    return buildSeasonalFallback(now);
  } finally {
    clearTimeout(timeout);
  }
}

async function getWeatherCached(): Promise<{
  locations: Record<string, WeatherSnapshot>;
  cacheAgeSeconds: number;
}> {
  const now = Date.now();
  if (weatherCache && now - weatherCache.fetchedAt < WEATHER_TTL_MS) {
    const cached: Record<string, WeatherSnapshot> = {};
    for (const [k, v] of Object.entries(weatherCache.data)) {
      cached[k] = {...v, source: 'cached'};
    }
    return {
      locations: cached,
      cacheAgeSeconds: Math.round((now - weatherCache.fetchedAt) / 1000),
    };
  }

  if (!weatherInFlight) {
    weatherInFlight = fetchAllWeatherFromOpenMeteo().finally(() => {
      weatherInFlight = null;
    });
  }

  if (weatherCache && now - weatherCache.fetchedAt < WEATHER_STALE_MS) {
    const stale: Record<string, WeatherSnapshot> = {};
    for (const [k, v] of Object.entries(weatherCache.data)) {
      stale[k] = {...v, source: 'cached'};
    }
    return {
      locations: stale,
      cacheAgeSeconds: Math.round((now - weatherCache.fetchedAt) / 1000),
    };
  }

  const fresh = await weatherInFlight;
  return {locations: fresh, cacheAgeSeconds: 0};
}

function getRailEngineApiKey(): string {
  return (process.env.RAILENGINE_API_KEY || RAILENGINE_API_KEY || '').trim();
}

function formatIsoToIstHHMM(isoStr: unknown): string | null {
  if (typeof isoStr !== 'string' || !isoStr.trim()) return null;
  const parsed = Date.parse(isoStr);
  if (!Number.isNaN(parsed)) {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(parsed));
  }
  const match = isoStr.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : null;
}

function parseStationRef(st: unknown): StationRef | null {
  if (!st || typeof st !== 'object') return null;
  const rec = st as Record<string, unknown>;
  const code = typeof rec.code === 'string' ? rec.code.trim().toUpperCase() : '';
  const name = typeof rec.name === 'string' ? rec.name.trim() : '';
  if (!code && !name) return null;
  return {code: code || name, name: name || code};
}

function formatStationRef(ref: StationRef | null): string | null {
  if (!ref) return null;
  if (ref.name && ref.code && !ref.name.toUpperCase().includes(ref.code.toUpperCase())) {
    return `${ref.name} (${ref.code})`;
  }
  return ref.name || ref.code;
}

function formatRunStatus(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'Live status';
  const normalized = raw.trim().toUpperCase();
  const labels: Record<string, string> = {
    NOT_STARTED: 'Not started yet',
    RUNNING: 'Running',
    IN_TRANSIT: 'In transit',
    ON_TIME: 'Running on time',
    DELAYED: 'Running delayed',
    COMPLETED: 'Journey completed',
    ARRIVED: 'Arrived at destination',
    CANCELLED: 'Cancelled',
    DIVERTED: 'Diverted',
    RESCHEDULED: 'Rescheduled',
  };
  return (
    labels[normalized] ||
    normalized
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/^\w/, (c) => c.toUpperCase())
  );
}

function isValidStatusDateParam(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const todayUtcMs = Date.UTC(
    nowIst.getUTCFullYear(),
    nowIst.getUTCMonth(),
    nowIst.getUTCDate(),
  );
  const targetMs = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(targetMs)) return false;
  const diffDays = Math.round((targetMs - todayUtcMs) / (24 * 60 * 60 * 1000));
  return diffDays >= -1 && diffDays <= 7;
}

function canCallRailEngineUpstream(now: number): {allowed: boolean; retryInSec: number} {
  if (now < railEngineRateLimitedUntil) {
    return {
      allowed: false,
      retryInSec: Math.max(1, Math.ceil((railEngineRateLimitedUntil - now) / 1000)),
    };
  }
  const cutoff = now - 60_000;
  while (railEngineCallTimestamps.length > 0 && railEngineCallTimestamps[0] < cutoff) {
    railEngineCallTimestamps.shift();
  }
  if (railEngineCallTimestamps.length >= RAILENGINE_MAX_CALLS_PER_MIN) {
    const oldest = railEngineCallTimestamps[0];
    return {
      allowed: false,
      retryInSec: Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000)),
    };
  }
  return {allowed: true, retryInSec: 0};
}

function recordRailEngineUpstreamCall(now: number) {
  railEngineCallTimestamps.push(now);
}

function lookupLocalStationCoords(
  codeRaw: string,
): {code: string; name: string; latitude: number; longitude: number} | null {
  const code = codeRaw.trim().toUpperCase();
  const known = KNOWN_STATION_COORDS[code];
  if (!known) return null;
  return {code, name: known.name, latitude: known.lat, longitude: known.lng};
}

function parseFreshnessFromEnvelope(
  data: Record<string, unknown>,
  envelope: Record<string, unknown>,
  fallbackObservedAt: string | null,
): TrainFreshness | null {
  const metaObj =
    envelope.meta && typeof envelope.meta === 'object'
      ? (envelope.meta as Record<string, unknown>)
      : null;
  const freshnessObj =
    data.freshness && typeof data.freshness === 'object'
      ? (data.freshness as Record<string, unknown>)
      : metaObj?.freshness && typeof metaObj.freshness === 'object'
        ? (metaObj.freshness as Record<string, unknown>)
        : null;

  const rawFreshState =
    typeof freshnessObj?.state === 'string' ? freshnessObj.state.toUpperCase() : null;
  if (rawFreshState !== 'LIVE' && rawFreshState !== 'RECENT' && rawFreshState !== 'STALE') {
    return null;
  }
  return {
    state: rawFreshState,
    observedAt:
      typeof freshnessObj?.observedAt === 'string' ? freshnessObj.observedAt : fallbackObservedAt,
    updatedAt: typeof freshnessObj?.updatedAt === 'string' ? freshnessObj.updatedAt : null,
    ageSeconds:
      typeof freshnessObj?.ageSeconds === 'number' && Number.isFinite(freshnessObj.ageSeconds)
        ? freshnessObj.ageSeconds
        : null,
  };
}

async function fetchRailEngineJson(
  pathAndQuery: string,
  apiKey: string,
): Promise<{status: number; json: unknown; retryAfter: string | null}> {
  recordRailEngineUpstreamCall(Date.now());
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${RAILENGINE_BASE_URL}${pathAndQuery}`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
    });
    const json = await res.json().catch(() => null);
    return {status: res.status, json, retryAfter: res.headers.get('retry-after')};
  } finally {
    clearTimeout(timeout);
  }
}

function parseRailEngineStatusResponse(
  trainNumber: string,
  payload: unknown,
  now: number,
): TrainStatusSnapshot {
  if (!payload || typeof payload !== 'object') {
    return {
      trainNumber,
      envelopeStatus: 'ERROR',
      source: 'scheduled-fallback',
      fetchedAt: now,
      stale: true,
      delayMinutes: null,
      liveLocation: null,
      currentStatus: 'RailEngine returned an empty response.',
      events: [],
      upstreamConfigured: true,
      notice: 'Showing scheduled timetable until RailEngine responds with valid status data.',
    };
  }

  const envelope = payload as Record<string, unknown>;
  const envelopeStatusRaw =
    typeof envelope.status === 'string' ? envelope.status.toUpperCase() : '';

  if (envelopeStatusRaw !== 'SUCCESS' && envelopeStatusRaw !== 'STALE_DATA') {
    const errObj =
      envelope.error && typeof envelope.error === 'object'
        ? (envelope.error as Record<string, unknown>)
        : null;
    const errCode = typeof errObj?.code === 'string' ? errObj.code : envelopeStatusRaw || 'ERROR';
    const errMsg =
      typeof errObj?.message === 'string' && errObj.message.trim()
        ? errObj.message.trim()
        : 'No live running data returned by RailEngine.';
    return {
      trainNumber,
      envelopeStatus: 'ERROR',
      errorCode: errCode,
      source: 'scheduled-fallback',
      fetchedAt: now,
      stale: true,
      delayMinutes: null,
      liveLocation: null,
      currentStatus: errMsg,
      events: [],
      upstreamConfigured: true,
      notice:
        errCode === 'TRAIN_NOT_FOUND' || errCode === 'NOT_FOUND'
          ? 'No active run reported for this date (train may not run today). Scheduled timetable remains active.'
          : `RailEngine error (${errCode}). Scheduled timetable remains available offline.`,
    };
  }

  if (!envelope.data || typeof envelope.data !== 'object') {
    return {
      trainNumber,
      envelopeStatus: 'ERROR',
      source: 'scheduled-fallback',
      fetchedAt: now,
      stale: true,
      delayMinutes: null,
      liveLocation: null,
      currentStatus: 'RailEngine reported no status payload for this train.',
      events: [],
      upstreamConfigured: true,
    };
  }

  const isStaleEnvelope = envelopeStatusRaw === 'STALE_DATA';
  const data = envelope.data as Record<string, unknown>;
  const events: TrainEvent[] = [];

  const delayObj =
    data.delay && typeof data.delay === 'object' ? (data.delay as Record<string, unknown>) : null;
  let delayMinutes: number | null = null;
  const rawDelay = delayObj?.minutes ?? data.delayMinutes;
  if (typeof rawDelay === 'number' && Number.isFinite(rawDelay)) {
    delayMinutes = rawDelay;
  }

  const trainName = typeof data.trainName === 'string' ? data.trainName : null;
  const journeyDate = typeof data.journeyDate === 'string' ? data.journeyDate : null;
  const runStatus = typeof data.status === 'string' ? data.status : null;
  const runStatusLabel = formatRunStatus(runStatus);

  const prevRef = parseStationRef(data.previousStation);
  const currRef = parseStationRef(data.currentStation);
  const nextRef = parseStationRef(data.nextStation);
  const destRef = parseStationRef(data.destination);

  const prevSt = formatStationRef(prevRef);
  const currSt = formatStationRef(currRef);
  const nextSt = formatStationRef(nextRef);
  const destSt = formatStationRef(destRef);

  const speedKmph =
    typeof data.speedKmph === 'number' && Number.isFinite(data.speedKmph) ? data.speedKmph : null;

  const etaObj =
    data.eta && typeof data.eta === 'object' ? (data.eta as Record<string, unknown>) : null;
  const etaRawValue = typeof etaObj?.value === 'string' ? etaObj.value : null;
  const etaTimeIst = formatIsoToIstHHMM(etaRawValue);
  const etaSource = typeof etaObj?.source === 'string' ? etaObj.source : null;
  const etaStationCode = typeof etaObj?.stationCode === 'string' ? etaObj.stationCode : null;

  const posObj =
    data.position && typeof data.position === 'object'
      ? (data.position as Record<string, unknown>)
      : null;
  const posObservedAt =
    typeof posObj?.observedAt === 'string'
      ? posObj.observedAt
      : typeof data.observedAt === 'string'
        ? data.observedAt
        : null;
  const observedTimeIst = formatIsoToIstHHMM(posObservedAt);

  const freshness = parseFreshnessFromEnvelope(data, envelope, posObservedAt);

  const rawConfidence =
    typeof data.confidence === 'string' ? data.confidence.toUpperCase() : null;
  const confidence: 'HIGH' | 'MEDIUM' | 'LOW' | null =
    rawConfidence === 'HIGH' || rawConfidence === 'MEDIUM' || rawConfidence === 'LOW'
      ? rawConfidence
      : null;

  const progressObj =
    data.routeProgress && typeof data.routeProgress === 'object'
      ? (data.routeProgress as Record<string, unknown>)
      : null;
  const routeProgress: TrainRouteProgress | null = progressObj
    ? {
        completedStops:
          typeof progressObj.completedStops === 'number' ? progressObj.completedStops : null,
        remainingStops:
          typeof progressObj.remainingStops === 'number' ? progressObj.remainingStops : null,
        totalStops: typeof progressObj.totalStops === 'number' ? progressObj.totalStops : null,
        percent: typeof progressObj.percent === 'number' ? progressObj.percent : null,
      }
    : null;

  const exceptions = Array.isArray(data.exceptions)
    ? data.exceptions.map((e) => String(e)).filter(Boolean)
    : [];

  // Resolve live coordinates with ZERO extra RailEngine API calls:
  // 1) Direct GPS lat/lng from data.position if non-null
  // 2) Otherwise local corridor station lookup table (never calls /v1/station/:code)
  // 3) Otherwise null (honestly report gap)
  let liveLocation: LiveTrainLocation | null = null;
  const posLat =
    typeof posObj?.latitude === 'number' && Number.isFinite(posObj.latitude)
      ? posObj.latitude
      : null;
  const posLng =
    typeof posObj?.longitude === 'number' && Number.isFinite(posObj.longitude)
      ? posObj.longitude
      : null;
  const posStationCode =
    typeof posObj?.stationCode === 'string' && posObj.stationCode.trim()
      ? posObj.stationCode.trim().toUpperCase()
      : currRef?.code || null;

  if (posLat !== null && posLng !== null) {
    liveLocation = {
      latitude: posLat,
      longitude: posLng,
      precision: 'gps',
      stationCode: posStationCode || undefined,
      stationName: currRef?.name,
      observedAt: posObservedAt,
      source: typeof posObj?.source === 'string' ? posObj.source : 'provider',
    };
  } else if (posStationCode) {
    const localStation = lookupLocalStationCoords(posStationCode);
    if (localStation) {
      liveLocation = {
        latitude: localStation.latitude,
        longitude: localStation.longitude,
        precision: 'station',
        stationCode: localStation.code,
        stationName: currRef?.name || localStation.name,
        observedAt: posObservedAt,
        source: 'station-lookup',
      };
    }
  }

  if (prevSt) {
    events.push({station: prevSt, status: 'Previous station passed', time: 'Passed'});
  }
  if (currSt) {
    events.push({
      station: currSt,
      status: runStatusLabel,
      time: observedTimeIst ? `${observedTimeIst} IST` : 'Current',
    });
  }
  if (nextSt) {
    events.push({
      station: nextSt,
      status: etaSource ? `Next stop (${etaSource.toLowerCase()})` : 'Next stop',
      time: etaTimeIst ? `${etaTimeIst} IST` : '--:--',
    });
  }
  if (destSt && destSt !== currSt && destSt !== nextSt) {
    events.push({
      station: destSt,
      status: 'Final destination',
      time:
        routeProgress?.remainingStops !== null && routeProgress?.remainingStops !== undefined
          ? `${routeProgress.remainingStops} stops left`
          : 'Destination',
    });
  }

  const summaryParts: string[] = [
    journeyDate ? `${runStatusLabel} (${journeyDate})` : runStatusLabel,
  ];
  if (currSt) summaryParts.push(`At ${currSt}`);
  if (nextSt) {
    summaryParts.push(etaTimeIst ? `Next: ${nextSt} (${etaTimeIst} IST)` : `Next: ${nextSt}`);
  }
  if (speedKmph !== null && speedKmph > 0) {
    summaryParts.push(`${Math.round(speedKmph)} km/h`);
  }
  const currentStatus = summaryParts.join(' · ');

  const noticeParts: string[] = [];
  if (isStaleEnvelope) {
    noticeParts.push('Older observation (STALE_DATA)');
  }
  if (freshness) {
    const ageLabel = freshness.ageSeconds !== null ? ` (${freshness.ageSeconds}s old)` : '';
    noticeParts.push(`Freshness: ${freshness.state}${ageLabel}`);
  }
  if (confidence) {
    noticeParts.push(`Confidence: ${confidence}`);
  }
  if (
    routeProgress &&
    routeProgress.completedStops !== null &&
    routeProgress.totalStops !== null
  ) {
    const pct = routeProgress.percent !== null ? ` (${routeProgress.percent}%)` : '';
    noticeParts.push(
      `Progress: ${routeProgress.completedStops}/${routeProgress.totalStops} stops${pct}`,
    );
  }
  if (exceptions.length > 0) {
    noticeParts.push(`Alerts: ${exceptions.join(', ')}`);
  }

  return {
    trainNumber,
    trainName,
    journeyDate,
    runStatus,
    envelopeStatus: isStaleEnvelope ? 'STALE_DATA' : 'SUCCESS',
    source: 'live',
    fetchedAt: now,
    stale: isStaleEnvelope || freshness?.state === 'STALE',
    delayMinutes,
    speedKmph,
    currentStation: currRef,
    previousStation: prevRef,
    nextStation: nextRef,
    eta: etaObj
      ? {
          stationCode: etaStationCode,
          timeIst: etaTimeIst,
          rawValue: etaRawValue,
          source: etaSource,
        }
      : null,
    routeProgress,
    liveLocation,
    freshness,
    confidence,
    exceptions,
    errorCode: null,
    currentStatus,
    events,
    upstreamConfigured: true,
    notice: noticeParts.length > 0 ? noticeParts.join(' · ') : undefined,
  };
}

async function fetchTrainFromRailEngine(
  trainNumber: string,
  dateParam: string | null,
): Promise<TrainStatusSnapshot> {
  const now = Date.now();
  const cacheKey = `${trainNumber}:${dateParam || 'today'}`;
  const apiKey = getRailEngineApiKey();

  if (!apiKey) {
    return {
      trainNumber,
      envelopeStatus: 'ERROR',
      errorCode: 'MISSING_API_KEY',
      source: 'scheduled-fallback',
      fetchedAt: now,
      stale: false,
      delayMinutes: null,
      liveLocation: null,
      currentStatus:
        'Showing scheduled timetable. Add RAILENGINE_API_KEY in server secrets to activate live RailEngine tracking.',
      events: [],
      upstreamConfigured: false,
      notice:
        'RailEngine proxy is ready and will cache responses across all students once RAILENGINE_API_KEY is configured.',
    };
  }

  const budget = canCallRailEngineUpstream(now);
  if (!budget.allowed) {
    const existing = trainCache.get(cacheKey);
    if (existing) {
      return {
        ...existing,
        source: 'cached',
        stale: true,
        notice: `Shared rate guard active (${budget.retryInSec}s). Showing cached live status.`,
      };
    }
    return {
      trainNumber,
      envelopeStatus: 'ERROR',
      errorCode: 'RATE_LIMITED',
      source: 'scheduled-fallback',
      fetchedAt: now,
      stale: true,
      delayMinutes: null,
      liveLocation: null,
      currentStatus: `Rate limit cooldown active (${budget.retryInSec}s remaining). Showing scheduled timetable.`,
      events: [],
      upstreamConfigured: true,
      notice: 'RailEngine requests are shared and cached across all users to stay within quota.',
    };
  }

  try {
    const qs = dateParam ? `?date=${encodeURIComponent(dateParam)}` : '';
    const pathAndQuery = `/v1/train/${encodeURIComponent(trainNumber)}/status${qs}`;
    let attempt = await fetchRailEngineJson(pathAndQuery, apiKey);

    if (attempt.status === 503 && canCallRailEngineUpstream(Date.now()).allowed) {
      await new Promise((r) => setTimeout(r, 700));
      attempt = await fetchRailEngineJson(pathAndQuery, apiKey);
    }

    if (attempt.status === 429) {
      railEngineRateLimitedUntil = Date.now() + parseRetryAfterMs(attempt.retryAfter);
      const existing = trainCache.get(cacheKey);
      if (existing) {
        return {
          ...existing,
          source: 'cached',
          stale: true,
          notice: 'RailEngine rate limit reached. Showing last cached status.',
        };
      }
      return {
        trainNumber,
        envelopeStatus: 'ERROR',
        errorCode: 'RATE_LIMITED',
        source: 'scheduled-fallback',
        fetchedAt: now,
        stale: true,
        delayMinutes: null,
        liveLocation: null,
        currentStatus: 'RailEngine rate limit reached (HTTP 429). Backing off automatically.',
        events: [],
        upstreamConfigured: true,
      };
    }

    if (attempt.status === 401) {
      return {
        trainNumber,
        envelopeStatus: 'ERROR',
        errorCode: 'UNAUTHORIZED',
        source: 'scheduled-fallback',
        fetchedAt: now,
        stale: true,
        delayMinutes: null,
        liveLocation: null,
        currentStatus:
          'RailEngine API key was rejected (HTTP 401). Verify RAILENGINE_API_KEY in Secrets.',
        events: [],
        upstreamConfigured: true,
      };
    }

    if (attempt.status === 400 || attempt.status === 404) {
      return parseRailEngineStatusResponse(trainNumber, attempt.json, now);
    }

    if (attempt.status < 200 || attempt.status >= 300) {
      const errObj =
        attempt.json && typeof attempt.json === 'object' && 'error' in attempt.json
          ? ((attempt.json as Record<string, unknown>).error as Record<string, unknown> | null)
          : null;
      const errMsg =
        typeof errObj?.message === 'string' ? errObj.message : `RailEngine HTTP ${attempt.status}`;
      throw new Error(errMsg);
    }

    const parsed = parseRailEngineStatusResponse(trainNumber, attempt.json, now);
    if (parsed.envelopeStatus === 'SUCCESS' || parsed.envelopeStatus === 'STALE_DATA') {
      trainCache.set(cacheKey, parsed);
    }
    return parsed;
  } catch (err) {
    const existing = trainCache.get(cacheKey);
    if (existing && now - existing.fetchedAt < TRAIN_STATUS_STALE_MS) {
      return {
        ...existing,
        source: 'cached',
        stale: true,
        notice: 'RailEngine temporarily unreachable. Showing last cached status.',
      };
    }
    const msg = err instanceof Error ? err.message : 'RailEngine upstream unavailable.';
    return {
      trainNumber,
      envelopeStatus: 'ERROR',
      errorCode: 'UPSTREAM_ERROR',
      source: 'scheduled-fallback',
      fetchedAt: now,
      stale: true,
      delayMinutes: null,
      liveLocation: null,
      currentStatus: `Scheduled timetable active (${msg}).`,
      events: [],
      upstreamConfigured: true,
      notice: 'Scheduled timings remain available offline. Retry once rate limit clears.',
    };
  }
}

async function getTrainStatusCached(
  trainNumber: string,
  dateParam: string | null,
  forceRefresh: boolean,
): Promise<TrainStatusSnapshot & {cacheAgeSeconds: number}> {
  const now = Date.now();
  const cacheKey = `${trainNumber}:${dateParam || 'today'}`;
  const cached = trainCache.get(cacheKey);

  // Even on forceRefresh, protect RailEngine quota if data was fetched < 30s ago
  if (
    cached &&
    ((!forceRefresh && now - cached.fetchedAt < TRAIN_STATUS_TTL_MS) ||
      (forceRefresh && now - cached.fetchedAt < TRAIN_FORCE_MIN_INTERVAL_MS))
  ) {
    return {
      ...cached,
      source: 'cached',
      stale: cached.envelopeStatus === 'STALE_DATA' || cached.freshness?.state === 'STALE',
      cacheAgeSeconds: Math.round((now - cached.fetchedAt) / 1000),
    };
  }

  let inFlight = trainInFlight.get(cacheKey);
  if (!inFlight) {
    inFlight = fetchTrainFromRailEngine(trainNumber, dateParam).finally(() => {
      trainInFlight.delete(cacheKey);
    });
    trainInFlight.set(cacheKey, inFlight);
  }

  if (cached && !forceRefresh && now - cached.fetchedAt < TRAIN_STATUS_STALE_MS) {
    return {
      ...cached,
      source: 'cached',
      stale: true,
      cacheAgeSeconds: Math.round((now - cached.fetchedAt) / 1000),
      notice: 'Refreshing live status via RailEngine in background.',
    };
  }

  const result = await inFlight;
  return {
    ...result,
    cacheAgeSeconds: Math.round((Date.now() - result.fetchedAt) / 1000),
  };
}

/* ============================================================================
   RailEngine Endpoint 2: Train Platform Numbers (GET /v1/train/:number/platforms)
   ============================================================================ */

function parseRailEnginePlatformsResponse(
  trainNumber: string,
  payload: unknown,
  now: number,
): TrainPlatformsSnapshot {
  if (!payload || typeof payload !== 'object') {
    return {
      trainNumber,
      trainName: null,
      journeyDate: null,
      envelopeStatus: 'ERROR',
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      stations: [],
      upstreamConfigured: true,
      notice: 'RailEngine returned an empty platform response.',
    };
  }

  const envelope = payload as Record<string, unknown>;
  const statusRaw = typeof envelope.status === 'string' ? envelope.status.toUpperCase() : '';
  if (statusRaw !== 'SUCCESS' && statusRaw !== 'STALE_DATA') {
    const errObj =
      envelope.error && typeof envelope.error === 'object'
        ? (envelope.error as Record<string, unknown>)
        : null;
    const errCode = typeof errObj?.code === 'string' ? errObj.code : statusRaw || 'ERROR';
    const errMsg =
      typeof errObj?.message === 'string'
        ? errObj.message
        : 'No platform allocation reports available for this train.';
    return {
      trainNumber,
      trainName: null,
      journeyDate: null,
      envelopeStatus: 'ERROR',
      errorCode: errCode,
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      stations: [],
      upstreamConfigured: true,
      notice: errMsg,
    };
  }

  const data =
    envelope.data && typeof envelope.data === 'object'
      ? (envelope.data as Record<string, unknown>)
      : {};
  const rawStations = Array.isArray(data.stations) ? data.stations : [];
  const stations: StationPlatformEntry[] = [];

  for (const item of rawStations) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const stRef = parseStationRef(rec.station);
    if (!stRef) continue;
    const rawAssign = Array.isArray(rec.assignments) ? rec.assignments : [];
    const assignments: PlatformAssignment[] = rawAssign
      .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
      .map((a) => ({
        platform: String(a.platform ?? '').trim(),
        confidence: typeof a.confidence === 'string' ? a.confidence : null,
        feedbackCount: typeof a.feedbackCount === 'number' ? a.feedbackCount : null,
      }))
      .filter((a) => Boolean(a.platform));

    if (assignments.length > 0) {
      stations.push({station: stRef, assignments});
    }
  }

  return {
    trainNumber,
    trainName: typeof data.trainName === 'string' ? data.trainName : null,
    journeyDate: typeof data.journeyDate === 'string' ? data.journeyDate : null,
    envelopeStatus: statusRaw === 'STALE_DATA' ? 'STALE_DATA' : 'SUCCESS',
    source: 'live',
    fetchedAt: now,
    observedAt: typeof data.observedAt === 'string' ? data.observedAt : null,
    stations,
    upstreamConfigured: true,
    notice:
      stations.length === 0
        ? 'No rider platform reports exist for this run yet. Check station display boards.'
        : 'Platform numbers come from rider feedback — always verify on station displays.',
  };
}

async function fetchPlatformsFromRailEngine(
  trainNumber: string,
  dateParam: string | null,
): Promise<TrainPlatformsSnapshot> {
  const now = Date.now();
  const cacheKey = `${trainNumber}:${dateParam || 'today'}`;
  const apiKey = getRailEngineApiKey();

  if (!apiKey) {
    return {
      trainNumber,
      trainName: null,
      journeyDate: null,
      envelopeStatus: 'ERROR',
      errorCode: 'MISSING_API_KEY',
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      stations: [],
      upstreamConfigured: false,
      notice: 'Add RAILENGINE_API_KEY in server secrets to fetch platform numbers.',
    };
  }

  const budget = canCallRailEngineUpstream(now);
  if (!budget.allowed) {
    const existing = platformsCache.get(cacheKey);
    if (existing) {
      return {
        ...existing,
        source: 'cached',
        notice: `Rate limit cooldown (${budget.retryInSec}s). Showing cached platform hints.`,
      };
    }
    return {
      trainNumber,
      trainName: null,
      journeyDate: null,
      envelopeStatus: 'ERROR',
      errorCode: 'RATE_LIMITED',
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      stations: [],
      upstreamConfigured: true,
      notice: `Rate limit cooldown active (${budget.retryInSec}s). Retry shortly.`,
    };
  }

  try {
    const qs = dateParam ? `?date=${encodeURIComponent(dateParam)}` : '';
    const attempt = await fetchRailEngineJson(
      `/v1/train/${encodeURIComponent(trainNumber)}/platforms${qs}`,
      apiKey,
    );

    if (attempt.status === 429) {
      railEngineRateLimitedUntil = Date.now() + parseRetryAfterMs(attempt.retryAfter);
      const existing = platformsCache.get(cacheKey);
      if (existing) return {...existing, source: 'cached'};
      return {
        trainNumber,
        trainName: null,
        journeyDate: null,
        envelopeStatus: 'ERROR',
        errorCode: 'RATE_LIMITED',
        source: 'unavailable',
        fetchedAt: now,
        observedAt: null,
        stations: [],
        upstreamConfigured: true,
        notice: 'RailEngine rate limit reached (HTTP 429). Retry shortly.',
      };
    }

    const parsed = parseRailEnginePlatformsResponse(trainNumber, attempt.json, now);
    if (parsed.envelopeStatus === 'SUCCESS' || parsed.envelopeStatus === 'STALE_DATA') {
      platformsCache.set(cacheKey, parsed);
    }
    return parsed;
  } catch (err) {
    const existing = platformsCache.get(cacheKey);
    if (existing && now - existing.fetchedAt < PLATFORMS_STALE_MS) {
      return {...existing, source: 'cached'};
    }
    return {
      trainNumber,
      trainName: null,
      journeyDate: null,
      envelopeStatus: 'ERROR',
      errorCode: 'UPSTREAM_ERROR',
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      stations: [],
      upstreamConfigured: true,
      notice: err instanceof Error ? err.message : 'Unable to fetch platform hints right now.',
    };
  }
}

async function getTrainPlatformsCached(
  trainNumber: string,
  dateParam: string | null,
  forceRefresh: boolean,
): Promise<TrainPlatformsSnapshot & {cacheAgeSeconds: number}> {
  const now = Date.now();
  const cacheKey = `${trainNumber}:${dateParam || 'today'}`;
  const cached = platformsCache.get(cacheKey);

  if (
    cached &&
    ((!forceRefresh && now - cached.fetchedAt < PLATFORMS_TTL_MS) ||
      (forceRefresh && now - cached.fetchedAt < TRAIN_FORCE_MIN_INTERVAL_MS))
  ) {
    return {
      ...cached,
      source: 'cached',
      cacheAgeSeconds: Math.round((now - cached.fetchedAt) / 1000),
    };
  }

  let inFlight = platformsInFlight.get(cacheKey);
  if (!inFlight) {
    inFlight = fetchPlatformsFromRailEngine(trainNumber, dateParam).finally(() => {
      platformsInFlight.delete(cacheKey);
    });
    platformsInFlight.set(cacheKey, inFlight);
  }

  const result = await inFlight;
  return {
    ...result,
    cacheAgeSeconds: Math.round((Date.now() - result.fetchedAt) / 1000),
  };
}

/* ============================================================================
   RailEngine Endpoint 3: Station Live Board (GET /v1/station/:code/live?hours=4)
   ============================================================================ */

function normalizeLiveBoardStatus(
  raw: unknown,
): 'at-station' | 'upcoming' | 'departed' | 'scheduled' | 'unknown' {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    val === 'at-station' ||
    val === 'upcoming' ||
    val === 'departed' ||
    val === 'scheduled'
  ) {
    return val;
  }
  return 'unknown';
}

function parseRailEngineStationBoardResponse(
  stationCode: string,
  hours: 2 | 4 | 6 | 8,
  payload: unknown,
  now: number,
): StationLiveBoardSnapshot {
  const fallbackName = KNOWN_STATION_COORDS[stationCode]?.name || stationCode;
  if (!payload || typeof payload !== 'object') {
    return {
      stationCode,
      stationName: fallbackName,
      hours,
      windowFrom: null,
      windowTo: null,
      count: 0,
      trains: [],
      envelopeStatus: 'ERROR',
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      freshness: null,
      upstreamConfigured: true,
      notice: 'RailEngine returned an empty station board response.',
    };
  }

  const envelope = payload as Record<string, unknown>;
  const statusRaw = typeof envelope.status === 'string' ? envelope.status.toUpperCase() : '';
  if (statusRaw !== 'SUCCESS' && statusRaw !== 'STALE_DATA') {
    const errObj =
      envelope.error && typeof envelope.error === 'object'
        ? (envelope.error as Record<string, unknown>)
        : null;
    const errCode = typeof errObj?.code === 'string' ? errObj.code : statusRaw || 'ERROR';
    const errMsg =
      typeof errObj?.message === 'string'
        ? errObj.message
        : 'Station live board unavailable right now.';
    return {
      stationCode,
      stationName: fallbackName,
      hours,
      windowFrom: null,
      windowTo: null,
      count: 0,
      trains: [],
      envelopeStatus: 'ERROR',
      errorCode: errCode,
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      freshness: null,
      upstreamConfigured: true,
      notice: errMsg,
    };
  }

  const data =
    envelope.data && typeof envelope.data === 'object'
      ? (envelope.data as Record<string, unknown>)
      : {};
  const stRef = parseStationRef(data.station);
  const winObj =
    data.window && typeof data.window === 'object'
      ? (data.window as Record<string, unknown>)
      : null;
  const observedAt = typeof data.observedAt === 'string' ? data.observedAt : null;
  const freshness = parseFreshnessFromEnvelope(data, envelope, observedAt);

  const rawTrains = Array.isArray(data.trains) ? data.trains : [];
  const trains: StationBoardTrain[] = rawTrains
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t) => ({
      trainNumber: String(t.trainNumber ?? '').trim(),
      trainName: String(t.trainName ?? 'Train').trim(),
      trainType: typeof t.trainType === 'string' ? t.trainType : null,
      origin: parseStationRef(t.origin),
      destination: parseStationRef(t.destination),
      arrival: typeof t.arrival === 'string' ? t.arrival : null,
      departure: typeof t.departure === 'string' ? t.departure : null,
      expectedArrivalIst: formatIsoToIstHHMM(t.expectedArrival),
      expectedDepartureIst: formatIsoToIstHHMM(t.expectedDeparture),
      platform: t.platform !== null && t.platform !== undefined ? String(t.platform) : null,
      liveStatus: normalizeLiveBoardStatus(t.liveStatus),
      delayMinutes:
        typeof t.delayMinutes === 'number' && Number.isFinite(t.delayMinutes)
          ? t.delayMinutes
          : null,
    }))
    .filter((t) => Boolean(t.trainNumber));

  return {
    stationCode: stRef?.code || stationCode,
    stationName: stRef?.name || fallbackName,
    hours,
    windowFrom: typeof winObj?.from === 'string' ? winObj.from : null,
    windowTo: typeof winObj?.to === 'string' ? winObj.to : null,
    count: typeof data.count === 'number' ? data.count : trains.length,
    trains,
    envelopeStatus: statusRaw === 'STALE_DATA' ? 'STALE_DATA' : 'SUCCESS',
    source: 'live',
    fetchedAt: now,
    observedAt,
    freshness,
    upstreamConfigured: true,
    notice:
      statusRaw === 'STALE_DATA'
        ? 'Showing older station board observation (STALE_DATA).'
        : undefined,
  };
}

async function fetchStationBoardFromRailEngine(
  stationCode: string,
  hours: 2 | 4 | 6 | 8,
): Promise<StationLiveBoardSnapshot> {
  const now = Date.now();
  const cacheKey = `${stationCode}:${hours}`;
  const apiKey = getRailEngineApiKey();
  const fallbackName = KNOWN_STATION_COORDS[stationCode]?.name || stationCode;

  if (!apiKey) {
    return {
      stationCode,
      stationName: fallbackName,
      hours,
      windowFrom: null,
      windowTo: null,
      count: 0,
      trains: [],
      envelopeStatus: 'ERROR',
      errorCode: 'MISSING_API_KEY',
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      freshness: null,
      upstreamConfigured: false,
      notice: 'Add RAILENGINE_API_KEY in server secrets to load live station boards.',
    };
  }

  const budget = canCallRailEngineUpstream(now);
  if (!budget.allowed) {
    const existing = stationBoardCache.get(cacheKey);
    if (existing) {
      return {
        ...existing,
        source: 'cached',
        notice: `Rate limit cooldown (${budget.retryInSec}s). Showing cached station board.`,
      };
    }
    return {
      stationCode,
      stationName: fallbackName,
      hours,
      windowFrom: null,
      windowTo: null,
      count: 0,
      trains: [],
      envelopeStatus: 'ERROR',
      errorCode: 'RATE_LIMITED',
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      freshness: null,
      upstreamConfigured: true,
      notice: `Rate limit cooldown active (${budget.retryInSec}s). Retry shortly.`,
    };
  }

  try {
    const attempt = await fetchRailEngineJson(
      `/v1/station/${encodeURIComponent(stationCode)}/live?hours=${hours}`,
      apiKey,
    );

    if (attempt.status === 429) {
      railEngineRateLimitedUntil = Date.now() + parseRetryAfterMs(attempt.retryAfter);
      const existing = stationBoardCache.get(cacheKey);
      if (existing) return {...existing, source: 'cached'};
      return {
        stationCode,
        stationName: fallbackName,
        hours,
        windowFrom: null,
        windowTo: null,
        count: 0,
        trains: [],
        envelopeStatus: 'ERROR',
        errorCode: 'RATE_LIMITED',
        source: 'unavailable',
        fetchedAt: now,
        observedAt: null,
        freshness: null,
        upstreamConfigured: true,
        notice: 'RailEngine rate limit reached (HTTP 429). Retry shortly.',
      };
    }

    const parsed = parseRailEngineStationBoardResponse(stationCode, hours, attempt.json, now);
    if (parsed.envelopeStatus === 'SUCCESS' || parsed.envelopeStatus === 'STALE_DATA') {
      stationBoardCache.set(cacheKey, parsed);
    }
    return parsed;
  } catch (err) {
    const existing = stationBoardCache.get(cacheKey);
    if (existing && now - existing.fetchedAt < STATION_BOARD_STALE_MS) {
      return {...existing, source: 'cached'};
    }
    return {
      stationCode,
      stationName: fallbackName,
      hours,
      windowFrom: null,
      windowTo: null,
      count: 0,
      trains: [],
      envelopeStatus: 'ERROR',
      errorCode: 'UPSTREAM_ERROR',
      source: 'unavailable',
      fetchedAt: now,
      observedAt: null,
      freshness: null,
      upstreamConfigured: true,
      notice: err instanceof Error ? err.message : 'Unable to fetch station board right now.',
    };
  }
}

async function getStationBoardCached(
  stationCode: string,
  hours: 2 | 4 | 6 | 8,
  forceRefresh: boolean,
): Promise<StationLiveBoardSnapshot & {cacheAgeSeconds: number}> {
  const now = Date.now();
  const cacheKey = `${stationCode}:${hours}`;
  const cached = stationBoardCache.get(cacheKey);

  if (
    cached &&
    ((!forceRefresh && now - cached.fetchedAt < STATION_BOARD_TTL_MS) ||
      (forceRefresh && now - cached.fetchedAt < TRAIN_FORCE_MIN_INTERVAL_MS))
  ) {
    return {
      ...cached,
      source: 'cached',
      cacheAgeSeconds: Math.round((now - cached.fetchedAt) / 1000),
    };
  }

  let inFlight = stationBoardInFlight.get(cacheKey);
  if (!inFlight) {
    inFlight = fetchStationBoardFromRailEngine(stationCode, hours).finally(() => {
      stationBoardInFlight.delete(cacheKey);
    });
    stationBoardInFlight.set(cacheKey, inFlight);
  }

  if (cached && !forceRefresh && now - cached.fetchedAt < STATION_BOARD_STALE_MS) {
    return {
      ...cached,
      source: 'cached',
      cacheAgeSeconds: Math.round((now - cached.fetchedAt) / 1000),
      notice: 'Refreshing live station board in background.',
    };
  }

  const result = await inFlight;
  return {
    ...result,
    cacheAgeSeconds: Math.round((Date.now() - result.fetchedAt) / 1000),
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => {
    const budget = canCallRailEngineUpstream(Date.now());
    res.json({
      ok: true,
      railEngineConfigured: Boolean(getRailEngineApiKey()),
      railEngineEndpoints: ['live-status', 'platforms', 'station-board'],
      rateGuardAvailable: budget.allowed,
      cachedTrains: trainCache.size,
      cachedPlatforms: platformsCache.size,
      cachedStationBoards: stationBoardCache.size,
      weatherCached: Boolean(weatherCache),
      timestamp: Date.now(),
    });
  });

  app.get('/api/weather', async (_req, res) => {
    const payload = await getWeatherCached();
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800');
    res.json(payload);
  });

  // 1) Live Train Status (GET /v1/train/:number/status)
  app.get('/api/train/:trainNumber', async (req, res) => {
    const trainNumber = String(req.params.trainNumber || '').trim();
    if (!/^\d{5}$/.test(trainNumber)) {
      res.status(400).json({error: 'Invalid 5-digit Indian Railways train number.'});
      return;
    }
    const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    let dateParam: string | null = null;
    if (rawDate) {
      if (!isValidStatusDateParam(rawDate)) {
        res.status(400).json({
          error: 'Invalid date parameter. Use YYYY-MM-DD within yesterday to +7 days.',
        });
        return;
      }
      dateParam = rawDate;
    }
    const force = req.query.force === '1';
    const payload = await getTrainStatusCached(trainNumber, dateParam, force);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json(payload);
  });

  // 2) Train Platform Numbers (GET /v1/train/:number/platforms)
  app.get('/api/train/:trainNumber/platforms', async (req, res) => {
    const trainNumber = String(req.params.trainNumber || '').trim();
    if (!/^\d{5}$/.test(trainNumber)) {
      res.status(400).json({error: 'Invalid 5-digit Indian Railways train number.'});
      return;
    }
    const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    let dateParam: string | null = null;
    if (rawDate) {
      if (!isValidStatusDateParam(rawDate)) {
        res.status(400).json({
          error: 'Invalid date parameter. Use YYYY-MM-DD within yesterday to +7 days.',
        });
        return;
      }
      dateParam = rawDate;
    }
    const force = req.query.force === '1';
    const payload = await getTrainPlatformsCached(trainNumber, dateParam, force);
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.json(payload);
  });

  // 3) Live Station Board (GET /v1/station/:code/live?hours=2|4|6|8)
  app.get('/api/station/:code/live', async (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{1,8}$/.test(code)) {
      res.status(400).json({error: 'Invalid station code.'});
      return;
    }
    const rawHours = Number.parseInt(String(req.query.hours ?? '4'), 10);
    const hours: 2 | 4 | 6 | 8 =
      rawHours === 2 || rawHours === 4 || rawHours === 6 || rawHours === 8 ? rawHours : 4;
    const force = req.query.force === '1';
    const payload = await getStationBoardCached(code, hours, force);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json(payload);
  });

  const httpServer = http.createServer(app);

  if (IS_PROD) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, {maxAge: '1h'}));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
