import * as THREE from 'three';

/**
 * Simplified real-world coastline polygons [lon, lat] (degrees) for crisp
 * Earth rendering with zero external texture dependencies or 404 risk.
 */
const CONTINENT_POLYGONS: Array<{ color: string; pts: Array<[number, number]> }> = [
  // Eurasia (West to East, including Himalayas & India base)
  {
    color: '#46614d',
    pts: [
      [-9, 36], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 57], [5, 61],
      [14, 68], [28, 71], [42, 67], [60, 69], [78, 72], [104, 76], [130, 72], [160, 69],
      [176, 65], [162, 59], [156, 51], [142, 54], [135, 44], [128, 35], [121, 39],
      [122, 31], [116, 22], [108, 21], [109, 12], [103, 1], [98, 16], [92, 22],
      [88, 22], [80, 14], [77.5, 8.1], [74, 14], [72.5, 21], [68, 23], [61, 25],
      [56, 26], [49, 29], [42, 30], [36, 36], [26, 40], [23, 37], [18, 41], [12, 45],
      [5, 43], [-5, 36],
    ],
  },
  // India & Indo-Gangetic highlight overlay
  {
    color: '#6b7d48',
    pts: [
      [68.2, 23.8], [70.0, 27.2], [73.2, 30.8], [74.5, 33.8], [78.5, 35.0], [82.0, 30.2],
      [88.2, 27.2], [94.8, 28.0], [96.5, 24.5], [92.2, 22.0], [88.4, 21.8], [85.0, 19.6],
      [80.3, 13.0], [77.6, 8.1], [74.8, 12.8], [72.7, 19.0], [70.2, 21.0],
    ],
  },
  // Arid Thar / Rajasthan / Arabia / Sahara belt (non-self-intersecting)
  {
    color: '#9b8763',
    pts: [
      [35, 32], [44, 32], [52, 30], [58, 28], [64, 28], [69, 29], [70, 26], [67, 25],
      [60, 25], [56, 26], [51, 25], [48, 21], [44, 13], [36, 21],
    ],
  },
  // Sri Lanka
  { color: '#4d6f49', pts: [[79.9, 9.7], [81.8, 7.6], [80.7, 5.9], [79.8, 7.2]] },
  // Japan
  { color: '#4d6b52', pts: [[130, 32], [136, 35], [141, 41], [145, 44], [142, 38], [134, 33]] },
  // UK & Ireland
  { color: '#4a6850', pts: [[-6, 50], [-4, 58], [0, 58], [2, 51]] },
  // Sumatra / Java / Borneo / Indonesia
  { color: '#416144', pts: [[95, 5], [105, -6], [116, -8], [114, -6], [103, 0], [97, 3]] },
  { color: '#3f5d42', pts: [[109, -3], [118, -3], [117, 6], [111, 2]] },
  // Africa
  {
    color: '#8f7d57',
    pts: [
      [-17, 15], [-17, 21], [-10, 31], [-5, 35], [10, 37], [12, 33], [24, 32],
      [33, 31], [43, 12], [51, 12], [41, -3], [40, -14], [35, -24], [28, -33],
      [18, -34], [14, -22], [12, -6], [8, 4], [-5, 5], [-14, 10],
    ],
  },
  // Madagascar
  { color: '#6b724d', pts: [[44, -25], [49, -13], [50, -16], [47, -25]] },
  // North America
  {
    color: '#4e6950',
    pts: [
      [-165, 65], [-152, 70], [-125, 70], [-95, 68], [-80, 62], [-64, 60], [-56, 48],
      [-68, 44], [-75, 35], [-81, 25], [-84, 30], [-97, 26], [-96, 18], [-87, 21],
      [-80, 9], [-85, 11], [-105, 20], [-115, 32], [-125, 42], [-134, 56], [-156, 56],
    ],
  },
  // Greenland
  {
    color: '#cdd6de',
    pts: [[-52, 60], [-42, 62], [-20, 72], [-24, 82], [-58, 80], [-62, 71]],
  },
  // South America
  {
    color: '#4a6b49',
    pts: [
      [-78, 9], [-68, 11], [-50, 1], [-35, -6], [-39, -17], [-43, -23], [-54, -34],
      [-65, -45], [-68, -55], [-74, -46], [-71, -18], [-81, -5],
    ],
  },
  // Australia
  {
    color: '#9c7852',
    pts: [
      [114, -22], [128, -14], [142, -11], [153, -26], [149, -37], [137, -35], [115, -34],
    ],
  },
  // Antarctica
  {
    color: '#d4dce3',
    pts: [
      [-180, -72], [-140, -70], [-90, -72], [-50, -68], [0, -71], [50, -68],
      [100, -67], [150, -70], [180, -72], [180, -90], [-180, -90],
    ],
  },
];

