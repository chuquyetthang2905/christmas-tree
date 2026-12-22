import { MeshReflectorMaterial } from '@react-three/drei';

/** Sàn phản chiếu (máy mạnh) hoặc sàn bóng thường (máy yếu), cùng ụ tuyết dưới gốc cây. */
export function Floor({ reflector }: { reflector: boolean }) {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0} receiveShadow={false}>
        <circleGeometry args={[60, 64]} />
        {reflector ? (
          <MeshReflectorMaterial
            resolution={512}
            blur={[300, 90]}
            mixBlur={1}
            mixStrength={28}
            mirror={0.6}
            roughness={0.85}
            depthScale={0.9}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.3}
            color="#0c0a1c"
            metalness={0.6}
          />
        ) : (
          <meshStandardMaterial color="#0c0a1c" metalness={0.7} roughness={0.32} envMapIntensity={0.7} />
        )}
      </mesh>
      {/* ụ tuyết quanh gốc */}
      <mesh position-y={-0.55} scale={[1, 0.18, 1]}>
        <sphereGeometry args={[4.6, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#e9f1ff" roughness={0.9} emissive="#1b2440" emissiveIntensity={0.35} />
      </mesh>
      {/* thân cây */}
      <mesh position-y={0.6}>
        <cylinderGeometry args={[0.28, 0.42, 1.4, 16]} />
        <meshStandardMaterial color="#4a2c1a" roughness={0.85} />
      </mesh>
    </group>
  );
}
