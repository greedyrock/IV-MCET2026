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

export function isCoolWeatherCode(code: number, tempC: number): boolean {
  return tempC <= 12 || (code >= 51 && code <= 99);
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
  isTrainJourney: boolean;
  activeTrain: TrainLeg | null;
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
  const tripStartMs = Date.parse(TRAIN_LEGS[0].departureIsoIst);
  const tripEndMs = Date.parse(TRAIN_LEGS[TRAIN_LEGS.length - 1].arrivalIsoIst);

  const istDate = new Date(nowMs + 5.5 * 60 * 60 * 1000);
  const istIsoDate = istDate.toISOString().slice(0, 10);

  if (nowMs < tripStartMs) {
    return {
      phase: 'pre-trip',
      isTrainJourney: false,
      activeTrain: null,
      activeDay: TRIP_DAYS[0],
      nextTrain: TRAIN_LEGS[0],
      countdownLabel: 'Departure Countdown',
      countdownTargetTitle: '12076 CLT Jan Shatabdi · TVC to ERS',
      countdownText: formatCountdown(tripStartMs - nowMs),
    };
  }

  if (nowMs > tripEndMs) {
    return {
      phase: 'completed',
      isTrainJourney: false,
      activeTrain: null,
      activeDay: TRIP_DAYS[TRIP_DAYS.length - 1],
      nextTrain: null,
      countdownLabel: 'Circuit Complete',
      countdownTargetTitle: 'Arrived at Thiruvananthapuram Central',
      countdownText: '16 Days Completed',
    };
  }

  const matchedDay = TRIP_DAYS.find((d) => d.isoDate === istIsoDate) || TRIP_DAYS[0];

  const aboardTrain = TRAIN_LEGS.find(
    (leg) => nowMs >= Date.parse(leg.departureIsoIst) && nowMs <= Date.parse(leg.arrivalIsoIst),
  );
  if (aboardTrain) {
    const arrMs = Date.parse(aboardTrain.arrivalIsoIst);
    return {
      phase: 'in-trip',
      isTrainJourney: true,
      activeTrain: aboardTrain,
      activeDay: matchedDay,
      nextTrain: aboardTrain,
      countdownLabel: `En Route to ${aboardTrain.destinationName}`,
      countdownTargetTitle: `${aboardTrain.trainNumber} ${aboardTrain.name}`,
      countdownText: formatCountdown(arrMs - nowMs),
    };
  }

  const upcomingTrain = TRAIN_LEGS.find((leg) => Date.parse(leg.departureIsoIst) > nowMs) || null;
  if (upcomingTrain) {
    const depMs = Date.parse(upcomingTrain.departureIsoIst);
    return {
      phase: 'in-trip',
      isTrainJourney: false,
      activeTrain: null,
      activeDay: matchedDay,
      nextTrain: upcomingTrain,
      countdownLabel: `Next Boarding · ${upcomingTrain.originCode}`,
      countdownTargetTitle: `${upcomingTrain.trainNumber} ${upcomingTrain.name}`,
      countdownText: formatCountdown(depMs - nowMs),
    };
  }

  return {
    phase: 'in-trip',
    isTrainJourney: false,
    activeTrain: null,
    activeDay: matchedDay,
    nextTrain: null,
    countdownLabel: 'Final Leg',
    countdownTargetTitle: matchedDay.headline,
    countdownText: 'In Progress',
  };
}

/**
 * Indian Railways Overnight Coach Berth Decoder (SL, 3AC, 3E, 2AC only)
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
