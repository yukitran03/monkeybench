import type { SVGProps } from "react";

// Monkeybench's own icons, drawn on a 24-unit grid: a 1.8 stroke with round ends, and a faint
// fill of the same colour inside the main shape (the duotone that sets them apart). They take
// their colour from the text and their size from a class, like the type around them.

type IconProps = Omit<SVGProps<SVGSVGElement>, "children">;

function Svg({ children, className, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={className ?? "size-4"}
      {...rest}
    >
      {children}
    </svg>
  );
}

/** The faint inner fill. */
function Tint(props: SVGProps<SVGPathElement>) {
  return <path fill="currentColor" fillOpacity={0.16} stroke="none" {...props} />;
}

export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </Svg>
);

export const IconX = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const IconChevron = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 5l7 7-7 7" />
  </Svg>
);

export const IconArrowOut = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 17L17 7M9 7h8v8" />
  </Svg>
);

export const IconExternal = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M4 8a2 2 0 0 1 2-2h4v14H6a2 2 0 0 1-2-2z" />
    <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
  </Svg>
);

export const IconCheckCircle = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z" />
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l2.8 2.8L16 9.8" />
  </Svg>
);

export const IconXCircle = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z" />
    <circle cx="12" cy="12" r="9" />
    <path d="M9 9l6 6M15 9l-6 6" />
  </Svg>
);

/** Not done yet: a dashed ring. */
export const IconPending = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" strokeDasharray="2.6 3" />
  </Svg>
);

export const IconPulse = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12h4l2.5-6 5 12 2.5-6H21" />
  </Svg>
);

export const IconTrendUp = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M3 17l6-6 4 4 8-8v13H3z" />
    <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
  </Svg>
);

export const IconTarget = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z" />
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" />
  </Svg>
);

export const IconClock = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 5a8 8 0 1 1 0 16 8 8 0 0 1 0-16z" />
    <circle cx="12" cy="13" r="8" />
    <path d="M12 13V9.5M10 2.5h4M12 2.5V5M18.5 6.5l1.3-1.3" />
  </Svg>
);

export const IconHourglass = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M9 20.5h6l-3-4.2z" />
    <path d="M6.5 3h11M6.5 21h11M8 3v2.5c0 2.2 1.6 4 4 6.5 2.4-2.5 4-4.3 4-6.5V3M8 21v-2.5c0-2.2 1.6-4 4-6.5 2.4 2.5 4 4.3 4 6.5V21" />
  </Svg>
);

export const IconLock = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z" />
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2" />
  </Svg>
);

/** A rubber stamp: what sealing an hour does. */
export const IconStamp = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M5 14.5a1.5 1.5 0 0 1 1.5-1.5h11a1.5 1.5 0 0 1 1.5 1.5V18H5z" />
    <circle cx="12" cy="5.5" r="2.5" />
    <path d="M10.5 8v5M13.5 8v5M6.5 13h11a1.5 1.5 0 0 1 1.5 1.5V18H5v-3.5A1.5 1.5 0 0 1 6.5 13zM6 21h12" />
  </Svg>
);

/** Checked and sealed: a shield with a tick. */
export const IconShieldCheck = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6z" />
    <path d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6zM9 12l2.2 2.2L15.5 10" />
  </Svg>
);

/** A test run, not the real thing. */
export const IconFlask = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M7.3 15h9.4l2.1 3.4a1.5 1.5 0 0 1-1.3 2.3H6.5a1.5 1.5 0 0 1-1.3-2.3z" />
    <path d="M9 3h6M10 3v6.2L5.2 18.4A1.5 1.5 0 0 0 6.5 20.7h11a1.5 1.5 0 0 0 1.3-2.3L14 9.2V3M7.3 15h9.4" />
  </Svg>
);

export const IconNotes = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 6c-3.5-1.5-6.5-1.5-9-.5V19c2.5-1 5.5-1 9 .5z" />
    <path d="M3 5.5c2.5-1 5.5-1 9 .5 3.5-1.5 6.5-1.5 9-.5V19c-2.5-1-5.5-1-9 .5-3.5-1.5-6.5-1.5-9-.5zM12 6v13.5" />
  </Svg>
);

export const IconAgent = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M7 8h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3z" />
    <rect x="4" y="8" width="16" height="11" rx="3" />
    <path d="M12 8V5.5M10 16h4M2 12.5v2M22 12.5v2" />
    <circle cx="12" cy="4.3" r="1.2" />
    <circle cx="9" cy="12.5" r="1.1" fill="currentColor" />
    <circle cx="15" cy="12.5" r="1.1" fill="currentColor" />
  </Svg>
);

