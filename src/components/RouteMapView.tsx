import {
  Compass,
  Crosshair,
  ExternalLink,
  EyeOff,
  Hotel,
  Layers,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Route,
  TrainFront,
  X,
} from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {HOTELS, ROAD_SEGMENTS, TRAIN_LEGS, TRIP_DAYS} from '../data/tripData';
import type {TrainStatusSnapshot, WeatherLocationId, WeatherSnapshot} from '../types/trip';
import {describeWeatherCode, formatRelativeAge} from '../utils/tripUtils';
import {M3Button} from './M3Button';

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

export type RouteDisplayMode = 'current-train' | 'selected-trip' | 'none' | 'all';

export type SelectedTripTarget =
  | {kind: 'train'; trainNumber: string}
  | {kind: 'day'; dayNumber: number};

interface RouteMapViewProps {
  isDark: boolean;
  isTrainJourney: boolean;
  activeTrainNumber: string | null;
  currentTrainNumber: string;
  routeMode: RouteDisplayMode;
  onRouteModeChange: (mode: RouteDisplayMode) => void;
  selectedTarget: SelectedTripTarget;
  onSelectTarget: (target: SelectedTripTarget) => void;
  focusCoords: [number, number] | null;
  focusLabel: string | null;
  weatherByLocation: Record<WeatherLocationId, WeatherSnapshot>;
  trainStatusMap: Record<string, TrainStatusSnapshot>;
  loadingTrainMap: Record<string, boolean>;
  onFetchTrainStatus: (trainNumber: string, force?: boolean) => void | Promise<void>;
  onOpenTrain: (trainNumber: string) => void;
  onOpenHotel: (hotelId: string) => void;
}

type BasemapVariant = 'default' | 'alt';

interface SelectedPin {
  kind: 'station' | 'hotel' | 'live-train';
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  coords: [number, number];
  trainNumber?: string;
  hotelId?: string;
  mapsUrl?: string;
  weatherLocationId?: WeatherLocationId;
  metaBadge?: string;
}

interface StationPoint {
  code: string;
  name: string;
  coords: [number, number];
  trains: string[];
  weatherLocationId?: WeatherLocationId;
}

const STATION_WEATHER_MAP: Record<string, WeatherLocationId> = {
  TVC: 'tvc',
  ERS: 'ers',
  AGC: 'agra',
  MTJ: 'agra',
  JU: 'jaisalmer',
  JSM: 'jaisalmer',
  DEC: 'delhi',
  NZM: 'delhi',
  MAO: 'goa',
};

const ROUTE_MODES: {id: RouteDisplayMode; label: string}[] = [
  {id: 'current-train', label: 'Current Train'},
  {id: 'selected-trip', label: 'Selected Trip'},
  {id: 'none', label: 'Hide Routes'},
  {id: 'all', label: 'All Routes'},
];

