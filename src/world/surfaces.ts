import * as THREE from 'three';

/* Every surface in the room is painted in code: a colour map plus a matching height map, so grain,
   weave and joints catch the light. All of them tile. */

type Ctx = CanvasRenderingContext2D;

export function canvasTexture(width: number, height: number, paint: (c: Ctx) => void, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export interface Surface { map: THREE.Texture; bumpMap: THREE.Texture }

function surface(size: number, paint: (color: Ctx, height: Ctx) => void): Surface {
  let heights!: Ctx;
  const bumpMap = canvasTexture(size, size, c => { c.fillStyle = '#808080'; c.fillRect(0, 0, size, size); heights = c; }, false);
  const map = canvasTexture(size, size, c => paint(c, heights));
  return { map, bumpMap };
}

/** The same surface at another scale (repeats across the mesh's 0–1 UVs). */
export function scaled({ map, bumpMap }: Surface, x: number, y: number): Surface {
  const copy = (texture: THREE.Texture) => { const t = texture.clone(); t.repeat.set(x, y); return t; };
  return { map: copy(map), bumpMap: copy(bumpMap) };
}

const between = (a: number, b: number) => a + Math.random() * (b - a);

/** Draws a soft blotch, repeated across the edges so the texture tiles. */
function blotch(c: Ctx, size: number, radius: number, color: string, alpha: number) {
  const x = Math.random() * size;
  const y = Math.random() * size;
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    if (x + dx < -radius || x + dx > size + radius || y + dy < -radius || y + dy > size + radius) continue;
    const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g;
    c.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
  }
}

function grain(c: Ctx, x: number, y: number, w: number, h: number, lines: number, dark: string, light: string, strength: number) {
  for (let i = 0; i < lines; i++) {
    const gx = x + Math.random() * w;
    const bend = between(-5, 5);
    c.strokeStyle = `rgba(${Math.random() > 0.4 ? dark : light},${Math.random() * strength})`;
    c.lineWidth = between(0.5, 1.8);
    c.beginPath();
    c.moveTo(gx, y);
    c.bezierCurveTo(gx + bend, y + h * 0.33, gx - bend, y + h * 0.66, gx + bend * 0.4, y + h);
    c.stroke();
  }
}

/** A long strip of grain on a clear background, stamped at random offsets instead of drawing every fibre. */
function grainStrip(length: number, width: number, lines: number, dark: string, light: string, strength: number) {
  const strip = document.createElement('canvas');
  strip.width = length;
  strip.height = width;
  const c = strip.getContext('2d')!;
  c.translate(0, width);
  c.rotate(-Math.PI / 2);
  grain(c, 0, 0, width, length, lines, dark, light, strength);
  return strip;
}

/** Oak chevron parquet. */
export const parquet = () => surface(2048, (c, b) => {
  const columns = 4;
  const w = 2048 / columns;
  const plank = 128;
  const rows = 2048 / plank;
  const tones = Array.from({ length: columns * rows }, Math.random);
  const fibres = grainStrip(2048, plank * 4, 200, '24,13,6', '190,142,98', 0.17);
  const ridges = grainStrip(2048, plank * 4, 90, '80,80,80', '160,160,160', 0.35);
  for (let k = 0; k < columns; k++) {
    for (const ctx of [c, b]) { ctx.save(); ctx.beginPath(); ctx.rect(k * w, 0, w, 2048); ctx.clip(); ctx.transform(1, k % 2 ? -0.85 : 0.85, 0, 1, 0, 0); }
    const skew = (k % 2 ? -0.85 : 0.85) * k * w;
    for (let j = -6; j < rows + 6; j++) {
      const y = j * plank - skew + (k % 2 ? w * 0.85 : 0);
      const wrapped = ((j % rows) + rows) % rows;
      const stamp = [((wrapped * 7 + k * 5) % 12) * 128, (wrapped % 4) * plank, w, plank, k * w, y, w, plank] as const;
      const tone = tones[k * rows + wrapped];
      c.fillStyle = `hsl(${26 + tone * 6} ${27 + tone * 9}% ${22 + tone * 9}%)`;
      c.fillRect(k * w, y, w, plank);
      c.drawImage(fibres, ...stamp);
      c.fillStyle = 'rgba(12,7,4,.75)'; c.fillRect(k * w, y, w, 3);
      const level = 118 + tone * 20;
      b.fillStyle = `rgb(${level},${level},${level})`; b.fillRect(k * w, y, w, plank);
      b.drawImage(ridges, ...stamp);
      b.fillStyle = '#202020'; b.fillRect(k * w, y, w, 4);
    }
    c.restore(); b.restore();
    c.fillStyle = 'rgba(12,7,4,.7)'; c.fillRect(k * w - 1, 0, 3, 2048);
    b.fillStyle = '#202020'; b.fillRect(k * w - 2, 0, 4, 2048);
  }
});

