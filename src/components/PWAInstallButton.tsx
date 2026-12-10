import {Download, Share, WifiOff, X} from 'lucide-react';
import {useState} from 'react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {M3Button} from './M3Button';

interface PWAInstallButtonProps {
  onOpenTrains?: () => void;
}

export function PWAInstallButton({onOpenTrains}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!onOpenTrains) return null;
    return (
      <M3Button variant="tonal" compact onClick={onOpenTrains}>
        Live Trains
      </M3Button>
    );
  }

  if (isInstallable) {
    return (
      <M3Button variant="tonal" compact onClick={() => void install()}>
        <Download className="w-4 h-4" aria-hidden="true" />
        <span>Install App</span>
      </M3Button>
    );
  }

  return (
    <>
      <M3Button
        variant="tonal"
        compact
        onClick={() => setShowGuide(true)}
        aria-label={isIOS ? 'Install IV MCET 2026 on iOS' : 'Save IV MCET 2026 for offline use'}
      >
        {isIOS ? (
          <Share className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Download className="w-4 h-4" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </M3Button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-heading"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[28px] bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] p-6 m3-elevation-3"
          >
            <div className="flex items-start justify-between gap-4">
              <h3 id="pwa-install-heading" className="font-display text-xl font-semibold">
                {isIOS ? 'Install on iPhone / iPad' : 'Install IV MCET 2026'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[48px] min-w-[48px] -mt-2 -mr-2 flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                <li>1. Tap the Share button in Safari at the bottom of your screen.</li>
                <li>2. Scroll down and select Add to Home Screen.</li>
                <li>3. Open IV MCET 26 once on Wi-Fi to cache all 16 days offline.</li>
              </ol>
            ) : (
              <p className="mt-3 text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                Open your browser menu and select Install App or Add to Home Screen. All 16 days,
                hotels, berth guides, and rail maps remain available offline on low-signal stretches.
              </p>
            )}
            <div className="mt-6 flex justify-end">
              <M3Button variant="filled" onClick={() => setShowGuide(false)}>
                Got It
              </M3Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineNotice() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-24 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-40 rounded-2xl bg-[var(--md-amber-container)] text-[var(--md-on-amber-container)] px-4 py-3 flex items-center gap-3 max-w-sm m3-elevation-2"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <p className="text-xs font-medium leading-snug">
        Offline mode active — showing saved itinerary, maps, and last cached RailEngine updates.
      </p>
    </div>
  );
}
