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

const NAV_ITEMS: {id: AppTab; label: string; icon: typeof CalendarDays}[] = [
  {id: 'itinerary', label: 'Itinerary', icon: CalendarDays},
  {id: 'map', label: 'Route Map', icon: Compass},
  {id: 'trains', label: 'Trains', icon: TrainFront},
  {id: 'essentials', label: 'Essentials', icon: Backpack},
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
  const [isScrolled, setIsScrolled] = useState(false);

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

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const currentDay = TRIP_DAYS[selectedDayIndex] || TRIP_DAYS[0];

  // Determine active trip moment & live train journey state (updates every minute when not simulated)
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
      setDayDirection(nextIndex >= prev ? 1 : -1);
      return nextIndex;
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
      className="min-h-screen flex flex-col bg-[var(--md-surface)] text-[var(--md-on-surface)]"
    >
      {/* Solid M3 Left Navigation Rail (Tablet & Desktop >= 600px) */}
      <aside
        aria-label="Primary navigation rail"
        className="hidden min-[600px]:flex fixed top-0 left-0 bottom-0 z-40 w-[88px] flex-col items-center py-4 gap-5 bg-[var(--md-surface-container-low)] border-r border-[var(--md-outline-variant)]/40"
      >
        {/* Top Rail FAB: Quick Track Active Train / Open Route Map */}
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
          className="w-14 h-14 rounded-[18px] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] m3-elevation-2 hover:brightness-105 active:scale-[0.97] transition-all flex items-center justify-center cursor-pointer"
        >
          {activeTab === 'trains' ? (
            <Compass className="w-6 h-6" aria-hidden="true" />
          ) : (
            <TrainFront className="w-6 h-6" aria-hidden="true" />
          )}
        </button>

        {/* Rail Destinations */}
        <nav className="flex flex-col items-center gap-3 w-full px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectNav(item.id)}
                className="w-full min-h-[56px] flex flex-col items-center justify-center gap-1 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)] rounded-2xl"
              >
                <span
                  className={`w-14 h-8 rounded-full flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)] group-hover:bg-[var(--md-surface-container-high)] group-hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span
                  className={`text-[11px] tracking-tight whitespace-nowrap ${
                    active
                      ? 'font-semibold text-[var(--md-on-surface)]'
                      : 'font-medium text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Content Shell (offset by 88px Navigation Rail at >= 600px) */}
      <div className="flex-1 flex flex-col min-[600px]:pl-[88px]">
        {/* Solid Compact Collapsing M3 Top App Bar */}
        <header
          className={`sticky top-0 z-30 bg-[var(--md-surface)] transition-all duration-200 ${
            isScrolled ? 'shadow-sm' : ''
          }`}
        >
          <div
            className={`max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 transition-[height] duration-200 ${
              isScrolled ? 'h-[56px]' : 'h-[64px]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  handleSelectNav('itinerary');
                }}
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--md-on-surface)] whitespace-nowrap shrink-0"
              >
                IV MCET 2026
              </a>
              <span className="hidden sm:inline-block text-xs font-mono-tabular font-medium text-[var(--md-on-surface-variant)] px-2.5 py-1 rounded-full bg-[var(--md-surface-container)] whitespace-nowrap">
                Dec 16 - 31 · TVC Loop
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={cycleTheme}
                aria-label={`Color theme: ${themeLabel}. Tap to switch theme`}
                title={`Theme: ${themeLabel} (tap to cycle Dark, Light, System)`}
                className="min-h-[40px] px-3 sm:px-3.5 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] text-xs font-semibold hover:bg-[var(--md-surface-container-highest)] transition-colors inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)]"
              >
                <ThemeIcon className="w-4 h-4 text-[var(--md-primary)]" aria-hidden="true" />
                <span>{themeLabel}</span>
              </button>

              <PWAInstallButton onOpenTrains={() => handleSelectNav('trains')} />
            </div>
          </div>

          {/* Signature M3 Slim Animated Aurora Gradient Hairline */}
          <div aria-hidden="true" className="h-[3px] w-full m3-accent-line" />
        </header>

        {/* Main Content Workspace with M3 Fade-Through Transitions */}
        <main
          id="top"
          className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-28 min-[600px]:pb-12"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -4}}
              transition={{duration: 0.22, ease: [0.2, 0, 0, 1]}}
              className="space-y-6"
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

        {/* Quiet Solid Desktop Footer */}
        <footer className="hidden min-[600px]:block border-t border-[var(--md-outline-variant)]/40 py-6 mt-auto bg-[var(--md-surface)]">
          <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--md-on-surface-variant)]">
            <span>
              IV MCET 2026 · Dec 16 - Dec 31, 2026 (TVC Closed-Loop Circuit)
            </span>
            <span>
              Weather by Open-Meteo · Map tiles by OpenFreeMap · Live rail status via RailEngine
            </span>
          </div>
        </footer>
      </div>

      {/* Mobile Floating Action Button (FAB) for quick live train / route jump */}
      {(activeTab === 'itinerary' || activeTab === 'trains') && (
        <button
          type="button"
          onClick={() =>
            activeTab === 'itinerary'
              ? handleOpenTrain(currentTrainNumber)
              : handleOpenMapForTrain(selectedTrainNumber)
          }
          className="min-[600px]:hidden fixed right-4 bottom-[86px] z-30 min-h-[52px] px-4 rounded-[18px] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] m3-elevation-3 font-semibold text-xs inline-flex items-center gap-2 active:scale-[0.97] transition-transform cursor-pointer"
        >
          {activeTab === 'itinerary' ? (
            <>
              <TrainFront className="w-5 h-5" aria-hidden="true" />
              <span>Track {currentTrainNumber}</span>
            </>
          ) : (
            <>
              <Compass className="w-5 h-5" aria-hidden="true" />
              <span>Route Map</span>
            </>
          )}
        </button>
      )}

      {/* Mobile Solid M3 Bottom Navigation Bar (< 600px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="min-[600px]:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--md-surface-container)] border-t border-[var(--md-outline-variant)]/40 m3-elevation-2 px-2 pt-2 pb-safe"
      >
        <div className="grid grid-cols-4 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectNav(item.id)}
                className="min-h-[54px] flex flex-col items-center justify-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] rounded-xl"
              >
                <span
                  className={`w-16 h-8 rounded-full flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span
                  className={`text-[11px] tracking-tight whitespace-nowrap ${
                    active
                      ? 'font-semibold text-[var(--md-on-surface)]'
                      : 'font-medium text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {item.label}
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
