import 'dotenv/config';
import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const TRAINTRACK_BASE_URL = (process.env.TRAINTRACK_BASE_URL || '').replace(/\/+$/, '');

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

interface TrainStatusSnapshot {
  trainNumber: string;
  source: 'live' | 'cached' | 'scheduled-fallback';
  fetchedAt: number;
  stale: boolean;
  delayMinutes: number | null;
  currentStatus: string;
  events: TrainEvent[];
  upstreamConfigured: boolean;
  notice?: string;
}

const WEATHER_TTL_MS = 30 * 60 * 1000; // 30 minutes shared TTL across all 100 users
const WEATHER_STALE_MS = 6 * 60 * 60 * 1000;
const TRAIN_ACTIVE_TTL_MS = 5 * 60 * 1000; // 5 minutes active window TTL
const TRAIN_STALE_MS = 30 * 60 * 1000;

let weatherCache: {data: Record<string, WeatherSnapshot>; fetchedAt: number} | null = null;
let weatherInFlight: Promise<Record<string, WeatherSnapshot>> | null = null;

const trainCache = new Map<string, TrainStatusSnapshot>();
const trainInFlight = new Map<string, Promise<TrainStatusSnapshot>>();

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

      const elev = typeof entry.elevation === 'number' ? Math.round(entry.elevation) : pt.elevation || 0;
      const tempRaw = Number(entry.current.temperature_2m ?? 20);
      const feelsRaw = Number(entry.current.apparent_temperature ?? tempRaw);
      // If Open-Meteo grid elevation differs markedly from Triund ridge (2850m), apply standard 6.5 C / 1000m lapse rate refinement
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
        minC: Math.round((Number(entry.daily.temperature_2m_min?.[0] ?? tempRaw - 4) + lapseOffset) * 10) / 10,
        maxC: Math.round((Number(entry.daily.temperature_2m_max?.[0] ?? tempRaw + 4) + lapseOffset) * 10) / 10,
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

  // Single-flight coalescing
  if (!weatherInFlight) {
    weatherInFlight = fetchAllWeatherFromOpenMeteo().finally(() => {
      weatherInFlight = null;
    });
  }

  // Stale-while-revalidate: if we have reasonably fresh cache, return immediately while background refresh runs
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

function parseTrainTrackResponse(trainNumber: string, payload: unknown, now: number): TrainStatusSnapshot {
  const events: TrainEvent[] = [];
  let delayMinutes: number | null = null;
  let currentStatus = 'Live running events retrieved from TrainTrack.';

  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    const rawEvents = Array.isArray(obj.events)
      ? obj.events
      : Array.isArray(obj.data)
        ? obj.data
        : Array.isArray(payload)
          ? payload
          : [];

    for (const item of rawEvents) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const station = String(rec.station || rec.station_name || rec.location || 'Station update');
        const status = String(rec.status || rec.event || rec.type || rec.message || 'Update');
        const time = String(rec.time || rec.timestamp || rec.actual_time || '--:--');
        events.push({station, status, time, raw: typeof rec.raw === 'string' ? rec.raw : undefined});
      } else if (typeof item === 'string') {
        events.push({station: 'NTES Event', status: item, time: '--:--'});
      }
    }

    if (typeof obj.delay_minutes === 'number') {
      delayMinutes = obj.delay_minutes;
    } else if (typeof obj.delay === 'number') {
      delayMinutes = obj.delay;
    }
    if (typeof obj.status === 'string') {
      currentStatus = obj.status;
    } else if (events.length > 0) {
      const latest = events[events.length - 1];
      currentStatus = `${latest.status} at ${latest.station} (${latest.time})`;
    }
  }

  return {
    trainNumber,
    source: 'live',
    fetchedAt: now,
    stale: false,
    delayMinutes,
    currentStatus,
    events,
    upstreamConfigured: true,
  };
}

