import {ExternalLink, Hotel, Layers, MapPin, Navigation, TrainFront} from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import {useEffect, useMemo, useRef, useState} from 'react';
import {HOTELS, ROAD_SEGMENTS, TRAIN_LEGS} from '../data/tripData';
import type {WeatherLocationId, WeatherSnapshot} from '../types/trip';
import {describeWeatherCode} from '../utils/tripUtils';

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

interface RouteMapViewProps {
  focusCoords: [number, number] | null;
  focusLabel: string | null;
  weatherByLocation: Record<WeatherLocationId, WeatherSnapshot>;
  onOpenTrain: (trainNumber: string) => void;
  onOpenHotel: (hotelId: string) => void;
}

type MapFilter = 'all' | 'trains' | 'hotels' | 'roads';
type BasemapTheme = 'dark' | 'fiord';

interface SelectedPin {
  kind: 'station' | 'hotel';
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  coords: [number, number];
  trainNumber?: string;
  hotelId?: string;
  mapsUrl?: string;
  weatherLocationId?: WeatherLocationId;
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

export function RouteMapView({
  focusCoords,
  focusLabel,
  weatherByLocation,
  onOpenTrain,
  onOpenHotel,
}: RouteMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const [filter, setFilter] = useState<MapFilter>('all');
  const [basemap, setBasemap] = useState<BasemapTheme>('dark');
  const [selectedTrainNumber, setSelectedTrainNumber] = useState<string | null>(null);
  const [selectedPin, setSelectedPin] = useState<SelectedPin | null>(null);
  const [mapReady, setMapReady] = useState(false);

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

  const addGeoJsonLayers = (map: maplibregl.Map) => {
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
          'line-color': '#60A5FA',
          'line-width': 2.8,
          'line-dasharray': [2.2, 2],
          'line-opacity': 0.85,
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
          'line-color': '#E5A93C',
          'line-width': 7,
          'line-opacity': 0.18,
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
          'line-color': '#E5A93C',
          'line-width': 3,
          'line-opacity': 0.92,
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
          'line-color': '#FDE68A',
          'line-width': 4.8,
          'line-opacity': 1,
        },
      });
    }
  };

  // Initialize MapLibre GL map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const styleUrl = `https://tiles.openfreemap.org/styles/${basemap}`;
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
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [basemap]);

  // Synchronize layer visibility & active train filter
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const showRail = filter === 'all' || filter === 'trains';
    const showRoad = filter === 'all' || filter === 'roads';

    if (map.getLayer('rail-lines')) {
      map.setLayoutProperty('rail-lines', 'visibility', showRail ? 'visible' : 'none');
      map.setLayoutProperty('rail-lines-glow', 'visibility', showRail ? 'visible' : 'none');
      map.setLayoutProperty('rail-lines-active', 'visibility', showRail ? 'visible' : 'none');
      map.setFilter('rail-lines-active', [
        '==',
        ['get', 'trainNumber'],
        selectedTrainNumber || '',
      ]);
    }
    if (map.getLayer('road-lines')) {
      map.setLayoutProperty('road-lines', 'visibility', showRoad ? 'visible' : 'none');
    }
  }, [filter, selectedTrainNumber, mapReady]);

  // Render interactive station & hotel markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const showStations = filter === 'all' || filter === 'trains';
    const showHotels = filter === 'all' || filter === 'hotels';

    if (showStations) {
      uniqueStations.forEach((st) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.ariaLabel = `${st.name} Railway Station (${st.code})`;
        el.className =
          'px-2 py-1 rounded-lg bg-[#0B1019]/90 border border-[#E5A93C]/70 text-[#F4F6FA] font-mono text-[11px] font-semibold shadow-lg hover:bg-[#E5A93C] hover:text-[#080B10] transition-colors cursor-pointer';
        el.textContent = st.code;

        el.addEventListener('click', () => {
          setSelectedPin({
            kind: 'station',
            id: st.code,
            title: `${st.name} (${st.code})`,
            subtitle: `Trains: ${st.trains.join(' · ')}`,
            detail: `Scheduled boarding or deboarding junction on the 16-day closed loop.`,
            coords: st.coords,
            trainNumber: st.trains[0],
            mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${st.name} Railway Station`,
            )}`,
            weatherLocationId: st.weatherLocationId,
          });
          map.flyTo({center: st.coords, zoom: 7.5, duration: 900});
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
          'w-3.5 h-3.5 rounded-full bg-[#60A5FA] border-2 border-[#080B10] shadow-md hover:scale-125 transition-transform cursor-pointer';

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
          map.flyTo({center: hotel.coords, zoom: 11, duration: 900});
        });

        const marker = new maplibregl.Marker({element: el}).setLngLat(hotel.coords).addTo(map);
        markersRef.current.push(marker);
      });
    }
  }, [filter, mapReady, uniqueStations]);

  // Fly to external focus request (e.g., clicking "View on Map" from Itinerary)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !focusCoords) return;
    map.flyTo({center: focusCoords, zoom: 8.2, duration: 900});
  }, [focusCoords, mapReady]);

  const handleSelectLeg = (trainNumber: string) => {
    const leg = TRAIN_LEGS.find((t) => t.trainNumber === trainNumber);
    if (!leg || !mapRef.current) return;
    setSelectedTrainNumber(trainNumber);
    setFilter('all');

    const bounds = new maplibregl.LngLatBounds();
    leg.routeCoords.forEach((c) => bounds.extend(c));
    mapRef.current.fitBounds(bounds, {padding: 64, duration: 900});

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

  const resetFullIndiaView = () => {
    setSelectedTrainNumber(null);
    setSelectedPin(null);
    mapRef.current?.flyTo({center: [75.8, 21.5], zoom: 4.15, duration: 850});
  };

  const pinWeather = selectedPin?.weatherLocationId
    ? weatherByLocation[selectedPin.weatherLocationId]
    : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Map Canvas Container */}
      <div className="lg:col-span-8 relative rounded-3xl overflow-hidden border border-white/15 bg-[#080B10] min-h-[480px] lg:min-h-[680px]">
        <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

        {/* Top-left floating Liquid Glass filter controls */}
        <div className="absolute top-4 left-4 right-14 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
          <div className="glass-dock p-1 rounded-2xl inline-flex items-center gap-1 pointer-events-auto overflow-x-auto no-scrollbar max-w-full">
            {(
              [
                {id: 'all', label: 'Full Circuit'},
                {id: 'trains', label: '6 Trains'},
                {id: 'hotels', label: 'Hotels'},
                {id: 'roads', label: 'Bus Drives'},
              ] as const
            ).map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active ? 'bg-[#E5A93C] text-[#080B10]' : 'text-[#C7D0DE] hover:text-[#F4F6FA]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setBasemap((b) => (b === 'dark' ? 'fiord' : 'dark'))}
            className="glass-dock min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-medium text-[#F4F6FA] flex items-center gap-1.5 pointer-events-auto cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[#E5A93C]" aria-hidden="true" />
            <span>{basemap === 'dark' ? 'Dark' : 'Fiord'}</span>
          </button>

          <button
            type="button"
            onClick={resetFullIndiaView}
            className="glass-dock min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-medium text-[#C7D0DE] hover:text-[#F4F6FA] flex items-center gap-1.5 pointer-events-auto cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5 text-[#E5A93C]" aria-hidden="true" />
            <span>Reset View</span>
          </button>
        </div>

        {/* Floating selected pin or focus glass overlay */}
        {(selectedPin || focusLabel) && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-10 glass-dock rounded-2xl p-4 space-y-2.5">
            {selectedPin ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono-tabular text-[#E5A93C]">
                      {selectedPin.subtitle}
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#F4F6FA] mt-0.5">
                      {selectedPin.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPin(null)}
                    className="text-xs text-[#9BA6B8] hover:text-[#F4F6FA] px-2 py-1 cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <p className="text-xs text-[#C7D0DE] leading-relaxed">{selectedPin.detail}</p>

                {pinWeather && (
                  <div className="text-xs font-mono-tabular text-[#9BA6B8]">
                    {Math.round(pinWeather.currentTempC)}°C · {describeWeatherCode(pinWeather.weatherCode)} ·{' '}
                    {pinWeather.elevationM} m elev
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {selectedPin.trainNumber && (
                    <button
                      type="button"
                      onClick={() => onOpenTrain(selectedPin.trainNumber!)}
                      className="text-xs font-medium text-[#E5A93C] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Track Train {selectedPin.trainNumber}</span>
                    </button>
                  )}
                  {selectedPin.hotelId && (
                    <button
                      type="button"
                      onClick={() => onOpenHotel(selectedPin.hotelId!)}
                      className="text-xs font-medium text-[#E5A93C] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Hotel className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Stay Info</span>
                    </button>
                  )}
                  {selectedPin.mapsUrl && (
                    <a
                      href={selectedPin.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-[#C7D0DE] hover:text-[#F4F6FA] hover:underline flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Google Maps</span>
                    </a>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[#F4F6FA]">
                <MapPin className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
                <span>Focused on {focusLabel} — tap any station code or blue hotel dot.</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Inspector Rail: Legend, 6 Rail Legs & 5 Road Segments */}
      <aside className="lg:col-span-4 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="space-y-5">
          <div className="space-y-1">
            <div className="text-xs text-[#9BA6B8]">OpenFreeMap Vector · Pre-Baked GeoJSON</div>
            <h2 className="font-display text-xl font-semibold text-[#F4F6FA]">
              Closed-Loop Circuit Inspector
            </h2>
            <p className="text-xs text-[#9BA6B8] leading-relaxed">
              Solid amber paths trace all 6 Indian Railways legs starting and ending at TVC. Dashed
              blue paths trace AC bus and overnight mountain drives.
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-[#C7D0DE]">Focus Rail Leg</div>
            <div className="divide-y divide-white/10">
              {TRAIN_LEGS.map((leg) => {
                const active = selectedTrainNumber === leg.trainNumber;
                return (
                  <button
                    key={leg.trainNumber}
                    type="button"
                    onClick={() => handleSelectLeg(leg.trainNumber)}
                    className={`w-full min-h-[52px] py-2.5 px-3 -mx-3 rounded-xl text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      active ? 'bg-[#E5A93C]/15' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-xs font-semibold text-[#E5A93C]">
                          {leg.trainNumber}
                        </span>
                        <span className="text-xs font-medium text-[#F4F6FA] truncate">
                          {leg.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#9BA6B8] font-mono-tabular mt-0.5">
                        {leg.originCode} {leg.departureTime} -&gt; {leg.destinationCode}{' '}
                        {leg.arrivalTime} · {leg.dateLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="text-xs font-medium text-[#C7D0DE]">Highway & Mountain Drives</div>
            <ul className="space-y-2 text-xs text-[#9BA6B8]">
              {ROAD_SEGMENTS.map((seg) => (
                <li key={seg.id} className="flex items-baseline justify-between gap-2">
                  <span className="text-[#C7D0DE]">{seg.label}</span>
                  <span className="font-mono-tabular text-[11px] shrink-0">{seg.durationLabel}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-[#9BA6B8]">
          <span>MapLibre GL + OpenFreeMap</span>
          <span>6 Trains · 6 Stays</span>
        </div>
      </aside>
    </div>
  );
}
