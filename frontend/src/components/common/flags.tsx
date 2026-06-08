import type { CSSProperties } from "react";

/** Inline-SVG flags for the staff frontend. Same shapes as the tablet's
 *  set — duplicated here because Vite can't reach across the two
 *  separate apps. Inlining is deliberate: emoji flags render as bare
 *  letters ("UZ") on Windows where the regional indicator glyphs are
 *  missing, which is exactly the OS most front-desk PCs run. */

interface FlagProps {
  className?: string;
  style?: CSSProperties;
}

/** Uzbekistan flag. */
export function FlagUZ({ className, style }: FlagProps) {
  return (
    <svg
      viewBox="0 0 18 12"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      role="img"
      aria-label="O'zbekiston bayrog'i"
    >
      <rect width="18" height="4" fill="#0099B5" />
      <rect y="4" width="18" height="4" fill="#fff" />
      <rect y="8" width="18" height="4" fill="#1EB53A" />
      <rect y="3.9" width="18" height="0.2" fill="#CE1126" />
      <rect y="7.9" width="18" height="0.2" fill="#CE1126" />
      <circle cx="3" cy="2" r="1" fill="#fff" />
      <circle cx="3.5" cy="2" r="0.9" fill="#0099B5" />
      {[
        [5, 1.2],
        [6, 1.2],
        [7, 1.2],
        [5, 2],
        [6, 2],
        [7, 2],
        [8, 2],
        [5, 2.8],
        [6, 2.8],
        [7, 2.8],
        [8, 2.8],
        [9, 2.8],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="0.18" fill="#fff" />
      ))}
    </svg>
  );
}

/** Russia — three equal horizontal bands. */
export function FlagRU({ className, style }: FlagProps) {
  return (
    <svg
      viewBox="0 0 18 12"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      role="img"
      aria-label="Флаг России"
    >
      <rect width="18" height="4" fill="#fff" />
      <rect y="4" width="18" height="4" fill="#0039A6" />
      <rect y="8" width="18" height="4" fill="#D52B1E" />
    </svg>
  );
}

/** United Kingdom — Union Jack (simplified for small sizes). */
export function FlagGB({ className, style }: FlagProps) {
  return (
    <svg
      viewBox="0 0 60 30"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      role="img"
      aria-label="Flag of the United Kingdom"
    >
      <clipPath id="t-gb">
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path
        d="M0,0 L60,30 M60,0 L0,30"
        clipPath="url(#t-gb)"
        stroke="#C8102E"
        strokeWidth="4"
      />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}
