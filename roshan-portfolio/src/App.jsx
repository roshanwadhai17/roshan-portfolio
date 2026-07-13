import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  FileCode2, FileText, GitBranch, Circle, Play, Pause, Volume2, VolumeX, ArrowUpRight,
  Trophy, Star, Zap, BookOpen, Download, Mail, Check,
} from 'lucide-react';

/* GitHub / LinkedIn marks aren't in every lucide-react version (brand icons
   were dropped in newer releases), so they're inlined here to avoid a
   version-mismatch import crash. */
const GithubIcon = ({ size = 14, style }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={style}>
    <path d="M12 .5C5.73.5.5 5.73.5 12c0 5.09 3.29 9.4 7.86 10.93.57.1.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.06 11.06 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.27 5.69.42.36.78 1.08.78 2.17 0 1.57-.01 2.83-.01 3.22 0 .3.21.66.79.55A10.52 10.52 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z" />
  </svg>
);

const LinkedinIcon = ({ size = 14, style }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={style}>
    <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.8 0 0 .78 0 1.75v20.5C0 23.22.8 24 1.77 24h20.45c.98 0 1.78-.78 1.78-1.75V1.75C24 .78 23.2 0 22.22 0Z" />
  </svg>
);

/* =====================================================================
   SHARED TOKENS
===================================================================== */
const ACCENT = '#c5a88c';
const TEAL = '#4ec9b0';

const INK = {
  kw: '#c586c0',
  type: '#4ec9b0',
  str: '#ce9178',
  fn: '#dcdcaa',
  comment: '#6a9955',
  plain: '#d4d4d4',
  gutter: '#6e7681',
  accent: ACCENT,
};

const t = (text, color, bold, italic) => ({ text, color: color || INK.plain, bold, italic });

/* =====================================================================
   SHARED HOOKS
===================================================================== */
function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = () => setReduced(mq.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);
  return reduced;
}

function useInView(threshold = 0.2) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.unobserve(el);
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);
  return [ref, inView];
}

/* =====================================================================
   SCROLL JOURNEY TRACE — v2, "go beyond it" edition
   -----------------------------------------------------------------
   The whole page now reads as one continuous git history, the same
   metaphor already running through TimelineRail and the editor's
   status bar, just extended down the entire scroll:

   - TRUNK: one curved line, weaving "here and there" across the
     page, that draws itself in as you scroll (not fade — the stroke
     length itself grows), gradient-shifting teal -> accent.
   - COMMIT DOTS: small ticks along the trunk, spaced like an actual
     git log, that light up and briefly pulse the instant HEAD passes
     them — scrolling literally "commits" your way down the page.
   - HEAD: a glowing pointer riding the trunk at your exact scroll
     position, trailing a short comet tail (same device as the
     custom cursor's comet trail elsewhere on this site, so the page
     itself now has the same "living cursor" feeling your mouse has).
   - BRANCHES: each section peels off the trunk and tags itself
     ("git:experience.log" etc.), with a soft pulse ring once it's
     the active/checked-out section.
   - STATUS BAR: a persistent VS Code-style pill, bottom-right, that
     now also ticks up a live commit counter as you scroll — visual
     proof the trunk and the page are the same object.

   Fully respects prefers-reduced-motion (falls back to a static,
   fully-drawn trunk with no animation).
===================================================================== */
const JOURNEY_SECTIONS = [
  { id: 'home', label: 'main' },
  { id: 'experience', label: 'experience.log' },
  { id: 'work', label: 'projects.log' },
  { id: 'achievements', label: 'achievements.log' },
  { id: 'contact', label: 'contact.sh' },
];

const COMMIT_SPACING_PX = 130; // approx distance between commit dots along the trunk
const TRAIL_LENGTH = 5;

function wanderX(width, margin, tt) {
  return width / 2 + Math.sin(tt * Math.PI * 3.1 + 0.4) * (width / 2 - margin) * 0.55;
}

function smoothPath(points) {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

function BranchOffshoot({ y, side, label, accent, docHeight, width, margin }) {
  const [gRef, inView] = useInView(0.01);
  const anchorX = wanderX(width, margin, y / docHeight);
  const reach = width < 768 ? 60 : 130;
  const tipX = anchorX + side * reach;
  const tipY = y - 46;
  const midX = anchorX + side * reach * 0.42;
  const d = `M ${anchorX} ${y} Q ${midX} ${y - 30}, ${tipX} ${tipY}`;

  return (
    <g ref={gRef} style={{ opacity: inView ? 1 : 0, transition: 'opacity 700ms ease' }}>
      <path
        d={d}
        fill="none"
        stroke={accent}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeDasharray={160}
        strokeDashoffset={inView ? 0 : 160}
        style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.16,1,0.3,1)', opacity: 0.6 }}
      />
      <circle cx={anchorX} cy={y} r={3} fill={accent} opacity={0.85} />

      {/* pulse ring, only while the tag is settling in */}
      <circle
        cx={tipX}
        cy={tipY}
        r={9}
        fill="none"
        stroke={accent}
        strokeWidth={1}
        opacity={inView ? 0 : 0}
        style={{
          opacity: inView ? [0.6] : 0,
          animation: inView ? 'branchTagPulse 1.4s ease-out 1' : 'none',
        }}
      />
      <circle
        cx={tipX}
        cy={tipY}
        r={3.5}
        fill={accent}
        opacity={inView ? 1 : 0}
        style={{ transition: 'opacity 400ms ease 500ms' }}
      />
      {width >= 640 && (
        <text
          x={tipX + side * 8}
          y={tipY + 3}
          fontSize={10}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fill={accent}
          textAnchor={side > 0 ? 'start' : 'end'}
          opacity={inView ? 0.85 : 0}
          style={{ letterSpacing: '0.04em', transition: 'opacity 400ms ease 500ms' }}
        >
          {`git:${label}`}
        </text>
      )}
    </g>
  );
}

