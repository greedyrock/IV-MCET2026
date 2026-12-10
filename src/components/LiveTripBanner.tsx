import {ArrowRight, Clock, Compass, RotateCcw} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useMemo, useState} from 'react';
import {TRIP_DAYS} from '../data/tripData';
import {computeLiveTripMoment} from '../utils/tripUtils';
import {M3Button} from './M3Button';

interface LiveTripBannerProps {
  simulatedTimestamp: number | null;
  onSimulateTimestamp: (ts: number | null) => void;
  onJumpToDay: (dayIndex: number) => void;
  onOpenTrain: (trainNumber: string) => void;
  onOpenMap: () => void;
}

const PREVIEW_PRESETS = [
  {label: 'Dec 16 · 05:20 TVC', iso: '2026-12-16T05:20:00+05:30'},
  {label: 'Dec 16 · 07:30 Onboard 12076', iso: '2026-12-16T07:30:00+05:30'},
  {label: 'Dec 17 · 10:00 Onboard 12617', iso: '2026-12-17T10:00:00+05:30'},
  {label: 'Dec 20 · 00:50 Jodhpur', iso: '2026-12-20T00:50:00+05:30'},
  {label: 'Dec 25 · 10:30 Triund', iso: '2026-12-25T10:30:00+05:30'},
  {label: 'Dec 29 · 15:00 Goa', iso: '2026-12-29T15:00:00+05:30'},
];

export function LiveTripBanner({
  simulatedTimestamp,
  onSimulateTimestamp,
  onJumpToDay,
  onOpenTrain,
  onOpenMap,
}: LiveTripBannerProps) {
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [showSimulator, setShowSimulator] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const effectiveNow = simulatedTimestamp ?? tickNow;
  const moment = useMemo(() => computeLiveTripMoment(effectiveNow), [effectiveNow]);
  const activeDayIndex = TRIP_DAYS.findIndex((d) => d.dayNumber === moment.activeDay.dayNumber);

  return (
    <motion.section
      initial={{opacity: 0, y: 12}}
      animate={{opacity: 1, y: 0}}
      transition={{duration: 0.32, ease: [0.2, 0, 0, 1]}}
      aria-label="Departure Countdown Hero"
      className="m3-hero-gradient rounded-[28px] p-6 sm:p-8 text-[var(--md-on-hero)]"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--md-on-hero-muted)]">
            <span className="uppercase tracking-wider">{moment.countdownLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              Day {moment.activeDay.dayNumber} of 16 ({moment.activeDay.shortDate})
            </span>
            {simulatedTimestamp !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-white">Preview Clock</span>
              </>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl lg:text-[32px] font-bold tracking-tight leading-tight text-white">
            {moment.countdownTargetTitle}
          </h1>

          <p className="text-sm sm:text-base text-[var(--md-on-hero-muted)] max-w-2xl leading-relaxed">
            {moment.activeDay.chapter} — {moment.activeDay.headline}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center gap-5 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-black/25 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <div className="font-mono-tabular text-3xl sm:text-4xl font-bold text-white leading-none tracking-tight">
                {moment.countdownText}
              </div>
              <div className="text-xs text-[var(--md-on-hero-muted)] mt-1.5">
                IST (Asia/Kolkata)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {moment.nextTrain ? (
              <M3Button
                variant="hero-filled"
                onClick={() => onOpenTrain(moment.nextTrain!.trainNumber)}
              >
                <span>Track {moment.nextTrain.trainNumber}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </M3Button>
            ) : (
              <M3Button variant="hero-filled" onClick={onOpenMap}>
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>View on Map</span>
              </M3Button>
            )}

            {moment.isTrainJourney && (
              <M3Button variant="hero-tonal" onClick={onOpenMap}>
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Live Map</span>
              </M3Button>
            )}

            <M3Button variant="hero-tonal" onClick={() => setShowSimulator((s) => !s)}>
              {showSimulator ? 'Hide Preview' : 'Preview Date'}
            </M3Button>
          </div>
        </div>
      </div>

      {showSimulator && (
        <div className="mt-6 rounded-[20px] bg-black/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--md-on-hero-muted)]">
              Simulate any milestone during the December 2026 tour:
            </p>
            {simulatedTimestamp !== null && (
              <button
                type="button"
                onClick={() => onSimulateTimestamp(null)}
                className="min-h-[36px] px-3 rounded-full text-xs font-semibold text-white hover:bg-white/10 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Return to live clock</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {PREVIEW_PRESETS.map((preset) => {
              const ts = Date.parse(preset.iso);
              const isSelected = simulatedTimestamp === ts;
              return (
                <button
                  key={preset.iso}
                  type="button"
                  onClick={() => {
                    onSimulateTimestamp(ts);
                    const matchedDayIdx = TRIP_DAYS.findIndex(
                      (d) => d.isoDate === preset.iso.slice(0, 10),
                    );
                    if (matchedDayIdx >= 0) onJumpToDay(matchedDayIdx);
                  }}
                  className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-white text-[#231400]'
                      : 'bg-black/30 text-white hover:bg-black/45'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {activeDayIndex >= 0 && (
              <button
                type="button"
                onClick={() => onJumpToDay(activeDayIndex)}
                className="min-h-[40px] px-4 py-1.5 rounded-full text-xs font-semibold text-[var(--md-on-hero-muted)] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                Focus Active Day
              </button>
            )}
          </div>
        </div>
      )}
    </motion.section>
  );
}
