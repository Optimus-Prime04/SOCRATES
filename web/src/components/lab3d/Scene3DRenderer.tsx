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
  Grid,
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
  Scene3DPart,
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

function renderPartGeometry(shape: Scene3DPart["shape"]) {
  switch (shape) {
    case "sphere":
      return <sphereGeometry args={[1, 36, 36]} />;
    case "box":
      return <boxGeometry args={[1, 1, 1]} />;
    case "cylinder":
      return <cylinderGeometry args={[1, 1, 1, 32]} />;
    case "cone":
      return <coneGeometry args={[1, 1, 32]} />;
    case "torus":
      return <torusGeometry args={[1, 0.24, 20, 48]} />;
    case "tube":
      return <cylinderGeometry args={[0.85, 0.85, 1, 24, 1, true]} />;
    case "plane":
      return <planeGeometry args={[1, 1]} />;
  }
}

interface DynamicPartProps {
  part: Scene3DPart;
  smoothParamsRef: React.MutableRefObject<Record<string, number>>;
  smoothExplodeRef: React.MutableRefObject<number>;
  fallbackParams: Record<string, number>;
  cutawayActive: boolean;
  isHighlighted: boolean;
  isHoveredPart: boolean;
  progressRef: React.MutableRefObject<number>;
  emissiveColor: string;
  onSelectPart: (partId: string) => void;
  onHoverPart: (partId: string | null) => void;
}

