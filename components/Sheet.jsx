/** Ruler frame of a drawing sheet: ticks along all four edges and a cross in each corner. */
export default function Sheet({ className = "", children }) {
  return (
    <div className={`${children ? "relative" : "pointer-events-none"} ${className}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-3">
        <span className="of-ticks-x absolute inset-x-3 top-0" />
        <span className="of-ticks-x absolute inset-x-3 bottom-0" />
        <span className="of-ticks-y absolute inset-y-3 left-0" />
        <span className="of-ticks-y absolute inset-y-3 right-0" />
        {["-left-px -top-px", "-right-px -top-px", "-bottom-px -left-px", "-bottom-px -right-px"].map((corner) => (
          <svg key={corner} viewBox="0 0 11 11" className={`absolute h-[11px] w-[11px] text-foreground ${corner}`}>
            <path d="M5.5 0v11M0 5.5h11" stroke="currentColor" />
          </svg>
        ))}
      </div>
      {children}
    </div>
  );
}
