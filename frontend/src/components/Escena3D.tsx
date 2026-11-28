import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Float, RoundedBox } from "@react-three/drei";
import { useMemo, useRef } from "react";
import type { Group, Mesh } from "three";

/**
 * Escena 3D decorativa: hojas de respuesta y piezas geométricas que flotan.
 * Solo se usa en el inicio de sesión y en los paneles; nunca durante el examen.
 */
const TINTA = "#1b2a41";
const PETROLEO = "#2c7a7b";
const ARENA = "#f5f1ea";
const AMBAR = "#c98a2b";
const PIZARRA = "#4a6378";

function Hoja({ posicion, rotacion, color = ARENA }: { posicion: [number, number, number]; rotacion: [number, number, number]; color?: string }) {
  // Hoja de respuestas con burbujas (A, B, C, D) en relieve
  const burbujas = useMemo(() => {
    const lista: { x: number; y: number; llena: boolean }[] = [];
    for (let f = 0; f < 5; f++) {
      const llena = (f * 7 + 3) % 4;
      for (let c = 0; c < 4; c++) lista.push({ x: -0.42 + c * 0.28, y: 0.55 - f * 0.28, llena: c === llena });
    }
    return lista;
  }, []);
  return (
    <Float speed={1.4} rotationIntensity={0.35} floatIntensity={0.9}>
      <group position={posicion} rotation={rotacion}>
        <RoundedBox args={[1.5, 2, 0.06]} radius={0.05} smoothness={4} castShadow>
          <meshStandardMaterial color={color} roughness={0.85} />
        </RoundedBox>
        <mesh position={[0, 0.82, 0.035]}>
          <boxGeometry args={[1.1, 0.08, 0.01]} />
          <meshStandardMaterial color={PIZARRA} />
        </mesh>
        {burbujas.map((b, i) => (
          <mesh key={i} position={[b.x, b.y, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.075, 0.075, 0.02, 24]} />
            <meshStandardMaterial color={b.llena ? TINTA : "#d9d2c5"} roughness={0.6} />
          </mesh>
        ))}
      </group>
    </Float>
  );
}

function Pieza({ tipo, posicion, color, escala = 1, velocidad = 1 }: { tipo: "ico" | "toro" | "octa" | "esfera"; posicion: [number, number, number]; color: string; escala?: number; velocidad?: number }) {
  const ref = useRef<Mesh>(null);
  useFrame((_, d) => {
    if (ref.current) {
      ref.current.rotation.x += d * 0.25 * velocidad;
      ref.current.rotation.y += d * 0.35 * velocidad;
    }
  });
  return (
    <Float speed={2 * velocidad} floatIntensity={1.2}>
      <mesh ref={ref} position={posicion} scale={escala} castShadow>
        {tipo === "ico" && <icosahedronGeometry args={[0.5, 0]} />}
        {tipo === "toro" && <torusGeometry args={[0.42, 0.14, 24, 64]} />}
        {tipo === "octa" && <octahedronGeometry args={[0.45, 0]} />}
        {tipo === "esfera" && <sphereGeometry args={[0.3, 40, 40]} />}
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.15} flatShading={tipo !== "esfera" && tipo !== "toro"} />
      </mesh>
    </Float>
  );
}

function Conjunto({ compacto, posicion = [0, 0, 0], escala = 1 }: { compacto?: boolean; posicion?: [number, number, number]; escala?: number }) {
  const grupo = useRef<Group>(null);
  useFrame(({ pointer }, d) => {
    if (!grupo.current) return;
    // Paralaje suave con el mouse
    grupo.current.rotation.y += (pointer.x * 0.25 - grupo.current.rotation.y) * Math.min(1, d * 3);
    grupo.current.rotation.x += (-pointer.y * 0.12 - grupo.current.rotation.x) * Math.min(1, d * 3);
  });
  return (
    <group ref={grupo} position={posicion} scale={escala}>
      <Hoja posicion={[-0.6, 0.15, 0]} rotacion={[-0.15, 0.45, -0.12]} />
      <Hoja posicion={[0.9, -0.2, -1]} rotacion={[-0.1, -0.35, 0.1]} color="#e9e2d6" />
      <Pieza tipo="ico" posicion={[1.9, 1.2, -0.4]} color={PETROLEO} escala={0.9} />
      <Pieza tipo="toro" posicion={[-2.1, -1, 0.2]} color={AMBAR} velocidad={0.7} />
      <Pieza tipo="octa" posicion={[-1.9, 1.35, -0.8]} color={PIZARRA} escala={0.8} velocidad={1.2} />
      {!compacto && <Pieza tipo="esfera" posicion={[1.6, -1.45, 0.6]} color="#e3f0ef" />}
      <ContactShadows position={[0, -2.1, 0]} opacity={0.35} scale={9} blur={2.6} far={4} color={TINTA} />
    </group>
  );
}

export default function Escena3D({ compacto = false, className, posicion, escala }: { compacto?: boolean; className?: string; posicion?: [number, number, number]; escala?: number }) {
  return (
    <div className={className} aria-hidden>
      <Canvas camera={{ position: [0, 0, 6], fov: 42 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.85} />
        <directionalLight position={[3, 4, 5]} intensity={1.6} castShadow />
        <directionalLight position={[-4, -2, 2]} intensity={0.5} color="#c7dcdc" />
        <Conjunto compacto={compacto} posicion={posicion} escala={escala} />
      </Canvas>
    </div>
  );
}
