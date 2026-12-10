'use client';

import React, { useEffect, useRef, useState } from 'react';

const VERTEX = `
attribute vec2 uv;
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAGMENT = `
precision highp float;
uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform float uIsDark;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = uTime * 0.14;
  float n1 = noise(p * 2.1 + vec2(t, -t * 0.6));
  float n2 = noise(p * 3.4 - vec2(t * 0.7, t * 0.4));

  vec2 mouseOffset = (uMouse - 0.5) * 0.25;
  float aurora1 = smoothstep(0.15, 0.85, sin(p.x * 2.4 + n1 * 2.5 + t + mouseOffset.x) * 0.5 + 0.5);
  float aurora2 = smoothstep(0.2, 0.9, cos(p.y * 2.2 - n2 * 2.2 - t * 0.8 + mouseOffset.y) * 0.5 + 0.5);

  if (uIsDark < 0.5) {
    // Crisp Cloud Ice #F4F7FB with serene sky-blue daylight aura
    vec3 cloudIce = vec3(0.957, 0.969, 0.984);
    vec3 skyMist = vec3(0.840, 0.905, 0.992);
    vec3 softIndigo = vec3(0.895, 0.915, 0.995);
    vec3 color = cloudIce;
    color = mix(color, skyMist, aurora1 * 0.22 * smoothstep(1.3, 0.0, length(p - vec2(0.25, 0.35))));
    color = mix(color, softIndigo, aurora2 * 0.14 * smoothstep(1.2, 0.0, length(p - vec2(-0.3, -0.2))));
    gl_FragColor = vec4(color, 1.0);
    return;
  }

  // Obsidian base #07060C
  vec3 obsidian = vec3(0.027, 0.024, 0.047);
  vec3 violet = vec3(0.486, 0.361, 1.0);
  vec3 magenta = vec3(0.851, 0.275, 0.937);
  vec3 gold = vec3(0.91, 0.761, 0.478);

  vec3 color = obsidian;
  color += violet * aurora1 * 0.11 * smoothstep(1.2, 0.0, length(p - vec2(-0.35, 0.25)));
  color += magenta * aurora2 * 0.07 * smoothstep(1.1, 0.0, length(p - vec2(0.4, -0.2)));

  float coneX = abs(uv.x - (0.5 + mouseOffset.x * 0.35));
  float coneWidth = mix(0.06, 0.48, 1.0 - uv.y);
  float beam = smoothstep(coneWidth, coneWidth * 0.15, coneX) * smoothstep(0.05, 0.98, uv.y);
  color += gold * beam * 0.085;

  float dust = smoothstep(0.96, 1.0, noise(uv * vec2(45.0, 28.0) + vec2(t * 1.4, -t * 2.1)));
  color += gold * dust * beam * 0.22;

  gl_FragColor = vec4(color, 1.0);
}
`;

export function WebGLAuroraBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(true);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    syncTheme();
    const obs = new MutationObserver(syncTheme);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isLowEnd =
      window.innerWidth < 768 ||
      (typeof navigator.hardwareConcurrency === 'number' &&
        navigator.hardwareConcurrency <= 2);

    if (reduced || isLowEnd) {
      setFallback(true);
      return;
    }

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    const timer = setTimeout(async () => {
      if (cancelled) return;
      setFallback(false);
      await new Promise((r) => requestAnimationFrame(() => r(undefined)));
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;

      const { Mesh, Program, Renderer, Triangle } = await import('ogl');
      if (cancelled) return;

      let renderer: InstanceType<typeof Renderer> | null = null;
      try {
        renderer = new Renderer({
          canvas,
          alpha: false,
          antialias: false,
          dpr: Math.min(window.devicePixelRatio || 1, 1.5),
        });
      } catch {
        setFallback(true);
        return;
      }

      const gl = renderer.gl;
      const geometry = new Triangle(gl);
      const mouse = new Float32Array([0.5, 0.5]);

      const program = new Program(gl, {
        vertex: VERTEX,
        fragment: FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uResolution: { value: [window.innerWidth, window.innerHeight] },
          uMouse: { value: mouse },
          uIsDark: {
            value: document.documentElement.classList.contains('dark') ? 1.0 : 0.0,
          },
        },
      });
      const mesh = new Mesh(gl, { geometry, program });

      const resize = () => {
        if (!renderer) return;
        renderer.setSize(window.innerWidth, window.innerHeight);
        program.uniforms.uResolution.value = [window.innerWidth, window.innerHeight];
      };
      resize();

      const onPointerMove = (e: PointerEvent) => {
        mouse[0] = e.clientX / Math.max(window.innerWidth, 1);
        mouse[1] = 1 - e.clientY / Math.max(window.innerHeight, 1);
      };

      const themeObserver = new MutationObserver(() => {
        program.uniforms.uIsDark.value = document.documentElement.classList.contains('dark')
          ? 1.0
          : 0.0;
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });

      let rafId = 0;
      let paused = document.hidden;
      const start = performance.now();

      const loop = (now: number) => {
        if (!paused && renderer) {
          program.uniforms.uTime.value = (now - start) * 0.001;
          renderer.render({ scene: mesh });
        }
        rafId = requestAnimationFrame(loop);
      };

      const onVisibility = () => {
        paused = document.hidden;
      };

      window.addEventListener('resize', resize, { passive: true });
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      document.addEventListener('visibilitychange', onVisibility);
      rafId = requestAnimationFrame(loop);

      cleanup = () => {
        cancelAnimationFrame(rafId);
        themeObserver.disconnect();
        window.removeEventListener('resize', resize);
        window.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      cleanup?.();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas transition-colors duration-300"
    >
      {fallback ? (
        <div
          className="absolute inset-0"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse 65% 45% at 50% 0%, rgba(232, 194, 122, 0.11), transparent 70%), radial-gradient(circle at 20% 25%, rgba(124, 92, 255, 0.14), transparent 55%), radial-gradient(circle at 80% 80%, rgba(217, 70, 239, 0.09), transparent 55%)'
              : 'radial-gradient(ellipse 65% 45% at 50% 0%, rgba(212, 168, 83, 0.11), transparent 70%), radial-gradient(circle at 80% 20%, rgba(91, 61, 245, 0.05), transparent 55%)',
          }}
        />
      ) : (
        <canvas ref={canvasRef} className="h-full w-full" />
      )}
      <div className="film-grain absolute inset-0 opacity-35" />
    </div>
  );
}
