"use client";

import * as THREE from "three";

interface BenchTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

interface EarthTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

let cachedBench: BenchTextureSet | null = null;
let cachedBrushedBump: THREE.CanvasTexture | null = null;
let cachedKnurlBump: THREE.CanvasTexture | null = null;
let cachedEarth: EarthTextureSet | null = null;
let cachedSolar: THREE.CanvasTexture | null = null;
let cachedContour: THREE.CanvasTexture | null = null;

function makeCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function toTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Machined anodized dark optical breadboard with M6 tapped mounting holes & brushed hairline grain. */
export function getOpticalBreadboardTextures(): BenchTextureSet | null {
  if (cachedBench) return cachedBench;
  const size = 256;
  const colorCanvas = makeCanvas(size, size);
  const bumpCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);
  if (!colorCanvas || !bumpCanvas || !roughCanvas) return null;

  const cCtx = colorCanvas.getContext("2d");
  const bCtx = bumpCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");
  if (!cCtx || !bCtx || !rCtx) return null;

  // Base dark slate anodized aluminum
  cCtx.fillStyle = "#161B24";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#888888";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#7A7A7A";
  rCtx.fillRect(0, 0, size, size);

  // Subtle horizontal brushed machining streaks
  for (let y = 0; y < size; y += 2) {
    const shade = 20 + ((y * 37) % 10);
    cCtx.fillStyle = `rgba(${shade + 12}, ${shade + 18}, ${shade + 28}, 0.25)`;
    cCtx.fillRect(0, y, size, 1);
    const bVal = 128 + ((y * 19) % 16);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, 1);
  }

  // Fine precision millimeter border hairlines
  cCtx.strokeStyle = "rgba(100, 116, 139, 0.22)";
  cCtx.lineWidth = 1;
  cCtx.strokeRect(0.5, 0.5, size - 1, size - 1);

  // 4x4 grid of chamfered M6 optical bench holes
  const spacing = size / 4;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const cx = gx * spacing + spacing / 2;
      const cy = gy * spacing + spacing / 2;

      // Chamfer highlight ring
      cCtx.beginPath();
      cCtx.arc(cx, cy, 8, 0, Math.PI * 2);
      cCtx.fillStyle = "#2A3342";
      cCtx.fill();

      // Countersunk dark hole
      cCtx.beginPath();
      cCtx.arc(cx, cy, 5.2, 0, Math.PI * 2);
      cCtx.fillStyle = "#080A0E";
      cCtx.fill();

      // Bump depression
      const grad = bCtx.createRadialGradient(cx, cy, 1, cx, cy, 8.5);
      grad.addColorStop(0, "#101010");
      grad.addColorStop(0.65, "#282828");
      grad.addColorStop(0.85, "#E0E0E0");
      grad.addColorStop(1, "#888888");
      bCtx.beginPath();
      bCtx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      bCtx.fillStyle = grad;
      bCtx.fill();

      // Higher roughness inside hole, shinier chamfer
      rCtx.beginPath();
      rCtx.arc(cx, cy, 8, 0, Math.PI * 2);
      rCtx.fillStyle = "#484848";
      rCtx.fill();
      rCtx.beginPath();
      rCtx.arc(cx, cy, 5.2, 0, Math.PI * 2);
      rCtx.fillStyle = "#E5E5E5";
      rCtx.fill();
    }
  }

  cachedBench = {
    map: toTexture(colorCanvas, 6, 4, true),
    bumpMap: toTexture(bumpCanvas, 6, 4, false),
    roughnessMap: toTexture(roughCanvas, 6, 4, false),
  };
  return cachedBench;
}

/** Anisotropic brushed stainless steel / aluminum bump map. */
export function getBrushedMetalBumpTexture(): THREE.CanvasTexture | null {
  if (cachedBrushedBump) return cachedBrushedBump;
  const canvas = makeCanvas(256, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const band = Math.round(128 + 36 * Math.sin(y * 0.73) * Math.cos(y * 0.19));
    ctx.fillStyle = `rgb(${band},${band},${band})`;
    ctx.fillRect(0, y, 256, 1);
  }
  cachedBrushedBump = toTexture(canvas, 2, 2, false);
  return cachedBrushedBump;
}

/** Diamond-knurled surface bump map for brass terminals and micrometer collars. */
export function getKnurledBumpTexture(): THREE.CanvasTexture | null {
  if (cachedKnurlBump) return cachedKnurlBump;
  const canvas = makeCanvas(128, 128);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#505050";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#DCDCDC";
  ctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 10) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  cachedKnurlBump = toTexture(canvas, 3, 2, false);
  return cachedKnurlBump;
}

