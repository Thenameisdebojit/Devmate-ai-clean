"use client";

import { useEffect, useRef, useCallback, useState } from "react";

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  thickness: number;
  rotation: number;
  rotationSpeed: number;
  opacity: number;
  baseOpacity: number;
  color: string;
  drift: number;
  phase: number;
}

interface AccentParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  thickness: number;
  rotation: number;
  rotationSpeed: number;
  life: number;
  maxLife: number;
  color: string;
}

interface CursorParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  thickness: number;
  rotation: number;
  rotationSpeed: number;
  life: number;
  maxLife: number;
  color: string;
}

const AMBIENT_COLORS = [
  "rgba(148,163,184,0.35)",
  "rgba(148,163,184,0.25)",
  "rgba(100,116,139,0.3)",
  "rgba(71,85,105,0.35)",
  "rgba(203,213,225,0.2)",
];

const ACCENT_COLORS = [
  "rgba(239,68,68,0.8)",
  "rgba(249,115,22,0.8)",
  "rgba(234,179,8,0.7)",
  "rgba(139,92,246,0.8)",
  "rgba(168,85,247,0.8)",
  "rgba(59,130,246,0.8)",
  "rgba(6,182,212,0.7)",
  "rgba(236,72,153,0.7)",
];

const CURSOR_COLORS = [
  "rgba(59,130,246,0.9)",
  "rgba(139,92,246,0.9)",
  "rgba(6,182,212,0.85)",
  "rgba(168,85,247,0.85)",
  "rgba(239,68,68,0.8)",
  "rgba(249,115,22,0.8)",
];

const AMBIENT_COUNT = 200;
const ACCENT_COUNT = 40;
const MAX_CURSOR_PARTICLES = 80;

