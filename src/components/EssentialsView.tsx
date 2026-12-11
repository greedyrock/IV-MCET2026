import {
  Check,
  ExternalLink,
  Hotel,
  Phone,
  RotateCcw,
  ShieldAlert,
  Snowflake,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {
  DEFAULT_SOS_CONTACTS,
  HOTELS,
  IMPORTANT_POLICIES,
  PACKAGE_EXCLUSIONS,
  PACKAGE_INCLUSIONS,
  PACKING_ITEMS,
} from '../data/tripData';
import type {PackingItem, WeatherLocationId, WeatherSnapshot} from '../types/trip';
import {M3Button} from './M3Button';

interface EssentialsViewProps {
  focusedHotelId: string | null;
  onClearFocusedHotel: () => void;
  weatherByLocation: Record<WeatherLocationId, WeatherSnapshot>;
}

type EssentialsSubTab = 'hotels' | 'packing' | 'sos';

const PACKING_STORAGE_KEY = 'railtour26_packing_checked_v1';
const CUSTOM_SOS_KEY = 'railtour26_custom_sos_v1';

const CATEGORY_LABELS: Record<PackingItem['category'], string> = {
  documents: 'Mandatory Documents & Meds',
  rail: 'Rail & Overnight Transit',
  desert: 'Jaisalmer Desert Nights',
  alpine: 'Manali Winter & Triund Trek',
  coastal: 'Goa Coast & Return',
};

export function EssentialsView({
  focusedHotelId,
  onClearFocusedHotel,
  weatherByLocation,
}: EssentialsViewProps) {
  const [subTab, setSubTab] = useState<EssentialsSubTab>('hotels');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(PACKING_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [customPhones, setCustomPhones] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_SOS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (focusedHotelId) {
      setSubTab('hotels');
    }
  }, [focusedHotelId]);

  const toggleItem = (id: string) => {
    setCheckedIds((prev) => {
      const next = {...prev, [id]: !prev[id]};
      try {
        localStorage.setItem(PACKING_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const resetPacking = () => {
    setCheckedIds({});
    try {
      localStorage.removeItem(PACKING_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const updateCustomPhone = (id: string, value: string) => {
    setCustomPhones((prev) => {
      const next = {...prev, [id]: value};
      try {
        localStorage.setItem(CUSTOM_SOS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const packedCount = useMemo(
    () => PACKING_ITEMS.filter((item) => checkedIds[item.id]).length,
    [checkedIds],
  );

  const triundMin = weatherByLocation.triund?.minC ?? -2;
  const manaliMin = weatherByLocation.manali?.minC ?? -1;
  const goaMax = weatherByLocation.goa?.maxC ?? 32;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Frosted Depth-Outlined Segmented Pill Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
          <div
            role="tablist"
            aria-label="Trip essentials sections"
            className="inline-flex items-center gap-1 p-1.5 rounded-full glass-panel"
          >
            {(
              [
                {id: 'hotels', label: 'Hotels & Package'},
                {id: 'packing', label: `Packing (${packedCount}/${PACKING_ITEMS.length})`},
                {id: 'sos', label: 'SOS & Contacts'},
              ] as const
            ).map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSubTab(tab.id);
                    if (tab.id !== 'hotels') onClearFocusedHotel();
                  }}
                  className={`min-h-[44px] px-4 sm:px-5 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'glass-depth-outline bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-[var(--md-on-surface-variant)]">
          All stays, policies, checklists, and emergency numbers work 100% offline.
        </p>
      </div>

      {/* HOTELS & PACKAGE */}
      {subTab === 'hotels' && (
        <div className="space-y-5 sm:space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {HOTELS.map((hotel) => {
              const isHighlighted = focusedHotelId === hotel.id;
              const weather = weatherByLocation[hotel.weatherLocationId];
              return (
                <article
                  key={hotel.id}
                  className={`rounded-[26px] sm:rounded-[28px] p-5 sm:p-6 flex flex-col justify-between gap-4 transition-all ${
                    isHighlighted
                      ? 'glass-panel-elevated ring-2 ring-[var(--md-primary)]'
                      : 'glass-panel'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-[var(--md-primary)]">
                          {hotel.city} · {hotel.dates}
                        </div>
                        <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)] mt-1">
                          {hotel.name}
                        </h3>
                      </div>
                      <span className="w-10 h-10 rounded-2xl glass-panel-sub flex items-center justify-center shrink-0 text-[var(--md-on-surface-variant)]">
                        <Hotel className="w-5 h-5" aria-hidden="true" />
                      </span>
                    </div>

                    <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                      {hotel.neighborhood}
                    </p>

                    <div className="pt-3 border-t border-[var(--depth-border)] space-y-1.5 text-xs text-[var(--md-on-surface)]">
                      <div>
                        <span className="text-[var(--md-on-surface-variant)]">Stay:</span>{' '}
                        {hotel.stayType} · {hotel.sharingBasis}
                      </div>
                      <div className="font-mono-tabular">
                        <span className="text-[var(--md-on-surface-variant)] font-sans">
                          Check-in / out:
                        </span>{' '}
                        {hotel.checkIn} / {hotel.checkOut}
                      </div>
                      <div>
                        <span className="text-[var(--md-on-surface-variant)]">Meals:</span>{' '}
                        {hotel.mealsIncluded}
                      </div>
                      {weather && (
                        <div className="font-mono-tabular">
                          <span className="text-[var(--md-on-surface-variant)] font-sans">
                            Forecast:
                          </span>{' '}
                          {Math.round(weather.minC)}°C to {Math.round(weather.maxC)}°C (
                          {weather.elevationM} m)
                        </div>
                      )}
                    </div>

                    <ul className="space-y-1.5 pt-2 text-xs text-[var(--md-on-surface-variant)]">
                      {hotel.highlights.map((hl) => (
                        <li key={hl} className="leading-relaxed">
                          • {hl}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-[var(--depth-border)]">
                    <a
                      href={hotel.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-4 rounded-full glass-btn text-xs font-semibold text-[var(--md-primary)] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Open in Google Maps</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
            <section className="rounded-[26px] sm:rounded-[28px] glass-panel p-5 sm:p-6 space-y-3">
              <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                Package Inclusions
              </h3>
              <ul className="space-y-2 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                {PACKAGE_INCLUSIONS.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>

            <section className="rounded-[26px] sm:rounded-[28px] glass-panel p-5 sm:p-6 space-y-3">
              <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                Not Included (Self-Expense)
              </h3>
              <ul className="space-y-2 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                {PACKAGE_EXCLUSIONS.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>

            <section className="rounded-[26px] sm:rounded-[28px] glass-panel p-5 sm:p-6 space-y-3">
              <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                Important Group Policies
              </h3>
              <ul className="space-y-2 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                {IMPORTANT_POLICIES.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* PACKING LIST */}
      {subTab === 'packing' && (
        <div className="space-y-5 sm:space-y-6">
          <div className="rounded-[26px] sm:rounded-[28px] glass-panel bg-[var(--md-weather-cool)] text-[var(--md-on-weather-cool)] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <Snowflake className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold">
                  Four-Climate Span:{' '}
                  <span className="font-mono-tabular">
                    {Math.round(Math.min(triundMin, manaliMin))}°C
                  </span>{' '}
                  to <span className="font-mono-tabular">{Math.round(goaMax)}°C</span>
                </h2>
                <p className="text-xs opacity-90 max-w-2xl leading-relaxed">
                  Pack modular layers. You move from sub-zero Himalayan nights in Manali and Triund
                  straight into warm coastal Goa within 48 hours. Progress saves locally on this
                  device.
                </p>
              </div>
            </div>

            <M3Button variant="tonal" compact onClick={resetPacking} className="self-start">
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset List</span>
            </M3Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            {(Object.keys(CATEGORY_LABELS) as PackingItem['category'][]).map((category) => {
              const items = PACKING_ITEMS.filter((i) => i.category === category);
              const doneInCat = items.filter((i) => checkedIds[i.id]).length;
              return (
                <section
                  key={category}
                  className="rounded-[26px] sm:rounded-[28px] glass-panel p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--depth-border)]">
                    <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                      {CATEGORY_LABELS[category]}
                    </h3>
                    <span className="font-mono-tabular text-xs font-semibold text-[var(--md-on-surface-variant)]">
                      {doneInCat} / {items.length}
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--depth-border)]">
                    {items.map((item) => {
                      const checked = Boolean(checkedIds[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleItem(item.id)}
                          className="w-full min-h-[56px] py-3.5 text-left flex items-start gap-3.5 group cursor-pointer"
                        >
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-[var(--md-primary)] border-[var(--md-primary)] text-[var(--md-on-primary)]'
                                : 'border-[var(--md-outline)] bg-transparent group-hover:border-[var(--md-on-surface)]'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span
                              className={`block text-sm font-medium leading-snug ${
                                checked
                                  ? 'line-through text-[var(--md-on-surface-variant)]'
                                  : 'text-[var(--md-on-surface)]'
                              }`}
                            >
                              {item.label}
                              {item.mandatory && !checked && (
                                <span className="ml-2 text-xs text-[var(--md-primary)] font-semibold">
                                  Required
                                </span>
                              )}
                            </span>
                            {item.note && (
                              <span className="block text-xs text-[var(--md-on-surface-variant)] mt-1 leading-relaxed">
                                {item.note}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* SOS & CONTACTS */}
      {subTab === 'sos' && (
        <div className="space-y-5 sm:space-y-6">
          <div className="rounded-[26px] sm:rounded-[28px] glass-panel bg-[var(--md-error-container)] text-[var(--md-on-error-container)] p-5 sm:p-6 flex items-start gap-3.5">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold">Emergency & Group Contacts</h2>
              <p className="text-xs leading-relaxed opacity-90">
                Tap any phone number to open your dialer immediately even without mobile data. Save
                your Faculty Coordinator and Bus Lead numbers locally below before departure.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {DEFAULT_SOS_CONTACTS.map((contact) => {
              const phoneValue = contact.editable
                ? customPhones[contact.id] ?? ''
                : contact.phone;
              const cleanTel = phoneValue.replace(/[^+\d]/g, '');

              return (
                <div
                  key={contact.id}
                  className="rounded-[26px] sm:rounded-[28px] glass-panel p-5 sm:p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="text-xs text-[var(--md-on-surface-variant)]">
                      {contact.role}
                    </div>
                    <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)] mt-1">
                      {contact.label}
                    </h3>
                  </div>

                  {contact.editable ? (
                    <div className="flex items-center gap-2.5">
                      <input
                        type="tel"
                        value={phoneValue}
                        onChange={(e) => updateCustomPhone(contact.id, e.target.value)}
                        placeholder="+91 98XXX XXXXX"
                        aria-label={`${contact.label} phone number`}
                        className="flex-1 min-h-[48px] px-4 rounded-2xl glass-input text-base sm:text-sm font-mono-tabular text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]"
                      />
                      {cleanTel.length >= 3 && (
                        <a
                          href={`tel:${cleanTel}`}
                          className="min-h-[48px] px-5 rounded-full glass-btn bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Phone className="w-4 h-4" aria-hidden="true" />
                          <span>Call</span>
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--depth-border)]">
                      <span className="font-mono-tabular text-base sm:text-lg font-bold text-[var(--md-on-surface)]">
                        {phoneValue}
                      </span>
                      <a
                        href={`tel:${cleanTel}`}
                        className="min-h-[48px] px-5 py-2 rounded-full glass-btn bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <Phone className="w-4 h-4" aria-hidden="true" />
                        <span>Call Now</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
