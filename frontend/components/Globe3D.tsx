'use client';

import React, { useState, useRef, Suspense, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Sphere, Html, Float, PerspectiveCamera, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import { X, MapPin, ArrowRight, Activity } from 'lucide-react';

// --- Types & Data ---
interface MarkerData { id: string; name: string; position: [number, number, number]; details: string; roadmap: string[]; }

// 1. CÔNG THỨC CHUẨN XÁC: Đã sửa lại trục Theta (+180) theo đúng map thế giới Greenwich
const getCoordinates = (lat: number, lng: number, radius = 1.02): [number, number, number] => {
  const phi = (90 - lat) * (Math.PI / 180);
  // Three.js sử dụng trục Z âm làm điểm bắt đầu cho texture, nên cần +180 độ
  const theta = (lng + 180) * (Math.PI / 180); 
  return [
    -(radius * Math.sin(phi) * Math.cos(theta)),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  ];
};

// --- Sub-Components ---
const Marker = ({ data, onSelect }: { data: MarkerData; onSelect: (m: MarkerData) => void }) => {
  const [hovered, setHovered] = useState(false);
  const meshRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (meshRef.current && coreRef.current) {
      const t = state.clock.getElapsedTime();
      const s = 1 + Math.sin(t * 3) * 0.15;
      meshRef.current.scale.setScalar(s);
      
      const targetScale = hovered ? 1.5 : 1.0;
      coreRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.15);
    }
  });

  return (
    <group position={data.position}>
      <mesh ref={meshRef}>
        <sphereGeometry args={[0.035, 16, 16]} />
        <meshBasicMaterial color={hovered ? '#818cf8' : '#6366f1'} transparent opacity={0.4} />
      </mesh>
      
      <mesh
        ref={coreRef}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }}
        onClick={() => onSelect(data)}
      >
        <sphereGeometry args={[0.02, 16, 16]} />
        <meshStandardMaterial color={hovered ? '#f43f5e' : '#ef4444'} emissive={hovered ? '#f43f5e' : '#ef4444'} emissiveIntensity={2} />
      </mesh>

      {hovered && (
         <Html distanceFactor={8}>
            <div className="bg-slate-900/90 backdrop-blur-md text-white px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider whitespace-nowrap border border-white/10 shadow-xl flex items-center gap-2" style={{ transform: 'translate3d(0, -20px, 0)' }}>
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {data.name}
            </div>
        </Html>
      )}
    </group>
  );
};

const GlobeScene = ({ onMarkerClick }: { onMarkerClick: (m: MarkerData) => void }) => {
  const globeGroupRef = useRef<THREE.Group>(null);
  const waterTexture = useTexture('https://raw.githubusercontent.com/vasturiano/three-globe/master/example/img/earth-water.png');

  // ĐƯA MẢNG DATA VÀO TRONG COMPONENT ĐỂ KHÔNG BỊ CACHE TRÌNH DUYỆT
  const markers = useMemo<MarkerData[]>(() => [
    { id: 'vn', name: 'Vietnam', position: getCoordinates(14.0583, 108.2772), details: 'Regional Hub', roadmap: ['Phase 1: Local infrastructure', 'Phase 2: R&D Center', 'Phase 3: Market expansion'] },
    { id: 'us', name: 'USA', position: getCoordinates(39.0902, -95.7129), details: 'Innovation HQ', roadmap: ['Core AI Development', 'Strategic Partnerships', 'Global Compliance'] },
    { id: 'eu', name: 'Europe', position: getCoordinates(51.1657, 10.4515), details: 'Compliance Center', roadmap: ['GDPR Alignment', 'Green Energy', 'EU Market Entry'] },
    { id: 'cn', name: 'China', position: getCoordinates(35.8617, 104.1954), details: 'Manufacturing', roadmap: ['Supply Chain', 'Hardware Integration', 'Scalability Tests'] }
  ], []);

  useFrame((state) => {
    if (globeGroupRef.current) {
      globeGroupRef.current.rotation.y += 0.0015;
      globeGroupRef.current.scale.lerp(new THREE.Vector3(1, 1, 1), 0.035);
      globeGroupRef.current.position.lerp(new THREE.Vector3(0, 0, 0), 0.035);
      const targetRotationX = state.pointer.y * 0.15;
      globeGroupRef.current.rotation.x = THREE.MathUtils.lerp(globeGroupRef.current.rotation.x, targetRotationX, 0.05);
    }
  });

  return (
    <group ref={globeGroupRef} position={[0, 0, 5]} scale={15}>
      <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.5}>
        
        {/* Lõi đen */}
        <Sphere args={[0.98, 32, 32]}>
          <meshBasicMaterial color="#020617" />
        </Sphere>

        {/* 2. LƯỚI KÍCH CỠ NHỎ NHẤT (MẬT ĐỘ CỰC CAO): Đổi từ 128 lên 200x200 */}
        <Sphere args={[1, 200, 200]}>
          <meshBasicMaterial 
            color="#38bdf8" 
            wireframe={true} 
            transparent={true} 
            opacity={0.35} 
            alphaMap={waterTexture}
            blending={THREE.AdditiveBlending}
          />
        </Sphere>

        {/* Khí quyển */}
        <Sphere args={[1.05, 32, 32]}>
          <meshBasicMaterial 
            color="#4f46e5" 
            transparent={true} 
            opacity={0.15} 
            side={THREE.BackSide} 
            blending={THREE.AdditiveBlending}
          />
        </Sphere>

        {/* Render Markers */}
        {markers.map((marker) => (
          <Marker key={marker.id} data={marker} onSelect={onMarkerClick} />
        ))}
      </Float>
    </group>
  );
};

