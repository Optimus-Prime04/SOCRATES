"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Scene3DPart } from "@contracts/moduleSpec";
import { safeEvalVec3 } from "@/lib/math/evalMath";
import {
  computeBlackbodyHeat,
  getBrushedMetalBumpTexture,
  getEarthTextures,
  getEnergyContourTexture,
  getKnurledBumpTexture,
  getSolarArrayTexture,
} from "./proceduralMaterials";

export interface RealisticPartMeshProps {
  part: Scene3DPart;
  moduleId: string;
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

function buildHelixOnTorusGeometry(
  majorRadius = 1.0,
  minorRadius = 0.22,
  windings = 14,
  tubeRadius = 0.055,
): THREE.TubeGeometry {
  const points: THREE.Vector3[] = [];
  const steps = windings * 16;
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * Math.PI * 2;
    const v = (i / steps) * windings * Math.PI * 2;
    const r = majorRadius + minorRadius * Math.cos(v);
    points.push(
      new THREE.Vector3(
        r * Math.cos(u),
        r * Math.sin(u),
        minorRadius * Math.sin(v),
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(points, true);
  return new THREE.TubeGeometry(curve, steps, tubeRadius, 12, true);
}

function buildAxialHelixGeometry(
  turns = 10,
  radius = 0.65,
  height = 1.0,
  tubeRadius = 0.09,
): THREE.TubeGeometry {
  const points: THREE.Vector3[] = [];
  const steps = turns * 18;
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const angle = frac * turns * Math.PI * 2;
    const y = -height / 2 + frac * height;
    points.push(
      new THREE.Vector3(radius * Math.cos(angle), y, radius * Math.sin(angle)),
    );
  }
  const curve = new THREE.CatmullRomCurve3(points, false);
  return new THREE.TubeGeometry(curve, steps, tubeRadius, 12, false);
}

function buildBiconvexLensGeometry(
  radius = 0.92,
  maxHalfThick = 0.52,
): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [];
  const segs = 20;
  // Upper/front convex face -> rim -> lower/back convex face rotated cleanly around Z
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const r = t * radius;
    const h = maxHalfThick * Math.cos(t * Math.PI * 0.45);
    profile.push(new THREE.Vector2(r, h));
  }
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const r = t * radius;
    const h = -maxHalfThick * Math.cos(t * Math.PI * 0.45);
    profile.push(new THREE.Vector2(r, h));
  }
  const geom = new THREE.LatheGeometry(profile, 48);
  // Orient optical axis along X/Z by rotating lathe symmetry axis (Y -> X)
  geom.rotateZ(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function renderFallbackShapeGeometry(shape: Scene3DPart["shape"]) {
  switch (shape) {
    case "sphere":
      return <sphereGeometry args={[1, 48, 48]} />;
    case "box":
      return <boxGeometry args={[1, 1, 1, 2, 2, 2]} />;
    case "cylinder":
      return <cylinderGeometry args={[1, 1, 1, 48]} />;
    case "cone":
      return <coneGeometry args={[1, 1, 48]} />;
    case "torus":
      return <torusGeometry args={[1, 0.22, 28, 64]} />;
    case "tube":
      return <cylinderGeometry args={[0.85, 0.85, 1, 36, 1, true]} />;
    case "plane":
      return <planeGeometry args={[1, 1]} />;
  }
}

export function RealisticPartMesh({
  part,
  moduleId,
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
}: RealisticPartMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const primaryMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const heatMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const heatLightRef = useRef<THREE.PointLight>(null);
  const glassMatRef = useRef<THREE.MeshPhysicalMaterial>(null);

  const brushedBump = useMemo(() => getBrushedMetalBumpTexture(), []);
  const knurlBump = useMemo(() => getKnurledBumpTexture(), []);
  const earthTex = useMemo(
    () => (part.id === "planet_body" ? getEarthTextures() : null),
    [part.id],
  );
  const solarTex = useMemo(
    () => (part.id === "satellite_orbiter" ? getSolarArrayTexture() : null),
    [part.id],
  );
  const contourTex = useMemo(
    () =>
      part.id === "reactant_pool" || part.id === "dielectric_core"
        ? getEnergyContourTexture()
        : null,
    [part.id],
  );

  // Specialized disposable procedural geometries
  const torusHelixGeom = useMemo(() => {
    if (part.id === "catalyst_ring") {
      return buildHelixOnTorusGeometry(1.0, 0.2, 12, 0.06);
    }
    return null;
  }, [part.id]);

  const axialHelixGeom = useMemo(() => {
    if (part.id === "coil_ring_center") {
      return buildAxialHelixGeometry(22, 0.56, 3.85, 0.052);
    }
    if (part.id === "heating_coil") {
      return buildAxialHelixGeometry(12, 0.36, 1.35, 0.052);
    }
    if (part.id === "inductor_coil") {
      return buildAxialHelixGeometry(12, 0.28, 1.25, 0.045);
    }
    if (part.id === "spring_coil") {
      return buildAxialHelixGeometry(10, 0.72, 0.96, 0.09);
    }
    return null;
  }, [part.id]);

  const lensGeom = useMemo(() => {
    if (part.id === "convex_lens") {
      return buildBiconvexLensGeometry(0.95, 0.56);
    }
    return null;
  }, [part.id]);

  useEffect(() => {
    return () => {
      torusHelixGeom?.dispose();
      axialHelixGeom?.dispose();
      lensGeom?.dispose();
    };
  }, [torusHelixGeom, axialHelixGeom, lensGeom]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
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

    groupRef.current.position.set(
      basePos[0] + part.explode_offset[0] * explodeVal,
      basePos[1] + part.explode_offset[1] * explodeVal,
      basePos[2] + part.explode_offset[2] * explodeVal,
    );
    groupRef.current.rotation.set(baseRot[0], baseRot[1], baseRot[2]);
    groupRef.current.scale.set(
      Math.max(0.02, baseScale[0]),
      Math.max(0.02, baseScale[1]),
      Math.max(0.02, baseScale[2]),
    );

    const pulse = 0.65 + 0.35 * Math.sin(clock.getElapsedTime() * 5);

    if (primaryMatRef.current) {
      if (isHighlighted || isHoveredPart) {
        primaryMatRef.current.emissive.set(emissiveColor);
        primaryMatRef.current.emissiveIntensity = isHoveredPart
          ? 1.15
          : pulse * 0.95;
      } else if (part.emissive) {
        primaryMatRef.current.emissive.set(part.emissive);
        primaryMatRef.current.emissiveIntensity = 0.24;
      } else {
        primaryMatRef.current.emissive.set("#000000");
        primaryMatRef.current.emissiveIntensity = 0;
      }
    }

    // Dynamic blackbody nichrome incandescence for Joule heating
    if (part.id === "heating_coil" && heatMatRef.current) {
      const v = activeParams.voltage_v ?? 12;
      const r = Math.max(0.5, activeParams.resistance_ohm ?? 6);
      const watts = (v * v) / r;
      const heat = computeBlackbodyHeat(watts);
      heatMatRef.current.color.set(heat.color);
      heatMatRef.current.emissive.set(
        isHighlighted || isHoveredPart ? emissiveColor : heat.emissive,
      );
      heatMatRef.current.emissiveIntensity =
        isHighlighted || isHoveredPart
          ? Math.max(heat.intensity, 1.4)
          : heat.intensity;
      if (heatLightRef.current) {
        heatLightRef.current.intensity = Math.min(3.2, 0.2 + watts * 0.028);
        heatLightRef.current.color.set(heat.emissive);
      }
    }

    // Dynamic optical glass density highlight on Snell's prism slab without culling internal rays
    if (glassMatRef.current && typeof activeParams.n2 === "number") {
      glassMatRef.current.opacity = cutawayActive
        ? 0.14
        : Math.min(0.36, 0.16 + (activeParams.n2 - 1.0) * 0.12);
    }
  });

  const effectiveOpacity =
    cutawayActive && part.cutaway_supported
      ? Math.min(part.opacity, 0.26)
      : part.opacity;
  const effectiveWireframe =
    part.wireframe || (cutawayActive && part.cutaway_supported);

  // Nucleon sphere positions packed tightly inside nucleus_core unit sphere
  const nucleonOffsets = useMemo(
    () => [
      [0, 0, 0],
      [0.42, 0.18, 0.22],
      [-0.4, 0.24, -0.18],
      [0.18, -0.38, 0.26],
      [-0.24, -0.32, -0.3],
      [0.2, 0.42, -0.22],
      [-0.36, 0.02, 0.34],
      [0.36, -0.12, -0.32],
    ],
    [],
  );

  const renderRealisticAssembly = () => {
    // 1. Bench DC Power Cell (Ohm's Law Battery)
    if (part.id === "battery_cell") {
      return (
        <group>
          {/* Main matte cobalt insulated cell jacket */}
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.92, 0.92, 0.86, 48]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#1D4ED8"
              metalness={0.42}
              roughness={0.28}
              clearcoat={0.75}
              clearcoatRoughness={0.18}
              bumpMap={brushedBump}
              bumpScale={0.015}
              opacity={effectiveOpacity}
              transparent={effectiveOpacity < 1}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {/* Brushed steel upper & lower crimp collars */}
          <mesh position={[0, 0.44, 0]} castShadow>
            <cylinderGeometry args={[0.96, 0.94, 0.1, 48]} />
            <meshPhysicalMaterial
              color="#CBD5E1"
              metalness={0.92}
              roughness={0.2}
              clearcoat={0.5}
              bumpMap={brushedBump}
              bumpScale={0.01}
            />
          </mesh>
          <mesh position={[0, -0.46, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[1.05, 1.1, 0.1, 48]} />
            <meshPhysicalMaterial
              color="#334155"
              metalness={0.82}
              roughness={0.34}
              bumpMap={brushedBump}
              bumpScale={0.02}
            />
          </mesh>
          {/* Glowing power telemetry collar */}
          <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.94, 0.035, 16, 48]} />
            <meshStandardMaterial
              color="#38BDF8"
              emissive="#0EA5E9"
              emissiveIntensity={1.25}
            />
          </mesh>
          {/* Knurled brass positive terminal cap (+) */}
          <mesh position={[0, 0.56, 0]} castShadow>
            <cylinderGeometry args={[0.36, 0.4, 0.16, 36]} />
            <meshPhysicalMaterial
              color="#F59E0B"
              metalness={0.9}
              roughness={0.24}
              bumpMap={knurlBump}
              bumpScale={0.03}
            />
          </mesh>
        </group>
      );
    }

    // 2. Incandescent 3D Vertical Helical Nichrome Heating Coil
    if (part.id === "heating_coil" && axialHelixGeom) {
      return (
        <group>
          {/* White alumina ceramic core cylinder */}
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.25, 0.25, 1.42, 32]} />
            <meshPhysicalMaterial
              color="#E2E8F0"
              metalness={0.08}
              roughness={0.38}
              clearcoat={0.3}
              opacity={effectiveOpacity}
              transparent={effectiveOpacity < 1}
            />
          </mesh>
          {/* True 3D 12-turn spiral nichrome heating wire */}
          <mesh geometry={axialHelixGeom} castShadow>
            <meshPhysicalMaterial
              ref={heatMatRef}
              color="#F59E0B"
              emissive="#EA580C"
              emissiveIntensity={1.1}
              metalness={0.78}
              roughness={0.26}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {/* Twin brass binding lugs */}
          <mesh position={[0, 0.72, 0]} castShadow>
            <cylinderGeometry args={[0.3, 0.3, 0.14, 24]} />
            <meshPhysicalMaterial
              color="#D97706"
              metalness={0.9}
              roughness={0.22}
              bumpMap={knurlBump}
              bumpScale={0.02}
            />
          </mesh>
          <mesh position={[0, -0.72, 0]} castShadow>
            <cylinderGeometry args={[0.3, 0.3, 0.14, 24]} />
            <meshPhysicalMaterial
              color="#D97706"
              metalness={0.9}
              roughness={0.22}
              bumpMap={knurlBump}
              bumpScale={0.02}
            />
          </mesh>
          <pointLight
            ref={heatLightRef}
            color="#F97316"
            intensity={0.9}
            distance={4.5}
            decay={2}
          />
        </group>
      );
    }

    // 2b. Inline Series Bench Ammeter Dial & Optical Laser Diode Housing
    if (part.id === "circuit_ammeter") {
      return (
        <group>
          <mesh castShadow>
            <cylinderGeometry args={[1, 1, 1, 36]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#1E293B"
              metalness={0.85}
              roughness={0.26}
              clearcoat={0.4}
            />
          </mesh>
          <mesh position={[0, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.88, 0.08, 16, 40]} />
            <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.8} />
          </mesh>
          <mesh position={[0, 0.52, 0]}>
            <cylinderGeometry args={[0.78, 0.78, 0.04, 32]} />
            <meshStandardMaterial color="#0F172A" />
          </mesh>
          <mesh position={[0.14, 0.56, 0]} rotation={[0, 0, -0.5]}>
            <boxGeometry args={[0.08, 0.04, 0.58]} />
            <meshStandardMaterial color="#F43F5E" emissive="#E11D48" emissiveIntensity={1.1} />
          </mesh>
        </group>
      );
    }

    if (part.id === "laser_emitter") {
      return (
        <group>
          <mesh castShadow>
            <cylinderGeometry args={[0.85, 0.95, 1, 32]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#334155"
              metalness={0.9}
              roughness={0.22}
              clearcoat={0.5}
              bumpMap={brushedBump}
              bumpScale={0.015}
            />
          </mesh>
          <mesh position={[0, -0.52, 0]}>
            <cylinderGeometry args={[0.5, 0.7, 0.14, 24]} />
            <meshPhysicalMaterial color="#F59E0B" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.6, 0]}>
            <cylinderGeometry args={[0.25, 0.25, 0.06, 20]} />
            <meshStandardMaterial color="#38BDF8" emissive="#22D3EE" emissiveIntensity={1.8} />
          </mesh>
        </group>
      );
    }

    // 3. Crystal-Clear Rectangular Crown Glass Slab (zero transmission culling so refracted rays stay 100% sharp inside)
    if (part.id === "glass_block") {
      return (
        <group>
          <mesh renderOrder={4}>
            <boxGeometry args={[1, 1, 1]} />
            <meshPhysicalMaterial
              ref={glassMatRef}
              color="#7DD3FC"
              roughness={0.04}
              metalness={0.05}
              clearcoat={1.0}
              clearcoatRoughness={0.04}
              envMapIntensity={1.35}
              opacity={cutawayActive ? 0.14 : 0.22}
              transparent
              depthWrite={false}
              side={THREE.DoubleSide}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {/* Polished anodized optical slab end clamps */}
          <mesh position={[-0.495, 0, 0]}>
            <boxGeometry args={[0.02, 1.02, 1.02]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#334155"
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0.495, 0, 0]}>
            <boxGeometry args={[0.02, 1.02, 1.02]} />
            <meshPhysicalMaterial
              color="#334155"
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>
        </group>
      );
    }

    // 4. Continuous Multi-Turn Helical Copper Solenoid Winding & Translucent Core
    if (part.id === "coil_ring_center" && axialHelixGeom) {
      return (
        <group>
          <mesh geometry={axialHelixGeom} castShadow>
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#D97706"
              emissive="#92400E"
              emissiveIntensity={0.25}
              metalness={0.92}
              roughness={0.18}
              clearcoat={0.65}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {/* Twin brass feeder terminals on bottom front connecting toward DC cell */}
          {[-1.85, 1.85].map((yEnd) => (
            <mesh key={yEnd} position={[0.56, yEnd, 0]}>
              <cylinderGeometry args={[0.09, 0.09, 0.24, 20]} />
              <meshPhysicalMaterial color="#F59E0B" metalness={0.92} roughness={0.2} />
            </mesh>
          ))}
        </group>
      );
    }

    if (
      (part.id.startsWith("coil_ring") || part.id === "catalyst_ring") &&
      torusHelixGeom
    ) {
      const isCatalyst = part.id === "catalyst_ring";
      return (
        <group>
          <mesh castShadow>
            <torusGeometry args={[1.0, 0.14, 24, 56]} />
            <meshPhysicalMaterial
              color={isCatalyst ? "#0F172A" : "#78350F"}
              metalness={0.7}
              roughness={0.35}
              opacity={effectiveOpacity}
              transparent={effectiveOpacity < 1}
            />
          </mesh>
          <mesh geometry={torusHelixGeom} castShadow>
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color={isCatalyst ? "#14B8A6" : "#D97706"}
              metalness={0.92}
              roughness={0.18}
              clearcoat={0.65}
              wireframe={effectiveWireframe}
            />
          </mesh>
        </group>
      );
    }

    if (part.id === "iron_core") {
      return (
        <group>
          <mesh castShadow receiveShadow renderOrder={3}>
            <cylinderGeometry args={[0.92, 0.92, 0.96, 48]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#94A3B8"
              metalness={0.35}
              roughness={0.18}
              clearcoat={0.85}
              opacity={effectiveOpacity}
              transparent={effectiveOpacity < 1}
              depthWrite={effectiveOpacity >= 0.9}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {[-0.47, 0.47].map((yPos) => (
            <mesh key={yPos} position={[0, yPos, 0]} castShadow>
              <cylinderGeometry args={[1.05, 1.05, 0.05, 48]} />
              <meshPhysicalMaterial
                color="#94A3B8"
                metalness={0.94}
                roughness={0.18}
              />
            </mesh>
          ))}
        </group>
      );
    }

    // 5. Realistic Earth Planet + Atmosphere (Orbital Gravitation)
    if (part.id === "planet_body") {
      return (
        <group>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.96, 64, 64]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              map={earthTex?.map ?? null}
              bumpMap={earthTex?.bumpMap ?? null}
              bumpScale={0.035}
              roughnessMap={earthTex?.roughnessMap ?? null}
              color={earthTex ? "#FFFFFF" : part.color}
              metalness={0.08}
              roughness={0.65}
              clearcoat={0.3}
              clearcoatRoughness={0.4}
              opacity={effectiveOpacity}
              transparent={effectiveOpacity < 1}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {/* Thin Rayleigh Scattering Blue Atmosphere Limb Halo */}
          <mesh scale={1.045}>
            <sphereGeometry args={[1, 48, 48]} />
            <meshPhysicalMaterial
              color="#38BDF8"
              emissive="#0284C7"
              emissiveIntensity={0.42}
              transparent
              opacity={cutawayActive ? 0.08 : 0.22}
              roughness={0.1}
              side={THREE.BackSide}
            />
          </mesh>
        </group>
      );
    }

    // 6. Multi-Part 3-Axis Spacecraft Orbiter
    if (part.id === "satellite_orbiter") {
      return (
        <group>
          {/* Gold kapton MLI main spacecraft bus */}
          <mesh castShadow>
            <boxGeometry args={[0.72, 0.72, 0.72]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#F59E0B"
              metalness={0.94}
              roughness={0.22}
              clearcoat={0.6}
              bumpMap={knurlBump}
              bumpScale={0.025}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {/* Twin deployable photovoltaic solar wings */}
          {[-1.15, 1.15].map((zOff) => (
            <mesh key={zOff} position={[0, 0, zOff]} castShadow>
              <boxGeometry args={[0.82, 0.06, 1.45]} />
              <meshPhysicalMaterial
                map={solarTex}
                color={solarTex ? "#FFFFFF" : "#1D4ED8"}
                metalness={0.55}
                roughness={0.18}
                clearcoat={0.85}
              />
            </mesh>
          ))}
          {/* High-gain silver antenna dish */}
          <mesh position={[-0.45, 0.22, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.36, 0.22, 24, 1, true]} />
            <meshPhysicalMaterial
              color="#E2E8F0"
              metalness={0.9}
              roughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      );
    }

    // 7. Bohr Nucleus Protons+Neutrons Cluster & Electron Wave Packet
    if (part.id === "nucleus_core") {
      return (
        <group>
          {nucleonOffsets.map((pos, idx) => (
            <mesh
              key={idx}
              position={[pos[0], pos[1], pos[2]]}
              castShadow
            >
              <sphereGeometry args={[0.36, 28, 28]} />
              <meshPhysicalMaterial
                ref={idx === 0 ? primaryMatRef : undefined}
                color={idx % 2 === 0 ? "#F43F5E" : "#94A3B8"}
                emissive={idx % 2 === 0 ? "#E11D48" : "#334155"}
                emissiveIntensity={idx % 2 === 0 ? 0.55 : 0.15}
                metalness={0.45}
                roughness={0.2}
                clearcoat={0.9}
              />
            </mesh>
          ))}
        </group>
      );
    }

    if (part.id === "electron_particle" || part.id === "projectile_sphere") {
      const isElectron = part.id === "electron_particle";
      return (
        <group>
          <mesh castShadow>
            <sphereGeometry args={[0.92, 48, 48]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color={isElectron ? "#22D3EE" : "#D97706"}
              emissive={isElectron ? "#06B6D4" : "#000000"}
              emissiveIntensity={isElectron ? 1.1 : 0}
              metalness={isElectron ? 0.2 : 0.92}
              roughness={0.14}
              clearcoat={0.85}
              bumpMap={!isElectron ? brushedBump : undefined}
              bumpScale={0.01}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {isElectron && (
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[1.28, 0.08, 16, 48]} />
              <meshStandardMaterial
                color="#38BDF8"
                emissive="#38BDF8"
                emissiveIntensity={1.2}
                transparent
                opacity={0.75}
              />
            </mesh>
          )}
        </group>
      );
    }

    // 8. Double-Convex Crystal Lens inside Gimbal Bezel (depthWrite=false so Center Ray is sharp inside!)
    if (part.id === "convex_lens" && lensGeom) {
      return (
        <group>
          <mesh geometry={lensGeom} renderOrder={4}>
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#7DD3FC"
              roughness={0.04}
              metalness={0.04}
              clearcoat={1.0}
              opacity={cutawayActive ? 0.14 : 0.26}
              transparent
              depthWrite={false}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {/* Matte black anodized gimbal mount ring */}
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.98, 0.075, 20, 56]} />
            <meshPhysicalMaterial
              color="#1E293B"
              metalness={0.88}
              roughness={0.28}
              bumpMap={knurlBump}
              bumpScale={0.02}
            />
          </mesh>
        </group>
      );
    }

    // 8b. Textbook Optical Arrow Pins (object_pin & image_pin) & Two-Plate AC Capacitor
    if (part.id === "object_pin" || part.id === "image_pin") {
      const isObj = part.id === "object_pin";
      const col = isObj ? "#10B981" : "#F59E0B";
      const emCol = isObj ? "#059669" : "#D97706";
      return (
        <group>
          <mesh position={[0, -0.08, 0]} castShadow>
            <cylinderGeometry args={[0.65, 0.65, 0.84, 24]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color={col}
              emissive={emCol}
              emissiveIntensity={0.45}
              metalness={0.25}
              roughness={0.22}
            />
          </mesh>
          <mesh position={[0, 0.42, 0]} castShadow>
            <coneGeometry args={[1.8, 0.24, 24]} />
            <meshPhysicalMaterial
              color={col}
              emissive={emCol}
              emissiveIntensity={0.65}
              metalness={0.3}
              roughness={0.2}
            />
          </mesh>
        </group>
      );
    }

    if (part.id === "cap_plate") {
      return (
        <group>
          {/* Parallel copper plates */}
          <mesh position={[0, 0.34, 0]} castShadow>
            <boxGeometry args={[1, 0.2, 1]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#D97706"
              metalness={0.9}
              roughness={0.2}
              bumpMap={brushedBump}
              bumpScale={0.015}
            />
          </mesh>
          <mesh position={[0, -0.34, 0]} castShadow>
            <boxGeometry args={[1, 0.2, 1]} />
            <meshPhysicalMaterial
              color="#3B82F6"
              metalness={0.85}
              roughness={0.22}
              bumpMap={brushedBump}
              bumpScale={0.015}
            />
          </mesh>
          {/* Dielectric spacer */}
          <mesh>
            <boxGeometry args={[0.92, 0.48, 0.92]} />
            <meshPhysicalMaterial
              color="#93C5FD"
              roughness={0.12}
              transparent
              opacity={0.24}
              depthWrite={false}
            />
          </mesh>
        </group>
      );
    }

    // 9. Ballistic Kinematics Cannon Barrel & Pedestal Mount
    if (part.id === "launcher_barrel") {
      return (
        <group>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.78, 1.06, 1.0, 48]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#475569"
              metalness={0.88}
              roughness={0.24}
              clearcoat={0.45}
              bumpMap={brushedBump}
              bumpScale={0.015}
              wireframe={effectiveWireframe}
            />
          </mesh>
          {/* Brass breech band & muzzle reinforcement collar */}
          <mesh position={[0, 0.44, 0]} castShadow>
            <cylinderGeometry args={[0.92, 0.92, 0.1, 48]} />
            <meshPhysicalMaterial
              color="#F59E0B"
              metalness={0.92}
              roughness={0.2}
              bumpMap={knurlBump}
              bumpScale={0.02}
            />
          </mesh>
          <mesh position={[0, -0.4, 0]} castShadow>
            <cylinderGeometry args={[1.14, 1.16, 0.16, 48]} />
            <meshPhysicalMaterial
              color="#D97706"
              metalness={0.9}
              roughness={0.24}
            />
          </mesh>
        </group>
      );
    }

    if (part.id === "launch_pedestal") {
      return (
        <group>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.85, 1.15, 0.9, 48]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#1E293B"
              metalness={0.78}
              roughness={0.34}
              bumpMap={brushedBump}
              bumpScale={0.02}
            />
          </mesh>
          {/* Heavy chamfered optical base flange */}
          <mesh position={[0, -0.45, 0]} receiveShadow>
            <cylinderGeometry args={[1.35, 1.4, 0.12, 48]} />
            <meshPhysicalMaterial
              color="#334155"
              metalness={0.85}
              roughness={0.28}
            />
          </mesh>
        </group>
      );
    }

    if (part.id === "target_ring") {
      return (
        <group>
          <mesh>
            <torusGeometry args={[1.0, 0.14, 20, 64]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#10B981"
              emissive="#059669"
              emissiveIntensity={0.75}
              metalness={0.75}
              roughness={0.22}
            />
          </mesh>
          <mesh rotation={[0, 0, 0]}>
            <torusGeometry args={[0.52, 0.08, 16, 48]} />
            <meshStandardMaterial
              color="#F59E0B"
              emissive="#D97706"
              emissiveIntensity={0.65}
            />
          </mesh>
        </group>
      );
    }

    // 10. Axial Color-Coded Resistor & Spring/Inductor Coil
    if (part.id === "resistor_body") {
      return (
        <group>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.92, 0.92, 0.85, 36]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color="#D6B88D"
              metalness={0.1}
              roughness={0.35}
              clearcoat={0.6}
            />
          </mesh>
          {/* Resistor color bands (Brown, Black, Red, Gold) */}
          {[
            { y: 0.25, col: "#78350F" },
            { y: 0.08, col: "#0F172A" },
            { y: -0.09, col: "#DC2626" },
            { y: -0.27, col: "#F59E0B" },
          ].map((band) => (
            <mesh key={band.y} position={[0, band.y, 0]}>
              <cylinderGeometry args={[0.95, 0.95, 0.08, 36]} />
              <meshPhysicalMaterial
                color={band.col}
                metalness={0.2}
                roughness={0.3}
              />
            </mesh>
          ))}
          {/* Chrome axial end leads */}
          <mesh position={[0, 0.52, 0]}>
            <cylinderGeometry args={[0.18, 0.18, 0.35, 20]} />
            <meshPhysicalMaterial
              color="#E2E8F0"
              metalness={0.95}
              roughness={0.14}
            />
          </mesh>
          <mesh position={[0, -0.52, 0]}>
            <cylinderGeometry args={[0.18, 0.18, 0.35, 20]} />
            <meshPhysicalMaterial
              color="#E2E8F0"
              metalness={0.95}
              roughness={0.14}
            />
          </mesh>
        </group>
      );
    }

    if ((part.id === "spring_coil" || part.id === "inductor_coil") && axialHelixGeom) {
      const isInductor = part.id === "inductor_coil";
      return (
        <group>
          {isInductor && (
            <mesh castShadow>
              <cylinderGeometry args={[0.52, 0.52, 0.96, 36]} />
              <meshPhysicalMaterial
                color="#334155"
                metalness={0.8}
                roughness={0.32}
              />
            </mesh>
          )}
          <mesh geometry={axialHelixGeom} castShadow>
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color={isInductor ? "#EA580C" : "#94A3B8"}
              metalness={0.92}
              roughness={0.18}
              clearcoat={0.5}
              wireframe={effectiveWireframe}
            />
          </mesh>
        </group>
      );
    }

    // 11. Capacitive Plates / Dielectric Slab / Chemical Kinetics Tray
    if (
      part.id === "dielectric_core" ||
      part.id === "reactant_pool" ||
      part.id === "product_pool"
    ) {
      return (
        <mesh castShadow receiveShadow renderOrder={3}>
          <boxGeometry args={[1, 1, 1]} />
          <meshPhysicalMaterial
            ref={primaryMatRef}
            map={contourTex}
            color={contourTex ? "#FFFFFF" : part.color}
            roughness={0.18}
            metalness={0.18}
            clearcoat={0.85}
            opacity={cutawayActive ? 0.25 : 0.72}
            transparent
            depthWrite={false}
            wireframe={effectiveWireframe}
          />
        </mesh>
      );
    }

    // 12. Enzyme Active Site + Multi-Atom Substrate / Inhibitor Clusters
    if (part.id === "substrate_ligand" || part.id === "inhibitor_ligand") {
      const isSub = part.id === "substrate_ligand";
      const bondColor = isSub ? "#14B8A6" : "#F43F5E";
      return (
        <group>
          <mesh castShadow>
            <sphereGeometry args={[0.72, 32, 32]} />
            <meshPhysicalMaterial
              ref={primaryMatRef}
              color={bondColor}
              metalness={0.15}
              roughness={0.18}
              clearcoat={0.9}
            />
          </mesh>
          {[
            [0.65, 0.3, 0.1],
            [-0.58, -0.22, 0.35],
            [0.15, -0.58, -0.4],
          ].map((pos, idx) => (
            <mesh key={idx} position={[pos[0], pos[1], pos[2]]} castShadow>
              <sphereGeometry args={[0.38, 24, 24]} />
              <meshPhysicalMaterial
                color={idx === 0 ? "#E2E8F0" : bondColor}
                metalness={0.18}
                roughness={0.2}
                clearcoat={0.85}
              />
            </mesh>
          ))}
        </group>
      );
    }

    // Universal Studio-Grade PBR Physical Material for all custom & general parts
    const isGlassLike = part.opacity < 0.75 && part.metalness < 0.25;
    const useBrushed = part.metalness >= 0.45 && part.shape !== "plane";
    return (
      <mesh castShadow receiveShadow>
        {renderFallbackShapeGeometry(part.shape)}
        <meshPhysicalMaterial
          ref={primaryMatRef}
          color={part.color}
          opacity={effectiveOpacity}
          transparent={effectiveOpacity < 1 || isGlassLike}
          depthWrite={effectiveOpacity >= 0.9 && !isGlassLike}
          metalness={part.metalness}
          roughness={Math.max(0.06, part.roughness)}
          clearcoat={part.metalness > 0.35 || isGlassLike ? 0.68 : 0.35}
          clearcoatRoughness={0.22}
          envMapIntensity={1.25}
          bumpMap={useBrushed ? brushedBump : undefined}
          bumpScale={useBrushed ? 0.014 : 0}
          wireframe={effectiveWireframe}
          side={
            part.shape === "plane" || part.shape === "tube"
              ? THREE.DoubleSide
              : THREE.FrontSide
          }
        />
      </mesh>
    );
  };

  return (
    <group
      ref={groupRef}
      name={`part:${moduleId}:${part.id}`}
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
      {renderRealisticAssembly()}
    </group>
  );
}
