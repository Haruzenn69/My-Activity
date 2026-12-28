interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 48, className }: BrandMarkProps) {
  return (
    <svg
      className={className ? `brand-mark ${className}` : 'brand-mark'}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="64" height="64" rx="19" fill="var(--mtrl-sys-color-primary)" />
      <circle
        cx="32"
        cy="32"
        r="17"
        stroke="var(--mtrl-sys-color-on-primary)"
        strokeOpacity="0.38"
        strokeWidth="4.5"
      />
      <path
        d="M32 15A17 17 0 0 1 49 32"
        stroke="var(--mtrl-sys-color-on-primary)"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M32 32V22.5M32 32L39.5 36.2"
        stroke="var(--mtrl-sys-color-on-primary)"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <circle cx="32" cy="32" r="3" fill="var(--mtrl-sys-color-on-primary)" />
    </svg>
  );
}