/** Straight-grained timber for furniture and slats. White-based, so the material colour tints it. */
export const timber = () => surface(512, (c, b) => {
  c.fillStyle = '#d9d2ca'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12; i++) blotch(c, 512, between(60, 150), '110,84,62', 0.22);
  grain(c, 0, 0, 512, 512, 300, '60,38,24', '255,246,232', 0.34);
  grain(b, 0, 0, 512, 512, 220, '40,40,40', '200,200,200', 0.4);
});

/** Hand-trowelled limewash. */
export const limewash = () => surface(1024, (c, b) => {
  c.fillStyle = '#c9c2ba'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 90; i++) blotch(c, 1024, between(70, 260), Math.random() > 0.5 ? '255,248,238' : '112,100,90', between(0.05, 0.17));
  for (let i = 0; i < 110; i++) blotch(b, 1024, between(20, 110), Math.random() > 0.5 ? '210,210,210' : '50,50,50', 0.13);
  for (let i = 0; i < 620; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const turn = Math.random() * 6.28;
    const r = between(30, 120);
    for (const [ctx, color] of [[c, Math.random() > 0.5 ? '255,250,240' : '90,80,72'], [b, Math.random() > 0.5 ? '230,230,230' : '30,30,30']] as const) {
      ctx.strokeStyle = `rgba(${color},${between(0.02, 0.08)})`;
      ctx.lineWidth = between(2, 11);
      ctx.beginPath(); ctx.arc(x, y, r, turn, turn + between(0.4, 1.4)); ctx.stroke();
    }
  }
});

/** Board-marked concrete: plank lines, tie holes and air bubbles. */
export const concrete = () => surface(1024, (c, b) => {
  c.fillStyle = '#b9b4ae'; c.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 8; row++) {
    const tone = between(-14, 14);
    c.fillStyle = tone > 0 ? `rgba(255,250,244,${tone / 90})` : `rgba(40,36,34,${-tone / 90})`;
    c.fillRect(0, row * 128, 1024, 128);
    const level = 128 + between(-14, 14);
    b.fillStyle = `rgb(${level},${level},${level})`; b.fillRect(0, row * 128, 1024, 128);
    for (const ctx of [c, b]) { ctx.save(); ctx.translate(0, row * 128 + 128); ctx.rotate(-Math.PI / 2); }
    grain(c, 0, 0, 128, 1024, 40, '60,54,50', '255,250,244', 0.13);
    grain(b, 0, 0, 128, 1024, 46, '60,60,60', '190,190,190', 0.32);
    c.restore(); b.restore();
    c.fillStyle = 'rgba(30,27,25,.5)'; c.fillRect(0, row * 128, 1024, 3);
    b.fillStyle = '#303030'; b.fillRect(0, row * 128, 1024, 5);
  }
  for (let i = 0; i < 34; i++) blotch(c, 1024, between(80, 240), Math.random() > 0.5 ? '255,250,244' : '64,58,54', between(0.05, 0.15));
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const r = between(0.8, 3.2);
    c.fillStyle = 'rgba(38,34,32,.55)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    b.fillStyle = '#282828'; b.beginPath(); b.arc(x, y, r + 0.6, 0, 7); b.fill();
  }
  for (const x of [256, 768]) for (const y of [192, 704]) {
    c.fillStyle = 'rgba(28,25,24,.85)'; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill();
    b.fillStyle = '#080808'; b.beginPath(); b.arc(x, y, 12, 0, 7); b.fill();
  }
});

