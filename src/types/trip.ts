export type ClimateZone = 'coastal' | 'plains' | 'desert' | 'alpine';

export type TransportMode = 'train' | 'ac-bus' | 'night-bus' | 'walking-only' | 'mixed';

export type WeatherLocationId =
  | 'tvc'
  | 'ers'
  | 'agra'
  | 'jaisalmer'
  | 'delhi'
  | 'manali'
  | 'triund'
  | 'goa';

export type DayAccentKey = 'default' | 'agra' | 'jaisalmer' | 'manali' | 'triund' | 'goa';

export type AppTab = 'itinerary' | 'map' | 'trains' | 'essentials';

export interface ActivityItem {
  id: string;
  time: string;
  title: string;
  detail: string;
  kind: 'train' | 'bus' | 'sightseeing' | 'stay' | 'alert';
  trainNumber?: string;
  hotelId?: string;
  mapsQuery?: string;
}

export interface TripNotice {
  level: 'info' | 'warning' | 'alpine';
  title: string;
  body: string;
}

export interface TripDay {
  dayNumber: number;
  isoDate: string;
  shortDate: string;
  weekday: string;
  chapter: string;
  headline: string;
  climateZone: ClimateZone;
  accentKey: DayAccentKey;
  weatherLocationId: WeatherLocationId;
  transportMode: TransportMode;
  mealsIncluded: string;
  hotelId?: string;
  trainNumbers: string[];
  activities: ActivityItem[];
  notices: TripNotice[];
}

export interface TrainStationStop {
  code: string;
  name: string;
  time: string;
  dayOffset: number;
  note?: string;
  coords: [number, number];
}

export interface TrainLeg {
  trainNumber: string;
  name: string;
  legOrder: number;
  dateLabel: string;
  departureIsoIst: string;
  arrivalIsoIst: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  departureTime: string;
  arrivalTime: string;
  durationLabel: string;
  runningDays: string;
  haltWarning?: string;
  connectionNote?: string;
  stops: TrainStationStop[];
  routeCoords: [number, number][];
  checklistItems: string[];
}

export interface RoadSegment {
  id: string;
  label: string;
  dateLabel: string;
  mode: 'ac-bus' | 'night-bus';
  durationLabel: string;
  dayNumbers: number[];
  coords: [number, number][];
}

export interface HotelStay {
  id: string;
  name: string;
  city: string;
  neighborhood: string;
  dates: string;
  stayType: string;
  sharingBasis: string;
  checkIn: string;
  checkOut: string;
  mealsIncluded: string;
  highlights: string[];
  weatherLocationId: WeatherLocationId;
  coords: [number, number];
  mapsUrl: string;
}

export interface WeatherSnapshot {
  id: WeatherLocationId;
  name: string;
  elevationM: number;
  currentTempC: number;
  feelsLikeC: number;
  weatherCode: number;
  windKmh: number;
  precipProb: number;
  snowfallCm: number;
  minC: number;
  maxC: number;
  precipMaxProb: number;
  snowfallSumCm: number;
  sunrise: string;
  sunset: string;
  fetchedAt: number;
  source: 'live' | 'cached' | 'seasonal-fallback';
}

export interface TrainEvent {
  station: string;
  status: string;
  time: string;
  raw?: string;
}

export interface StationRef {
  code: string;
  name: string;
}

export interface LiveTrainLocation {
  latitude: number;
  longitude: number;
  precision: 'gps' | 'station';
  stationCode?: string;
  stationName?: string;
  observedAt: string | null;
  source?: string;
}

export interface TrainFreshness {
  state: 'LIVE' | 'RECENT' | 'STALE';
  observedAt: string | null;
  updatedAt: string | null;
  ageSeconds: number | null;
}

export interface TrainRouteProgress {
  completedStops: number | null;
  remainingStops: number | null;
  totalStops: number | null;
  percent: number | null;
}

export interface TrainStatusSnapshot {
  trainNumber: string;
  trainName?: string | null;
  journeyDate?: string | null;
  runStatus?: string | null;
  envelopeStatus?: 'SUCCESS' | 'STALE_DATA' | 'ERROR';
  source: 'live' | 'cached' | 'scheduled-fallback';
  fetchedAt: number;
  cacheAgeSeconds: number;
  stale: boolean;
  delayMinutes: number | null;
  speedKmph?: number | null;
  currentStation?: StationRef | null;
  previousStation?: StationRef | null;
  nextStation?: StationRef | null;
  eta?: {
    stationCode: string | null;
    timeIst: string | null;
    rawValue: string | null;
    source: string | null;
  } | null;
  routeProgress?: TrainRouteProgress | null;
  liveLocation?: LiveTrainLocation | null;
  freshness?: TrainFreshness | null;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  exceptions?: string[];
  errorCode?: string | null;
  currentStatus: string;
  events: TrainEvent[];
  upstreamConfigured: boolean;
  notice?: string;
}

export interface PlatformAssignment {
  platform: string;
  confidence: string | null;
  feedbackCount: number | null;
}

export interface StationPlatformEntry {
  station: StationRef;
  assignments: PlatformAssignment[];
}

export interface TrainPlatformsSnapshot {
  trainNumber: string;
  trainName: string | null;
  journeyDate: string | null;
  envelopeStatus: 'SUCCESS' | 'STALE_DATA' | 'ERROR';
  source: 'live' | 'cached' | 'unavailable';
  fetchedAt: number;
  cacheAgeSeconds: number;
  observedAt: string | null;
  stations: StationPlatformEntry[];
  upstreamConfigured: boolean;
  errorCode?: string | null;
  notice?: string;
}

export interface StationBoardTrain {
  trainNumber: string;
  trainName: string;
  trainType: string | null;
  origin: StationRef | null;
  destination: StationRef | null;
  arrival: string | null;
  departure: string | null;
  expectedArrivalIst: string | null;
  expectedDepartureIst: string | null;
  platform: string | null;
  liveStatus: 'at-station' | 'upcoming' | 'departed' | 'scheduled' | 'unknown';
  delayMinutes: number | null;
}

export interface StationLiveBoardSnapshot {
  stationCode: string;
  stationName: string;
  hours: 2 | 4 | 6 | 8;
  windowFrom: string | null;
  windowTo: string | null;
  count: number;
  trains: StationBoardTrain[];
  envelopeStatus: 'SUCCESS' | 'STALE_DATA' | 'ERROR';
  source: 'live' | 'cached' | 'unavailable';
  fetchedAt: number;
  cacheAgeSeconds: number;
  observedAt: string | null;
  freshness: TrainFreshness | null;
  upstreamConfigured: boolean;
  errorCode?: string | null;
  notice?: string;
}

export interface PackingItem {
  id: string;
  label: string;
  category: 'documents' | 'rail' | 'desert' | 'alpine' | 'coastal';
  note?: string;
  mandatory?: boolean;
}

export interface SosContact {
  id: string;
  label: string;
  role: string;
  phone: string;
  editable?: boolean;
}

export type OvernightCoachClass = 'SL' | '3AC' | '3E' | '2AC';

export interface BerthResult {
  coachClass: OvernightCoachClass;
  berthNumber: number;
  maxBerths: number;
  berthType: 'Lower' | 'Middle' | 'Upper' | 'Side Lower' | 'Side Upper';
  bayNumber: number;
  slotIndexInBay: number;
  isSideBerth: boolean;
}
