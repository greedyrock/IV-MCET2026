import {Download, Share, WifiOff, X} from 'lucide-react';
import {useState} from 'react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onOpenTrains?: () => void;
}

export function PWAInstallButton({onOpenTrains}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (!onOpenTrains) return null;
    return (
      <button
        type="button"
        onClick={onOpenTrains}
        className="glass-control min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] whitespace-nowrap shrink-0 cursor-pointer"
      >
        Live Trains
      </button>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E5A93C] text-[#080B10] text-xs font-semibold hover:bg-[#ebb756] active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="glass-control min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Share className="w-3.5 h-3.5 text-[#E5A93C]" aria-hidden="true" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-heading"
          >
            <div className="glass-dock w-full max-w-sm rounded-3xl p-6">
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="ios-install-heading"
                  className="font-display text-lg font-semibold text-[#F4F6FA]"
                >
                  Install for Offline Rail Use
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation instructions"
                  className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-[#9BA6B8] hover:text-[#F4F6FA] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#C7D0DE]">
                <li>1. Tap the Share button in Safari at the bottom of your screen.</li>
                <li>2. Scroll down and select Add to Home Screen.</li>
                <li>3. Open RailTour26 once on Wi-Fi to cache schedules and routes offline.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-[#E5A93C] text-[#080B10] text-sm font-semibold hover:bg-[#ebb756] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setShowIOSGuide(true)}
      className="glass-control min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-[#F4F6FA] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
    >
      <Download className="w-3.5 h-3.5 text-[#E5A93C]" aria-hidden="true" />
      <span>Offline App</span>
      {showIOSGuide && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4 text-left whitespace-normal"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-dock w-full max-w-sm rounded-3xl p-6">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-display text-lg font-semibold text-[#F4F6FA]">
                Save for Weak Train Signal
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close offline guide"
                className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-[#9BA6B8] hover:text-[#F4F6FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-[#C7D0DE] leading-relaxed">
              Use your browser menu and choose Install App or Add to Home Screen. The full 16-day
              schedule, hotel guide, berth finder, and rail polylines remain available offline.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#E5A93C] text-[#080B10] text-sm font-semibold cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </button>
  );
}

export function OfflineNotice() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-40 glass-dock rounded-2xl px-4 py-3 flex items-center gap-3 max-w-sm"
    >
      <WifiOff className="w-4 h-4 text-[#E5A93C] shrink-0" aria-hidden="true" />
      <p className="text-xs text-[#F4F6FA] leading-snug">
        Offline mode active — showing saved itinerary, maps, and last cached train updates.
      </p>
    </div>
  );
}