async function fetchTrainFromRender(trainNumber: string): Promise<TrainStatusSnapshot> {
  const now = Date.now();
  if (!TRAINTRACK_BASE_URL) {
    return {
      trainNumber,
      source: 'scheduled-fallback',
      fetchedAt: now,
      stale: false,
      delayMinutes: null,
      currentStatus: 'Showing scheduled timetable. Configure TRAINTRACK_BASE_URL to enable live Render NTES tracking.',
      events: [],
      upstreamConfigured: false,
      notice: 'Set TRAINTRACK_BASE_URL in server environment variables once TrainTrack is deployed on Render.com.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);

  try {
    const url = `${TRAINTRACK_BASE_URL}/train/${encodeURIComponent(trainNumber)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {Accept: 'application/json'},
    });
    if (!res.ok) {
      throw new Error(`TrainTrack HTTP ${res.status}`);
    }
    const json = await res.json();
    const parsed = parseTrainTrackResponse(trainNumber, json, now);
    trainCache.set(trainNumber, parsed);
    return parsed;
  } catch (err) {
    const existing = trainCache.get(trainNumber);
    if (existing && now - existing.fetchedAt < TRAIN_STALE_MS) {
      return {
        ...existing,
        source: 'cached',
        stale: true,
        notice: 'Render TrainTrack service is waking up or unreachable. Showing last cached status.',
      };
    }
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      trainNumber,
      source: 'scheduled-fallback',
      fetchedAt: now,
      stale: true,
      delayMinutes: null,
      currentStatus: isAbort
        ? 'Render free instance is waking up (cold start). Showing scheduled timetable meanwhile.'
        : 'Live TrainTrack upstream unreachable. Showing scheduled timetable.',
      events: [],
      upstreamConfigured: true,
      notice: isAbort
        ? 'Tap Refresh again in 20 to 30 seconds after the Render container finishes booting.'
        : 'Scheduled timings remain fully available offline.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function getTrainStatusCached(
  trainNumber: string,
  forceRefresh: boolean,
): Promise<TrainStatusSnapshot & {cacheAgeSeconds: number}> {
  const now = Date.now();
  const cached = trainCache.get(trainNumber);

  if (cached && !forceRefresh && now - cached.fetchedAt < TRAIN_ACTIVE_TTL_MS) {
    return {
      ...cached,
      source: 'cached',
      stale: false,
      cacheAgeSeconds: Math.round((now - cached.fetchedAt) / 1000),
    };
  }

  // Coalesce concurrent requests across all 100 students into a single Render call
  let inFlight = trainInFlight.get(trainNumber);
  if (!inFlight) {
    inFlight = fetchTrainFromRender(trainNumber).finally(() => {
      trainInFlight.delete(trainNumber);
    });
    trainInFlight.set(trainNumber, inFlight);
  }

  // Stale-while-revalidate when cached data is still within stale window and not forced
  if (cached && !forceRefresh && now - cached.fetchedAt < TRAIN_STALE_MS) {
    return {
      ...cached,
      source: 'cached',
      stale: true,
      cacheAgeSeconds: Math.round((now - cached.fetchedAt) / 1000),
      notice: 'Refreshing live status in background.',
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
    res.json({
      ok: true,
      trainTrackConfigured: Boolean(TRAINTRACK_BASE_URL),
      cachedTrains: trainCache.size,
      weatherCached: Boolean(weatherCache),
      timestamp: Date.now(),
    });
  });

  app.get('/api/weather', async (_req, res) => {
    const payload = await getWeatherCached();
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800');
    res.json(payload);
  });

  app.get('/api/train/:trainNumber', async (req, res) => {
    const trainNumber = String(req.params.trainNumber || '').trim();
    if (!/^\d{5}$/.test(trainNumber)) {
      res.status(400).json({error: 'Invalid 5-digit Indian Railways train number.'});
      return;
    }
    const force = req.query.force === '1';
    const payload = await getTrainStatusCached(trainNumber, force);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json(payload);
  });

  if (IS_PROD) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, {maxAge: '1h'}));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
