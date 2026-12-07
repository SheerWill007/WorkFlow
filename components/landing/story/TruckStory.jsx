"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Check } from "lucide-react";
import { useIsDark, useMediaQuery, useWebGL } from "./hooks";
import { OVERLAYS, chapterIndex, counters, overlayOpacity, speedKmh, stillFrame } from "./timeline";

const StoryCanvas = dynamic(() => import("./scene/StoryCanvas"), { ssr: false });

const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const CHAPTERS = ["Plan", "Execute", "Bill"];

/** Small label + value used on the heads-up display. */
function Readout({ label, valueRef, initial, accent }) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p ref={valueRef} className={`font-mono text-lg tabular-nums sm:text-xl ${accent ? "text-brand" : "text-foreground"}`}>
        {initial}
      </p>
    </div>
  );
}

/** Write the current frame's text, numbers and chapter state straight to the DOM. */
function paintStory(p, nodes, h) {
  for (const { id } of OVERLAYS) {
    const node = nodes[id];
    if (!node) continue;
    const o = overlayOpacity(p, id);
    node.style.opacity = String(o);
    node.style.transform = `translateY(${(1 - o) * 16}px)`;
    node.style.pointerEvents = o > 0.6 ? "auto" : "none";
    node.style.visibility = o < 0.01 ? "hidden" : "visible";
  }
  const c = counters(p);
  if (h.speed) h.speed.textContent = String(speedKmh(p)).padStart(3, "0");
  if (h.tasks) h.tasks.textContent = `${c.tasksDone}/${c.tasksTotal}`;
  if (h.hours) h.hours.textContent = `${c.hours} h`;
  if (h.revenue) h.revenue.textContent = inr(c.revenue);
  if (h.cost) h.cost.textContent = inr(c.cost);
  if (h.profit) h.profit.textContent = inr(c.profit);
  if (h.bar) h.bar.style.transform = `scaleX(${p})`;
  if (h.hudPanel) h.hudPanel.style.opacity = String(p > 0.075 && p < 0.92 ? 1 : 0);
  const chapter = chapterIndex(p);
  (h.rail ?? []).forEach((node, i) => {
    if (!node) return;
    node.dataset.state = i < chapter ? "done" : i === chapter ? "active" : "todo";
  });
}

/**
 * The landing page's scroll story: a pinned 3D scene of a truck taking a project
 * from plan to invoice. The section is several screens tall; scrolling through it
 * drives the scene, the text chapters and the heads-up display.
 */