/** Brickwork with stone bands, for the older facades. Tiles every 3.6 m, one storey. */
export const masonry = () => surface(1024, (c, b) => {
  c.fillStyle = '#5b5049'; c.fillRect(0, 0, 1024, 1024);
  b.fillStyle = '#404040'; b.fillRect(0, 0, 1024, 1024);
  const [w, h] = [64, 21.33];
  for (let row = 0; row < 48; row++) for (let i = -1; i < 17; i++) {
    const x = i * w + (row % 2) * w / 2;
    const tone = Math.random();
    c.fillStyle = `hsl(${12 + tone * 14} ${20 + tone * 16}% ${34 + tone * 20}%)`;
    c.fillRect(x + 1.5, row * h + 1.5, w - 3, h - 3);
    const level = 130 + tone * 70;
    b.fillStyle = `rgb(${level},${level},${level})`; b.fillRect(x + 1.5, row * h + 1.5, w - 3, h - 3);
  }
  // A band of dressed stone at every floor
  for (let i = 0; i < 8; i++) {
    const v = 150 + Math.random() * 30;
    c.fillStyle = `rgb(${v},${v - 8},${v - 18})`; c.fillRect(i * 128 + 1, 0, 126, 86);
    b.fillStyle = '#e0e0e0'; b.fillRect(i * 128 + 1, 0, 126, 86);
  }
  // Rain streaks and soot
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 1024;
    const g = c.createLinearGradient(0, 86, 0, 86 + between(150, 800));
    g.addColorStop(0, `rgba(24,20,18,${between(0.08, 0.3)})`); g.addColorStop(1, 'rgba(24,20,18,0)');
    c.fillStyle = g; c.fillRect(x, 86, between(3, 26), 938);
  }
  for (let i = 0; i < 40; i++) blotch(c, 1024, between(60, 240), Math.random() > 0.5 ? '235,220,204' : '30,26,24', between(0.05, 0.16));
});

/** Worn asphalt: aggregate, patched repairs, cracks and tar seams. Tiles every 12 m. */
export const asphalt = () => surface(1024, (c, b) => {
  c.fillStyle = '#6c6b6d'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 60; i++) blotch(c, 1024, between(50, 260), Math.random() > 0.5 ? '176,172,168' : '30,30,34', between(0.08, 0.24));
  for (let i = 0; i < 7; i++) {
    c.fillStyle = `rgba(28,28,32,${between(0.25, 0.5)})`;
    c.fillRect(between(0, 820), between(0, 820), between(60, 200), between(50, 200));
  }
  for (let i = 0; i < 26000; i++) {
    const v = Math.random();
    const [x, y] = [Math.random() * 1024, Math.random() * 1024];
    c.fillStyle = v > 0.5 ? `rgba(220,216,210,${v * 0.22})` : `rgba(12,12,14,${0.3 - v * 0.3})`; c.fillRect(x, y, 2, 2);
    b.fillStyle = v > 0.5 ? 'rgba(230,230,230,.4)' : 'rgba(30,30,30,.4)'; b.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 14; i++) {
    let [x, y, turn] = [Math.random() * 1024, Math.random() * 1024, Math.random() * 6.28];
    c.strokeStyle = 'rgba(14,14,16,.7)'; c.lineWidth = between(1.5, 4);
    c.beginPath(); c.moveTo(x, y);
    for (let j = 0; j < 40; j++) { x += Math.cos(turn) * 13; y += Math.sin(turn) * 13; turn += between(-0.5, 0.5); c.lineTo(x, y); }
    c.stroke();
  }
});

