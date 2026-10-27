'use client';

import React, { useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function RealOcean({ isExiting }: { isExiting: boolean }) {
  const geomRef = useRef<THREE.PlaneGeometry>(null);
  const groupRef = useRef<THREE.Group>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  
  const mouse = useRef({ x: 0, y: 0 });
  
  // Tái sử dụng Vector3 để tránh cấp phát bộ nhớ liên tục trong mỗi frame
  const lookAtPos = useRef(new THREE.Vector3(0, 0, 0));
  const targetCamPos = useRef(new THREE.Vector3());
  const targetLookAt = useRef(new THREE.Vector3());
  const frameCount = useRef(0);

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
    if (isExiting) {
      targetCamPos.current.set(0, 25, 2);
      targetLookAt.current.set(0, -20, -10);
    } else {
      targetCamPos.current.set(0, 2, 15);
      targetLookAt.current.set(0, 0, 0);
    }
    
    state.camera.position.lerp(targetCamPos.current, 0.04);
    lookAtPos.current.lerp(targetLookAt.current, 0.04);
    state.camera.lookAt(lookAtPos.current);

    if (groupRef.current && matRef.current) {
      if (isExiting) {
        matRef.current.opacity = THREE.MathUtils.lerp(matRef.current.opacity, 0.0, 0.06);
      } else {
        matRef.current.opacity = THREE.MathUtils.lerp(matRef.current.opacity, 1.0, 0.05);
        const targetRotX = -Math.PI / 2 + (mouse.current.y * 0.08); 
        const targetRotY = (mouse.current.x * 0.08);
        groupRef.current.rotation.x += (targetRotX - groupRef.current.rotation.x) * 0.05;
        groupRef.current.rotation.y += (targetRotY - groupRef.current.rotation.y) * 0.05;
      }
    }

    if (geomRef.current) {
      const positions = geomRef.current.attributes.position.array as Float32Array;
      const amplitude = isExiting ? 0.05 : 1.0;
      
      for (let i = 0; i < positions.length; i += 3) {
        const x = positions[i];
        const y = positions[i + 1];
        
        const wave1 = Math.sin(x * 0.2 + time * 0.8) * 0.4 * amplitude;
        const wave2 = Math.cos(y * 0.25 + time * 0.7) * 0.4 * amplitude;
        const wave3 = Math.sin((x + y) * 0.1 + time * 0.4) * 0.5 * amplitude;
        
        positions[i + 2] = wave1 + wave2 + wave3;
      }
      geomRef.current.attributes.position.needsUpdate = true;
      
      // Giảm tải CPU: Không tính lại pháp tuyến (normals) mỗi frame
      if (frameCount.current % 4 === 0) {
        geomRef.current.computeVertexNormals();
      }
      frameCount.current++;
    }
  });

  return (
    <group ref={groupRef} position={[0, -4, -10]}>
      <mesh>
        {/* Giảm số phân đoạn (segments) từ 128x128 xuống 64x64 */}
        <planeGeometry ref={geomRef} args={[100, 100, 64, 64]} />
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
      <Canvas frameloop={paused ? "never" : "always"} camera={{ position: [0, 2, 15], fov: 60 }}>
        <fog attach="fog" args={['#020617', 10, 40]} />
        <ambientLight intensity={0.2} color="#e0f2fe" />
        <directionalLight position={[10, 20, -10]} intensity={2.5} color="#38bdf8" />
        <pointLight position={[0, 5, 0]} intensity={10} color="#818cf8" distance={30} />
        
        <RealOcean isExiting={!!paused} />
      </Canvas>
    </div>
  );
}