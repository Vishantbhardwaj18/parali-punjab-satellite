import React, { useState } from 'react';
import { Orbit } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackLabel?: string;
  loading?: 'eager' | 'lazy';
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  imgClassName = 'h-full w-full object-cover',
  fallbackLabel,
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const hasPositionClass = /\b(absolute|fixed|sticky|static)\b/.test(className);

  return (
    <div
      className={`${hasPositionClass ? '' : 'relative '}overflow-hidden bg-slate-200 dark:bg-slate-800 ${className}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          loading={loading}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`${imgClassName} transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-200 via-slate-100 to-slate-200 p-4 text-center text-slate-500 dark:from-slate-800 dark:via-slate-900 dark:to-slate-800 dark:text-slate-400">
          <Orbit className="h-7 w-7 opacity-60" aria-hidden="true" />
          <span className="max-w-xs text-xs font-medium">{fallbackLabel || alt}</span>
        </div>
      )}
    </div>
  );
};
