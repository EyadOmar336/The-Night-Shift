import * as THREE from 'three';

export interface FacilityTextures {
  floorConcrete: THREE.CanvasTexture;
  floorConcreteRough: THREE.CanvasTexture;
  floorTile: THREE.CanvasTexture;
  floorClinical: THREE.CanvasTexture;
  floorMetal: THREE.CanvasTexture;
  floorHazard: THREE.CanvasTexture;
  wallPanel: THREE.CanvasTexture;
  wallPanelBump: THREE.CanvasTexture;
  wallConcrete: THREE.CanvasTexture;
  ceilingGrid: THREE.CanvasTexture;
  doorSteel: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createFacilityTextures(maxAnisotropy: number): FacilityTextures {
  const rng = seededRand(217);
  const all: THREE.CanvasTexture[] = [];

  // 1. Concrete corridor floor + roughness map
  const [fc, fctx] = makeCanvas(256, 256);
  const [fcr, frctx] = makeCanvas(256, 256);
  fctx.fillStyle = '#333940';
  fctx.fillRect(0, 0, 256, 256);
  frctx.fillStyle = '#b8b8b8';
  frctx.fillRect(0, 0, 256, 256);
  // Subtle slab seams
  fctx.strokeStyle = '#1f2428';
  fctx.lineWidth = 3;
  fctx.strokeRect(2, 2, 124, 124);
  fctx.strokeRect(130, 2, 124, 124);
  fctx.strokeRect(2, 130, 124, 124);
  fctx.strokeRect(130, 130, 124, 124);
  // Grime & scuffs
  for (let i = 0; i < 650; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 1 + rng() * 4;
    const shade = Math.floor(38 + rng() * 34);
    fctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 8}, 0.25)`;
    fctx.fillRect(x, y, r, r);
    const rv = Math.floor(130 + rng() * 90);
    frctx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.35)`;
    frctx.fillRect(x, y, r * 1.4, r * 1.4);
  }
  // Damp puddle gloss spots
  for (let i = 0; i < 5; i++) {
    const px = rng() * 256;
    const py = rng() * 256;
    const rad = 18 + rng() * 32;
    const g = frctx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, 'rgba(60,60,60,0.65)');
    g.addColorStop(1, 'rgba(180,180,180,0)');
    frctx.fillStyle = g;
    frctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  const floorConcrete = finalizeTexture(fc, true, maxAnisotropy);
  const floorConcreteRough = finalizeTexture(fcr, false, maxAnisotropy);
  all.push(floorConcrete, floorConcreteRough);

  // 2. Reception slate/marble checkerboard tiles
  const [ft, ftctx] = makeCanvas(256, 256);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const dark = (x + y) % 2 === 0;
      ftctx.fillStyle = dark ? '#2d3338' : '#4a5259';
      ftctx.fillRect(x * 64, y * 64, 64, 64);
      ftctx.strokeStyle = '#1b1f23';
      ftctx.lineWidth = 2;
      ftctx.strokeRect(x * 64 + 1, y * 64 + 1, 62, 62);
    }
  }
  for (let i = 0; i < 320; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    ftctx.fillStyle = `rgba(20, 24, 28, ${0.08 + rng() * 0.14})`;
    ftctx.fillRect(x, y, 2 + rng() * 5, 2 + rng() * 4);
  }
  const floorTile = finalizeTexture(ft, true, maxAnisotropy);
  all.push(floorTile);

  // 3. Clinical Lab / Medical tiles (muted sickly cool-teal gray)
  const [fcl, fclctx] = makeCanvas(256, 256);
  fclctx.fillStyle = '#475559';
  fclctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const v = Math.floor((rng() - 0.5) * 14);
      fclctx.fillStyle = `rgb(${74 + v}, ${88 + v}, ${92 + v})`;
      fclctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
    }
  }
  fclctx.strokeStyle = '#252d30';
  fclctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    fclctx.beginPath();
    fclctx.moveTo(i, 0);
    fclctx.lineTo(i, 256);
    fclctx.stroke();
    fclctx.beginPath();
    fclctx.moveTo(0, i);
    fclctx.lineTo(256, i);
    fclctx.stroke();
  }
  const floorClinical = finalizeTexture(fcl, true, maxAnisotropy);
  all.push(floorClinical);

  // 4. Industrial metal grating (Generator / Maintenance / Security)
  const [fm, fmctx] = makeCanvas(256, 256);
  fmctx.fillStyle = '#24292e';
  fmctx.fillRect(0, 0, 256, 256);
  fmctx.strokeStyle = '#464f57';
  fmctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      fmctx.beginPath();
      fmctx.moveTo(x + 8, y + 4);
      fmctx.lineTo(x + 24, y + 16);
      fmctx.stroke();
      fmctx.beginPath();
      fmctx.moveTo(x + 24, y + 16);
      fmctx.lineTo(x + 8, y + 28);
      fmctx.stroke();
    }
  }
  // Rust stains
  for (let i = 0; i < 16; i++) {
    const rx = rng() * 256;
    const ry = rng() * 256;
    const g = fmctx.createRadialGradient(rx, ry, 2, rx, ry, 28);
    g.addColorStop(0, 'rgba(105, 58, 32, 0.36)');
    g.addColorStop(1, 'rgba(105, 58, 32, 0)');
    fmctx.fillStyle = g;
    fmctx.fillRect(rx - 28, ry - 28, 56, 56);
  }
  const floorMetal = finalizeTexture(fm, true, maxAnisotropy);
  all.push(floorMetal);

  // 5. Hazard stripe concrete (Emergency Exit zone)
  const [fh, fhctx] = makeCanvas(256, 256);
  fhctx.fillStyle = '#2c3237';
  fhctx.fillRect(0, 0, 256, 256);
  fhctx.fillStyle = '#b9882f';
  for (let i = -256; i < 512; i += 48) {
    fhctx.beginPath();
    fhctx.moveTo(i, 0);
    fhctx.lineTo(i + 24, 0);
    fhctx.lineTo(i - 232, 256);
    fhctx.lineTo(i - 256, 256);
    fhctx.closePath();
    fhctx.fill();
  }
  fhctx.fillStyle = 'rgba(26, 30, 34, 0.58)';
  fhctx.fillRect(0, 0, 256, 256);
  const floorHazard = finalizeTexture(fh, true, maxAnisotropy);
  all.push(floorHazard);

  // 6. Research facility wall panels (upper dirty plaster, teal industrial wainscot, dark baseboard, rivets)
  const [wp, wpctx] = makeCanvas(256, 256);
  const [wpb, wpbctx] = makeCanvas(256, 256);
  wpctx.fillStyle = '#535c62';
  wpctx.fillRect(0, 0, 256, 152);
  // Lower industrial wainscot
  wpctx.fillStyle = '#334147';
  wpctx.fillRect(0, 152, 256, 86);
  // Amber stripe trim
  wpctx.fillStyle = '#996f32';
  wpctx.fillRect(0, 148, 256, 7);
  // Baseboard
  wpctx.fillStyle = '#1b2024';
  wpctx.fillRect(0, 238, 256, 18);

  wpbctx.fillStyle = '#808080';
  wpbctx.fillRect(0, 0, 256, 256);
  wpbctx.fillStyle = '#d0d0d0';
  wpbctx.fillRect(0, 148, 256, 7);

  // Vertical panel seams
  for (let x = 0; x <= 256; x += 64) {
    wpctx.fillStyle = '#252b30';
    wpctx.fillRect(x, 0, 3, 256);
    wpbctx.fillStyle = '#404040';
    wpbctx.fillRect(x, 0, 3, 256);
  }
  // Vertical water stain streaks
  for (let i = 0; i < 18; i++) {
    const sx = rng() * 256;
    const len = 35 + rng() * 140;
    const g = wpctx.createLinearGradient(sx, 0, sx, len);
    g.addColorStop(0, 'rgba(20, 24, 24, 0.36)');
    g.addColorStop(1, 'rgba(20, 24, 24, 0)');
    wpctx.fillStyle = g;
    wpctx.fillRect(sx - 3, 0, 6 + rng() * 8, len);
  }
  const wallPanel = finalizeTexture(wp, true, maxAnisotropy);
  const wallPanelBump = finalizeTexture(wpb, false, maxAnisotropy);
  all.push(wallPanel, wallPanelBump);

  // 7. Raw reinforced wall concrete
  const [wc, wcctx] = makeCanvas(256, 256);
  wcctx.fillStyle = '#3b4046';
  wcctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    const v = Math.floor(42 + rng() * 38);
    wcctx.fillStyle = `rgba(${v}, ${v + 3}, ${v + 5}, 0.28)`;
    wcctx.fillRect(rng() * 256, rng() * 256, 3 + rng() * 8, 2 + rng() * 6);
  }
  const wallConcrete = finalizeTexture(wc, true, maxAnisotropy);
  all.push(wallConcrete);

  // 8. Drop ceiling acoustic grid
  const [cg, cgctx] = makeCanvas(256, 256);
  cgctx.fillStyle = '#2b3035';
  cgctx.fillRect(0, 0, 256, 256);
  cgctx.strokeStyle = '#181c20';
  cgctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    cgctx.beginPath();
    cgctx.moveTo(i, 0);
    cgctx.lineTo(i, 256);
    cgctx.stroke();
    cgctx.beginPath();
    cgctx.moveTo(0, i);
    cgctx.lineTo(256, i);
    cgctx.stroke();
  }
  const ceilingGrid = finalizeTexture(cg, true, maxAnisotropy);
  all.push(ceilingGrid);

  // 9. Reinforced steel door
  const [ds, dsctx] = makeCanvas(256, 256);
  dsctx.fillStyle = '#3e4750';
  dsctx.fillRect(0, 0, 256, 256);
  dsctx.strokeStyle = '#1d2226';
  dsctx.lineWidth = 10;
  dsctx.strokeRect(10, 10, 236, 236);
  // Inset recessed panels
  dsctx.fillStyle = '#323a42';
  dsctx.fillRect(28, 128, 200, 96);
  // Observation slit window frame
  dsctx.fillStyle = '#1a2126';
  dsctx.fillRect(58, 42, 140, 56);
  dsctx.fillStyle = '#2d474d';
  dsctx.fillRect(66, 50, 124, 40);
  // Rivets
  dsctx.fillStyle = '#626d78';
  for (let x = 26; x <= 230; x += 34) {
    dsctx.beginPath();
    dsctx.arc(x, 22, 3, 0, Math.PI * 2);
    dsctx.arc(x, 234, 3, 0, Math.PI * 2);
    dsctx.fill();
  }
  // Caution band
  dsctx.fillStyle = '#a87b2d';
  dsctx.fillRect(22, 114, 212, 8);
  const doorSteel = finalizeTexture(ds, true, maxAnisotropy);
  all.push(doorSteel);

  // 10. Soft radial contact shadow disc
  const [cs, csctx] = makeCanvas(128, 128);
  const sg = csctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sg.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  sg.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)');
  sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csctx.fillStyle = sg;
  csctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(cs);
  contactShadow.needsUpdate = true;
  all.push(contactShadow);

  return {
    floorConcrete,
    floorConcreteRough,
    floorTile,
    floorClinical,
    floorMetal,
    floorHazard,
    wallPanel,
    wallPanelBump,
    wallConcrete,
    ceilingGrid,
    doorSteel,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}

export function createRoomSignTexture(label: string, accent = '#d69e48'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 112);
  ctx.fillStyle = '#12171b';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 100);
  // Subtle inner metallic bezel
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, 484, 84);
  // Corner mounting bolts
  ctx.fillStyle = '#5c6670';
  for (const [bx, by] of [[24, 24], [488, 24], [24, 88], [488, 88]]) {
    ctx.beginPath();
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e8ecef';
  ctx.font = 'bold 42px "Barlow Condensed", "Public Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), 256, 58, 432);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
