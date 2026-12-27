/** The cross that closes, dismisses or clears: one drawing and one feel everywhere. */
export function Close({ small, className = "", label = "Close", ...rest }: { small?: boolean; label?: string } & Omit<React.ComponentProps<"button">, "children">) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={`close-btn ${small ? "size-7" : "size-9"} ${className}`}>
      <svg viewBox="0 0 16 16" className={small ? "size-3" : "size-3.5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M3 3l10 10M13 3L3 13" />
      </svg>
    </button>
  )
}
