import {TRAIN_LEGS, TRIP_DAYS} from '../data/tripData';
import type {BerthResult, OvernightCoachClass, TrainLeg, TripDay} from '../types/trip';

export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Winter Fog / Mist';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 67) return 'Rain Showers';
  if (code >= 71 && code <= 77) return 'Snowfall';
  if (code >= 80 && code <= 82) return 'Rain Squalls';
  if (code >= 85 && code <= 86) return 'Snow Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable Skies';
}

export function formatRelativeAge(fetchedAt: number): string {
  if (!fetchedAt) return 'Seasonal baseline';
  const diffSec = Math.max(0, Math.round((Date.now() - fetchedAt) / 1000));
  if (diffSec < 60) return 'Updated just now';
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `Updated ${mins}m ago`;
  const hrs = Math.round(mins / 60);
  return `Updated ${hrs}h ago`;
}

export interface LiveTripMoment {
  phase: 'pre-trip' | 'in-trip' | 'completed';
  activeDay: TripDay;
  nextTrain: TrainLeg | null;
  countdownLabel: string;
  countdownTargetTitle: string;
  countdownText: string;
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return '00d 00h 00m';
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
  }
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

export function computeLiveTripMoment(nowMs: number): LiveTripMoment {
  const tripStartMs = Date.parse(TRAIN_LEGS[0].departureIsoIst); // Dec 16 05:55 IST
  const tripEndMs = Date.parse(TRAIN_LEGS[TRAIN_LEGS.length - 1].arrivalIsoIst); // Dec 31 19:35 IST

  // Determine IST YYYY-MM-DD for matching current day
  const istDate = new Date(nowMs + 5.5 * 60 * 60 * 1000);
  const istIsoDate = istDate.toISOString().slice(0, 10);

  if (nowMs < tripStartMs) {
    return {
      phase: 'pre-trip',
      activeDay: TRIP_DAYS[0],
      nextTrain: TRAIN_LEGS[0],
      countdownLabel: 'Departure Countdown',
      countdownTargetTitle: `12076 CLT Jan Shatabdi · TVC to ERS`,
      countdownText: formatCountdown(tripStartMs - nowMs),
    };
  }

  if (nowMs > tripEndMs) {
    return {
      phase: 'completed',
      activeDay: TRIP_DAYS[TRIP_DAYS.length - 1],
      nextTrain: null,
      countdownLabel: 'Circuit Complete',
      countdownTargetTitle: 'Arrived at Thiruvananthapuram Central',
      countdownText: '16 Days Completed',
    };
  }

  const matchedDay = TRIP_DAYS.find((d) => d.isoDate === istIsoDate) || TRIP_DAYS[0];

  // Check if currently aboard a train
  const aboardTrain = TRAIN_LEGS.find(
    (leg) => nowMs >= Date.parse(leg.departureIsoIst) && nowMs <= Date.parse(leg.arrivalIsoIst),
  );
  if (aboardTrain) {
    const arrMs = Date.parse(aboardTrain.arrivalIsoIst);
    return {
      phase: 'in-trip',
      activeDay: matchedDay,
      nextTrain: aboardTrain,
      countdownLabel: `En Route to ${aboardTrain.destinationName}`,
      countdownTargetTitle: `${aboardTrain.trainNumber} ${aboardTrain.name}`,
      countdownText: formatCountdown(arrMs - nowMs),
    };
  }

  // Otherwise find next upcoming train
  const upcomingTrain = TRAIN_LEGS.find((leg) => Date.parse(leg.departureIsoIst) > nowMs) || null;
  if (upcomingTrain) {
    const depMs = Date.parse(upcomingTrain.departureIsoIst);
    return {
      phase: 'in-trip',
      activeDay: matchedDay,
      nextTrain: upcomingTrain,
      countdownLabel: `Next Boarding · ${upcomingTrain.originCode}`,
      countdownTargetTitle: `${upcomingTrain.trainNumber} ${upcomingTrain.name}`,
      countdownText: formatCountdown(depMs - nowMs),
    };
  }

  return {
    phase: 'in-trip',
    activeDay: matchedDay,
    nextTrain: null,
    countdownLabel: 'Final Leg',
    countdownTargetTitle: matchedDay.headline,
    countdownText: 'In Progress',
  };
}

