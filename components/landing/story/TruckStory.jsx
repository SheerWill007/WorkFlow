"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import Sheet from "@/components/Sheet";
import { CALLOUTS } from "./callouts";
import { useIsDark, useMediaQuery, useWebGL } from "./hooks";
import { OVERLAYS, chapterIndex, chapterProgress, counters, overlayOpacity, speedKmh, stillFrame } from "./timeline";

const StoryCanvas = dynamic(() => import("./scene/StoryCanvas"), { ssr: false });

const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const CHAPTERS = ["Plan", "Execute", "Bill"];
/** Title-block text for each overlay, top left of the sheet. */
const SHEET_NAMES = {
  hero: "Sheet 01 / Yard",
  plan: "Sheet 02 / Assembly",
  execute: "Sheet 03 / On the road",
  milestones: "Sheet 04 / Status gates",
  bill: "Sheet 05 / Depot",
  outro: "Sheet 06 / Route plan",
};

/** Write the current frame's text, numbers and chapter state straight to the DOM. */
function paintStory(p, nodes, h) {
  let sheet = null;
  for (const { id } of OVERLAYS) {
    const node = nodes[id];
    if (!node) continue;
    const o = overlayOpacity(p, id);
    const panel = node.dataset.kind === "panel";
    // Full-width panels slide off the bottom edge; chapter cards fade.
    node.style.opacity = panel ? "1" : String(o);
    node.style.transform = panel ? `translateY(${(1 - o) * 102}%)` : `translateY(${(1 - o) * 14}px)`;
    node.style.pointerEvents = o > 0.6 ? "auto" : "none";
    node.style.visibility = o < 0.01 ? "hidden" : "visible";
    if (o > 0.5) sheet = SHEET_NAMES[id];
  }
  if (h.sheet && sheet) h.sheet.textContent = sheet;
  const c = counters(p);
  if (h.speed) h.speed.textContent = String(speedKmh(p)).padStart(3, "0");
  if (h.tasks) h.tasks.textContent = `${c.tasksDone}/${c.tasksTotal}`;
  if (h.hours) h.hours.textContent = `${c.hours} h`;
  if (h.revenue) h.revenue.textContent = inr(c.revenue);
  if (h.cost) h.cost.textContent = inr(c.cost);
  if (h.profit) h.profit.textContent = inr(c.profit);
  const riding = p > 0.075 && p < 0.905;
  if (h.legend) h.legend.style.opacity = riding ? "1" : "0";
  const chapter = chapterIndex(p);
  (h.chapters ?? []).forEach((node, i) => {
    if (!node) return;
    node.dataset.state = i < chapter ? "done" : i === chapter ? "active" : "todo";
    node.style.setProperty("--fill", String(chapterProgress(p, i)));
  });
}

/** Measure which part of the stage each overlay leaves free for the drawing. */
function measureFrames(stage, nodes) {
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const top = 104; // header, ticks and the sheet's title line
  const strip = 44; // chapter strip along the bottom
  const wide = W >= 900;
  const frames = {};
  for (const { id } of OVERLAYS) {
    const card = nodes[id]?.querySelector("[data-card]") ?? nodes[id];
    if (!card) continue;
    const panel = nodes[id].dataset.kind === "panel";
    const cardTop = panel ? H - card.offsetHeight : card.offsetTop;
    if (panel) {
      frames[id] = { x: 24, y: top, w: W - 48, h: Math.max(120, cardTop - top - 28) };
    } else if (wide) {
      const x = card.offsetLeft + card.offsetWidth + 16;
      const legend = W >= 1024 ? 150 : 40; // leave most of the speed panel clear
      frames[id] = { x, y: top, w: Math.max(200, W - x - legend), h: H - top - strip - 32 };
    } else {
      frames[id] = { x: 14, y: top, w: W - 28, h: Math.max(120, cardTop - top - 12) };
    }
  }
  return frames;
}

