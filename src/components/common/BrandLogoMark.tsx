import { useEffect, useState } from 'react';

interface BrandLogoMarkProps {
  name: string;
  logo?: string;
  className?: string;
}

function getBrandInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s&/-]+/)
    .filter(Boolean);
  if (words.length === 0) return 'PD';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function BrandLogoMark({ name, logo, className = '' }: BrandLogoMarkProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logo]);

  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`max-h-full max-w-full w-auto h-auto object-contain select-none ${className}`}
      />
    );
  }

  const initials = getBrandInitials(name);

  return (
    <div
      className={`inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#EEF4ED] border border-[#A8C99A]/45 text-[#285943] relative select-none ${className}`}
      aria-label={`${name} emblem`}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className="w-full h-full p-1.5 text-[#285943]"
        aria-hidden="true"
      >
        <circle
          cx="24"
          cy="24"
          r="20"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1.25"
          strokeDasharray="3 3"
        />
        <path
          d="M14 14C17.5 11.5 22 11 24 11C26 11 30.5 11.5 34 14"
          stroke="#F2B96F"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-extrabold tracking-tight text-[#285943]">
        {initials}
      </span>
    </div>
  );
}