export default function TruckStory() {
  const section = useRef(null);
  const progress = useRef(0);
  const overlays = useRef({});
  const hud = useRef({});
  const [visible, setVisible] = useState(false);
  const registerOverlay = (id, el) => {
    overlays.current[id] = el;
  };

  const webgl = useWebGL();
  const isDark = useIsDark();
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const lowPower = useMediaQuery("(max-width: 767px), (pointer: coarse)");

  // Only render the scene while the story is on screen.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Scroll → progress → text and heads-up display, once per frame, without React re-renders.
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
      className="relative"
      style={{ height: lowPower ? "620vh" : "900vh" }}
    >
      <a
        href="#features"
        className="sr-only z-50 rounded-lg bg-background px-3 py-2 text-sm focus:not-sr-only focus:absolute focus:left-4 focus:top-20"
      >
        Skip the animation
      </a>

      <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
        {/* 3D scene */}
        <div className="absolute inset-0">
          <StoryCanvas progressRef={progress} isDark={isDark} lowPower={lowPower} active={visible} />
        </div>

        {/* legibility gradients */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background/85 via-background/25 to-transparent md:via-background/10" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-background/90 to-transparent" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-background/80 to-transparent" />

        {/* heads-up display */}
        <div
          ref={(el) => {
            hud.current.hudPanel = el;
          }}
          className="pointer-events-none absolute left-4 top-20 transition-opacity duration-500 sm:left-6 md:top-24"
          style={{ opacity: 0 }}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Speed</p>
          <p className="font-display text-5xl font-medium leading-none tracking-tight tabular-nums md:text-6xl">
            <span
              ref={(el) => {
                hud.current.speed = el;
              }}
            >
              000
            </span>
            <span className="ml-2 font-mono text-sm text-muted-foreground">KM/H</span>
          </p>
        </div>

        <ol aria-label="Chapters" className="pointer-events-none absolute right-6 top-1/2 hidden -translate-y-1/2 space-y-3 md:block">
          {CHAPTERS.map((name, i) => (
            <li
              key={name}
              ref={(el) => {
                hud.current.rail = hud.current.rail ?? [];
                hud.current.rail[i] = el;
              }}
              data-state={i === 0 ? "active" : "todo"}
              className="group flex items-center justify-end gap-3 text-right font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground transition-colors data-[state=active]:text-foreground data-[state=done]:text-foreground/60"
            >
              <span>
                <span className="mr-1.5 text-brand">{String(i + 1).padStart(2, "0")}</span>
                {name}
              </span>
              <span className="h-px w-6 bg-border transition-all group-data-[state=active]:w-10 group-data-[state=active]:bg-brand group-data-[state=done]:bg-foreground/50" />
            </li>
          ))}
        </ol>

        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-border/60">
          <div
            ref={(el) => {
              hud.current.bar = el;
            }}
            className="h-full origin-left bg-brand"
            style={{ transform: "scaleX(0)" }}
          />
        </div>

        {/* chapters */}
        <div className="absolute inset-0">
          {/* hero */}
          <Overlay id="hero" register={registerOverlay} className="flex items-center justify-center px-4 text-center" initial>
            {/* soft shade behind the headline so it reads over the busy yard */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_50%,var(--background)_0%,transparent_100%)] opacity-75"
            />
            <div className="relative max-w-4xl">
              <Link
                href="#features"
                className="of-pill mx-auto mb-7 inline-flex items-center gap-2.5 py-1 pl-1 pr-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
              >
                <span className="of-tag">NEW</span>
                An assistant that knows your projects
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <h1 className="of-title text-[44px] sm:text-7xl lg:text-[88px]">
                Plan it. Run it.
                <br />
                Bill it, in <span className="of-accent">one flow.</span>
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                OneFlow takes a project from the first plan to the last invoice: tasks, hours, expenses, orders and bills in one
                place, with profit per project always one click away.
              </p>
              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href="/login" className="of-btn of-btn-primary w-full sm:w-auto">
                  Get started <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#features" className="of-btn of-btn-ghost w-full sm:w-auto">
                  Explore features
                </a>
              </div>
              <p className="mt-12 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                <ArrowDown className="h-3.5 w-3.5 motion-safe:animate-bounce" /> Scroll to ride along
              </p>
            </div>
          </Overlay>

          <Chapter id="plan" register={registerOverlay} index="01" eyebrow="Plan" title="Load the project." accent="Everything rides on it.">
            Create the project, set the budget and due date, and assign a manager and team. Every task, hour and invoice that
            follows is tied to it.
            <ul className="mt-5 flex flex-wrap gap-2">
              {["Budget ₹4.8L", "Team of 6", "Due 14 Mar"].map((t) => (
                <li key={t} className="of-pill px-3 py-1 font-mono text-[11px] text-foreground">
                  {t}
                </li>
              ))}
            </ul>
          </Chapter>

          <Chapter id="execute" register={registerOverlay} index="02" eyebrow="Execute" title="Get moving." accent="Track the pace.">
            Work flows across the board from New to Done while people log hours against their tasks. The readout shows how fast the
            project is really moving.
          </Chapter>

          <Chapter id="milestones" register={registerOverlay} index="02" eyebrow="Milestones" title="Every status is a gate." accent="Blockers stop the truck.">
            New, In progress, Blocked, Done. A blocked task holds everything up until someone clears it, so you see it before it
            costs you.
            <div className="mt-6 grid max-w-sm grid-cols-2 gap-4">
              <Readout label="Tasks done" initial="3/10" valueRef={(el) => {
                  hud.current.tasks = el;
                }} />
              <Readout label="Hours logged" initial="0 h" valueRef={(el) => {
                  hud.current.hours = el;
                }} />
            </div>
          </Chapter>

          <Chapter id="bill" register={registerOverlay} index="03" eyebrow="Bill" title="Deliver, then invoice." accent="Profit adds itself up.">
            When the work lands, the invoice goes out. Sales orders, purchase orders, vendor bills, expenses and hours all roll up
            into one number per project.
            <div className="mt-6 grid max-w-md grid-cols-3 gap-4">
              <Readout label="Revenue" initial="₹0" valueRef={(el) => {
                  hud.current.revenue = el;
                }} />
              <Readout label="Cost" initial="₹0" valueRef={(el) => {
                  hud.current.cost = el;
                }} />
              <Readout label="Profit" initial="₹0" accent valueRef={(el) => {
                  hud.current.profit = el;
                }} />
            </div>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Sample project</p>
          </Chapter>

          <Overlay id="outro" register={registerOverlay} className="flex items-end justify-center px-4 pb-24 text-center sm:items-center sm:pb-0">
            <div className="max-w-2xl rounded-3xl bg-background/60 p-6 backdrop-blur-md sm:p-10">
              <h2 className="of-title text-4xl sm:text-6xl">
                One road from plan <span className="of-accent">to profit.</span>
              </h2>
              <p className="mx-auto mt-4 max-w-lg text-muted-foreground">Sign up, pick your role, and an admin lets you in.</p>
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href="/login" className="of-btn of-btn-primary w-full sm:w-auto">
                  Start your first project <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#features" className="of-btn of-btn-ghost w-full sm:w-auto">
                  See every feature
                </a>
              </div>
            </div>
          </Overlay>
        </div>
      </div>
    </section>
  );
}

