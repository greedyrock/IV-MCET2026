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
  isoDate: string; // YYYY-MM-DD
  shortDate: string; // Dec 16
  weekday: string; // Wed
  chapter: string;
  headline: string;
  climateZone: ClimateZone;
  weatherLocationId: WeatherLocationId;
  backdropImage: string;
  fallbackGradient: string;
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
  coords: [number, number]; // [lng, lat]
}

export interface TrainLeg {
  trainNumber: string;
  name: string;
  legOrder: number;
  dateLabel: string;
  departureIsoIst: string; // YYYY-MM-DDTHH:mm:00+05:30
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
  wakeupAlertIsoIst?: string;
  wakeupLabel?: string;
  stops: TrainStationStop[];
  routeCoords: [number, number][]; // [lng, lat] polyline
  checklistItems: string[];
}

export interface RoadSegment {
  id: string;
  label: string;
  dateLabel: string;
  mode: 'ac-bus' | 'night-bus';
  durationLabel: string;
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
  coords: [number, number]; // [lng, lat]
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

export interface TrainStatusSnapshot {
  trainNumber: string;
  source: 'live' | 'cached' | 'scheduled-fallback';
  fetchedAt: number;
  cacheAgeSeconds: number;
  stale: boolean;
  delayMinutes: number | null;
  currentStatus: string;
  events: TrainEvent[];
  upstreamConfigured: boolean;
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
  slotIndexInBay: number; // 0-based position within the bay
  isSideBerth: boolean;
}
