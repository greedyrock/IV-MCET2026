import {ArrowRight, Clock, Compass, RotateCcw} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {TRIP_DAYS} from '../data/tripData';
import {computeLiveTripMoment} from '../utils/tripUtils';

interface LiveTripBannerProps {
  simulatedTimestamp: number | null;
  onSimulateTimestamp: (ts: number | null) => void;
  onJumpToDay: (dayIndex: number) => void;
  onOpenTrain: (trainNumber: string) => void;
  onOpenMap: () => void;
}

const PREVIEW_PRESETS = [
  {label: 'Dec 16 · 05:20 TVC', iso: '2026-12-16T05:20:00+05:30'},
  {label: 'Dec 16 · 10:15 ERS Layover', iso: '2026-12-16T10:15:00+05:30'},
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
    <section
      aria-label="Live Trip Status"
      className="glass-panel rounded-3xl p-5 sm:p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9BA6B8]">
            <span className="font-medium text-[#E5A93C]">{moment.countdownLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              Day {moment.activeDay.dayNumber} of 16 ({moment.activeDay.shortDate})
            </span>
            {simulatedTimestamp !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#60A5FA]">Preview clock active</span>
              </>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F6FA] tracking-tight">
            {moment.countdownTargetTitle}
          </h1>

          <p className="text-sm text-[#9BA6B8] max-w-2xl">
            {moment.activeDay.chapter} — {moment.activeDay.headline}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-[#E5A93C] shrink-0" aria-hidden="true" />
            <div>
              <div className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-[#F4F6FA] leading-none">
                {moment.countdownText}
              </div>
              <div className="text-xs text-[#9BA6B8] mt-1">IST (Asia/Kolkata)</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {moment.nextTrain ? (
              <button
                type="button"
                onClick={() => onOpenTrain(moment.nextTrain!.trainNumber)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E5A93C] text-[#080B10] text-sm font-semibold hover:bg-[#ebb756] active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Track {moment.nextTrain.trainNumber}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenMap}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E5A93C] text-[#080B10] text-sm font-semibold hover:bg-[#ebb756] active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Open Route Map</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSimulator((s) => !s)}
              className="glass-control min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#C7D0DE] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showSimulator ? 'Hide Preview' : 'Preview Date'}
            </button>
          </div>
        </div>
      </div>

      {showSimulator && (
        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs text-[#9BA6B8]">
              Test how the Live Trip banner behaves at key moments during the December 2026 tour:
            </p>
            {simulatedTimestamp !== null && (
              <button
                type="button"
                onClick={() => onSimulateTimestamp(null)}
                className="text-xs font-medium text-[#E5A93C] hover:underline flex items-center gap-1.5 cursor-pointer"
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
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-[#E5A93C] text-[#080B10]'
                      : 'glass-control text-[#C7D0DE]'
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
                className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium text-[#9BA6B8] hover:text-[#F4F6FA] cursor-pointer"
              >
                Focus Active Day
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
