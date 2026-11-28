import * as THREE from 'three';
import { fbm2D, mulberry32 } from './noise';

export interface ProceduralTextureSet {
  woodPast: THREE.CanvasTexture;
  woodPresent: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  brickPast: THREE.CanvasTexture;
  brickPresent: THREE.CanvasTexture;
  brickNormal: THREE.CanvasTexture;
  concreteModern: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  glassFacadeModern: THREE.CanvasTexture;
  storefront: THREE.CanvasTexture;
  lighthousePast: THREE.CanvasTexture;
  lighthousePresent: THREE.CanvasTexture;
  roofSlate: THREE.CanvasTexture;
  corrugatedMetal: THREE.CanvasTexture;
  terrainGrass: THREE.CanvasTexture;
  terrainNormal: THREE.DataTexture;
  cobble: THREE.CanvasTexture;
  cobbleNormal: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  foliageLeaf: THREE.CanvasTexture;
  foliageNormal: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  tireNormal: THREE.CanvasTexture;
  carGrille: THREE.CanvasTexture;
  carGrilleNormal: THREE.CanvasTexture;
  headlightLens: THREE.CanvasTexture;
  taillightLens: THREE.CanvasTexture;
  licensePlate: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  smokeParticle: THREE.CanvasTexture;
  persianTile: THREE.CanvasTexture;
  qajarGateTile: THREE.CanvasTexture;
  travertineCream: THREE.CanvasTexture;
  travertineNormal: THREE.CanvasTexture;
  travertineSilver: THREE.CanvasTexture;
  qazvinBrickFacade: THREE.CanvasTexture;
  qazvinCommercialFacade: THREE.CanvasTexture;
  kanturRedBrick: THREE.CanvasTexture;
  chenarBark: THREE.CanvasTexture;
  chenarBarkNormal: THREE.CanvasTexture;
  travertineCreamPure: THREE.CanvasTexture;
  travertineSilverPure: THREE.CanvasTexture;
  kilnBrickPure: THREE.CanvasTexture;
  bitumenRoof: THREE.CanvasTexture;
  curbstonePainted: THREE.CanvasTexture;
  archGlassDepth: THREE.CanvasTexture;
  chenarLeafAtlas: THREE.CanvasTexture;
  chenarLeafNormal: THREE.CanvasTexture;
  grassBladeAtlas: THREE.CanvasTexture;
  dispose: () => void;
}

function configureColorTex(tex: THREE.CanvasTexture, repeatX: number, repeatY: number, maxAniso: number) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function configureLinearTex(tex: THREE.CanvasTexture, repeatX: number, repeatY: number, maxAniso: number) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalTex(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      const nx = (hL - hR) * strength;
      const ny = (hU - hD) * strength;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      dst.data[idx] = Math.floor(((nx / len) * 0.5 + 0.5) * 255);
      dst.data[idx + 1] = Math.floor(((ny / len) * 0.5 + 0.5) * 255);
      dst.data[idx + 2] = Math.floor(((nz / len) * 0.5 + 0.5) * 255);
      dst.data[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);
  return configureLinearTex(new THREE.CanvasTexture(outCanvas), repeatX, repeatY, maxAniso);
}

function makeWoodMaps(weathered: boolean, maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rand = mulberry32(weathered ? 771 : 331);
  ctx.fillStyle = weathered ? '#514b43' : '#7b5231';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#888888';
  hCtx.fillRect(0, 0, size, size);

  const plankCount = 10;
  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const shade = (rand() - 0.5) * 24;
    const baseR = (weathered ? 92 : 132) + shade;
    const baseG = (weathered ? 86 : 88) + shade * 0.8;
    const baseB = (weathered ? 79 : 54) + shade * 0.6;
    ctx.fillStyle = `rgb(${baseR | 0},${baseG | 0},${baseB | 0})`;
    ctx.fillRect(0, y0 + 2, size, plankH - 4);

    const hVal = 140 + (rand() - 0.5) * 40;
    hCtx.fillStyle = `rgb(${hVal | 0},${hVal | 0},${hVal | 0})`;
    hCtx.fillRect(0, y0 + 2, size, plankH - 4);

    for (let g = 0; g < 26; g++) {
      const gy = y0 + 4 + rand() * (plankH - 8);
      ctx.strokeStyle = weathered ? 'rgba(32,30,28,0.22)' : 'rgba(58,34,16,0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.33, gy + (rand() - 0.5) * 6, size * 0.66, gy + (rand() - 0.5) * 6, size, gy);
      ctx.stroke();

      hCtx.strokeStyle = 'rgba(95,95,95,0.35)';
      hCtx.beginPath();
      hCtx.moveTo(0, gy);
      hCtx.lineTo(size, gy);
      hCtx.stroke();
    }

    ctx.fillStyle = '#25272b';
    for (const nx of [28, size / 2, size - 28]) {
      ctx.beginPath();
      ctx.arc(nx, y0 + plankH * 0.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (weathered && rand() > 0.25) {
      ctx.fillStyle = 'rgba(62, 85, 58, 0.28)';
      ctx.fillRect(rand() * size * 0.6, y0 + 3, 50 + rand() * 90, plankH - 6);
    }

    ctx.fillStyle = '#1b1815';
    ctx.fillRect(0, y0, size, 3);
    hCtx.fillStyle = '#181818';
    hCtx.fillRect(0, y0, size, 4);
  }

  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 2, 2, maxAniso),
    heightCanvas: hCanvas,
  };
}

function makeStoneMaps(maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rand = mulberry32(4129);
  ctx.fillStyle = '#3f4348';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#282828';
  hCtx.fillRect(0, 0, size, size);

  const rows = 10;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 5 + (r % 2);
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const v = 96 + (rand() - 0.5) * 38;
      const warm = rand() > 0.45 ? 7 : -5;
      ctx.fillStyle = `rgb(${(v + warm) | 0}, ${v | 0}, ${(v - warm) | 0})`;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, colW - 6, rowH - 6, 5);
      ctx.fill();

      const hv = 165 + (rand() - 0.5) * 45;
      hCtx.fillStyle = `rgb(${hv | 0}, ${hv | 0}, ${hv | 0})`;
      hCtx.beginPath();
      hCtx.roundRect(x + 3, y + 3, colW - 6, rowH - 6, 5);
      hCtx.fill();

      if (rand() > 0.55) {
        ctx.fillStyle = 'rgba(72, 92, 62, 0.24)';
        ctx.beginPath();
        ctx.arc(x + colW * 0.5, y + rowH * 0.5, 6 + rand() * 11, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 3, 3, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 2.2, 3, 3, maxAniso),
  };
}