// Dense real-world metropolitan night-light clusters [lon, lat, radiusPx, strength]
const CITY_LIGHT_CLUSTERS: Array<[number, number, number, number]> = [
  // Punjab / Delhi-NCR / Indo-Gangetic Plain (highlighted!)
  [75.85, 30.25, 22, 1.0], [77.2, 28.6, 28, 1.0], [75.8, 30.9, 18, 0.9],
  [74.9, 31.6, 16, 0.85], [80.9, 26.8, 22, 0.9], [85.1, 25.6, 18, 0.8],
  [88.3, 22.6, 22, 0.9], [72.8, 19.0, 22, 0.95], [77.6, 13.0, 18, 0.85],
  [80.2, 13.1, 16, 0.8], [78.4, 17.4, 16, 0.8], [72.6, 23.0, 15, 0.75],
  // Pakistan & Middle East
  [73.0, 33.7, 15, 0.75], [74.3, 31.5, 16, 0.8], [67.0, 24.9, 16, 0.75],
  [55.3, 25.2, 14, 0.8], [46.7, 24.7, 14, 0.7], [31.2, 30.0, 18, 0.85],
  // Europe
  [2.3, 48.8, 20, 0.9], [-0.1, 51.5, 20, 0.9], [10.0, 50.5, 24, 0.85],
  [12.5, 41.9, 16, 0.8], [37.6, 55.7, 18, 0.8], [28.9, 41.0, 14, 0.75],
  // East Asia
  [116.4, 39.9, 22, 0.9], [121.5, 31.2, 24, 0.95], [114.1, 22.3, 20, 0.9],
  [139.7, 35.7, 22, 0.95], [126.9, 37.5, 16, 0.85],
  // Americas
  [-74.0, 40.7, 24, 0.95], [-87.6, 41.8, 18, 0.8], [-118.2, 34.0, 22, 0.9],
  [-46.6, -23.5, 18, 0.85], [-58.4, -34.6, 16, 0.75],
];

function lonToX(lon: number, w: number): number {
  return ((lon + 180) / 360) * w;
}

function latToY(lat: number, h: number): number {
  return ((90 - lat) / 180) * h;
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  w: number,
  h: number
): void {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(lonToX(pts[0][0], w), latToY(pts[0][1], h));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(lonToX(pts[i][0], w), latToY(pts[i][1], h));
  }
  ctx.closePath();
}

