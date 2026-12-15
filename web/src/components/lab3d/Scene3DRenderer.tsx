"use client";

import React, {
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  Grid,
  Lightformer,
  Line,
  OrbitControls,
  PerspectiveCamera,
} from "@react-three/drei";
import * as THREE from "three";
import {
  Eye,
  EyeOff,
  GitCompare,
  Image as ImageIcon,
  Layers,
  Maximize2,
  MessageCircleQuestion,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Tag,
} from "lucide-react";
import type {
  ParametricCurve3D,
  Scene3DSpec,
  VectorArrow3D,
} from "@contracts/moduleSpec";
import {
  evaluateSourceEquations,
  safeEvalNumber,
  safeEvalVec3,
  sampleParametricCurve,
} from "@/lib/math/evalMath";
import { runSocratesTurn } from "@/lib/voice/socratesEngine";
import { useStudioStore } from "@/store/useStudioStore";
import { getOpticalBreadboardTextures } from "./proceduralMaterials";
import { RealisticPartMesh } from "./RealisticPartMesh";

interface CameraRigProps {
  sceneSpec: Scene3DSpec;
  presetName: string;
  flyNonce: number;
}

function CameraRig({ sceneSpec, presetName, flyNonce }: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const desiredPos = useRef(new THREE.Vector3(6, 4.5, 9));
  const desiredTarget = useRef(new THREE.Vector3(0, 1, 0));
  const isFlying = useRef(false);

  const activePreset =
    sceneSpec.camera_presets[presetName] ??
    sceneSpec.camera_presets[sceneSpec.default_camera_preset];

  useEffect(() => {
    if (!activePreset) return;
    desiredPos.current.set(...activePreset.position);
    desiredTarget.current.set(...activePreset.target);
    isFlying.current = true;
  }, [activePreset, flyNonce]);

  useFrame((_state, delta) => {
    const controls = controlsRef.current;
    if (!isFlying.current || !controls) return;
    const cam = controls.object;
    const alpha = Math.min(1, delta * 5.5);
    cam.position.lerp(desiredPos.current, alpha);
    controls.target.lerp(desiredTarget.current, alpha);
    controls.update();

    if (
      cam.position.distanceTo(desiredPos.current) < 0.04 &&
      controls.target.distanceTo(desiredTarget.current) < 0.04
    ) {
      isFlying.current = false;
    }
  });

  return (
    <>
      <PerspectiveCamera makeDefault fov={activePreset?.fov ?? 45} />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        onStart={() => {
          isFlying.current = false;
        }}
      />
    </>
  );
}