export default function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const mountedRef = useRef(true);
  const ambientRef = useRef<AmbientParticle[]>([]);
  const accentRef = useRef<AccentParticle[]>([]);
  const cursorRef = useRef<CursorParticle[]>([]);
  const mouseRef = useRef({ x: -1000, y: -1000, active: false, vx: 0, vy: 0 });
  const prevMouseRef = useRef({ x: -1000, y: -1000 });
  const timeRef = useRef(0);
  const [isMobile, setIsMobile] = useState(false);

  const createAmbientParticle = useCallback((w: number, h: number): AmbientParticle => {
    const baseOpacity = 0.15 + Math.random() * 0.35;
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.25 - 0.1,
      length: 3 + Math.random() * 5,
      thickness: 1 + Math.random() * 1,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.015,
      opacity: baseOpacity,
      baseOpacity,
      color: AMBIENT_COLORS[Math.floor(Math.random() * AMBIENT_COLORS.length)],
      drift: 0.2 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    };
  }, []);

  const createAccentParticle = useCallback((w: number, h: number): AccentParticle => {
    const cx = w / 2;
    const cy = h * 0.35;
    const spreadX = w * 0.35;
    const spreadY = h * 0.3;
    return {
      x: cx + (Math.random() - 0.5) * spreadX * 2,
      y: cy + (Math.random() - 0.5) * spreadY * 2,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.4 - 0.15,
      length: 4 + Math.random() * 4,
      thickness: 1 + Math.random() * 1.2,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.02,
      life: 0,
      maxLife: 150 + Math.random() * 200,
      color: ACCENT_COLORS[Math.floor(Math.random() * ACCENT_COLORS.length)],
    };
  }, []);

  const initParticles = useCallback((w: number, h: number) => {
    ambientRef.current = [];
    accentRef.current = [];
    cursorRef.current = [];

    const mobileCount = Math.floor(AMBIENT_COUNT * 0.3);
    const mobileAccent = Math.floor(ACCENT_COUNT * 0.3);
    const aCount = isMobile ? mobileCount : AMBIENT_COUNT;
    const acCount = isMobile ? mobileAccent : ACCENT_COUNT;

    for (let i = 0; i < aCount; i++) {
      ambientRef.current.push(createAmbientParticle(w, h));
    }
    for (let i = 0; i < acCount; i++) {
      accentRef.current.push(createAccentParticle(w, h));
    }
  }, [isMobile, createAmbientParticle, createAccentParticle]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    mountedRef.current = true;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let dpr = window.devicePixelRatio || 1;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      if (!mountedRef.current) return;
      dpr = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initParticles(width, height);
    };

    resize();
    window.addEventListener("resize", resize);

    const handleMouseMove = (e: MouseEvent) => {
      const prev = prevMouseRef.current;
      mouseRef.current.vx = e.clientX - prev.x;
      mouseRef.current.vy = e.clientY - prev.y;
      prev.x = prev.x === -1000 ? e.clientX : prev.x;
      prev.y = prev.y === -1000 ? e.clientY : prev.y;
      mouseRef.current.x = e.clientX;
      mouseRef.current.y = e.clientY;
      mouseRef.current.active = true;
      prevMouseRef.current.x = e.clientX;
      prevMouseRef.current.y = e.clientY;
    };

    const handleMouseLeave = () => {
      mouseRef.current.active = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch) {
        mouseRef.current.x = touch.clientX;
        mouseRef.current.y = touch.clientY;
        mouseRef.current.active = true;
      }
    };

    const handleTouchEnd = () => {
      mouseRef.current.active = false;
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseleave", handleMouseLeave);
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd);

    const spawnCursorParticle = (mx: number, my: number, mvx: number, mvy: number) => {
      if (cursorRef.current.length >= MAX_CURSOR_PARTICLES) return;
      const speed = Math.sqrt(mvx * mvx + mvy * mvy);
      const angle = Math.atan2(mvy, mvx) + (Math.random() - 0.5) * 1.2;
      const spread = 0.5 + speed * 0.08;
      cursorRef.current.push({
        x: mx + (Math.random() - 0.5) * 8,
        y: my + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * spread + (Math.random() - 0.5) * 0.5,
        vy: Math.sin(angle) * spread - 0.3,
        length: 3 + Math.random() * 4,
        thickness: 1 + Math.random() * 0.8,
        rotation: angle,
        rotationSpeed: (Math.random() - 0.5) * 0.1,
        life: 0,
        maxLife: 30 + Math.random() * 40,
        color: CURSOR_COLORS[Math.floor(Math.random() * CURSOR_COLORS.length)],
      });
    };

    const drawDash = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      rotation: number,
      length: number,
      thickness: number,
      color: string,
      opacity: number
    ) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-length / 2, 0);
      ctx.lineTo(length / 2, 0);
      ctx.stroke();
      ctx.restore();
    };

    const animate = () => {
      if (!mountedRef.current) return;

      timeRef.current++;
      ctx.clearRect(0, 0, width, height);

      const t = timeRef.current;
      const ambient = ambientRef.current;
      const accent = accentRef.current;
      const cursor = cursorRef.current;
      const mouse = mouseRef.current;

      for (let i = 0; i < ambient.length; i++) {
        const p = ambient[i];

        const driftX = Math.sin(t * 0.008 + p.phase) * p.drift * 0.15;
        const driftY = Math.cos(t * 0.006 + p.phase * 1.3) * p.drift * 0.08;

        p.x += p.vx + driftX;
        p.y += p.vy + driftY;
        p.rotation += p.rotationSpeed;

        const pulse = Math.sin(t * 0.015 + p.phase) * 0.15;
        p.opacity = p.baseOpacity + pulse;

        if (p.x < -20) p.x = width + 20;
        if (p.x > width + 20) p.x = -20;
        if (p.y < -20) p.y = height + 20;
        if (p.y > height + 20) p.y = -20;

        if (mouse.active) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            const force = (1 - dist / 120) * 0.02;
            p.vx += dx * force;
            p.vy += dy * force;
          }
        }

        p.vx *= 0.995;
        p.vy *= 0.995;

        drawDash(ctx, p.x, p.y, p.rotation, p.length, p.thickness, p.color, p.opacity);
      }

      for (let i = accent.length - 1; i >= 0; i--) {
        const p = accent[i];

        const driftX = Math.sin(t * 0.01 + i) * 0.2;
        const driftY = Math.cos(t * 0.008 + i * 0.7) * 0.15;

        p.x += p.vx + driftX;
        p.y += p.vy + driftY;
        p.rotation += p.rotationSpeed;
        p.life++;

        const lifeRatio = p.life / p.maxLife;
        let fadeOpacity = 1;
        if (lifeRatio < 0.15) {
          fadeOpacity = lifeRatio / 0.15;
        } else if (lifeRatio > 0.7) {
          fadeOpacity = (1 - lifeRatio) / 0.3;
        }

        if (p.life >= p.maxLife) {
          accent[i] = createAccentParticle(width, height);
          continue;
        }

        if (p.x < -30) p.x = width + 30;
        if (p.x > width + 30) p.x = -30;
        if (p.y < -30) p.y = height + 30;
        if (p.y > height + 30) p.y = -30;

        p.vx *= 0.998;
        p.vy *= 0.998;

        drawDash(ctx, p.x, p.y, p.rotation, p.length, p.thickness, p.color, fadeOpacity * 0.7);
      }

      if (mouse.active && !isMobile) {
        const speed = Math.sqrt(mouse.vx * mouse.vx + mouse.vy * mouse.vy);
        const count = Math.min(3, Math.max(1, Math.floor(speed / 12)));
        for (let j = 0; j < count; j++) {
          spawnCursorParticle(mouse.x, mouse.y, mouse.vx, mouse.vy);
        }
        mouse.vx *= 0.5;
        mouse.vy *= 0.5;
      }

      for (let i = cursor.length - 1; i >= 0; i--) {
        const p = cursor[i];

        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.015;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.rotation += p.rotationSpeed;
        p.life++;

        const lifeRatio = p.life / p.maxLife;
        const fadeOpacity = 1 - lifeRatio;

        if (p.life >= p.maxLife) {
          cursor.splice(i, 1);
          continue;
        }

        drawDash(ctx, p.x, p.y, p.rotation, p.length, p.thickness, p.color, fadeOpacity * 0.85);
      }

      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      mountedRef.current = false;
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseleave", handleMouseLeave);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isMobile, initParticles, createAccentParticle]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768 || "ontouchstart" in window);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-0 pointer-events-none"
      aria-hidden="true"
    />
  );
}
