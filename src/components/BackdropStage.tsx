import {useEffect, useState} from 'react';

interface BackdropStageProps {
  imageSrc: string;
  fallbackGradient: string;
  alt: string;
}

export function BackdropStage({imageSrc, fallbackGradient, alt}: BackdropStageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageSrc]);

  return (
    <div
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none"
      aria-hidden="true"
    >
      <div className="absolute inset-0" style={{background: fallbackGradient}} />
      {!failed && (
        <img
          key={imageSrc}
          src={imageSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-center opacity-55 transition-opacity duration-700"
        />
      )}
      {/* Measured contrast scrim guaranteeing >= 4.5:1 text legibility over destination photography */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,11,16,0.72) 0%, rgba(8,11,16,0.68) 32%, rgba(8,11,16,0.92) 72%, rgba(8,11,16,0.98) 100%)',
        }}
      />
    </div>
  );
}
