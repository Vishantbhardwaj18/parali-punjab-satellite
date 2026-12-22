import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Play,
  Pause,
  SkipForward,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
  RotateCcw,
} from 'lucide-react';
import {
  DAY_SEC,
  GROUND_STATION,
  MissionParams,
  SEASON_DAYS,
  TARGET_DISTRICTS,
  TargetDistrictId,
  getTargetDistrict,
} from '../simulation/constants';
import {
  computeCoverage,
  formatIstClock,
  hasTargetAccess,
  isInEclipse,
  latLonToEcef,
  norm,
  dot,
  satEcef,
  satGeometryToTarget,
} from '../simulation/orbital';
import {
  EARTH_RADIUS_SCENE,
  ORBIT_RADIUS_SCENE,
  latLonToThree,
  offNadirCapHeightScene,
  offNadirGroundRadiusScene,
  satPosThree,
  sunDirThreeEcef,
} from '../three/orbitCoords';
import { createProceduralSpaceTextures } from '../three/earthTextures';
import { buildCubeSatModel, buildGroundStationBeacon } from '../three/buildCubeSat';

export type CameraPreset = 'india' | 'global' | 'cubesat' | 'pole';

interface Orbit3DSimulatorProps {
  params: MissionParams;
  onChangeParams?: (next: MissionParams) => void;
  day?: number;
  timeOfDaySec?: number;
  onChangeTimeOfDaySec?: (t: number) => void;
  isPlaying?: boolean;
  onTogglePlaying?: () => void;
  compact?: boolean;
  isDark?: boolean;
  onToggleTheme?: () => void;
}

