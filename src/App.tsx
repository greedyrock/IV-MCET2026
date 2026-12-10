import {Backpack, CalendarDays, Compass, TrainFront} from 'lucide-react';
import {useCallback, useMemo, useState} from 'react';
import {BackdropStage} from './components/BackdropStage';
import {EssentialsView} from './components/EssentialsView';
import {ItineraryView} from './components/ItineraryView';
import {LiveTripBanner} from './components/LiveTripBanner';
import {OfflineNotice, PWAInstallButton} from './components/PWAInstallButton';
import {RouteMapView} from './components/RouteMapView';
import {TrainsView} from './components/TrainsView';
import {HOTELS, TRAIN_LEGS, TRIP_DAYS} from './data/tripData';
import {useTripLiveData} from './hooks/useTripLiveData';
import type {AppTab, TripDay} from './types/trip';

const NAV_ITEMS: {id: AppTab; label: string; icon: typeof CalendarDays}[] = [
  {id: 'itinerary', label: 'Itinerary', icon: CalendarDays},
  {id: 'map', label: 'Route Map', icon: Compass},
  {id: 'trains', label: 'Trains', icon: TrainFront},
  {id: 'essentials', label: 'Essentials', icon: Backpack},
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('itinerary');
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [selectedTrainNumber, setSelectedTrainNumber] = useState(TRAIN_LEGS[0].trainNumber);
  const [focusedHotelId, setFocusedHotelId] = useState<string | null>(null);
  const [mapFocus, setMapFocus] = useState<{coords: [number, number]; label: string} | null>(null);
  const [simulatedTimestamp, setSimulatedTimestamp] = useState<number | null>(null);

  const {
    weatherByLocation,
    weatherLoading,
    refreshWeather,
    trainStatusMap,
    loadingTrainMap,
    fetchTrainStatus,
  } = useTripLiveData();

  const currentDay = TRIP_DAYS[selectedDayIndex] || TRIP_DAYS[0];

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

  const handleOpenMapForDay = useCallback((day: TripDay) => {
    if (day.hotelId) {
      const hotel = HOTELS.find((h) => h.id === day.hotelId);
      if (hotel) {
        setMapFocus({coords: hotel.coords, label: `${day.chapter} (${hotel.name})`});
        setActiveTab('map');
        return;
      }
    }
    if (day.trainNumbers.length > 0) {
      const leg = TRAIN_LEGS.find((t) => t.trainNumber === day.trainNumbers[0]);
      if (leg) {
        setMapFocus({
          coords: leg.stops[0].coords,
          label: `${leg.trainNumber} · ${leg.originName}`,
        });
        setActiveTab('map');
        return;
      }
    }
    setMapFocus(null);
    setActiveTab('map');
  }, []);

  const backdropAlt = useMemo(
    () => `${currentDay.chapter} destination atmosphere`,
    [currentDay.chapter],
  );

  return (
    <div className="min-h-screen flex flex-col relative text-[#F4F6FA]">
      <BackdropStage
        imageSrc={currentDay.backdropImage}
        fallbackGradient={currentDay.fallbackGradient}
        alt={backdropAlt}
      />

      {/* Top Navigation Bar (Strict 3-zone contract on desktop, compact <=52px on mobile) */}
      <header className="sticky top-0 z-30 h-[52px] lg:h-[64px] border-b border-white/10 bg-[#080B10]/75 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('itinerary');
            }}
            className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#F4F6FA] whitespace-nowrap shrink-0"
          >
            RailTour 2026
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#F4F6FA] border-[#E5A93C]'
                      : 'text-[#9BA6B8] border-transparent hover:text-[#F4F6FA]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <PWAInstallButton onOpenTrains={() => setActiveTab('trains')} />
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main id="top" className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-28 lg:pb-12 space-y-6">
        {activeTab === 'itinerary' && (
          <>
            <LiveTripBanner
              simulatedTimestamp={simulatedTimestamp}
              onSimulateTimestamp={setSimulatedTimestamp}
              onJumpToDay={setSelectedDayIndex}
              onOpenTrain={handleOpenTrain}
              onOpenMap={() => setActiveTab('map')}
            />
            <ItineraryView
              selectedDayIndex={selectedDayIndex}
              onSelectDay={setSelectedDayIndex}
              weatherByLocation={weatherByLocation}
              weatherLoading={weatherLoading}
              onRefreshWeather={refreshWeather}
              onOpenTrain={handleOpenTrain}
              onOpenHotel={handleOpenHotel}
              onOpenMapForDay={handleOpenMapForDay}
            />
          </>
        )}

        {activeTab === 'map' && (
          <RouteMapView
            focusCoords={mapFocus?.coords ?? null}
            focusLabel={mapFocus?.label ?? null}
            weatherByLocation={weatherByLocation}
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
          />
        )}

        {activeTab === 'essentials' && (
          <EssentialsView
            focusedHotelId={focusedHotelId}
            onClearFocusedHotel={() => setFocusedHotelId(null)}
            weatherByLocation={weatherByLocation}
          />
        )}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden lg:block border-t border-white/10 py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-[#9BA6B8]">
          <span>
            Unofficial Student Travel Companion · Dec 16 - Dec 31, 2026 (TVC Closed-Loop Circuit)
          </span>
          <span>Weather by Open-Meteo · Map tiles by OpenFreeMap · Rail proxy via TrainTrack</span>
        </div>
      </footer>

      {/* Mobile Floating Liquid Glass Bottom Dock (Thumb Zone, <= 64px height) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-3 left-3 right-3 z-40 glass-dock rounded-2xl px-1.5 py-1 pb-safe"
      >
        <div className="grid grid-cols-4 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({top: 0, behavior: 'smooth'});
                }}
                className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  active ? 'text-[#E5A93C] bg-white/[0.08]' : 'text-[#9BA6B8]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[10px] font-medium tracking-tight mt-1 whitespace-nowrap">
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
