import { PATHS, type IconName } from "./icon-paths";
export type { IconName };

export const Icon = ({ name, size = 22, className = "" }: { name: IconName; size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}><path d={PATHS[name]} /></svg>
);

/** One note and its copies. */
export const Mark = () => (
  <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
    <path d="M13 3h17v20H13z" fill="var(--act)" opacity=".28" /><path d="M9 7h17v20H9z" fill="var(--act)" opacity=".5" /><path d="M5 11h17v20H5z" fill="var(--act)" />
    <path d="M9 25h9v2.600H9z" fill="var(--sheet)" />
  </svg>
);