export function RouteMapView({
  isDark,
  isTrainJourney,
  activeTrainNumber,
  currentTrainNumber,
  routeMode,
  onRouteModeChange,
  selectedTarget,
  onSelectTarget,
  focusCoords,
  focusLabel,
  weatherByLocation,
  trainStatusMap,
  loadingTrainMap,
  onFetchTrainStatus,
  onOpenTrain,
  onOpenHotel,
}: RouteMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const liveMarkerRef = useRef<maplibregl.Marker | null>(null);
  const lastAutoFetchedTrainRef = useRef<string | null>(null);

  const [basemapVariant, setBasemapVariant] = useState<BasemapVariant>('default');
  const [showStations, setShowStations] = useState(true);
  const [showHotels, setShowHotels] = useState(true);
  const [manualLiveTrack, setManualLiveTrack] = useState(false);
  const [selectedPin, setSelectedPin] = useState<SelectedPin | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // Live train tracking activates automatically during scheduled train journeys,
  // or when the user enables live train tracking manually on the map.
  const liveTrackingActive = isTrainJourney || manualLiveTrack;
  const trackedTrainNumber =
    isTrainJourney && activeTrainNumber
      ? activeTrainNumber
      : routeMode === 'selected-trip' && selectedTarget.kind === 'train'
        ? selectedTarget.trainNumber
        : currentTrainNumber;

  const trackedLeg = useMemo(
    () => TRAIN_LEGS.find((t) => t.trainNumber === trackedTrainNumber) || TRAIN_LEGS[0],
    [trackedTrainNumber],
  );
  const trackedStatus = trainStatusMap[trackedTrainNumber];
  const trackedLoading = Boolean(loadingTrainMap[trackedTrainNumber]);
  const liveLocation = liveTrackingActive ? trackedStatus?.liveLocation ?? null : null;

  // Auto-fetch & poll live train location every 3 minutes (matching server cache TTL) when active
  useEffect(() => {
    if (!liveTrackingActive) {
      lastAutoFetchedTrainRef.current = null;
      return;
    }

    if (lastAutoFetchedTrainRef.current !== trackedTrainNumber) {
      lastAutoFetchedTrainRef.current = trackedTrainNumber;
      void onFetchTrainStatus(trackedTrainNumber, false);
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void onFetchTrainStatus(trackedTrainNumber, false);
      }
    }, 180_000);

    return () => window.clearInterval(timer);
  }, [liveTrackingActive, trackedTrainNumber, onFetchTrainStatus]);

  // Sync OpenFreeMap vector basemap style cleanly with Light/Dark M3 theme
  const basemapStyleName = isDark
    ? basemapVariant === 'default'
      ? 'dark'
      : 'fiord'
    : basemapVariant === 'default'
      ? 'positron'
      : 'liberty';

  const uniqueStations = useMemo<StationPoint[]>(() => {
    const map = new Map<string, StationPoint>();
    for (const leg of TRAIN_LEGS) {
      const endpoints = [
        {
          code: leg.originCode,
          name: leg.originName,
          coords: leg.stops[0].coords,
        },
        {
          code: leg.destinationCode,
          name: leg.destinationName,
          coords: leg.stops[leg.stops.length - 1].coords,
        },
      ];
      for (const st of endpoints) {
        const existing = map.get(st.code);
        if (existing) {
          if (!existing.trains.includes(leg.trainNumber)) {
            existing.trains.push(leg.trainNumber);
          }
        } else {
          map.set(st.code, {
            code: st.code,
            name: st.name,
            coords: st.coords,
            trains: [leg.trainNumber],
            weatherLocationId: STATION_WEATHER_MAP[st.code],
          });
        }
      }
    }
    return Array.from(map.values());
  }, []);

  // Compute exactly which rail legs and road segments should be visible for the chosen routeMode
  const activeRouteSpec = useMemo(() => {
    if (routeMode === 'none') {
      return {
        railNumbers: [] as string[],
        roadIds: [] as string[],
        highlightTrain: null as string | null,
        summary: 'All route lines hidden — showing station and stay markers only.',
      };
    }

    if (routeMode === 'current-train') {
      const leg = TRAIN_LEGS.find((t) => t.trainNumber === currentTrainNumber) || TRAIN_LEGS[0];
      return {
        railNumbers: [leg.trainNumber],
        roadIds: [] as string[],
        highlightTrain: leg.trainNumber,
        summary: `Showing only current train ${leg.trainNumber} (${leg.originCode} -> ${leg.destinationCode}).`,
      };
    }

    if (routeMode === 'selected-trip') {
      if (selectedTarget.kind === 'train') {
        const leg =
          TRAIN_LEGS.find((t) => t.trainNumber === selectedTarget.trainNumber) || TRAIN_LEGS[0];
        return {
          railNumbers: [leg.trainNumber],
          roadIds: [] as string[],
          highlightTrain: leg.trainNumber,
          summary: `Showing selected train ${leg.trainNumber} · ${leg.name} (${leg.originCode} -> ${leg.destinationCode}).`,
        };
      }
      const day = TRIP_DAYS.find((d) => d.dayNumber === selectedTarget.dayNumber) || TRIP_DAYS[0];
      const dayRoadIds = ROAD_SEGMENTS.filter((seg) =>
        seg.dayNumbers.includes(day.dayNumber),
      ).map((seg) => seg.id);
      const countText =
        day.trainNumbers.length > 0 || dayRoadIds.length > 0
          ? `${day.trainNumbers.length} rail leg${day.trainNumbers.length === 1 ? '' : 's'} and ${dayRoadIds.length} road transfer${dayRoadIds.length === 1 ? '' : 's'}`
          : 'local sightseeing stay (no intercity route line)';
      return {
        railNumbers: day.trainNumbers,
        roadIds: dayRoadIds,
        highlightTrain: day.trainNumbers[0] ?? null,
        summary: `Day ${day.dayNumber} (${day.chapter}): ${countText}.`,
      };
    }

    return {
      railNumbers: TRAIN_LEGS.map((t) => t.trainNumber),
      roadIds: ROAD_SEGMENTS.map((s) => s.id),
      highlightTrain:
        selectedTarget.kind === 'train' ? selectedTarget.trainNumber : null,
      summary: 'Showing the complete 16-day closed loop across all 6 trains and 5 highway drives.',
    };
  }, [routeMode, currentTrainNumber, selectedTarget]);

  const addGeoJsonLayers = useCallback(
    (map: maplibregl.Map) => {
      const railFeatures = TRAIN_LEGS.map((leg) => ({
        type: 'Feature' as const,
        properties: {
          trainNumber: leg.trainNumber,
          name: leg.name,
        },
        geometry: {
          type: 'LineString' as const,
          coordinates: leg.routeCoords,
        },
      }));

      const roadFeatures = ROAD_SEGMENTS.map((seg) => ({
        type: 'Feature' as const,
        properties: {
          id: seg.id,
          label: seg.label,
        },
        geometry: {
          type: 'LineString' as const,
          coordinates: seg.coords,
        },
      }));

      const railColor = isDark ? '#F7B854' : '#B45309';
      const railActiveColor = isDark ? '#FFE0A3' : '#8A4F00';
      const roadColor = isDark ? '#5FD6CA' : '#006A63';

      if (!map.getSource('rail-routes')) {
        map.addSource('rail-routes', {
          type: 'geojson',
          data: {type: 'FeatureCollection', features: railFeatures},
        });
      }

      if (!map.getSource('road-routes')) {
        map.addSource('road-routes', {
          type: 'geojson',
          data: {type: 'FeatureCollection', features: roadFeatures},
        });
      }

      if (!map.getLayer('road-lines')) {
        map.addLayer({
          id: 'road-lines',
          type: 'line',
          source: 'road-routes',
          layout: {'line-join': 'round', 'line-cap': 'round'},
          paint: {
            'line-color': roadColor,
            'line-width': 3.2,
            'line-dasharray': [2.2, 1.8],
            'line-opacity': 0.92,
          },
        });
      }

      if (!map.getLayer('rail-lines-glow')) {
        map.addLayer({
          id: 'rail-lines-glow',
          type: 'line',
          source: 'rail-routes',
          layout: {'line-join': 'round', 'line-cap': 'round'},
          paint: {
            'line-color': railColor,
            'line-width': 8,
            'line-opacity': isDark ? 0.2 : 0.16,
          },
        });
      }

      if (!map.getLayer('rail-lines')) {
        map.addLayer({
          id: 'rail-lines',
          type: 'line',
          source: 'rail-routes',
          layout: {'line-join': 'round', 'line-cap': 'round'},
          paint: {
            'line-color': railColor,
            'line-width': 3.4,
            'line-opacity': 0.94,
          },
        });
      }

      if (!map.getLayer('rail-lines-active')) {
        map.addLayer({
          id: 'rail-lines-active',
          type: 'line',
          source: 'rail-routes',
          layout: {'line-join': 'round', 'line-cap': 'round'},
          filter: ['==', ['get', 'trainNumber'], ''],
          paint: {
            'line-color': railActiveColor,
            'line-width': 4.8,
            'line-opacity': 1,
          },
        });
      }
    },
    [isDark],
  );

  // Initialize MapLibre GL map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const styleUrl = `https://tiles.openfreemap.org/styles/${basemapStyleName}`;
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: styleUrl,
      center: [75.8, 21.5],
      zoom: 4.15,
      minZoom: 3.4,
      maxZoom: 16,
      attributionControl: {compact: true},
    });

    map.addControl(new maplibregl.NavigationControl({showCompass: true}), 'top-right');

    const handleLoad = () => {
      addGeoJsonLayers(map);
      setMapReady(true);
    };

    map.on('load', handleLoad);
    map.on('style.load', () => {
      addGeoJsonLayers(map);
    });

    mapRef.current = map;

    return () => {
      liveMarkerRef.current?.remove();
      liveMarkerRef.current = null;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [basemapStyleName, addGeoJsonLayers]);

  // Synchronize route line filters & visibility cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const showRail = activeRouteSpec.railNumbers.length > 0;
    const showRoad = activeRouteSpec.roadIds.length > 0;

    if (map.getLayer('rail-lines')) {
      map.setLayoutProperty('rail-lines', 'visibility', showRail ? 'visible' : 'none');
      map.setLayoutProperty('rail-lines-glow', 'visibility', showRail ? 'visible' : 'none');
      map.setLayoutProperty('rail-lines-active', 'visibility', showRail ? 'visible' : 'none');

      if (showRail) {
        const railFilter: maplibregl.FilterSpecification = [
          'in',
          ['get', 'trainNumber'],
          ['literal', activeRouteSpec.railNumbers],
        ];
        map.setFilter('rail-lines', railFilter);
        map.setFilter('rail-lines-glow', railFilter);
        map.setFilter('rail-lines-active', [
          '==',
          ['get', 'trainNumber'],
          activeRouteSpec.highlightTrain || '',
        ]);
      }
    }

    if (map.getLayer('road-lines')) {
      map.setLayoutProperty('road-lines', 'visibility', showRoad ? 'visible' : 'none');
      if (showRoad) {
        map.setFilter('road-lines', [
          'in',
          ['get', 'id'],
          ['literal', activeRouteSpec.roadIds],
        ]);
      }
    }
  }, [activeRouteSpec, mapReady]);

  // Render interactive solid M3 station & hotel markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (showStations) {
      uniqueStations.forEach((st) => {
        const isHighlighted = st.trains.some((t) => activeRouteSpec.railNumbers.includes(t));
        const el = document.createElement('button');
        el.type = 'button';
        el.ariaLabel = `${st.name} Railway Station (${st.code})`;
        el.className = isHighlighted
          ? 'px-2.5 py-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] font-mono-tabular text-[11px] font-bold shadow-md hover:scale-105 transition-transform cursor-pointer border-2 border-[var(--md-surface)]'
          : 'px-2 py-0.5 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface)] font-mono-tabular text-[11px] font-semibold shadow-sm hover:bg-[var(--md-primary-container)] hover:text-[var(--md-on-primary-container)] transition-colors cursor-pointer border border-[var(--md-outline-variant)]';
        el.textContent = st.code;

        el.addEventListener('click', () => {
          setSelectedPin({
            kind: 'station',
            id: st.code,
            title: `${st.name} (${st.code})`,
            subtitle: `Trains: ${st.trains.join(' · ')}`,
            detail: 'Scheduled boarding or deboarding junction on the 16-day IV MCET 2026 circuit.',
            coords: st.coords,
            trainNumber: st.trains[0],
            mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${st.name} Railway Station`,
            )}`,
            weatherLocationId: st.weatherLocationId,
          });
          map.flyTo({center: st.coords, zoom: 7.4, duration: 850});
        });

        const marker = new maplibregl.Marker({element: el}).setLngLat(st.coords).addTo(map);
        markersRef.current.push(marker);
      });
    }

    if (showHotels) {
      HOTELS.forEach((hotel) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.ariaLabel = `${hotel.name}, ${hotel.city}`;
        el.className =
          'w-4 h-4 rounded-full bg-[var(--md-secondary)] border-2 border-[var(--md-surface)] shadow-md hover:scale-125 transition-transform cursor-pointer';

        el.addEventListener('click', () => {
          setSelectedPin({
            kind: 'hotel',
            id: hotel.id,
            title: hotel.name,
            subtitle: `${hotel.city} · ${hotel.dates}`,
            detail: `${hotel.stayType} (${hotel.sharingBasis}). ${hotel.neighborhood}.`,
            coords: hotel.coords,
            hotelId: hotel.id,
            mapsUrl: hotel.mapsUrl,
            weatherLocationId: hotel.weatherLocationId,
          });
          map.flyTo({center: hotel.coords, zoom: 11, duration: 850});
        });

        const marker = new maplibregl.Marker({element: el}).setLngLat(hotel.coords).addTo(map);
        markersRef.current.push(marker);
      });
    }
  }, [showStations, showHotels, activeRouteSpec.railNumbers, mapReady, uniqueStations]);

  // Render Live Train Location Beacon on MapLibre whenever real GPS or station coords exist
  useEffect(() => {
    const map = mapRef.current;
    liveMarkerRef.current?.remove();
    liveMarkerRef.current = null;

    if (!map || !mapReady || !liveTrackingActive || !liveLocation) return;

    const coords: [number, number] = [liveLocation.longitude, liveLocation.latitude];
    const wrapper = document.createElement('button');
    wrapper.type = 'button';
    wrapper.ariaLabel = `Live position of train ${trackedTrainNumber} ${trackedLeg.name}`;
    wrapper.className = 'relative flex items-center justify-center cursor-pointer group focus:outline-none';

    const pulseRing = document.createElement('span');
    pulseRing.className =
      'm3-live-train-pulse absolute w-10 h-10 rounded-full bg-[var(--md-tertiary)] pointer-events-none';
    wrapper.appendChild(pulseRing);

    const badge = document.createElement('span');
    badge.className =
      'relative z-10 px-3 py-1.5 rounded-full bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] border-2 border-[var(--md-surface)] font-mono-tabular text-[11px] font-bold shadow-lg flex items-center gap-1.5 whitespace-nowrap group-hover:scale-105 transition-transform';

    const dot = document.createElement('span');
    dot.className = 'w-2 h-2 rounded-full bg-current shrink-0';
    badge.appendChild(dot);

    const text = document.createElement('span');
    const speedPart =
      trackedStatus?.speedKmph && trackedStatus.speedKmph > 0
        ? ` · ${Math.round(trackedStatus.speedKmph)} km/h`
        : '';
    const stPart = liveLocation.stationCode ? ` · ${liveLocation.stationCode}` : '';
    text.textContent = `${trackedTrainNumber}${speedPart || stPart}`;
    badge.appendChild(text);

    wrapper.appendChild(badge);

    wrapper.addEventListener('click', () => {
      const precisionLabel =
        liveLocation.precision === 'gps'
          ? 'Live GPS Coordinates'
          : `Last Reported Station (${liveLocation.stationCode || 'Station'})`;
      const freshnessLabel = trackedStatus?.freshness?.state
        ? `${trackedStatus.freshness.state}${trackedStatus.confidence ? ` · ${trackedStatus.confidence} confidence` : ''}`
        : undefined;
      setSelectedPin({
        kind: 'live-train',
        id: `live-${trackedTrainNumber}`,
        title: `Train ${trackedTrainNumber} · ${trackedStatus?.trainName || trackedLeg.name}`,
        subtitle: precisionLabel,
        detail: trackedStatus?.currentStatus || 'Live status retrieved from RailEngine.',
        coords,
        trainNumber: trackedTrainNumber,
        metaBadge: freshnessLabel,
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${liveLocation.latitude},${liveLocation.longitude}`,
      });
      map.flyTo({center: coords, zoom: 8.6, duration: 850});
    });

    const marker = new maplibregl.Marker({element: wrapper, anchor: 'center'})
      .setLngLat(coords)
      .addTo(map);
    liveMarkerRef.current = marker;

    return () => {
      marker.remove();
      if (liveMarkerRef.current === marker) {
        liveMarkerRef.current = null;
      }
    };
  }, [mapReady, liveTrackingActive, liveLocation, trackedTrainNumber, trackedLeg.name, trackedStatus]);

  // Fit bounds automatically when focusing a specific route or external coords
  const fitCoordsList = useCallback((coordsList: [number, number][]) => {
    const map = mapRef.current;
    if (!map || coordsList.length === 0) return;
    if (coordsList.length === 1) {
      map.flyTo({center: coordsList[0], zoom: 9, duration: 850});
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    coordsList.forEach((c) => bounds.extend(c));
    map.fitBounds(bounds, {padding: 68, duration: 850, maxZoom: 10.5});
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (routeMode === 'current-train' || routeMode === 'selected-trip') {
      const coords: [number, number][] = [];
      for (const num of activeRouteSpec.railNumbers) {
        const leg = TRAIN_LEGS.find((t) => t.trainNumber === num);
        if (leg) coords.push(...leg.routeCoords);
      }
      for (const roadId of activeRouteSpec.roadIds) {
        const seg = ROAD_SEGMENTS.find((s) => s.id === roadId);
        if (seg) coords.push(...seg.coords);
      }
      if (coords.length > 0) {
        fitCoordsList(coords);
        return;
      }
    }

    if (focusCoords) {
      map.flyTo({center: focusCoords, zoom: 8.5, duration: 850});
    }
  }, [routeMode, activeRouteSpec, focusCoords, mapReady, fitCoordsList]);

  const handleCenterOnLiveTrain = () => {
    if (!liveLocation || !mapRef.current) return;
    mapRef.current.flyTo({
      center: [liveLocation.longitude, liveLocation.latitude],
      zoom: 8.8,
      duration: 850,
    });
  };

  const handleSelectTrainInInspector = (trainNumber: string) => {
    const leg = TRAIN_LEGS.find((t) => t.trainNumber === trainNumber);
    if (!leg) return;
    onSelectTarget({kind: 'train', trainNumber});
    onRouteModeChange('selected-trip');
    setSelectedPin({
      kind: 'station',
      id: leg.trainNumber,
      title: `${leg.trainNumber} · ${leg.name}`,
      subtitle: `${leg.originCode} ${leg.departureTime} -> ${leg.destinationCode} ${leg.arrivalTime} (${leg.durationLabel})`,
      detail: leg.haltWarning || leg.connectionNote || `${leg.originName} to ${leg.destinationName}.`,
      coords: leg.stops[0].coords,
      trainNumber: leg.trainNumber,
      weatherLocationId: STATION_WEATHER_MAP[leg.destinationCode],
    });
  };

  const handleSelectDayInInspector = (dayNumber: number) => {
    const day = TRIP_DAYS.find((d) => d.dayNumber === dayNumber);
    if (!day) return;
    onSelectTarget({kind: 'day', dayNumber});
    onRouteModeChange('selected-trip');

    if (day.hotelId) {
      const hotel = HOTELS.find((h) => h.id === day.hotelId);
      if (hotel) {
        setSelectedPin({
          kind: 'hotel',
          id: hotel.id,
          title: `Day ${day.dayNumber} · ${hotel.name}`,
          subtitle: `${day.chapter} · ${day.shortDate}`,
          detail: day.headline,
          coords: hotel.coords,
          hotelId: hotel.id,
          mapsUrl: hotel.mapsUrl,
          weatherLocationId: day.weatherLocationId,
        });
        if (day.trainNumbers.length === 0) {
          mapRef.current?.flyTo({center: hotel.coords, zoom: 10.5, duration: 850});
        }
        return;
      }
    }
    setSelectedPin(null);
  };

  const resetFullIndiaView = () => {
    setSelectedPin(null);
    mapRef.current?.flyTo({center: [75.8, 21.5], zoom: 4.15, duration: 850});
  };

  const pinWeather = selectedPin?.weatherLocationId
    ? weatherByLocation[selectedPin.weatherLocationId]
    : null;

  return (
    <div className="space-y-5">
      {/* Live Train Location Tracking Banner (auto-active during train journeys, or manually enabled) */}
      {liveTrackingActive && (
        <section
          aria-label="Live train location tracker"
          className="rounded-[28px] bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isTrainJourney
                  ? `Active Train Journey · Live Tracking (${trackedTrainNumber})`
                  : `Live Train Location Preview (${trackedTrainNumber})`}
              </span>
              {trackedStatus?.freshness?.state && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-surface)] text-[var(--md-on-surface)] font-mono-tabular text-[11px] font-bold">
                  {trackedStatus.freshness.state}
                </span>
              )}
              {trackedStatus?.confidence && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] font-mono-tabular text-[11px]">
                  {trackedStatus.confidence} confidence
                </span>
              )}
              {trackedStatus?.envelopeStatus === 'STALE_DATA' && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-amber-container)] text-[var(--md-on-amber-container)] font-mono-tabular text-[11px] font-semibold">
                  STALE DATA
                </span>
              )}
            </div>

            <p className="text-sm font-medium leading-snug">
              {trackedLoading && !trackedStatus
                ? `Fetching live RailEngine position for train ${trackedTrainNumber}...`
                : trackedStatus?.currentStatus ||
                  `Checking live position for ${trackedTrainNumber} ${trackedLeg.name}...`}
            </p>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-90 font-mono-tabular">
              {liveLocation ? (
                <span>
                  {liveLocation.precision === 'gps'
                    ? `GPS ${liveLocation.latitude.toFixed(4)}, ${liveLocation.longitude.toFixed(4)}`
                    : `Pinned at ${liveLocation.stationName || liveLocation.stationCode} (${liveLocation.stationCode})`}
                </span>
              ) : (
                <span>
                  {trackedLoading
                    ? 'Resolving coordinates...'
                    : 'Live GPS/station coordinates unavailable for this run'}
                </span>
              )}
              {trackedStatus?.delayMinutes !== null &&
                trackedStatus?.delayMinutes !== undefined && (
                  <span>
                    {trackedStatus.delayMinutes === 0
                      ? 'On time'
                      : `+${trackedStatus.delayMinutes}m delay`}
                  </span>
                )}
              {trackedStatus?.fetchedAt && (
                <span>{formatRelativeAge(trackedStatus.fetchedAt)}</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {liveLocation && (
              <M3Button variant="filled" compact onClick={handleCenterOnLiveTrain}>
                <Crosshair className="w-4 h-4" aria-hidden="true" />
                <span>Center on Train</span>
              </M3Button>
            )}
            <M3Button
              variant="tonal"
              compact
              disabled={trackedLoading}
              onClick={() => void onFetchTrainStatus(trackedTrainNumber, true)}
            >
              <RefreshCw
                className={`w-4 h-4 ${trackedLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{trackedLoading ? 'Updating...' : 'Refresh'}</span>
            </M3Button>
            {!isTrainJourney && (
              <button
                type="button"
                onClick={() => setManualLiveTrack(false)}
                aria-label="Hide live train preview"
                className="min-h-[40px] px-3 rounded-full bg-[var(--md-surface)]/80 text-[var(--md-on-surface)] text-xs font-semibold hover:bg-[var(--md-surface)] cursor-pointer"
              >
                Hide
              </button>
            )}
          </div>
        </section>
      )}

      {/* Solid M3 Route Line Control Bar */}
      <section className="rounded-[28px] bg-[var(--md-surface-container)] p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--md-primary)]">
            <Route className="w-4 h-4" aria-hidden="true" />
            <span>Route Line Display</span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--md-on-surface-variant)]">
            {activeRouteSpec.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 4-Way M3 Segmented Pill Bar */}
          <div
            role="radiogroup"
            aria-label="Route line display mode"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[var(--md-surface-container-high)]"
          >
            {ROUTE_MODES.map((opt) => {
              const active = routeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onRouteModeChange(opt.id)}
                  className={`min-h-[40px] px-3.5 sm:px-4 rounded-full text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                      : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {opt.id === 'none' && <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
                  {opt.id === 'current-train' && (
                    <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {opt.id === 'selected-trip' && (
                    <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {!liveTrackingActive && (
            <M3Button
              variant="tonal"
              compact
              onClick={() => setManualLiveTrack(true)}
              title="Live train tracking turns on automatically during scheduled train journeys; tap to preview now"
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Track Live Train</span>
            </M3Button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Map Canvas Container */}
        <div className="lg:col-span-8 relative rounded-[28px] overflow-hidden bg-[var(--md-surface-container-high)] min-h-[480px] lg:min-h-[660px] m3-elevation-2">
          <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

          {/* Top-left floating solid M3 map controls */}
          <div className="absolute top-3.5 left-3.5 right-14 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
            <button
              type="button"
              onClick={() => setShowStations((s) => !s)}
              aria-pressed={showStations}
              className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 pointer-events-auto cursor-pointer m3-elevation-2 transition-colors ${
                showStations
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]'
              }`}
            >
              <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Stations</span>
            </button>

            <button
              type="button"
              onClick={() => setShowHotels((h) => !h)}
              aria-pressed={showHotels}
              className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 pointer-events-auto cursor-pointer m3-elevation-2 transition-colors ${
                showHotels
                  ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                  : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]'
              }`}
            >
              <Hotel className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Stays</span>
            </button>

            <button
              type="button"
              onClick={() => setBasemapVariant((v) => (v === 'default' ? 'alt' : 'default'))}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-xs font-semibold flex items-center gap-1.5 pointer-events-auto cursor-pointer m3-elevation-2 hover:bg-[var(--md-surface-container-highest)] transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-[var(--md-primary)]" aria-hidden="true" />
              <span className="capitalize">{basemapStyleName}</span>
            </button>

            <button
              type="button"
              onClick={resetFullIndiaView}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-xs font-semibold flex items-center gap-1.5 pointer-events-auto cursor-pointer m3-elevation-2 hover:bg-[var(--md-surface-container-highest)] transition-colors"
            >
              <Navigation className="w-3.5 h-3.5 text-[var(--md-primary)]" aria-hidden="true" />
              <span>Full India</span>
            </button>
          </div>

          {/* Solid M3 floating bottom card for selected pin or focused destination */}
          {(selectedPin || focusLabel) && (
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-10 rounded-[24px] bg-[var(--md-surface-container)] p-4 sm:p-5 space-y-3 m3-elevation-3">
              {selectedPin ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono-tabular font-semibold text-[var(--md-primary)]">
                        {selectedPin.subtitle}
                      </div>
                      <h3 className="font-display text-base font-semibold text-[var(--md-on-surface)] mt-0.5">
                        {selectedPin.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPin(null)}
                      aria-label="Close pin details"
                      className="w-9 h-9 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                    {selectedPin.detail}
                  </p>

                  {selectedPin.metaBadge && (
                    <div className="text-xs font-mono-tabular text-[var(--md-on-tertiary-container)] bg-[var(--md-tertiary-container)] rounded-full px-3 py-1 inline-flex items-center gap-2">
                      {selectedPin.metaBadge}
                    </div>
                  )}

                  {pinWeather && (
                    <div className="text-xs font-mono-tabular text-[var(--md-on-surface)] bg-[var(--md-surface-container-high)] rounded-full px-3 py-1.5 inline-flex items-center gap-2">
                      <span>{Math.round(pinWeather.currentTempC)}°C</span>
                      <span aria-hidden="true">·</span>
                      <span>{describeWeatherCode(pinWeather.weatherCode)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pinWeather.elevationM} m</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {selectedPin.trainNumber && (
                      <M3Button
                        variant="tonal"
                        compact
                        onClick={() => onOpenTrain(selectedPin.trainNumber!)}
                      >
                        <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Track {selectedPin.trainNumber}</span>
                      </M3Button>
                    )}
                    {selectedPin.hotelId && (
                      <M3Button
                        variant="tonal"
                        compact
                        onClick={() => onOpenHotel(selectedPin.hotelId!)}
                      >
                        <Hotel className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Stay Details</span>
                      </M3Button>
                    )}
                    {selectedPin.mapsUrl && (
                      <a
                        href={selectedPin.mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[40px] px-3.5 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-xs font-semibold hover:bg-[var(--md-surface-container-highest)] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Google Maps</span>
                      </a>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2.5 text-xs text-[var(--md-on-surface)]">
                  <MapPin className="w-4 h-4 text-[var(--md-primary)] shrink-0" aria-hidden="true" />
                  <span>Focused on {focusLabel}. Tap any station badge or teal stay dot.</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Solid M3 Inspector Panel: Pick a Train Leg or Itinerary Day */}
        <aside className="lg:col-span-4 rounded-[28px] bg-[var(--md-surface-container)] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-5">
            <div className="space-y-1">
              <div className="text-xs font-medium text-[var(--md-primary)]">
                Closed-Loop Circuit Inspector
              </div>
              <h2 className="font-display text-xl font-semibold text-[var(--md-on-surface)]">
                Select Trip Leg or Day
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Pick any train leg or itinerary day to isolate its route line. Live train tracking
                activates automatically whenever the trip clock is inside a scheduled train journey.
              </p>
            </div>

            {/* 6 Train Legs Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--md-on-surface-variant)]">
                <span>6 Indian Railways Legs</span>
                <span className="font-mono-tabular text-[var(--md-primary)]">
                  {isTrainJourney ? `Live: ${trackedTrainNumber}` : `Next: ${currentTrainNumber}`}
                </span>
              </div>
              <div className="space-y-1.5">
                {TRAIN_LEGS.map((leg) => {
                  const isCurrent = leg.trainNumber === currentTrainNumber;
                  const isSelected =
                    routeMode === 'selected-trip' &&
                    selectedTarget.kind === 'train' &&
                    selectedTarget.trainNumber === leg.trainNumber;
                  const isHighlighted =
                    isSelected || (routeMode === 'current-train' && isCurrent);
                  return (
                    <button
                      key={leg.trainNumber}
                      type="button"
                      onClick={() => handleSelectTrainInInspector(leg.trainNumber)}
                      className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-[18px] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                          : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold">
                            {leg.trainNumber}
                          </span>
                          <span className="text-xs font-semibold truncate">{leg.name}</span>
                        </div>
                        <div
                          className={`text-[11px] font-mono-tabular mt-0.5 ${
                            isHighlighted
                              ? 'text-[var(--md-on-primary-container)] opacity-85'
                              : 'text-[var(--md-on-surface-variant)]'
                          }`}
                        >
                          {leg.originCode} {leg.departureTime} -&gt; {leg.destinationCode}{' '}
                          {leg.arrivalTime} · {leg.dateLabel}
                        </div>
                      </div>
                      {isCurrent && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] shrink-0">
                          {isTrainJourney ? 'Live' : 'Next'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Day-by-Day Route Filter */}
            <div className="space-y-2 pt-3 border-t border-[var(--md-outline-variant)]/50">
              <label
                htmlFor="map-day-select"
                className="block text-xs font-semibold text-[var(--md-on-surface-variant)]"
              >
                Or Isolate an Itinerary Day
              </label>
              <select
                id="map-day-select"
                value={selectedTarget.kind === 'day' ? String(selectedTarget.dayNumber) : ''}
                onChange={(e) => {
                  const val = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) handleSelectDayInInspector(val);
                }}
                className="w-full min-h-[46px] px-3.5 rounded-[16px] bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-xs font-medium border border-[var(--md-outline-variant)] focus:outline-none focus:border-[var(--md-primary)] cursor-pointer"
              >
                <option value="" disabled>
                  Choose Day 1 - Day 16...
                </option>
                {TRIP_DAYS.map((d) => (
                  <option key={d.dayNumber} value={d.dayNumber}>
                    Day {d.dayNumber} ({d.shortDate}) · {d.chapter}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Solid M3 Legend */}
          <div className="pt-4 border-t border-[var(--md-outline-variant)]/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--md-on-surface-variant)]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-1 rounded-full bg-[var(--md-primary)]" />
                Rail
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[var(--md-secondary)]" />
                Bus
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--md-tertiary)]" />
                Live Train
              </span>
            </div>
            <span>RailEngine · MapLibre</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
