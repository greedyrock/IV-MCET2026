import {
  AlertTriangle,
  Bus,
  CloudRain,
  ExternalLink,
  Hotel,
  MapPin,
  Mountain,
  RefreshCw,
  Snowflake,
  Sunrise,
  Sunset,
  TrainFront,
  Wind,
} from 'lucide-react';
import {HOTELS, TRAIN_LEGS, TRIP_DAYS} from '../data/tripData';
import type {TripDay, WeatherLocationId, WeatherSnapshot} from '../types/trip';
import {describeWeatherCode, formatRelativeAge} from '../utils/tripUtils';

interface ItineraryViewProps {
  selectedDayIndex: number;
  onSelectDay: (index: number) => void;
  weatherByLocation: Record<WeatherLocationId, WeatherSnapshot>;
  weatherLoading: boolean;
  onRefreshWeather: () => void;
  onOpenTrain: (trainNumber: string) => void;
  onOpenHotel: (hotelId: string) => void;
  onOpenMapForDay: (day: TripDay) => void;
}

export function ItineraryView({
  selectedDayIndex,
  onSelectDay,
  weatherByLocation,
  weatherLoading,
  onRefreshWeather,
  onOpenTrain,
  onOpenHotel,
  onOpenMapForDay,
}: ItineraryViewProps) {
  const day = TRIP_DAYS[selectedDayIndex] || TRIP_DAYS[0];
  const weather = weatherByLocation[day.weatherLocationId];
  const dayHotel = day.hotelId ? HOTELS.find((h) => h.id === day.hotelId) : undefined;
  const dayTrains = TRAIN_LEGS.filter((t) => day.trainNumbers.includes(t.trainNumber));

  const isTriundWeatherRisk =
    (day.weatherLocationId === 'triund' || day.weatherLocationId === 'manali') &&
    (weather.precipMaxProb >= 40 || weather.snowfallSumCm > 0);

  return (
    <div className="space-y-6">
      {/* Horizontal 16-day selector strip */}
      <div
        role="tablist"
        aria-label="Select itinerary day"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        {TRIP_DAYS.map((item, idx) => {
          const active = idx === selectedDayIndex;
          return (
            <button
              key={item.isoDate}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectDay(idx)}
              className={`min-h-[54px] min-w-[78px] px-3.5 py-2 rounded-2xl flex flex-col items-center justify-center transition-all shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#E5A93C] text-[#080B10] shadow-lg'
                  : 'glass-panel-subtle text-[#C7D0DE] hover:bg-white/10'
              }`}
            >
              <span
                className={`text-[11px] font-medium leading-none ${
                  active ? 'text-[#080B10]/80' : 'text-[#9BA6B8]'
                }`}
              >
                {item.weekday} · D{item.dayNumber}
              </span>
              <span className="font-mono-tabular text-sm font-semibold mt-1 leading-none whitespace-nowrap">
                {item.shortDate}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main 2-column desktop / stacked mobile workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Primary Day Timeline */}
        <div className="lg:col-span-8 glass-panel rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-white/10">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9BA6B8]">
                <span className="font-mono-tabular text-[#E5A93C] font-medium">
                  Day {day.dayNumber} · {day.shortDate}, 2026 ({day.weekday})
                </span>
                <span aria-hidden="true">·</span>
                <span>{day.mealsIncluded}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{day.climateZone} climate</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F6FA]">
                {day.chapter}
              </h2>
              <p className="text-sm text-[#C7D0DE]">{day.headline}</p>
            </div>

            <button
              type="button"
              onClick={() => onOpenMapForDay(day)}
              className="glass-control min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] flex items-center gap-2 whitespace-nowrap shrink-0 self-start cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
              <span>View on Map</span>
            </button>
          </div>

          {/* Operational Notices from PDF */}
          {day.notices.length > 0 && (
            <div className="space-y-3">
              {day.notices.map((notice) => (
                <div
                  key={notice.title}
                  className="rounded-2xl p-4 bg-white/[0.04] border border-white/12 flex items-start gap-3"
                >
                  {notice.level === 'alpine' ? (
                    <Mountain className="w-5 h-5 text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        notice.level === 'warning' ? 'text-[#E5A93C]' : 'text-[#9BA6B8]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-[#F4F6FA]">{notice.title}</div>
                    <p className="text-sm text-[#C7D0DE] leading-relaxed">{notice.body}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Chronological Timeline */}
          <ol className="divide-y divide-white/10">
            {day.activities.map((activity) => (
              <li key={activity.id} className="py-5 first:pt-1 last:pb-1">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-5">
                  <div className="sm:w-28 shrink-0">
                    <span className="font-mono-tabular text-sm font-medium text-[#E5A93C]">
                      {activity.time}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base font-semibold text-[#F4F6FA] leading-snug">
                        {activity.title}
                      </h3>
                      <span className="text-[#9BA6B8] shrink-0 mt-0.5" aria-hidden="true">
                        {activity.kind === 'train' && <TrainFront className="w-4 h-4" />}
                        {activity.kind === 'bus' && <Bus className="w-4 h-4" />}
                        {activity.kind === 'stay' && <Hotel className="w-4 h-4" />}
                        {activity.kind === 'alert' && (
                          <AlertTriangle className="w-4 h-4 text-[#E5A93C]" />
                        )}
                      </span>
                    </div>

                    <p className="text-sm text-[#9BA6B8] leading-relaxed">{activity.detail}</p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {activity.trainNumber && (
                        <button
                          type="button"
                          onClick={() => onOpenTrain(activity.trainNumber!)}
                          className="text-xs font-medium text-[#E5A93C] hover:underline flex items-center gap-1.5 cursor-pointer"
                        >
                          <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Track Train {activity.trainNumber}</span>
                        </button>
                      )}
                      {activity.hotelId && (
                        <button
                          type="button"
                          onClick={() => onOpenHotel(activity.hotelId!)}
                          className="text-xs font-medium text-[#C7D0DE] hover:text-[#F4F6FA] hover:underline flex items-center gap-1.5 cursor-pointer"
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
                          className="text-xs font-medium text-[#9BA6B8] hover:text-[#F4F6FA] hover:underline flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Directions</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          {/* Next / Previous Day Controls */}
          <div className="flex items-center justify-between pt-4 border-t border-white/10">
            <button
              type="button"
              disabled={selectedDayIndex === 0}
              onClick={() => onSelectDay(Math.max(0, selectedDayIndex - 1))}
              className="glass-control min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              Previous Day
            </button>
            <span className="font-mono-tabular text-xs text-[#9BA6B8]">
              {selectedDayIndex + 1} / {TRIP_DAYS.length}
            </span>
            <button
              type="button"
              disabled={selectedDayIndex === TRIP_DAYS.length - 1}
              onClick={() => onSelectDay(Math.min(TRIP_DAYS.length - 1, selectedDayIndex + 1))}
              className="glass-control min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              Next Day
            </button>
          </div>
        </div>

        {/* Right Companion Column: Elevation-Aware Weather, Stay & Active Rail Legs */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Weather Card */}
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#9BA6B8]">
                  Destination Weather · {weather.elevationM} m elev
                </div>
                <h3 className="font-display text-lg font-semibold text-[#F4F6FA] mt-0.5">
                  {weather.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={onRefreshWeather}
                aria-label="Refresh Open-Meteo forecast"
                className="glass-control min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#C7D0DE] cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 ${weatherLoading ? 'animate-spin text-[#E5A93C]' : ''}`}
                />
              </button>
            </div>

            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="font-mono-tabular text-4xl font-semibold text-[#F4F6FA] leading-none">
                  {Math.round(weather.currentTempC)}°C
                </div>
                <div className="text-sm text-[#C7D0DE] mt-2">
                  {describeWeatherCode(weather.weatherCode)}
                </div>
              </div>
              <div className="text-right font-mono-tabular text-xs text-[#9BA6B8] space-y-1">
                <div>
                  Low {Math.round(weather.minC)}° · High {Math.round(weather.maxC)}°
                </div>
                <div>Feels like {Math.round(weather.feelsLikeC)}°C</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/10 text-xs text-[#C7D0DE]">
              <div className="flex items-center gap-2">
                <CloudRain className="w-4 h-4 text-[#9BA6B8]" aria-hidden="true" />
                <span className="font-mono-tabular">Rain {weather.precipMaxProb}%</span>
              </div>
              <div className="flex items-center gap-2">
                <Wind className="w-4 h-4 text-[#9BA6B8]" aria-hidden="true" />
                <span className="font-mono-tabular">{weather.windKmh} km/h</span>
              </div>
              <div className="flex items-center gap-2">
                <Sunrise className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
                <span className="font-mono-tabular">{weather.sunrise}</span>
              </div>
              <div className="flex items-center gap-2">
                <Sunset className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
                <span className="font-mono-tabular">{weather.sunset}</span>
              </div>
            </div>

            {isTriundWeatherRisk && (
              <div className="rounded-2xl p-3.5 bg-[#60A5FA]/10 border border-[#60A5FA]/25 flex items-start gap-2.5">
                <Snowflake className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs text-[#DCEAFE] leading-relaxed">
                  Alpine watch: {weather.snowfallSumCm > 0 ? `${weather.snowfallSumCm} cm snowfall` : `${weather.precipMaxProb}% precip`} indicated near {weather.elevationM} m. Triund trek reschedules during rain or snowfall.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-[#9BA6B8] pt-1">
              <span>Open-Meteo (90m DEM)</span>
              <span>{formatRelativeAge(weather.fetchedAt)}</span>
            </div>
          </section>

          {/* Associated Hotel / Camp Card */}
          {dayHotel && (
            <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-3">
              <div className="text-xs text-[#9BA6B8]">Scheduled Property · {dayHotel.city}</div>
              <h3 className="font-display text-lg font-semibold text-[#F4F6FA]">{dayHotel.name}</h3>
              <p className="text-xs text-[#C7D0DE] leading-relaxed">
                {dayHotel.neighborhood} · {dayHotel.sharingBasis}
              </p>
              <div className="text-xs text-[#9BA6B8] font-mono-tabular">
                In {dayHotel.checkIn}
              </div>
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenHotel(dayHotel.id)}
                  className="glass-control min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] cursor-pointer"
                >
                  Stay Details
                </button>
                <a
                  href={dayHotel.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-[#E5A93C] hover:underline flex items-center gap-1"
                >
                  <span>Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </section>
          )}

          {/* Active Day Train Legs Quick Jump */}
          {dayTrains.length > 0 && (
            <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="text-xs text-[#9BA6B8]">Rail Legs on {day.shortDate}</div>
              <div className="divide-y divide-white/10">
                {dayTrains.map((leg) => (
                  <div key={leg.trainNumber} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-sm font-semibold text-[#E5A93C]">
                        {leg.trainNumber}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#9BA6B8]">
                        {leg.originCode} {leg.departureTime} - {leg.destinationCode}{' '}
                        {leg.arrivalTime}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-[#F4F6FA]">{leg.name}</div>
                    <button
                      type="button"
                      onClick={() => onOpenTrain(leg.trainNumber)}
                      className="text-xs font-medium text-[#C7D0DE] hover:text-[#E5A93C] transition-colors cursor-pointer"
                    >
                      Open Live Status & Wake-Up Alarm
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
