interface PetDropLogoProps {
  inverted?: boolean;
  size?: 'sm' | 'md';
}

export function PetDropLogo({ inverted = false, size = 'md' }: PetDropLogoProps) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className={iconSize}
        aria-hidden="true"
      >
        <rect
          width="40"
          height="40"
          rx="10"
          fill={inverted ? '#F6F3E9' : '#285943'}
        />
        <path
          d="M20 8C20 8 11.5 17 11.5 23.6C11.5 28.6 15.3 32.5 20 32.5C24.7 32.5 28.5 28.6 28.5 23.6C28.5 17 20 8 20 8Z"
          fill={inverted ? '#285943' : '#F6F3E9'}
        />
        <circle cx="16" cy="22.5" r="1.6" fill={inverted ? '#F6F3E9' : '#285943'} />
        <circle cx="20" cy="20.6" r="1.6" fill={inverted ? '#F6F3E9' : '#285943'} />
        <circle cx="24" cy="22.5" r="1.6" fill={inverted ? '#F6F3E9' : '#285943'} />
        <path
          d="M16.5 26.5C16.5 24.8 18.1 23.8 20 23.8C21.9 23.8 23.5 24.8 23.5 26.5C23.5 28 22 28.8 20 28.8C18 28.8 16.5 28 16.5 26.5Z"
          fill="#F2B96F"
        />
      </svg>
      <span
        className={`${textSize} font-extrabold tracking-tight ${
          inverted ? 'text-[#F6F3E9]' : 'text-[#285943]'
        }`}
        style={{ fontFamily: 'Manrope, sans-serif' }}
      >
        PetDrop
      </span>
    </span>
  );
}