function ScrollJourneyTrace({ accent = ACCENT, teal = TEAL, sections = JOURNEY_SECTIONS }) {
  const pathRef = useRef(null);
  const headGroupRef = useRef(null);
  const trailRefs = useRef([]);
  const commitRefs = useRef([]);
  const pathLenRef = useRef(0);
  const passedRef = useRef(-1);
  const trailPos = useRef(Array.from({ length: TRAIL_LENGTH }, () => ({ x: -100, y: -100 })));
  const reducedMotion = useReducedMotion();

  const [docHeight, setDocHeight] = useState(0);
  const [width, setWidth] = useState(0);
  const [pathData, setPathData] = useState('');
  const [branches, setBranches] = useState([]);
  const [commitPoints, setCommitPoints] = useState([]);

  const recompute = useCallback(() => {
    const height = document.documentElement.scrollHeight;
    const w = window.innerWidth;
    const margin = w < 768 ? w * 0.1 : w * 0.08;

    setDocHeight(height);
    setWidth(w);

    const segments = Math.max(6, Math.round(height / 650));
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const tt = i / segments;
      pts.push({ x: wanderX(w, margin, tt), y: tt * height });
    }
    setPathData(smoothPath(pts));

    const br = sections
      .map((s, i) => {
        const el = document.getElementById(s.id);
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        const y = rect.top + window.scrollY + Math.min(160, rect.height * 0.14);
        return { id: s.id, label: s.label, y, side: i % 2 === 0 ? 1 : -1 };
      })
      .filter(Boolean);
    setBranches(br);
  }, [sections]);

  useEffect(() => {
    recompute();
    const onResize = () => recompute();
    window.addEventListener('resize', onResize);
    const t1 = setTimeout(recompute, 900);
    const t2 = setTimeout(recompute, 2200);
    return () => {
      window.removeEventListener('resize', onResize);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [recompute]);

  // once the trunk path exists in the DOM, measure it, prime the draw-in
  // stroke, and sample evenly spaced commit points along its real length.
  useEffect(() => {
    if (!pathRef.current) return;
    const len = pathRef.current.getTotalLength();
    pathLenRef.current = len;
    pathRef.current.style.strokeDasharray = String(len);
    pathRef.current.style.strokeDashoffset = String(reducedMotion ? 0 : len);

    const count = Math.max(4, Math.floor(len / COMMIT_SPACING_PX));
    const pts = [];
    for (let i = 1; i < count; i++) {
      pts.push(pathRef.current.getPointAtLength((i / count) * len));
    }
    setCommitPoints(pts);
    passedRef.current = -1;
  }, [pathData, reducedMotion]);

  useEffect(() => {
    if (!docHeight) return;

    if (reducedMotion) {
      // static fallback: fully drawn trunk, all commits lit, no motion
      commitRefs.current.forEach((el) => {
        if (el) {
          el.style.opacity = '0.9';
          el.style.transform = 'scale(1)';
        }
      });
      return;
    }

    let raf;
    const tick = () => {
      const maxScroll = Math.max(1, docHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      const len = pathLenRef.current;

      if (pathRef.current && len) {
        pathRef.current.style.strokeDashoffset = String(len * (1 - progress));
      }

      let hx = -100;
      let hy = -100;
      if (pathRef.current && len) {
        const pt = pathRef.current.getPointAtLength(len * progress);
        hx = pt.x;
        hy = pt.y;
        if (headGroupRef.current) {
          headGroupRef.current.setAttribute('transform', `translate(${hx}, ${hy})`);
        }
      }

      // comet trail — same lag-chase technique as the custom cursor
      let prev = { x: hx, y: hy };
      trailPos.current.forEach((pos, i) => {
        const factor = 0.4 - i * 0.06;
        pos.x += (prev.x - pos.x) * factor;
        pos.y += (prev.y - pos.y) * factor;
        const el = trailRefs.current[i];
        if (el) {
          el.setAttribute('cx', pos.x);
          el.setAttribute('cy', pos.y);
          el.style.opacity = String(0.4 - i * 0.07);
        }
        prev = pos;
      });

      // light up + pulse commit dots as HEAD passes them
      const passedIndex = Math.floor(progress * commitPoints.length);
      if (passedIndex !== passedRef.current) {
        const dir = passedIndex > passedRef.current ? 1 : -1;
        const from = Math.min(passedRef.current, passedIndex);
        const to = Math.max(passedRef.current, passedIndex);
        for (let i = from; i <= to; i++) {
          const el = commitRefs.current[i];
          if (!el) continue;
          const active = dir > 0 ? i < passedIndex : i < passedIndex;
          el.style.opacity = i < passedIndex ? '0.95' : '0.18';
          el.style.transform = i === passedIndex - 1 && dir > 0 ? 'scale(1.8)' : 'scale(1)';
        }
        passedRef.current = passedIndex;
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [docHeight, reducedMotion, commitPoints.length]);

  if (!docHeight || !pathData) return null;

  const margin = width < 768 ? width * 0.1 : width * 0.08;

  return (
    <div
      className="absolute top-0 left-0 w-full pointer-events-none"
      style={{ height: docHeight, zIndex: 0 }}
      aria-hidden="true"
    >
      <svg width="100%" height={docHeight} style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }}>
        <defs>
          <linearGradient id="sjt-trace-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={teal} stopOpacity="0.6" />
            <stop offset="55%" stopColor={accent} stopOpacity="0.6" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.55" />
          </linearGradient>
          <filter id="sjt-glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="4.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* faint dotted guide for the full length, always present */}
        <path d={pathData} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={2} strokeDasharray="1 9" strokeLinecap="round" />

        {/* the trunk — drawn in as you scroll */}
        <path ref={pathRef} d={pathData} fill="none" stroke="url(#sjt-trace-grad)" strokeWidth={2} strokeLinecap="round" filter="url(#sjt-glow)" />

        {/* commit dots along the trunk, lighting up as HEAD passes */}
        {commitPoints.map((p, i) => (
          <circle
            key={i}
            ref={(el) => (commitRefs.current[i] = el)}
            cx={p.x}
            cy={p.y}
            r={2.6}
            fill={accent}
            style={{ opacity: 0.18, transformOrigin: `${p.x}px ${p.y}px`, transition: 'transform 260ms cubic-bezier(0.34,1.56,0.64,1), opacity 260ms ease' }}
          />
        ))}

        {/* HEAD comet trail */}
        {trailPos.current.map((_, i) => (
          <circle key={i} ref={(el) => (trailRefs.current[i] = el)} r={3.5 - i * 0.4} fill={accent} style={{ mixBlendMode: 'screen' }} />
        ))}

        {/* HEAD — a pulsing ring + glowing core, travels with scroll */}
        <g ref={headGroupRef} filter="url(#sjt-glow)">
          <circle r={10} fill="none" stroke={accent} strokeWidth={1.4} style={{ animation: 'headRingPulse 1.8s ease-in-out infinite', opacity: 0.55 }} />
          <circle r={5} fill={accent} />
        </g>

        {branches.map((b) => (
          <BranchOffshoot key={b.id} y={b.y} side={b.side} label={b.label} accent={accent} docHeight={docHeight} width={width} margin={margin} />
        ))}
      </svg>

      <style>{`
        @keyframes headRingPulse {
          0%, 100% { transform: scale(1); opacity: 0.55; }
          50% { transform: scale(1.35); opacity: 0.15; }
        }
        @keyframes branchTagPulse {
          0% { opacity: 0.7; transform: scale(0.6); }
          100% { opacity: 0; transform: scale(2.4); }
        }
      `}</style>
    </div>
  );
}

function ScrollStatusBar({ accent = ACCENT, sections = JOURNEY_SECTIONS }) {
  const [progress, setProgress] = useState(0);
  const [activeLabel, setActiveLabel] = useState(sections[0]?.label || '');
  const [commitCount, setCommitCount] = useState(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    let raf;
    const tick = () => {
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / max));
      setProgress(p);

      const totalCommits = Math.max(8, Math.round(doc.scrollHeight / COMMIT_SPACING_PX));
      setCommitCount(Math.round(p * totalCommits));

      let current = sections[0];
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.4) current = s;
      }
      if (current) setActiveLabel(current.label);

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sections]);

  return (
    <div
      className="hidden md:flex fixed bottom-5 right-5 z-[1000] items-center gap-3 rounded-full border backdrop-blur-md px-4 py-2 font-mono text-[11px]"
      style={{ borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(17,17,17,0.72)', color: '#d4d4d4' }}
    >
      <span className="flex items-center gap-1.5" style={{ color: accent }}>
        <GitBranch size={12} />
        {activeLabel}
      </span>
      <span style={{ color: '#6e7681' }}>·</span>
      <span style={{ color: '#8a8a8a' }}>{commitCount} commits</span>
      <span className="w-16 h-[3px] rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}>
        <span
          className="block h-full"
          style={{ width: `${progress * 100}%`, backgroundColor: accent, transition: reducedMotion ? 'none' : 'width 80ms linear' }}
        />
      </span>
      <span style={{ color: '#8a8a8a' }}>{Math.round(progress * 100)}%</span>
    </div>
  );
}

/* Tiny synthesized "keystroke" tick — no audio files, just a short
   square-wave blip through WebAudio. Silent unless explicitly enabled. */
function useTypingSound(enabled) {
  const ctxRef = useRef(null);
  return () => {
    if (!enabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!ctxRef.current) ctxRef.current = new AudioCtx();
      const ctx = ctxRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 560 + Math.random() * 220;
      gain.gain.setValueAtTime(0.035, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.045);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch (e) {
      /* audio unavailable — fail silently */
    }
  };
}

/* =====================================================================
   GLOBAL BACKGROUND TEXTURE
===================================================================== */
function SiteTexture() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
      <div className="absolute inset-0" style={{ backgroundColor: '#0a0a0a' }} />
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 20%, black, transparent)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 20%, black, transparent)',
        }}
      />
      <div
        className="absolute -top-1/4 left-1/3 w-[70vw] h-[70vw] rounded-full blur-[160px] opacity-[0.05]"
        style={{ backgroundColor: ACCENT }}
      />
      <div
        className="absolute top-2/3 -left-1/4 w-[60vw] h-[60vw] rounded-full blur-[160px] opacity-[0.04]"
        style={{ backgroundColor: INK.type }}
      />
      <svg className="absolute inset-0 w-full h-full opacity-[0.035]">
        <filter id="siteGrain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#siteGrain)" />
      </svg>
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(ellipse 80% 60% at 50% 0%, transparent 40%, rgba(0,0,0,0.55) 100%)' }}
      />
    </div>
  );
}

/* =====================================================================
   EXPERIENCE — VS Code-style editor with typed-in file contents, a
   left-hand commit rail (career history as a real git-log metaphor —
   the one place a numbered/ordered device actually carries meaning),
   and a company seal that slides in on the right the moment a role is
   selected. Drop a real logo into FILES[i].logo and it replaces the
   monogram seal automatically.
===================================================================== */
const FILES = [
  {
    id: 'encora',
    name: 'Encora.cs',
    lang: 'C#',
    branch: 'encora-inc',
    role: 'Software Consultant',
    company: 'Encora Inc.',
    logo: '/company1.png',
    accent: ACCENT,
    dateRange: 'Aug 2025 — Present',
    duration: '11 mos',
    icon: 'code',
    description: [
      'Developed and maintained Defi Solutions, a high-scale automotive loan and lease servicing platform built on .NET 8, React, and Microsoft Azure.',
      'Engineered responsive, data-driven MVC interfaces using embedded React control libraries.',
      'Integrated a decoupled, asynchronous messaging framework using MassTransit and Azure Service Bus for high-volume background tasks.',
      'Implemented complex business logic including dynamic amortization schedules, multi-collateral asset mapping, and third-party tax engines like Vertex.',
      'Adhered to strict multi-tenant database partitioning and financial auditing compliance within agile QA environments.',
    ],
    lines: [
      [t('// Software Consultant · Aug 2025 — Present', INK.comment)],
      [t('// Project: Defi Solutions — auto loan & lease servicing', INK.comment)],
      [],
      [t('using '), t('DotNetEcosystem', INK.type), t(';')],
      [t('using '), t('ReactFrontend', INK.type), t(';')],
      [t('using '), t('Azure.ServiceBus', INK.type), t(';')],
      [],
      [t('public class '), t('DefiSolutions', INK.type), t(' : '), t('Encora', INK.type)],
      [t('{')],
      [t('    public void '), t('EngineerPlatform', INK.fn), t('()')],
      [t('    {')],
      [
        t('        '), t('Build', INK.fn), t('(ui: '), t('"MVC"', INK.str),
        t(', embed: '), t('"React"', INK.str), t(', scale: '), t('"high-volume"', INK.str), t(');'),
      ],
      [
        t('        '), t('Integrate', INK.fn), t('(bus: '), t('"MassTransit"', INK.str),
        t(', transport: '), t('"Azure Service Bus"', INK.str), t(', mode: '), t('"async"', INK.str), t(');'),
      ],
      [
        t('        '), t('Calculate', INK.fn), t('(schedules: '), t('"Amortization"', INK.str),
        t(', collateral: '), t('"multi-asset"', INK.str), t(', tax: '), t('"Vertex"', INK.str), t(');'),
      ],
      [
        t('        '), t('Enforce', INK.fn), t('(rules: new[] { '),
        t('"multi-tenant partitioning"', INK.str), t(', '), t('"financial audit compliance"', INK.str), t(' });'),
      ],
      [t('    }')],
      [t('}')],
    ],
  },
  {
    id: 'coneixement',
    name: 'Coneixement.tsx',
    lang: 'TypeScript React',
    branch: 'coneixement-intern',
    role: 'Development Intern',
    company: 'Coneixement',
    logo: '/company2.png',
    accent: INK.type,
    dateRange: 'Oct 2024 — Feb 2025',
    duration: '5 mos',
    icon: 'code',
    description: [
      'Built CollegeShodh, a comprehensive college listing website for India using Next.js, Tailwind CSS, MUI, React Hook Form, and MongoDB.',
      'Focused on SEO optimization for improved visibility and performance.',
      'Emphasized authentic information sourced from accredited agencies like NAAC, NIRF, and NBA.',
    ],
    lines: [
      [t('// Development Intern · Oct 2024 — Feb 2025', INK.comment)],
      [],
      [t('import { '), t('NextJS', INK.type), t(', '), t('TailwindCSS', INK.type), t(', '), t('MongoDB', INK.type), t(' } from '), t('"stack"', INK.str), t(';')],
      [t('import { '), t('ReactHookForm', INK.type), t(', '), t('MUI', INK.type), t(' } from '), t('"forms"', INK.str), t(';')],
      [],
      [t('export function '), t('DevelopmentIntern', INK.fn), t('() {')],
      [t('  const project = '), t('"CollegeShodh"', INK.str), t(';')],
      [t('  return (')],
      [
        t('    <'), t('Platform', INK.type), t(' name={project} seoOptimized responsive'),
      ],
      [
        t('      stack={[ '), t('NextJS', INK.type), t(', '), t('TailwindCSS', INK.type), t(', '), t('MongoDB', INK.type), t(' ]}>'),
      ],
      [
        t('      <'), t('Forms', INK.type), t(' library={'), t('ReactHookForm', INK.type),
        t('} ui={'), t('MUI', INK.type), t('} source='), t('"NAAC / NIRF / NBA"', INK.str), t(' />'),
      ],
      [t('    </'), t('Platform', INK.type), t('>')],
      [t('  );')],
      [t('}')],
    ],
  },
  {
    id: 'yatri',
    name: 'YatriFriendly.jsx',
    lang: 'React + Spring Boot',
    branch: 'yatri-friendly-intern',
    role: 'Intern',
    company: 'Yatri Friendly',
    logo: '/company3.png',
    accent: INK.str,
    dateRange: 'May 2024',
    duration: '1 mo',
    icon: 'code',
    description: [
      'Developed dashboard and website features using React JS with Spring Boot to improve user experience and operational efficiency.',
      'Contributed to projects focused on stabilizing airfare pricing and delivering meaningful savings to customers.',
    ],
    lines: [
      [t('// Intern · May 2024', INK.comment)],
      [],
      [t('import { '), t('ReactJS', INK.type), t(' } from '), t('"frontend"', INK.str), t(';')],
      [t('import { '), t('SpringBoot', INK.type), t(' } from '), t('"backend"', INK.str), t(';')],
      [],
      [t('export function '), t('Intern', INK.fn), t('() {')],
      [t('  return '), t('build', INK.fn), t('(')],
      [
        t('    <'), t('Dashboard', INK.type), t(' ui={'), t('ReactJS', INK.type),
        t('} api={'), t('SpringBoot', INK.type), t('} />,'),
      ],
      [t('    '), t('stabilize', INK.fn), t('('), t('"airfare pricing"', INK.str), t('),')],
      [t('    '), t('deliver', INK.fn), t('('), t('"customer savings"', INK.str), t(')')],
      [t('  );')],
      [t('}')],
    ],
  },
  {
    id: 'gfg',
    name: 'GeeksForGeeks.md',
    lang: 'Markdown',
    branch: 'technical-writing',
    role: 'Technical Content Writer',
    company: 'GeeksForGeeks',
    logo: '/company4.png',
    accent: INK.fn,
    dateRange: 'Mar 2024 — Present',
    duration: '16 mos',
    icon: 'doc',
    description: [
      'Published high-impact technical articles on the GeeksForGeeks platform.',
      'Referenced by 300,000+ students and industry professionals for deep technical insights.',
    ],
    lines: [
      [t('# Technical Content Writer', INK.accent, true)],
      [t('### GeeksForGeeks · March 2024 — Present', INK.comment)],
      [],
      [t('- Published technical articles on '), t('GeeksForGeeks', INK.type, true)],
      [t('- Referenced by '), t('3,00,000+', INK.accent, true), t(' readers & industry professionals')],
      [],
      [t('> Writing that scales the same way code does — read once, reused often.', INK.comment, false, true)],
    ],
  },
];

