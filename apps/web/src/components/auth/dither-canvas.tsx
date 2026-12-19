"use client";

import { useReducedMotionPref } from "@brandloop/ui";
import { useTheme } from "next-themes";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { NO_SHIP, SHIP, cellSize, ditherColors, ditherSpeed, layout, pose, printRow, readShip, type Scene } from "./dither";

const subscribeVisibility = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};

/** The picture is redrawn this often. A printed picture that moves in steps reads as print; it also costs little. */
const FRAME_MS = 1000 / 14;

/** The sheet carries its headline from this width up (auth-art.tsx): the ship then leaves the top of the sheet clear. */
const HEADLINE = "(min-width: 1024px)";

/** "#RRGGBB" as one opaque pixel of an ImageData seen through a Uint32Array. */
function pixel(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
}

/**
 * The ship at anchor, printed in dots (the rules, and the water's physics, are in dither.ts). Loaded only on the
 * client (see auth-shader.tsx). One small canvas, a cell of the picture to a pixel, shown enlarged with hard edges;
 * each dot covers a whole number of the screen's own pixels, so the pattern never beats against them. The ship and
 * the sea are redrawn a few times a second, the empty sky never. Under reduced motion or in a hidden tab nothing is
 * redrawn at all.
 */
export default function DitherCanvas() {
  const { resolvedTheme } = useTheme();
  const reducedMotion = useReducedMotionPref();
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => false);
  const speed = ditherSpeed({ reducedMotion, hidden });
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Scene seconds. Kept through pauses and a change of theme, so the sea goes on from where it was.
  const clock = useRef(0);

  useEffect(() => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!frame || !canvas || !ctx) return;
    const colors = ditherColors(resolvedTheme);
    // The colour of each mark a cell can be printed as (dither.ts: paper, ink, lamp).
    const night = colors.lamp !== null;
    const palette = [pixel(colors.back), pixel(colors.ink), pixel(colors.lamp ?? colors.ink)];

    let scene: Scene | null = null;
    let image: ImageData | null = null;
    let cells: Uint32Array | null = null;
    let marks: Uint8Array | null = null;
    let picture: HTMLImageElement | null = null;
    // The ship at the size it is drawn, and how it stood when its part of the sky was last drawn.
    let ship = NO_SHIP;
    let stood = NaN;
    let request = 0;
    let last = 0;

    const sample = () => {
      if (!picture || !scene) return;
      const { width, height } = scene.ship;
      const sheet = document.createElement("canvas");
      sheet.width = width;
      sheet.height = height;
      const pen = sheet.getContext("2d", { willReadFrequently: true });
      if (!pen) return;
      pen.imageSmoothingQuality = "high";
      pen.drawImage(picture, 0, 0, width, height);
      ship = readShip(pen.getImageData(0, 0, width, height).data, width, height);
      stood = NaN;
    };

    const paint = () => {
      if (!scene || !image || !cells || !marks) return;
      const t = clock.current;
      const { width, height, horizon, ship: at } = scene;
      // In the sky only the ship can carry ink, and it moves by a cell or two: its frame and a margin are redrawn,
      // and only when the ship has moved. The sea is redrawn every time.
      const [left, right] = [Math.max(0, at.x - 4), Math.min(width, at.x + at.width + 4)];
      const stands = pose(t);
      const first = stands === stood ? horizon : Math.max(0, at.y - 4);
      stood = stands;
      for (let y = first; y < height; y++) {
        const [from, to] = y < horizon ? [left, right] : [0, width];
        printRow(y, from, to, t, scene, ship, night, marks);
        for (let x = from, i = y * width + from; x < to; x++, i++) cells[i] = palette[marks[x]!]!;
      }
      ctx.putImageData(image, 0, 0);
    };

    const measure = () => {
      const box = frame.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      // A dot is a whole number of the screen's pixels.
      const cell = Math.max(1, Math.round(cellSize(box.width, box.height) * ratio)) / ratio;
      const width = Math.max(1, Math.ceil(box.width / cell));
      const height = Math.max(1, Math.ceil(box.height / cell));
      const headline = window.matchMedia(HEADLINE).matches;
      const next = layout(width, height, SHIP.aspect, headline);
      if (scene && scene.width === width && scene.height === height && scene.waterline === next.waterline) return;
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width * cell}px`;
      canvas.style.height = `${height * cell}px`;
      scene = next;
      image = ctx.createImageData(width, height);
      cells = new Uint32Array(image.data.buffer);
      cells.fill(palette[0]!);
      marks = new Uint8Array(width);
      stood = NaN;
      sample();
      paint();
    };

    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      // After a long gap the sea goes on from where it was; it does not jump.
      clock.current += Math.min(0.25, (now - last) / 1000) * speed;
      last = now;
      paint();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    measure();
    const loading = new Image();
    loading.onload = () => {
      picture = loading;
      sample();
      paint();
    };
    loading.src = SHIP.src;
    if (speed > 0) request = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      loading.onload = null;
    };
  }, [resolvedTheme, speed]);

  return (
    <div ref={frameRef} data-shader="dithering" data-motion={speed === 0 ? "paused" : "running"} className="absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="absolute bottom-0 left-0" style={{ imageRendering: "pixelated" }} />
    </div>
  );
}