/** Equirectangular Earth texture with deep specular oceans, continents, clouds, and relief bump. */
export function getEarthTextures(): EarthTextureSet | null {
  if (cachedEarth) return cachedEarth;
  const w = 512;
  const h = 256;
  const colorCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);
  const roughCanvas = makeCanvas(w, h);
  if (!colorCanvas || !bumpCanvas || !roughCanvas) return null;

  const cCtx = colorCanvas.getContext("2d");
  const bCtx = bumpCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");
  if (!cCtx || !bCtx || !rCtx) return null;

  const cImg = cCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const lat = (y / h - 0.5) * Math.PI;
    const polar = Math.abs(lat) / (Math.PI / 2);
    for (let x = 0; x < w; x++) {
      const lon = (x / w) * Math.PI * 2;
      const idx = (y * w + x) * 4;

      // Multi-harmonic spherical pseudo-continents
      const n1 = Math.sin(lon * 2.1 + 0.5) * Math.cos(lat * 2.2 - 0.2);
      const n2 = 0.55 * Math.sin(lon * 4.3 - 1.1) * Math.cos(lat * 3.7 + 0.6);
      const n3 = 0.28 * Math.sin(lon * 9.0 + lat * 6.5);
      const elev = n1 + n2 + n3;

      const cloud =
        Math.sin(lon * 5.2 + lat * 2.1) * Math.cos(lon * 2.8 - lat * 4.9);

      let r = 12;
      let g = 52;
      let b = 128;
      let bumpVal = 40;
      let roughVal = 55; // Smooth glossy ocean

      if (polar > 0.86 - elev * 0.08) {
        // Polar ice cap
        r = 232;
        g = 242;
        b = 250;
        bumpVal = 175;
        roughVal = 200;
      } else if (elev > 0.16) {
        // Continental landmass
        const high = Math.min(1, (elev - 0.16) / 1.1);
        r = Math.round(38 + high * 112);
        g = Math.round(98 + high * 42);
        b = Math.round(48 + high * 32);
        bumpVal = Math.round(135 + high * 110);
        roughVal = 210; // Matte land
      } else {
        // Ocean bathymetry shading
        const shallow = Math.max(0, (elev + 0.25) / 0.41);
        r = Math.round(10 + shallow * 16);
        g = Math.round(44 + shallow * 62);
        b = Math.round(115 + shallow * 72);
      }

      // Soft translucent cloud streaks
      if (cloud > 0.42 && polar < 0.88) {
        const alpha = Math.min(0.75, (cloud - 0.42) * 1.6);
        r = Math.round(r * (1 - alpha) + 240 * alpha);
        g = Math.round(g * (1 - alpha) + 247 * alpha);
        b = Math.round(b * (1 - alpha) + 255 * alpha);
        roughVal = Math.round(roughVal * (1 - alpha) + 225 * alpha);
      }

      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  cachedEarth = {
    map: toTexture(colorCanvas, 1, 1, true),
    bumpMap: toTexture(bumpCanvas, 1, 1, false),
    roughnessMap: toTexture(roughCanvas, 1, 1, false),
  };
  return cachedEarth;
}

/** Silicon photovoltaic solar wing texture for orbiting satellites. */
export function getSolarArrayTexture(): THREE.CanvasTexture | null {
  if (cachedSolar) return cachedSolar;
  const size = 256;
  const canvas = makeCanvas(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#0F2557";
  ctx.fillRect(0, 0, size, size);

  const cols = 6;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = "#173A8A";
      ctx.fillRect(c * cw + 3, r * ch + 3, cw - 6, ch - 6);
      ctx.strokeStyle = "#93C5FD";
      ctx.lineWidth = 1;
      ctx.strokeRect(c * cw + 3, r * ch + 3, cw - 6, ch - 6);
      // Thin collector finger lines
      ctx.strokeStyle = "rgba(191, 219, 254, 0.35)";
      ctx.beginPath();
      ctx.moveTo(c * cw + cw * 0.5, r * ch + 3);
      ctx.lineTo(c * cw + cw * 0.5, (r + 1) * ch - 3);
      ctx.stroke();
    }
  }

  cachedSolar = toTexture(canvas, 1, 1, true);
  return cachedSolar;
}

/** Topographical glowing contour grid for activation energy / dielectric layers. */
export function getEnergyContourTexture(): THREE.CanvasTexture | null {
  if (cachedContour) return cachedContour;
  const size = 256;
  const canvas = makeCanvas(size, size);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#0B2428";
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(45, 212, 191, 0.38)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(168, 85, 247, 0.4)";
  for (let r = 24; r < 140; r += 26) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  cachedContour = toTexture(canvas, 1, 1, true);
  return cachedContour;
}

/** Computes blackbody tungsten/nichrome glow hex & intensity from thermal wattage. */
export function computeBlackbodyHeat(watts: number): {
  color: string;
  emissive: string;
  intensity: number;
} {
  const norm = Math.max(0, Math.min(1, watts / 140));
  if (norm < 0.18) {
    return { color: "#A16207", emissive: "#78350F", intensity: 0.22 };
  }
  if (norm < 0.45) {
    return {
      color: "#D97706",
      emissive: "#EA580C",
      intensity: 0.6 + norm * 1.4,
    };
  }
  if (norm < 0.78) {
    return {
      color: "#F59E0B",
      emissive: "#F97316",
      intensity: 1.2 + norm * 1.8,
    };
  }
  return {
    color: "#FDE047",
    emissive: "#FACC15",
    intensity: 2.2 + norm * 2.0,
  };
}
