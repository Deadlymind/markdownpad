/** The app's mark, the same drawing as the icon in the browser tab. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className="mark">
      <rect width="48" height="48" rx="11" fill="#0083b0" />
      <path d="M12.5 11v26M20.5 11v26M6 19h21M6 29h21" fill="none" stroke="#ffffff" strokeWidth="4.8" />
      <path d="M30 6h12v4.5h-3.75v27H42V42H30v-4.5h3.75v-27H30z" fill="#16242b" />
    </svg>
  );
}