function makeBrickMaps(weathered: boolean, maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rand = mulberry32(weathered ? 9921 : 1921);
  ctx.fillStyle = weathered ? '#4b4744' : '#b7afa3'; // mortar
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#383838';
  hCtx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 8;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + off;
      const y = r * bh;
      const v = (rand() - 0.5) * 26;
      const red = (weathered ? 112 : 196) + v;
      const grn = (weathered ? 74 : 138) + v * 0.65;
      const blu = (weathered ? 58 : 88) + v * 0.45;
      ctx.fillStyle = `rgb(${red | 0}, ${grn | 0}, ${blu | 0})`;
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);

      const hv = 175 + (rand() - 0.5) * 35;
      hCtx.fillStyle = `rgb(${hv | 0}, ${hv | 0}, ${hv | 0})`;
      hCtx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
  }

  if (weathered) {
    // Soot streaks, damp stains & moss patches
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = rand() > 0.35 ? 'rgba(28, 30, 32, 0.34)' : 'rgba(65, 88, 55, 0.32)';
      ctx.fillRect(rand() * size, rand() * size, 12 + rand() * 38, 22 + rand() * 70);
    }
  }

  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 2, 2, maxAniso),
    heightCanvas: hCanvas,
  };
}

function makeConcreteMaps(maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const img = ctx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm2D(x * 0.045, y * 0.045, 3, 2.0, 0.5, 606) * 0.5 + 0.5;
      const grain = fbm2D(x * 0.25, y * 0.25, 2, 2.0, 0.5, 707) * 0.5 + 0.5;
      const v = Math.floor(132 + n * 38 + grain * 18);
      const idx = (y * size + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v + 2;
      img.data[idx + 2] = v + 5;
      img.data[idx + 3] = 255;

      const hv = Math.floor(125 + grain * 45);
      hImg.data[idx] = hv;
      hImg.data[idx + 1] = hv;
      hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);

  // Architectural form panel seams & tie holes
  ctx.strokeStyle = 'rgba(42, 46, 52, 0.45)';
  ctx.lineWidth = 2;
  hCtx.strokeStyle = '#303030';
  hCtx.lineWidth = 2;
  for (let i = 128; i < size; i += 128) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(0, i);
    hCtx.lineTo(size, i);
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i, size);
    hCtx.stroke();
  }

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const rv = Math.min(255, Math.max(120, 235 - (img.data[i] - 130) * 1.4));
    rImg.data[i] = rv;
    rImg.data[i + 1] = rv;
    rImg.data[i + 2] = rv;
    rImg.data[i + 3] = 255;
  }
  rCtx.putImageData(rImg, 0, 0);

  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 2, 3, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 1.5, 2, 3, maxAniso),
    roughness: configureLinearTex(new THREE.CanvasTexture(rCanvas), 2, 3, maxAniso),
  };
}

function makeAsphaltMaps(maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const rand = mulberry32(7331);
  const img = ctx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Dual wheel-path tire wear grooves across horizontal UV repeat
      const trackA = Math.exp(-Math.pow((u - 0.28) * 7.5, 2));
      const trackB = Math.exp(-Math.pow((u - 0.72) * 7.5, 2));
      const wearTrack = Math.min(1, trackA + trackB);

      const coarse = fbm2D(x * 0.045, y * 0.045, 3, 2, 0.5, 111) * 0.5 + 0.5;
      const grit = fbm2D(x * 0.48, y * 0.48, 2, 2, 0.5, 222) * 0.5 + 0.5;
      const speck = rand() > 0.92 ? 18 : rand() < 0.08 ? -10 : 0;
      const puddle = coarse < 0.31 ? 1 : 0;
      const v = Math.max(
        18,
        Math.min(
          115,
          Math.floor((puddle ? 31 : 46) - wearTrack * 7 + grit * 27 + coarse * 11 + speck * 0.45),
        ),
      );
      const idx = (y * size + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v + 2;
      img.data[idx + 2] = v + 5;
      img.data[idx + 3] = 255;

      const hv = Math.max(20, Math.min(245, Math.floor(108 + grit * 96 + speck * 1.1 - wearTrack * 18)));
      hImg.data[idx] = hv;
      hImg.data[idx + 1] = hv;
      hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;

      const rv = puddle ? 42 : Math.max(115, Math.floor(194 - wearTrack * 32 + grit * 42));
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Branching tar-sealed bitumen cracks & aggregate patch seams
  const drawCrack = (yStart: number, amp: number) => {
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.46)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, yStart);
    ctx.bezierCurveTo(
      size * 0.32,
      yStart - amp,
      size * 0.68,
      yStart + amp,
      size,
      yStart + (rand() - 0.5) * 6,
    );
    ctx.stroke();

    hCtx.strokeStyle = '#262626';
    hCtx.lineWidth = 1.5;
    hCtx.beginPath();
    hCtx.moveTo(0, yStart);
    hCtx.bezierCurveTo(
      size * 0.32,
      yStart - amp,
      size * 0.68,
      yStart + amp,
      size,
      yStart,
    );
    hCtx.stroke();
  };
  drawCrack(size * 0.24, 12);
  drawCrack(size * 0.71, -10);

  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 2.0, 1, 1, maxAniso),
    roughness: configureLinearTex(new THREE.CanvasTexture(rCanvas), 1, 1, maxAniso),
  };
}

function makeSidewalkTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(31415);

  ctx.fillStyle = '#737980';
  ctx.fillRect(0, 0, size, size);
  const step = 64;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const v = 132 + (rand() - 0.5) * 18;
      ctx.fillStyle = `rgb(${v | 0}, ${(v + 2) | 0}, ${(v + 4) | 0})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 4, 4, maxAniso);
}

function makeGlassFacadeModernTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(20268);

  ctx.fillStyle = '#15202b';
  ctx.fillRect(0, 0, size, size);

  const floors = 10;
  const bays = 8;
  const fh = size / floors;
  const bw = size / bays;

  for (let f = 0; f < floors; f++) {
    // Anodized spandrel beam & mechanical band
    const spandrelH = fh * 0.22;
    const spGrad = ctx.createLinearGradient(0, f * fh, 0, f * fh + spandrelH);
    spGrad.addColorStop(0, '#2e3c4a');
    spGrad.addColorStop(0.5, '#1f2b36');
    spGrad.addColorStop(1, '#161e26');
    ctx.fillStyle = spGrad;
    ctx.fillRect(0, f * fh, size, spandrelH);

    for (let b = 0; b < bays; b++) {
      const x = b * bw + 4;
      const y = f * fh + spandrelH + 3;
      const w = bw - 8;
      const h = fh - spandrelH - 6;

      const litRoll = rand();
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      if (litRoll > 0.72) {
        grad.addColorStop(0, '#72a8c2');
        grad.addColorStop(0.35, '#a8dcee');
        grad.addColorStop(0.7, '#4c7994');
        grad.addColorStop(1, '#264257');
      } else if (litRoll > 0.57) {
        grad.addColorStop(0, '#807159');
        grad.addColorStop(0.45, '#d6b274');
        grad.addColorStop(1, '#4a3d2d');
      } else {
        grad.addColorStop(0, '#36566e');
        grad.addColorStop(0.55, '#1e3344');
        grad.addColorStop(1, '#101d28');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Subtle interior venetian blinds or ceiling light strip
      if (litRoll > 0.57) {
        ctx.fillStyle = 'rgba(255, 250, 235, 0.35)';
        ctx.fillRect(x + 8, y + 6, w - 16, 4);
      } else if (rand() > 0.4) {
        ctx.fillStyle = 'rgba(18, 28, 38, 0.38)';
        for (let sl = 0; sl < h * 0.45; sl += 7) {
          ctx.fillRect(x + 2, y + sl, w - 4, 3);
        }
      }

      // Vertical & horizontal aluminum mullions
      ctx.strokeStyle = '#475766';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
    }
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 2, 3, maxAniso);
}

function makeStorefrontTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(4492);

  ctx.fillStyle = '#1b2026';
  ctx.fillRect(0, 0, size, size);

  // Upper transom sign band
  ctx.fillStyle = '#252d36';
  ctx.fillRect(0, 0, size, 96);
  ctx.strokeStyle = '#9b8358';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, size - 28, 68);

  // Stylized warm lit shop interior behind glass display
  const bays = 3;
  const bayW = size / bays;
  for (let b = 0; b < bays; b++) {
    const x = b * bayW + 12;
    const y = 112;
    const w = bayW - 24;
    const h = size - 156;
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#50422d');
    grad.addColorStop(0.4, '#b88f54');
    grad.addColorStop(0.85, '#6e5232');
    grad.addColorStop(1, '#261e16');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Interior shelves / pendant lamps
    ctx.fillStyle = '#ffe5a3';
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + 32, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(24, 18, 12, 0.55)';
    for (let s = 0; s < 3; s++) {
      ctx.fillRect(x + 12, y + 120 + s * 56, w - 24, 8);
    }

    // Specular window streak
    ctx.fillStyle = 'rgba(210, 232, 248, 0.16)';
    ctx.beginPath();
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + w * 0.45, y);
    ctx.lineTo(x + w * 0.15, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#3c434a';
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, w, h);
  }

  // Kickplate stone sill at bottom
  ctx.fillStyle = '#3b3e42';
  ctx.fillRect(0, size - 36, size, 36);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,255,255,${(rand() * 0.05).toFixed(3)})`;
    ctx.fillRect(rand() * size, size - 36, 18, 36);
  }

  const tex = configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeLighthouseTexture(weathered: boolean, maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(weathered ? 908 : 504);

  ctx.fillStyle = weathered ? '#9b9e99' : '#f1ede3';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = weathered ? '#65312e' : '#a82b24';
  ctx.fillRect(0, size * 0.36, size, size * 0.24);

  ctx.strokeStyle = weathered ? 'rgba(35,38,36,0.38)' : 'rgba(115,108,100,0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < size; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  if (weathered) {
    for (let i = 0; i < 110; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      ctx.fillStyle = rand() > 0.4 ? 'rgba(60, 68, 58, 0.36)' : 'rgba(128, 126, 118, 0.45)';
      ctx.fillRect(sx, sy, 6 + rand() * 20, 18 + rand() * 55);
    }
  }

  return configureColorTex(new THREE.CanvasTexture(canvas), 2, 1, maxAniso);
}

function makeRoofSlateTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(1996);

  ctx.fillStyle = '#242b33';
  ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < 14; r++) {
    const y = (r * size) / 14;
    const h = size / 14;
    for (let c = 0; c < 10; c++) {
      const x = ((c + (r % 2) * 0.5) * size) / 10;
      const w = size / 10;
      const shade = 44 + (rand() - 0.5) * 22;
      ctx.fillStyle = `rgb(${shade | 0}, ${(shade + 7) | 0}, ${(shade + 15) | 0})`;
      ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 3, 3, maxAniso);
}

function makeCorrugatedMetalTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(612);

  for (let x = 0; x < size; x++) {
    const ridge = Math.sin((x / size) * Math.PI * 24) * 0.5 + 0.5;
    const v = 94 + ridge * 58;
    ctx.fillStyle = `rgb(${(v - 4) | 0}, ${v | 0}, ${(v + 10) | 0})`;
    ctx.fillRect(x, 0, 1, size);
  }
  for (let i = 0; i < 34; i++) {
    ctx.fillStyle = 'rgba(115, 62, 34, 0.28)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 3 + rand() * 12, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 2, 2, maxAniso);
}

function makeTerrainDetailTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm2D(x * 0.055, y * 0.055, 3, 2.0, 0.5, 512) * 0.5 + 0.5;
      const fine = fbm2D(x * 0.28, y * 0.28, 2, 2.0, 0.5, 811) * 0.5 + 0.5;
      const v = Math.floor(218 + n * 24 + fine * 13);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, v);
      img.data[idx + 1] = Math.min(255, v);
      img.data[idx + 2] = Math.min(255, v);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureColorTex(new THREE.CanvasTexture(canvas), 64, 64, maxAniso);
}

function makeTerrainNormalTexture(maxAniso: number): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = fbm2D((x - 1) * 0.1, y * 0.1, 3, 2, 0.5, 313);
      const hR = fbm2D((x + 1) * 0.1, y * 0.1, 3, 2, 0.5, 313);
      const hD = fbm2D(x * 0.1, (y - 1) * 0.1, 3, 2, 0.5, 313);
      const hU = fbm2D(x * 0.1, (y + 1) * 0.1, 3, 2, 0.5, 313);
      const nx = (hL - hR) * 1.8;
      const ny = (hD - hU) * 1.8;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.floor(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.floor(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.floor(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(44, 44);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function makeCobbleMaps(maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rand = mulberry32(8821);
  ctx.fillStyle = '#36393e';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#252525';
  hCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 32) {
    for (let x = 0; x < size; x += 32) {
      const ox = x + ((y / 32) % 2) * 16;
      const v = 98 + (rand() - 0.5) * 32;
      ctx.fillStyle = `rgb(${(v + 6) | 0}, ${(v + 3) | 0}, ${v | 0})`;
      ctx.beginPath();
      ctx.roundRect(ox + 2.5, y + 2.5, 27, 27, 6);
      ctx.fill();

      const hv = 175 + (rand() - 0.5) * 30;
      hCtx.fillStyle = `rgb(${hv | 0}, ${hv | 0}, ${hv | 0})`;
      hCtx.beginPath();
      hCtx.roundRect(ox + 2.5, y + 2.5, 27, 27, 6);
      hCtx.fill();
    }
  }
  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 4, 4, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 1.8, 4, 4, maxAniso),
  };
}