function LabStageEnvironment({
  moduleId,
  sceneSpec,
  params,
}: {
  moduleId: string;
  sceneSpec: Scene3DSpec;
  params: Record<string, number>;
}) {
  const isSpaceOrAtomic =
    moduleId.includes("orbital") || moduleId.includes("bohr");

  const benchTextures = useMemo(
    () => (isSpaceOrAtomic ? null : getOpticalBreadboardTextures()),
    [isSpaceOrAtomic],
  );

  const starPositions = useMemo(() => {
    if (!isSpaceOrAtomic) return null;
    const count = 240;
    const coords = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const seed = (i + 1) * 97.31;
      const r = 12 + (seed % 14);
      const theta = ((seed * 1.618) % 1) * Math.PI * 2;
      const phi = Math.acos(2 * (((seed * 0.713) % 1) || 0.5) - 1);
      coords[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      coords[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      coords[i * 3 + 2] = r * Math.cos(phi);
    }
    return coords;
  }, [isSpaceOrAtomic]);

  const starGeom = useMemo(() => {
    if (!starPositions) return null;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    return geom;
  }, [starPositions]);

  useEffect(() => {
    return () => {
      starGeom?.dispose();
    };
  }, [starGeom]);

  const benchTopY = useMemo(() => {
    if (isSpaceOrAtomic) return -0.05;
    let lowest = 0;
    for (const part of sceneSpec.parts) {
      const bottom = part.position[1] - Math.abs(part.scale[1]) * 0.5;
      if (bottom < lowest) lowest = bottom;
    }
    for (const curve of sceneSpec.parametric_curves) {
      const pts = sampleParametricCurve(curve, params);
      for (const pt of pts) {
        if (pt[1] < lowest) lowest = pt[1];
      }
    }
    return Math.max(-1.6, Math.min(-0.04, lowest - 0.12));
  }, [isSpaceOrAtomic, params, sceneSpec]);

  return (
    <>
      {/* Procedural Studio Lightbox Reflections (zero external HDR CDN dependency) */}
      <Environment resolution={256} frames={1} environmentIntensity={0.88}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#F8FAFC"
          position={[0, 8, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[10, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.7}
          color="#FFF3DB"
          position={[8, 4, 4]}
          rotation={[0, -Math.PI / 2.4, 0]}
          scale={[6, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color={sceneSpec.lighting.rim_light_color}
          position={[-8, 3, -5]}
          rotation={[0, Math.PI / 2.2, 0]}
          scale={[7, 3.5, 1]}
        />
        <Lightformer
          form="ring"
          intensity={0.9}
          color="#38BDF8"
          position={[0, 5, -8]}
          scale={5}
        />
      </Environment>

      {/* Three-point precision optical studio rig */}
      <ambientLight intensity={sceneSpec.lighting.ambient_intensity * 0.85} />
      <hemisphereLight args={["#CBD5E1", "#0F172A", 0.45]} />
      <directionalLight
        position={sceneSpec.lighting.key_light_position}
        intensity={sceneSpec.lighting.key_light_intensity * 1.15}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={28}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
      />
      <directionalLight
        position={[-7, 5, -6]}
        intensity={1.05}
        color={sceneSpec.lighting.rim_light_color}
      />

      {isSpaceOrAtomic ? (
        <>
          {starGeom && (
            <points geometry={starGeom}>
              <pointsMaterial
                color="#E2E8F0"
                size={0.08}
                transparent
                opacity={0.75}
                sizeAttenuation
              />
            </points>
          )}
          <Grid
            args={[22, 22]}
            cellSize={1}
            cellThickness={0.55}
            cellColor="#1E293B"
            sectionSize={4}
            sectionThickness={1.0}
            sectionColor="#334155"
            fadeDistance={22}
            fadeStrength={1.3}
            position={[0, benchTopY, 0]}
          />
        </>
      ) : (
        <group>
          {/* Machined Slate Optical Breadboard Lab Table */}
          <mesh
            position={[0, benchTopY - 0.11, 0]}
            receiveShadow
          >
            <boxGeometry args={[13.6, 0.22, 8.8]} />
            <meshPhysicalMaterial
              map={benchTextures?.map ?? null}
              bumpMap={benchTextures?.bumpMap ?? null}
              bumpScale={0.015}
              roughnessMap={benchTextures?.roughnessMap ?? null}
              color={benchTextures ? "#FFFFFF" : "#181D27"}
              metalness={0.55}
              roughness={0.42}
              clearcoat={0.22}
              envMapIntensity={0.85}
            />
          </mesh>
          {/* Brushed aluminum anodized outer trim bezel */}
          <mesh position={[0, benchTopY - 0.13, 0]}>
            <boxGeometry args={[13.84, 0.16, 9.04]} />
            <meshPhysicalMaterial
              color="#334155"
              metalness={0.88}
              roughness={0.26}
            />
          </mesh>
          <ContactShadows
            position={[0, benchTopY + 0.004, 0]}
            opacity={0.48}
            scale={15}
            blur={2.2}
            far={5.5}
            resolution={256}
            color="#020617"
          />
        </group>
      )}
    </>
  );
}

interface DynamicVectorArrowProps {
  arrow: VectorArrow3D;
  smoothParamsRef: React.MutableRefObject<Record<string, number>>;
  fallbackParams: Record<string, number>;
  progressRef: React.MutableRefObject<number>;
  isHighlighted: boolean;
}

function DynamicVectorArrow({
  arrow,
  smoothParamsRef,
  fallbackParams,
  progressRef,
  isHighlighted,
}: DynamicVectorArrowProps) {
  const groupRef = useRef<THREE.Group>(null);
  const shaftRef = useRef<THREE.Mesh>(null);
  const headRef = useRef<THREE.Mesh>(null);

  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const dirVec = useMemo(() => new THREE.Vector3(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);

  useFrame(() => {
    if (!groupRef.current || !shaftRef.current || !headRef.current) return;
    const activeParams =
      Object.keys(smoothParamsRef.current).length > 0
        ? smoothParamsRef.current
        : fallbackParams;
    const scope = { ...activeParams, progress: progressRef.current };
    const origin = safeEvalVec3(arrow.origin_expr, scope, [0, 0, 0]);
    const dir = safeEvalVec3(arrow.direction_expr, scope, [0, 1, 0]);

    dirVec.set(dir[0], dir[1], dir[2]);
    const rawMag = dirVec.length();
    const displayLen = Math.min(4.2, rawMag * arrow.scale_factor);

    if (rawMag < 1e-4 || displayLen < 0.04) {
      groupRef.current.visible = false;
      return;
    }

    groupRef.current.visible = true;
    groupRef.current.position.set(origin[0], origin[1], origin[2]);

    dirVec.normalize();
    quat.setFromUnitVectors(upVec, dirVec);
    groupRef.current.quaternion.copy(quat);

    const headLen = Math.min(0.26, displayLen * 0.35);
    const shaftLen = Math.max(0.02, displayLen - headLen);

    shaftRef.current.scale.set(1, shaftLen, 1);
    shaftRef.current.position.set(0, shaftLen / 2, 0);
    headRef.current.scale.set(1, headLen, 1);
    headRef.current.position.set(0, shaftLen + headLen / 2, 0);
  });

  const radius = isHighlighted ? 0.05 : 0.036;

  return (
    <group ref={groupRef}>
      <mesh ref={shaftRef} castShadow>
        <cylinderGeometry args={[radius, radius, 1, 20]} />
        <meshPhysicalMaterial
          color={arrow.color}
          emissive={arrow.color}
          emissiveIntensity={isHighlighted ? 1.2 : 0.52}
          metalness={0.55}
          roughness={0.2}
          clearcoat={0.75}
        />
      </mesh>
      <mesh ref={headRef} castShadow>
        <coneGeometry args={[radius * 2.45, 1, 24]} />
        <meshPhysicalMaterial
          color={arrow.color}
          emissive={arrow.color}
          emissiveIntensity={isHighlighted ? 1.3 : 0.65}
          metalness={0.65}
          roughness={0.18}
          clearcoat={0.85}
        />
      </mesh>
    </group>
  );
}

interface DynamicCurveProps {
  curve: ParametricCurve3D;
  params: Record<string, number>;
  previousParams: Record<string, number> | null;
  progressRef: React.MutableRefObject<number>;
  isHighlighted: boolean;
}

function DynamicCurve({
  curve,
  params,
  previousParams,
  progressRef,
  isHighlighted,
}: DynamicCurveProps) {
  const points = useMemo(
    () => sampleParametricCurve(curve, params),
    [curve, params],
  );
  const ghostPoints = useMemo(() => {
    if (!previousParams) return null;
    return sampleParametricCurve(curve, previousParams);
  }, [curve, previousParams]);

  const markerRefs = useRef<Array<THREE.Group | null>>([]);
  const tracerOffsets = [0, 0.33, 0.66];

  const isClosedLoop = useMemo(() => {
    if (points.length < 3) return false;
    const first = points[0];
    const last = points[points.length - 1];
    return Math.hypot(first[0] - last[0], first[1] - last[1], first[2] - last[2]) < 0.28;
  }, [points]);

  const isDashedGuide = curve.id.startsWith("dashed_");
  const isOpticalBeam =
    curve.id.includes("beam") || curve.id.startsWith("ray_");
  const isBohrRefRing = curve.id.startsWith("shell_");

  const tubeGeometry = useMemo(() => {
    if (isDashedGuide || points.length < 2) return null;
    const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const spline = new THREE.CatmullRomCurve3(vecs, isClosedLoop);
    const radius = isBohrRefRing
      ? 0.015
      : isOpticalBeam
        ? isHighlighted
          ? 0.048
          : 0.036
        : isHighlighted
          ? 0.044
          : 0.028;
    return new THREE.TubeGeometry(
      spline,
      Math.max(32, Math.min(140, points.length)),
      radius,
      12,
      isClosedLoop,
    );
  }, [isBohrRefRing, isClosedLoop, isDashedGuide, isHighlighted, isOpticalBeam, points]);

  useEffect(() => {
    return () => {
      tubeGeometry?.dispose();
    };
  }, [tubeGeometry]);

  useFrame(({ clock }) => {
    if (!curve.marker_sphere || points.length < 2) return;
    const tClock = clock.getElapsedTime();
    for (let m = 0; m < tracerOffsets.length; m++) {
      const grp = markerRefs.current[m];
      if (!grp) continue;
      const phase = (progressRef.current + tracerOffsets[m]) % 1;
      const idx = Math.min(
        points.length - 1,
        Math.max(0, Math.floor(phase * (points.length - 1))),
      );
      const pt = points[idx];
      grp.position.set(pt[0], pt[1], pt[2]);
      const pulse = m === 0 ? 1.15 + 0.16 * Math.sin(tClock * 5) : 0.76;
      grp.scale.setScalar(pulse);
    }
  });

  if (points.length < 2) return null;

  return (
    <group>
      {ghostPoints && ghostPoints.length >= 2 && (
        <Line
          points={ghostPoints}
          color="#94A3B8"
          lineWidth={1.75}
          dashed
          dashSize={0.22}
          gapSize={0.14}
          transparent
          opacity={0.55}
        />
      )}
      {isDashedGuide ? (
        <Line
          points={points}
          color={curve.color}
          lineWidth={2}
          dashed
          dashSize={0.18}
          gapSize={0.12}
          transparent
          opacity={0.75}
        />
      ) : (
        <>
          {tubeGeometry && (
            <mesh geometry={tubeGeometry} castShadow={!isOpticalBeam && !isBohrRefRing}>
              <meshPhysicalMaterial
                color={curve.color}
                emissive={curve.color}
                emissiveIntensity={
                  isOpticalBeam
                    ? 1.35
                    : isBohrRefRing
                      ? 0.25
                      : isHighlighted
                        ? 0.95
                        : 0.45
                }
                metalness={isOpticalBeam ? 0.1 : 0.35}
                roughness={0.18}
                clearcoat={0.9}
                transparent={!isOpticalBeam}
                opacity={isOpticalBeam ? 1 : isBohrRefRing ? 0.48 : 0.9}
              />
            </mesh>
          )}
          {!isBohrRefRing && (
            <Line
              points={points}
              color="#FFFFFF"
              lineWidth={isOpticalBeam ? 1.8 : 1.1}
              transparent
              opacity={isOpticalBeam ? 0.85 : 0.45}
            />
          )}
        </>
      )}
      {curve.marker_sphere &&
        tracerOffsets.map((offset, idx) => (
          <group
            key={offset}
            ref={(el) => {
              markerRefs.current[idx] = el;
            }}
          >
            <mesh>
              <sphereGeometry args={[idx === 0 ? 0.12 : 0.085, 24, 24]} />
              <meshPhysicalMaterial
                color={curve.marker_color ?? curve.color}
                emissive={curve.marker_color ?? curve.color}
                emissiveIntensity={idx === 0 ? 1.4 : 0.85}
                roughness={0.12}
                clearcoat={0.9}
              />
            </mesh>
            <mesh>
              <sphereGeometry args={[idx === 0 ? 0.2 : 0.135, 20, 20]} />
              <meshBasicMaterial
                color={curve.marker_color ?? curve.color}
                transparent
                opacity={idx === 0 ? 0.24 : 0.14}
              />
            </mesh>
          </group>
        ))}
    </group>
  );
}

interface LabelProjectorProps {
  sceneSpec: Scene3DSpec;
  params: Record<string, number>;
  showLabels: boolean;
  progressRef: React.MutableRefObject<number>;
  labelDomRefs: React.RefObject<Map<string, HTMLDivElement>>;
  magDomRefs: React.RefObject<Map<string, HTMLSpanElement>>;
}

function LabelProjector({
  sceneSpec,
  params,
  showLabels,
  progressRef,
  labelDomRefs,
  magDomRefs,
}: LabelProjectorProps) {
  const projVec = useMemo(() => new THREE.Vector3(), []);
  const dirVec = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, size }) => {
    if (!showLabels) return;
    const scope = { ...params, progress: progressRef.current };

    for (const callout of sceneSpec.callout_labels) {
      const domEl = labelDomRefs.current.get(`callout:${callout.id}`);
      if (!domEl) continue;
      const pos = safeEvalVec3(callout.position_expr, scope, [0, 1.5, 0]);
      projVec.set(pos[0], pos[1], pos[2]).project(camera);
      if (projVec.z > 1) {
        domEl.style.opacity = "0";
        continue;
      }
      const x = Math.max(
        56,
        Math.min(size.width - 56, (projVec.x * 0.5 + 0.5) * size.width),
      );
      const y = Math.max(
        22,
        Math.min(size.height - 22, (-projVec.y * 0.5 + 0.5) * size.height),
      );
      domEl.style.opacity = "1";
      domEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }

    for (const arrow of sceneSpec.vector_arrows) {
      const domEl = labelDomRefs.current.get(`arrow:${arrow.id}`);
      if (!domEl) continue;
      const origin = safeEvalVec3(arrow.origin_expr, scope, [0, 0, 0]);
      const dir = safeEvalVec3(arrow.direction_expr, scope, [0, 1, 0]);
      dirVec.set(dir[0], dir[1], dir[2]);
      const rawMag = dirVec.length();
      const displayLen = Math.min(4.2, rawMag * arrow.scale_factor);
      if (rawMag < 1e-4 || displayLen < 0.04) {
        domEl.style.opacity = "0";
        continue;
      }
      dirVec.normalize();
      projVec
        .set(
          origin[0] + dirVec.x * (displayLen + 0.22),
          origin[1] + dirVec.y * (displayLen + 0.22),
          origin[2] + dirVec.z * (displayLen + 0.22),
        )
        .project(camera);
      if (projVec.z > 1) {
        domEl.style.opacity = "0";
        continue;
      }
      const x = Math.max(
        40,
        Math.min(size.width - 40, (projVec.x * 0.5 + 0.5) * size.width),
      );
      const y = Math.max(
        18,
        Math.min(size.height - 18, (-projVec.y * 0.5 + 0.5) * size.height),
      );
      domEl.style.opacity = "1";
      domEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;

      const magSpan = magDomRefs.current.get(arrow.id);
      if (magSpan) {
        magSpan.textContent = rawMag.toFixed(1);
      }
    }
  });

  return null;
}

interface SceneContentsProps {
  moduleId: string;
  sceneSpec: Scene3DSpec;
  params: Record<string, number>;
  previousParams: Record<string, number> | null;
  explodeFactor: number;
  cutawayActive: boolean;
  showLabels: boolean;
  isAnimating: boolean;
  speedMultiplier: number;
  cameraPreset: string;
  cameraFlyNonce: number;
  highlightedPartIds: Set<string>;
  hoveredPartId: string | null;
  emissiveColor: string;
  onSelectPart: (partId: string) => void;
  onHoverPart: (partId: string | null) => void;
  labelDomRefs: React.RefObject<Map<string, HTMLDivElement>>;
  magDomRefs: React.RefObject<Map<string, HTMLSpanElement>>;
}

function SceneContents({
  moduleId,
  sceneSpec,
  params,
  previousParams,
  explodeFactor,
  cutawayActive,
  showLabels,
  isAnimating,
  speedMultiplier,
  cameraPreset,
  cameraFlyNonce,
  highlightedPartIds,
  hoveredPartId,
  emissiveColor,
  onSelectPart,
  onHoverPart,
  labelDomRefs,
  magDomRefs,
}: SceneContentsProps) {
  const progressRef = useRef(0.25);
  const smoothParamsRef = useRef<Record<string, number>>({ ...params });
  const smoothExplodeRef = useRef(explodeFactor);

  useEffect(() => {
    for (const [k, v] of Object.entries(params)) {
      if (smoothParamsRef.current[k] === undefined) {
        smoothParamsRef.current[k] = v;
      }
    }
  }, [params]);

  useFrame((_state, delta) => {
    if (isAnimating) {
      progressRef.current =
        (progressRef.current + delta * 0.28 * speedMultiplier) % 1;
    }

    const alpha = Math.min(1, delta * 9.5);
    for (const [k, targetVal] of Object.entries(params)) {
      const cur = smoothParamsRef.current[k] ?? targetVal;
      smoothParamsRef.current[k] = cur + (targetVal - cur) * alpha;
    }
    smoothExplodeRef.current +=
      (explodeFactor - smoothExplodeRef.current) * alpha;
  });

  return (
    <>
      <CameraRig
        sceneSpec={sceneSpec}
        presetName={cameraPreset}
        flyNonce={cameraFlyNonce}
      />

      <LabStageEnvironment
        moduleId={moduleId}
        sceneSpec={sceneSpec}
        params={params}
      />

      {/* Realistic Studio Multi-Part 3D Scientific Assemblies */}
      {sceneSpec.parts.map((part) => (
        <RealisticPartMesh
          key={part.id}
          part={part}
          moduleId={moduleId}
          smoothParamsRef={smoothParamsRef}
          smoothExplodeRef={smoothExplodeRef}
          fallbackParams={params}
          cutawayActive={cutawayActive}
          isHighlighted={highlightedPartIds.has(part.id)}
          isHoveredPart={hoveredPartId === part.id}
          progressRef={progressRef}
          emissiveColor={emissiveColor}
          onSelectPart={onSelectPart}
          onHoverPart={onHoverPart}
        />
      ))}

      {/* Live Math-Driven Vector Arrows */}
      {sceneSpec.vector_arrows.map((arrow) => (
        <DynamicVectorArrow
          key={arrow.id}
          arrow={arrow}
          smoothParamsRef={smoothParamsRef}
          fallbackParams={params}
          progressRef={progressRef}
          isHighlighted={highlightedPartIds.has(arrow.id)}
        />
      ))}

      {/* Deterministic Parametric Curves + Ghost Comparison Overlay */}
      {sceneSpec.parametric_curves.map((curve) => (
        <DynamicCurve
          key={curve.id}
          curve={curve}
          params={params}
          previousParams={previousParams}
          progressRef={progressRef}
          isHighlighted={highlightedPartIds.has(curve.id)}
        />
      ))}

      {/* Native 60fps Projected Overlay Synchronizer (Zero DOM portals inside WebGL) */}
      <LabelProjector
        sceneSpec={sceneSpec}
        params={params}
        showLabels={showLabels}
        progressRef={progressRef}
        labelDomRefs={labelDomRefs}
        magDomRefs={magDomRefs}
      />
    </>
  );
}

export function Scene3DRenderer({
  isExpanded = false,
  onToggleExpand,
}: {
  isExpanded?: boolean;
  onToggleExpand?: () => void;
} = {}) {
  const moduleSpec = useStudioStore((s) => s.module_spec);
  const labParams = useStudioStore((s) => s.lab_params);
  const previousLabParams = useStudioStore((s) => s.previous_lab_params);
  const togglePinComparison = useStudioStore((s) => s.togglePinComparison);
  const explodeFactor = useStudioStore((s) => s.explode_factor);
  const setExplodeFactor = useStudioStore((s) => s.setExplodeFactor);
  const showLabels = useStudioStore((s) => s.show_3d_labels);
  const setShowLabels = useStudioStore((s) => s.setShow3DLabels);
  const isAnimating = useStudioStore((s) => s.is_animating);
  const setIsAnimating = useStudioStore((s) => s.setIsAnimating);
  const cameraPreset = useStudioStore((s) => s.camera_preset);
  const setCameraPreset = useStudioStore((s) => s.setCameraPreset);
  const resetCameraView = useStudioStore((s) => s.resetCameraView);
  const cameraFlyNonce = useStudioStore((s) => s.camera_fly_nonce);
  const focused3dPartId = useStudioStore((s) => s.focused_3d_part_id);
  const hoveredNodeId = useStudioStore((s) => s.hovered_node_id);
  const selectedNodeId = useStudioStore((s) => s.selected_node_id);
  const selectNode = useStudioStore((s) => s.selectNode);
  const activeAnnotation = useStudioStore((s) => s.active_3d_annotation);
  const themeOverride = useStudioStore((s) => s.theme_override);

  const [cutawayActive, setCutawayActive] = useState(false);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [showPhotoRef, setShowPhotoRef] = useState(true);

  const labelDomRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const magDomRefs = useRef<Map<string, HTMLSpanElement>>(new Map());

  const palette = themeOverride ?? moduleSpec.theme_palette;
  const sceneSpec = moduleSpec.scene_3d_spec;

  const highlightedPartIds = useMemo(() => {
    const ids = new Set<string>();
    if (focused3dPartId) ids.add(focused3dPartId);
    const activeNodeId = hoveredNodeId ?? selectedNodeId;
    if (activeNodeId) {
      const node = moduleSpec.concept_graph.nodes.find(
        (n) => n.id === activeNodeId,
      );
      node?.linked_3d_part_ids.forEach((p) => ids.add(p));
    }
    return ids;
  }, [
    focused3dPartId,
    hoveredNodeId,
    moduleSpec.concept_graph.nodes,
    selectedNodeId,
  ]);

  const calloutBadges = useMemo(
    () =>
      sceneSpec.callout_labels.map((callout) => {
        const val = callout.value_expr
          ? safeEvalNumber(callout.value_expr, labParams, Number.NaN)
          : Number.NaN;
        return {
          callout,
          formatted: Number.isFinite(val) ? val.toFixed(2) : null,
          isHighlighted:
            highlightedPartIds.has(callout.id) ||
            (callout.part_id ? highlightedPartIds.has(callout.part_id) : false),
        };
      }),
    [highlightedPartIds, labParams, sceneSpec.callout_labels],
  );

  const labeledArrows = useMemo(
    () =>
      sceneSpec.vector_arrows.filter(
        (arrow) =>
          !arrow.label.includes("(left)") && !arrow.label.includes("(right)"),
      ),
    [sceneSpec.vector_arrows],
  );

  const handleSelectPart = useCallback(
    (partId: string) => {
      const matchedNode =
        moduleSpec.concept_graph.nodes.find((n) =>
          n.linked_3d_part_ids.includes(partId),
        ) ??
        (() => {
          const part = sceneSpec.parts.find((p) => p.id === partId);
          if (!part?.linked_var) return undefined;
          return moduleSpec.concept_graph.nodes.find((n) =>
            n.linked_vars.includes(part.linked_var!),
          );
        })();
      if (matchedNode) {
        selectNode(matchedNode.id);
      }
    },
    [moduleSpec.concept_graph.nodes, sceneSpec.parts, selectNode],
  );

  const hoveredPartLabel = useMemo(() => {
    if (!hoveredPartId) return null;
    return sceneSpec.parts.find((p) => p.id === hoveredPartId)?.label ?? null;
  }, [hoveredPartId, sceneSpec.parts]);

  const activeNodeInfo = useMemo(() => {
    if (!selectedNodeId) return null;
    return (
      moduleSpec.concept_graph.nodes.find((n) => n.id === selectedNodeId) ?? null
    );
  }, [moduleSpec.concept_graph.nodes, selectedNodeId]);

  const ghostDeltaText = useMemo(() => {
    if (!previousLabParams || moduleSpec.source_equations.length === 0) {
      return null;
    }
    const prevOut = evaluateSourceEquations(
      moduleSpec.source_equations.slice(0, 1),
      previousLabParams,
    )[0];
    const currOut = evaluateSourceEquations(
      moduleSpec.source_equations.slice(0, 1),
      labParams,
    )[0];
    if (
      !prevOut ||
      !currOut ||
      prevOut.value === null ||
      currOut.value === null
    ) {
      return null;
    }
    return `${currOut.output_var}: ${prevOut.value.toFixed(2)} → ${currOut.value.toFixed(2)} ${currOut.output_unit}`.trim();
  }, [labParams, moduleSpec.source_equations, previousLabParams]);

  const cameraPresetKeys = Object.keys(sceneSpec.camera_presets);
  const initialCam =
    sceneSpec.camera_presets[sceneSpec.default_camera_preset] ??
    Object.values(sceneSpec.camera_presets)[0];

  return (
    <div
      className="relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111216]"
      style={{
        background: `radial-gradient(circle at 50% 42%, ${palette.scene_bg_tint} 0%, #0D0E12 85%)`,
      }}
    >
      {/* Top-Left Socrates Annotation & Selected Part Quick-Probe HUD */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 z-20 flex flex-col items-start gap-1.5">
        {activeAnnotation && (
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#1A1C21]/92 px-3 py-1 text-xs font-medium text-[#F4F4F5] shadow-md backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-[#0266FF]" />
            <span>{activeAnnotation.text}</span>
          </div>
        )}
        {activeNodeInfo && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[#0266FF]/40 bg-[#141519]/92 py-1 pl-2.5 pr-1.5 text-[11px] text-zinc-200 shadow-lg backdrop-blur">
            <span className="max-w-[180px] truncate font-medium">
              {activeNodeInfo.label}
            </span>
            <button
              type="button"
              onClick={() =>
                void runSocratesTurn(
                  `How does ${activeNodeInfo.linked_vars[0] ?? "this parameter"} control ${activeNodeInfo.label} in the 3D diagram?`,
                )
              }
              className="inline-flex items-center gap-1 rounded-full bg-[#0266FF] px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-[#1D74FF]"
            >
              <MessageCircleQuestion className="h-3 w-3" />
              Ask Socrates
            </button>
          </div>
        )}
      </div>

      {/* Floating Uploaded Textbook Photo Reference Overlay */}
      {moduleSpec.source_image_url && showPhotoRef && (
        <div className="absolute right-3 top-12 z-20 w-36 overflow-hidden rounded-xl border border-white/15 bg-[#141519]/92 p-1.5 shadow-xl backdrop-blur">
          <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-medium text-zinc-400">
            <span>Photo ref</span>
            <button
              type="button"
              onClick={() => setShowPhotoRef(false)}
              className="text-zinc-500 hover:text-white"
            >
              Hide
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={moduleSpec.source_image_url}
            alt="Textbook source photo reference"
            className="h-20 w-full rounded-lg bg-[#0B0C0E] object-contain"
          />
        </div>
      )}

      {/* Top-Right Photo Ref Toggle, Expand Control, Ghost Arc Delta & Part Pick HUD */}
      <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
        <div className="pointer-events-auto flex items-center gap-1.5">
          {moduleSpec.source_image_url && (
            <button
              type="button"
              onClick={() => setShowPhotoRef(!showPhotoRef)}
              className={`inline-flex items-center gap-1 rounded-full border border-white/12 px-2.5 py-1 text-[11px] font-medium shadow-md backdrop-blur-md transition-colors ${
                showPhotoRef
                  ? "bg-[#252A38]/90 text-sky-200"
                  : "bg-[#141519]/85 text-zinc-300 hover:text-white"
              }`}
              title="Toggle textbook photo PiP overlay"
            >
              <ImageIcon className="h-3 w-3" />
              Photo Ref
            </button>
          )}
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              title={isExpanded ? "Exit expanded 3D view (F / Esc)" : "Expand 3D view fullscreen (F)"}
              aria-label={isExpanded ? "Exit expanded 3D view" : "Expand 3D view"}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#141519]/85 px-2.5 py-1 text-[11px] font-medium text-zinc-200 shadow-md backdrop-blur-md transition-colors hover:bg-[#222530] hover:text-white"
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="h-3 w-3" />
                  Exit Fullscreen
                </>
              ) : (
                <>
                  <Maximize2 className="h-3 w-3" />
                  Expand 3D
                </>
              )}
            </button>
          )}
        </div>
        {previousLabParams && (
          <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-[#1A1C21]/90 px-2.5 py-1 text-[11px] text-zinc-300 backdrop-blur">
            <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-zinc-400" />
            <span>{ghostDeltaText ?? "Previous trajectory"}</span>
          </div>
        )}
        {hoveredPartLabel && (
          <div className="rounded-full border border-white/10 bg-[#1A1C21]/92 px-2.5 py-1 text-[11px] font-medium text-[#F4F4F5] backdrop-blur">
            {hoveredPartLabel} · Click to inspect
          </div>
        )}
      </div>

      {/* Main WebGL Viewport + Pure-React Projected Callout Overlay */}
      <div className="relative min-h-[460px] min-w-0 flex-1 overflow-hidden lg:min-h-0">
        <Canvas
          shadows
          dpr={[1, 2]}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
          camera={{
            position: initialCam?.position ?? [6, 4.5, 9],
            fov: initialCam?.fov ?? 45,
          }}
        >
          <SceneContents
            moduleId={moduleSpec.module_id}
            sceneSpec={sceneSpec}
            params={labParams}
            previousParams={previousLabParams}
            explodeFactor={explodeFactor}
            cutawayActive={cutawayActive}
            showLabels={showLabels}
            isAnimating={isAnimating}
            speedMultiplier={speedMultiplier}
            cameraPreset={cameraPreset}
            cameraFlyNonce={cameraFlyNonce}
            highlightedPartIds={highlightedPartIds}
            hoveredPartId={hoveredPartId}
            emissiveColor={palette.emissive_glow}
            onSelectPart={handleSelectPart}
            onHoverPart={setHoveredPartId}
            labelDomRefs={labelDomRefs}
            magDomRefs={magDomRefs}
          />
        </Canvas>

        {/* Native React 2D Projected 3D Labels (Zero Drei Html Portals) */}
        {showLabels && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            {calloutBadges.map(({ callout, formatted, isHighlighted }) => (
              <div
                key={`${moduleSpec.module_id}-c-${callout.id}`}
                ref={(el) => {
                  const key = `callout:${callout.id}`;
                  if (el) labelDomRefs.current.set(key, el);
                  else labelDomRefs.current.delete(key);
                }}
                style={{ opacity: 0, position: "absolute", left: 0, top: 0 }}
                className={`whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-medium shadow-md backdrop-blur ${
                  isHighlighted
                    ? "border-[#0266FF] bg-[#1A1C21]/95 text-[#F4F4F5]"
                    : "border-white/10 bg-[#141519]/90 text-zinc-200"
                }`}
              >
                <span
                  className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      callout.accent_color ?? palette.accent_primary,
                  }}
                />
                <span>{callout.text}</span>
                {formatted !== null && (
                  <span className="ml-1.5 font-semibold tabular-nums text-[#F4F4F5]">
                    {formatted}
                    {callout.unit ? ` ${callout.unit}` : ""}
                  </span>
                )}
              </div>
            ))}

            {labeledArrows.map((arrow) => (
              <div
                key={`${moduleSpec.module_id}-a-${arrow.id}`}
                ref={(el) => {
                  const key = `arrow:${arrow.id}`;
                  if (el) labelDomRefs.current.set(key, el);
                  else labelDomRefs.current.delete(key);
                }}
                style={{ opacity: 0, position: "absolute", left: 0, top: 0 }}
                className="whitespace-nowrap rounded-md border border-white/10 bg-[#141519]/88 px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-200 shadow"
              >
                <span style={{ color: arrow.color }}>{arrow.label}</span>{" "}
                <span
                  ref={(el) => {
                    if (el) magDomRefs.current.set(arrow.id, el);
                    else magDomRefs.current.delete(arrow.id);
                  }}
                  className="tabular-nums text-zinc-400"
                >
                  0.0
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Translucent Floating Single-Row Controls Dock (maximizes 3D viewport area) */}
        <div className="pointer-events-auto absolute inset-x-2.5 bottom-2.5 z-20 flex items-center justify-between gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-white/10 bg-[#141519]/85 px-2 py-1 text-[10.5px] text-zinc-300 shadow-2xl backdrop-blur-md">
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => setIsAnimating(!isAnimating)}
              className="inline-flex items-center gap-1 rounded-full bg-[#1C1E24] px-2 py-1 font-medium text-zinc-200 hover:bg-[#252832] hover:text-white"
            >
              {isAnimating ? (
                <>
                  <Pause className="h-3 w-3" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" /> Play
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setSpeedMultiplier((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))
              }
              title="Cycle 3D animation speed"
              className="rounded-full bg-[#1C1E24] px-1.5 py-1 font-medium tabular-nums text-zinc-300 hover:bg-[#252832] hover:text-white"
            >
              {speedMultiplier}x
            </button>

            <button
              type="button"
              onClick={() => setShowLabels(!showLabels)}
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-1 font-medium ${
                showLabels
                  ? "bg-[#252A38] text-white"
                  : "bg-[#1C1E24] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Tag className="h-3 w-3" />
              Labels
            </button>

            <button
              type="button"
              onClick={() => setCutawayActive(!cutawayActive)}
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-1 font-medium ${
                cutawayActive
                  ? "bg-[#252A38] text-white"
                  : "bg-[#1C1E24] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {cutawayActive ? (
                <Eye className="h-3 w-3" />
              ) : (
                <EyeOff className="h-3 w-3" />
              )}
              Cutaway
            </button>

            <button
              type="button"
              onClick={togglePinComparison}
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-1 font-medium ${
                previousLabParams
                  ? "bg-[#252A38] text-sky-200"
                  : "bg-[#1C1E24] text-zinc-400 hover:text-zinc-200"
              }`}
              title="Pin or clear dashed ghost comparison curve (G)"
            >
              <GitCompare className="h-3 w-3" />
              Ghost
            </button>

            <label
              className="flex items-center gap-1 rounded-full bg-[#1C1E24] px-2 py-1"
              title="Explode assembly parts (E)"
            >
              <Layers className="h-3 w-3 text-zinc-400" />
              <span className="hidden xl:inline">Explode</span>
              <input
                type="range"
                aria-label="Explode view factor"
                min={0}
                max={100}
                step={5}
                value={Math.round(explodeFactor * 100)}
                onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
                className="w-9 accent-[#0266FF]"
              />
              <span className="w-6 text-right tabular-nums text-zinc-200">
                {Math.round(explodeFactor * 100)}%
              </span>
            </label>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {cameraPresetKeys.slice(0, 4).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCameraPreset(preset)}
                className={`rounded-full px-1.5 py-1 font-medium capitalize transition-colors ${
                  cameraPreset === preset
                    ? "bg-[#0266FF] text-white"
                    : "bg-[#1C1E24] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {preset.replace(/_/g, " ")}
              </button>
            ))}
            <button
              type="button"
              onClick={resetCameraView}
              title="Reset camera view (R)"
              className="inline-flex items-center gap-1 rounded-full bg-[#1C1E24] px-1.5 py-1 text-zinc-300 hover:bg-[#252832] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
