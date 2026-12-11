import {ALL_BACKDROP_ASSETS, getBackdropForDay} from '../data/dayBackdrops';

interface DayBackdropStageProps {
  dayNumber: number;
}

/**
 * Fixed full-viewport atmospheric photograph layer that crossfades cleanly between
 * all 16 tour days without repaint jank on mobile scroll, topped with a calm
 * adaptive Dark Smoked / Light Frosted veil for comfortable eye-friendly reading.
 */
export function DayBackdropStage({dayNumber}: DayBackdropStageProps) {
  const activeBackdrop = getBackdropForDay(dayNumber);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[var(--glass-canvas)] select-none"
    >
      {ALL_BACKDROP_ASSETS.map((asset) => {
        const isActive = asset.id === activeBackdrop.id;
        return (
          <img
            key={asset.id}
            src={asset.src}
            alt=""
            decoding="async"
            loading={isActive ? 'eager' : 'lazy'}
            referrerPolicy="no-referrer"
            style={{objectPosition: asset.objectPosition || 'center'}}
            className={`absolute inset-0 w-full h-full object-cover scale-[1.03] transition-opacity duration-500 ease-out will-change-[opacity] ${
              isActive ? 'opacity-100' : 'opacity-0'
            }`}
          />
        );
      })}

      {/* Calm measured atmospheric veil — keeps bright skies & dark photos easy on the eyes */}
      <div className="absolute inset-0 glass-backdrop-veil" />
    </div>
  );
}
