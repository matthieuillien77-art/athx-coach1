type P = { size?: number };
const base = (size = 22) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
});

export const IconToday = ({ size }: P) => (
  <svg {...base(size)}><path d="M6.5 6.5h11M6.5 17.5h11" /><path d="M4 9v6M20 9v6M2 11v2M22 11v2" /><path d="M6.5 6.5v11M17.5 6.5v11" /></svg>
);
export const IconCalendar = ({ size }: P) => (
  <svg {...base(size)}><rect x="3" y="4.5" width="18" height="16" rx="2.5" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /></svg>
);
export const IconJournal = ({ size }: P) => (
  <svg {...base(size)}><path d="M5 3.5h11a3 3 0 0 1 3 3v14H8a3 3 0 0 1-3-3z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>
);
export const IconTests = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);
export const IconSettings = ({ size }: P) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
);
export const IconChevron = ({ size, dir = "right" }: P & { dir?: "left" | "right" }) => (
  <svg {...base(size)}>{dir === "right" ? <path d="M9 6l6 6-6 6" /> : <path d="M15 6l-6 6 6 6" />}</svg>
);
export const IconCheck = ({ size }: P) => (
  <svg {...base(size)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
export const IconPlus = ({ size }: P) => (
  <svg {...base(size)}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconSync = ({ size }: P) => (
  <svg {...base(size)}><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" /></svg>
);
export const IconCoach = ({ size }: P) => (
  <svg {...base(size)}><path d="M12 3a4 4 0 0 1 4 4v4a4 4 0 0 1-8 0V7a4 4 0 0 1 4-4z" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
);
export const IconUser = ({ size }: P) => (
  <svg {...base(size)}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
);
export const IconHome = ({ size }: P) => (
  <svg {...base(size)}><path d="M3 10.5 12 4l9 6.5" /><path d="M5.5 9v11h13V9" /><path d="M10 20v-5h4v5" /></svg>
);
export const IconBarbell = ({ size }: P) => (
  <svg {...base(size)}><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" /></svg>
);
export const IconFocus = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" /><circle cx="12" cy="12" r="2.5" /></svg>
);
export const IconClose = ({ size }: P) => (
  <svg {...base(size)}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
/** Couronne de laurier : réservée aux records. */
export const IconLaurel = ({ size = 18 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M11.5 21.5C6.8 20.6 3.5 16.6 3.5 11.8c0-2.4.8-4.6 2.1-6.3l.8.6C5.2 7.6 4.5 9.6 4.5 11.8c0 4.3 3 7.9 7.2 8.7z" />
    <path d="M12.5 21.5c4.7-.9 8-4.9 8-9.7 0-2.4-.8-4.6-2.1-6.3l-.8.6c1.2 1.5 1.9 3.5 1.9 5.7 0 4.3-3 7.9-7.2 8.7z" />
    <ellipse cx="5.3" cy="6.6" rx="1.4" ry="2.6" transform="rotate(-15 5.3 6.6)" />
    <ellipse cx="3.6" cy="11" rx="1.4" ry="2.6" transform="rotate(-50 3.6 11)" />
    <ellipse cx="4.6" cy="15.6" rx="1.4" ry="2.6" transform="rotate(-75 4.6 15.6)" />
    <ellipse cx="7.8" cy="19.2" rx="1.4" ry="2.6" transform="rotate(-100 7.8 19.2)" />
    <ellipse cx="18.7" cy="6.6" rx="1.4" ry="2.6" transform="rotate(15 18.7 6.6)" />
    <ellipse cx="20.4" cy="11" rx="1.4" ry="2.6" transform="rotate(50 20.4 11)" />
    <ellipse cx="19.4" cy="15.6" rx="1.4" ry="2.6" transform="rotate(75 19.4 15.6)" />
    <ellipse cx="16.2" cy="19.2" rx="1.4" ry="2.6" transform="rotate(100 16.2 19.2)" />
  </svg>
);
export const IconCamera = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.5" /></svg>
);
export const IconSpark = ({ size }: P) => (
  <svg {...base(size)}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z" /></svg>
);