function makeBarkMaps(maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const img = ctx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Vertically elongated furrowed tree bark
      const ridge = fbm2D(x * 0.085, y * 0.015, 4, 2.2, 0.55, 404) * 0.5 + 0.5;
      const micro = fbm2D(x * 0.35, y * 0.09, 2, 2.0, 0.5, 505) * 0.5 + 0.5;
      const h = ridge * 0.72 + micro * 0.28;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.floor(46 + h * 58);
      img.data[idx + 1] = Math.floor(34 + h * 42);
      img.data[idx + 2] = Math.floor(25 + h * 29);
      img.data[idx + 3] = 255;

      const hv = Math.floor(h * 255);
      hImg.data[idx] = hv;
      hImg.data[idx + 1] = hv;
      hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 2, 3, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 2.8, 2, 3, maxAniso),
  };
}

function makeFoliageLeafMaps(maxAniso: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rand = mulberry32(9512);
  ctx.fillStyle = '#738c6d';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#505050';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const ang = rand() * Math.PI * 2;
    const rx = 5 + rand() * 9;
    const ry = 2.5 + rand() * 4.5;
    const shade = Math.floor(155 + (rand() - 0.5) * 80);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = `rgb(${(shade * 0.72) | 0}, ${shade | 0}, ${(shade * 0.65) | 0})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const hv = Math.floor(110 + rand() * 130);
    hCtx.save();
    hCtx.translate(cx, cy);
    hCtx.rotate(ang);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.beginPath();
    hCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    hCtx.fill();
    hCtx.restore();
  }
  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 2, 2, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 2.1, 2, 2, maxAniso),
  };
}

function makeTireTreadMaps(maxAniso: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  ctx.fillStyle = '#1b1d20';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#d0d0d0';
  hCtx.fillRect(0, 0, size, size);

  // Circumferential rain channels
  ctx.fillStyle = '#0d0e10';
  hCtx.fillStyle = '#202020';
  for (const gx of [68, 114, 142, 188]) {
    ctx.fillRect(gx - 5, 0, 10, size);
    hCtx.fillRect(gx - 5, 0, 10, size);
  }
  // Angled shoulder lugs
  ctx.strokeStyle = '#0c0d0f';
  ctx.lineWidth = 6;
  hCtx.strokeStyle = '#222222';
  hCtx.lineWidth = 6;
  for (let y = 0; y < size; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(62, y + 12);
    ctx.moveTo(size, y);
    ctx.lineTo(size - 62, y + 12);
    ctx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(0, y);
    hCtx.lineTo(62, y + 12);
    hCtx.moveTo(size, y);
    hCtx.lineTo(size - 62, y + 12);
    hCtx.stroke();
  }
  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 6, 1, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 2.4, 6, 1, maxAniso),
  };
}

function makeCarGrilleMaps(maxAniso: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  ctx.fillStyle = '#0c0e11';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#181818';
  hCtx.fillRect(0, 0, size, size);

  // Honeycomb / diamond mesh slats
  ctx.strokeStyle = '#2c323b';
  ctx.lineWidth = 4;
  hCtx.strokeStyle = '#dcdcdc';
  hCtx.lineWidth = 4;
  const step = 24;
  for (let y = -size; y < size * 2; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + size * 0.5);
    ctx.moveTo(0, y + size * 0.5);
    ctx.lineTo(size, y);
    ctx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(0, y);
    hCtx.lineTo(size, y + size * 0.5);
    hCtx.moveTo(0, y + size * 0.5);
    hCtx.lineTo(size, y);
    hCtx.stroke();
  }
  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 4, 2, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 2.2, 4, 2, maxAniso),
  };
}

function makeHeadlightLensTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b242d';
  ctx.fillRect(0, 0, size, size);

  // Twin projector optics + chrome bowl
  for (const px of [78, 174]) {
    const grad = ctx.createRadialGradient(px, 118, 6, px, 118, 52);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, '#d8f3ff');
    grad.addColorStop(0.75, '#7c8d9e');
    grad.addColorStop(1, '#1d252e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, 118, 50, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crisp LED DRL lower signature strip
  ctx.fillStyle = '#f0fbff';
  ctx.fillRect(14, 198, size - 28, 18);
  // Amber side marker corner
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(10, 28, 28, 140);

  const tex = configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeTaillightLensTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5b0d12';
  ctx.fillRect(0, 0, size, size);

  // Glowing LED ruby blades
  ctx.fillStyle = '#ff3b3b';
  ctx.fillRect(14, 34, size - 28, 42);
  ctx.fillRect(14, 176, size - 28, 36);
  // Reverse clear strip + amber turn strip
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(18, 98, size * 0.56, 52);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(size * 0.64, 98, size * 0.28, 52);

  const tex = configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeLicensePlateTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 36, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IR', 18, h * 0.65);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w - 58, 8);
  ctx.lineTo(w - 58, h - 8);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('472-QZV', w * 0.48, h * 0.54);
  ctx.font = 'bold 26px monospace';
  ctx.fillText('79', w - 31, h * 0.58);

  const tex = configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makePersianTileTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep Safavid/Qajar cobalt glazed base
  ctx.fillStyle = '#123b6d';
  ctx.fillRect(0, 0, size, size);

  const step = 128;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const cx = x + step * 0.5;
      const cy = y + step * 0.5;

      // Turquoise outer frame
      ctx.strokeStyle = '#14b8a6';
      ctx.lineWidth = 6;
      ctx.strokeRect(x + 6, y + 6, step - 12, step - 12);

      // Gold/ochre inner lattice border
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 16, y + 16, step - 32, step - 32);

      // 8-point Shamseh geometric star
      ctx.fillStyle = '#0ea5e9';
      ctx.save();
      ctx.translate(cx, cy);
      for (let r = 0; r < 2; r++) {
        ctx.fillRect(-26, -26, 52, 52);
        ctx.rotate(Math.PI / 4);
      }
      ctx.restore();

      // Cream floral medallion core
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();

      // Corner turquoise quarter medallions
      ctx.fillStyle = '#2dd4bf';
      for (const [kx, ky] of [
        [x + 6, y + 6],
        [x + step - 6, y + 6],
        [x + 6, y + step - 6],
        [x + step - 6, y + step - 6],
      ]) {
        ctx.beginPath();
        ctx.arc(kx, ky, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return configureColorTex(new THREE.CanvasTexture(canvas), 2, 2, maxAniso);
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft rectangular/elliptical grounded ambient occlusion gradient
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.14, size * 0.5, size * 0.5, size * 0.49);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(0.85, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function makeFabricWeaveNormal(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  const img = hCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin(x * 1.45) * 0.5 + 0.5;
      const weft = Math.sin(y * 1.45) * 0.5 + 0.5;
      const v = Math.floor(((warp + weft) * 0.5) * 255);
      const idx = (y * size + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  hCtx.putImageData(img, 0, 0);
  return heightCanvasToNormalTex(hCanvas, 0.9, 6, 6, maxAniso);
}

function makeTravertineFacadeMaps(
  variant: 'cream' | 'silver' | 'commercial',
  maxAniso: number,
) {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = w;
  hCanvas.height = h;
  const hCtx = hCanvas.getContext('2d')!;

  const rand = mulberry32(variant === 'cream' ? 5011 : variant === 'silver' ? 6022 : 7033);

  // Base Iranian Travertine / Composite cladding
  ctx.fillStyle = variant === 'cream' ? '#dcd1bf' : variant === 'silver' ? '#bcc2c9' : '#aeb7c2';
  ctx.fillRect(0, 0, w, h);
  hCtx.fillStyle = '#c8c8c8';
  hCtx.fillRect(0, 0, w, h);

  // Honed horizontal stone courses with natural travertine veining
  const slabH = 32;
  for (let y = 0; y < h; y += slabH) {
    const shade = (rand() - 0.5) * 18;
    const baseR = (variant === 'cream' ? 221 : variant === 'silver' ? 189 : 172) + shade;
    const baseG = (variant === 'cream' ? 210 : variant === 'silver' ? 194 : 181) + shade;
    const baseB = (variant === 'cream' ? 191 : variant === 'silver' ? 201 : 191) + shade;
    ctx.fillStyle = `rgb(${baseR | 0},${baseG | 0},${baseB | 0})`;
    ctx.fillRect(0, y + 1, w, slabH - 2);

    // Subtle horizontal stone vein
    ctx.fillStyle = variant === 'cream' ? 'rgba(155,134,104,0.13)' : 'rgba(110,120,132,0.14)';
    ctx.fillRect(0, y + 8 + rand() * 14, w, 3);

    // Mortar joint
    ctx.fillStyle = 'rgba(72,68,62,0.28)';
    ctx.fillRect(0, y, w, 2);
    hCtx.fillStyle = '#585858';
    hCtx.fillRect(0, y, w, 2);
  }

  // Vertical stone joint seams
  ctx.strokeStyle = 'rgba(72,68,62,0.22)';
  ctx.lineWidth = 2;
  for (let x = 64; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // 4 stacked floors per 1024px vertical tile (each floor = 256px)
  const floors = 4;
  const fh = h / floors;
  const bays = variant === 'commercial' ? 4 : 3;
  const bw = w / bays;

  for (let f = 0; f < floors; f++) {
    const fy = f * fh;

    // Horizontal protruding balcony slab & dark glass/iron railing on upper residential floors
    if (variant !== 'commercial') {
      ctx.fillStyle = variant === 'cream' ? '#b8ab96' : '#8a919b';
      ctx.fillRect(0, fy + fh - 26, w, 26);
      hCtx.fillStyle = '#efefef';
      hCtx.fillRect(0, fy + fh - 26, w, 24);

      // Glass/metal balcony balustrade on middle bays
      ctx.fillStyle = 'rgba(30, 44, 58, 0.72)';
      ctx.fillRect(36, fy + fh - 74, w - 72, 46);
      ctx.fillStyle = '#2e353d';
      ctx.fillRect(34, fy + fh - 76, w - 68, 5);
    } else {
      // Dark metallic spandrel cornice band between commercial floors
      ctx.fillStyle = '#2d3744';
      ctx.fillRect(0, fy, w, 36);
      hCtx.fillStyle = '#888888';
      hCtx.fillRect(0, fy, w, 36);
    }

    for (let b = 0; b < bays; b++) {
      const padX = variant === 'commercial' ? 10 : 22;
      const wx = b * bw + padX;
      const wy = fy + (variant === 'commercial' ? 44 : 34);
      const ww = bw - padX * 2;
      const wh = variant === 'commercial' ? fh - 60 : fh - 114;

      // Dark bronze / charcoal aluminum recessed shadow surround
      ctx.fillStyle = '#1f262e';
      ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      hCtx.fillStyle = '#242424';
      hCtx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);

      // Sky & interior gradient inside glass
      const lit = rand();
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (lit > 0.68) {
        g.addColorStop(0, '#4f6d82');
        g.addColorStop(0.55, '#c9b186');
        g.addColorStop(1, '#3b3226');
      } else {
        g.addColorStop(0, '#5a7e96');
        g.addColorStop(0.45, '#2b4356');
        g.addColorStop(1, '#14222e');
      }
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);

      // Curtain / venetian blind depth
      if (lit <= 0.68 && rand() > 0.35) {
        ctx.fillStyle = 'rgba(235,230,220,0.22)';
        ctx.fillRect(wx + 4, wy + 4, ww * 0.42, wh - 8);
      }

      // Window center mullion
      ctx.fillStyle = '#2f3740';
      ctx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      ctx.fillRect(wx, wy + wh * 0.62, ww, 4);

      // Stone sill
      ctx.fillStyle = variant === 'cream' ? '#efe7da' : '#d5dce3';
      ctx.fillRect(wx - 7, wy + wh + 3, ww + 14, 7);
    }
  }

  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso),
    normal: variant === 'cream' ? heightCanvasToNormalTex(hCanvas, 2.0, 1, 1, maxAniso) : null,
  };
}

function makeQazvinBrickFacadeTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(1975);

  // Warm Qazvin ochre kiln-brick base
  ctx.fillStyle = '#b99c72';
  ctx.fillRect(0, 0, w, h);

  const rows = 48;
  const cols = 8;
  const bh = h / rows;
  const bw = w / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const v = (rand() - 0.5) * 24;
      ctx.fillStyle = `rgb(${(198 + v) | 0}, ${(154 + v * 0.78) | 0}, ${(106 + v * 0.55) | 0})`;
      ctx.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }

  // 4 historic brick floors with shallow brick arches & wooden mullion windows
  const floors = 4;
  const fh = h / floors;
  const bays = 3;
  const bayW = w / bays;
  for (let f = 0; f < floors; f++) {
    const fy = f * fh;
    // Decorative projecting brick belt course (تزئینات آجری فخر و مدین)
    ctx.fillStyle = '#8b5e34';
    ctx.fillRect(0, fy, w, 14);
    ctx.fillStyle = '#dfc8a2';
    for (let x = 0; x < w; x += 24) {
      ctx.fillRect(x + 4, fy + 3, 12, 8);
    }

    for (let b = 0; b < bays; b++) {
      const wx = b * bayW + 30;
      const wy = fy + 48;
      const ww = bayW - 60;
      const wh = fh - 90;

      // Arched brick lintel
      ctx.fillStyle = '#7c4e2a';
      ctx.beginPath();
      ctx.arc(wx + ww * 0.5, wy + 10, ww * 0.56, Math.PI, 0);
      ctx.fill();

      // Deep dark timber window frame
      ctx.fillStyle = '#332014';
      ctx.fillRect(wx - 4, wy, ww + 8, wh);

      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (rand() > 0.62) {
        g.addColorStop(0, '#6e583b');
        g.addColorStop(0.55, '#c89b54');
        g.addColorStop(1, '#3b2c1a');
      } else {
        g.addColorStop(0, '#3a4a54');
        g.addColorStop(0.5, '#1d2830');
        g.addColorStop(1, '#12181d');
      }
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);

      // Wooden sash muntins
      ctx.fillStyle = '#4f3320';
      ctx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      ctx.fillRect(wx, wy + wh * 0.45, ww, 4);
    }
  }

  return configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
}

function makeKanturRedBrickTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(1905);

  ctx.fillStyle = '#cfc5b4'; // crisp pale lime mortar
  ctx.fillRect(0, 0, size, size);

  const rows = 20;
  const cols = 10;
  const bh = size / rows;
  const bw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const v = (rand() - 0.5) * 26;
      ctx.fillStyle = `rgb(${(172 + v) | 0}, ${(62 + v * 0.45) | 0}, ${(44 + v * 0.35) | 0})`;
      ctx.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 2, 2, maxAniso);
}

function makeQajarGateTileTexture(maxAniso: number): THREE.CanvasTexture {
  // Exact Qajar Haft-Rangi tile ratio: ~35% lapis blue & turquoise, 25% green, 15% gold/yellow, 15% white/black outlines
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // 1. Lapis blue & turquoise glazed ground
  ctx.fillStyle = '#154b8c';
  ctx.fillRect(0, 0, size, size);

  const step = 128;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const cx = x + step * 0.5;
      const cy = y + step * 0.5;

      // Turquoise outer frame
      ctx.strokeStyle = '#16a39a';
      ctx.lineWidth = 8;
      ctx.strokeRect(x + 5, y + 5, step - 10, step - 10);

      // Emerald & sage green Qajar floral border band (~25% green)
      ctx.fillStyle = '#1b7a4b';
      ctx.fillRect(x + 14, y + 14, step - 28, step - 28);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 14, y + 14, step - 28, step - 28);

      // Saffron yellow / gold diamond arabesque (~15% gold)
      ctx.fillStyle = '#eab308';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-30, -30, 60, 60);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(-30, -30, 60, 60);
      ctx.restore();

      // Lapis center rosette + white floral outlines
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 2, 2, maxAniso);
}

function makeChenarBarkMaps(maxAniso: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rand = mulberry32(8421);
  // Characteristic pale cream-grey exfoliating bark of Qazvin's Chinar plane trees
  ctx.fillStyle = '#bab2a0';
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#a0a0a0';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rw = 10 + rand() * 24;
    const rh = 18 + rand() * 44;
    const tone = rand();
    ctx.fillStyle = tone > 0.62 ? '#d6cfc0' : tone > 0.28 ? '#8b8372' : '#665e4f';
    ctx.beginPath();
    ctx.ellipse(px, py, rw * 0.5, rh * 0.5, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();

    const hv = tone > 0.62 ? 210 : tone > 0.28 ? 140 : 85;
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.beginPath();
    hCtx.ellipse(px, py, rw * 0.5, rh * 0.5, 0, 0, Math.PI * 2);
    hCtx.fill();
  }

  return {
    color: configureColorTex(new THREE.CanvasTexture(canvas), 2, 3, maxAniso),
    normal: heightCanvasToNormalTex(hCanvas, 1.8, 2, 3, maxAniso),
  };
}

function makeSmokeParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(225, 232, 240, 0.75)');
  g.addColorStop(0.5, 'rgba(180, 192, 205, 0.3)');
  g.addColorStop(1, 'rgba(180, 192, 205, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePureTravertineTexture(variant: 'cream' | 'silver', maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(variant === 'cream' ? 9112 : 9223);

  ctx.fillStyle = variant === 'cream' ? '#dcd1bd' : '#b7bec6';
  ctx.fillRect(0, 0, size, size);

  const slabH = 32;
  for (let y = 0; y < size; y += slabH) {
    const shade = (rand() - 0.5) * 16;
    const baseR = (variant === 'cream' ? 222 : 186) + shade;
    const baseG = (variant === 'cream' ? 211 : 192) + shade;
    const baseB = (variant === 'cream' ? 191 : 200) + shade;
    ctx.fillStyle = `rgb(${baseR | 0},${baseG | 0},${baseB | 0})`;
    ctx.fillRect(0, y + 1, size, slabH - 2);

    // Fine mineral travertine pores & horizontal veins
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = variant === 'cream' ? 'rgba(155,134,104,0.12)' : 'rgba(98,108,120,0.14)';
      ctx.fillRect(rand() * 40, y + 4 + rand() * (slabH - 8), size * (0.4 + rand() * 0.6), 2);
    }

    ctx.fillStyle = 'rgba(65,60,54,0.32)';
    ctx.fillRect(0, y, size, 2);
  }

  ctx.strokeStyle = 'rgba(65,60,54,0.22)';
  ctx.lineWidth = 2;
  for (let x = 64; x < size; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
}

function makePureKilnBrickTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(3197);

  ctx.fillStyle = '#c5b8a1';
  ctx.fillRect(0, 0, size, size);

  const rows = 24;
  const cols = 10;
  const bh = size / rows;
  const bw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const v = (rand() - 0.5) * 26;
      ctx.fillStyle = `rgb(${(194 + v) | 0}, ${(151 + v * 0.78) | 0}, ${(103 + v * 0.55) | 0})`;
      ctx.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
}

function makeBitumenRoofTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(7412);

  ctx.fillStyle = '#4e5257';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4000; i++) {
    const shade = 58 + (rand() - 0.5) * 34;
    ctx.fillStyle = `rgb(${shade | 0}, ${(shade + 2) | 0}, ${(shade + 5) | 0})`;
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 3, 2 + rand() * 3);
  }
  // Isogam bitumen overlapping strips
  ctx.strokeStyle = 'rgba(28, 30, 34, 0.5)';
  ctx.lineWidth = 3;
  for (let x = 0; x < size; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 2, 2, maxAniso);
}

function makeCurbstoneTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(6161);

  ctx.fillStyle = '#aeb3b8';
  ctx.fillRect(0, 0, w, h);

  const blocks = 4;
  const bw = w / blocks;
  for (let b = 0; b < blocks; b++) {
    const x = b * bw;
    const tone = (rand() - 0.5) * 14;
    const g = 176 + tone;
    ctx.fillStyle = `rgb(${g | 0}, ${(g + 2) | 0}, ${(g + 4) | 0})`;
    ctx.fillRect(x + 2, 2, bw - 4, h - 4);
    ctx.fillStyle = '#474c52';
    ctx.fillRect(x, 0, 3, h);
    // Slight weathered tire/dust darkening near base
    const grad = ctx.createLinearGradient(0, h * 0.55, 0, h);
    grad.addColorStop(0, 'rgba(32,36,40,0)');
    grad.addColorStop(1, 'rgba(32,36,40,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 2, h * 0.55, bw - 4, h * 0.45);
  }
  return configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
}

function makeArchGlassDepthTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(3344);

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#5a7e97');
  g.addColorStop(0.42, '#223647');
  g.addColorStop(0.85, '#121d28');
  g.addColorStop(1, '#262d34');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle interior curtains / venetian blinds silhouette for realistic architectural depth
  ctx.fillStyle = 'rgba(225, 220, 208, 0.16)';
  ctx.fillRect(6, 6, size * 0.36, size - 12);
  ctx.fillStyle = 'rgba(18, 26, 36, 0.24)';
  for (let y = 10; y < size * 0.52; y += 9) {
    ctx.fillRect(size * 0.48, y, size * 0.46, 4);
  }
  // Subtle warm interior ceiling light strip
  if (rand() > 0.3) {
    ctx.fillStyle = 'rgba(240, 200, 140, 0.15)';
    ctx.fillRect(size * 0.25, 16, size * 0.5, 12);
  }

  return configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
}

function makeChenarLeafAtlas(maxAniso: number) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(8842);

  // Draw branching woody twigs first
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#5b4b38';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.98);
  ctx.quadraticCurveTo(size * 0.46, size * 0.62, size * 0.52, size * 0.15);
  ctx.stroke();

  const subTwigs: Array<[number, number, number, number]> = [
    [0.49, 0.72, 0.18, 0.46],
    [0.49, 0.65, 0.82, 0.44],
    [0.50, 0.45, 0.22, 0.22],
    [0.51, 0.40, 0.80, 0.18],
  ];
  ctx.lineWidth = 5;
  for (const [x1, y1, x2, y2] of subTwigs) {
    ctx.beginPath();
    ctx.moveTo(x1 * size, y1 * size);
    ctx.lineTo(x2 * size, y2 * size);
    ctx.stroke();
  }

  // Draw crisp 5-lobed serrated Platanus orientalis (Chenar) leaves
  const drawPalmateLeaf = (cx: number, cy: number, r: number, angle: number, hueShift: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    hCtx.save();
    hCtx.translate(cx, cy);
    hCtx.rotate(angle);

    const light = 30 + hueShift * 18;
    ctx.fillStyle = `hsl(${96 + hueShift * 16}, ${44 + hueShift * 10}%, ${light}%)`;
    ctx.strokeStyle = `hsl(${92 + hueShift * 14}, 38%, ${Math.max(18, light - 11)}%)`;
    ctx.lineWidth = 1.5;

    const lobeAngles = [-1.18, -0.58, 0, 0.58, 1.18];
    const lobeLens = [0.68, 0.88, 1.0, 0.88, 0.68];

    const tracePath = (target: CanvasRenderingContext2D) => {
      target.beginPath();
      target.moveTo(0, r * 0.26);
      for (let i = 0; i < lobeAngles.length; i++) {
        const a = lobeAngles[i] - Math.PI / 2;
        const len = r * lobeLens[i];
        const tipX = Math.cos(a) * len;
        const tipY = Math.sin(a) * len;
        const sA = a - 0.22;
        const eA = a + 0.22;
        target.lineTo(Math.cos(sA) * len * 0.54, Math.sin(sA) * len * 0.54);
        target.lineTo(tipX, tipY);
        target.lineTo(Math.cos(eA) * len * 0.54, Math.sin(eA) * len * 0.54);
      }
      target.closePath();
    };

    tracePath(ctx);
    ctx.fill();
    ctx.stroke();

    // Leaf midrib veins
    ctx.strokeStyle = `hsla(84, 38%, ${Math.min(58, light + 16)}%, 0.55)`;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < lobeAngles.length; i++) {
      const a = lobeAngles[i] - Math.PI / 2;
      const len = r * lobeLens[i] * 0.86;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.14);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }

    hCtx.fillStyle = `rgb(${(150 + hueShift * 55) | 0}, ${(150 + hueShift * 55) | 0}, ${(150 + hueShift * 55) | 0})`;
    tracePath(hCtx);
    hCtx.fill();

    ctx.restore();
    hCtx.restore();
  };

  for (let i = 0; i < 42; i++) {
    const cx = size * (0.14 + rand() * 0.72);
    const cy = size * (0.12 + rand() * 0.76);
    const r = 34 + rand() * 34;
    const ang = (rand() - 0.5) * Math.PI * 1.6;
    drawPalmateLeaf(cx, cy, r, ang, rand());
  }

  const color = configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
  color.wrapS = THREE.ClampToEdgeWrapping;
  color.wrapT = THREE.ClampToEdgeWrapping;
  const normal = heightCanvasToNormalTex(hCanvas, 2.2, 1, 1, maxAniso);
  normal.wrapS = THREE.ClampToEdgeWrapping;
  normal.wrapT = THREE.ClampToEdgeWrapping;
  return { color, normal };
}

function makeGrassBladeAtlas(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const rand = mulberry32(4291);

  for (let i = 0; i < 36; i++) {
    const bx = 24 + rand() * (size - 48);
    const bh = 110 + rand() * 125;
    const lean = (rand() - 0.5) * 62;
    const w = 6 + rand() * 6;
    const tone = rand();
    const grad = ctx.createLinearGradient(bx, size, bx + lean, size - bh);
    grad.addColorStop(0, '#2a411f');
    grad.addColorStop(0.55, tone > 0.5 ? '#4c7532' : '#5c843c');
    grad.addColorStop(1, '#849e52');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.5, size);
    ctx.quadraticCurveTo(bx + lean * 0.4, size - bh * 0.55, bx + lean, size - bh);
    ctx.quadraticCurveTo(bx + lean * 0.5 + w * 0.4, size - bh * 0.5, bx + w * 0.5, size);
    ctx.closePath();
    ctx.fill();
  }
  const tex = configureColorTex(new THREE.CanvasTexture(canvas), 1, 1, maxAniso);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createProceduralTextureSet(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const woodPastMaps = makeWoodMaps(false, maxAniso);
  const woodPresentMaps = makeWoodMaps(true, maxAniso);
  const woodNormal = heightCanvasToNormalTex(woodPastMaps.heightCanvas, 2.0, 2, 2, maxAniso);
  const stoneMaps = makeStoneMaps(maxAniso);

  const brickPastMaps = makeBrickMaps(false, maxAniso);
  const brickPresentMaps = makeBrickMaps(true, maxAniso);
  const brickNormal = heightCanvasToNormalTex(brickPastMaps.heightCanvas, 2.1, 2, 2, maxAniso);
  const concreteMaps = makeConcreteMaps(maxAniso);
  const asphaltMaps = makeAsphaltMaps(maxAniso);
  const sidewalk = makeSidewalkTexture(maxAniso);
  const glassFacadeModern = makeGlassFacadeModernTexture(maxAniso);
  const storefront = makeStorefrontTexture(maxAniso);

  const lighthousePast = makeLighthouseTexture(false, maxAniso);
  const lighthousePresent = makeLighthouseTexture(true, maxAniso);
  const roofSlate = makeRoofSlateTexture(maxAniso);
  const corrugatedMetal = makeCorrugatedMetalTexture(maxAniso);
  const terrainGrass = makeTerrainDetailTexture(maxAniso);
  const terrainNormal = makeTerrainNormalTexture(maxAniso);
  const cobbleMaps = makeCobbleMaps(maxAniso);

  const barkMaps = makeBarkMaps(maxAniso);
  const foliageMaps = makeFoliageLeafMaps(maxAniso);
  const tireMaps = makeTireTreadMaps(maxAniso);
  const grilleMaps = makeCarGrilleMaps(maxAniso);
  const headlightLens = makeHeadlightLensTexture(maxAniso);
  const taillightLens = makeTaillightLensTexture(maxAniso);
  const licensePlate = makeLicensePlateTexture(maxAniso);
  const contactShadow = makeContactShadowTexture();
  const fabricNormal = makeFabricWeaveNormal(maxAniso);
  const smokeParticle = makeSmokeParticleTexture();
  const persianTile = makePersianTileTexture(maxAniso);
  const qajarGateTile = makeQajarGateTileTexture(maxAniso);
  const travCreamMaps = makeTravertineFacadeMaps('cream', maxAniso);
  const travSilverMaps = makeTravertineFacadeMaps('silver', maxAniso);
  const commercialMaps = makeTravertineFacadeMaps('commercial', maxAniso);
  const qazvinBrickFacade = makeQazvinBrickFacadeTexture(maxAniso);
  const kanturRedBrick = makeKanturRedBrickTexture(maxAniso);
  const chenarMaps = makeChenarBarkMaps(maxAniso);

  const travertineCreamPure = makePureTravertineTexture('cream', maxAniso);
  const travertineSilverPure = makePureTravertineTexture('silver', maxAniso);
  const kilnBrickPure = makePureKilnBrickTexture(maxAniso);
  const bitumenRoof = makeBitumenRoofTexture(maxAniso);
  const curbstonePainted = makeCurbstoneTexture(maxAniso);
  const archGlassDepth = makeArchGlassDepthTexture(maxAniso);
  const chenarLeafMaps = makeChenarLeafAtlas(maxAniso);
  const grassBladeAtlas = makeGrassBladeAtlas(maxAniso);

  return {
    woodPast: woodPastMaps.color,
    woodPresent: woodPresentMaps.color,
    woodNormal,
    stone: stoneMaps.color,
    stoneNormal: stoneMaps.normal,
    brickPast: brickPastMaps.color,
    brickPresent: brickPresentMaps.color,
    brickNormal,
    concreteModern: concreteMaps.color,
    concreteNormal: concreteMaps.normal,
    concreteRoughness: concreteMaps.roughness,
    asphalt: asphaltMaps.color,
    asphaltNormal: asphaltMaps.normal,
    asphaltRoughness: asphaltMaps.roughness,
    sidewalk,
    glassFacadeModern,
    storefront,
    lighthousePast,
    lighthousePresent,
    roofSlate,
    corrugatedMetal,
    terrainGrass,
    terrainNormal,
    cobble: cobbleMaps.color,
    cobbleNormal: cobbleMaps.normal,
    bark: barkMaps.color,
    barkNormal: barkMaps.normal,
    foliageLeaf: foliageMaps.color,
    foliageNormal: foliageMaps.normal,
    tireTread: tireMaps.color,
    tireNormal: tireMaps.normal,
    carGrille: grilleMaps.color,
    carGrilleNormal: grilleMaps.normal,
    headlightLens,
    taillightLens,
    licensePlate,
    contactShadow,
    fabricNormal,
    smokeParticle,
    persianTile,
    qajarGateTile,
    travertineCream: travCreamMaps.color,
    travertineNormal: travCreamMaps.normal!,
    travertineSilver: travSilverMaps.color,
    qazvinBrickFacade,
    qazvinCommercialFacade: commercialMaps.color,
    kanturRedBrick,
    chenarBark: chenarMaps.color,
    chenarBarkNormal: chenarMaps.normal,
    travertineCreamPure,
    travertineSilverPure,
    kilnBrickPure,
    bitumenRoof,
    curbstonePainted,
    archGlassDepth,
    chenarLeafAtlas: chenarLeafMaps.color,
    chenarLeafNormal: chenarLeafMaps.normal,
    grassBladeAtlas,
    dispose: () => {
      woodPastMaps.color.dispose();
      woodPresentMaps.color.dispose();
      woodNormal.dispose();
      stoneMaps.color.dispose();
      stoneMaps.normal.dispose();
      brickPastMaps.color.dispose();
      brickPresentMaps.color.dispose();
      brickNormal.dispose();
      concreteMaps.color.dispose();
      concreteMaps.normal.dispose();
      concreteMaps.roughness.dispose();
      asphaltMaps.color.dispose();
      asphaltMaps.normal.dispose();
      asphaltMaps.roughness.dispose();
      sidewalk.dispose();
      glassFacadeModern.dispose();
      storefront.dispose();
      lighthousePast.dispose();
      lighthousePresent.dispose();
      roofSlate.dispose();
      corrugatedMetal.dispose();
      terrainGrass.dispose();
      terrainNormal.dispose();
      cobbleMaps.color.dispose();
      cobbleMaps.normal.dispose();
      barkMaps.color.dispose();
      barkMaps.normal.dispose();
      foliageMaps.color.dispose();
      foliageMaps.normal.dispose();
      tireMaps.color.dispose();
      tireMaps.normal.dispose();
      grilleMaps.color.dispose();
      grilleMaps.normal.dispose();
      headlightLens.dispose();
      taillightLens.dispose();
      licensePlate.dispose();
      contactShadow.dispose();
      fabricNormal.dispose();
      smokeParticle.dispose();
      persianTile.dispose();
      qajarGateTile.dispose();
      travCreamMaps.color.dispose();
      travCreamMaps.normal?.dispose();
      travSilverMaps.color.dispose();
      qazvinBrickFacade.dispose();
      commercialMaps.color.dispose();
      kanturRedBrick.dispose();
      chenarMaps.color.dispose();
      chenarMaps.normal.dispose();
      travertineCreamPure.dispose();
      travertineSilverPure.dispose();
      kilnBrickPure.dispose();
      bitumenRoof.dispose();
      curbstonePainted.dispose();
      archGlassDepth.dispose();
      chenarLeafMaps.color.dispose();
      chenarLeafMaps.normal.dispose();
      grassBladeAtlas.dispose();
    },
  };
}
