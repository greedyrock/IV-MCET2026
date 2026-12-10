import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Info,
  MapPin,
  RefreshCw,
  Search,
  Signpost,
  TrainFront,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {TRAIN_LEGS} from '../data/tripData';
import {getStationBoardCacheKey} from '../hooks/useTripLiveData';
import type {
  OvernightCoachClass,
  PlatformAssignment,
  StationBoardTrain,
  StationLiveBoardSnapshot,
  TrainPlatformsSnapshot,
  TrainStatusSnapshot,
} from '../types/trip';
import {decodeOvernightBerth, formatRelativeAge} from '../utils/tripUtils';
import {M3Button} from './M3Button';

interface TrainsViewProps {
  selectedTrainNumber: string;
  onSelectTrain: (trainNumber: string) => void;
  trainStatusMap: Record<string, TrainStatusSnapshot>;
  loadingTrainMap: Record<string, boolean>;
  onFetchTrainStatus: (trainNumber: string, force?: boolean) => void | Promise<void>;
  platformsMap: Record<string, TrainPlatformsSnapshot>;
  loadingPlatformsMap: Record<string, boolean>;
  onFetchPlatforms: (trainNumber: string, force?: boolean) => void | Promise<void>;
  stationBoardMap: Record<string, StationLiveBoardSnapshot>;
  loadingStationBoardMap: Record<string, boolean>;
  onFetchStationBoard: (
    stationCode: string,
    hours: 2 | 4 | 6 | 8,
    force?: boolean,
  ) => void | Promise<void>;
  onOpenMapForTrain: (trainNumber: string) => void;
}

type TrainsSubTab = 'train' | 'station-board';
type BoardHours = 2 | 4 | 6 | 8;

const CHECKLIST_STORAGE_KEY = 'ivmcet26_station_checklists_v1';
const LEGACY_CHECKLIST_KEY = 'railtour26_station_checklists_v1';
const MY_BERTH_STORAGE_KEY = 'ivmcet26_my_berth_v1';
const LEGACY_BERTH_KEY = 'railtour26_my_berth_v1';

const TOUR_TRAIN_NUMBERS = new Set(TRAIN_LEGS.map((leg) => leg.trainNumber));
const BOARD_HOUR_OPTIONS: BoardHours[] = [2, 4, 6, 8];

interface TourJunction {
  code: string;
  name: string;
  trains: string[];
}

interface SavedBerth {
  coachClass: OvernightCoachClass;
  coachCode: string;
  berthNumber: string;
}

function formatLiveStatusBadge(liveStatus: StationBoardTrain['liveStatus']): {
  label: string;
  className: string;
} {
  switch (liveStatus) {
    case 'at-station':
      return {
        label: 'At Station',
        className: 'bg-[var(--md-primary)] text-[var(--md-on-primary)]',
      };
    case 'upcoming':
      return {
        label: 'Upcoming',
        className: 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]',
      };
    case 'departed':
      return {
        label: 'Departed',
        className: 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]',
      };
    case 'scheduled':
      return {
        label: 'Scheduled',
        className: 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]',
      };
    default:
      return {
        label: 'Status Unknown',
        className: 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]',
      };
  }
}

function formatConfidenceTag(assignment: PlatformAssignment): string | null {
  if (assignment.confidence) return assignment.confidence;
  if (assignment.feedbackCount !== null && assignment.feedbackCount > 0) {
    return `${assignment.feedbackCount} reports`;
  }
  return null;
}

