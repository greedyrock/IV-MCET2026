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
    <div className="space-y-6">
      {/* Sub-navigation segmented buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Trip essentials sections"
          className="glass-panel-subtle inline-flex items-center gap-1 p-1 rounded-2xl"
        >
          {(
            [
              {id: 'hotels', label: 'Hotels & Package'},
              {id: 'packing', label: `Packing List (${packedCount}/${PACKING_ITEMS.length})`},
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
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-[#E5A93C] text-[#080B10]' : 'text-[#C7D0DE] hover:text-[#F4F6FA]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#9BA6B8]">
          All stays, policies, checklists, and emergency numbers work 100% offline.
        </p>
      </div>

      {/* HOTELS & PACKAGE */}
      {subTab === 'hotels' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {HOTELS.map((hotel) => {
              const isHighlighted = focusedHotelId === hotel.id;
              const weather = weatherByLocation[hotel.weatherLocationId];
              return (
                <article
                  key={hotel.id}
                  className={`glass-panel rounded-3xl p-6 flex flex-col justify-between gap-4 transition-all ${
                    isHighlighted ? 'ring-1 ring-[#E5A93C]' : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-[#E5A93C] font-medium">
                          {hotel.city} · {hotel.dates}
                        </div>
                        <h3 className="font-display text-xl font-semibold text-[#F4F6FA] mt-1">
                          {hotel.name}
                        </h3>
                      </div>
                      <Hotel className="w-5 h-5 text-[#9BA6B8] shrink-0" aria-hidden="true" />
                    </div>

                    <p className="text-xs text-[#9BA6B8] leading-relaxed">{hotel.neighborhood}</p>

                    <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs text-[#C7D0DE]">
                      <div>
                        <span className="text-[#9BA6B8]">Stay:</span> {hotel.stayType} ·{' '}
                        {hotel.sharingBasis}
                      </div>
                      <div className="font-mono-tabular">
                        <span className="text-[#9BA6B8] font-sans">Check-in / out:</span>{' '}
                        {hotel.checkIn} / {hotel.checkOut}
                      </div>
                      <div>
                        <span className="text-[#9BA6B8]">Meals:</span> {hotel.mealsIncluded}
                      </div>
                      {weather && (
                        <div className="font-mono-tabular">
                          <span className="text-[#9BA6B8] font-sans">Forecast:</span>{' '}
                          {Math.round(weather.minC)}°C to {Math.round(weather.maxC)}°C ({weather.elevationM} m)
                        </div>
                      )}
                    </div>

                    <ul className="space-y-1.5 pt-2 text-xs text-[#9BA6B8]">
                      {hotel.highlights.map((hl) => (
                        <li key={hl} className="leading-relaxed">
                          • {hl}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                    <a
                      href={hotel.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-[#E5A93C] hover:underline flex items-center gap-1.5"
                    >
                      <span>Open in Google Maps</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Package Inclusions, Exclusions & Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <section className="glass-panel rounded-3xl p-6 space-y-3">
              <h3 className="font-display text-lg font-semibold text-[#F4F6FA]">
                Package Inclusions
              </h3>
              <ul className="space-y-2 text-xs text-[#C7D0DE] leading-relaxed">
                {PACKAGE_INCLUSIONS.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>

            <section className="glass-panel rounded-3xl p-6 space-y-3">
              <h3 className="font-display text-lg font-semibold text-[#F4F6FA]">
                Not Included (Self-Expense)
              </h3>
              <ul className="space-y-2 text-xs text-[#C7D0DE] leading-relaxed">
                {PACKAGE_EXCLUSIONS.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>

            <section className="glass-panel rounded-3xl p-6 space-y-3">
              <h3 className="font-display text-lg font-semibold text-[#F4F6FA]">
                Important Group Policies
              </h3>
              <ul className="space-y-2 text-xs text-[#C7D0DE] leading-relaxed">
                {IMPORTANT_POLICIES.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* WEATHER-AWARE 4-CLIMATE PACKING LIST */}
      {subTab === 'packing' && (
        <div className="space-y-6">
          <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Snowflake className="w-5 h-5 text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-[#F4F6FA]">
                  Four-Climate Temperature Span:{' '}
                  <span className="font-mono-tabular text-[#60A5FA]">
                    {Math.round(Math.min(triundMin, manaliMin))}°C
                  </span>{' '}
                  to{' '}
                  <span className="font-mono-tabular text-[#E5A93C]">{Math.round(goaMax)}°C</span>
                </h2>
                <p className="text-xs text-[#9BA6B8] max-w-2xl leading-relaxed">
                  Pack modular layers. You move from sub-zero Himalayan nights in Manali and Triund
                  straight into 31°C coastal Goa within 48 hours. Your checklist saves locally on this
                  device.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetPacking}
              className="glass-control min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#C7D0DE] flex items-center gap-2 self-start md:self-center shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset List</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {(Object.keys(CATEGORY_LABELS) as PackingItem['category'][]).map((category) => {
              const items = PACKING_ITEMS.filter((i) => i.category === category);
              const doneInCat = items.filter((i) => checkedIds[i.id]).length;
              return (
                <section key={category} className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <h3 className="font-display text-lg font-semibold text-[#F4F6FA]">
                      {CATEGORY_LABELS[category]}
                    </h3>
                    <span className="font-mono-tabular text-xs text-[#9BA6B8]">
                      {doneInCat} / {items.length}
                    </span>
                  </div>

                  <div className="divide-y divide-white/10">
                    {items.map((item) => {
                      const checked = Boolean(checkedIds[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleItem(item.id)}
                          className="w-full min-h-[52px] py-3.5 text-left flex items-start gap-3.5 group cursor-pointer"
                        >
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-[#E5A93C] border-[#E5A93C] text-[#080B10]'
                                : 'border-white/25 bg-white/5 group-hover:border-white/40'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span
                              className={`block text-sm font-medium leading-snug ${
                                checked ? 'line-through text-[#9BA6B8]' : 'text-[#F4F6FA]'
                              }`}
                            >
                              {item.label}
                              {item.mandatory && !checked && (
                                <span className="ml-2 text-xs text-[#E5A93C] font-normal">
                                  Required
                                </span>
                              )}
                            </span>
                            {item.note && (
                              <span className="block text-xs text-[#9BA6B8] mt-1 leading-relaxed">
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
        <div className="space-y-6">
          <div className="glass-panel rounded-3xl p-5 sm:p-6 flex items-start gap-3.5">
            <ShieldAlert className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-[#F4F6FA]">
                Emergency & Group Contacts
              </h2>
              <p className="text-xs text-[#9BA6B8] leading-relaxed">
                Tap any phone number to open your dialer immediately even without mobile data. Save
                your Faculty Coordinator and Bus Lead numbers locally below before departing
                Thiruvananthapuram.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {DEFAULT_SOS_CONTACTS.map((contact) => {
              const phoneValue = contact.editable
                ? customPhones[contact.id] ?? ''
                : contact.phone;
              const cleanTel = phoneValue.replace(/[^+\d]/g, '');

              return (
                <div
                  key={contact.id}
                  className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="text-xs text-[#9BA6B8]">{contact.role}</div>
                    <h3 className="font-display text-lg font-semibold text-[#F4F6FA] mt-1">
                      {contact.label}
                    </h3>
                  </div>

                  {contact.editable ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="tel"
                        value={phoneValue}
                        onChange={(e) => updateCustomPhone(contact.id, e.target.value)}
                        placeholder="+91 98XXX XXXXX"
                        aria-label={`${contact.label} phone number`}
                        className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-white/[0.06] border border-white/15 text-sm font-mono-tabular text-[#F4F6FA] placeholder:text-[#9BA6B8]/60 focus:outline-none focus:border-[#E5A93C]"
                      />
                      {cleanTel.length >= 3 && (
                        <a
                          href={`tel:${cleanTel}`}
                          className="min-h-[44px] px-4 rounded-xl bg-[#E5A93C] text-[#080B10] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Call</span>
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                      <span className="font-mono-tabular text-lg font-semibold text-[#F4F6FA]">
                        {phoneValue}
                      </span>
                      <a
                        href={`tel:${cleanTel}`}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E5A93C] text-[#080B10] text-xs font-semibold hover:bg-[#ebb756] flex items-center gap-2 whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5" aria-hidden="true" />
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