/**
 * Indian Railways Overnight Coach Berth Decoder (SL, 3AC, 3E, 2AC only)
 * Deterministic layout lookup working 100% offline.
 */
export function decodeOvernightBerth(
  coachClass: OvernightCoachClass,
  berthNumber: number,
): BerthResult | null {
  const maxByClass: Record<OvernightCoachClass, number> = {
    SL: 72,
    '3AC': 72,
    '3E': 83,
    '2AC': 52,
  };

  const maxBerths = maxByClass[coachClass];
  if (!Number.isInteger(berthNumber) || berthNumber < 1 || berthNumber > maxBerths) {
    return null;
  }

  if (coachClass === '2AC') {
    const baySize = 6;
    const bayNumber = Math.ceil(berthNumber / baySize);
    const mod = ((berthNumber - 1) % baySize) + 1;
    const map2AC: Record<number, BerthResult['berthType']> = {
      1: 'Lower',
      2: 'Upper',
      3: 'Lower',
      4: 'Upper',
      5: 'Side Lower',
      6: 'Side Upper',
    };
    return {
      coachClass,
      berthNumber,
      maxBerths,
      berthType: map2AC[mod],
      bayNumber,
      slotIndexInBay: mod - 1,
      isSideBerth: mod === 5 || mod === 6,
    };
  }

  // Standard 8-berth bay layout for SL (72), 3AC (72), and 3E (80 standard + 3 end berths)
  const baySize = 8;
  const bayNumber = Math.ceil(berthNumber / baySize);
  const mod = ((berthNumber - 1) % baySize) + 1;
  const map8: Record<number, BerthResult['berthType']> = {
    1: 'Lower',
    2: 'Middle',
    3: 'Upper',
    4: 'Lower',
    5: 'Middle',
    6: 'Upper',
    7: 'Side Lower',
    8: 'Side Upper',
  };

  return {
    coachClass,
    berthNumber,
    maxBerths,
    berthType: map8[mod],
    bayNumber,
    slotIndexInBay: mod - 1,
    isSideBerth: mod === 7 || mod === 8,
  };
}

/**
 * Generates an RFC 5545 .ics calendar file with a native VALARM so iOS/Android
 * wake up the student offline even when the browser is suspended overnight.
 */
export function downloadWakeupIcs(leg: TrainLeg): void {
  const alertIso = leg.wakeupAlertIsoIst || leg.departureIsoIst;
  const startDate = new Date(alertIso);
  const endDate = new Date(startDate.getTime() + 30 * 60 * 1000);

  const toIcsUtc = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  const summary = leg.wakeupLabel || `Train ${leg.trainNumber} ${leg.name}`;
  const description = `${leg.trainNumber} ${leg.name} (${leg.originCode} ${leg.departureTime} -> ${leg.destinationCode} ${leg.arrivalTime}). ${leg.haltWarning || leg.connectionNote || 'Check luggage and platform early.'}`;

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NorthSouthRailTour2026//TripCompanion//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:train-${leg.trainNumber}-2026@railtour26.local`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(startDate)}`,
    `DTEND:${toIcsUtc(endDate)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description.replace(/,/g, '\\,')}`,
    `LOCATION:${leg.originName} / ${leg.destinationName}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'TRIGGER:-PT15M',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:AUDIO',
    'TRIGGER:-PT5M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsLines], {type: 'text/calendar;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `wakeup-${leg.trainNumber}-${leg.originCode}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function playSoftAlertChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
  } catch {
    // Ignore audio context autoplay restrictions
  }
}
