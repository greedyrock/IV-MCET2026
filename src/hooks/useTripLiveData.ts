import {useCallback, useEffect, useRef, useState} from 'react';
import {FALLBACK_WEATHER} from '../data/tripData';
import type {
  StationLiveBoardSnapshot,
  TrainPlatformsSnapshot,
  TrainStatusSnapshot,
  WeatherLocationId,
  WeatherSnapshot,
} from '../types/trip';

const WEATHER_STORAGE_KEY = 'ivmcet26_weather_cache_v1';
const LEGACY_WEATHER_STORAGE_KEY = 'railtour26_weather_cache_v1';
const TRAIN_STORAGE_KEY = 'ivmcet26_train_cache_v1';
const LEGACY_TRAIN_STORAGE_KEY = 'railtour26_train_cache_v1';
const PLATFORMS_STORAGE_KEY = 'ivmcet26_platforms_cache_v1';
const STATION_BOARD_STORAGE_KEY = 'ivmcet26_station_board_cache_v1';

// Client-side reuse windows prevent accidental burst retries across rapid tab switches
const CLIENT_STATUS_REUSE_MS = 60 * 1000;
const CLIENT_PLATFORMS_REUSE_MS = 3 * 60 * 1000;
const CLIENT_STATION_BOARD_REUSE_MS = 60 * 1000;