export const IconMemory = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 5a3 3 0 0 0-5.5 1.7A3 3 0 0 0 4 11a3 3 0 0 0 1.5 5.2A3 3 0 0 0 9 20a3 3 0 0 0 3-1.5z" />
    <path d="M12 5a3 3 0 0 0-5.5 1.7A3 3 0 0 0 4 11a3 3 0 0 0 1.5 5.2A3 3 0 0 0 9 20a3 3 0 0 0 3-1.5M12 5a3 3 0 0 1 5.5 1.7A3 3 0 0 1 20 11a3 3 0 0 1-1.5 5.2A3 3 0 0 1 15 20a3 3 0 0 1-3-1.5M12 5v13.5M8.5 10.5c1 .3 1.8 1 2 2M15.5 10.5c-1 .3-1.8 1-2 2" />
  </Svg>
);

/** One of the 1,000 monkeys. */
export const IconMonkey = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 5.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z" />
    <circle cx="4.8" cy="11.5" r="2.4" />
    <circle cx="19.2" cy="11.5" r="2.4" />
    <circle cx="12" cy="12" r="6.8" />
    <path d="M8.6 15.2c.9-1.4 2-2 3.4-2s2.5.6 3.4 2c-.7 1.5-1.9 2.3-3.4 2.3s-2.7-.8-3.4-2.3z" />
    <circle cx="9.8" cy="10.4" r="0.9" fill="currentColor" />
    <circle cx="14.2" cy="10.4" r="0.9" fill="currentColor" />
  </Svg>
);

export const IconScale = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M2.5 13a2.5 2.5 0 0 0 5 0zM16.5 13a2.5 2.5 0 0 0 5 0z" />
    <path d="M12 5v15M7.5 20h9M5 7h14M5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z" />
    <circle cx="12" cy="4" r="1" />
  </Svg>
);

export const IconSun = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z" />
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
  </Svg>
);

export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </Svg>
);

export const IconReplay = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 4v5h5M4.6 9A8 8 0 1 1 4 13" />
  </Svg>
);

export const IconOffline = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.5 4.3 4.3 0 0 0 7 18z" />
    <path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.5 4.3 4.3 0 0 0 7 18zM3 3l18 18" />
  </Svg>
);

export const IconNotFound = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z" />
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5L20 20M8.5 8.5l4 4M12.5 8.5l-4 4" />
  </Svg>
);

/** Changing a number on purpose, to watch the check catch it. */
export const IconTamper = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M5 19l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L9 18z" />
    <path d="M5 19l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L9 18zM13.5 7.5l3 3M14 20h6" />
  </Svg>
);

/** A sealed document: the pre-registration. */
export const IconSealedDoc = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M6 3h8l4 4v14H6z" />
    <path d="M14 3H6v18h12V7zM14 3v4h4M9 9.5h4" />
    <circle cx="12" cy="15.5" r="2.6" />
    <path d="M11 18l-1 2.5M13 18l1 2.5" />
  </Svg>
);

/** A banana: what every monkey is after. */
export const IconBanana = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M15.5 4.5C17.6 8.2 17.3 12.8 14.3 16 11.7 18.8 8 19.9 4.7 19.4c-.6-.1-.6-.9 0-1.1 3-1 5.6-2.9 7.3-5.6 1.6-2.5 2.2-5.3 1.9-7.9z" />
    <path d="M15.5 4.5C17.6 8.2 17.3 12.8 14.3 16 11.7 18.8 8 19.9 4.7 19.4c-.6-.1-.6-.9 0-1.1 3-1 5.6-2.9 7.3-5.6 1.6-2.5 2.2-5.3 1.9-7.9z" />
    <path d="M13.9 4.8l.3-1.9 1.6.3-.3 1.3M15.4 8.8c.1 2.9-1.3 5.6-3.9 7.6" />
  </Svg>
);

/** Two 1-minute candles: the prices an hour is settled on. */
export const IconCandles = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M7 6h4a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" />
    <rect x="6" y="6" width="6" height="9" rx="1" />
    <rect x="14" y="9" width="5" height="7" rx="1" />
    <path d="M9 3v3M9 15v5M16.5 5.5V9M16.5 16v4" />
  </Svg>
);

/** A shopping cart: the buyers. */
export const IconCart = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M6.1 8h14.4l-1.8 6.3a1.5 1.5 0 0 1-1.5 1.1H8.8a1.5 1.5 0 0 1-1.5-1.2z" />
    <path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1" />
    <circle cx="9.5" cy="19.5" r="1.3" />
    <circle cx="17" cy="19.5" r="1.3" />
  </Svg>
);

/** Two tokens: the hour's picks. */
export const IconCoins = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M9 4.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z" />
    <circle cx="9" cy="10" r="5.5" />
    <circle cx="9" cy="10" r="2.3" />
    <path d="M14.3 8.54A5.5 5.5 0 1 1 9.69 15.46" />
  </Svg>
);

export const IconTree = (p: IconProps) => (
  <Svg {...p}>
    <Tint d="M12 3l5 6h-2.5l4.5 5.5h-3l3.5 5h-15l3.5-5h-3L9.5 9H7z" />
    <path d="M12 3l5 6h-2.5l4.5 5.5h-3l3.5 5h-15l3.5-5h-3L9.5 9H7z" />
    <path d="M12 19.5V22" />
  </Svg>
);
