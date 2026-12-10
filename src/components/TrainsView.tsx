import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Check,
  Clock,
  RefreshCw,
  TrainFront,
  Volume2,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {TRAIN_LEGS} from '../data/tripData';
import type {OvernightCoachClass, TrainStatusSnapshot} from '../types/trip';
import {
  decodeOvernightBerth,
  downloadWakeupIcs,
  formatRelativeAge,
  playSoftAlertChime,
} from '../utils/tripUtils';

interface TrainsViewProps {
  selectedTrainNumber: string;
  onSelectTrain: (trainNumber: string) => void;
  trainStatusMap: Record<string, TrainStatusSnapshot>;
  loadingTrainMap: Record<string, boolean>;
  onFetchTrainStatus: (trainNumber: string, force?: boolean) => void | Promise<void>;
}

const CHECKLIST_STORAGE_KEY = 'railtour26_station_checklists_v1';
const MY_BERTH_STORAGE_KEY = 'railtour26_my_berth_v1';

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
}: TrainsViewProps) {
  const activeLeg = useMemo(
    () => TRAIN_LEGS.find((t) => t.trainNumber === selectedTrainNumber) || TRAIN_LEGS[0],
    [selectedTrainNumber],
  );

  const [checklists, setChecklists] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [savedBerth, setSavedBerth] = useState<SavedBerth>(() => {
    try {
      const raw = localStorage.getItem(MY_BERTH_STORAGE_KEY);
      return raw
        ? (JSON.parse(raw) as SavedBerth)
        : {coachClass: 'SL', coachCode: 'S4', berthNumber: '43'};
    } catch {
      return {coachClass: 'SL', coachCode: 'S4', berthNumber: '43'};
    }
  });

  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);
  const autoFetchedRef = useRef<Set<string>>(new Set());

  // Trigger cached status fetch once per uncached train leg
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

  const handleBrowserNotify = async () => {
    playSoftAlertChime();
    if (typeof Notification === 'undefined') {
      setAlertFeedback('Chime played. Use Download Calendar Alarm (.ics) for guaranteed offline wake-ups.');
      return;
    }
    if (Notification.permission === 'granted') {
      new Notification(activeLeg.wakeupLabel || `Train ${activeLeg.trainNumber}`, {
        body: `${activeLeg.originCode} ${activeLeg.departureTime} -> ${activeLeg.destinationCode} ${activeLeg.arrivalTime}. Export the .ics alarm for locked-screen wake-ups.`,
      });
      setAlertFeedback('Browser notification verified. Export the .ics file so your phone wakes while locked.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification(`Wake-Up Ready: ${activeLeg.trainNumber}`, {
        body: activeLeg.wakeupLabel || activeLeg.name,
      });
      setAlertFeedback('Notifications enabled. Also add the .ics calendar alert for overnight reliability.');
    } else {
      setAlertFeedback('Browser notifications declined — use Download Calendar Alarm (.ics) below.');
    }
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

  return (
    <div className="space-y-6">
      {/* 6-Train Selector Strip */}
      <div
        role="tablist"
        aria-label="Select tour train leg"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        {TRAIN_LEGS.map((leg) => {
          const active = leg.trainNumber === activeLeg.trainNumber;
          return (
            <button
              key={leg.trainNumber}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                onSelectTrain(leg.trainNumber);
                setAlertFeedback(null);
              }}
              className={`min-h-[58px] px-4 py-2 rounded-2xl text-left transition-all shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#E5A93C] text-[#080B10] shadow-lg'
                  : 'glass-panel-subtle text-[#C7D0DE] hover:bg-white/10'
              }`}
            >
              <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold">
                <span>Leg {leg.legOrder}</span>
                <span aria-hidden="true">·</span>
                <span>{leg.trainNumber}</span>
              </div>
              <div
                className={`text-xs font-medium mt-0.5 whitespace-nowrap ${
                  active ? 'text-[#080B10]/90' : 'text-[#F4F6FA]'
                }`}
              >
                {leg.originCode} -&gt; {leg.destinationCode} ({leg.departureTime})
              </div>
            </button>
          );
        })}
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Cached TrainTrack Status & Scheduled Stops */}
        <div className="lg:col-span-7 space-y-6">
          <section className="glass-panel rounded-3xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-white/10">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9BA6B8] font-mono-tabular">
                  <span className="text-[#E5A93C] font-semibold">
                    Train {activeLeg.trainNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeLeg.dateLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Runs {activeLeg.runningDays}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F6FA]">
                  {activeLeg.name}
                </h2>
                <div className="font-mono-tabular text-sm text-[#C7D0DE]">
                  {activeLeg.originName} ({activeLeg.originCode}) {activeLeg.departureTime} -&gt;{' '}
                  {activeLeg.destinationName} ({activeLeg.destinationCode}) {activeLeg.arrivalTime} ·{' '}
                  {activeLeg.durationLabel}
                </div>
              </div>

              <button
                type="button"
                disabled={isLoading}
                onClick={() => onFetchTrainStatus(activeLeg.trainNumber, true)}
                className="glass-control min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] flex items-center gap-2 whitespace-nowrap shrink-0 self-start cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#E5A93C]' : 'text-[#E5A93C]'}`}
                  aria-hidden="true"
                />
                <span>{isLoading ? 'Checking Render...' : 'Refresh Status'}</span>
              </button>
            </div>

            {/* Halt / Connection Warning */}
            {activeLeg.haltWarning && (
              <div className="rounded-2xl p-4 bg-[#E5A93C]/10 border border-[#E5A93C]/25 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#E5A93C] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-sm text-[#F4F6FA] leading-relaxed">{activeLeg.haltWarning}</p>
              </div>
            )}

            {activeLeg.connectionNote && (
              <p className="text-xs text-[#C7D0DE] leading-relaxed">{activeLeg.connectionNote}</p>
            )}

            {/* Cached TrainTrack Live Status Block */}
            <div className="rounded-2xl p-4 bg-white/[0.04] border border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-[#F4F6FA]">
                  <TrainFront className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
                  <span>
                    {status?.source === 'live'
                      ? 'Live NTES Status (TrainTrack)'
                      : status?.source === 'cached'
                        ? 'Shared Cache Status (TrainTrack)'
                        : 'Scheduled Timetable Fallback'}
                  </span>
                </div>
                <span className="font-mono-tabular text-[#9BA6B8]">
                  {status ? formatRelativeAge(status.fetchedAt) : 'Loading...'}
                </span>
              </div>

              <p className="text-sm text-[#C7D0DE] leading-relaxed">
                {status?.currentStatus ||
                  'Checking shared cache proxy for TrainTrack running status...'}
              </p>

              {status?.delayMinutes !== null && status?.delayMinutes !== undefined && (
                <div
                  className={`text-xs font-mono-tabular font-medium ${
                    status.delayMinutes > 15 ? 'text-[#F87171]' : 'text-[#34D399]'
                  }`}
                >
                  {status.delayMinutes === 0
                    ? 'Running on time'
                    : `Estimated delay: +${status.delayMinutes} minutes`}
                </div>
              )}

              {status?.notice && (
                <p className="text-xs text-[#9BA6B8] leading-relaxed">{status.notice}</p>
              )}

              {status && status.events.length > 0 && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="text-xs font-medium text-[#9BA6B8]">Recent NTES Events</div>
                  <ul className="divide-y divide-white/10 text-xs">
                    {status.events.slice(-5).map((ev, i) => (
                      <li
                        key={`${ev.station}-${i}`}
                        className="py-2 flex items-center justify-between gap-3"
                      >
                        <span className="text-[#F4F6FA]">
                          {ev.station} — <span className="text-[#9BA6B8]">{ev.status}</span>
                        </span>
                        <span className="font-mono-tabular text-[#E5A93C] shrink-0">{ev.time}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Scheduled Route Milestones */}
            <div className="space-y-3 pt-1">
              <h3 className="font-display text-base font-semibold text-[#F4F6FA]">
                Scheduled Stations & Timings
              </h3>
              <ol className="divide-y divide-white/10">
                {activeLeg.stops.map((stop, idx) => {
                  const isEdge = idx === 0 || idx === activeLeg.stops.length - 1;
                  return (
                    <li
                      key={`${activeLeg.trainNumber}-${stop.code}`}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono-tabular text-xs font-semibold ${
                              isEdge ? 'text-[#E5A93C]' : 'text-[#9BA6B8]'
                            }`}
                          >
                            {stop.code}
                          </span>
                          <span className="text-sm font-medium text-[#F4F6FA] truncate">
                            {stop.name}
                          </span>
                        </div>
                        {stop.note && (
                          <div className="text-xs text-[#E5A93C] mt-0.5">{stop.note}</div>
                        )}
                      </div>
                      <div className="text-right font-mono-tabular text-xs text-[#C7D0DE] shrink-0">
                        <div>{stop.time}</div>
                        {stop.dayOffset > 0 && (
                          <div className="text-[11px] text-[#9BA6B8]">Day +{stop.dayOffset}</div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        </div>

        {/* Right: Wake-Up Alert, Station Checklist & Overnight Berth Guide (SL/3AC/3E/2AC only) */}
        <aside className="lg:col-span-5 space-y-6">
          {/* Wake-Up Alert & Station Arrival Checklist */}
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#9BA6B8]">Offline-Safe Transit Alert</div>
                <h3 className="font-display text-lg font-semibold text-[#F4F6FA] mt-0.5">
                  Wake-Up Alarm & Station Checklist
                </h3>
              </div>
              <Bell className="w-5 h-5 text-[#E5A93C] shrink-0" aria-hidden="true" />
            </div>

            {activeLeg.wakeupLabel && (
              <div className="flex items-center gap-2 text-xs text-[#C7D0DE]">
                <Clock className="w-4 h-4 text-[#E5A93C] shrink-0" aria-hidden="true" />
                <span>{activeLeg.wakeupLabel}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadWakeupIcs(activeLeg);
                  setAlertFeedback(
                    `Saved wakeup-${activeLeg.trainNumber}.ics — open it to add a locked-screen alarm to your phone calendar.`,
                  );
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E5A93C] text-[#080B10] text-xs font-semibold hover:bg-[#ebb756] flex items-center gap-2 cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" aria-hidden="true" />
                <span>Download Calendar Alarm (.ics)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleBrowserNotify()}
                className="glass-control min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-[#E5A93C]" aria-hidden="true" />
                <span>Test Chime</span>
              </button>
            </div>

            {alertFeedback && (
              <p className="text-xs text-[#C7D0DE] leading-relaxed">{alertFeedback}</p>
            )}

            <div className="pt-3 border-t border-white/10 space-y-1">
              <div className="text-xs font-medium text-[#9BA6B8] mb-2">
                Boarding & Deboarding Readiness ({activeLeg.trainNumber})
              </div>
              {activeLeg.checklistItems.map((item, idx) => {
                const key = `${activeLeg.trainNumber}-${idx}`;
                const checked = Boolean(checklists[key]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleChecklist(key)}
                    className="w-full min-h-[44px] py-2 text-left flex items-start gap-3 cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[#E5A93C] border-[#E5A93C] text-[#080B10]'
                          : 'border-white/25 bg-white/5'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </span>
                    <span
                      className={`text-xs leading-relaxed ${
                        checked ? 'line-through text-[#9BA6B8]' : 'text-[#F4F6FA]'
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
          <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div>
              <div className="text-xs text-[#9BA6B8]">100% Offline Berth Decoder</div>
              <h3 className="font-display text-lg font-semibold text-[#F4F6FA] mt-0.5">
                Overnight Coach & Berth Guide
              </h3>
              <p className="text-xs text-[#9BA6B8] mt-1">
                Look up your berth position across Sleeper (SL), 3AC, 3E, and 2AC coaches without
                mobile data.
              </p>
            </div>

            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-white/[0.04] border border-white/10">
              {(['SL', '3AC', '3E', '2AC'] as OvernightCoachClass[]).map((cls) => {
                const active = savedBerth.coachClass === cls;
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => updateSavedBerth({coachClass: cls})}
                    className={`min-h-[40px] rounded-xl font-mono-tabular text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'bg-[#E5A93C] text-[#080B10]' : 'text-[#C7D0DE] hover:text-[#F4F6FA]'
                    }`}
                  >
                    {cls}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-xs text-[#9BA6B8]">Coach Code (local note)</span>
                <input
                  type="text"
                  maxLength={6}
                  value={savedBerth.coachCode}
                  onChange={(e) => updateSavedBerth({coachCode: e.target.value.toUpperCase()})}
                  placeholder="S4 / B2"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.06] border border-white/15 font-mono-tabular text-sm text-[#F4F6FA] focus:outline-none focus:border-[#E5A93C]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs text-[#9BA6B8]">Berth Number</span>
                <input
                  type="number"
                  min={1}
                  max={savedBerth.coachClass === '2AC' ? 52 : savedBerth.coachClass === '3E' ? 83 : 72}
                  value={savedBerth.berthNumber}
                  onChange={(e) => updateSavedBerth({berthNumber: e.target.value})}
                  placeholder="1 - 72"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/[0.06] border border-white/15 font-mono-tabular text-sm text-[#F4F6FA] focus:outline-none focus:border-[#E5A93C]"
                />
              </label>
            </div>

            {decodedBerth && bayLayout ? (
              <div className="rounded-2xl p-4 bg-white/[0.04] border border-white/10 space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#9BA6B8]">
                      {savedBerth.coachCode ? `Coach ${savedBerth.coachCode} · ` : ''}Bay{' '}
                      {decodedBerth.bayNumber} ({decodedBerth.coachClass})
                    </div>
                    <div className="font-display text-xl font-semibold text-[#E5A93C] mt-0.5">
                      {decodedBerth.berthType} Berth
                    </div>
                  </div>
                  <div className="font-mono-tabular text-xs text-[#C7D0DE]">
                    Berth #{decodedBerth.berthNumber} / {decodedBerth.maxBerths}
                  </div>
                </div>

                {/* Mini visual cabin bay layout */}
                <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
                  <div className="flex-1 space-y-1.5">
                    <div className="text-[11px] text-[#9BA6B8]">Main Cabin</div>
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
                            className={`rounded-lg py-2 px-1 text-center font-mono-tabular text-[11px] border ${
                              isMine
                                ? 'bg-[#E5A93C] text-[#080B10] border-[#E5A93C] font-bold'
                                : 'bg-white/[0.03] text-[#9BA6B8] border-white/10'
                            }`}
                          >
                            {slot.num} {slot.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="w-20 shrink-0 space-y-1.5">
                    <div className="text-[11px] text-[#9BA6B8]">Side</div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {bayLayout.sideSlots.map((slot) => {
                        const isMine = slot.num === decodedBerth.berthNumber;
                        return (
                          <div
                            key={slot.num}
                            className={`rounded-lg py-2 px-1 text-center font-mono-tabular text-[11px] border ${
                              isMine
                                ? 'bg-[#E5A93C] text-[#080B10] border-[#E5A93C] font-bold'
                                : 'bg-white/[0.03] text-[#9BA6B8] border-white/10'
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
              <p className="text-xs text-[#9BA6B8]">
                Enter a valid berth number between 1 and{' '}
                {savedBerth.coachClass === '2AC' ? 52 : savedBerth.coachClass === '3E' ? 83 : 72}.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
