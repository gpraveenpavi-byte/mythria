"use client";

import React, { useEffect, useRef } from "react";
import { FestivalThemeKey } from "@/lib/festivalThemes";

type MotifDrawKind =
  | "goldStreak"
  | "snowCrystal"
  | "watercolor"
  | "zariFilament"
  | "sunMote"
  | "kolamDiamond"
  | "mirrorFacet"
  | "filigreeStar"
  | "silkWave"
  | "khadiThread"
  | "champagnePearl"
  | "lineHeart"
  | "silkLeaf";

interface Particle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  maxAlpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: MotifDrawKind;
  rotation: number;
  spin: number;
  ambient?: boolean;
}

interface ChoreographySpec {
  ambientKind: MotifDrawKind;
  ambientCount: number;
  ambientColors: string[];
  ambientRise?: boolean;
  cursorKind: MotifDrawKind;
  cursorColors: string[];
  burstKind: MotifDrawKind;
  burstColors: string[];
  gravity: number;
  trailSpawnCount: number;
  burstCount: number;
}

const CHOREOGRAPHY: Record<Exclude<FestivalThemeKey, "NONE">, ChoreographySpec> = {
  DIWALI: {
    ambientKind: "goldStreak",
    ambientCount: 14,
    ambientColors: ["#D4AF6A", "#C9933B", "#F3E1B6"],
    ambientRise: true,
    cursorKind: "goldStreak",
    cursorColors: ["#E8CC88", "#D4AF6A", "#F7E7C4", "#B8863B"],
    burstKind: "goldStreak",
    burstColors: ["#F7E7C4", "#D4AF6A", "#C9933B", "#B86B43"],
    gravity: 0.045,
    trailSpawnCount: 2,
    burstCount: 18,
  },
  CHRISTMAS: {
    ambientKind: "snowCrystal",
    ambientCount: 26,
    ambientColors: ["#FFFFFF", "#E2E8F0", "#D4AF6A"],
    cursorKind: "filigreeStar",
    cursorColors: ["#FFFFFF", "#E2E8F0", "#D4AF6A"],
    burstKind: "snowCrystal",
    burstColors: ["#FFFFFF", "#E2E8F0", "#C5A059"],
    gravity: 0.015,
    trailSpawnCount: 1,
    burstCount: 12,
  },
  HOLI: {
    ambientKind: "watercolor",
    ambientCount: 10,
    ambientColors: ["#C87B95", "#6B999E", "#D6AA62", "#9A7EA8"],
    cursorKind: "watercolor",
    cursorColors: ["#C87B95", "#6B999E", "#D6AA62", "#B56E52"],
    burstKind: "watercolor",
    burstColors: ["#C87B95", "#6B999E", "#D6AA62", "#9A7EA8"],
    gravity: 0.01,
    trailSpawnCount: 1,
    burstCount: 10,
  },
  PONGAL: {
    ambientKind: "sunMote",
    ambientCount: 18,
    ambientColors: ["#D4AF6A", "#E8D59E", "#8A9A6E"],
    ambientRise: true,
    cursorKind: "silkLeaf",
    cursorColors: ["#D4AF6A", "#CEAE64", "#FAF8F1"],
    burstKind: "sunMote",
    burstColors: ["#E8D59E", "#CEAE64", "#8A9A6E"],
    gravity: 0.02,
    trailSpawnCount: 1,
    burstCount: 14,
  },
  TAMIL_NEW_YEAR: {
    ambientKind: "kolamDiamond",
    ambientCount: 16,
    ambientColors: ["#D6AE6C", "#AC7B2E", "#8E2E2B"],
    cursorKind: "kolamDiamond",
    cursorColors: ["#D6AE6C", "#F3E5C8", "#9B3B36"],
    burstKind: "kolamDiamond",
    burstColors: ["#D6AE6C", "#F3E5C8", "#AC7B2E"],
    gravity: 0.025,
    trailSpawnCount: 1,
    burstCount: 14,
  },
  ONAM: {
    ambientKind: "zariFilament",
    ambientCount: 18,
    ambientColors: ["#D7B467", "#FAF6E8", "#B0842D"],
    cursorKind: "zariFilament",
    cursorColors: ["#D7B467", "#F7EED7", "#B0842D"],
    burstKind: "silkLeaf",
    burstColors: ["#D7B467", "#FFFFFF", "#486347"],
    gravity: 0.02,
    trailSpawnCount: 2,
    burstCount: 14,
  },
  NAVRATRI: {
    ambientKind: "mirrorFacet",
    ambientCount: 16,
    ambientColors: ["#C4913B", "#9B2C3E", "#E5D3B3"],
    cursorKind: "mirrorFacet",
    cursorColors: ["#D4AF6A", "#A83B4E", "#F7EFE0"],
    burstKind: "mirrorFacet",
    burstColors: ["#D4AF6A", "#9B2C3E", "#3A6361"],
    gravity: 0.03,
    trailSpawnCount: 1,
    burstCount: 14,
  },
  EID: {
    ambientKind: "filigreeStar",
    ambientCount: 18,
    ambientColors: ["#C49E4E", "#E6D3A3", "#2A5E4B"],
    cursorKind: "filigreeStar",
    cursorColors: ["#E6D3A3", "#C49E4E", "#50806D"],
    burstKind: "filigreeStar",
    burstColors: ["#E6D3A3", "#C49E4E", "#FFFFFF"],
    gravity: 0.015,
    trailSpawnCount: 1,
    burstCount: 12,
  },
  RAKSHA_BANDHAN: {
    ambientKind: "silkWave",
    ambientCount: 14,
    ambientColors: ["#C89B54", "#A34E44", "#E6D3CC"],
    cursorKind: "silkWave",
    cursorColors: ["#CFA263", "#B56258", "#F0DCD5"],
    burstKind: "silkLeaf",
    burstColors: ["#CFA263", "#A34E44", "#FFFFFF"],
    gravity: 0.02,
    trailSpawnCount: 1,
    burstCount: 12,
  },
  INDEPENDENCE_DAY: {
    ambientKind: "khadiThread",
    ambientCount: 16,
    ambientColors: ["#C2742B", "#D8DDD6", "#3E6B4C"],
    cursorKind: "khadiThread",
    cursorColors: ["#C2742B", "#E6E4DF", "#3E6B4C"],
    burstKind: "khadiThread",
    burstColors: ["#C2742B", "#FFFFFF", "#3E6B4C"],
    gravity: 0.02,
    trailSpawnCount: 2,
    burstCount: 14,
  },
  NEW_YEAR: {
    ambientKind: "champagnePearl",
    ambientCount: 22,
    ambientColors: ["#D6BE82", "#E5DFD0", "#B89446"],
    ambientRise: true,
    cursorKind: "filigreeStar",
    cursorColors: ["#E5D3A8", "#D6BE82", "#FFFFFF"],
    burstKind: "goldStreak",
    burstColors: ["#F3E8CE", "#D6BE82", "#A88438"],
    gravity: 0.03,
    trailSpawnCount: 2,
    burstCount: 18,
  },
  VALENTINES_DAY: {
    ambientKind: "lineHeart",
    ambientCount: 14,
    ambientColors: ["#B56576", "#C89D7C", "#E5C6CC"],
    ambientRise: true,
    cursorKind: "silkLeaf",
    cursorColors: ["#C88B98", "#C89D7C", "#FAF0F2"],
    burstKind: "lineHeart",
    burstColors: ["#913B4F", "#C89D7C", "#D49AA6"],
    gravity: 0.015,
    trailSpawnCount: 1,
    burstCount: 10,
  },
  WOMENS_DAY: {
    ambientKind: "silkLeaf",
    ambientCount: 16,
    ambientColors: ["#B696C2", "#C49E59", "#E5DAE8"],
    cursorKind: "filigreeStar",
    cursorColors: ["#C9B0D4", "#C49E59", "#FFFFFF"],
    burstKind: "silkLeaf",
    burstColors: ["#9B78AB", "#C49E59", "#D4A3B5"],
    gravity: 0.02,
    trailSpawnCount: 1,
    burstCount: 12,
  },
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function drawSnowCrystal(ctx: CanvasRenderingContext2D, r: number) {
  ctx.lineWidth = 1;
  for (let a = 0; a < 3; a++) {
    ctx.save();
    ctx.rotate((a * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    // Tiny crystalline branches
    ctx.moveTo(r * 0.55, 0);
    ctx.lineTo(r * 0.78, r * 0.22);
    ctx.moveTo(r * 0.55, 0);
    ctx.lineTo(r * 0.78, -r * 0.22);
    ctx.moveTo(-r * 0.55, 0);
    ctx.lineTo(-r * 0.78, r * 0.22);
    ctx.moveTo(-r * 0.55, 0);
    ctx.lineTo(-r * 0.78, -r * 0.22);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFiligreeStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 4;
    const arm = i % 2 === 0 ? r : r * 0.55;
    ctx.moveTo(-Math.cos(angle) * arm, -Math.sin(angle) * arm);
    ctx.lineTo(Math.cos(angle) * arm, Math.sin(angle) * arm);
  }
  ctx.stroke();
}

function drawLineHeart(ctx: CanvasRenderingContext2D, s: number) {
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.25);
  ctx.bezierCurveTo(0, -s * 0.35, -s * 0.9, -s * 0.35, -s * 0.9, s * 0.25);
  ctx.bezierCurveTo(-s * 0.9, s * 0.75, 0, s * 1.05, 0, s * 1.3);
  ctx.bezierCurveTo(0, s * 1.05, s * 0.9, s * 0.75, s * 0.9, s * 0.25);
  ctx.bezierCurveTo(s * 0.9, -s * 0.35, 0, -s * 0.35, 0, s * 0.25);
  ctx.stroke();
}

export function FestivalInteractiveCanvas({
  festivalKey,
  enabled = true,
  ambientEnabled = true,
  cursorEnabled = true,
  contained = false,
}: {
  festivalKey: FestivalThemeKey;
  enabled?: boolean;
  ambientEnabled?: boolean;
  cursorEnabled?: boolean;
  contained?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled || (!ambientEnabled && !cursorEnabled) || festivalKey === "NONE") return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const isFineDesktopPointer =
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      window.innerWidth >= 768;
    const allowCursor = Boolean(cursorEnabled && isFineDesktopPointer);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const spec = CHOREOGRAPHY[festivalKey];
    if (!spec) return;

    let width = contained && canvas.parentElement ? canvas.parentElement.clientWidth : window.innerWidth;
    let height = contained && canvas.parentElement ? canvas.parentElement.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = contained && canvas.parentElement ? canvas.parentElement.clientWidth : window.innerWidth;
      height = contained && canvas.parentElement ? canvas.parentElement.clientHeight : window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles: Particle[] = [];
    const MAX_PARTICLES = 45;

    const spawnAmbient = (randomY = false): Particle => {
      const rise = Boolean(spec.ambientRise);
      const x = Math.random() * width;
      const y = randomY ? Math.random() * height : rise ? height + 16 : -16;
      const kind = spec.ambientKind;

      return {
        x,
        y,
        prevX: x,
        prevY: y,
        vx: (Math.random() - 0.5) * 0.38,
        vy: rise ? -(0.3 + Math.random() * 0.55) : 0.35 + Math.random() * 0.65,
        size:
          kind === "watercolor"
            ? 18 + Math.random() * 20
            : kind === "snowCrystal"
            ? 4.5 + Math.random() * 4.5
            : 3 + Math.random() * 3.5,
        alpha: 0,
        maxAlpha: kind === "watercolor" ? 0.12 : 0.42,
        life: 0,
        maxLife: 450 + Math.random() * 350,
        color: pick(spec.ambientColors),
        kind,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.018,
        ambient: true,
      };
    };

    if (ambientEnabled) {
      for (let i = 0; i < Math.min(spec.ambientCount, 18); i++) {
        particles.push(spawnAmbient(true));
      }
    }

    const pushDynamic = (p: Particle) => {
      if (particles.length >= MAX_PARTICLES) {
        const dropIdx = particles.findIndex((item) => !item.ambient);
        if (dropIdx >= 0) particles.splice(dropIdx, 1);
        else return;
      }
      particles.push(p);
    };

    let lastMove = 0;
    const handleMouseMove = (e: MouseEvent) => {
      if (!allowCursor) return;
      const now = performance.now();
      if (now - lastMove < 45) return;
      lastMove = now;
      const rect = contained ? canvas.getBoundingClientRect() : null;
      const baseX = rect ? e.clientX - rect.left : e.clientX;
      const baseY = rect ? e.clientY - rect.top : e.clientY;
      if (contained && (baseX < 0 || baseY < 0 || baseX > width || baseY > height)) return;

      for (let i = 0; i < spec.trailSpawnCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.35 + Math.random() * 1.15;
        const x = baseX + (Math.random() - 0.5) * 6;
        const y = baseY + (Math.random() - 0.5) * 6;
        pushDynamic({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy:
            festivalKey === "DIWALI"
              ? Math.sin(angle) * speed - 0.55
              : Math.sin(angle) * speed + 0.15,
          size:
            spec.cursorKind === "watercolor"
              ? 12 + Math.random() * 12
              : 3.5 + Math.random() * 3.5,
          alpha: 0.7,
          maxAlpha: spec.cursorKind === "watercolor" ? 0.18 : 0.72,
          life: 0,
          maxLife: 34 + Math.random() * 20,
          color: pick(spec.cursorColors),
          kind: spec.cursorKind,
          rotation: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.08,
        });
      }
    };

    const handleClick = (e: MouseEvent) => {
      if (!allowCursor) return;
      const rect = contained ? canvas.getBoundingClientRect() : null;
      const baseX = rect ? e.clientX - rect.left : e.clientX;
      const baseY = rect ? e.clientY - rect.top : e.clientY;
      if (contained && (baseX < 0 || baseY < 0 || baseX > width || baseY > height)) return;

      for (let i = 0; i < spec.burstCount; i++) {
        const angle = (Math.PI * 2 * i) / spec.burstCount + (Math.random() - 0.5) * 0.18;
        const speed = 1.1 + Math.random() * 2.2;
        pushDynamic({
          x: baseX,
          y: baseY,
          prevX: baseX,
          prevY: baseY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (festivalKey === "DIWALI" ? 0.35 : 0.1),
          size:
            spec.burstKind === "watercolor"
              ? 16 + Math.random() * 14
              : 4 + Math.random() * 4,
          alpha: 0.8,
          maxAlpha: spec.burstKind === "watercolor" ? 0.22 : 0.8,
          life: 0,
          maxLife: 38 + Math.random() * 22,
          color: pick(spec.burstColors),
          kind: spec.burstKind,
          rotation: angle,
          spin: (Math.random() - 0.5) * 0.08,
        });
      }
    };

    let rafId = 0;
    const render = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.prevX = p.x;
        p.prevY = p.y;
        p.life += 1;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.spin;

        if (!p.ambient) {
          p.vy += spec.gravity;
          p.vx *= 0.98;
          if (p.kind === "watercolor") p.size += 0.35;
          p.alpha = p.maxAlpha * Math.max(0, 1 - p.life / p.maxLife);
        } else {
          // Graceful fade-in for ambient elegance
          const fadeIn = Math.min(1, p.life / 40);
          p.alpha = p.maxAlpha * fadeIn;
          p.vx += Math.sin(p.life * 0.025) * 0.008;
          p.vx = Math.max(-0.7, Math.min(0.7, p.vx));

          if (p.y > height + 26 || p.y < -26 || p.x < -30 || p.x > width + 30) {
            particles[i] = spawnAmbient(false);
            continue;
          }
        }

        if (!p.ambient && p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.strokeStyle = p.color;
        ctx.fillStyle = p.color;

        switch (p.kind) {
          case "goldStreak": {
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 6;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(p.prevX - p.vx * 2.5, p.prevY - p.vy * 2.5);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1.15, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          case "snowCrystal": {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.shadowColor = "rgba(20, 20, 19, 0.16)";
            ctx.shadowBlur = 2;
            drawSnowCrystal(ctx, p.size);
            break;
          }
          case "filigreeStar": {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 5;
            drawFiligreeStar(ctx, p.size);
            break;
          }
          case "watercolor": {
            const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
            grad.addColorStop(0, p.color);
            grad.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          case "zariFilament":
          case "khadiThread": {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(-p.size * 1.6, 0);
            ctx.lineTo(p.size * 1.6, 0);
            ctx.stroke();
            break;
          }
          case "silkWave": {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(-p.size * 1.6, 0);
            ctx.quadraticCurveTo(0, -p.size * 0.7, p.size * 1.6, 0);
            ctx.stroke();
            break;
          }
          case "mirrorFacet":
          case "kolamDiamond": {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, -p.size);
            ctx.lineTo(p.size * 0.7, 0);
            ctx.lineTo(0, p.size);
            ctx.lineTo(-p.size * 0.7, 0);
            ctx.closePath();
            ctx.stroke();
            break;
          }
          case "champagnePearl":
          case "sunMote": {
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = p.alpha * 0.45;
            ctx.fill();
            break;
          }
          case "lineHeart": {
            ctx.translate(p.x, p.y);
            drawLineHeart(ctx, p.size * 0.85);
            break;
          }
          case "silkLeaf": {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size * 1.25, p.size * 0.45, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = p.alpha * 0.35;
            ctx.fill();
            break;
          }
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    window.addEventListener("resize", resize);
    if (allowCursor) {
      window.addEventListener("mousemove", handleMouseMove, { passive: true });
      window.addEventListener("click", handleClick, { passive: true });
    }
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      if (allowCursor) {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("click", handleClick);
      }
    };
  }, [festivalKey, enabled, ambientEnabled, cursorEnabled, contained]);

  if (!enabled || (!ambientEnabled && !cursorEnabled) || festivalKey === "NONE") return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={
        contained
          ? "pointer-events-none absolute inset-0 z-20"
          : "pointer-events-none fixed inset-0 z-50"
      }
    />
  );
}
