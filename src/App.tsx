import {
  Backpack,
  CalendarDays,
  Compass,
  Monitor,
  Moon,
  Sun,
  TrainFront,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {DayBackdropStage} from './components/DayBackdropStage';
import {EssentialsView} from './components/EssentialsView';
import {ItineraryView} from './components/ItineraryView';
import {LiveTripBanner} from './components/LiveTripBanner';
import {OfflineNotice, PWAInstallButton} from './components/PWAInstallButton';
import {
  RouteMapView,
  type RouteDisplayMode,
  type SelectedTripTarget,
} from './components/RouteMapView';
import {TrainsView} from './components/TrainsView';
import {HOTELS, TRAIN_LEGS, TRIP_DAYS} from './data/tripData';
import {useTheme} from './hooks/useTheme';
import {useTripLiveData} from './hooks/useTripLiveData';
import type {AppTab, TripDay} from './types/trip';
import {computeLiveTripMoment} from './utils/tripUtils';

const NAV_ITEMS: {id: AppTab; label: string; shortLabel: string; icon: typeof CalendarDays}[] = [
  {id: 'itinerary', label: 'Itinerary', shortLabel: 'Itinerary', icon: CalendarDays},
  {id: 'map', label: 'Route Map', shortLabel: 'Map', icon: Compass},
  {id: 'trains', label: 'Trains', shortLabel: 'Trains', icon: TrainFront},
  {id: 'essentials', label: 'Essentials', shortLabel: 'Essentials', icon: Backpack},
];

export default function App() {
  const {preference, cycleTheme, isDark} = useTheme();
  const [activeTab, setActiveTab] = useState<AppTab>('itinerary');
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [dayDirection, setDayDirection] = useState(1);
  const [selectedTrainNumber, setSelectedTrainNumber] = useState(TRAIN_LEGS[0].trainNumber);
  const [focusedHotelId, setFocusedHotelId] = useState<string | null>(null);
  const [mapFocus, setMapFocus] = useState<{coords: [number, number]; label: string} | null>(null);
  const [mapRouteMode, setMapRouteMode] = useState<RouteDisplayMode>('current-train');
  const [mapSelectedTarget, setMapSelectedTarget] = useState<SelectedTripTarget>({
    kind: 'train',
    trainNumber: TRAIN_LEGS[0].trainNumber,
  });
  const [simulatedTimestamp, setSimulatedTimestamp] = useState<number | null>(null);

  const {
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
  } = useTripLiveData();

  const currentDay = TRIP_DAYS[selectedDayIndex] || TRIP_DAYS[0];

  const [clockTick, setClockTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setClockTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const tripMoment = useMemo(
    () => computeLiveTripMoment(simulatedTimestamp ?? clockTick),
    [simulatedTimestamp, clockTick],
  );
  const currentTrainNumber = tripMoment.nextTrain?.trainNumber ?? TRAIN_LEGS[0].trainNumber;
  const isTrainJourney = tripMoment.isTrainJourney;
  const activeTrainNumber = tripMoment.activeTrain?.trainNumber ?? null;

  const handleSelectDay = useCallback((nextIndex: number) => {
    setSelectedDayIndex((prev) => {
      const clamped = Math.max(0, Math.min(TRIP_DAYS.length - 1, nextIndex));
      setDayDirection(clamped >= prev ? 1 : -1);
      return clamped;
    });
  }, []);

  const handleOpenTrain = useCallback((trainNumber: string) => {
    setSelectedTrainNumber(trainNumber);
    setActiveTab('trains');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleOpenHotel = useCallback((hotelId: string) => {
    setFocusedHotelId(hotelId);
    setActiveTab('essentials');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleOpenMapForTrain = useCallback((trainNumber: string) => {
    const leg = TRAIN_LEGS.find((t) => t.trainNumber === trainNumber);
    setMapSelectedTarget({kind: 'train', trainNumber});
    setMapRouteMode('selected-trip');
    if (leg) {
      setMapFocus({
        coords: leg.stops[0].coords,
        label: `${leg.trainNumber} · ${leg.name}`,
      });
    }
    setActiveTab('map');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleOpenMapForDay = useCallback((day: TripDay) => {
    setMapSelectedTarget({kind: 'day', dayNumber: day.dayNumber});
    setMapRouteMode('selected-trip');
    if (day.hotelId) {
      const hotel = HOTELS.find((h) => h.id === day.hotelId);
      if (hotel) {
        setMapFocus({coords: hotel.coords, label: `Day ${day.dayNumber} · ${hotel.name}`});
        setActiveTab('map');
        window.scrollTo({top: 0, behavior: 'smooth'});
        return;
      }
    }
    if (day.trainNumbers.length > 0) {
      const leg = TRAIN_LEGS.find((t) => t.trainNumber === day.trainNumbers[0]);
      if (leg) {
        setMapFocus({
          coords: leg.stops[0].coords,
          label: `Day ${day.dayNumber} · ${leg.trainNumber}`,
        });
        setActiveTab('map');
        window.scrollTo({top: 0, behavior: 'smooth'});
        return;
      }
    }
    setMapFocus(null);
    setActiveTab('map');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleSelectNav = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const ThemeIcon = preference === 'dark' ? Moon : preference === 'light' ? Sun : Monitor;
  const themeLabel =
    preference === 'dark' ? 'Dark' : preference === 'light' ? 'Light' : 'System';

  return (
    <div
      data-day-accent={currentDay.accentKey}
      className="relative min-h-screen flex flex-col text-[var(--md-on-surface)]"
    >
      {/* Dynamic Day-by-Day Full-Bleed Scenic Background & Adaptive Atmospheric Veil */}
      <DayBackdropStage dayNumber={currentDay.dayNumber} />

      {/* Desktop Frosted Left Navigation Rail (>= 600px) */}
      <aside
        aria-label="Primary navigation rail"
        className="hidden min-[600px]:flex fixed top-0 left-0 bottom-0 z-40 w-[86px] flex-col items-center py-4 gap-5 glass-bar border-r"
      >
        <button
          type="button"
          onClick={() =>
            activeTab === 'trains'
              ? handleOpenMapForTrain(selectedTrainNumber)
              : handleOpenTrain(currentTrainNumber)
          }
          aria-label={
            activeTab === 'trains'
              ? `Show train ${selectedTrainNumber} on route map`
              : `Track current train ${currentTrainNumber}`
          }
          title={
            activeTab === 'trains'
              ? `Show ${selectedTrainNumber} on Map`
              : `Track Train ${currentTrainNumber}`
          }
          className="w-13 h-13 rounded-2xl glass-btn bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center cursor-pointer"
        >
          {activeTab === 'trains' ? (
            <Compass className="w-5 h-5" aria-hidden="true" />
          ) : (
            <TrainFront className="w-5 h-5" aria-hidden="true" />
          )}
        </button>

        <nav className="flex flex-col items-center gap-2.5 w-full px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectNav(item.id)}
                className="w-full min-h-[54px] flex flex-col items-center justify-center gap-1 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)] rounded-2xl"
              >
                <span
                  className={`w-13 h-8 rounded-full flex items-center justify-center transition-all duration-150 ${
                    active
                      ? 'glass-depth-outline bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)] group-hover:bg-[var(--glass-btn-bg)] group-hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span
                  className={`text-[11px] tracking-tight whitespace-nowrap ${
                    active
                      ? 'font-semibold text-[var(--md-on-surface)]'
                      : 'font-medium text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 flex flex-col min-[600px]:pl-[86px]">
        {/* Slim Mobile-First Frosted Top App Bar (<= 54px for 15% mobile sticky cap) */}
        <header className="sticky top-0 z-30 glass-bar border-b">
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-[54px] sm:h-[60px] flex items-center justify-between gap-3">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                handleSelectNav('itinerary');
              }}
              className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--md-on-surface)] whitespace-nowrap shrink-0"
            >
              IV MCET 2026
            </a>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={cycleTheme}
                aria-label={`Color theme: ${themeLabel}. Tap to switch theme`}
                title={`Theme: ${themeLabel} (tap to cycle Dark, Light, System)`}
                className="min-h-[40px] min-w-[40px] sm:px-3.5 px-2.5 rounded-full glass-btn text-[var(--md-on-surface)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)]"
              >
                <ThemeIcon className="w-4 h-4 text-[var(--md-primary)]" aria-hidden="true" />
                <span className="hidden xs:inline sm:inline">{themeLabel}</span>
              </button>

              <PWAInstallButton onOpenTrains={() => handleSelectNav('trains')} />
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main
          id="top"
          className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-28 min-[600px]:pb-12"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -4}}
              transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
              className="space-y-4 sm:space-y-6"
            >
              {activeTab === 'itinerary' && (
                <>
                  <LiveTripBanner
                    simulatedTimestamp={simulatedTimestamp}
                    onSimulateTimestamp={setSimulatedTimestamp}
                    onJumpToDay={handleSelectDay}
                    onOpenTrain={handleOpenTrain}
                    onOpenMap={() => {
                      setMapRouteMode('current-train');
                      handleSelectNav('map');
                    }}
                  />
                  <ItineraryView
                    selectedDayIndex={selectedDayIndex}
                    dayDirection={dayDirection}
                    onSelectDay={handleSelectDay}
                    weatherByLocation={weatherByLocation}
                    weatherLoading={weatherLoading}
                    onRefreshWeather={refreshWeather}
                    onOpenTrain={handleOpenTrain}
                    onOpenHotel={handleOpenHotel}
                    onOpenMapForDay={handleOpenMapForDay}
                    onOpenMapForTrain={handleOpenMapForTrain}
                  />
                </>
              )}

              {activeTab === 'map' && (
                <RouteMapView
                  isDark={isDark}
                  isTrainJourney={isTrainJourney}
                  activeTrainNumber={activeTrainNumber}
                  currentTrainNumber={currentTrainNumber}
                  routeMode={mapRouteMode}
                  onRouteModeChange={setMapRouteMode}
                  selectedTarget={mapSelectedTarget}
                  onSelectTarget={setMapSelectedTarget}
                  focusCoords={mapFocus?.coords ?? null}
                  focusLabel={mapFocus?.label ?? null}
                  weatherByLocation={weatherByLocation}
                  trainStatusMap={trainStatusMap}
                  loadingTrainMap={loadingTrainMap}
                  onFetchTrainStatus={fetchTrainStatus}
                  onOpenTrain={handleOpenTrain}
                  onOpenHotel={handleOpenHotel}
                />
              )}

              {activeTab === 'trains' && (
                <TrainsView
                  selectedTrainNumber={selectedTrainNumber}
                  onSelectTrain={setSelectedTrainNumber}
                  trainStatusMap={trainStatusMap}
                  loadingTrainMap={loadingTrainMap}
                  onFetchTrainStatus={fetchTrainStatus}
                  platformsMap={platformsMap}
                  loadingPlatformsMap={loadingPlatformsMap}
                  onFetchPlatforms={fetchTrainPlatforms}
                  stationBoardMap={stationBoardMap}
                  loadingStationBoardMap={loadingStationBoardMap}
                  onFetchStationBoard={fetchStationBoard}
                  onOpenMapForTrain={handleOpenMapForTrain}
                />
              )}

              {activeTab === 'essentials' && (
                <EssentialsView
                  focusedHotelId={focusedHotelId}
                  onClearFocusedHotel={() => setFocusedHotelId(null)}
                  weatherByLocation={weatherByLocation}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Quiet Frosted Desktop Footer */}
        <footer className="hidden min-[600px]:block glass-bar border-t py-5 mt-auto">
          <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--md-on-surface-variant)]">
            <span>IV MCET 2026 · Dec 16 – Dec 31, 2026 (TVC Closed-Loop Circuit)</span>
            <span>Open-Meteo · OpenFreeMap · RailEngine</span>
          </div>
        </footer>
      </div>

      {/* Mobile Floating Frosted Glass Bottom Dock (< 600px, Natural Thumb Reach Zone) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="min-[600px]:hidden fixed left-3 right-3 bottom-safe-dock z-40 max-w-md mx-auto rounded-full glass-dock p-1.5"
      >
        <div className="grid grid-cols-4 items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectNav(item.id)}
                className={`min-h-[48px] px-1.5 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${
                  active
                    ? 'glass-depth-outline bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineNotice />
    </div>
  );
}
