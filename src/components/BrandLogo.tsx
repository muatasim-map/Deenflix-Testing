interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className = '' }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="#141414" stroke="#2A2A2A" strokeWidth="2.5" />
        <path
          d="M19 15h14.5c9.8 0 16.5 6.8 16.5 17s-6.7 17-16.5 17H19V15zm8.2 7.2v19.6h6c5.4 0 8.6-3.7 8.6-9.8s-3.2-9.8-8.6-9.8h-6z"
          fill="#E50914"
        />
        <path d="M27.2 26.8l9.2 5.2-9.2 5.2V26.8z" fill="#F5F5F7" />
      </svg>
      {!compact && (
        <span className="font-extrabold tracking-[0.14em] text-[#E50914] text-lg sm:text-xl leading-none">
          DEENFLIX
        </span>
      )}
    </span>
  );
}