export function TrainsView({
  selectedTrainNumber,
  onSelectTrain,
  trainStatusMap,
  loadingTrainMap,
  onFetchTrainStatus,
  platformsMap,
  loadingPlatformsMap,
  onFetchPlatforms,
  stationBoardMap,
  loadingStationBoardMap,
  onFetchStationBoard,
  onOpenMapForTrain,
}: TrainsViewProps) {
  const activeLeg = useMemo(
    () => TRAIN_LEGS.find((t) => t.trainNumber === selectedTrainNumber) || TRAIN_LEGS[0],
    [selectedTrainNumber],
  );

  // Build ordered list of the 9 tour junctions from TRAIN_LEGS endpoints
  const tourJunctions = useMemo<TourJunction[]>(() => {
    const map = new Map<string, TourJunction>();
    for (const leg of TRAIN_LEGS) {
      const endpoints = [
        {code: leg.originCode, name: leg.originName},
        {code: leg.destinationCode, name: leg.destinationName},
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
            trains: [leg.trainNumber],
          });
        }
      }
    }
    return Array.from(map.values());
  }, []);

  const [subTab, setSubTab] = useState<TrainsSubTab>('train');
  const [selectedStationCode, setSelectedStationCode] = useState<string>(activeLeg.originCode);
  const [boardHours, setBoardHours] = useState<BoardHours>(4);
  const [boardQuery, setBoardQuery] = useState('');
  const [showTourTrainsOnly, setShowTourTrainsOnly] = useState(false);
  const [showAllPlatformStations, setShowAllPlatformStations] = useState(false);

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

  // Fetch cached live train status once per uncached train leg (never platforms or station boards automatically)
  useEffect(() => {
    if (subTab !== 'train') return;
    const num = activeLeg.trainNumber;
    if (!trainStatusMap[num] && !loadingTrainMap[num] && !autoFetchedRef.current.has(num)) {
      autoFetchedRef.current.add(num);
      void onFetchTrainStatus(num, false);
    }
  }, [subTab, activeLeg.trainNumber, trainStatusMap, loadingTrainMap, onFetchTrainStatus]);

  const status = trainStatusMap[activeLeg.trainNumber];
  const isLoadingStatus = Boolean(loadingTrainMap[activeLeg.trainNumber]);

  const platforms = platformsMap[activeLeg.trainNumber];
  const isLoadingPlatforms = Boolean(loadingPlatformsMap[activeLeg.trainNumber]);

  // Lookup map of stationCode -> primary platform assignment for overlaying onto Scheduled Stations
  const platformByStationCode = useMemo(() => {
    const map = new Map<string, PlatformAssignment>();
    if (!platforms) return map;
    for (const entry of platforms.stations) {
      if (entry.assignments.length > 0) {
        map.set(entry.station.code.toUpperCase(), entry.assignments[0]);
      }
    }
    return map;
  }, [platforms]);

  // Prioritize platform entries matching our scheduled stops first, then remaining reported stations
  const prioritizedPlatformStations = useMemo(() => {
    if (!platforms || platforms.stations.length === 0) return [];
    const legStopCodes = new Set(activeLeg.stops.map((s) => s.code.toUpperCase()));
    const tourMatches = platforms.stations.filter((st) =>
      legStopCodes.has(st.station.code.toUpperCase()),
    );
    const others = platforms.stations.filter(
      (st) => !legStopCodes.has(st.station.code.toUpperCase()),
    );
    return [...tourMatches, ...others];
  }, [platforms, activeLeg.stops]);

  const boardCacheKey = getStationBoardCacheKey(selectedStationCode, boardHours);
  const activeBoard = stationBoardMap[boardCacheKey];
  const isLoadingBoard = Boolean(loadingStationBoardMap[boardCacheKey]);
  const selectedJunction =
    tourJunctions.find((j) => j.code === selectedStationCode) || tourJunctions[0];

  // Filter and pin IV MCET tour trains at the top of the station board locally (zero API calls)
  const displayedBoardTrains = useMemo(() => {
    if (!activeBoard) return [];
    const q = boardQuery.trim().toLowerCase();
    const filtered = activeBoard.trains.filter((t) => {
      if (showTourTrainsOnly && !TOUR_TRAIN_NUMBERS.has(t.trainNumber)) {
        return false;
      }
      if (!q) return true;
      return (
        t.trainNumber.toLowerCase().includes(q) ||
        t.trainName.toLowerCase().includes(q) ||
        (t.origin?.code.toLowerCase().includes(q) ?? false) ||
        (t.origin?.name.toLowerCase().includes(q) ?? false) ||
        (t.destination?.code.toLowerCase().includes(q) ?? false) ||
        (t.destination?.name.toLowerCase().includes(q) ?? false)
      );
    });

    // Pin IV MCET tour trains to the top while preserving RailEngine order within groups
    const pinned: StationBoardTrain[] = [];
    const regular: StationBoardTrain[] = [];
    for (const train of filtered) {
      if (TOUR_TRAIN_NUMBERS.has(train.trainNumber)) {
        pinned.push(train);
      } else {
        regular.push(train);
      }
    }
    return [...pinned, ...regular];
  }, [activeBoard, boardQuery, showTourTrainsOnly]);

  const boardTourTrainCount = useMemo(() => {
    if (!activeBoard) return 0;
    return activeBoard.trains.filter((t) => TOUR_TRAIN_NUMBERS.has(t.trainNumber)).length;
  }, [activeBoard]);

  const handleOpenStationBoard = (stationCode: string) => {
    setSelectedStationCode(stationCode.toUpperCase());
    setBoardQuery('');
    setShowTourTrainsOnly(false);
    setSubTab('station-board');
  };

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
      {/* Top M3 Mode Bar: Switch between Train Status & Platforms vs Live Station Board */}
      <div className="rounded-[28px] bg-[var(--md-surface-container)] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-[var(--md-primary)]">
            RailEngine Live Tools · Shared Rate-Protected Cache
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-[var(--md-on-surface)]">
            {subTab === 'train' ? 'Live Train Status & Platforms' : 'Live Station Departure Board'}
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="RailEngine tools"
          className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--md-surface-container-high)] self-start md:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'train'}
            onClick={() => setSubTab('train')}
            className={`min-h-[42px] px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 ${
              subTab === 'train'
                ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <TrainFront className="w-4 h-4" aria-hidden="true" />
            <span>Train Status & Platforms</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'station-board'}
            onClick={() => setSubTab('station-board')}
            className={`min-h-[42px] px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 ${
              subTab === 'station-board'
                ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <Building2 className="w-4 h-4" aria-hidden="true" />
            <span>Live Station Board</span>
          </button>
        </div>
      </div>

      {subTab === 'train' ? (
        <>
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
                  onClick={() => {
                    onSelectTrain(leg.trainNumber);
                    setShowAllPlatformStations(false);
                  }}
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
                      active
                        ? 'text-[var(--md-on-primary-container)]'
                        : 'text-[var(--md-on-surface)]'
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
            {/* Left: Live Cached RailEngine Status, Platform Hints & Scheduled Stops */}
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
                      {activeLeg.originName} ({activeLeg.originCode}) {activeLeg.departureTime}{' '}
                      -&gt; {activeLeg.destinationName} ({activeLeg.destinationCode}){' '}
                      {activeLeg.arrivalTime} · {activeLeg.durationLabel}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                    <span className="m3-primary-cta-ring p-[2px] rounded-full inline-flex">
                      <M3Button
                        variant="filled"
                        compact
                        disabled={isLoadingStatus}
                        onClick={() => onFetchTrainStatus(activeLeg.trainNumber, true)}
                      >
                        <RefreshCw
                          className={`w-4 h-4 ${isLoadingStatus ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{isLoadingStatus ? 'Checking...' : 'Refresh Status'}</span>
                      </M3Button>
                    </span>

                    <M3Button
                      variant="tonal"
                      compact
                      onClick={() => onOpenMapForTrain(activeLeg.trainNumber)}
                    >
                      <Compass className="w-4 h-4" aria-hidden="true" />
                      <span>Route</span>
                    </M3Button>

                    <M3Button
                      variant="outlined"
                      compact
                      onClick={() => handleOpenStationBoard(activeLeg.originCode)}
                    >
                      <Building2 className="w-4 h-4" aria-hidden="true" />
                      <span>{activeLeg.originCode} Board</span>
                    </M3Button>
                  </div>
                </div>

                {/* Solid Tonal Halt Warning */}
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

                {/* 1. Cached RailEngine Live Status Card */}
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
                              ? 'Shared Cache Status (3-min TTL)'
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
                              <span className="text-[var(--md-on-surface-variant)]">
                                {ev.status}
                              </span>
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

                {/* 2. On-Demand Train Platform Information Card (/v1/train/:number/platforms) */}
                <div className="rounded-[20px] p-4 sm:p-5 bg-[var(--md-surface-container-high)] space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--md-on-surface)]">
                        <Signpost
                          className="w-4 h-4 text-[var(--md-secondary)]"
                          aria-hidden="true"
                        />
                        <span>Train Platform Numbers</span>
                        {platforms && platforms.source !== 'unavailable' && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] font-mono-tabular text-[10px] font-semibold">
                            10-min cache · {formatRelativeAge(platforms.fetchedAt)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--md-on-surface-variant)]">
                        On-demand rider platform hints along train {activeLeg.trainNumber}.
                      </p>
                    </div>

                    <M3Button
                      variant={platforms ? 'outlined' : 'tonal'}
                      compact
                      disabled={isLoadingPlatforms}
                      onClick={() => onFetchPlatforms(activeLeg.trainNumber, Boolean(platforms))}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isLoadingPlatforms ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {isLoadingPlatforms
                          ? 'Loading...'
                          : platforms
                            ? 'Refresh Platforms'
                            : 'Load Platform Info'}
                      </span>
                    </M3Button>
                  </div>

                  {!platforms && !isLoadingPlatforms && (
                    <div className="rounded-[16px] p-3.5 bg-[var(--md-surface-container)] text-xs text-[var(--md-on-surface-variant)] flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-[var(--md-primary)] shrink-0 mt-0.5" />
                      <span>
                        Loaded only when requested to protect shared API rate limits. Once loaded,
                        platform badges also appear directly on the timetable below.
                      </span>
                    </div>
                  )}

                  {platforms && (
                    <div className="space-y-3">
                      {platforms.notice && (
                        <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                          {platforms.notice}
                        </p>
                      )}

                      {prioritizedPlatformStations.length > 0 ? (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {(showAllPlatformStations
                              ? prioritizedPlatformStations
                              : prioritizedPlatformStations.slice(0, 8)
                            ).map((entry) => {
                              const isTourStop = activeLeg.stops.some(
                                (s) => s.code.toUpperCase() === entry.station.code.toUpperCase(),
                              );
                              const topAssignment = entry.assignments[0];
                              const alternates = entry.assignments.slice(1);
                              const confTag = topAssignment
                                ? formatConfidenceTag(topAssignment)
                                : null;

                              return (
                                <div
                                  key={entry.station.code}
                                  className={`rounded-[16px] p-3 flex items-center justify-between gap-3 ${
                                    isTourStop
                                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                                      : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface)]'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono-tabular text-xs font-bold">
                                        {entry.station.code}
                                      </span>
                                      {isTourStop && (
                                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--md-surface)] text-[var(--md-on-surface)]">
                                          Tour Stop
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs opacity-85 truncate mt-0.5">
                                      {entry.station.name}
                                    </div>
                                    {alternates.length > 0 && (
                                      <div className="text-[11px] font-mono-tabular opacity-75 mt-0.5">
                                        Alt: {alternates.map((a) => `PF ${a.platform}`).join(', ')}
                                      </div>
                                    )}
                                  </div>

                                  {topAssignment && (
                                    <div className="text-right shrink-0">
                                      <span className="inline-block px-2.5 py-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] font-mono-tabular text-xs font-bold">
                                        PF {topAssignment.platform}
                                      </span>
                                      {confTag && (
                                        <div className="text-[10px] font-mono-tabular opacity-80 mt-1">
                                          {confTag}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {prioritizedPlatformStations.length > 8 && (
                            <button
                              type="button"
                              onClick={() => setShowAllPlatformStations((v) => !v)}
                              className="text-xs font-semibold text-[var(--md-primary)] hover:underline cursor-pointer"
                            >
                              {showAllPlatformStations
                                ? 'Show fewer stations'
                                : `Show all ${prioritizedPlatformStations.length} stations with platform data`}
                            </button>
                          )}

                          <p className="text-[11px] text-[var(--md-on-surface-variant)] leading-relaxed">
                            Platform numbers are historical rider hints and can change on arrival —
                            always confirm on station indicator boards.
                          </p>
                        </>
                      ) : (
                        !platforms.notice && (
                          <p className="text-xs text-[var(--md-on-surface-variant)]">
                            No platform assignments reported by RailEngine for train{' '}
                            {activeLeg.trainNumber} right now.
                          </p>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Scheduled Route Stations Timeline (with Platform Overlay) */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-[var(--md-on-surface)]">
                      Scheduled Stations & Timings
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleOpenStationBoard(activeLeg.destinationCode)}
                      className="text-xs font-semibold text-[var(--md-primary)] hover:underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <span>{activeLeg.destinationCode} Live Board</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <ol className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[var(--md-outline-variant)]">
                    {activeLeg.stops.map((stop, idx) => {
                      const isEdge = idx === 0 || idx === activeLeg.stops.length - 1;
                      const pfHint = platformByStationCode.get(stop.code.toUpperCase());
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
                            <div className="flex flex-wrap items-center gap-2">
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
                              {pfHint && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-mono-tabular text-[10px] font-bold">
                                  PF {pfHint.platform}
                                  {pfHint.confidence ? ` · ${pfHint.confidence}` : ''}
                                </span>
                              )}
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

            {/* Right: Station Arrival Checklist & Overnight Berth Guide (SL/3AC/3E/2AC only) */}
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
                    Look up your berth position across Sleeper (SL), 3AC, 3E, and 2AC coaches
                    without mobile data.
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
        </>
      ) : (
        /* LIVE STATION BOARD VIEW (/v1/station/:code/live?hours=2|4|6|8) */
        <section className="space-y-6">
          {/* 9 Tour Junction Selector & Window Controls */}
          <div className="rounded-[28px] bg-[var(--md-surface-container)] p-5 sm:p-6 space-y-5">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                  Select Tour Junction ({tourJunctions.length} Circuit Stations)
                </div>
                <span className="text-xs font-mono-tabular text-[var(--md-primary)]">
                  {selectedJunction.name} ({selectedJunction.code})
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="Select IV MCET tour station"
                className="flex flex-wrap items-center gap-2"
              >
                {tourJunctions.map((junction) => {
                  const active = junction.code === selectedStationCode;
                  return (
                    <button
                      key={junction.code}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedStationCode(junction.code)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-full text-left transition-colors cursor-pointer inline-flex items-center gap-2 ${
                        active
                          ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-bold'
                          : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] font-medium'
                      }`}
                    >
                      <span className="font-mono-tabular text-xs font-bold">{junction.code}</span>
                      <span className="text-[11px] opacity-80 hidden sm:inline">
                        {junction.trains.join(' / ')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-4 border-t border-[var(--md-outline-variant)]/50">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--md-on-surface-variant)]">
                  <Clock className="w-4 h-4 text-[var(--md-primary)]" aria-hidden="true" />
                  <span>Window:</span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Live board time window"
                  className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--md-surface-container-high)]"
                >
                  {BOARD_HOUR_OPTIONS.map((hr) => {
                    const active = boardHours === hr;
                    return (
                      <button
                        key={hr}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setBoardHours(hr)}
                        className={`min-h-[36px] px-3.5 rounded-full font-mono-tabular text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                            : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                        }`}
                      >
                        {hr}h
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs text-[var(--md-on-surface-variant)]">
                  Tour trains here:{' '}
                  <strong className="font-mono-tabular text-[var(--md-on-surface)]">
                    {selectedJunction.trains.join(', ')}
                  </strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="m3-primary-cta-ring p-[2px] rounded-full inline-flex">
                  <M3Button
                    variant="filled"
                    compact
                    disabled={isLoadingBoard}
                    onClick={() =>
                      onFetchStationBoard(selectedStationCode, boardHours, Boolean(activeBoard))
                    }
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${isLoadingBoard ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>
                      {isLoadingBoard
                        ? `Loading ${selectedStationCode}...`
                        : activeBoard
                          ? `Refresh ${selectedStationCode} Board`
                          : `Load ${selectedStationCode} Board`}
                    </span>
                  </M3Button>
                </span>
              </div>
            </div>
          </div>

          {/* Station Live Board Output Card */}
          <div className="rounded-[28px] bg-[var(--md-surface-container)] p-5 sm:p-6 space-y-5">
            {!activeBoard && !isLoadingBoard ? (
              <div className="rounded-[20px] p-6 bg-[var(--md-surface-container-high)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--md-primary)]">
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {selectedJunction.name} ({selectedJunction.code}) · Next {boardHours} Hours
                    </span>
                  </div>
                  <p className="text-sm text-[var(--md-on-surface)] font-medium">
                    Tap &ldquo;Load {selectedStationCode} Board&rdquo; to fetch live arrivals,
                    departures, platform numbers, and delays from RailEngine.
                  </p>
                  <p className="text-xs text-[var(--md-on-surface-variant)]">
                    Loaded on demand with a 3-minute shared cache so all students share one API
                    call.
                  </p>
                </div>

                <M3Button
                  variant="tonal"
                  onClick={() => onFetchStationBoard(selectedStationCode, boardHours, false)}
                >
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                  <span>Load Live Board</span>
                </M3Button>
              </div>
            ) : (
              <>
                {/* Board Header Summary */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[var(--md-outline-variant)]/50">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-semibold text-[var(--md-on-surface)]">
                        {activeBoard?.stationName || selectedJunction.name} (
                        {activeBoard?.stationCode || selectedJunction.code})
                      </h2>
                      {activeBoard?.freshness?.state && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-mono-tabular text-[11px] font-bold">
                          {activeBoard.freshness.state}
                        </span>
                      )}
                      {activeBoard?.envelopeStatus === 'STALE_DATA' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-amber-container)] text-[var(--md-on-amber-container)] font-mono-tabular text-[11px] font-bold">
                          STALE DATA
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-tabular text-[var(--md-on-surface-variant)]">
                      {activeBoard && (
                        <>
                          <span>
                            {activeBoard.count} train{activeBoard.count === 1 ? '' : 's'}
                          </span>
                          {activeBoard.windowFrom && activeBoard.windowTo && (
                            <span>
                              Window {activeBoard.windowFrom} - {activeBoard.windowTo}
                            </span>
                          )}
                          <span>
                            {activeBoard.source === 'cached'
                              ? 'Shared cache'
                              : activeBoard.source === 'live'
                                ? 'Live RailEngine'
                                : 'Unavailable'}
                          </span>
                          <span>{formatRelativeAge(activeBoard.fetchedAt)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Client-side Filter Input + Tour Trains Toggle (Zero API Calls) */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 sm:w-64">
                      <Search
                        className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={boardQuery}
                        onChange={(e) => setBoardQuery(e.target.value)}
                        placeholder="Filter train # or name..."
                        className="w-full min-h-[42px] pl-9 pr-3.5 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)] focus:outline-none focus:border-[var(--md-primary)]"
                      />
                    </div>

                    {boardTourTrainCount > 0 && (
                      <button
                        type="button"
                        aria-pressed={showTourTrainsOnly}
                        onClick={() => setShowTourTrainsOnly((v) => !v)}
                        className={`min-h-[42px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          showTourTrainsOnly
                            ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                            : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)]'
                        }`}
                      >
                        Tour Trains ({boardTourTrainCount})
                      </button>
                    )}
                  </div>
                </div>

                {activeBoard?.notice && (
                  <div className="rounded-[18px] p-3.5 bg-[var(--md-amber-container)] text-[var(--md-on-amber-container)] text-xs font-medium flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{activeBoard.notice}</span>
                  </div>
                )}

                {isLoadingBoard && !activeBoard && (
                  <p className="text-sm text-[var(--md-on-surface-variant)] py-6 text-center">
                    Loading live station board for {selectedStationCode}...
                  </p>
                )}

                {activeBoard && displayedBoardTrains.length === 0 && !isLoadingBoard && (
                  <div className="rounded-[20px] p-6 bg-[var(--md-surface-container-high)] text-center space-y-1">
                    <p className="text-sm font-semibold text-[var(--md-on-surface)]">
                      No matching trains in this {boardHours}-hour window
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)]">
                      {boardQuery || showTourTrainsOnly
                        ? 'Clear the filter above or try a wider time window (6h / 8h).'
                        : 'Try expanding the window to 6h or 8h and reloading.'}
                    </p>
                  </div>
                )}

                {displayedBoardTrains.length > 0 && (
                  <div className="space-y-2.5">
                    {displayedBoardTrains.map((train, idx) => {
                      const isTourTrain = TOUR_TRAIN_NUMBERS.has(train.trainNumber);
                      const statusBadge = formatLiveStatusBadge(train.liveStatus);
                      const arrDisplay =
                        train.expectedArrivalIst && train.expectedArrivalIst !== train.arrival
                          ? `${train.arrival || '--'} -> ${train.expectedArrivalIst}`
                          : train.arrival || train.expectedArrivalIst || '--';
                      const depDisplay =
                        train.expectedDepartureIst &&
                        train.expectedDepartureIst !== train.departure
                          ? `${train.departure || '--'} -> ${train.expectedDepartureIst}`
                          : train.departure || train.expectedDepartureIst || '--';

                      return (
                        <article
                          key={`${train.trainNumber}-${idx}`}
                          className={`rounded-[20px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                            isTourTrain
                              ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                              : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)]'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-tabular text-sm font-bold">
                                {train.trainNumber}
                              </span>
                              <span className="text-sm font-semibold truncate">
                                {train.trainName}
                              </span>
                              {train.trainType && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono-tabular font-semibold ${
                                    isTourTrain
                                      ? 'bg-[var(--md-surface)] text-[var(--md-on-surface)]'
                                      : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]'
                                  }`}
                                >
                                  {train.trainType}
                                </span>
                              )}
                              {isTourTrain && (
                                <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold">
                                  IV MCET Train
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-85 font-mono-tabular">
                              {train.origin && train.destination && (
                                <span>
                                  {train.origin.code} -&gt; {train.destination.code}
                                </span>
                              )}
                              <span>Arr {arrDisplay}</span>
                              <span>Dep {depDisplay}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span
                              className={`px-2.5 py-1 rounded-full font-mono-tabular text-xs font-bold ${
                                train.platform
                                  ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                                  : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]'
                              }`}
                            >
                              {train.platform ? `PF ${train.platform}` : 'PF TBD'}
                            </span>

                            {train.delayMinutes !== null && (
                              <span
                                className="px-2.5 py-1 rounded-full font-mono-tabular text-xs font-bold bg-[var(--md-surface-container)]"
                                style={{
                                  color:
                                    train.delayMinutes > 15
                                      ? 'var(--md-error)'
                                      : 'var(--md-ontime)',
                                }}
                              >
                                {train.delayMinutes === 0
                                  ? 'On time'
                                  : `+${train.delayMinutes}m`}
                              </span>
                            )}

                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${statusBadge.className}`}
                            >
                              {statusBadge.label}
                            </span>

                            {isTourTrain && (
                              <M3Button
                                variant="filled"
                                compact
                                onClick={() => {
                                  onSelectTrain(train.trainNumber);
                                  setSubTab('train');
                                }}
                              >
                                <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Track</span>
                              </M3Button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