// Reusable module-scope math objects (zero per-frame GC allocation)
const _satPos = new THREE.Vector3();
const _satPosNext = new THREE.Vector3();
const _velDir = new THREE.Vector3();
const _nadirDir = new THREE.Vector3();
const _rightDir = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _sunDir = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _gsPos = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const Orbit3DSimulator: React.FC<Orbit3DSimulatorProps> = ({
  params,
  onChangeParams,
  day: propDay,
  timeOfDaySec: propTimeOfDaySec,
  onChangeTimeOfDaySec,
  isPlaying: propIsPlaying,
  onTogglePlaying,
  compact = false,
  isDark = false,
  onToggleTheme,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  const coverage = useMemo(
    () => computeCoverage(params.maxTiltDeg, params.numSatellites, params.targetDistrictId),
    [params.maxTiltDeg, params.numSatellites, params.targetDistrictId]
  );

  // Internal playback state when rendered standalone (non-compact)
  const [internalDay, setInternalDay] = useState<number>(() => {
    const first = coverage.events[0];
    return first !== undefined ? Math.floor(first / DAY_SEC) : 0;
  });
  const [internalTimeSec, setInternalTimeSec] = useState<number>(() => {
    const first = coverage.events[0];
    return first !== undefined ? Math.max(0, (first % DAY_SEC) - 360) : 19200;
  });
  const [internalPlaying, setInternalPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<60 | 300 | 900 | 3600>(300);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(compact ? 'india' : 'india');
  const [showShadowCone, setShowShadowCone] = useState<boolean>(true);
  const [showOrbitRing, setShowOrbitRing] = useState<boolean>(true);
  const [showFootprint, setShowFootprint] = useState<boolean>(true);
  const [dockOpen, setDockOpen] = useState<boolean>(!compact);
  const [webglError, setWebglError] = useState<string | null>(null);

  const activeDay = propDay ?? internalDay;
  const activeTimeSec = propTimeOfDaySec ?? internalTimeSec;
  const activePlaying = propIsPlaying ?? internalPlaying;

  // Refs synced with latest React state so WebGL scene never tears down on updates
  const stateRef = useRef({
    day: activeDay,
    timeSec: activeTimeSec,
    playing: activePlaying,
    speed,
    numSatellites: params.numSatellites,
    maxTiltDeg: params.maxTiltDeg,
    districtId: params.targetDistrictId,
    groundMaskDeg: params.groundMaskDeg,
    showShadowCone,
    showOrbitRing,
    showFootprint,
    cameraPreset,
    transitionActive: false,
  });

  stateRef.current.day = activeDay;
  stateRef.current.timeSec = activeTimeSec;
  stateRef.current.playing = activePlaying;
  stateRef.current.speed = speed;
  stateRef.current.numSatellites = params.numSatellites;
  stateRef.current.maxTiltDeg = params.maxTiltDeg;
  stateRef.current.districtId = params.targetDistrictId;
  stateRef.current.groundMaskDeg = params.groundMaskDeg;
  stateRef.current.showShadowCone = showShadowCone;
  stateRef.current.showOrbitRing = showOrbitRing;
  stateRef.current.showFootprint = showFootprint;

  // Keep UI readout throttled (updates smoothly without spamming React every frame)
  const [hudTimeSec, setHudTimeSec] = useState<number>(activeTimeSec);
  const lastHudSyncRef = useRef<number>(0);

  const setTimeRef = useRef<(t: number) => void>(() => {});
  setTimeRef.current = (t: number) => {
    const wrapped = ((t % DAY_SEC) + DAY_SEC) % DAY_SEC;
    if (onChangeTimeOfDaySec) {
      onChangeTimeOfDaySec(wrapped);
    } else {
      setInternalTimeSec(wrapped);
    }
  };

  const triggerPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    stateRef.current.cameraPreset = preset;
    stateRef.current.transitionActive = true;
  };

  const handleTogglePlay = () => {
    if (onTogglePlaying) onTogglePlaying();
    else setInternalPlaying((p) => !p);
  };

  const handleJumpNextLook = () => {
    const cur = activeDay * DAY_SEC + activeTimeSec;
    const next = coverage.events.find((t) => t > cur + 60) ?? coverage.events[0];
    if (next === undefined) return;
    if (propDay === undefined) {
      setInternalDay(Math.min(SEASON_DAYS - 1, Math.floor(next / DAY_SEC)));
    }
    const newT = Math.max(0, (next % DAY_SEC) - 90);
    setTimeRef.current(newT);
    setHudTimeSec(newT);
    triggerPreset('india');
  };

  // Keyboard shortcut H to toggle Cinema / Zen HUD dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((o) => !o);
      } else if (e.key === ' ') {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Update displayed HUD clock when parent changes time externally
  useEffect(() => {
    setHudTimeSec(activeTimeSec);
  }, [activeTimeSec]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 520);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040710);
    scene.fog = new THREE.FogExp2(0x040710, 0.012);

    // Mandatory procedural studio environment map for crisp metallic CubeSat reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 520),
      0.1,
      200
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.85;
    controls.maxDistance = 30;
    controls.enablePan = false;

    // Cancel camera preset transition as soon as user interacts
    const cancelTransition = () => {
      stateRef.current.transitionActive = false;
    };
    controls.addEventListener('start', cancelTransition);

    // Warm key Sun light + Cool sky/ground hemisphere fill
    const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.75);
    sunLight.castShadow = !isSoftwareGl;
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0f172a, 0.65);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-10, -6, -10);
    scene.add(rimLight);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralSpaceTextures(maxAniso);

    // 1. Starfield via Points (zero GC, fixed seed)
    const starCount = 1400;
    const starPositions = new Float32Array(starCount * 3);
    let seed = 42019;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < starCount; i++) {
      const r = 45 + rand() * 55;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.16,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    scene.add(stars);

    // 2. Earth Globe
    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS_SCENE, 64, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: textures.earthDayMap,
      roughnessMap: textures.earthRoughMap,
      emissiveMap: textures.earthNightMap,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 0.2,
      roughness: 0.92,
      metalness: 0.05,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.receiveShadow = !isSoftwareGl;
    scene.add(earthMesh);

    // 3. Rayleigh Atmosphere Rim Glow (Fresnel ShaderMaterial)
    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS_SCENE * 1.032, 48, 36);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float rim = 1.0 - max(dot(vNormal, vViewDir), 0.0);
          float intensity = pow(rim, 3.2) * 0.72;
          gl_FragColor = vec4(0.28, 0.65, 0.98, intensity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const atmosphere = new THREE.Mesh(atmoGeo, atmoMat);
    scene.add(atmosphere);

    // 4. Cylindrical Eclipse Shadow Volume behind Earth opposite Sun
    const shadowGeo = new THREE.CylinderGeometry(
      EARTH_RADIUS_SCENE * 0.98,
      EARTH_RADIUS_SCENE * 0.98,
      16,
      36,
      1,
      true
    );
    shadowGeo.rotateX(Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shadowCylinder = new THREE.Mesh(shadowGeo, shadowMat);
    scene.add(shadowCylinder);

    // 5. Distant Sun Direction Marker + Line
    const sunSpriteGeo = new THREE.SphereGeometry(0.42, 16, 16);
    const sunSpriteMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const sunMarker = new THREE.Mesh(sunSpriteGeo, sunSpriteMat);
    scene.add(sunMarker);

    // 6. Delhi-NCR Ground Station Multi-Part Dish Beacon
    const gsRig = buildGroundStationBeacon();
    const gsXYZ = latLonToThree(GROUND_STATION.lat, GROUND_STATION.lon, EARTH_RADIUS_SCENE);
    _gsPos.set(gsXYZ[0], gsXYZ[1], gsXYZ[2]);
    gsRig.group.position.copy(_gsPos);
    gsRig.group.quaternion.setFromUnitVectors(_upY, _tmpVec.copy(_gsPos).normalize());
    scene.add(gsRig.group);

    // 7. Target District Beacon Ring
    const targetGroup = new THREE.Group();
    const targetCoreGeo = new THREE.SphereGeometry(0.065, 14, 14);
    const targetCoreMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const targetCore = new THREE.Mesh(targetCoreGeo, targetCoreMat);
    targetCore.position.y = 0.03;
    targetGroup.add(targetCore);

    const targetRingGeo = new THREE.RingGeometry(0.11, 0.145, 28);
    targetRingGeo.rotateX(-Math.PI / 2);
    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const targetRing = new THREE.Mesh(targetRingGeo, targetRingMat);
    targetRing.position.y = 0.012;
    targetGroup.add(targetRing);
    scene.add(targetGroup);

    // 8. Orbital Plane Ring Line (dynamically updated for exact J2 SSO plane at current day/time)
    const ORBIT_SEGMENTS = 128;
    const orbitPositions = new Float32Array((ORBIT_SEGMENTS + 1) * 3);
    const orbitGeo = new THREE.BufferGeometry();
    orbitGeo.setAttribute('position', new THREE.BufferAttribute(orbitPositions, 3));
    const orbitMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
    });
    const orbitLine = new THREE.Line(orbitGeo, orbitMat);
    scene.add(orbitLine);

    // 9. Pool of up to 6 Composite 3U CubeSats
    const satRigs = Array.from({ length: 6 }, (_, i) =>
      buildCubeSatModel(textures.solarPanelMap, i === 0)
    );
    satRigs.forEach((r) => scene.add(r.group));

    // 10. Off-Nadir Access Footprint Cone & Surface Ring (for primary SAT-1)
    const coneGeo = new THREE.ConeGeometry(1, 1, 28, 1, true);
    // Align tip at origin (0,0,0), flaring down toward -Y
    coneGeo.translate(0, -0.5, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const swathCone = new THREE.Mesh(coneGeo, coneMat);
    scene.add(swathCone);

    const footRingGeo = new THREE.RingGeometry(0.94, 1.0, 48);
    footRingGeo.rotateX(-Math.PI / 2);
    const footRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const footRing = new THREE.Mesh(footRingGeo, footRingMat);
    scene.add(footRing);

    // 11. Active RF Downlink Beam & Imaging LOS Beam
    const rfBeamGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const rfBeamMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.95,
    });
    const rfBeam = new THREE.Line(rfBeamGeo, rfBeamMat);
    scene.add(rfBeam);

    const imgBeamGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const imgBeamMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.95,
    });
    const imgBeam = new THREE.Line(imgBeamGeo, imgBeamMat);
    scene.add(imgBeam);

    // Helper: update orbit ring geometry for instantaneous tSec
    let lastOrbitRingSec = -99999;
    const updateOrbitRing = (tAbsSec: number) => {
      const periodSec = 5668.1;
      const posAttr = orbitGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i <= ORBIT_SEGMENTS; i++) {
        const dt = (i / ORBIT_SEGMENTS) * periodSec;
        // Sample in orbital ring fixed to current Earth orientation (ECEF drift shown cleanly)
        const p = satPosThree(tAbsSec + dt, 0);
        posAttr.setXYZ(i, p[0], p[1], p[2]);
      }
      posAttr.needsUpdate = true;
      lastOrbitRingSec = tAbsSec;
    };

    // Helper: update scene geometry & physics for a given time
    let lastDistrictId: TargetDistrictId | null = null;
    const gsEcefVec = latLonToEcef(GROUND_STATION.lat, GROUND_STATION.lon);

    const applyScenePhysics = (tAbsSec: number) => {
      const st = stateRef.current;

      // Update Sun & lighting vector
      const sd = sunDirThreeEcef(tAbsSec);
      _sunDir.set(sd[0], sd[1], sd[2]).normalize();
      sunLight.position.copy(_sunDir).multiplyScalar(28);
      sunMarker.position.copy(_sunDir).multiplyScalar(19);

      // Update Eclipse Shadow Cylinder behind Earth
      shadowCylinder.visible = st.showShadowCone;
      if (st.showShadowCone) {
        shadowCylinder.position.copy(_sunDir).multiplyScalar(-8.2);
        shadowCylinder.lookAt(0, 0, 0);
      }

      // Update Target District marker position if changed
      if (lastDistrictId !== st.districtId) {
        const dist = getTargetDistrict(st.districtId);
        const tXYZ = latLonToThree(dist.lat, dist.lon, EARTH_RADIUS_SCENE);
        _targetPos.set(tXYZ[0], tXYZ[1], tXYZ[2]);
        targetGroup.position.copy(_targetPos);
        targetGroup.quaternion.setFromUnitVectors(_upY, _tmpVec.copy(_targetPos).normalize());
        lastDistrictId = st.districtId;
      }

      // Orbit ring toggle & periodic update (every 30 s simulated time keeps curve smooth & fast)
      orbitLine.visible = st.showOrbitRing;
      if (st.showOrbitRing && Math.abs(tAbsSec - lastOrbitRingSec) > 30) {
        updateOrbitRing(tAbsSec);
      }

      // Update N CubeSats
      let activeRfSatPos: THREE.Vector3 | null = null;
      const dist = getTargetDistrict(st.districtId);
      const targetEcefVec = latLonToEcef(dist.lat, dist.lon);
      let primaryInAccess = false;
      let primaryInCone = false;

      for (let k = 0; k < 6; k++) {
        const rig = satRigs[k];
        if (k >= st.numSatellites) {
          rig.group.visible = false;
          continue;
        }
        rig.group.visible = true;
        const u0 = (2 * Math.PI * k) / st.numSatellites;
        const pNow = satPosThree(tAbsSec, u0);
        const pNext = satPosThree(tAbsSec + 10, u0);
        _satPos.set(pNow[0], pNow[1], pNow[2]);
        _satPosNext.set(pNext[0], pNext[1], pNext[2]);

        rig.group.position.copy(_satPos);

        // Build proper right-handed LVLH attitude frame (det = +1):
        // Z = +radial (up to space), so local -Z (150mm optical barrel) faces EXACTLY nadir into Earth!
        _nadirDir.copy(_satPos).negate().normalize();
        const radialOut = _tmpVec.copy(_nadirDir).negate();
        _velDir.subVectors(_satPosNext, _satPos).normalize();
        _rightDir.crossVectors(_velDir, radialOut).normalize(); // X = vel × radial (right-handed cross-track)
        _velDir.crossVectors(radialOut, _rightDir).normalize(); // Y = radial × X (orthogonalized along-track)
        // Verify det([X, Y, Z]) = (X × Y) · Z = radialOut · radialOut = +1
        _basisMat.makeBasis(_rightDir, _velDir, radialOut);
        rig.group.quaternion.setFromRotationMatrix(_basisMat);

        // Check GS pass elevation mask
        const pEcef = satEcef(tAbsSec, u0);
        const qGs: [number, number, number] = [
          pEcef[0] - gsEcefVec[0],
          pEcef[1] - gsEcefVec[1],
          pEcef[2] - gsEcefVec[2],
        ];
        const qLen = norm(qGs);
        const gsElDeg =
          (Math.asin(Math.max(-1, Math.min(1, dot(qGs, gsEcefVec) / (6371e3 * qLen)))) * 180) /
          Math.PI;
        if (gsElDeg >= st.groundMaskDeg && !activeRfSatPos) {
          activeRfSatPos = _satPos.clone();
        }

        if (k === 0) {
          const access = hasTargetAccess(tAbsSec, u0, st.maxTiltDeg, st.districtId);
          primaryInAccess = access;
          const geom = satGeometryToTarget(pEcef, targetEcefVec);
          primaryInCone = geom.etaDeg <= st.maxTiltDeg && geom.satElevDeg >= 45;
        }
      }

      // Primary SAT-1 footprint cone & ring
      const p0 = satPosThree(tAbsSec, 0);
      _satPos.set(p0[0], p0[1], p0[2]);
      _nadirDir.copy(_satPos).negate().normalize();
      const capHeight = offNadirCapHeightScene(st.maxTiltDeg);
      const footRadius = offNadirGroundRadiusScene(st.maxTiltDeg);
      const coneHeight = Math.max(0.2, ORBIT_RADIUS_SCENE - capHeight);

      swathCone.visible = st.showFootprint;
      footRing.visible = st.showFootprint;
      if (st.showFootprint) {
        swathCone.position.copy(_satPos);
        swathCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), _nadirDir);
        swathCone.scale.set(footRadius, coneHeight, footRadius);

        footRing.position.copy(_satPos).normalize().multiplyScalar(capHeight + 0.025);
        footRing.quaternion.setFromUnitVectors(_upY, _tmpVec.copy(_satPos).normalize());
        footRing.scale.set(footRadius, footRadius, 1);

        const colorHex = primaryInAccess ? 0x10b981 : primaryInCone ? 0xf59e0b : 0x38bdf8;
        coneMat.color.setHex(colorHex);
        footRingMat.color.setHex(colorHex);
      }

      // Active RF Link Beam (Delhi-NCR GS -> passing CubeSat)
      if (activeRfSatPos) {
        rfBeam.visible = true;
        const arr = rfBeamGeo.getAttribute('position') as THREE.BufferAttribute;
        arr.setXYZ(0, _gsPos.x, _gsPos.y, _gsPos.z);
        arr.setXYZ(1, activeRfSatPos.x, activeRfSatPos.y, activeRfSatPos.z);
        arr.needsUpdate = true;
      } else {
        rfBeam.visible = false;
      }

      // Active Target Imaging Beam (SAT-1 -> Sangrur/Target when in access)
      if (primaryInAccess) {
        imgBeam.visible = true;
        const arr = imgBeamGeo.getAttribute('position') as THREE.BufferAttribute;
        arr.setXYZ(0, _satPos.x, _satPos.y, _satPos.z);
        arr.setXYZ(1, _targetPos.x, _targetPos.y, _targetPos.z);
        arr.needsUpdate = true;
      } else {
        imgBeam.visible = false;
      }
    };

    // Helper: set desired camera position for preset
    const computePresetPose = (preset: CameraPreset, tAbsSec: number) => {
      if (preset === 'india') {
        const indiaXYZ = latLonToThree(26.5, 76.5, 14.8);
        _desiredCamPos.set(indiaXYZ[0] + 1.8, indiaXYZ[1] + 2.4, indiaXYZ[2] - 0.6);
        const tXYZ = latLonToThree(27.5, 76.5, EARTH_RADIUS_SCENE * 0.36);
        _desiredTarget.set(tXYZ[0], tXYZ[1], tXYZ[2]);
      } else if (preset === 'global') {
        const gXYZ = latLonToThree(18, 62, 20.5);
        _desiredCamPos.set(gXYZ[0], gXYZ[1], gXYZ[2]);
        _desiredTarget.set(0, 0, 0);
      } else if (preset === 'pole') {
        _desiredCamPos.set(2.5, 19.5, 2.5);
        _desiredTarget.set(0, 0, 0);
      } else if (preset === 'cubesat') {
        const p0 = satPosThree(tAbsSec, 0);
        const pNext = satPosThree(tAbsSec + 10, 0);
        _satPos.set(p0[0], p0[1], p0[2]);
        _satPosNext.set(pNext[0], pNext[1], pNext[2]);
        _velDir.subVectors(_satPosNext, _satPos).normalize();
        const radial = _tmpVec.copy(_satPos).normalize();
        _rightDir.crossVectors(_velDir, radial).normalize();
        _desiredCamPos
          .copy(_satPos)
          .addScaledVector(radial, -0.35)
          .addScaledVector(_rightDir, 1.05)
          .addScaledVector(_velDir, -0.58);
        _desiredTarget.copy(_satPos);
      }
    };

    // Apply initial pose immediately on mount so frame 1 is framed cleanly
    const t0 = stateRef.current.day * DAY_SEC + stateRef.current.timeSec;
    updateOrbitRing(t0);
    applyScenePhysics(t0);
    computePresetPose(stateRef.current.cameraPreset, t0);
    camera.position.copy(_desiredCamPos);
    controls.target.copy(_desiredTarget);
    controls.update();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Resize Observer
    const handleResize = () => {
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 520);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Paced animation loop (software WebGL safe via afterDraw(tick))
    let frameId = 0;
    let disposed = false;
    let prevNow = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min(0.1, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;

      const st = stateRef.current;
      let tLocal = st.timeSec;
      if (st.playing) {
        tLocal = ((tLocal + delta * st.speed) % DAY_SEC + DAY_SEC) % DAY_SEC;
        st.timeSec = tLocal;
        setTimeRef.current(tLocal);
        if (now - lastHudSyncRef.current > 180) {
          setHudTimeSec(tLocal);
          lastHudSyncRef.current = now;
        }
      }

      const tAbs = st.day * DAY_SEC + tLocal;
      applyScenePhysics(tAbs);

      // Smooth damped camera preset transitions or CubeSat tracking
      if (st.transitionActive || st.cameraPreset === 'cubesat') {
        computePresetPose(st.cameraPreset, tAbs);
        const dampLambda = st.cameraPreset === 'cubesat' && !st.transitionActive ? 8.0 : 4.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, dampLambda, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, dampLambda, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, dampLambda, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, dampLambda, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, dampLambda, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, dampLambda, delta);
        if (st.transitionActive && camera.position.distanceTo(_desiredCamPos) < 0.04) {
          st.transitionActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelTransition);
      controls.dispose();
      textures.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      sunSpriteGeo.dispose();
      sunSpriteMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      targetCoreGeo.dispose();
      targetCoreMat.dispose();
      targetRingGeo.dispose();
      targetRingMat.dispose();
      orbitGeo.dispose();
      orbitMat.dispose();
      coneGeo.dispose();
      coneMat.dispose();
      footRingGeo.dispose();
      footRingMat.dispose();
      rfBeamGeo.dispose();
      rfBeamMat.dispose();
      imgBeamGeo.dispose();
      imgBeamMat.dispose();
      gsRig.dispose();
      satRigs.forEach((r) => r.dispose());
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  // Compute live instant telemetry readouts from exact orbital physics
  const curAbsSec = activeDay * DAY_SEC + hudTimeSec;
  const curSunlit = !isInEclipse(curAbsSec, 0);
  const district = getTargetDistrict(params.targetDistrictId);
  const curTargetAccess = hasTargetAccess(curAbsSec, 0, params.maxTiltDeg, params.targetDistrictId);
  const pEcef0 = satEcef(curAbsSec, 0);
  const gsEcef0 = latLonToEcef(GROUND_STATION.lat, GROUND_STATION.lon);
  const qGs0: [number, number, number] = [
    pEcef0[0] - gsEcef0[0],
    pEcef0[1] - gsEcef0[1],
    pEcef0[2] - gsEcef0[2],
  ];
  const gsElevDeg =
    (Math.asin(Math.max(-1, Math.min(1, dot(qGs0, gsEcef0) / (6371e3 * norm(qGs0))))) * 180) /
    Math.PI;
  const curGsLink = gsElevDeg >= params.groundMaskDeg;

  const containerClass = compact
    ? 'relative h-[400px] w-full overflow-hidden rounded-lg border border-slate-200 bg-[#040710] dark:border-slate-800'
    : 'relative min-h-[540px] h-[calc(100vh-148px)] max-h-[760px] w-full overflow-hidden rounded-xl border border-slate-300 bg-[#040710] dark:border-slate-800';

  return (
    <div className={containerClass} data-testid="orbit-3d-viewport">
      {/* Isolated WebGL canvas mount — sibling HUD never overlaps mount ref */}
      <div ref={mountRef} className="h-full w-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950 p-6 text-center text-sm text-slate-200">
          {webglError}
        </div>
      )}

      {/* Minimal Top-Left Mission Telemetry Badge (No backdrop-blur over WebGL, no pulsating dots) */}
      <div className="pointer-events-none absolute top-3 left-3 max-w-[290px] rounded-md border border-white/15 bg-slate-950/82 px-3 py-2 text-xs text-slate-100">
        <div className="flex items-center justify-between gap-4">
          <span className="font-semibold tracking-tight text-white">PARALI-Sat 3D Orbit</span>
          <span className="font-mono text-sky-300">{formatIstClock(curAbsSec)}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-300">
          <span>Day {activeDay}</span>
          <span>{params.numSatellites} Sat · ±{params.maxTiltDeg}°</span>
          <span>{curSunlit ? 'Sunlight' : 'Eclipse'}</span>
          <span className={curTargetAccess ? 'text-amber-300 font-semibold' : ''}>
            {curTargetAccess ? `Imaging ${district.shortName}` : curGsLink ? 'S-Band Link' : 'Transit'}
          </span>
        </div>
      </div>

      {/* Collapsible Single Bottom Control Dock (Zero Left/Right Side Occlusion) */}
      <div className="absolute bottom-3 left-1/2 z-10 w-[min(940px,calc(100%-24px))] -translate-x-1/2 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((o) => !o)}
          aria-expanded={dockOpen}
          className="mb-1 inline-flex items-center gap-1 rounded-md border border-white/20 bg-slate-950/88 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-900"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{dockOpen ? 'Hide Controls (H)' : 'Show Controls (H)'}</span>
        </button>

        {dockOpen && (
          <div className="w-full rounded-lg border border-white/20 bg-slate-950/90 px-3.5 py-2.5 text-xs text-slate-100">
            {/* Row 1: Playback, Time Scrubber, Camera Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-1 rounded bg-sky-600 px-2.5 py-1.5 font-medium text-white hover:bg-sky-500 whitespace-nowrap shrink-0"
                >
                  {activePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{activePlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleJumpNextLook}
                  className="inline-flex items-center gap-1 rounded border border-white/20 bg-slate-900 px-2 py-1.5 text-slate-100 hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Next Look</span>
                </button>
                <div className="inline-flex rounded border border-white/15 bg-slate-900 p-0.5">
                  {([60, 300, 900, 3600] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`rounded px-1.5 py-1 font-mono text-[11px] whitespace-nowrap shrink-0 ${
                        speed === sp ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1" role="group" aria-label="3D camera viewpoints">
                {(
                  [
                    { id: 'india', label: 'India' },
                    { id: 'cubesat', label: 'CubeSat 3U' },
                    { id: 'global', label: 'Global SSO' },
                    { id: 'pole', label: 'Polar' },
                  ] as Array<{ id: CameraPreset; label: string }>
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => triggerPreset(cam.id)}
                    className={`rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      cameraPreset === cam.id
                        ? 'border-sky-400 bg-sky-600/80 text-white'
                        : 'border-white/15 bg-slate-900 text-slate-300 hover:border-white/35 hover:text-white'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
                {onToggleTheme && !compact && (
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                    className="ml-1 inline-flex items-center rounded border border-white/15 bg-slate-900 p-1.5 text-slate-200 hover:bg-slate-800"
                  >
                    {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Scrubber + Constellation & Overlay Toggles */}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/12 pt-2">
              <div className="flex min-w-[180px] flex-1 items-center gap-2">
                <label htmlFor={`ctl-3d-time-${compact ? 'c' : 'f'}`} className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
                  24h
                </label>
                <input
                  id={`ctl-3d-time-${compact ? 'c' : 'f'}`}
                  type="range"
                  min={0}
                  max={86399}
                  step={30}
                  value={Math.floor(hudTimeSec)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setTimeRef.current(val);
                    setHudTimeSec(val);
                  }}
                  className="flex-1"
                />
              </div>

              {onChangeParams && !compact && (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-300">Target</span>
                    <select
                      value={params.targetDistrictId}
                      onChange={(e) =>
                        onChangeParams({ ...params, targetDistrictId: e.target.value as TargetDistrictId })
                      }
                      className="rounded border border-white/20 bg-slate-900 px-1.5 py-0.5 text-[11px] text-white"
                    >
                      {TARGET_DISTRICTS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                    <span>Sats: <b className="font-mono text-white">{params.numSatellites}</b></span>
                    <input
                      type="range"
                      min={1}
                      max={6}
                      step={1}
                      value={params.numSatellites}
                      onChange={(e) =>
                        onChangeParams({ ...params, numSatellites: Number(e.target.value) })
                      }
                      className="w-14"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                    <span>Tilt: <b className="font-mono text-white">±{params.maxTiltDeg}°</b></span>
                    <input
                      type="range"
                      min={5}
                      max={40}
                      step={1}
                      value={params.maxTiltDeg}
                      onChange={(e) =>
                        onChangeParams({ ...params, maxTiltDeg: Number(e.target.value) })
                      }
                      className="w-14"
                    />
                  </label>
                </>
              )}

              <div className="flex items-center gap-2 text-[11px]">
                <label className="inline-flex cursor-pointer items-center gap-1 text-slate-300">
                  <input
                    type="checkbox"
                    checked={showOrbitRing}
                    onChange={(e) => setShowOrbitRing(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>Orbit</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 text-slate-300">
                  <input
                    type="checkbox"
                    checked={showFootprint}
                    onChange={(e) => setShowFootprint(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>Swath</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 text-slate-300">
                  <input
                    type="checkbox"
                    checked={showShadowCone}
                    onChange={(e) => setShowShadowCone(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>Eclipse</span>
                </label>
                <button
                  type="button"
                  onClick={() => triggerPreset('india')}
                  title="Reset Camera"
                  className="inline-flex items-center rounded border border-white/15 bg-slate-900 p-1 text-slate-300 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
