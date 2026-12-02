import React, { useEffect, useState } from 'react';

interface UserAvatarProps {
  src?: unknown;
  name: string;
  sizeClass?: string;
  textSizeClass?: string;
  borderClass?: string;
}

export function isValidAvatarUrl(value: unknown): value is string {
  return typeof value === 'string' && /^(https?:\/\/|data:image\/|blob:)/i.test(value.trim());
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name,
  sizeClass = 'w-8 h-8',
  textSizeClass = 'text-xs',
  borderClass = 'border border-slate-200 dark:border-slate-700'
}) => {
  const validSrc = isValidAvatarUrl(src) ? src.trim() : undefined;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [validSrc]);

  const initial = (name || 'U').trim().charAt(0).toUpperCase() || 'U';
  const showImage = Boolean(validSrc && failedSrc !== validSrc);

  if (showImage && validSrc) {
    return (
      <img
        src={validSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(validSrc)}
        className={`${sizeClass} rounded-full ${borderClass} object-cover shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClass} rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center ${textSizeClass} font-bold shrink-0`}
    >
      {initial}
    </div>
  );
};
