import {
  AlertTriangle,
  Bus,
  Check,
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

  const isTriundWeatherRisk =
    (day.weatherLocationId === 'triund' || day.weatherLocationId === 'manali') &&
    (weather.precipMaxProb >= 40 || weather.snowfallSumCm > 0);

  const weatherCool = isCoolWeatherCode(weather.weatherCode, weather.currentTempC);

  return (
    <div className="space-y-6">
      {/* Horizontal M3 Filter Chip Day Selector */}
      <div
        role="tablist"
        aria-label="Select itinerary day"
        className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1"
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
              className={`relative overflow-hidden min-h-[58px] min-w-[88px] px-4 py-2 rounded-2xl flex flex-col items-center justify-center transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)] ${
                active
                  ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                  : 'bg-[var(--md-surface-container-low)] text-[var(--md-on-surface-variant)] border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-medium leading-none">
                {active && <Check className="w-3 h-3 stroke-[2.6]" aria-hidden="true" />}
                <span>
                  {item.weekday} · D{item.dayNumber}
                </span>
              </span>
              <span className="font-mono-tabular text-sm font-semibold mt-1.5 leading-none whitespace-nowrap">
                {item.shortDate}
              </span>
              {active && (
                <span
                  aria-hidden="true"
                  className="m3-chip-gradient-bar absolute bottom-0 left-3 right-3 h-[3px] rounded-full"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Main Responsive Workspace: Single column < 1000px, Timeline + Side Column >= 1000px */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={day.isoDate}
          initial={{opacity: 0, x: dayDirection >= 0 ? 22 : -22}}
          animate={{opacity: 1, x: 0}}
          exit={{opacity: 0, x: dayDirection >= 0 ? -18 : 18}}
          transition={{duration: 0.24, ease: [0.2, 0, 0, 1]}}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Left Primary Column: Day Timeline Tonal Card */}
          <div className="lg:col-span-8 rounded-[28px] bg-[var(--md-surface-container)] p-6 sm:p-7 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-[var(--md-outline-variant)]">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--md-on-surface-variant)]">
                  <span className="font-mono-tabular text-[var(--md-primary)] font-semibold">
                    Day {day.dayNumber} · {day.shortDate}, 2026 ({day.weekday})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{day.mealsIncluded}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{day.climateZone} climate</span>
                </div>
                <h2 className="font-display text-2xl sm:text-[28px] font-bold text-[var(--md-on-surface)] tracking-tight">
                  {day.chapter}
                </h2>
                <p className="text-sm text-[var(--md-on-surface-variant)]">{day.headline}</p>
              </div>

              <M3Button
                variant="tonal"
                compact
                onClick={() => onOpenMapForDay(day)}
                className="self-start"
              >
                <MapPin className="w-4 h-4" aria-hidden="true" />
                <span>View on Map</span>
              </M3Button>
            </div>

            {/* Alert Banner (Solid Tertiary / Amber Container, Zero Outline) */}
            {day.notices.length > 0 && (
              <div className="space-y-3">
                {day.notices.map((notice) => {
                  const isAmber = notice.level === 'warning';
                  const isAlpine = notice.level === 'alpine';
                  const containerClass = isAmber
                    ? 'bg-[var(--md-amber-container)] text-[var(--md-on-amber-container)]'
                    : isAlpine
                      ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
                      : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)]';
                  return (
                    <div
                      key={notice.title}
                      className={`rounded-[20px] p-4 sm:p-5 flex items-start gap-3.5 ${containerClass}`}
                    >
                      {isAlpine ? (
                        <Mountain className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="space-y-1">
                        <div className="text-sm font-bold">{notice.title}</div>
                        <p className="text-sm leading-relaxed opacity-90">{notice.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Material 3 Continuous Vertical Node Timeline */}
            <ol className="relative space-y-1">
              {day.activities.map((activity, idx) => {
                const isLast = idx === day.activities.length - 1;
                const isHighlightedNode = idx === 0 || activity.kind === 'alert';

                return (
                  <li key={activity.id} className="relative flex gap-4 sm:gap-5 pb-6 last:pb-1">
                    {/* Leading Time Column */}
                    <div className="w-20 sm:w-24 shrink-0 pt-1">
                      <span className="font-mono-tabular text-xs sm:text-sm font-semibold text-[var(--md-primary)]">
                        {activity.time}
                      </span>
                    </div>

                    {/* Vertical Timeline Rail & Solid Circular Node */}
                    <div className="relative flex flex-col items-center shrink-0">
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 ${
                          isHighlightedNode
                            ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                            : 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]'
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
                          className="w-[2px] flex-1 mt-1 bg-[var(--md-outline-variant)]"
                        />
                      )}
                    </div>

                    {/* Stop Content & Assist Actions */}
                    <div className="flex-1 min-w-0 pt-0.5 space-y-2">
                      <h3 className="font-display text-base font-semibold text-[var(--md-on-surface)] leading-snug">
                        {activity.title}
                      </h3>
                      <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                        {activity.detail}
                      </p>

                      {(activity.trainNumber || activity.hotelId || activity.mapsQuery) && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {activity.trainNumber && (
                            <button
                              type="button"
                              onClick={() => onOpenTrain(activity.trainNumber!)}
                              className="min-h-[36px] px-3.5 py-1 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-primary)] hover:bg-[var(--md-surface-container-highest)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Track Train {activity.trainNumber}</span>
                            </button>
                          )}
                          {activity.hotelId && (
                            <button
                              type="button"
                              onClick={() => onOpenHotel(activity.hotelId!)}
                              className="min-h-[36px] px-3.5 py-1 rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Hotel className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Hotel Details</span>
                            </button>
                          )}
                          {activity.mapsQuery && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                activity.mapsQuery,
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="min-h-[36px] px-3.5 py-1 rounded-full border border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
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

            {/* Day Stepper Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-[var(--md-outline-variant)]">
              <M3Button
                variant="outlined"
                compact
                disabled={selectedDayIndex === 0}
                onClick={() => onSelectDay(Math.max(0, selectedDayIndex - 1))}
              >
                Previous Day
              </M3Button>
              <span className="font-mono-tabular text-xs font-medium text-[var(--md-on-surface-variant)]">
                {selectedDayIndex + 1} / {TRIP_DAYS.length}
              </span>
              <M3Button
                variant="tonal"
                compact
                disabled={selectedDayIndex === TRIP_DAYS.length - 1}
                onClick={() => onSelectDay(Math.min(TRIP_DAYS.length - 1, selectedDayIndex + 1))}
              >
                Next Day
              </M3Button>
            </div>
          </div>

          {/* Right Companion Column: Weather Card, Rail Legs Card & Stay Card */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Condition-Tinted Solid Tonal Weather Card */}
            <section
              className={`rounded-[28px] p-6 space-y-5 ${
                weatherCool
                  ? 'bg-[var(--md-weather-cool)] text-[var(--md-on-weather-cool)]'
                  : 'bg-[var(--md-weather-warm)] text-[var(--md-on-weather-warm)]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium opacity-80">
                    Destination Weather · {weather.elevationM} m elev
                  </div>
                  <h3 className="font-display text-lg font-bold mt-0.5">{weather.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={onRefreshWeather}
                  aria-label="Refresh Open-Meteo weather forecast"
                  className="min-h-[48px] min-w-[48px] -mt-1.5 -mr-1.5 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
                >
                  <RefreshCw className={`w-5 h-5 ${weatherLoading ? 'animate-spin' : ''}`} />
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
                <div className="rounded-2xl p-3.5 bg-black/10 dark:bg-black/25 flex items-start gap-2.5">
                  <Snowflake className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-xs leading-relaxed">
                    Alpine watch:{' '}
                    {weather.snowfallSumCm > 0
                      ? `${weather.snowfallSumCm} cm snowfall`
                      : `${weather.precipMaxProb}% precip`}{' '}
                    indicated near {weather.elevationM} m. Triund trek reschedules in rain or snow.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] opacity-75">
                <span>Open-Meteo (90m DEM)</span>
                <span>{formatRelativeAge(weather.fetchedAt)}</span>
              </div>
            </section>

            {/* Rail Legs Card (Dotted Route Connector, Live Status + Map Actions Only) */}
            {dayTrains.length > 0 && (
              <section className="rounded-[28px] bg-[var(--md-surface-container)] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                    Rail Legs · {day.shortDate}
                  </h3>
                  <TrainFront className="w-5 h-5 text-[var(--md-primary)]" aria-hidden="true" />
                </div>

                <div className="space-y-4">
                  {dayTrains.map((leg) => (
                    <div
                      key={leg.trainNumber}
                      className="rounded-[20px] bg-[var(--md-surface-container-high)] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-sm font-bold text-[var(--md-primary)]">
                          {leg.trainNumber}
                        </span>
                        <span className="font-mono-tabular text-xs font-medium text-[var(--md-on-surface-variant)]">
                          {leg.departureTime} - {leg.arrivalTime}
                        </span>
                      </div>

                      <div className="text-sm font-semibold text-[var(--md-on-surface)]">
                        {leg.name}
                      </div>

                      {/* Dotted Route Line Between Origin and Destination Codes */}
                      <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold text-[var(--md-on-surface)]">
                        <span>{leg.originCode}</span>
                        <span
                          aria-hidden="true"
                          className="flex-1 border-b-2 border-dotted border-[var(--md-outline)]"
                        />
                        <span className="text-[11px] font-normal text-[var(--md-on-surface-variant)]">
                          {leg.durationLabel}
                        </span>
                        <span
                          aria-hidden="true"
                          className="flex-1 border-b-2 border-dotted border-[var(--md-outline)]"
                        />
                        <span>{leg.destinationCode}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 pt-1">
                        <M3Button
                          variant="text"
                          compact
                          onClick={() => onOpenTrain(leg.trainNumber)}
                        >
                          Open Live Status
                        </M3Button>
                        <M3Button
                          variant="text"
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

            {/* Scheduled Property Tonal Card */}
            {dayHotel && (
              <section className="rounded-[28px] bg-[var(--md-surface-container)] p-6 space-y-3">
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
                    className="min-h-[40px] px-3 rounded-full text-xs font-semibold text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center gap-1.5 transition-colors"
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
  );
}
