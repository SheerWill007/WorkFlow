/*
 * Isometric line drawings in SVG, matching the truck scene: paper faces, ink edges,
 * one signal-coloured part. Units are arbitrary; x runs down-right, z down-left, y up.
 */

const COS = Math.cos(Math.PI / 6);
export const iso = (x, y, z) => [(x - z) * COS, (x + z) / 2 - y];
const points = (...corners) => corners.map((c) => iso(...c).map((n) => n.toFixed(2)).join(",")).join(" ");

const TONES = {
  paper: ["var(--iso-top)", "var(--iso-left)", "var(--iso-right)"],
  signal: ["var(--brand)", "color-mix(in oklab, var(--brand) 88%, black)", "color-mix(in oklab, var(--brand) 95%, black)"],
};

/** Box with its lowest, furthest corner at (x, y, z). */
export function IsoBox({ x = 0, y = 0, z = 0, w, h, d, tone = "paper", children }) {
  const [top, left, right] = TONES[tone];
  const [X, Y, Z] = [x + w, y + h, z + d];
  return (
    <g stroke="var(--foreground)" strokeWidth="1" strokeLinejoin="round" vectorEffect="non-scaling-stroke">
      <polygon fill={left} points={points([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z])} />
      <polygon fill={right} points={points([X, y, z], [X, y, Z], [X, Y, Z], [X, Y, z])} />
      <polygon fill={top} points={points([x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z])} />
      {children}
    </g>
  );
}

/** Line through isometric points. */
export function IsoLine({ through, className, ...props }) {
  return (
    <polyline
      points={points(...through)}
      fill="none"
      stroke="var(--foreground)"
      strokeWidth="1"
      strokeLinejoin="round"
      className={className}
      {...props}
    />
  );
}

/** Upright disc (coin, clock) standing on y, centred on (x, z). */
export function IsoDisc({ x = 0, y = 0, z = 0, r, h, tone = "paper", children }) {
  const [top, , side] = TONES[tone];
  const [cx, cy] = iso(x, y + h, z);
  const rx = r * COS * Math.SQRT2;
  const ry = rx / Math.sqrt(3);
  return (
    <g stroke="var(--foreground)" strokeWidth="1">
      <path d={`M${cx - rx} ${cy}v${h}a${rx} ${ry} 0 0 0 ${rx * 2} 0v${-h}`} fill={side} />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={top} />
      {children}
    </g>
  );
}

// ------------------------------------------------------------------ feature drawings

function Projects() {
  return (
    <>
      <IsoBox x={-34} z={-34} w={68} d={68} h={6} />
      <IsoBox x={-26} z={-26} y={6} w={30} d={52} h={16} />
      <IsoBox x={8} z={-26} y={6} w={18} d={22} h={34} tone="signal" />
      <IsoBox x={8} z={2} y={6} w={18} d={24} h={10} />
    </>
  );
}

function Tasks() {
  const lanes = [
    [-34, [12, 12, 12]],
    [-11, [12, 12]],
    [12, [12]],
  ];
  return (
    <>
      <IsoBox x={-38} z={-34} w={76} d={68} h={4} />
      {lanes.map(([x, cards], lane) => (
        <g key={x}>
          {lane > 0 && <IsoLine through={[[x - 1.5, 4, -34], [x - 1.5, 4, 34]]} />}
          {cards.map((d, i) => (
            <IsoBox key={i} x={x} z={-28 + i * 18} y={4} w={18} d={d} h={4} tone={lane === 1 && i === 1 ? "signal" : "paper"} />
          ))}
        </g>
      ))}
    </>
  );
}

function Timesheets() {
  const ticks = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);
  return (
    <IsoDisc r={32} h={10} y={-4}>
      {ticks.map((a) => (
        <IsoLine key={a} through={[[Math.cos(a) * 27, 6, Math.sin(a) * 27], [Math.cos(a) * 30.5, 6, Math.sin(a) * 30.5]]} />
      ))}
      <IsoLine through={[[0, 6, 0], [0, 6, -22]]} strokeWidth="1.6" />
      <IsoLine through={[[0, 6, 0], [15, 6, 0]]} stroke="var(--brand)" strokeWidth="2.6" />
    </IsoDisc>
  );
}

