import {
  AlertTriangle,
  Bus,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudFog,
  CloudRain,
  CloudSun,
  ExternalLink,
  Hotel,
  MapPin,
  Mountain,
  RefreshCw,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  TrainFront,
  Wind,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type React from 'react';
import {useEffect, useRef} from 'react';
import {HOTELS, TRAIN_LEGS, TRIP_DAYS} from '../data/tripData';
import type {TripDay, WeatherLocationId, WeatherSnapshot} from '../types/trip';
import {describeWeatherCode, formatRelativeAge, isCoolWeatherCode} from '../utils/tripUtils';
import {M3Button} from './M3Button';

interface ItineraryViewProps {
  selectedDayIndex: number;
  dayDirection: number;
  onSelectDay: (index: number) => void;
  weatherByLocation: Record<WeatherLocationId, WeatherSnapshot>;
  weatherLoading: boolean;
  onRefreshWeather: () => void;
  onOpenTrain: (trainNumber: string) => void;
  onOpenHotel: (hotelId: string) => void;
  onOpenMapForDay: (day: TripDay) => void;
  onOpenMapForTrain: (trainNumber: string) => void;
}

function WeatherGlyph({code, className}: {code: number; className?: string}) {
  if (code === 0) return <Sun className={className} aria-hidden="true" />;
  if (code <= 2) return <CloudSun className={className} aria-hidden="true" />;
  if (code === 3) return <Cloud className={className} aria-hidden="true" />;
  if (code === 45 || code === 48) return <CloudFog className={className} aria-hidden="true" />;
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
    return <Snowflake className={className} aria-hidden="true" />;
  }
  return <CloudRain className={className} aria-hidden="true" />;
}

