/**
 * Static page canvas: a faint grid and a soft aura at the top.
 * Pure CSS, so it costs nothing at runtime and never blocks clicks.
 */
export default function BackgroundWrapper({ children }) {
  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none print:hidden">
        <div className="absolute inset-0 of-canvas-aura" />
        <div className="absolute inset-0 of-canvas-grid" />
      </div>

      <div className="relative z-10 min-h-screen w-full">
        {children}
      </div>
    </>
  );
}
