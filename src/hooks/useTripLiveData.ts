import {useCallback, useEffect, useState} from 'react';
import {FALLBACK_WEATHER} from '../data/tripData';
import type {TrainStatusSnapshot, WeatherLocationId, WeatherSnapshot} from '../types/trip';

const WEATHER_STORAGE_KEY = 'railtour26_weather_cache_v1';
const TRAIN_STORAGE_KEY = 'railtour26_train_cache_v1';

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useTripLiveData() {
  const [weatherByLocation, setWeatherByLocation] = useState<
    Record<WeatherLocationId, WeatherSnapshot>
  >(() => readStoredJson(WEATHER_STORAGE_KEY, FALLBACK_WEATHER));
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [trainStatusMap, setTrainStatusMap] = useState<Record<string, TrainStatusSnapshot>>(() =>
    readStoredJson(TRAIN_STORAGE_KEY, {}),
  );
  const [loadingTrainMap, setLoadingTrainMap] = useState<Record<string, boolean>>({});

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

  const fetchTrainStatus = useCallback(async (trainNumber: string, force = false) => {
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
        const existing = prev[trainNumber];
        if (existing) {
          return {
            ...prev,
            [trainNumber]: {
              ...existing,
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
            notice: 'Reconnect to cellular data to query live Render TrainTrack running status.',
          },
        };
      });
    } finally {
      setLoadingTrainMap((prev) => ({...prev, [trainNumber]: false}));
    }
  }, []);

  return {
    weatherByLocation,
    weatherLoading,
    refreshWeather,
    trainStatusMap,
    loadingTrainMap,
    fetchTrainStatus,
  };
}