function readStoredJson<T>(key: string, fallback: T, legacyKey?: string): T {
  try {
    const raw = localStorage.getItem(key) ?? (legacyKey ? localStorage.getItem(legacyKey) : null);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getStationBoardCacheKey(stationCode: string, hours: 2 | 4 | 6 | 8): string {
  return `${stationCode.toUpperCase()}:${hours}`;
}

export function useTripLiveData() {
  const [weatherByLocation, setWeatherByLocation] = useState<
    Record<WeatherLocationId, WeatherSnapshot>
  >(() => readStoredJson(WEATHER_STORAGE_KEY, FALLBACK_WEATHER, LEGACY_WEATHER_STORAGE_KEY));
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [trainStatusMap, setTrainStatusMap] = useState<Record<string, TrainStatusSnapshot>>(() =>
    readStoredJson(TRAIN_STORAGE_KEY, {}, LEGACY_TRAIN_STORAGE_KEY),
  );
  const [loadingTrainMap, setLoadingTrainMap] = useState<Record<string, boolean>>({});

  const [platformsMap, setPlatformsMap] = useState<Record<string, TrainPlatformsSnapshot>>(() =>
    readStoredJson(PLATFORMS_STORAGE_KEY, {}),
  );
  const [loadingPlatformsMap, setLoadingPlatformsMap] = useState<Record<string, boolean>>({});

  const [stationBoardMap, setStationBoardMap] = useState<Record<string, StationLiveBoardSnapshot>>(
    () => readStoredJson(STATION_BOARD_STORAGE_KEY, {}),
  );
  const [loadingStationBoardMap, setLoadingStationBoardMap] = useState<Record<string, boolean>>({});

  // Keep refs of latest maps so stable useCallback fetchers can inspect client cache freshness
  const trainStatusRef = useRef(trainStatusMap);
  trainStatusRef.current = trainStatusMap;
  const platformsRef = useRef(platformsMap);
  platformsRef.current = platformsMap;
  const stationBoardRef = useRef(stationBoardMap);
  stationBoardRef.current = stationBoardMap;

  const refreshWeather = useCallback(async () => {
    setWeatherLoading(true);
    try {
      const res = await fetch('/api/weather');
      if (!res.ok) throw new Error('Weather proxy error');
      const json = (await res.json()) as {
        locations?: Record<WeatherLocationId, WeatherSnapshot>;
      };
      if (json.locations) {
        setWeatherByLocation((prev) => {
          const merged = {...prev, ...json.locations};
          try {
            localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // Ignore quota errors
          }
          return merged;
        });
      }
    } catch {
      // Keep last saved or seasonal fallback silently
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshWeather();
  }, [refreshWeather]);

  // 1. Live Train Status (GET /api/train/:trainNumber -> RailEngine /v1/train/:number/status)
  const fetchTrainStatus = useCallback(async (trainNumber: string, force = false) => {
    const existing = trainStatusRef.current[trainNumber];
    if (
      !force &&
      existing &&
      existing.source !== 'scheduled-fallback' &&
      Date.now() - existing.fetchedAt < CLIENT_STATUS_REUSE_MS
    ) {
      return;
    }

    setLoadingTrainMap((prev) => ({...prev, [trainNumber]: true}));
    try {
      const url = `/api/train/${encodeURIComponent(trainNumber)}${force ? '?force=1' : ''}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Train proxy error');
      const data = (await res.json()) as TrainStatusSnapshot;
      setTrainStatusMap((prev) => {
        const next = {...prev, [trainNumber]: data};
        try {
          localStorage.setItem(TRAIN_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
    } catch {
      setTrainStatusMap((prev) => {
        const cached = prev[trainNumber];
        if (cached) {
          return {
            ...prev,
            [trainNumber]: {
              ...cached,
              stale: true,
              notice: 'Offline or unable to reach proxy. Showing last saved train status.',
            },
          };
        }
        return {
          ...prev,
          [trainNumber]: {
            trainNumber,
            source: 'scheduled-fallback',
            fetchedAt: Date.now(),
            cacheAgeSeconds: 0,
            stale: true,
            delayMinutes: null,
            currentStatus: 'Offline — showing scheduled timetable.',
            events: [],
            upstreamConfigured: false,
            notice: 'Reconnect to cellular data to query live RailEngine running status.',
          },
        };
      });
    } finally {
      setLoadingTrainMap((prev) => ({...prev, [trainNumber]: false}));
    }
  }, []);

  // 2. Train Platform Information (on-demand only: GET /api/train/:trainNumber/platforms)
  const fetchTrainPlatforms = useCallback(async (trainNumber: string, force = false) => {
    const existing = platformsRef.current[trainNumber];
    if (
      !force &&
      existing &&
      existing.source !== 'unavailable' &&
      Date.now() - existing.fetchedAt < CLIENT_PLATFORMS_REUSE_MS
    ) {
      return;
    }

    setLoadingPlatformsMap((prev) => ({...prev, [trainNumber]: true}));
    try {
      const url = `/api/train/${encodeURIComponent(trainNumber)}/platforms${force ? '?force=1' : ''}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Train platforms proxy error');
      const data = (await res.json()) as TrainPlatformsSnapshot;
      setPlatformsMap((prev) => {
        const next = {...prev, [trainNumber]: data};
        try {
          localStorage.setItem(PLATFORMS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
    } catch {
      setPlatformsMap((prev) => {
        const cached = prev[trainNumber];
        if (cached) {
          return {
            ...prev,
            [trainNumber]: {
              ...cached,
              notice: 'Offline or unable to reach proxy. Showing last saved platform hints.',
            },
          };
        }
        return {
          ...prev,
          [trainNumber]: {
            trainNumber,
            trainName: null,
            journeyDate: null,
            envelopeStatus: 'ERROR',
            source: 'unavailable',
            fetchedAt: Date.now(),
            cacheAgeSeconds: 0,
            observedAt: null,
            stations: [],
            upstreamConfigured: false,
            notice: 'Reconnect to cellular data to load RailEngine platform hints.',
          },
        };
      });
    } finally {
      setLoadingPlatformsMap((prev) => ({...prev, [trainNumber]: false}));
    }
  }, []);

  // 3. Live Station Board (on-demand only: GET /api/station/:code/live?hours=2|4|6|8)
  const fetchStationBoard = useCallback(
    async (stationCode: string, hours: 2 | 4 | 6 | 8 = 4, force = false) => {
      const code = stationCode.toUpperCase();
      const cacheKey = getStationBoardCacheKey(code, hours);
      const existing = stationBoardRef.current[cacheKey];

      if (
        !force &&
        existing &&
        existing.source !== 'unavailable' &&
        Date.now() - existing.fetchedAt < CLIENT_STATION_BOARD_REUSE_MS
      ) {
        return;
      }

      setLoadingStationBoardMap((prev) => ({...prev, [cacheKey]: true}));
      try {
        const url = `/api/station/${encodeURIComponent(code)}/live?hours=${hours}${force ? '&force=1' : ''}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Station live board proxy error');
        const data = (await res.json()) as StationLiveBoardSnapshot;
        setStationBoardMap((prev) => {
          const next = {...prev, [cacheKey]: data};
          try {
            localStorage.setItem(STATION_BOARD_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore quota errors
          }
          return next;
        });
      } catch {
        setStationBoardMap((prev) => {
          const cached = prev[cacheKey];
          if (cached) {
            return {
              ...prev,
              [cacheKey]: {
                ...cached,
                notice: 'Offline or unable to reach proxy. Showing last saved station board.',
              },
            };
          }
          return {
            ...prev,
            [cacheKey]: {
              stationCode: code,
              stationName: code,
              hours,
              windowFrom: null,
              windowTo: null,
              count: 0,
              trains: [],
              envelopeStatus: 'ERROR',
              source: 'unavailable',
              fetchedAt: Date.now(),
              cacheAgeSeconds: 0,
              observedAt: null,
              freshness: null,
              upstreamConfigured: false,
              notice: 'Reconnect to cellular data to load the live station departure board.',
            },
          };
        });
      } finally {
        setLoadingStationBoardMap((prev) => ({...prev, [cacheKey]: false}));
      }
    },
    [],
  );

  return {
    weatherByLocation,
    weatherLoading,
    refreshWeather,
    trainStatusMap,
    loadingTrainMap,
    fetchTrainStatus,
    platformsMap,
    loadingPlatformsMap,
    fetchTrainPlatforms,
    stationBoardMap,
    loadingStationBoardMap,
    fetchStationBoard,
  };
}