/* Left-hand commit rail: turns "career history" into a real git-log
   metaphor — each stop is a commit, ordered chronologically, which is
   the one place on this page where a numbered/ordered device actually
   carries information instead of decorating it. */
function TimelineRail({ files, activeId, onSelect, inView }) {
  return (
    <div className="hidden md:block relative w-[200px] shrink-0 pt-3 pr-2">
      <div
        className="absolute left-[9px] top-3 bottom-3 w-px"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.18), rgba(255,255,255,0.03))' }}
      />
      {files.map((f, i) => {
        const isActive = f.id === activeId;
        return (
          <button
            key={f.id}
            onClick={() => onSelect(f.id)}
            data-cursor-hover
            data-cursor-label="View"
            className="relative flex items-start gap-3 mb-11 last:mb-0 text-left w-full"
            style={{
              opacity: inView ? 1 : 0,
              transform: inView ? 'translateX(0)' : 'translateX(-14px)',
              transition: `opacity 600ms ease ${i * 120}ms, transform 600ms ease ${i * 120}ms`,
            }}
          >
            <span
              className="relative z-10 mt-1 rounded-full shrink-0 transition-all duration-300"
              style={{
                width: isActive ? 18 : 12,
                height: isActive ? 18 : 12,
                backgroundColor: isActive ? f.accent : '#1a1a1a',
                border: `2px solid ${isActive ? f.accent : 'rgba(255,255,255,0.25)'}`,
                boxShadow: isActive ? `0 0 0 5px ${f.accent}22, 0 0 18px ${f.accent}90` : 'none',
              }}
            />
            <span className="min-w-0">
              <span
                className="block font-mono text-[10px] uppercase tracking-wider"
                style={{ color: isActive ? f.accent : '#6e7681' }}
              >
                {f.dateRange}
              </span>
              <span
                className="block text-sm font-semibold leading-snug"
                style={{ color: isActive ? '#ffffff' : '#8a8a8a' }}
              >
                {f.role}
              </span>
              <span className="block font-mono text-[10px] mt-0.5" style={{ color: '#565656' }}>
                {f.duration}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* Right-hand company seal: falls back to a monogram if no logo image
   is supplied, so it never renders broken. */
function CompanySeal({ file }) {
  const initials = file.company
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (file.logo) {
    return (
      <div
        className="relative w-24 h-24 rounded-2xl border-2 flex items-center justify-center overflow-hidden bg-white/[0.03]"
        style={{ borderColor: `${file.accent}55`, boxShadow: `0 0 40px -8px ${file.accent}66` }}
      >
        <img src={file.logo} alt={`${file.company} logo`} className="w-[70%] h-[70%] object-contain" />
      </div>
    );
  }

  return (
    <div
      className="relative w-24 h-24 rounded-2xl border-2 flex items-center justify-center font-black text-3xl tracking-tight"
      style={{ borderColor: `${file.accent}55`, color: file.accent, backgroundColor: '#111111', boxShadow: `0 0 40px -8px ${file.accent}66` }}
    >
      {initials}
    </div>
  );
}

function CompanyPanel({ file }) {
  return (
    <div className="hidden lg:flex flex-col items-center text-center w-[220px] shrink-0 pt-3 pl-2">
      <div key={file.id} className="flex flex-col items-center" style={{ animation: 'logoPop 480ms cubic-bezier(0.16,1,0.3,1)' }}>
        <CompanySeal file={file} />
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.25em]" style={{ color: file.accent }}>
          {file.dateRange}
        </p>
        <h5 className="mt-1 text-lg font-bold text-white leading-snug">{file.company}</h5>
        <p className="text-sm text-neutral-400">{file.role}</p>
        <div className="mt-3 w-10 h-[2px] rounded-full" style={{ backgroundColor: file.accent }} />
        <p className="mt-3 font-mono text-[11px] text-neutral-500">{file.duration}</p>
      </div>
    </div>
  );
}

/* Description panel: a bullet-point role summary that sits under the
   animated code editor, styled to match the terminal / git-log motif
   running through this section. Reads from FILES[i].description. */
function DescriptionPanel({ file }) {
  if (!file.description || !file.description.length) return null;
  return (
    <div
      className="mt-4 rounded-xl border px-5 py-4 md:px-6 md:py-5"
      style={{ borderColor: 'rgba(255,255,255,0.08)', backgroundColor: '#141414' }}
    >
      <p
        className="font-mono text-[10px] uppercase tracking-[0.25em] mb-3"
        style={{ color: file.accent }}
      >
        // {file.branch} — summary
      </p>
      <ul className="space-y-2.5">
        {file.description.map((line, i) => (
          <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-neutral-300">
            <span className="mt-[7px] w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: file.accent }} />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExperienceEditor() {
  const [sectionRef, inView] = useInView(0.12);
  const reducedMotion = useReducedMotion();
  const [activeId, setActiveId] = useState(FILES[0].id);
  const active = FILES.find((f) => f.id === activeId);
  const [revealed, setRevealed] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const playTick = useTypingSound(soundOn);
  const frameRef = useRef(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!inView) return;
    if (reducedMotion) {
      setRevealed(active.lines.length);
      return;
    }
    setRevealed(0);
    let i = 0;
    const interval = setInterval(() => {
      i += 1;
      setRevealed(i);
      if (active.lines[i - 1] && active.lines[i - 1].length) playTick();
      if (i >= active.lines.length) clearInterval(interval);
    }, 90);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, inView, reducedMotion, active.lines.length]);

  const currentLine = Math.min(revealed, active.lines.length);
  const done = revealed >= active.lines.length;
  const codeLines = active.lines.filter((l) => l.length).length;

  const handleMove = (e) => {
    if (reducedMotion || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: py * -6, y: px * 6 });
  };

  return (
    <section
      id="experience"
      ref={sectionRef}
      className="relative py-28 md:py-40 px-6 scroll-mt-16 overflow-hidden"
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center select-none overflow-hidden">
        <span
          className="font-black leading-none tracking-tighter whitespace-nowrap"
          style={{ fontSize: '19vw', color: 'transparent', WebkitTextStroke: '1px rgba(255,255,255,0.035)' }}
        >
          CAREER.LOG
        </span>
      </div>

      <div
        className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 w-[720px] h-[360px] rounded-full blur-[130px] opacity-[0.10]"
        style={{ backgroundColor: ACCENT }}
      />

      <div className="relative max-w-3xl mx-auto mb-16 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.3em] mb-4" style={{ color: ACCENT }}>
          // experience.log
        </p>
        <h3 className="text-4xl md:text-6xl font-black tracking-tight text-white mb-4">
          Experience
        </h3>
        <p className="text-neutral-500 max-w-xl mx-auto">
          Four roles, told the way I'd actually write them — pick a commit on the timeline.
        </p>
      </div>

      <div className="relative max-w-6xl mx-auto flex gap-2 lg:gap-6 items-start">
        <TimelineRail files={FILES} activeId={activeId} onSelect={setActiveId} inView={inView} />

        <div className="flex-1 min-w-0">
          <div
            ref={frameRef}
            onMouseMove={handleMove}
            onMouseLeave={() => setTilt({ x: 0, y: 0 })}
            className="relative rounded-xl overflow-hidden border transition-opacity duration-700"
            style={{
              backgroundColor: '#1e1e1e',
              borderColor: 'rgba(255,255,255,0.08)',
              opacity: inView ? 1 : 0,
              transform: `translateY(${inView ? 0 : 16}px) perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              transitionProperty: 'opacity, transform',
              transitionDuration: '700ms, 150ms',
              boxShadow: `0 30px 70px -25px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.04), 0 0 50px -12px ${active.accent}55`,
            }}
          >
            {/* ambient spotlight that slow-crawls behind the glass */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-70" aria-hidden="true">
              <div
                className="absolute w-52 h-52 rounded-full blur-3xl"
                style={{ backgroundColor: active.accent, opacity: 0.16, animation: 'scanSweep 9s ease-in-out infinite' }}
              />
            </div>

            <div className="relative flex items-stretch overflow-x-auto" style={{ backgroundColor: '#252526' }}>
              {FILES.map((f) => {
                const isActive = f.id === activeId;
                const Icon = f.icon === 'doc' ? FileText : FileCode2;
                return (
                  <button
                    key={f.id}
                    onClick={() => setActiveId(f.id)}
                    data-cursor-hover
                    data-cursor-label={isActive ? '' : 'Open'}
                    className="flex items-center gap-2 px-4 py-3 text-sm font-mono border-r transition-colors shrink-0"
                    style={{
                      backgroundColor: isActive ? '#1e1e1e' : 'transparent',
                      color: isActive ? '#ffffff' : '#8a8a8a',
                      borderRightColor: 'rgba(255,255,255,0.06)',
                      borderBottom: isActive ? `2px solid ${f.accent}` : '2px solid transparent',
                    }}
                  >
                    <Icon size={14} color={isActive ? f.accent : '#8a8a8a'} />
                    {f.name}
                    {f.id === 'encora' && (
                      <Circle size={6} fill={f.accent} color={f.accent} className="ml-1" />
                    )}
                  </button>
                );
              })}
              <button
                onClick={() => setSoundOn((s) => !s)}
                data-cursor-hover
                data-cursor-label={soundOn ? 'Mute' : 'Sound'}
                className="ml-auto flex items-center px-4 shrink-0 transition-colors"
                aria-label={soundOn ? 'Mute typing sound' : 'Enable typing sound'}
              >
                {soundOn ? <Volume2 size={14} color={active.accent} /> : <VolumeX size={14} color="#6e6e6e" />}
              </button>
            </div>

            <div className="relative px-5 md:px-6 py-6 font-mono text-[13px] md:text-[14px] leading-relaxed overflow-y-auto h-[420px]">
              {active.lines.map((tokens, idx) => {
                const isRevealed = idx < currentLine;
                const isCursorLine = idx === currentLine - 1 && !done;
                return (
                  <div key={idx} className="flex whitespace-pre" style={{ opacity: isRevealed ? 1 : 0 }}>
                    <span className="select-none pr-4 text-right shrink-0" style={{ width: 28, color: INK.gutter }}>
                      {idx + 1}
                    </span>
                    <span>
                      {tokens.map((tok, i) => (
                        <span
                          key={i}
                          style={{
                            color: tok.color,
                            fontWeight: tok.bold ? 700 : 400,
                            fontStyle: tok.italic ? 'italic' : 'normal',
                          }}
                        >
                          {tok.text}
                        </span>
                      ))}
                      {isCursorLine && (
                        <span
                          className="inline-block w-[7px] h-[14px] align-middle ml-[1px]"
                          style={{ backgroundColor: active.accent, animation: 'blinkCursor 1s step-end infinite' }}
                        />
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            <div
              className="relative flex items-center justify-between px-4 py-1.5 text-xs font-mono"
              style={{ backgroundColor: active.accent, color: '#1a1a1a' }}
            >
              <div className="flex items-center gap-1.5">
                <GitBranch size={12} />
                {active.branch}
              </div>
              <div className="flex items-center gap-4">
                <span>+{codeLines} lines</span>
                <span>Ln {currentLine || 1}, Col 1</span>
                <span>{active.lang}</span>
              </div>
            </div>
          </div>

          <DescriptionPanel file={active} />

          {/* mobile fallback for the timeline rail, which is hidden below md */}
          <div className="flex md:hidden gap-2 mt-4 overflow-x-auto pb-1">
            {FILES.map((f) => (
              <button
                key={f.id}
                onClick={() => setActiveId(f.id)}
                className="shrink-0 font-mono text-[10px] uppercase tracking-wider px-3 py-1.5 rounded-full border"
                style={{
                  borderColor: f.id === activeId ? f.accent : 'rgba(255,255,255,0.15)',
                  color: f.id === activeId ? f.accent : '#8a8a8a',
                }}
              >
                {f.dateRange}
              </button>
            ))}
          </div>

          {/* mobile-only company card, since the side panel is desktop-only */}
          <div className="flex lg:hidden items-center gap-4 mt-4 px-4 py-3 rounded-xl border" style={{ borderColor: 'rgba(255,255,255,0.08)', backgroundColor: '#111111' }}>
            <div key={active.id} style={{ animation: 'logoPop 480ms cubic-bezier(0.16,1,0.3,1)' }}>
              <CompanySeal file={active} />
            </div>
            <div className="min-w-0">
              <h5 className="text-base font-bold text-white leading-snug truncate">{active.company}</h5>
              <p className="text-sm text-neutral-400 truncate">{active.role}</p>
              <p className="font-mono text-[10px] text-neutral-500 mt-0.5">{active.duration}</p>
            </div>
          </div>
        </div>

        <CompanyPanel file={active} />
      </div>

      <style>{`
        @keyframes blinkCursor { 0%, 50% { opacity: 1; } 50.01%, 100% { opacity: 0; } }
        @keyframes scanSweep {
          0%   { transform: translate(-10%, -10%); }
          25%  { transform: translate(220%, 30%); }
          50%  { transform: translate(60%, 170%); }
          75%  { transform: translate(-30%, 60%); }
          100% { transform: translate(-10%, -10%); }
        }
        @keyframes logoPop {
          0%   { opacity: 0; transform: scale(0.82) translateY(6px); }
          60%  { opacity: 1; transform: scale(1.04) translateY(0); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </section>
  );
}

/* =====================================================================
   THOR MUSIC PLAYER — a floating album-art toggle. Starts trying to
   play the moment the app starts loading (mounted immediately, before
   the loading screen even finishes), at a low, unobtrusive volume;
   browsers that block unmuted autoplay will simply leave it paused
   until the first click, which is also how you pause/resume it.
   Lightning bolts flicker around the art while the track is playing.
===================================================================== */
function ThorMusicPlayer() {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // Low, low-key volume so the track sits in the background instead
    // of announcing itself. Normal speed/pitch — no slowdown.
    audio.volume = 0.18;
    audio.playbackRate = 1;
    audio
      .play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false)); // autoplay blocked — wait for a click
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => {});
    }
  };

  return (
    <div className="fixed bottom-5 left-5 z-[1000] select-none">
      <audio ref={audioRef} src="/thormusic.mp3" loop preload="auto" />

      <button
        onClick={toggle}
        data-cursor-hover
        data-cursor-label={playing ? 'Pause' : 'Play'}
        aria-label={playing ? 'Pause soundtrack' : 'Play soundtrack'}
        className="group relative w-11 h-11 md:w-12 md:h-12 rounded-full"
        style={{
          filter: playing ? 'drop-shadow(0 0 10px rgba(140,180,255,0.5))' : 'none',
        }}
      >
        {/* electric ring, pulses only while playing */}
        <span
          className="absolute -inset-1 rounded-full pointer-events-none"
          style={{
            border: `2px solid ${ACCENT}`,
            opacity: playing ? 0.9 : 0.35,
            animation: playing ? 'thorPulse 1.8s ease-in-out infinite' : 'none',
          }}
        />
        <span
          className="absolute -inset-2 rounded-full pointer-events-none"
          style={{
            border: '1px solid #8ab4ff',
            opacity: playing ? 0.5 : 0,
            animation: playing ? 'thorPulse 1.8s ease-in-out infinite 0.4s' : 'none',
          }}
        />

        {/* album art */}
        <span
          className="absolute inset-0 rounded-full overflow-hidden border-2"
          style={{ borderColor: ACCENT, boxShadow: `0 4px 20px rgba(0,0,0,0.5)` }}
        >
          <img
            src="/thor.jpg"
            alt="Now playing"
            className="absolute inset-0 w-full h-full object-cover"
            style={{ animation: playing ? 'albumSpin 7s linear infinite' : 'none' }}
          />
          <span
            className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
          >
            {playing ? <Pause size={14} color="#fff" fill="#fff" /> : <Play size={14} color="#fff" fill="#fff" style={{ marginLeft: 2 }} />}
          </span>
        </span>

        {/* lightning bolts, only crackling while playing */}
        {playing && (
          <>
            <Zap
              size={13}
              className="absolute -top-1.5 -right-1.5 pointer-events-none"
              style={{ color: '#cfe0ff', filter: 'drop-shadow(0 0 6px #8ab4ff)', animation: 'boltFlicker 1.5s ease-in-out infinite' }}
              fill="#cfe0ff"
            />
            <Zap
              size={10}
              className="absolute -bottom-0.5 -left-1.5 pointer-events-none"
              style={{ color: '#8ab4ff', filter: 'drop-shadow(0 0 5px #8ab4ff)', animation: 'boltFlicker 1.7s ease-in-out infinite 0.35s' }}
              fill="#8ab4ff"
            />
          </>
        )}
      </button>

      <style>{`
        @keyframes albumSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes thorPulse {
          0%, 100% { transform: scale(1); opacity: 0.3; }
          50% { transform: scale(1.12); opacity: 0.85; }
        }
        @keyframes boltFlicker {
          0%, 100% { opacity: 0.2; transform: scale(0.85) rotate(-6deg); }
          15% { opacity: 1; transform: scale(1.15) rotate(4deg); }
          30% { opacity: 0.4; transform: scale(0.9) rotate(-2deg); }
          45% { opacity: 1; transform: scale(1.1) rotate(6deg); }
          60% { opacity: 0.25; transform: scale(0.9) rotate(0deg); }
        }
      `}</style>
    </div>
  );
}


/* =====================================================================
   PROJECTS — accordion media gallery.
   Desktop: a single flex row; the hovered panel grows via flex-grow
   while siblings compress, swapping a still image for a looping video.
   Mobile: a vertical accordion driven by tap. Media below points at
   /photo1..11.png and /video1..11.mp4 in the public root — swap in
   real captures for any project by replacing those files.
===================================================================== */
const PROJECTS = [
  {
    id: 'carpoolx',
    file: 'CarpoolX.tsx',
    title: 'CarpoolX',
    tagline: 'Microservices ride-sharing platform',
    description:
      'Service-isolated architecture for User, Ride, and Booking domains behind an Ocelot gateway, with a Three.js-driven React frontend and JWT-secured booking flows.',
    stack: ['.NET 8', 'React', 'Ocelot', 'SQL Server', 'Three.js'],
    image: '/photo1.png',
    video: '/video1.mp4',
    live: 'https://carpool-client.vercel.app/',
    repo: 'https://github.com/roshanwadhai175-droid/carpool-client',
  },
  {
    id: 'encoraone',
    file: 'EncoraOne.tsx',
    title: 'EncoraOne',
    tagline: 'Grievance management system',
    description:
      'Repository Pattern + Unit of Work backend with role-based access across Admins, Managers and Employees, plus real-time chat via SignalR.',
    stack: ['.NET 8', 'React', 'SQL Server', 'SignalR'],
    image: '/photo2.png',
    video: '/video2.mp4',
    live: 'https://encora-one-frontend.vercel.app/',
    repo: 'https://github.com/roshanwadhai175-droid/encora-one-frontend',
  },
  {
    id: 'corporateclapback',
    file: 'CorporateClapback.tsx',
    title: 'Corporate Clapback',
    tagline: 'Rant-to-corporate-speak translator',
    description:
      'Turns unfiltered, angry, or Hinglish thoughts into highly polished corporate jargon — paste the rant, get a boardroom-ready reply back.',
    stack: ['React', 'Tailwind CSS', 'AI API'],
    image: '/photo3.png',
    video: '/video3.mp4',
    live: 'https://corporate-clapback.vercel.app/',
    repo: 'https://github.com/roshanwadhai175-droid/corporate-clapback',
  },
  {
    id: 'memestudio',
    file: 'MemeStudioPro.tsx',
    title: 'Meme Studio Pro',
    tagline: 'Browser-based meme & sticker creator',
    description:
      'Drag, resize, and caption images right in the browser, then layer on sticker packs and export ready-to-share memes and stickers in a few clicks — no install, no watermark.',
    stack: ['React', 'Canvas API', 'Tailwind CSS'],
    image: '/photo4.png',
    video: '/video4.mp4',
    live: 'https://sticker-iota-plum.vercel.app/',
    repo: 'https://github.com/roshanwadhai17/Sticker',
  },
  {
    id: 'printeasy',
    file: 'PrintEasy.tsx',
    title: 'PrintEasy',
    tagline: 'Document printing, made local',
    description:
      'A sleek platform connecting customers to nearby print shops across India, with dedicated Customer and Shop Owner portals for uploading, pricing, and order tracking.',
    stack: ['React', 'Node.js', 'MongoDB'],
    image: '/photo5.png',
    video: '/video5.mp4',
    live: 'https://print-easy-liard.vercel.app/',
    repo: 'https://github.com/roshanwadhai17/PrintEasy',
  },
  {
    id: 'linkedlistsim',
    file: 'NodeNavigator.tsx',
    title: 'Linked List Simulator',
    tagline: 'Interactive DSA visualizer',
    description:
      'A visual, interactive playground for singly linked lists — insert, delete, search, update, and reverse nodes in real time. Built as a teaching aid for students learning DSA.',
    stack: ['React', 'JavaScript', 'Data Structures'],
    image: '/photo6.png',
    video: '/video6.mp4',
    live: 'https://node-navigator-zeta.vercel.app/',
    repo: 'https://github.com/roshanwadhai17/Node_Navigator',
  },
  {
    id: 'ewaste',
    file: 'Ewaste.tsx',
    title: 'E-Waste Manager',
    tagline: 'Responsible e-waste tracking',
    description:
      'A platform for managing electronic waste end-to-end — an admin panel oversees collection, processing, and disposal, streamlining responsible e-waste handling.',
    stack: ['React', 'Node.js', 'MongoDB'],
    image: '/photo7.png',
    video: '/video7.mp4',
    live: 'https://ewaste-ebon.vercel.app/',
    repo: 'https://github.com/roshanwadhai17/Ewaste',
  },
  {
    id: 'filesharing',
    file: 'FileShare.tsx',
    title: 'File Sharing App',
    tagline: 'Drop a file, send a link',
    description:
      'A no-frills file-sharing web app — upload a file and get a shareable link back instantly. No accounts, no clutter, just a fast way to hand someone a file.',
    stack: ['React', 'Node.js', 'Express'],
    image: '/photo8.png',
    video: '/video8.mp4',
    live: 'https://file-sharing-app-black.vercel.app/',
    repo: 'https://github.com/roshanwadhai17/file-sharing-app',
  },
  {
    id: 'ecommerce',
    file: 'MernShop.tsx',
    title: 'MERN Shop',
    tagline: 'Full-stack storefront with Redux Toolkit',
    description:
      'React + Tailwind CSS storefront with Redux Toolkit state management and a MongoDB/Mongoose backend — product listing, cart and checkout, plus an admin panel for orders and auth.',
    stack: ['React', 'Redux Toolkit', 'Tailwind CSS', 'MongoDB'],
    image: '/photo9.png',
    video: '/video9.mp4',
    live: 'https://e-commerce-alpha-navy.vercel.app/',
    repo: 'https://github.com/roshanwadhai17/MERN-Shop',
  },
  {
    id: 'zoomclone',
    file: 'ZoomClone.tsx',
    title: 'Zoom Clone',
    tagline: 'Real-time video conferencing',
    description:
      'A replica of Zoom with secure login, meeting creation, recording, screen sharing and participant management, built on GetStream.',
    stack: ['Next.js', 'TypeScript', 'Tailwind CSS', 'GetStream'],
    image: '/photo10.png',
    video: '/video10.mp4',
    live: 'http://zoom-iota-weld.vercel.app/',
    repo: 'https://github.com/roshanwadhai17/ZOOM',
  },
  {
    id: 'thetimes',
    file: 'NewsApp.jsx',
    title: 'The Times',
    tagline: 'MERN news platform',
    description:
      'Full-stack news app with an "Add News" contribution flow, and a Node.js API layer handling fetching, storage, and user management. Not currently deployed.',
    stack: ['React', 'Node.js', 'MongoDB', 'News API'],
    image: '/photo11.png',
    video: '/video11.mp4',
    live: null,
    repo: 'https://github.com/roshanwadhai17/News-App-new',
  },
];

// Videos in the project gallery play at 70% speed so hover/tap previews
// read clearly instead of blurring past at native speed.
const GALLERY_PLAYBACK_RATE = 0.7;

function GalleryMedia({ project, isExpanded }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = GALLERY_PLAYBACK_RATE;
    if (isExpanded) {
      v.currentTime = 0;
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [isExpanded]);

  return (
    <>
      <img
        src={project.image}
        alt={project.title}
        className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        style={{ opacity: isExpanded ? 0 : 1 }}
      />
      <video
        ref={videoRef}
        src={project.video}
        muted
        loop
        playsInline
        preload="metadata"
        className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        style={{ opacity: isExpanded ? 1 : 0 }}
      />
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isExpanded
            ? 'linear-gradient(to top, rgba(0,0,0,0.88), rgba(0,0,0,0.15) 55%, rgba(0,0,0,0.4))'
            : 'linear-gradient(to bottom, rgba(0,0,0,0.15), rgba(0,0,0,0.6))',
        }}
      />

      {/* collapsed vertical filename */}
      <div
        className="absolute inset-0 flex items-end p-4 transition-opacity duration-300"
        style={{ opacity: isExpanded ? 0 : 1, pointerEvents: isExpanded ? 'none' : 'auto' }}
      >
        <span
          className="font-mono text-xs text-neutral-300 whitespace-nowrap"
          style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
        >
          {project.file}
        </span>
      </div>

      {!isExpanded && (
        <div
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center"
          style={{ backgroundColor: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)' }}
        >
          <Play size={12} color="#fff" fill="#fff" />
        </div>
      )}

      {/* expanded content */}
      <div
        className="absolute inset-0 flex flex-col justify-end p-6 md:p-8 transition-all duration-500"
        style={{
          opacity: isExpanded ? 1 : 0,
          transform: isExpanded ? 'translateY(0)' : 'translateY(14px)',
          pointerEvents: isExpanded ? 'auto' : 'none',
        }}
      >
        <p className="font-mono text-xs uppercase tracking-[0.25em] mb-2" style={{ color: ACCENT }}>
          {project.file}
        </p>
        <h4 className="text-2xl md:text-3xl font-bold text-white tracking-tight mb-1.5">{project.title}</h4>
        <p className="text-neutral-300 text-sm mb-3">{project.tagline}</p>
        <p className="text-neutral-400 text-sm leading-relaxed mb-4 max-w-md hidden lg:block">
          {project.description}
        </p>
        <div className="flex flex-wrap gap-2 mb-4">
          {project.stack.map((tech) => (
            <span
              key={tech}
              className="text-[11px] font-mono px-2 py-1 rounded-md border text-neutral-300"
              style={{ borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(0,0,0,0.3)' }}
            >
              {tech}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2 w-fit">
          {project.live && (
            <a
              href={project.live}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor-hover
              data-cursor-label="Live"
              className="inline-flex items-center gap-1.5 text-sm font-semibold rounded-full px-4 py-2 transition-transform hover:scale-[1.03]"
              style={{ backgroundColor: ACCENT, color: '#1a1a1a' }}
            >
              Live <ArrowUpRight size={14} />
            </a>
          )}
          <a
            href={project.repo}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor-hover
            data-cursor-label="Code"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white/90 border rounded-full px-4 py-2 backdrop-blur-md hover:bg-white/10 transition-colors"
            style={{ borderColor: 'rgba(255,255,255,0.25)' }}
          >
            <GithubIcon size={13} /> Code
          </a>
        </div>
      </div>
    </>
  );
}

function MediaGalleryDesktop({ projects, expandedId, setExpandedId }) {
  return (
    <div className="hidden md:flex gap-2 h-[560px] w-full">
      {projects.map((p) => {
        const isExpanded = p.id === expandedId;
        return (
          <div
            key={p.id}
            onMouseEnter={() => setExpandedId(p.id)}
            data-cursor-hover
            data-cursor-label={isExpanded ? '' : 'View'}
            className="relative rounded-2xl overflow-hidden cursor-pointer border"
            style={{
              flexGrow: isExpanded ? 6 : 1,
              flexBasis: 0,
              minWidth: 0,
              borderColor: 'rgba(255,255,255,0.08)',
              backgroundColor: '#111111',
              transition: 'flex-grow 700ms cubic-bezier(0.16,1,0.3,1)',
            }}
          >
            <GalleryMedia project={p} isExpanded={isExpanded} />
          </div>
        );
      })}
    </div>
  );
}

function MediaGalleryMobile({ projects, expandedId, setExpandedId }) {
  return (
    <div className="md:hidden flex flex-col gap-3">
      {projects.map((p) => {
        const isExpanded = p.id === expandedId;
        return (
          <div
            key={p.id}
            className="rounded-2xl overflow-hidden border"
            style={{ borderColor: 'rgba(255,255,255,0.08)', backgroundColor: '#111111' }}
          >
            <button
              onClick={() => setExpandedId(isExpanded ? null : p.id)}
              className="w-full flex items-center justify-between px-4 py-3.5"
            >
              <span className="font-mono text-sm text-white flex items-center gap-2">
                <Circle size={6} fill={isExpanded ? ACCENT : '#4a4a4a'} color={isExpanded ? ACCENT : '#4a4a4a'} />
                {p.file}
              </span>
              <ArrowUpRight
                size={15}
                className="text-neutral-500"
                style={{ transform: isExpanded ? 'rotate(45deg)' : 'rotate(0deg)', transition: 'transform 300ms' }}
              />
            </button>
            <div
              className="overflow-hidden transition-[max-height] duration-500 ease-in-out"
              style={{ maxHeight: isExpanded ? 520 : 0 }}
            >
              <div className="relative aspect-[4/5] sm:aspect-video w-full">
                <GalleryMedia project={p} isExpanded={isExpanded} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ProjectsGallery() {
  const [expandedId, setExpandedId] = useState(PROJECTS[0].id);

  return (
    <section id="work" className="relative py-24 md:py-32 px-6 border-t scroll-mt-16" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
      <div className="max-w-5xl mx-auto mb-14 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.3em] mb-4" style={{ color: ACCENT }}>
          // projects.log
        </p>
        <h3 className="text-3xl md:text-5xl font-bold tracking-tight text-white mb-4">
          Recent Work
        </h3>
        <p className="text-neutral-500 max-w-xl mx-auto">
          Hover a panel on desktop, or tap on mobile, to bring a project into focus — {PROJECTS.length} in all.
        </p>
      </div>

      <div className="max-w-7xl mx-auto">
        <MediaGalleryDesktop projects={PROJECTS} expandedId={expandedId} setExpandedId={setExpandedId} />
        <MediaGalleryMobile projects={PROJECTS} expandedId={expandedId} setExpandedId={setExpandedId} />
      </div>

      <p className="text-center text-xs text-neutral-600 font-mono mt-10">
        images &amp; clips above are placeholders — swap them for real captures anytime.
      </p>
    </section>
  );
}

/* =====================================================================
   THE TOOLBOX — a tilted, 3-row marquee "wall" instead of a flat strip.
   Rows move at different speeds/directions and sit inside a perspective
   wrapper for a slanted, larger-than-life feel. Each chip is tinted
   using the same syntax-highlight palette as the Experience editor, so
   it visually ties back to that section instead of feeling bolted on.
===================================================================== */
const TECH_ROWS = [
  { speed: 30, reverse: false, big: false, items: ['.NET 8', 'C#', 'ASP.NET Core', 'Ocelot', 'MassTransit', 'Azure', 'SQL Server'] },
  { speed: 26, reverse: true, big: true, items: ['React', 'Next.js', 'TypeScript', 'Redux Toolkit', 'Three.js', 'Tailwind CSS'] },
  { speed: 32, reverse: false, big: false, items: ['Node.js', 'MongoDB', 'SignalR', 'Docker', 'Git', 'Shadcn/ui', 'MUI'] },
];

const TECH_COLORS = [ACCENT, INK.type, INK.str, INK.fn, INK.kw];

function TechLoopRow({ items, reverse, speed, big }) {
  const track = [...items, ...items];
  return (
    <div className="overflow-hidden py-2 md:py-2.5">
      <div
        className="tech-track flex items-center w-max"
        style={{
          gap: big ? '1.25rem' : '0.9rem',
          animation: `${reverse ? 'marqueeRight' : 'marqueeLeft'} ${speed}s linear infinite`,
        }}
      >
        {track.map((tech, i) => {
          const color = TECH_COLORS[i % TECH_COLORS.length];
          return (
            <span
              key={i}
              className="shrink-0 inline-flex items-center gap-2.5 font-mono font-semibold rounded-2xl border-2 transition-all duration-300 hover:-translate-y-1"
              style={{
                fontSize: big ? '1.35rem' : '1rem',
                padding: big ? '0.9rem 1.75rem' : '0.6rem 1.25rem',
                borderColor: 'rgba(255,255,255,0.1)',
                backgroundColor: '#111111',
                color: '#e5e5e5',
                boxShadow: `0 0 0 0 ${color}00`,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = color;
                e.currentTarget.style.boxShadow = `0 8px 30px -6px ${color}55`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)';
                e.currentTarget.style.boxShadow = `0 0 0 0 ${color}00`;
              }}
            >
              <span className="rounded-full shrink-0" style={{ width: big ? 9 : 7, height: big ? 9 : 7, backgroundColor: color }} />
              {tech}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function TechLoop() {
  return (
    <section className="relative py-24 md:py-36 overflow-hidden border-y" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(closest-side, ${ACCENT}1a, transparent 70%)` }}
      />

      <div className="relative text-center mb-16 md:mb-20 px-6">
        <p className="font-mono text-xs uppercase tracking-[0.3em] mb-4" style={{ color: ACCENT }}>
          // stack.loop
        </p>
        <h3 className="text-4xl md:text-6xl font-black tracking-tight text-white">
          The Toolbox
        </h3>
      </div>

      <div className="relative" style={{ perspective: '1400px' }}>
        <div
          className="space-y-4 md:space-y-6"
          style={{ transform: 'rotateX(10deg) rotateZ(-2.5deg) scale(1.03)', transformStyle: 'preserve-3d' }}
        >
          {TECH_ROWS.map((row, i) => (
            <TechLoopRow key={i} items={row.items} reverse={row.reverse} speed={row.speed} big={row.big} />
          ))}
        </div>

        <div className="pointer-events-none absolute inset-y-0 left-0 w-16 md:w-40 z-10" style={{ background: 'linear-gradient(90deg, #0a0a0a, transparent)' }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-16 md:w-40 z-10" style={{ background: 'linear-gradient(270deg, #0a0a0a, transparent)' }} />
      </div>

      <style>{`
        @keyframes marqueeLeft { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes marqueeRight { from { transform: translateX(-50%); } to { transform: translateX(0); } }
        .tech-track:hover { animation-play-state: paused; }
      `}</style>
    </section>
  );
}

/* =====================================================================
   ACHIEVEMENTS — oversized stat cards with a scrolling award ribbon
===================================================================== */
function AchievementRibbon() {
  const items = [
    '🏆 1ST PLACE — ACM WWA WEB DEV',
    '3,00,000+ ARTICLE READS ON GFG',
    '3★ CODECHEF RATING',
    '200+ PROBLEMS SOLVED',
    'HIRE HELP — BUILT IN 3 HOURS',
  ];
  const track = [...items, ...items];

  return (
    <div className="relative overflow-hidden py-4 -rotate-1 shadow-2xl" style={{ backgroundColor: ACCENT }}>
      <div className="flex whitespace-nowrap w-max" style={{ animation: 'ribbonScroll 24s linear infinite' }}>
        {track.map((txt, i) => (
          <span
            key={i}
            className="font-mono font-extrabold uppercase tracking-widest text-sm md:text-base px-6"
            style={{ color: '#1a1a1a' }}
          >
            {txt} <span className="opacity-40 mx-2">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function AchievementCard({ item, index, inView }) {
  const cardRef = useRef(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [count, setCount] = useState(0);
  const Icon = item.icon;

  useEffect(() => {
    if (!inView) return;
    let raf;
    const duration = 1400;
    const start = performance.now();
    const step = (now) => {
      const elapsed = now - start;
      const p = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setCount(Math.floor(eased * item.value));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [inView, item.value]);

  const handleMove = (e) => {
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: py * -14, y: px * 14 });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className="relative rounded-2xl border p-8 overflow-hidden"
      style={{
        backgroundColor: '#111111',
        borderColor: 'rgba(255,255,255,0.08)',
        opacity: inView ? 1 : 0,
        transform: inView
          ? `perspective(800px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(1)`
          : 'perspective(800px) translateY(40px) scale(0.9)',
        transition: `opacity 700ms ease ${index * 120}ms, transform 700ms ease ${index * 120}ms`,
      }}
    >
      <div
        className="absolute -inset-10 rounded-full blur-3xl opacity-20 pointer-events-none"
        style={{ backgroundColor: ACCENT }}
      />
      <Icon size={26} style={{ color: ACCENT }} className="mb-5 relative" />
      <div className="text-4xl md:text-5xl font-black text-white tracking-tight mb-2 relative tabular-nums">
        {item.prefix}
        {count.toLocaleString()}
        {item.suffix}
      </div>
      <p className="text-white font-semibold mb-1 relative">{item.label}</p>
      <p className="text-neutral-500 text-sm relative">{item.sub}</p>
    </div>
  );
}

function AchievementsSection() {
  const [sectionRef, inView] = useInView(0.2);

  const ACHIEVEMENTS = [
    { icon: Trophy, value: 1, suffix: 'st', label: 'Place, ACM WWA Web Dev Competition', sub: 'Ranked #1 overall' },
    { icon: BookOpen, value: 300000, suffix: '+', label: 'Reads on GeeksForGeeks articles', sub: 'As a Technical Content Writer' },
    { icon: Star, value: 3, suffix: '★', label: 'CodeChef rating', sub: '200+ problems on GFG & LeetCode' },
    { icon: Zap, value: 3, suffix: 'hrs', label: '"Hire Help" website, concept to live', sub: 'Solo build, start to finish' },
  ];

  return (
    <section id="achievements" ref={sectionRef} className="relative py-24 md:py-32 overflow-hidden scroll-mt-16">
      <div className="pointer-events-none absolute inset-0">
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            className="absolute rounded-full"
            style={{
              left: `${(i * 37) % 100}%`,
              top: `${(i * 53) % 100}%`,
              width: i % 3 === 0 ? 3 : 2,
              height: i % 3 === 0 ? 3 : 2,
              backgroundColor: i % 2 === 0 ? ACCENT : '#ffffff',
              opacity: 0.5,
              animation: `sparkle ${3 + (i % 4)}s ease-in-out ${i * 0.3}s infinite`,
            }}
          />
        ))}
      </div>

      <div className="relative max-w-3xl mx-auto text-center px-6 mb-16">
        <p className="font-mono text-xs uppercase tracking-[0.3em] mb-4" style={{ color: ACCENT }}>
          // achievements.log
        </p>
        <h3 className="text-4xl md:text-6xl font-black tracking-tight text-white mb-4">
          Beyond the Job Description
        </h3>
        <p className="text-neutral-500 max-w-xl mx-auto">
          A few numbers that didn't fit on a resume line.
        </p>
      </div>

      <AchievementRibbon />

      <div className="relative max-w-7xl mx-auto px-6 mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {ACHIEVEMENTS.map((item, i) => (
          <AchievementCard key={item.label} item={item} index={i} inView={inView} />
        ))}
      </div>

      <style>{`
        @keyframes ribbonScroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes sparkle { 0%, 100% { opacity: 0.15; transform: scale(1); } 50% { opacity: 0.9; transform: scale(1.6); } }
      `}</style>
    </section>
  );
}

/* =====================================================================
   CONTACT — "terminal command" CTA footer. Every contact method is
   rendered as an executable command with a clickable output line.
   Both GitHub accounts get their own command so neither gets buried.
===================================================================== */
function ContactCTA() {
  const [sectionRef, inView] = useInView(0.2);
  const [copied, setCopied] = useState(false);
  const email = 'roshanwadhai175@gmail.com';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      /* clipboard unavailable — silently ignore */
    }
  };

  const COMMANDS = [
    {
      id: 'resume',
      cmd: './download resume.pdf',
      output: 'Resume_Roshan_Wadhai.pdf',
      icon: Download,
      action: 'download',
      href: '/Resume.pdf',
      label: 'Download',
    },
    { id: 'email', cmd: 'echo $EMAIL', output: email, icon: Mail, action: 'copy', label: 'Copy' },
    {
      id: 'linkedin',
      cmd: 'open --linkedin',
      output: 'linkedin.com/in/roshanwadhai175',
      icon: LinkedinIcon,
      action: 'link',
      href: 'https://linkedin.com/in/roshanwadhai175',
      label: 'Open',
    },
    {
      id: 'github-main',
      cmd: 'open --github primary',
      output: 'github.com/roshanwadhai175-droid',
      icon: GithubIcon,
      action: 'link',
      href: 'https://github.com/roshanwadhai175-droid?tab=repositories',
      label: 'Open',
    },
    {
      id: 'github-alt',
      cmd: 'open --github archive',
      output: 'github.com/roshanwadhai17',
      icon: GithubIcon,
      action: 'link',
      href: 'https://github.com/roshanwadhai17?tab=repositories',
      label: 'Open',
    },
  ];

  return (
    <section
      id="contact"
      ref={sectionRef}
      className="relative pt-24 md:pt-32 pb-10 px-6 overflow-hidden border-t scroll-mt-16"
      style={{ borderColor: 'rgba(255,255,255,0.06)' }}
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center select-none overflow-hidden">
        <span
          className="font-black leading-none tracking-tighter whitespace-nowrap"
          style={{ fontSize: '22vw', color: 'transparent', WebkitTextStroke: '1px rgba(255,255,255,0.04)' }}
        >
          CONNECT
        </span>
      </div>

      <div className="relative max-w-3xl mx-auto text-center mb-14">
        <p className="font-mono text-xs uppercase tracking-[0.3em] mb-4" style={{ color: ACCENT }}>
          // contact.sh
        </p>
        <h3 className="text-4xl md:text-6xl font-black tracking-tight text-white mb-4">
          Let's Run This.
        </h3>
        <p className="text-neutral-500 max-w-xl mx-auto">
          Pick a command below — resume, email, or either GitHub where the code actually lives.
        </p>
      </div>

      <div
        className="relative max-w-2xl mx-auto rounded-xl overflow-hidden border shadow-2xl transition-all duration-700"
        style={{
          backgroundColor: '#1e1e1e',
          borderColor: 'rgba(255,255,255,0.08)',
          opacity: inView ? 1 : 0,
          transform: inView ? 'translateY(0)' : 'translateY(20px)',
        }}
      >
        <div className="flex items-center gap-1.5 px-4 py-3" style={{ backgroundColor: '#252526' }}>
          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#ff5f56' }} />
          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#ffbd2e' }} />
          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#27c93f' }} />
          <span className="ml-3 font-mono text-xs text-neutral-400">contact.sh — zsh</span>
        </div>

        <div className="p-5 md:p-6 font-mono text-sm">
          {COMMANDS.map((c) => {
            const Icon = c.icon;
            const isEmail = c.action === 'copy';
            const rowContent = (
              <>
                <div className="flex items-center gap-2 text-neutral-500">
                  <span style={{ color: ACCENT }}>$</span> {c.cmd}
                </div>
                <div className="flex items-center justify-between mt-1.5 pl-4">
                  <span className="flex items-center gap-2" style={{ color: '#d4d4d4' }}>
                    {isEmail && copied ? (
                      <Check size={14} style={{ color: ACCENT }} />
                    ) : (
                      <Icon size={14} style={{ color: ACCENT }} />
                    )}
                    {isEmail && copied ? 'Copied to clipboard' : c.output}
                  </span>
                  <ArrowUpRight size={14} className="text-neutral-600" />
                </div>
              </>
            );
            const rowClass =
              'group block w-full text-left px-3 py-3 rounded-lg mb-1.5 last:mb-0 border border-transparent hover:border-white/10 hover:bg-white/[0.03] transition-colors';

            if (c.action === 'download') {
              return (
                <a key={c.id} href={c.href} download data-cursor-hover data-cursor-label={c.label} className={rowClass}>
                  {rowContent}
                </a>
              );
            }
            if (c.action === 'link') {
              return (
                <a key={c.id} href={c.href} target="_blank" rel="noopener noreferrer" data-cursor-hover data-cursor-label={c.label} className={rowClass}>
                  {rowContent}
                </a>
              );
            }
            return (
              <button key={c.id} onClick={handleCopy} data-cursor-hover data-cursor-label={c.label} className={rowClass}>
                {rowContent}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative mt-16 -mx-6 overflow-hidden py-3 rotate-1" style={{ backgroundColor: ACCENT }}>
        <div className="flex whitespace-nowrap w-max" style={{ animation: 'ribbonScroll 22s linear infinite' }}>
          {[...Array(2)].flatMap(() => [
            "AVAILABLE FOR NEW OPPORTUNITIES",
            "LET'S BUILD SOMETHING",
            'OPEN TO ROLES & FREELANCE',
          ]).map((txt, i) => (
            <span
              key={i}
              className="font-mono font-extrabold uppercase tracking-widest text-sm md:text-base px-6"
              style={{ color: '#1a1a1a' }}
            >
              {txt} <span className="opacity-40 mx-2">✦</span>
            </span>
          ))}
        </div>
      </div>

      <div className="relative max-w-5xl mx-auto mt-14 flex flex-col md:flex-row items-center justify-between gap-3 text-xs font-mono text-neutral-600 pb-2">
        <span>© 2026 Roshan Wadhai. All rights reserved.</span>
        <span className="flex items-center gap-1.5">
          <Circle size={6} fill="#27c93f" color="#27c93f" /> Available for opportunities
        </span>
      </div>
    </section>
  );
}

/* =====================================================================
   CUSTOM CURSOR — gold ring + precision dot + a fading comet trail.
   Grows "larger than life" over anything clickable, and shows a short
   contextual label when the target has data-cursor-label. Disabled
   automatically on touch devices and for prefers-reduced-motion.
===================================================================== */
function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const ringRef = useRef(null);
  const dotRef = useRef(null);
  const labelRef = useRef(null);
  const trailRefs = useRef([]);
  const [ripples, setRipples] = useState([]);

  const mouse = useRef({ x: -100, y: -100 });
  const ringPos = useRef({ x: -100, y: -100 });
  const ringScale = useRef(1);
  const targetScale = useRef(1);
  const hoverLabel = useRef('');
  const trailPos = useRef(Array.from({ length: 6 }, () => ({ x: -100, y: -100 })));

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setEnabled(fine && !reduced);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'none';

    const handleMove = (e) => {
      mouse.current.x = e.clientX;
      mouse.current.y = e.clientY;
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
      }
    };

    const handleOver = (e) => {
      const target = e.target.closest('a, button, [data-cursor-hover]');
      if (target) {
        targetScale.current = 2.8;
        hoverLabel.current = target.getAttribute('data-cursor-label') || '';
      }
    };
    const handleOut = (e) => {
      const target = e.target.closest('a, button, [data-cursor-hover]');
      if (target) {
        targetScale.current = 1;
        hoverLabel.current = '';
      }
    };
    const handleDown = (e) => {
      const id = `${Date.now()}-${Math.random()}`;
      setRipples((r) => [...r, { id, x: e.clientX, y: e.clientY }]);
      setTimeout(() => setRipples((r) => r.filter((rp) => rp.id !== id)), 650);
    };
    const handleLeaveWindow = () => {
      mouse.current = { x: -100, y: -100 };
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseover', handleOver);
    window.addEventListener('mouseout', handleOut);
    window.addEventListener('mousedown', handleDown);
    document.addEventListener('mouseleave', handleLeaveWindow);

    let raf;
    const animate = () => {
      ringPos.current.x += (mouse.current.x - ringPos.current.x) * 0.18;
      ringPos.current.y += (mouse.current.y - ringPos.current.y) * 0.18;
      ringScale.current += (targetScale.current - ringScale.current) * 0.2;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringPos.current.x}px, ${ringPos.current.y}px, 0) translate(-50%, -50%) scale(${ringScale.current})`;
      }
      if (labelRef.current) {
        labelRef.current.style.opacity = hoverLabel.current ? 1 : 0;
        labelRef.current.style.transform = `scale(${1 / Math.max(ringScale.current, 1)})`;
        labelRef.current.textContent = hoverLabel.current;
      }

      let prev = ringPos.current;
      trailPos.current.forEach((pos, i) => {
        const factor = 0.42 - i * 0.045;
        pos.x += (prev.x - pos.x) * factor;
        pos.y += (prev.y - pos.y) * factor;
        const el = trailRefs.current[i];
        if (el) {
          el.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) translate(-50%, -50%) scale(${1 - i * 0.12})`;
          el.style.opacity = `${0.45 - i * 0.07}`;
        }
        prev = pos;
      });

      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseover', handleOver);
      window.removeEventListener('mouseout', handleOut);
      window.removeEventListener('mousedown', handleDown);
      document.removeEventListener('mouseleave', handleLeaveWindow);
      cancelAnimationFrame(raf);
      document.body.style.cursor = prevCursor;
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-[9999]" aria-hidden="true">
      <style>{`
        @keyframes cursorRipple {
          from { transform: translate(-50%, -50%) scale(0.5); opacity: 0.5; }
          to   { transform: translate(-50%, -50%) scale(3.2); opacity: 0; }
        }
      `}</style>

      {/* comet trail */}
      {trailPos.current.map((_, i) => (
        <div
          key={i}
          ref={(el) => (trailRefs.current[i] = el)}
          className="fixed top-0 left-0 w-2 h-2 rounded-full"
          style={{ backgroundColor: ACCENT, mixBlendMode: 'screen', willChange: 'transform, opacity' }}
        />
      ))}

      {/* precision dot */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 w-1.5 h-1.5 rounded-full bg-white"
        style={{ willChange: 'transform' }}
      />

      {/* main ring, grows "larger than life" on hover */}
      <div
        ref={ringRef}
        className="fixed top-0 left-0 w-10 h-10 rounded-full border-2 flex items-center justify-center"
        style={{
          borderColor: ACCENT,
          boxShadow: `0 0 20px ${ACCENT}90, 0 0 40px ${ACCENT}30`,
          mixBlendMode: 'screen',
          willChange: 'transform',
        }}
      >
        <span
          ref={labelRef}
          className="font-mono text-[9px] font-bold uppercase tracking-wider whitespace-nowrap"
          style={{ color: ACCENT, opacity: 0, transition: 'opacity 150ms ease' }}
        />
      </div>

      {/* click ripple burst */}
      {ripples.map((r) => (
        <div
          key={r.id}
          className="fixed top-0 left-0 w-10 h-10 rounded-full border"
          style={{ left: r.x, top: r.y, borderColor: ACCENT, animation: 'cursorRipple 650ms ease-out forwards' }}
        />
      ))}
    </div>
  );
}

/* =====================================================================
   LOADING SCREEN
===================================================================== */
function LoadingScreen({ progress, ready }) {
  const steps = [
    { at: 0, label: 'Booting environment' },
    { at: 20, label: 'Loading visual frames' },
    { at: 60, label: 'Preparing 3D scene' },
    { at: 92, label: 'Finalizing' },
  ];
  const activeLabel = [...steps].reverse().find((s) => progress >= s.at)?.label || steps[0].label;

  return (
    <div
      className="fixed inset-0 z-[999] flex flex-col items-center justify-center"
      style={{
        backgroundColor: '#0a0a0a',
        opacity: ready ? 0 : 1,
        pointerEvents: ready ? 'none' : 'auto',
        transition: 'opacity 700ms ease',
      }}
      aria-hidden={ready}
    >
      <style>{`
        @keyframes loaderBlink { 0%, 50% { opacity: 1; } 50.01%, 100% { opacity: 0; } }
      `}</style>

      <div className="font-mono text-sm text-neutral-500 mb-6 flex items-center gap-2">
        <span style={{ color: ACCENT }}>$</span>
        {activeLabel}
        <span
          className="inline-block w-[7px] h-[14px]"
          style={{ backgroundColor: ACCENT, animation: 'loaderBlink 1s step-end infinite' }}
        />
      </div>

      <div className="text-6xl md:text-7xl font-bold tabular-nums text-white tracking-tight mb-6">
        {Math.min(100, Math.floor(progress))}
        <span style={{ color: ACCENT }}>%</span>
      </div>

      <div
        className="w-56 md:w-72 h-[3px] rounded-full overflow-hidden"
        style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
      >
        <div
          className="h-full transition-[width] duration-200 ease-out"
          style={{ width: `${Math.min(100, progress)}%`, backgroundColor: ACCENT }}
        />
      </div>
    </div>
  );
}

export default function App() {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const [progress, setProgress] = useState(0);

  const [loadedFrames, setLoadedFrames] = useState(0);
  const [splineReady, setSplineReady] = useState(false);
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);

  // Banner sequence: 250 frames, now shipped as WebP instead of PNG
  // (same naming pattern, e.g. 001.webp … 250.webp).
  const totalFrames = 250;
  const imagesRef = useRef([]);

  useEffect(() => {
    const preloadImages = () => {
      for (let i = 1; i <= totalFrames; i++) {
        const img = new Image();

        let numStr = i.toString();
        while (numStr.length < 3) {
          numStr = '0' + numStr;
        }

        const markLoaded = () => setLoadedFrames((c) => c + 1);
        img.onload = markLoaded;
        img.onerror = markLoaded;

        img.src = '/portfolio-bg/' + numStr + '.webp';
        // e.g. /portfolio-bg/001.webp ... /portfolio-bg/250.webp
        imagesRef.current.push(img);
      }
    };
    preloadImages();
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setMinTimeElapsed(true), 500);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const handleSplineReady = () => setSplineReady(true);
    window.addEventListener('spline-ready', handleSplineReady);
    const fallback = setTimeout(() => setSplineReady(true), 2500);
    return () => {
      window.removeEventListener('spline-ready', handleSplineReady);
      clearTimeout(fallback);
    };
  }, []);

  // Only the first EAGER_FRAMES need to be in before we reveal the site —
  // that's enough for the scroll animation to look correct at the top of
  // the page. The remaining frames keep loading quietly in the background,
  // which cuts perceived load time dramatically on a 250-frame sequence.
  const EAGER_FRAMES = 40;
  const eagerTarget = Math.min(totalFrames, EAGER_FRAMES);
  const framesFraction = eagerTarget ? Math.min(1, loadedFrames / eagerTarget) : 1;
  const isAppReady = framesFraction >= 1 && splineReady && minTimeElapsed;
  const loaderProgress = Math.round((framesFraction * 0.7 + (splineReady ? 0.3 : 0)) * 100);

  useEffect(() => {
    document.body.style.overflow = isAppReady ? '' : 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isAppReady]);

  useEffect(() => {
    const handleScroll = () => {
      if (!containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const totalScrollable = rect.height - window.innerHeight;
      const currentScroll = -rect.top;

      let p = currentScroll / totalScrollable;
      if (p < 0) p = 0;
      if (p > 1) p = 1;

      setProgress(p);
    };

    window.addEventListener('scroll', handleScroll);
    handleScroll();

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const renderFrame = () => {
      if (!canvasRef.current || imagesRef.current.length === 0) return;

      let frameIndex = Math.floor(progress * totalFrames);
      if (frameIndex >= totalFrames) frameIndex = totalFrames - 1;
      if (frameIndex < 0) frameIndex = 0;

      const img = imagesRef.current[frameIndex];

      if (!img || !img.complete) {
        requestAnimationFrame(renderFrame);
        return;
      }

      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      const hRatio = canvas.width / img.width;
      const vRatio = canvas.height / img.height;
      const ratio = Math.max(hRatio, vRatio);
      const centerShift_x = (canvas.width - img.width * ratio) / 2;
      const centerShift_y = (canvas.height - img.height * ratio) / 2;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        img,
        0, 0, img.width, img.height,
        centerShift_x, centerShift_y, img.width * ratio, img.height * ratio
      );
    };

    renderFrame();

    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
        renderFrame();
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, [progress]);

  const getPhaseStyle = (currentProgress, startIn, endIn, startOut, endOut) => {
    let opacity = 0;
    let yOffset = 30;

    if (currentProgress >= startIn && currentProgress <= endOut) {
      if (currentProgress < endIn) {
        opacity = (currentProgress - startIn) / (endIn - startIn);
        yOffset = 30 - (30 * opacity);
      } else if (currentProgress <= startOut) {
        opacity = 1;
        yOffset = 0;
      } else {
        opacity = 1 - ((currentProgress - startOut) / (endOut - startOut));
        yOffset = -30 * (1 - opacity);
      }
    }

    return {
      opacity: opacity,
      transform: 'translateY(' + yOffset + 'px)',
      pointerEvents: opacity > 0 ? 'auto' : 'none',
    };
  };

  const phase1 = getPhaseStyle(progress, 0.0, 0.05, 0.16, 0.21);
  const phase2 = getPhaseStyle(progress, 0.26, 0.31, 0.42, 0.47);
  const phase3 = getPhaseStyle(progress, 0.52, 0.57, 0.68, 0.73);

  // Phase 4 fades IN like the others but the "fade out" window sits past
  // progress = 1, so it never actually starts fading — it stays pinned at
  // full opacity until the sticky section releases. No empty black gap.
  const phase4 = getPhaseStyle(progress, 0.79, 0.85, 1.05, 1.1);

  // Canvas and the closing line fade out together and finish exactly at
  // progress = 1, so the sticky hero never sits on a blank black frame
  // before the next section takes over.
  const videoOpacity = progress < 0.84 ? 1 : (progress >= 1 ? 0 : 1 - (progress - 0.84) / 0.16);
  const scrollIndicatorOpacity = progress < 0.05 ? 1 - (progress / 0.05) : 0;

  return (
    <>
      <CustomCursor />
      <ThorMusicPlayer />
      <LoadingScreen progress={loaderProgress} ready={isAppReady} />
      <SiteTexture />

      <div className="relative z-[1] font-sans antialiased text-gray-100">
        <ScrollJourneyTrace />
        <ScrollStatusBar />

        {/* h-[420vh] instead of h-[300vh]: same 6-frame banner sequence,
            spread over more scroll distance, so it advances more slowly
            and doesn't feel like it's racing past. */}
        <div
          ref={containerRef}
          id="home"
          className="relative h-[420vh]"
        >
          <div className="sticky top-0 h-screen w-full overflow-hidden flex items-center justify-center">

            <div style={{ opacity: videoOpacity }} className="absolute inset-0 w-full h-full">
              <canvas
                ref={canvasRef}
                className="w-full h-full block"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/70 pointer-events-none"></div>
            </div>

            <div
              style={phase1}
              className="absolute inset-0 flex flex-col items-center justify-center text-white text-center px-6"
            >
              <h2 className="text-4xl md:text-6xl font-bold tracking-tight drop-shadow-lg">
                Hi, I am Roshan Wadhai.
              </h2>
            </div>

            <div
              style={phase2}
              className="absolute inset-0 flex flex-col items-center justify-center text-white text-center px-6"
            >
              <h2 className="text-4xl md:text-6xl font-bold tracking-tight drop-shadow-lg mb-4">
                Software Consultant
              </h2>
              <p className="text-xl md:text-2xl font-light opacity-90 drop-shadow-md">
                Specializing in the .NET Ecosystem & React.
              </p>
            </div>

            <div
              style={phase3}
              className="absolute inset-0 flex flex-col items-center justify-center text-white text-center px-6"
            >
              <h2 className="text-4xl md:text-6xl font-bold tracking-tight drop-shadow-lg mb-4">
                Building Scalable Systems
              </h2>
              <p className="text-xl md:text-2xl font-light opacity-90 drop-shadow-md max-w-2xl">
                From Microservices and API Gateways to dynamic, interactive user interfaces.
              </p>
            </div>

            <div
              style={phase4}
              className="absolute inset-0 flex flex-col items-center justify-center text-white text-center px-6"
            >
              <h2 className="text-4xl md:text-6xl font-bold tracking-tight drop-shadow-lg mb-4">
                Let's Get Into It
              </h2>
              <p className="text-xl md:text-2xl font-light opacity-90 drop-shadow-md max-w-2xl">
                The stack, the roles, and the work — right below.
              </p>
            </div>

            <div
              style={{ opacity: scrollIndicatorOpacity }}
              className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center text-white/70 animate-bounce pointer-events-none"
            >
              <span className="text-xs uppercase tracking-[0.2em] mb-2 font-light">Scroll to explore</span>
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
              </svg>
            </div>

          </div>
        </div>

        <TechLoop />
        <ExperienceEditor />
        <ProjectsGallery />
        <AchievementsSection />
        <ContactCTA />

      </div>
    </>
  );
}