function Billing() {
  return (
    <>
      {[0, 9, 18].map((y, i) => (
        <IsoBox key={y} x={-26 + i * 3} z={-34 - i * 3} y={y - 8} w={50} d={68} h={2.5} />
      ))}
      {[-26, -18, -10, -2].map((z, i) => (
        <IsoLine key={z} through={[[-12, 12.6, z], [i === 3 ? 6 : 20, 12.6, z]]} />
      ))}
      <IsoBox x={6} z={10} y={12.5} w={14} d={10} h={2} tone="signal" />
    </>
  );
}

function Expenses() {
  return (
    <>
      {[0, 8, 16].map((y) => (
        <IsoDisc key={y} x={-14} z={12} y={y - 12} r={19} h={7} />
      ))}
      <IsoDisc x={18} z={-14} y={-12} r={19} h={7} />
      <IsoDisc x={18} z={-14} y={-4} r={19} h={7} tone="signal" />
    </>
  );
}

function Analytics() {
  return (
    <>
      <IsoBox x={-38} z={-20} w={76} d={40} h={4} />
      {[12, 22, 18, 40].map((h, i) => (
        <IsoBox key={i} x={-32 + i * 17} z={-10} y={4} w={12} d={20} h={h} tone={i === 3 ? "signal" : "paper"} />
      ))}
    </>
  );
}

const DRAWINGS = { projects: Projects, tasks: Tasks, timesheets: Timesheets, billing: Billing, expenses: Expenses, analytics: Analytics };

export function FeatureDrawing({ name, className }) {
  const Drawing = DRAWINGS[name];
  return (
    <svg viewBox="-70 -62 140 124" className={className} aria-hidden="true">
      <Drawing />
    </svg>
  );
}

// ------------------------------------------------------------------ the record stack

const LAYERS = [
  { name: "Tasks", lines: [[-60, -20], [-60, 34], [-60, 4], [-60, 50]] },
  { name: "Hours", lines: [[-60, 48], [-60, 10], [-60, 30], [-60, -14]] },
  { name: "Expenses", lines: [[-60, 14], [-60, 42], [-60, -8], [-60, 26]] },
  { name: "Invoices", lines: [[-60, 40], [-60, 22], [-60, 52], [-60, 8]] },
];

/** Four kinds of records floating over one project. They settle together as you scroll. */
export function RecordStack({ className }) {
  const gap = 46;
  const baseY = -70;
  return (
    <svg viewBox="-160 -245 434 460" className={className} role="img" aria-label="Tasks, hours, expenses and invoices stacked on one project">
      <IsoBox x={-88} z={-88} y={baseY - 34} w={176} d={176} h={16} tone="signal" />
      {[[-80, 80], [80, 80], [80, -80]].map(([x, z]) => (
        <IsoLine
          key={`${x}${z}`}
          through={[[x, baseY - 18, z], [x, baseY + gap * 4, z]]}
          stroke="var(--brand)"
          strokeDasharray="4 4"
        />
      ))}
      <Tag at={[88, baseY - 26, -88]} text="One project" />
      {LAYERS.map((layer, i) => {
        const y = baseY + 14 + i * gap;
        return (
          <g key={layer.name} className="of-settle" style={{ "--lift": `${(i + 1) * 13}px` }}>
            <IsoBox x={-80} z={-80} y={y} w={160} d={160} h={7}>
              {layer.lines.map(([from, to], k) => (
                <IsoLine key={k} through={[[from, y + 7, -48 + k * 30], [to, y + 7, -48 + k * 30]]} />
              ))}
              <IsoLine through={[[-60, y + 7, -64], [60, y + 7, -64]]} strokeWidth="2" />
            </IsoBox>
            <Tag at={[80, y + 3, -80]} text={layer.name} />
          </g>
        );
      })}
    </svg>
  );
}

function Tag({ at, text }) {
  const [x, y] = iso(...at);
  return (
    <g>
      <circle cx={x} cy={y} r="2.2" fill="var(--foreground)" />
      <polyline points={`${x},${y} ${x + 10},${y - 8} ${x + 20},${y - 8}`} fill="none" stroke="var(--foreground)" strokeWidth="0.8" />
      <rect x={x + 22} y={y - 12} width="8" height="8" fill="var(--brand)" />
      <text x={x + 35} y={y - 4.5} fill="var(--foreground)" className="font-mono text-[10px] uppercase tracking-[0.04em]">
        {text}
      </text>
    </g>
  );
}
