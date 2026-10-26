'use client';

import React, { useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function RealOcean({ isExiting }: { isExiting: boolean }) {
  const geomRef = useRef<THREE.PlaneGeometry>(null);
  const groupRef = useRef<THREE.Group>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  
  const mouse = useRef({ x: 0, y: 0 });
  // Ref để kiểm soát mượt mà điểm nhìn của camera
  const lookAtPos = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      mouse.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('mousemove', onMouseMove);
    return () => window.removeEventListener('mousemove', onMouseMove);
  }, []);

  useFrame((state) => {
    const time = state.clock.getElapsedTime();

    // === HIỆU ỨNG CAMERA CẤT CÁNH ===
    // 1. Vị trí Camera: Từ ngang mặt biển (y=2) vọt lên trời cao (y=25)
    const targetCamPos = isExiting ? new THREE.Vector3(0, 25, 2) : new THREE.Vector3(0, 2, 15);
    state.camera.position.lerp(targetCamPos, 0.04);

    // 2. Góc nhìn (LookAt): Cắm thẳng từ trên không trung xuống mặt nước
    const targetLookAt = isExiting ? new THREE.Vector3(0, -20, -10) : new THREE.Vector3(0, 0, 0);
    lookAtPos.current.lerp(targetLookAt, 0.04);
    state.camera.lookAt(lookAtPos.current);

    if (groupRef.current && matRef.current) {
      if (isExiting) {
        // Mặt biển mờ dần trong sương đen khi bay lên quá cao
        matRef.current.opacity = THREE.MathUtils.lerp(matRef.current.opacity, 0.0, 0.06);
      } else {
        matRef.current.opacity = THREE.MathUtils.lerp(matRef.current.opacity, 1.0, 0.05);
        // Parallax nghiêng khi chuột di chuyển
        const targetRotX = -Math.PI / 2 + (mouse.current.y * 0.08); 
        const targetRotY = (mouse.current.x * 0.08);
        groupRef.current.rotation.x += (targetRotX - groupRef.current.rotation.x) * 0.05;
        groupRef.current.rotation.y += (targetRotY - groupRef.current.rotation.y) * 0.05;
      }
    }

    if (geomRef.current) {
      const positions = geomRef.current.attributes.position.array as Float32Array;
      for (let i = 0; i < positions.length; i += 3) {
        const x = positions[i];
        const y = positions[i + 1];
        
        // Càng cất cánh cao, sóng càng phẳng lặng lại
        const amplitude = isExiting ? 0.05 : 1.0;
        const wave1 = Math.sin(x * 0.2 + time * 0.8) * 0.4 * amplitude;
        const wave2 = Math.cos(y * 0.25 + time * 0.7) * 0.4 * amplitude;
        const wave3 = Math.sin((x + y) * 0.1 + time * 0.4) * 0.5 * amplitude;
        
        positions[i + 2] = wave1 + wave2 + wave3;
      }
      geomRef.current.attributes.position.needsUpdate = true;
      geomRef.current.computeVertexNormals();
    }
  });

  return (
    <group ref={groupRef} position={[0, -4, -10]}>
      <mesh>
        <planeGeometry ref={geomRef} args={[100, 100, 128, 128]} />
        <meshStandardMaterial 
          ref={matRef}
          color="#0284c7"
          roughness={0.15}
          metalness={0.8}
          side={THREE.DoubleSide}
          transparent
          opacity={1}
        />
      </mesh>
    </group>
  );
}

export default function InteractiveBackground({ paused }: { paused?: boolean }) {
  return (
    <div className="fixed inset-0 z-[-1] pointer-events-none bg-[#020617]">
      <Canvas frameloop="always" camera={{ position: [0, 2, 15], fov: 60 }}>
        <fog attach="fog" args={['#020617', 10, 40]} />
        <ambientLight intensity={0.2} color="#e0f2fe" />
        <directionalLight position={[10, 20, -10]} intensity={2.5} color="#38bdf8" />
        <pointLight position={[0, 5, 0]} intensity={10} color="#818cf8" distance={30} />
        
        <RealOcean isExiting={!!paused} />
      </Canvas>
    </div>
  );
}