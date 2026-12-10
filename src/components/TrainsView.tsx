import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Compass,
  RefreshCw,
  TrainFront,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {TRAIN_LEGS} from '../data/tripData';
import type {OvernightCoachClass, TrainStatusSnapshot} from '../types/trip';
import {decodeOvernightBerth, formatRelativeAge} from '../utils/tripUtils';
import {M3Button} from './M3Button';

interface TrainsViewProps {
  selectedTrainNumber: string;
  onSelectTrain: (trainNumber: string) => void;
  trainStatusMap: Record<string, TrainStatusSnapshot>;
  loadingTrainMap: Record<string, boolean>;
  onFetchTrainStatus: (trainNumber: string, force?: boolean) => void | Promise<void>;
  onOpenMapForTrain: (trainNumber: string) => void;
}

const CHECKLIST_STORAGE_KEY = 'ivmcet26_station_checklists_v1';
const LEGACY_CHECKLIST_KEY = 'railtour26_station_checklists_v1';
const MY_BERTH_STORAGE_KEY = 'ivmcet26_my_berth_v1';
const LEGACY_BERTH_KEY = 'railtour26_my_berth_v1';

interface SavedBerth {
  coachClass: OvernightCoachClass;
  coachCode: string;
  berthNumber: string;
}

export function TrainsView({
  selectedTrainNumber,
  onSelectTrain,
  trainStatusMap,
  loadingTrainMap,
  onFetchTrainStatus,
  onOpenMapForTrain,
}: TrainsViewProps) {
  const activeLeg = useMemo(
    () => TRAIN_LEGS.find((t) => t.trainNumber === selectedTrainNumber) || TRAIN_LEGS[0],
    [selectedTrainNumber],
  );

  const [checklists, setChecklists] = useState<Record<string, boolean>>(() => {
    try {
      const raw =
        localStorage.getItem(CHECKLIST_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_CHECKLIST_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [savedBerth, setSavedBerth] = useState<SavedBerth>(() => {
    try {
      const raw =
        localStorage.getItem(MY_BERTH_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_BERTH_KEY);
      return raw
        ? (JSON.parse(raw) as SavedBerth)
        : {coachClass: 'SL', coachCode: 'S4', berthNumber: '43'};
    } catch {
      return {coachClass: 'SL', coachCode: 'S4', berthNumber: '43'};
    }
  });

  const autoFetchedRef = useRef<Set<string>>(new Set());

  // Trigger cached RailEngine fetch once per uncached train leg
  useEffect(() => {
    const num = activeLeg.trainNumber;
    if (!trainStatusMap[num] && !loadingTrainMap[num] && !autoFetchedRef.current.has(num)) {
      autoFetchedRef.current.add(num);
      void onFetchTrainStatus(num, false);
    }
  }, [activeLeg.trainNumber, trainStatusMap, loadingTrainMap, onFetchTrainStatus]);

  const status = trainStatusMap[activeLeg.trainNumber];
  const isLoading = Boolean(loadingTrainMap[activeLeg.trainNumber]);

  const toggleChecklist = (key: string) => {
    setChecklists((prev) => {
      const next = {...prev, [key]: !prev[key]};
      try {
        localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const updateSavedBerth = (patch: Partial<SavedBerth>) => {
    setSavedBerth((prev) => {
      const next = {...prev, ...patch};
      try {
        localStorage.setItem(MY_BERTH_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const parsedBerthNum = Number.parseInt(savedBerth.berthNumber, 10);
  const decodedBerth = useMemo(
    () => decodeOvernightBerth(savedBerth.coachClass, parsedBerthNum),
    [savedBerth.coachClass, parsedBerthNum],
  );

  // Build visual bay slots for overnight coaches (SL / 3AC / 3E / 2AC only)
  const bayLayout = useMemo(() => {
    if (!decodedBerth) return null;
    const is2AC = decodedBerth.coachClass === '2AC';
    const baySize = is2AC ? 6 : 8;
    const bayStart = (decodedBerth.bayNumber - 1) * baySize + 1;
    const mainSlots = is2AC
      ? [
          {num: bayStart, label: 'L'},
          {num: bayStart + 1, label: 'U'},
          {num: bayStart + 2, label: 'L'},
          {num: bayStart + 3, label: 'U'},
        ]
      : [
          {num: bayStart, label: 'L'},
          {num: bayStart + 1, label: 'M'},
          {num: bayStart + 2, label: 'U'},
          {num: bayStart + 3, label: 'L'},
          {num: bayStart + 4, label: 'M'},
          {num: bayStart + 5, label: 'U'},
        ];
    const sideSlots = is2AC
      ? [
          {num: bayStart + 4, label: 'SL'},
          {num: bayStart + 5, label: 'SU'},
        ]
      : [
          {num: bayStart + 6, label: 'SL'},
          {num: bayStart + 7, label: 'SU'},
        ];
    return {
      mainSlots: mainSlots.filter((s) => s.num <= decodedBerth.maxBerths),
      sideSlots: sideSlots.filter((s) => s.num <= decodedBerth.maxBerths),
    };
  }, [decodedBerth]);

  const completedChecklistCount = activeLeg.checklistItems.reduce((acc, _, idx) => {
    return acc + (checklists[`${activeLeg.trainNumber}-${idx}`] ? 1 : 0);
  }, 0);

  return (
    <div className="space-y-6">
      {/* 6-Train M3 Filter Chip Strip */}
      <div
        role="tablist"
        aria-label="Select IV MCET 2026 train leg"
        className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1"
      >
        {TRAIN_LEGS.map((leg) => {
          const active = leg.trainNumber === activeLeg.trainNumber;
          return (
            <button
              key={leg.trainNumber}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectTrain(leg.trainNumber)}
              className={`relative overflow-hidden min-h-[62px] px-4 py-2.5 rounded-[20px] text-left transition-colors shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              <div className="flex items-center gap-2 font-mono-tabular text-xs font-bold">
                <span>Leg {leg.legOrder}</span>
                <span aria-hidden="true">·</span>
                <span>{leg.trainNumber}</span>
              </div>
              <div
                className={`text-xs font-medium mt-0.5 whitespace-nowrap ${
                  active ? 'text-[var(--md-on-primary-container)]' : 'text-[var(--md-on-surface)]'
                }`}
              >
                {leg.originCode} -&gt; {leg.destinationCode} ({leg.departureTime})
              </div>
              {active && (
                <span
                  aria-hidden="true"
                  className="m3-chip-gradient-bar absolute bottom-0 left-0 right-0 h-[3px]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Main 2-column M3 Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Cached RailEngine Status & Scheduled Stops */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-[28px] bg-[var(--md-surface-container)] p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-[var(--md-outline-variant)]/50">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--md-on-surface-variant)] font-mono-tabular">
                  <span className="text-[var(--md-primary)] font-bold">
                    Train {activeLeg.trainNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeLeg.dateLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Runs {activeLeg.runningDays}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--md-on-surface)]">
                  {activeLeg.name}
                </h2>
                <div className="font-mono-tabular text-sm text-[var(--md-on-surface-variant)]">
                  {activeLeg.originName} ({activeLeg.originCode}) {activeLeg.departureTime} -&gt;{' '}
                  {activeLeg.destinationName} ({activeLeg.destinationCode}) {activeLeg.arrivalTime} ·{' '}
                  {activeLeg.durationLabel}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                <span className="m3-primary-cta-ring p-[2px] rounded-full inline-flex">
                  <M3Button
                    variant="filled"
                    compact
                    disabled={isLoading}
                    onClick={() => onFetchTrainStatus(activeLeg.trainNumber, true)}
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isLoading ? 'Checking RailEngine...' : 'Refresh Status'}</span>
                  </M3Button>
                </span>

                <M3Button
                  variant="tonal"
                  compact
                  onClick={() => onOpenMapForTrain(activeLeg.trainNumber)}
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  <span>Show Route</span>
                </M3Button>
              </div>
            </div>

            {/* Solid Tonal Halt Warning (No hard outline) */}
            {activeLeg.haltWarning && (
              <div className="rounded-[20px] p-4 bg-[var(--md-amber-container)] text-[var(--md-on-amber-container)] flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-sm font-medium leading-relaxed">{activeLeg.haltWarning}</p>
              </div>
            )}

            {activeLeg.connectionNote && (
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                {activeLeg.connectionNote}
              </p>
            )}

            {/* Cached RailEngine Live Status Card */}
            <div className="rounded-[20px] p-4 sm:p-5 bg-[var(--md-surface-container-high)] space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-[var(--md-on-surface)]">
                  <TrainFront className="w-4 h-4 text-[var(--md-primary)]" aria-hidden="true" />
                  <span>
                    {status?.envelopeStatus === 'STALE_DATA'
                      ? 'RailEngine Status (Older Observation)'
                      : status?.source === 'live'
                        ? 'Live RailEngine Status'
                        : status?.source === 'cached'
                          ? 'Shared Cache Status (RailEngine)'
                          : 'Scheduled Timetable Fallback'}
                  </span>
                  {status?.freshness?.state && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-mono-tabular text-[10px] font-bold">
                      {status.freshness.state}
                    </span>
                  )}
                  {status?.confidence && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] font-mono-tabular text-[10px] font-semibold">
                      {status.confidence}
                    </span>
                  )}
                </div>
                <span className="font-mono-tabular text-[var(--md-on-surface-variant)]">
                  {status ? formatRelativeAge(status.fetchedAt) : 'Loading...'}
                </span>
              </div>

              <p className="text-sm font-medium text-[var(--md-on-surface)] leading-relaxed">
                {status?.currentStatus ||
                  'Checking shared server cache for live RailEngine running status...'}
              </p>

              {/* Delay, Speed & Live Position Metrics */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono-tabular">
                {status?.delayMinutes !== null && status?.delayMinutes !== undefined && (
                  <span
                    className="font-bold"
                    style={{
                      color:
                        status.delayMinutes > 15 ? 'var(--md-error)' : 'var(--md-ontime)',
                    }}
                  >
                    {status.delayMinutes === 0
                      ? 'Running on time'
                      : `Delay: +${status.delayMinutes} min`}
                  </span>
                )}
                {status?.speedKmph !== null &&
                  status?.speedKmph !== undefined &&
                  status.speedKmph > 0 && (
                    <span className="text-[var(--md-on-surface)] font-semibold">
                      Speed: {Math.round(status.speedKmph)} km/h
                    </span>
                  )}
                {status?.liveLocation ? (
                  <span className="text-[var(--md-primary)] font-semibold">
                    {status.liveLocation.precision === 'gps'
                      ? `GPS: ${status.liveLocation.latitude.toFixed(4)}, ${status.liveLocation.longitude.toFixed(4)}`
                      : `Last station: ${status.liveLocation.stationCode}`}
                  </span>
                ) : (
                  status &&
                  status.envelopeStatus !== 'ERROR' && (
                    <span className="text-[var(--md-on-surface-variant)]">
                      GPS position not yet reported
                    </span>
                  )
                )}
              </div>

              {/* Route Progress Bar when RailEngine reports stop sequence */}
              {status?.routeProgress &&
                status.routeProgress.totalStops !== null &&
                status.routeProgress.completedStops !== null && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[var(--md-on-surface-variant)]">
                      <span>
                        Stops: {status.routeProgress.completedStops} /{' '}
                        {status.routeProgress.totalStops}
                      </span>
                      <span>{status.routeProgress.percent ?? 0}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--md-surface-container)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--md-primary)] transition-[width] duration-300"
                        style={{
                          width: `${Math.min(100, Math.max(0, status.routeProgress.percent ?? 0))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

              {status?.notice && (
                <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                  {status.notice}
                </p>
              )}

              {status && status.events.length > 0 && (
                <div className="pt-3 border-t border-[var(--md-outline-variant)]/50 space-y-2">
                  <div className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                    Live RailEngine Milestones
                  </div>
                  <ul className="divide-y divide-[var(--md-outline-variant)]/40 text-xs">
                    {status.events.slice(-6).map((ev, i) => (
                      <li
                        key={`${ev.station}-${i}`}
                        className="py-2 flex items-center justify-between gap-3"
                      >
                        <span className="text-[var(--md-on-surface)]">
                          {ev.station} —{' '}
                          <span className="text-[var(--md-on-surface-variant)]">{ev.status}</span>
                        </span>
                        <span className="font-mono-tabular font-semibold text-[var(--md-primary)] shrink-0">
                          {ev.time}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Scheduled Route Stations Timeline */}
            <div className="space-y-3 pt-1">
              <h3 className="font-display text-base font-semibold text-[var(--md-on-surface)]">
                Scheduled Stations & Timings
              </h3>
              <ol className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[var(--md-outline-variant)]">
                {activeLeg.stops.map((stop, idx) => {
                  const isEdge = idx === 0 || idx === activeLeg.stops.length - 1;
                  return (
                    <li
                      key={`${activeLeg.trainNumber}-${stop.code}`}
                      className="relative flex items-start justify-between gap-4"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute -left-5 top-1.5 w-3.5 h-3.5 rounded-full border-2 border-[var(--md-surface-container)] ${
                          isEdge
                            ? 'bg-[var(--md-primary)]'
                            : 'bg-[var(--md-surface-container-highest)]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono-tabular text-xs font-bold ${
                              isEdge
                                ? 'text-[var(--md-primary)]'
                                : 'text-[var(--md-on-surface-variant)]'
                            }`}
                          >
                            {stop.code}
                          </span>
                          <span className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                            {stop.name}
                          </span>
                        </div>
                        {stop.note && (
                          <div className="text-xs font-medium text-[var(--md-primary)] mt-0.5">
                            {stop.note}
                          </div>
                        )}
                      </div>
                      <div className="text-right font-mono-tabular text-xs text-[var(--md-on-surface)] shrink-0">
                        <div className="font-semibold">{stop.time}</div>
                        {stop.dayOffset > 0 && (
                          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                            Day +{stop.dayOffset}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        </div>

        {/* Right: Station Arrival Checklist & Overnight Berth Guide (SL/3AC/3E/2AC only, NO Wake-Up Alarms) */}
        <aside className="lg:col-span-5 space-y-6">
          {/* Station Arrival & Boarding Checklist */}
          <section className="rounded-[28px] bg-[var(--md-surface-container)] p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-[var(--md-primary)]">
                  Saved Locally Offline
                </div>
                <h3 className="font-display text-lg font-semibold text-[var(--md-on-surface)] mt-0.5">
                  Station Arrival Checklist
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-mono-tabular text-xs font-semibold shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {completedChecklistCount}/{activeLeg.checklistItems.length}
              </span>
            </div>

            <div className="space-y-1.5">
              {activeLeg.checklistItems.map((item, idx) => {
                const key = `${activeLeg.trainNumber}-${idx}`;
                const checked = Boolean(checklists[key]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleChecklist(key)}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-[18px] text-left flex items-start gap-3 transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[var(--md-surface-container-low)]'
                        : 'bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                          : 'border-2 border-[var(--md-outline)] bg-transparent'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </span>
                    <span
                      className={`text-xs sm:text-sm leading-relaxed ${
                        checked
                          ? 'line-through text-[var(--md-on-surface-variant)]'
                          : 'text-[var(--md-on-surface)]'
                      }`}
                    >
                      {item}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Overnight Sleeper Coach & Berth Finder (SL, 3AC, 3E, 2AC only) */}
          <section className="rounded-[28px] bg-[var(--md-surface-container)] p-5 sm:p-6 space-y-4">
            <div>
              <div className="text-xs font-medium text-[var(--md-primary)]">
                100% Offline Berth Decoder
              </div>
              <h3 className="font-display text-lg font-semibold text-[var(--md-on-surface)] mt-0.5">
                Overnight Coach & Berth Guide
              </h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-1 leading-relaxed">
                Look up your berth position across Sleeper (SL), 3AC, 3E, and 2AC coaches without
                mobile data.
              </p>
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 rounded-full bg-[var(--md-surface-container-high)]">
              {(['SL', '3AC', '3E', '2AC'] as OvernightCoachClass[]).map((cls) => {
                const active = savedBerth.coachClass === cls;
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => updateSavedBerth({coachClass: cls})}
                    className={`min-h-[40px] rounded-full font-mono-tabular text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                        : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                    }`}
                  >
                    {cls}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                  Coach Code
                </span>
                <input
                  type="text"
                  maxLength={6}
                  value={savedBerth.coachCode}
                  onChange={(e) => updateSavedBerth({coachCode: e.target.value.toUpperCase()})}
                  placeholder="S4 / B2"
                  className="w-full min-h-[46px] px-3.5 rounded-[16px] bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)] font-mono-tabular text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                  Berth Number
                </span>
                <input
                  type="number"
                  min={1}
                  max={
                    savedBerth.coachClass === '2AC'
                      ? 52
                      : savedBerth.coachClass === '3E'
                        ? 83
                        : 72
                  }
                  value={savedBerth.berthNumber}
                  onChange={(e) => updateSavedBerth({berthNumber: e.target.value})}
                  placeholder="1 - 72"
                  className="w-full min-h-[46px] px-3.5 rounded-[16px] bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)] font-mono-tabular text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
                />
              </label>
            </div>

            {decodedBerth && bayLayout ? (
              <div className="rounded-[20px] p-4 bg-[var(--md-surface-container-high)] space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-xs text-[var(--md-on-surface-variant)]">
                      {savedBerth.coachCode ? `Coach ${savedBerth.coachCode} · ` : ''}Bay{' '}
                      {decodedBerth.bayNumber} ({decodedBerth.coachClass})
                    </div>
                    <div className="font-display text-xl font-semibold text-[var(--md-primary)] mt-0.5">
                      {decodedBerth.berthType} Berth
                    </div>
                  </div>
                  <div className="font-mono-tabular text-xs font-semibold text-[var(--md-on-surface-variant)]">
                    #{decodedBerth.berthNumber} / {decodedBerth.maxBerths}
                  </div>
                </div>

                {/* Mini visual cabin bay layout */}
                <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--md-outline-variant)]/50">
                  <div className="flex-1 space-y-1.5">
                    <div className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                      Main Cabin
                    </div>
                    <div
                      className={`grid gap-1.5 ${
                        decodedBerth.coachClass === '2AC' ? 'grid-cols-2' : 'grid-cols-3'
                      }`}
                    >
                      {bayLayout.mainSlots.map((slot) => {
                        const isMine = slot.num === decodedBerth.berthNumber;
                        return (
                          <div
                            key={slot.num}
                            className={`rounded-[12px] py-2 px-1 text-center font-mono-tabular text-[11px] ${
                              isMine
                                ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] font-bold'
                                : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]'
                            }`}
                          >
                            {slot.num} {slot.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="w-20 shrink-0 space-y-1.5">
                    <div className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                      Side
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {bayLayout.sideSlots.map((slot) => {
                        const isMine = slot.num === decodedBerth.berthNumber;
                        return (
                          <div
                            key={slot.num}
                            className={`rounded-[12px] py-2 px-1 text-center font-mono-tabular text-[11px] ${
                              isMine
                                ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] font-bold'
                                : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]'
                            }`}
                          >
                            {slot.num} {slot.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Enter a valid berth number between 1 and{' '}
                {savedBerth.coachClass === '2AC'
                  ? 52
                  : savedBerth.coachClass === '3E'
                    ? 83
                    : 72}
                .
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