export interface ProceduralTextureBundle {
  earthDayMap: THREE.CanvasTexture;
  earthNightMap: THREE.CanvasTexture;
  earthRoughMap: THREE.CanvasTexture;
  solarPanelMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralSpaceTextures(
  maxAnisotropy: number
): ProceduralTextureBundle {
  const W = 2048;
  const H = 1024;

  // 1) Day Albedo Texture
  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = W;
  dayCanvas.height = H;
  const dCtx = dayCanvas.getContext('2d')!;

  // Deep ocean bathymetric gradient
  const oceanGrad = dCtx.createLinearGradient(0, 0, 0, H);
  oceanGrad.addColorStop(0.0, '#1c3b5e');
  oceanGrad.addColorStop(0.18, '#102f57');
  oceanGrad.addColorStop(0.5, '#0b2548');
  oceanGrad.addColorStop(0.82, '#102f57');
  oceanGrad.addColorStop(1.0, '#1f3e60');
  dCtx.fillStyle = oceanGrad;
  dCtx.fillRect(0, 0, W, H);

  // Subtle continental shelf glow around Eurasia & India
  for (const poly of CONTINENT_POLYGONS) {
    dCtx.save();
    drawPolygon(dCtx, poly.pts, W, H);
    dCtx.strokeStyle = 'rgba(56, 130, 175, 0.28)';
    dCtx.lineWidth = 10;
    dCtx.stroke();
    dCtx.fillStyle = poly.color;
    dCtx.fill();
    dCtx.strokeStyle = 'rgba(180, 210, 195, 0.22)';
    dCtx.lineWidth = 1.4;
    dCtx.stroke();
    dCtx.restore();
  }

  // Highlight Punjab / Haryana agricultural plains subtly in golden-ochre stubble tone
  dCtx.save();
  const px = lonToX(75.85, W);
  const py = latToY(30.25, H);
  const punjabGlow = dCtx.createRadialGradient(px, py, 2, px, py, 26);
  punjabGlow.addColorStop(0, 'rgba(217, 179, 98, 0.65)');
  punjabGlow.addColorStop(0.6, 'rgba(176, 148, 80, 0.28)');
  punjabGlow.addColorStop(1, 'rgba(176, 148, 80, 0)');
  dCtx.fillStyle = punjabGlow;
  dCtx.beginPath();
  dCtx.arc(px, py, 26, 0, Math.PI * 2);
  dCtx.fill();
  dCtx.restore();

  // Crisp precision lat/lon graticule
  dCtx.strokeStyle = 'rgba(148, 195, 232, 0.16)';
  dCtx.lineWidth = 1;
  for (let lon = -150; lon <= 180; lon += 30) {
    const x = lonToX(lon, W);
    dCtx.beginPath();
    dCtx.moveTo(x, 0);
    dCtx.lineTo(x, H);
    dCtx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = latToY(lat, H);
    dCtx.beginPath();
    dCtx.moveTo(0, y);
    dCtx.lineTo(W, y);
    dCtx.stroke();
  }

  // Equator highlight
  dCtx.strokeStyle = 'rgba(125, 211, 252, 0.26)';
  dCtx.lineWidth = 1.4;
  dCtx.beginPath();
  dCtx.moveTo(0, latToY(0, H));
  dCtx.lineTo(W, latToY(0, H));
  dCtx.stroke();

  // Subtle regional label positioned cleanly south of Sangrur/Delhi beacons
  dCtx.fillStyle = 'rgba(241, 245, 249, 0.62)';
  dCtx.font = '600 18px "Times New Roman", Times, Georgia, serif';
  dCtx.fillText('INDIA', lonToX(74.8, W), latToY(18.5, H));

  // 2) Roughness Map (Oceans satin ~0.50, Land matte ~0.90)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 1024;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(128, 128, 128)'; // ocean satin (eliminates harsh white dot glare)
  rCtx.fillRect(0, 0, 1024, 512);
  rCtx.fillStyle = 'rgb(228, 228, 228)'; // land rough
  for (const poly of CONTINENT_POLYGONS) {
    drawPolygon(rCtx, poly.pts, 1024, 512);
    rCtx.fill();
  }

  // 3) Night City Lights Emissive Map
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = 1024;
  nightCanvas.height = 512;
  const nCtx = nightCanvas.getContext('2d')!;
  nCtx.fillStyle = '#000000';
  nCtx.fillRect(0, 0, 1024, 512);
  for (const [lon, lat, radius, strength] of CITY_LIGHT_CLUSTERS) {
    const x = lonToX(lon, 1024);
    const y = latToY(lat, 512);
    const g = nCtx.createRadialGradient(x, y, 0.5, x, y, radius);
    g.addColorStop(0, `rgba(255, 224, 150, ${0.85 * strength})`);
    g.addColorStop(0.35, `rgba(245, 168, 72, ${0.38 * strength})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    nCtx.fillStyle = g;
    nCtx.beginPath();
    nCtx.arc(x, y, radius, 0, Math.PI * 2);
    nCtx.fill();
  }

  // 4) Procedural Silicon Solar Panel Texture (for 3U CubeSat wings)
  const spCanvas = document.createElement('canvas');
  spCanvas.width = 512;
  spCanvas.height = 256;
  const sCtx = spCanvas.getContext('2d')!;
  sCtx.fillStyle = '#0f2042';
  sCtx.fillRect(0, 0, 512, 256);

  // Subtle cell gradient shimmer
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * 64 + 3;
      const cy = row * 64 + 3;
      const cellGrad = sCtx.createLinearGradient(cx, cy, cx + 58, cy + 58);
      cellGrad.addColorStop(0, '#142a56');
      cellGrad.addColorStop(0.5, '#1d3c7a');
      cellGrad.addColorStop(1, '#10244a');
      sCtx.fillStyle = cellGrad;
      sCtx.fillRect(cx, cy, 58, 58);

      // Silver interconnect busbars
      sCtx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
      sCtx.lineWidth = 1;
      for (let b = 12; b < 58; b += 14) {
        sCtx.beginPath();
        sCtx.moveTo(cx, cy + b);
        sCtx.lineTo(cx + 58, cy + b);
        sCtx.stroke();
      }
      // Corner silver clips
      sCtx.fillStyle = 'rgba(226, 232, 240, 0.7)';
      sCtx.fillRect(cx, cy, 6, 4);
      sCtx.fillRect(cx + 52, cy, 6, 4);
    }
  }

  const earthDayMap = new THREE.CanvasTexture(dayCanvas);
  earthDayMap.colorSpace = THREE.SRGBColorSpace;
  earthDayMap.anisotropy = maxAnisotropy;

  const earthNightMap = new THREE.CanvasTexture(nightCanvas);
  earthNightMap.colorSpace = THREE.SRGBColorSpace;
  earthNightMap.anisotropy = maxAnisotropy;

  const earthRoughMap = new THREE.CanvasTexture(roughCanvas);
  earthRoughMap.colorSpace = THREE.NoColorSpace;
  earthRoughMap.anisotropy = maxAnisotropy;

  const solarPanelMap = new THREE.CanvasTexture(spCanvas);
  solarPanelMap.colorSpace = THREE.SRGBColorSpace;
  solarPanelMap.anisotropy = maxAnisotropy;

  return {
    earthDayMap,
    earthNightMap,
    earthRoughMap,
    solarPanelMap,
    dispose: () => {
      earthDayMap.dispose();
      earthNightMap.dispose();
      earthRoughMap.dispose();
      solarPanelMap.dispose();
    },
  };
}
