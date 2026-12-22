import * as THREE from 'three';

export interface CubeSatRig {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds a composite 12-part procedural 3U CubeSat oriented with:
 * - Local -Z facing nadir (optical lens & S-band patch point down at Earth)
 * - Local +Y along orbital velocity/panel axis
 * - Local +X cross-track solar wing span
 */
export function buildCubeSatModel(
  solarPanelMap: THREE.CanvasTexture,
  isPrimary: boolean
): CubeSatRig {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Distinct PBR materials with >= 0.25 roughness/metalness contrast
  const aluMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isPrimary ? 0xd0d7e2 : 0x94a3b8,
      metalness: 0.88,
      roughness: 0.28,
    })
  );
  const darkAnodizedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.72,
      roughness: 0.56,
    })
  );
  const goldFoilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      metalness: 0.92,
      roughness: 0.26,
    })
  );
  const solarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: solarPanelMap,
      metalness: 0.45,
      roughness: 0.18,
      emissive: 0x0a1c42,
      emissiveIntensity: 0.25,
    })
  );
  const baffleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.2,
      roughness: 0.88,
    })
  );
  const lensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      emissive: 0x0284c7,
      emissiveIntensity: isPrimary ? 0.5 : 0.2,
    })
  );
  const sbandPatchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.55,
      roughness: 0.38,
    })
  );
  const antennaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.95,
      roughness: 0.2,
    })
  );

  // 1. Primary 3U Bus Core (0.10 x 0.10 x 0.34 proportion)
  const bodyGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.11, 0.34));
  const bodyMesh = new THREE.Mesh(bodyGeo, darkAnodizedMat);
  bodyMesh.castShadow = true;
  group.add(bodyMesh);

  // 2. Gold MLI Avionics Thermal Wrap Band
  const foilGeo = trackGeo(new THREE.BoxGeometry(0.114, 0.114, 0.11));
  const foilMesh = new THREE.Mesh(foilGeo, goldFoilMat);
  foilMesh.position.z = 0.04;
  group.add(foilMesh);

  // 3. Four Machined Corner Guide Rails
  const railGeo = trackGeo(new THREE.BoxGeometry(0.015, 0.015, 0.355));
  const railOffsets: Array<[number, number]> = [
    [-0.056, -0.056],
    [0.056, -0.056],
    [-0.056, 0.056],
    [0.056, 0.056],
  ];
  for (const [rx, ry] of railOffsets) {
    const rail = new THREE.Mesh(railGeo, aluMat);
    rail.position.set(rx, ry, 0);
    group.add(rail);
  }

  // 4. Deployable Solar Wings (+X and -X)
  const wingGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.008, 0.29));
  const hingeGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8));
  hingeGeo.rotateZ(Math.PI / 2);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, solarMat);
    wing.position.set(side * 0.21, 0.01, 0.015);
    group.add(wing);

    const backingGeo = trackGeo(new THREE.BoxGeometry(0.284, 0.005, 0.294));
    const backing = new THREE.Mesh(backingGeo, aluMat);
    backing.position.set(side * 0.21, 0.004, 0.015);
    group.add(backing);

    for (const hz of [-0.08, 0.09]) {
      const hinge = new THREE.Mesh(hingeGeo, goldFoilMat);
      hinge.position.set(side * 0.068, 0.01, hz);
      group.add(hinge);
    }
  }

  // 5. 150 mm Optical Telescope Barrel (Nadir -Z face)
  const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.042, 0.07, 16));
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, baffleMat);
  barrel.position.set(0, 0, -0.185);
  group.add(barrel);

  // 6. Optical Bezel Collar & Sapphire Lens Element
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.036, 0.005, 8, 16));
  const collar = new THREE.Mesh(collarGeo, aluMat);
  collar.position.set(0, 0, -0.218);
  group.add(collar);

  const lensGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.008, 16));
  lensGeo.rotateX(Math.PI / 2);
  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.position.set(0, 0, -0.214);
  group.add(lens);

  // 7. S-Band Patch Antenna (nadir flank)
  const patchGeo = trackGeo(new THREE.BoxGeometry(0.056, 0.056, 0.008));
  const patch = new THREE.Mesh(patchGeo, sbandPatchMat);
  patch.position.set(0, -0.058, -0.09);
  patch.rotation.x = Math.PI / 2;
  group.add(patch);

  // 8. Star Tracker Optical Baffle (+Y side)
  const stGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.02, 0.045, 10));
  const st = new THREE.Mesh(stGeo, baffleMat);
  st.position.set(0.03, 0.075, 0.06);
  st.rotation.z = -0.35;
  group.add(st);

  // 9. Crossed UHF Monopole Whip Antennas (4 thin angled elements at +Z aft)
  const whipGeo = trackGeo(new THREE.CylinderGeometry(0.0022, 0.0022, 0.16, 6));
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const whip = new THREE.Mesh(whipGeo, antennaMat);
    whip.position.set(
      Math.cos(angle) * 0.055,
      Math.sin(angle) * 0.055,
      0.215
    );
    whip.rotation.z = angle - Math.PI / 2;
    whip.rotation.x = 0.65;
    group.add(whip);
  }

  // Scale slightly so the CubeSat silhouette is clearly legible in both close-up & orbital views
  group.scale.setScalar(isPrimary ? 1.55 : 1.05);

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/** Builds a compact multi-part parabolic dish beacon seated flush on Earth's surface (+Y up). */
export function buildGroundStationBeacon(): CubeSatRig {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const baseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.4, roughness: 0.45, emissive: 0x059669, emissiveIntensity: 0.6 })
  );
  const dishMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.65, roughness: 0.25 })
  );

  // Pedestal base
  const pedGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.055, 0.08, 12));
  const ped = new THREE.Mesh(pedGeo, baseMat);
  ped.position.y = 0.04;
  group.add(ped);

  // Parabolic dish via LatheGeometry
  const lathePts = [
    new THREE.Vector2(0.004, 0),
    new THREE.Vector2(0.04, 0.008),
    new THREE.Vector2(0.075, 0.03),
    new THREE.Vector2(0.09, 0.055),
  ];
  const dishGeo = trackGeo(new THREE.LatheGeometry(lathePts, 16));
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.position.y = 0.095;
  dish.rotation.x = 0.35;
  group.add(dish);

  // Coverage halo ring flush on surface
  const ringGeo = trackGeo(new THREE.RingGeometry(0.095, 0.125, 24));
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    ringGeo,
    trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }))
  );
  ring.position.y = 0.008;
  group.add(ring);

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