export function ItineraryView({
  selectedDayIndex,
  dayDirection,
  onSelectDay,
  weatherByLocation,
  weatherLoading,
  onRefreshWeather,
  onOpenTrain,
  onOpenHotel,
  onOpenMapForDay,
  onOpenMapForTrain,
}: ItineraryViewProps) {
  const day = TRIP_DAYS[selectedDayIndex] || TRIP_DAYS[0];
  const weather = weatherByLocation[day.weatherLocationId];
  const dayHotel = day.hotelId ? HOTELS.find((h) => h.id === day.hotelId) : undefined;
  const dayTrains = TRAIN_LEGS.filter((t) => day.trainNumbers.includes(t.trainNumber));

  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const touchStartRef = useRef<{x: number; y: number; time: number} | null>(null);

  useEffect(() => {
    const activeChip = chipRefs.current[selectedDayIndex];
    if (activeChip) {
      activeChip.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [selectedDayIndex]);

  // Gesture-safe horizontal swipe for mobile day switching without interfering with vertical scroll
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [data-no-swipe]')) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    touchStartRef.current = {x: touch.clientX, y: touch.clientY, time: Date.now()};
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const elapsed = Date.now() - start.time;

    if (elapsed > 650) return;
    if (Math.abs(dx) < 56) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.35) return;

    if (dx < 0 && selectedDayIndex < TRIP_DAYS.length - 1) {
      onSelectDay(selectedDayIndex + 1);
    } else if (dx > 0 && selectedDayIndex > 0) {
      onSelectDay(selectedDayIndex - 1);
    }
  };

  const isTriundWeatherRisk =
    (day.weatherLocationId === 'triund' || day.weatherLocationId === 'manali') &&
    (weather.precipMaxProb >= 40 || weather.snowfallSumCm > 0);

  const weatherCool = isCoolWeatherCode(weather.weatherCode, weather.currentTempC);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Horizontal Snap-Scrolling Frosted Day Selector */}
      <div
        role="tablist"
        aria-label="Select itinerary day"
        data-no-swipe="true"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0"
      >
        {TRIP_DAYS.map((item, idx) => {
          const active = idx === selectedDayIndex;
          return (
            <button
              key={item.isoDate}
              ref={(el) => {
                chipRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              aria-current={active ? 'date' : undefined}
              onClick={() => onSelectDay(idx)}
              className={`snap-center relative overflow-hidden min-h-[58px] min-w-[84px] px-3.5 py-2 rounded-2xl flex flex-col items-center justify-center transition-all duration-150 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)] ${
                active
                  ? 'glass-panel-elevated bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'glass-btn text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-medium leading-none whitespace-nowrap">
                {active && <Check className="w-3 h-3 stroke-[2.6]" aria-hidden="true" />}
                <span>
                  {item.weekday} · D{item.dayNumber}
                </span>
              </span>
              <span className="font-mono-tabular text-sm font-semibold mt-1.5 leading-none whitespace-nowrap">
                {item.shortDate}
              </span>
            </button>
          );
        })}
      </div>

      {/* Swipeable Responsive Day Workspace */}
      <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={day.isoDate}
            initial={{opacity: 0, x: dayDirection >= 0 ? 18 : -18}}
            animate={{opacity: 1, x: 0}}
            exit={{opacity: 0, x: dayDirection >= 0 ? -14 : 14}}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start"
          >
            {/* Left Primary Column: Frosted Day Timeline Card */}
            <div className="lg:col-span-8 rounded-[26px] sm:rounded-[28px] glass-panel p-4 sm:p-7 space-y-5 sm:space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3.5 pb-4 sm:pb-5 border-b border-[var(--depth-border)]">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--md-on-surface-variant)]">
                    <span className="font-mono-tabular text-[var(--md-primary)] font-semibold">
                      Day {day.dayNumber} · {day.shortDate}, 2026 ({day.weekday})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{day.mealsIncluded}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{day.climateZone}</span>
                  </div>
                  <h2 className="font-display text-2xl sm:text-[28px] font-bold text-[var(--md-on-surface)] tracking-tight">
                    {day.chapter}
                  </h2>
                  <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                    {day.headline}
                  </p>
                </div>

                <M3Button
                  variant="tonal"
                  compact
                  onClick={() => onOpenMapForDay(day)}
                  className="self-start"
                >
                  <MapPin className="w-4 h-4 text-[var(--md-primary)]" aria-hidden="true" />
                  <span>View on Map</span>
                </M3Button>
              </div>

              {/* Frosted Semantic Alert Banner */}
              {day.notices.length > 0 && (
                <div className="space-y-3">
                  {day.notices.map((notice) => {
                    const isAmber = notice.level === 'warning';
                    const isAlpine = notice.level === 'alpine';
                    const containerClass = isAmber
                      ? 'bg-[var(--md-amber-container)] text-[var(--md-on-amber-container)]'
                      : isAlpine
                        ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
                        : 'glass-panel-sub text-[var(--md-on-surface)]';
                    return (
                      <div
                        key={notice.title}
                        className={`rounded-[20px] glass-depth-outline backdrop-blur-md p-4 flex items-start gap-3 ${containerClass}`}
                      >
                        {isAlpine ? (
                          <Mountain className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <div className="space-y-1">
                          <div className="text-sm font-bold">{notice.title}</div>
                          <p className="text-xs sm:text-sm leading-relaxed opacity-90">
                            {notice.body}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Continuous Vertical Node Timeline */}
              <ol className="relative space-y-1">
                {day.activities.map((activity, idx) => {
                  const isLast = idx === day.activities.length - 1;
                  const isHighlightedNode = idx === 0 || activity.kind === 'alert';

                  return (
                    <li
                      key={activity.id}
                      className="relative flex gap-3 sm:gap-5 pb-5 sm:pb-6 last:pb-1"
                    >
                      {/* Leading Time Column */}
                      <div className="w-16 sm:w-22 shrink-0 pt-1.5">
                        <span className="font-mono-tabular text-xs sm:text-sm font-semibold text-[var(--md-primary)]">
                          {activity.time}
                        </span>
                      </div>

                      {/* Vertical Rail & Depth-Outlined Circular Node */}
                      <div className="relative flex flex-col items-center shrink-0">
                        <span
                          className={`w-8 h-8 rounded-full glass-depth-outline flex items-center justify-center shrink-0 z-10 ${
                            isHighlightedNode
                              ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                              : 'bg-[var(--glass-surface-sub)] text-[var(--md-on-surface-variant)]'
                          }`}
                          aria-hidden="true"
                        >
                          {activity.kind === 'train' && <TrainFront className="w-4 h-4" />}
                          {activity.kind === 'bus' && <Bus className="w-4 h-4" />}
                          {activity.kind === 'stay' && <Hotel className="w-4 h-4" />}
                          {activity.kind === 'alert' && <AlertTriangle className="w-4 h-4" />}
                          {activity.kind === 'sightseeing' && <MapPin className="w-4 h-4" />}
                        </span>
                        {!isLast && (
                          <span
                            aria-hidden="true"
                            className="w-[1.5px] flex-1 mt-1.5 bg-[var(--depth-border-strong)]"
                          />
                        )}
                      </div>

                      {/* Stop Content & Frosted 44px Assist Actions */}
                      <div className="flex-1 min-w-0 pt-0.5 space-y-2">
                        <h3 className="font-display text-[15px] sm:text-base font-semibold text-[var(--md-on-surface)] leading-snug">
                          {activity.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                          {activity.detail}
                        </p>

                        {(activity.trainNumber || activity.hotelId || activity.mapsQuery) && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {activity.trainNumber && (
                              <button
                                type="button"
                                onClick={() => onOpenTrain(activity.trainNumber!)}
                                className="min-h-[44px] px-3.5 py-1.5 rounded-full glass-btn text-[var(--md-primary)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                              >
                                <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Track {activity.trainNumber}</span>
                              </button>
                            )}
                            {activity.hotelId && (
                              <button
                                type="button"
                                onClick={() => onOpenHotel(activity.hotelId!)}
                                className="min-h-[44px] px-3.5 py-1.5 rounded-full glass-btn text-[var(--md-on-surface)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                              >
                                <Hotel className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Stay Details</span>
                              </button>
                            )}
                            {activity.mapsQuery && (
                              <a
                                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                  activity.mapsQuery,
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="min-h-[44px] px-3.5 py-1.5 rounded-full glass-btn text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Directions</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {/* Day Stepper Footer + Subtle Mobile Swipe Hint */}
              <div className="flex items-center justify-between gap-2 pt-4 border-t border-[var(--depth-border)]">
                <M3Button
                  variant="tonal"
                  compact
                  disabled={selectedDayIndex === 0}
                  onClick={() => onSelectDay(Math.max(0, selectedDayIndex - 1))}
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Prev</span>
                </M3Button>

                <div className="text-center">
                  <div className="font-mono-tabular text-xs font-semibold text-[var(--md-on-surface)]">
                    Day {selectedDayIndex + 1} / {TRIP_DAYS.length}
                  </div>
                  <div className="text-[11px] text-[var(--md-on-surface-variant)] sm:hidden">
                    Swipe to switch day
                  </div>
                </div>

                <M3Button
                  variant="tonal"
                  compact
                  disabled={selectedDayIndex === TRIP_DAYS.length - 1}
                  onClick={() => onSelectDay(Math.min(TRIP_DAYS.length - 1, selectedDayIndex + 1))}
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </M3Button>
              </div>
            </div>

            {/* Right Companion Column: Frosted Weather, Rail Legs & Stay Cards */}
            <aside className="lg:col-span-4 space-y-4 sm:space-y-6">
              {/* Condition-Tinted Frosted Weather Card */}
              <section
                className={`rounded-[26px] sm:rounded-[28px] glass-panel p-5 sm:p-6 space-y-4 sm:space-y-5 ${
                  weatherCool
                    ? 'bg-[var(--md-weather-cool)] text-[var(--md-on-weather-cool)]'
                    : 'bg-[var(--md-weather-warm)] text-[var(--md-on-weather-warm)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium opacity-80">
                      Destination Weather · {weather.elevationM} m
                    </div>
                    <h3 className="font-display text-lg font-bold mt-0.5">{weather.name}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={onRefreshWeather}
                    aria-label="Refresh Open-Meteo weather forecast"
                    className="min-h-[44px] min-w-[44px] -mt-1 -mr-1 rounded-full glass-btn flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
                  >
                    <RefreshCw className={`w-4 h-4 ${weatherLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="font-mono-tabular text-5xl font-bold leading-none tracking-tight">
                      {Math.round(weather.currentTempC)}°
                    </div>
                    <div className="text-sm font-medium mt-2">
                      {describeWeatherCode(weather.weatherCode)}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <WeatherGlyph code={weather.weatherCode} className="w-10 h-10 opacity-90" />
                    <div className="text-right font-mono-tabular text-xs opacity-85">
                      <div>
                        L {Math.round(weather.minC)}° · H {Math.round(weather.maxC)}°
                      </div>
                      <div>Feels {Math.round(weather.feelsLikeC)}°C</div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-4 border-t border-current/15 text-xs font-medium">
                  <div className="flex items-center gap-2">
                    <CloudRain className="w-4 h-4 opacity-80" aria-hidden="true" />
                    <span className="font-mono-tabular">Rain {weather.precipMaxProb}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Wind className="w-4 h-4 opacity-80" aria-hidden="true" />
                    <span className="font-mono-tabular">{weather.windKmh} km/h</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Sunrise className="w-4 h-4 opacity-80" aria-hidden="true" />
                    <span className="font-mono-tabular">{weather.sunrise}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Sunset className="w-4 h-4 opacity-80" aria-hidden="true" />
                    <span className="font-mono-tabular">{weather.sunset}</span>
                  </div>
                </div>

                {isTriundWeatherRisk && (
                  <div className="rounded-2xl glass-depth-outline p-3.5 bg-black/10 dark:bg-black/25 flex items-start gap-2.5">
                    <Snowflake className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="text-xs leading-relaxed">
                      Alpine watch:{' '}
                      {weather.snowfallSumCm > 0
                        ? `${weather.snowfallSumCm} cm snowfall`
                        : `${weather.precipMaxProb}% precip`}{' '}
                      indicated near {weather.elevationM} m. Triund trek reschedules in rain or
                      snow.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] opacity-75">
                  <span>Open-Meteo (90m DEM)</span>
                  <span>{formatRelativeAge(weather.fetchedAt)}</span>
                </div>
              </section>

              {/* Frosted Rail Legs Card */}
              {dayTrains.length > 0 && (
                <section className="rounded-[26px] sm:rounded-[28px] glass-panel p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                      Rail Legs · {day.shortDate}
                    </h3>
                    <TrainFront className="w-5 h-5 text-[var(--md-primary)]" aria-hidden="true" />
                  </div>

                  <div className="space-y-3.5">
                    {dayTrains.map((leg) => (
                      <div
                        key={leg.trainNumber}
                        className="rounded-[20px] glass-panel-sub p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-sm font-bold text-[var(--md-primary)]">
                            {leg.trainNumber}
                          </span>
                          <span className="font-mono-tabular text-xs font-medium text-[var(--md-on-surface-variant)]">
                            {leg.departureTime} – {leg.arrivalTime}
                          </span>
                        </div>

                        <div className="text-sm font-semibold text-[var(--md-on-surface)]">
                          {leg.name}
                        </div>

                        <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold text-[var(--md-on-surface)]">
                          <span>{leg.originCode}</span>
                          <span
                            aria-hidden="true"
                            className="flex-1 border-b-2 border-dotted border-[var(--depth-border-strong)]"
                          />
                          <span className="text-[11px] font-normal text-[var(--md-on-surface-variant)]">
                            {leg.durationLabel}
                          </span>
                          <span
                            aria-hidden="true"
                            className="flex-1 border-b-2 border-dotted border-[var(--depth-border-strong)]"
                          />
                          <span>{leg.destinationCode}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <M3Button
                            variant="tonal"
                            compact
                            onClick={() => onOpenTrain(leg.trainNumber)}
                          >
                            Live Status
                          </M3Button>
                          <M3Button
                            variant="outlined"
                            compact
                            onClick={() => onOpenMapForTrain(leg.trainNumber)}
                          >
                            Show Route
                          </M3Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Frosted Scheduled Property Card */}
              {dayHotel && (
                <section className="rounded-[26px] sm:rounded-[28px] glass-panel p-5 sm:p-6 space-y-3">
                  <div className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                    Scheduled Property · {dayHotel.city}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                    {dayHotel.name}
                  </h3>
                  <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                    {dayHotel.neighborhood} · {dayHotel.sharingBasis}
                  </p>
                  <div className="text-xs font-mono-tabular text-[var(--md-on-surface-variant)]">
                    In {dayHotel.checkIn}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <M3Button variant="tonal" compact onClick={() => onOpenHotel(dayHotel.id)}>
                      Stay Details
                    </M3Button>
                    <a
                      href={dayHotel.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-4 rounded-full glass-btn text-xs font-semibold text-[var(--md-primary)] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </section>
              )}
            </aside>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