function Overlay({ id, register, className = "", initial = false, children }) {
  return (
    <div
      ref={(el) => register(id, el)}
      className={`absolute inset-0 will-change-[opacity,transform] ${className}`}
      style={{ opacity: initial ? 1 : 0, visibility: initial ? "visible" : "hidden", pointerEvents: initial ? "auto" : "none" }}
    >
      {children}
    </div>
  );
}

function Chapter({ id, register, index, eyebrow, title, accent, children }) {
  return (
    <Overlay id={id} register={register} className="flex items-end px-4 pb-16 sm:px-6 md:items-center md:pb-0 md:pl-16 lg:pl-24">
      <div className="max-w-md rounded-2xl bg-background/70 p-5 backdrop-blur-md md:bg-transparent md:p-0 md:backdrop-blur-0">
        <p className="of-eyebrow mb-3">
          <span className="text-brand">{index}</span>
          <span className="mx-2 opacity-50">/</span>
          {eyebrow}
        </p>
        <h2 className="text-3xl font-medium tracking-tight text-foreground sm:text-5xl sm:leading-[1.05]">
          {title} <span className="of-accent block sm:inline">{accent}</span>
        </h2>
        <div className="mt-4 text-[15px] leading-relaxed text-muted-foreground">{children}</div>
      </div>
    </Overlay>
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
    <section id="journey" className="mx-auto max-w-[1320px] px-4 pb-16 pt-32 sm:px-6">
      <h1 className="of-title text-[44px] sm:text-7xl">
        Plan it. Run it. Bill it, in <span className="of-accent">one flow.</span>
      </h1>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/login" className="of-btn of-btn-primary">
          Get started <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <ol className="mt-16 grid gap-4 md:grid-cols-3">
        {steps.map(([n, title, text]) => (
          <li key={n} className="of-panel p-6">
            <p className="font-mono text-xs text-brand">{n}</p>
            <h2 className="mt-2 text-xl font-medium">{title}</h2>
            <p className="mt-1 flex gap-2 text-sm text-muted-foreground">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              {text}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