const RoadmapPopup = ({ data, onClose }: { data: MarkerData; onClose: () => void }) => {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[95%] max-w-lg bg-slate-900/80 backdrop-blur-2xl rounded-[2rem] border border-white/10 p-8 shadow-2xl z-50 overflow-hidden">
      <div className="flex justify-between items-start mb-8 relative z-10">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 flex items-center justify-center text-indigo-400">
            <Activity size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2 text-indigo-400 mb-1"><MapPin size={12} /><span className="text-[10px] font-bold uppercase tracking-[0.2em]">Node Terminal</span></div>
            <h2 className="text-2xl font-semibold tracking-tight text-white">{data.name} Expansion</h2>
          </div>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full text-slate-400 hover:text-white"><X size={20} /></button>
      </div>
      <div className="space-y-4 relative z-10">
        {data.roadmap.map((step, idx) => (
          <div key={idx} className="flex gap-5 items-start group">
            <div className="flex flex-col items-center">
              <div className="w-6 h-6 rounded-full border-2 border-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-400 group-hover:border-indigo-500 group-hover:text-indigo-400">{idx + 1}</div>
              {idx < data.roadmap.length - 1 && <div className="w-px h-10 bg-slate-800 my-1" />}
            </div>
            <div className="flex-1 pt-1">
              <p className="text-sm font-medium text-slate-300 group-hover:text-white">{step}</p>
              <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-wider">Scheduled for Q{idx + 1} 2026</p>
            </div>
            <ArrowRight size={14} className="mt-2 text-slate-600 opacity-0 group-hover:opacity-100 group-hover:text-indigo-400 -translate-x-2 group-hover:translate-x-0 transition-all duration-200" />
          </div>
        ))}
      </div>
    </motion.div>
  );
};

// --- Main Component ---
export default function Globe3D() {
  const [selectedRegion, setSelectedRegion] = useState<MarkerData | null>(null);

  return (
    <div className="relative w-full h-[700px] overflow-hidden rounded-[3rem] group">
      <div className="absolute top-10 left-10 z-10 pointer-events-none">
        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, ease: [0.19, 1, 0.22, 1] }}>
          <h3 className="text-white text-sm font-bold tracking-[0.4em] uppercase opacity-60">Global Infrastructure</h3>
          <h1 className="text-4xl font-light tracking-tighter text-white mt-2">Neural <span className="font-bold text-indigo-400">Nodes</span></h1>
          <p className="text-slate-400 text-xs mt-4 flex items-center gap-2">Live Global Nodes</p>
        </motion.div>
      </div>

      <div className="absolute inset-0">
        <Canvas dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
          <PerspectiveCamera makeDefault position={[0, 0, 7]} fov={35} />
          <ambientLight intensity={1} />
          
          <Suspense fallback={null}>
            <GlobeScene onMarkerClick={setSelectedRegion} />
          </Suspense>
          
          <OrbitControls 
            enablePan={false} 
            enableZoom={true} 
            minDistance={4} 
            maxDistance={9} 
            autoRotate={!selectedRegion}
            autoRotateSpeed={0.5}
            enableDamping
            dampingFactor={0.05}
          />
        </Canvas>
      </div>

      <AnimatePresence>
        {selectedRegion && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedRegion(null)} className="absolute inset-0 bg-slate-950/40 backdrop-blur-md z-40" />
            <RoadmapPopup data={selectedRegion} onClose={() => setSelectedRegion(null)} />
          </>
        )}
      </AnimatePresence>
    </div>
  );
}