function DynamicPart({
  part,
  smoothParamsRef,
  smoothExplodeRef,
  fallbackParams,
  cutawayActive,
  isHighlighted,
  isHoveredPart,
  progressRef,
  emissiveColor,
  onSelectPart,
  onHoverPart,
}: DynamicPartProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const activeParams =
      Object.keys(smoothParamsRef.current).length > 0
        ? smoothParamsRef.current
        : fallbackParams;
    const scope = { ...activeParams, progress: progressRef.current };
    const explodeVal = smoothExplodeRef.current;
    const basePos = part.position_expr
      ? safeEvalVec3(part.position_expr, scope, part.position)
      : part.position;
    const baseRot = part.rotation_expr
      ? safeEvalVec3(part.rotation_expr, scope, part.rotation)
      : part.rotation;
    const baseScale = part.scale_expr
      ? safeEvalVec3(part.scale_expr, scope, part.scale)
      : part.scale;

    meshRef.current.position.set(
      basePos[0] + part.explode_offset[0] * explodeVal,
      basePos[1] + part.explode_offset[1] * explodeVal,
      basePos[2] + part.explode_offset[2] * explodeVal,
    );
    meshRef.current.rotation.set(baseRot[0], baseRot[1], baseRot[2]);
    meshRef.current.scale.set(
      Math.max(0.02, baseScale[0]),
      Math.max(0.02, baseScale[1]),
      Math.max(0.02, baseScale[2]),
    );

    if (matRef.current) {
      if (isHighlighted || isHoveredPart) {
        const pulse = 0.65 + 0.35 * Math.sin(clock.getElapsedTime() * 5);
        matRef.current.emissive.set(emissiveColor);
        matRef.current.emissiveIntensity = isHoveredPart ? 1.25 : pulse * 1.1;
      } else if (part.emissive) {
        matRef.current.emissive.set(part.emissive);
        matRef.current.emissiveIntensity = 0.28;
      } else {
        matRef.current.emissive.set("#000000");
        matRef.current.emissiveIntensity = 0;
      }
    }
  });

  const effectiveOpacity =
    cutawayActive && part.cutaway_supported
      ? Math.min(part.opacity, 0.26)
      : part.opacity;
  const effectiveWireframe =
    part.wireframe || (cutawayActive && part.cutaway_supported);

  return (
    <mesh
      ref={meshRef}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelectPart(part.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
        onHoverPart(part.id);
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
        onHoverPart(null);
      }}
    >
      {renderPartGeometry(part.shape)}
      <meshStandardMaterial
        ref={matRef}
        color={part.color}
        opacity={effectiveOpacity}
        transparent={effectiveOpacity < 1}
        metalness={part.metalness}
        roughness={part.roughness}
        wireframe={effectiveWireframe}
        side={
          part.shape === "plane" || part.shape === "tube"
            ? THREE.DoubleSide
            : THREE.FrontSide
        }
      />
    </mesh>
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

  const radius = isHighlighted ? 0.045 : 0.032;

  return (
    <group ref={groupRef}>
      <mesh ref={shaftRef}>
        <cylinderGeometry args={[radius, radius, 1, 14]} />
        <meshStandardMaterial
          color={arrow.color}
          emissive={arrow.color}
          emissiveIntensity={isHighlighted ? 1.15 : 0.4}
        />
      </mesh>
      <mesh ref={headRef}>
        <coneGeometry args={[radius * 2.5, 1, 16]} />
        <meshStandardMaterial
          color={arrow.color}
          emissive={arrow.color}
          emissiveIntensity={isHighlighted ? 1.15 : 0.5}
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

  const markerRefs = useRef<Array<THREE.Mesh | null>>([]);
  const tracerOffsets = [0, 0.33, 0.66];

  useFrame(({ clock }) => {
    if (!curve.marker_sphere || points.length < 2) return;
    const tClock = clock.getElapsedTime();
    for (let m = 0; m < tracerOffsets.length; m++) {
      const mesh = markerRefs.current[m];
      if (!mesh) continue;
      const phase = (progressRef.current + tracerOffsets[m]) % 1;
      const idx = Math.min(
        points.length - 1,
        Math.max(0, Math.floor(phase * (points.length - 1))),
      );
      const pt = points[idx];
      mesh.position.set(pt[0], pt[1], pt[2]);
      const pulse = m === 0 ? 1.1 + 0.16 * Math.sin(tClock * 5) : 0.72;
      mesh.scale.setScalar(pulse);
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
      <Line
        points={points}
        color={curve.color}
        lineWidth={isHighlighted ? curve.line_width + 1.8 : curve.line_width}
      />
      {curve.marker_sphere &&
        tracerOffsets.map((offset, idx) => (
          <mesh
            key={offset}
            ref={(el) => {
              markerRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[idx === 0 ? 0.14 : 0.095, 18, 18]} />
            <meshStandardMaterial
              color={curve.marker_color ?? curve.color}
              emissive={curve.marker_color ?? curve.color}
              emissiveIntensity={idx === 0 ? 0.95 : 0.55}
              transparent
              opacity={idx === 0 ? 1 : 0.72}
            />
          </mesh>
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

      {/* Three-point studio lighting */}
      <ambientLight intensity={sceneSpec.lighting.ambient_intensity} />
      <directionalLight
        position={sceneSpec.lighting.key_light_position}
        intensity={sceneSpec.lighting.key_light_intensity}
        castShadow
      />
      <directionalLight
        position={[-6, 5, -6]}
        intensity={0.85}
        color={sceneSpec.lighting.rim_light_color}
      />
      <pointLight position={[0, 4, 4]} intensity={0.45} />

      {/* Precision Dark Scientific Floor Grid + Subtle Axis Baseline */}
      <Grid
        args={[24, 24]}
        cellSize={1}
        cellThickness={0.6}
        cellColor="#1E293B"
        sectionSize={5}
        sectionThickness={1.15}
        sectionColor="#334155"
        fadeDistance={24}
        fadeStrength={1.2}
        position={[0, -0.01, 0]}
      />
      <Line
        points={[
          [-6, 0.005, 0],
          [6, 0.005, 0],
        ]}
        color="#334155"
        lineWidth={1}
      />

      {/* Declarative 3D Parts */}
      {sceneSpec.parts.map((part) => (
        <DynamicPart
          key={part.id}
          part={part}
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
        <div className="absolute bottom-14 left-3.5 z-20 w-36 overflow-hidden rounded-xl border border-white/15 bg-[#141519]/92 p-1.5 shadow-xl backdrop-blur">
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

      {/* Top-Right Expand Control, Ghost Arc Delta & Part Pick HUD */}
      <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={isExpanded ? "Exit expanded 3D view" : "Expand 3D view"}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#141519]/85 px-2.5 py-1 text-[11px] font-medium text-zinc-200 shadow-md backdrop-blur-md transition-colors hover:bg-[#222530] hover:text-white"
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
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{
            position: initialCam?.position ?? [6, 4.5, 9],
            fov: initialCam?.fov ?? 45,
          }}
        >
          <SceneContents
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
        <div className="pointer-events-auto absolute inset-x-2.5 bottom-2.5 z-20 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap rounded-xl border border-white/10 bg-[#141519]/85 px-2.5 py-1.5 text-[11px] text-zinc-300 shadow-2xl backdrop-blur-md">
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setIsAnimating(!isAnimating)}
              className="inline-flex items-center gap-1 rounded-full bg-[#1C1E24] px-2.5 py-1 font-medium text-zinc-200 hover:bg-[#252832] hover:text-white"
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
              className="rounded-full bg-[#1C1E24] px-2 py-1 font-medium tabular-nums text-zinc-300 hover:bg-[#252832] hover:text-white"
            >
              {speedMultiplier}x
            </button>

            <button
              type="button"
              onClick={() => setShowLabels(!showLabels)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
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
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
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
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
                previousLabParams
                  ? "bg-[#252A38] text-sky-200"
                  : "bg-[#1C1E24] text-zinc-400 hover:text-zinc-200"
              }`}
              title="Pin or clear dashed ghost comparison curve"
            >
              <GitCompare className="h-3 w-3" />
              Ghost
            </button>

            {moduleSpec.source_image_url && (
              <button
                type="button"
                onClick={() => setShowPhotoRef(!showPhotoRef)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
                  showPhotoRef
                    ? "bg-[#252A38] text-sky-200"
                    : "bg-[#1C1E24] text-zinc-400 hover:text-zinc-200"
                }`}
                title="Toggle textbook photo PiP overlay"
              >
                <ImageIcon className="h-3 w-3" />
                Photo Ref
              </button>
            )}

            <label className="flex items-center gap-1.5 rounded-full bg-[#1C1E24] px-2.5 py-1">
              <Layers className="h-3 w-3 text-zinc-400" />
              <span>Explode</span>
              <input
                type="range"
                aria-label="Explode view factor"
                min={0}
                max={100}
                step={5}
                value={Math.round(explodeFactor * 100)}
                onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
                className="w-14 accent-[#0266FF]"
              />
              <span className="w-7 text-right tabular-nums text-zinc-200">
                {Math.round(explodeFactor * 100)}%
              </span>
            </label>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {cameraPresetKeys.slice(0, 4).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCameraPreset(preset)}
                className={`rounded-full px-2.5 py-1 font-medium capitalize transition-colors ${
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
              title="Reset camera view"
              className="inline-flex items-center gap-1 rounded-full bg-[#1C1E24] px-2.5 py-1 text-zinc-300 hover:bg-[#252832] hover:text-white"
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