/** Flat roofs: gravel, felt seams, ducts, vents and walkways. Tiles every 24 m. */
export const roofing = () => surface(1024, (c, b) => {
  c.fillStyle = '#77736f'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 60; i++) blotch(c, 1024, between(40, 240), Math.random() > 0.5 ? '190,184,176' : '34,33,34', between(0.1, 0.3));
  for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? '210,204,196' : '22,22,24'},.25)`; c.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
  c.fillStyle = 'rgba(20,20,22,.5)';
  for (let i = 0; i < 8; i++) c.fillRect(0, i * 128, 1024, 3);
  const unit = (x: number, y: number, w: number, h: number) => {
    c.fillStyle = 'rgba(8,8,10,.55)'; c.fillRect(x + 7, y + 9, w, h);
    c.fillStyle = '#b4b1ac'; c.fillRect(x, y, w, h);
    c.fillStyle = '#8c8a87'; c.fillRect(x + 4, y + 4, w - 8, h - 8);
    b.fillStyle = '#ffffff'; b.fillRect(x, y, w, h);
    for (let fx = x + 26; fx < x + w - 14; fx += 48) {
      c.fillStyle = '#1b1b1e'; c.beginPath(); c.arc(fx, y + h / 2, Math.min(18, h / 2 - 8), 0, 7); c.fill();
      c.strokeStyle = '#a5a29d'; c.lineWidth = 2; c.stroke();
    }
  };
  for (const [x, y, w, h] of [[80, 90, 210, 74], [80, 210, 210, 74], [560, 120, 110, 110], [700, 430, 230, 80], [180, 620, 120, 160], [480, 760, 260, 76], [820, 720, 90, 90]]) unit(x, y, w, h);
  c.fillStyle = '#9b9893'; c.fillRect(300, 120, 260, 18); c.fillRect(430, 138, 18, 470); c.fillRect(448, 460, 252, 16);
  c.fillStyle = 'rgba(200,192,180,.35)'; c.fillRect(0, 552, 1024, 34);
});

/** Pebbled leather. */
export const leather = () => surface(512, (c, b) => {
  c.fillStyle = '#d6cfc9'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26; i++) blotch(c, 512, between(40, 130), Math.random() > 0.5 ? '255,244,232' : '70,48,36', 0.2);
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = between(2, 5);
    b.fillStyle = `rgba(200,200,200,${between(0.15, 0.4)})`; b.beginPath(); b.arc(x, y, r, 0, 7); b.fill();
    b.strokeStyle = 'rgba(20,20,20,.4)'; b.stroke();
  }
});

/** Plain woven cloth. */
export const cloth = () => surface(512, (c, b) => {
  c.fillStyle = '#c8c5c1'; c.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const over = (x + y) % 2;
    const v = Math.random();
    c.fillStyle = `rgba(${over ? '255,255,255' : '40,38,40'},${0.06 + v * 0.16})`; c.fillRect(x * 4, y * 4, 4, 4);
    b.fillStyle = over ? '#c8c8c8' : '#484848'; b.fillRect(x * 4, y * 4, over ? 4 : 3, over ? 3 : 4);
  }
});

/** Hand-knotted rug, drawn as one whole piece. */
export const rug = () => {
  const paint = (c: Ctx, height: boolean) => {
    const W = 1536;
    const H = 1024;
    const tone = (color: string, level: string) => (height ? level : color);
    c.fillStyle = tone('#453c37', '#808080'); c.fillRect(0, 0, W, H);
    const band = (inset: number, width: number, color: string, level: string) => {
      c.strokeStyle = tone(color, level); c.lineWidth = width; c.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    };
    band(30, 26, '#1f1c1f', '#707070'); band(66, 10, '#b98d5b', '#a8a8a8'); band(142, 8, '#b98d5b', '#a8a8a8');
    for (let i = 0; i < 40; i++) for (const y of [104, H - 104]) {
      const x = 104 + i * ((W - 208) / 39);
      c.fillStyle = tone(i % 2 ? '#8a4a30' : '#c4a67f', '#a0a0a0');
      c.beginPath(); c.moveTo(x, y - 17); c.lineTo(x + 14, y); c.lineTo(x, y + 17); c.lineTo(x - 14, y); c.fill();
    }
    for (let i = 1; i < 25; i++) for (const x of [104, W - 104]) {
      const y = 104 + i * ((H - 208) / 25);
      c.fillStyle = tone(i % 2 ? '#8a4a30' : '#c4a67f', '#a0a0a0');
      c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 17, y); c.lineTo(x, y + 14); c.lineTo(x - 17, y); c.fill();
    }
    c.save(); c.beginPath(); c.rect(156, 156, W - 312, H - 312); c.clip();
    for (let ring = 8; ring > 0; ring--) {
      const r = ring * 92;
      c.fillStyle = tone(['#5a4a40', '#6d3c2a', '#453c37', '#8f7354'][ring % 4], ring % 2 ? '#8c8c8c' : '#747474');
      c.beginPath(); c.moveTo(W / 2, H / 2 - r * 0.72); c.lineTo(W / 2 + r, H / 2); c.lineTo(W / 2, H / 2 + r * 0.72); c.lineTo(W / 2 - r, H / 2); c.fill();
    }
    c.restore();
    const pile = document.createElement('canvas');
    pile.width = pile.height = 256;
    const tufts = pile.getContext('2d')!;
    for (let i = 0; i < 4000; i++) {
      tufts.fillStyle = `rgba(${Math.random() > 0.5 ? '255,236,212' : '10,8,8'},${Math.random() * (height ? 0.4 : 0.15)})`;
      tufts.fillRect(Math.random() * 256, Math.random() * 256, 2, 5);
    }
    c.fillStyle = c.createPattern(pile, 'repeat')!;
    c.fillRect(0, 0, W, H);
  };
  return { map: canvasTexture(1536, 1024, c => paint(c, false)), bumpMap: canvasTexture(1536, 1024, c => paint(c, true), false) };
};

/** Near-black marble with gold and white veins. */
export const marble = () => surface(1024, c => {
  c.fillStyle = '#17181a'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 40; i++) blotch(c, 1024, between(80, 260), Math.random() > 0.5 ? '58,60,62' : '4,5,7', between(0.15, 0.4));
  const vein = (x: number, y: number, turn: number, width: number, color: string, steps: number) => {
    for (let i = 0; i < steps; i++) {
      const nx = x + Math.cos(turn) * 16;
      const ny = y + Math.sin(turn) * 16;
      for (const [w, a] of [[width * 5, 0.05], [width, 0.75]]) {
        c.strokeStyle = `rgba(${color},${a * between(0.6, 1)})`; c.lineWidth = w * between(0.5, 1.3);
        c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
      }
      if (width > 0.9 && Math.random() < 0.09) vein(nx, ny, turn + between(-1, 1), width * 0.5, color, Math.floor(steps * 0.4));
      x = nx; y = ny; turn += between(-0.32, 0.32);
    }
  };
  for (let i = 0; i < 9; i++) vein(between(-50, 900), between(-50, 900), between(0.3, 1.1), between(1.2, 3.2), '214,164,92', 74);
  for (let i = 0; i < 12; i++) vein(between(0, 1024), between(0, 1024), between(0, 6), between(0.7, 1.5), '222,214,204', 36);
});

/** Soft round pool of light. */
export const shine = () => canvasTexture(128, 128, c => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#7a7a7a'); g.addColorStop(0.65, '#202020'); g.addColorStop(1, '#000000');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
});

export type Painted = ReturnType<typeof paintSurfaces>;

export const paintSurfaces = () => ({
  timber: timber(),
  limewash: limewash(),
  boards: concrete(),
  hide: leather(),
  weave: cloth(),
  parquet: parquet(),
  rug: rug(),
  marble: marble(),
  masonry: masonry(),
  asphalt: asphalt(),
  roofing: roofing(),
});