/**
 * The landing page's scroll story: a pinned technical drawing of a truck taking a
 * project from plan to invoice. The section is several screens tall; scrolling through
 * it drives the drawing, the text chapters and the title block.
 */
export default function TruckStory() {
  const section = useRef(null);
  const stage = useRef(null);
  const progress = useRef(0);
  const frames = useRef(null);
  const overlays = useRef({});
  const callouts = useRef({});
  const scale = useRef(null);
  const hud = useRef({});
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const registerOverlay = (id, el) => {
    overlays.current[id] = el;
  };
  const registerHud = (key) => (el) => {
    hud.current[key] = el;
  };

  const webgl = useWebGL();
  const isDark = useIsDark();
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");

  // Only render the scene while the story is on screen.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Keep the drawing clear of the text, whatever size either ends up.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => {
      frames.current = measureFrames(el, overlays.current);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const node of Object.values(overlays.current)) {
      const card = node?.querySelector("[data-card]") ?? node;
      if (card) ro.observe(card);
    }
    measure();
    return () => ro.disconnect();
  }, [webgl]);

  // Scroll → progress → text and title block, once per frame, without React re-renders.
  useEffect(() => {
    if (!visible) return;
    let frame;
    let last = -1;
    const tick = () => {
      const el = section.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const travel = rect.height - window.innerHeight;
        const raw = travel > 0 ? Math.min(1, Math.max(0, -rect.top / travel)) : 0;
        const p = reduced ? stillFrame(raw) : raw;
        progress.current = p;
        if (Math.abs(p - last) > 0.0002) {
          last = p;
          paintStory(p, overlays.current, hud.current);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, reduced]);

  // No WebGL (very old browser or disabled GPU): the story as plain sections.
  if (!webgl) return <StaticStory />;

  return (
    <section
      ref={section}
      id="journey"
      aria-label="How OneFlow takes a project from plan to invoice"
      className="relative h-[620vh] border-b border-border md:h-[760vh]"
    >
      <a
        href="#features"
        className="sr-only z-50 bg-foreground px-3 py-2 text-sm text-background focus:not-sr-only focus:absolute focus:left-4 focus:top-20"
      >
        Skip the animation
      </a>

      <div ref={stage} className="sticky top-0 h-[100svh] w-full overflow-hidden">
        {/* the drawing */}
        <div className={`absolute inset-0 transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}>
          <StoryCanvas
            progressRef={progress}
            framesRef={frames}
            calloutRefs={callouts}
            scaleRef={scale}
            isDark={isDark}
            reduced={reduced}
            active={visible}
            onReady={() => setReady(true)}
          />
        </div>
        <Sheet className="absolute inset-x-0 bottom-0 top-16" />
        <Callouts register={callouts} />

        {/* title block */}
        <p ref={registerHud("sheet")} aria-hidden="true" className="of-label absolute left-6 top-[86px] bg-background px-1.5 py-0.5">
          {SHEET_NAMES.hero}
        </p>
        <p ref={scale} aria-hidden="true" className="of-label absolute right-6 top-[86px] bg-background px-1.5 py-0.5 tabular-nums">
          Scale 1:100
        </p>

        {/* speed and legend */}
        <div
          ref={registerHud("legend")}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[68px] right-7 hidden w-48 border border-border bg-background p-4 transition-opacity duration-500 lg:block"
          style={{ opacity: 0 }}
        >
          <p className="of-label">Speed</p>
          <p className="mt-1 flex items-baseline gap-2 text-[56px] font-bold leading-none tracking-[-0.04em] tabular-nums">
            <span ref={registerHud("speed")}>000</span>
            <span className="of-label">km/h</span>
          </p>
          <p className="of-label -mx-4 mt-4 border-t border-border px-4 pt-3">Legend</p>
          <ul className="mt-2.5 space-y-2">
            {LEGEND.map(([label, mark]) => (
              <li key={label} className="of-label flex items-center gap-2.5 text-foreground">
                <span className="flex w-4 justify-center">{mark}</span>
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* chapter strip */}
        <ol
          aria-label="Chapters"
          className="absolute inset-x-0 bottom-0 grid h-11 grid-cols-3 divide-x divide-border border-t border-border bg-background"
        >
          {CHAPTERS.map((name, i) => (
            <li
              key={name}
              ref={(el) => {
                hud.current.chapters = hud.current.chapters ?? [];
                hud.current.chapters[i] = el;
              }}
              data-state={i === 0 ? "active" : "todo"}
              className="of-label group relative flex items-center gap-2 px-4 data-[state=active]:text-foreground data-[state=done]:text-foreground sm:px-6"
            >
              <span className="absolute inset-x-0 -top-px h-0.5 origin-left scale-x-[var(--fill,0)] bg-brand" />
              <span className="group-data-[state=active]:text-brand-ink">{String(i + 1).padStart(2, "0")}</span>
              {name}
            </li>
          ))}
        </ol>

        {/* chapters */}
        <Overlay id="hero" register={registerOverlay} kind="panel" initial>
          <div className="grid border-t border-border bg-background lg:grid-cols-[1.62fr_1fr_11rem] lg:divide-x lg:divide-border">
            <h1 className="of-display px-5 pb-3 pt-6 text-[clamp(2.5rem,5.1vw,5rem)] sm:px-7 lg:pb-8 lg:pt-7">
              <RisingLine delay={0.05}>Plan it. Run it.</RisingLine>
              <RisingLine delay={0.13}>
                Bill it, in <span className="text-[var(--brand)]">one flow.</span>
              </RisingLine>
            </h1>
            <div className="flex flex-col justify-between gap-4 px-5 pb-5 sm:px-7 lg:py-7">
              <p className="max-w-[46ch] text-[15px] leading-[1.45] sm:text-base">
                OneFlow takes a project from the first plan to the last invoice: tasks, hours, expenses, orders and bills in one
                place, with profit per project always one click away.
              </p>
              <p className="of-label hidden items-center gap-2 lg:flex">
                <ArrowDown className="h-3.5 w-3.5" /> Scroll to ride along
              </p>
            </div>
            <div className="grid grid-cols-2 divide-x divide-border border-t border-border lg:grid-cols-1 lg:grid-rows-2 lg:divide-x-0 lg:divide-y lg:border-t-0">
              <CellLink href="/login" accent>
                Get started
              </CellLink>
              <CellLink href="#features">Explore features</CellLink>
            </div>
          </div>
        </Overlay>

        <Chapter id="plan" register={registerOverlay} label="01 / Plan" title="Load the project." rest="Everything rides on it.">
          <p>
            Create the project, set the budget and due date, and assign a manager and team. Every task, hour and invoice that
            follows is tied to it.
          </p>
        </Chapter>

        <Chapter id="execute" register={registerOverlay} label="02 / Execute" title="Get moving." rest="Track the pace.">
          <p>
            Work flows across the board from New to Done while people log hours against their tasks. The readout shows how fast
            the project is really moving.
          </p>
        </Chapter>

        <Chapter
          id="milestones"
          register={registerOverlay}
          label="02 / Milestones"
          title="Every status is a gate."
          rest="Blockers stop the truck."
          readouts={
            <>
              <Readout label="Tasks done" initial="3/10" valueRef={registerHud("tasks")} />
              <Readout label="Hours logged" initial="0 h" valueRef={registerHud("hours")} />
            </>
          }
        >
          <p>
            New, In progress, Blocked, Done. A blocked task holds everything up until someone clears it, so you see it before it
            costs you.
          </p>
        </Chapter>

        <Chapter
          id="bill"
          register={registerOverlay}
          label="03 / Bill"
          note="Sample project"
          title="Deliver, then invoice."
          rest="Profit adds itself up."
          readouts={
            <>
              <Readout label="Revenue" initial="₹0" valueRef={registerHud("revenue")} />
              <Readout label="Cost" initial="₹0" valueRef={registerHud("cost")} />
              <Readout label="Profit" initial="₹0" accent valueRef={registerHud("profit")} />
            </>
          }
        >
          <p>
            When the work lands, the invoice goes out. Sales orders, purchase orders, vendor bills, expenses and hours all roll up
            into one number per project.
          </p>
        </Chapter>

        <Overlay id="outro" register={registerOverlay} kind="panel">
          <div className="grid border-t border-border bg-background lg:grid-cols-[1.62fr_1fr_11rem] lg:divide-x lg:divide-border">
            <h2 className="of-display px-5 pb-3 pt-6 text-[clamp(2.5rem,5.1vw,5rem)] sm:px-7 lg:pb-8 lg:pt-7">
              One road from
              <br />
              plan <span className="text-[var(--brand)]">to profit.</span>
            </h2>
            <p className="px-5 pb-5 text-[15px] leading-[1.45] sm:px-7 sm:text-base lg:py-7">
              Sign up, pick your role, and an admin lets you in.
            </p>
            <div className="grid grid-cols-2 divide-x divide-border border-t border-border lg:grid-cols-1 lg:grid-rows-2 lg:divide-x-0 lg:divide-y lg:border-t-0">
              <CellLink href="/login" accent>
                Start a project
              </CellLink>
              <CellLink href="#features">See every feature</CellLink>
            </div>
          </div>
        </Overlay>
      </div>
    </section>
  );
}

const LEGEND = [
  ["Project", <span key="p" className="h-2.5 w-2.5 bg-brand" />],
  ["Route covered", <span key="r" className="h-0.5 w-4 bg-brand" />],
  ["Route ahead", <span key="a" className="w-4 border-t border-dashed border-foreground" />],
  ["Status gate", <span key="g" className="h-2.5 w-2.5 border border-foreground" />],
];

/** A headline line that rises out of its own baseline on load. */
function RisingLine({ delay, children }) {
  return (
    <span className="block overflow-hidden pb-[0.06em] -mb-[0.06em]">
      <span className="of-rise-line block" style={{ animationDelay: `${delay}s` }}>
        {children}
      </span>
    </span>
  );
}

/** Link that fills a whole cell; the signal colour wipes up on hover. */
function CellLink({ href, accent = false, children }) {
  return (
    <Link
      href={href}
      className="group relative flex min-h-14 items-start justify-between gap-2 overflow-hidden px-4 py-3.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)] lg:flex-col"
    >
      <span className="absolute inset-0 origin-bottom scale-y-0 bg-brand transition-transform duration-500 ease-sheet group-hover:scale-y-100 motion-reduce:transition-none" />
      <span
        className={`of-label relative transition-colors group-hover:text-brand-foreground ${accent ? "text-brand-ink" : "text-foreground"}`}
      >
        {children}
      </span>
      <ArrowRight
        className={`relative h-3.5 w-3.5 shrink-0 self-end transition-[transform,color] duration-500 ease-sheet group-hover:translate-x-1 group-hover:text-brand-foreground ${accent ? "text-brand-ink" : ""}`}
      />
    </Link>
  );
}

/** Small label + value cell at the foot of a chapter card. */
function Readout({ label, valueRef, initial, accent }) {
  return (
    <div className="px-4 py-3">
      <p className="of-label">{label}</p>
      <p ref={valueRef} className={`mt-0.5 text-lg font-bold tracking-[-0.03em] tabular-nums sm:text-xl ${accent ? "text-brand-ink" : ""}`}>
        {initial}
      </p>
    </div>
  );
}

function Overlay({ id, register, kind = "card", className = "", initial = false, children }) {
  return (
    <div
      ref={(el) => register(id, el)}
      data-kind={kind}
      className={`absolute will-change-[opacity,transform] ${kind === "panel" ? "inset-x-0 bottom-0" : "inset-0"} ${className}`}
      style={{ opacity: initial ? 1 : 0, visibility: initial ? "visible" : "hidden", pointerEvents: initial ? "auto" : "none" }}
    >
      {children}
    </div>
  );
}

/** Chapter card: ink title bar, headline, text, and a row of readouts. */
function Chapter({ id, register, label, note, title, rest, readouts, children }) {
  return (
    <Overlay id={id} register={register}>
      <article
        data-card
        className="absolute inset-x-3 bottom-14 border border-border bg-background sm:inset-x-6 lg:inset-x-auto lg:bottom-[68px] lg:left-7 lg:w-[400px]"
      >
        <p className="of-label flex justify-between bg-foreground px-4 py-2 text-background">
          {label}
          {note && <span className="opacity-70">{note}</span>}
        </p>
        <div className="px-4 pb-5 pt-4">
          <h2 className="of-display text-[26px] sm:text-[32px]">
            {title} <span className="text-ghost">{rest}</span>
          </h2>
          <div className="mt-3 text-[14px] leading-[1.5] sm:text-[15px]">{children}</div>
        </div>
        {readouts && <div className="flex divide-x divide-border border-t border-border [&>*]:flex-1">{readouts}</div>}
      </article>
    </Overlay>
  );
}

/** Tags with leader lines; the scene places them over the drawing every frame. */
function Callouts({ register }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {CALLOUTS.map(({ id, text }) => (
        <div
          key={id}
          ref={(root) => {
            register.current[id] = root && {
              root,
              dot: root.querySelector("circle"),
              line: root.querySelector("polyline"),
              tag: root.querySelector("[data-tag]"),
              width: root.querySelector("[data-tag]").offsetWidth,
            };
          }}
          className="group absolute inset-0 opacity-0"
        >
          <svg className="absolute inset-0 h-full w-full">
            <polyline fill="none" stroke="var(--foreground)" strokeWidth="0.8" />
            <circle r="2.5" fill="var(--foreground)" />
          </svg>
          <span
            data-tag
            className="absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap bg-background px-1.5 py-1 font-mono text-[10px] uppercase leading-none tracking-[0.04em] group-data-[on=true]:bg-foreground group-data-[on=true]:text-background sm:text-[11px]"
          >
            <span className="h-2 w-2 bg-brand group-data-[on=false]:bg-transparent group-data-[on=false]:outline group-data-[on=false]:outline-1 group-data-[on=false]:-outline-offset-1 group-data-[on=false]:outline-foreground" />
            {text}
          </span>
        </div>
      ))}
    </div>
  );
}

/** The same story without 3D, for browsers that can't draw WebGL. */
function StaticStory() {
  const steps = [
    ["01", "Plan", "Create the project, set the budget and assign the team."],
    ["02", "Execute", "Move tasks from New to Done, log hours, clear blockers."],
    ["03", "Bill", "Invoice the customer and watch profit add itself up."],
  ];
  return (
    <section id="journey" className="border-b border-border pt-16">
      <div className="grid gap-8 px-5 py-16 sm:px-7 lg:grid-cols-[1.62fr_1fr]">
        <h1 className="of-display text-[clamp(2.5rem,6vw,5.5rem)]">
          Plan it. Run it. Bill it, in <span className="text-[var(--brand)]">one flow.</span>
        </h1>
        <div className="self-end">
          <Link href="/login" className="of-btn of-btn-primary">
            Get started <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
      <ol className="grid divide-y divide-border border-t border-border md:grid-cols-3 md:divide-x md:divide-y-0">
        {steps.map(([n, title, text]) => (
          <li key={n} className="p-7">
            <p className="of-label text-brand-ink">{n}</p>
            <h2 className="of-display mt-8 text-2xl">{title}</h2>
            <p className="mt-2 text-[15px]">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
