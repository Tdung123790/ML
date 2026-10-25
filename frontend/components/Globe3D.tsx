'use client';

import React, { useState, useRef, Suspense } from 'react';
import { Canvas, useFrame, ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Sphere, Html, Float, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import { X, MapPin, ArrowRight, Activity } from 'lucide-react';

// --- Types ---
interface MarkerData {
  id: string;
  name: string;
  position: [number, number, number];
  details: string;
  roadmap: string[];
}

// --- Constants & Data ---
const MARKERS: MarkerData[] = [
  {
    id: 'vn',
    name: 'Vietnam',
    position: [0.81, 0.33, 0.48],
    details: 'Regional Hub - Southeast Asia',
    roadmap: ['Phase 1: Local infrastructure', 'Phase 2: R&D Center', 'Phase 3: Market expansion']
  },
  {
    id: 'us',
    name: 'USA',
    position: [-0.72, 0.53, 0.44],
    details: 'Innovation HQ',
    roadmap: ['Core AI Development', 'Strategic Partnerships', 'Global Compliance']
  },
  {
    id: 'eu',
    name: 'Europe',
    position: [0.15, 0.76, 0.63],
    details: 'Compliance & Ethics Center',
    roadmap: ['GDPR Alignment', 'Green Energy Initiatives', 'EU Market Entry']
  },
  {
    id: 'cn',
    name: 'China',
    position: [0.78, 0.54, -0.32],
    details: 'Manufacturing & Scaling',
    roadmap: ['Supply Chain Optimization', 'Hardware Integration', 'Scalability Tests']
  }
];

// --- Sub-Components ---

const Marker = ({ data, onSelect }: { data: MarkerData; onSelect: (m: MarkerData) => void }) => {
  const [hovered, setHovered] = useState(false);
  const meshRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (meshRef.current && coreRef.current) {
      const t = state.clock.getElapsedTime();
      const s = 1 + Math.sin(t * 3) * 0.15;
      meshRef.current.scale.set(s, s, s);
      
      const targetScale = hovered ? 1.5 : 1.0;
      coreRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.15);
    }
  });

  return (
    <group position={data.position}>
      <mesh ref={meshRef}>
        <sphereGeometry args={[0.045, 16, 16]} />
        <meshBasicMaterial color={hovered ? '#818cf8' : '#6366f1'} transparent opacity={0.3} />
      </mesh>
      
      <mesh
        ref={coreRef}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
        onClick={() => onSelect(data)}
      >
        <sphereGeometry args={[0.025, 16, 16]} />
        <meshStandardMaterial 
          color={hovered ? '#f43f5e' : '#ef4444'} 
          emissive={hovered ? '#f43f5e' : '#ef4444'}
          emissiveIntensity={hovered ? 2 : 1}
        />
      </mesh>

      {hovered && (
         <Html distanceFactor={8}>
            <div
              className="bg-slate-900/90 backdrop-blur-md text-white px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider whitespace-nowrap pointer-events-none border border-white/10 shadow-xl flex items-center gap-2"
              style={{ transform: 'translate3d(0, -20px, 0)' }}
            >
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

  useFrame((state) => {
    if (globeGroupRef.current) {
      globeGroupRef.current.rotation.y += 0.0015;

      const targetRotationX = state.pointer.y * 0.2;
      const targetRotationY = state.pointer.x * 0.2;
      
      globeGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        globeGroupRef.current.rotation.x,
        targetRotationX,
        0.05
      );
    }
  });

  return (
    <Float 
      speed={2} 
      rotationIntensity={0.4} 
      floatIntensity={0.8}
    >
      <group ref={globeGroupRef}>
        {/* Holographic Wireframe Globe */}
        <Sphere args={[1, 32, 32]}>
          <meshStandardMaterial 
            color="#818cf8" 
            wireframe={true} 
            transparent={true} 
            opacity={0.3} 
          />
        </Sphere>

        {/* Markers */}
        {MARKERS.map((marker) => (
          <Marker key={marker.id} data={marker} onSelect={onMarkerClick} />
        ))}
      </group>
    </Float>
  );
};


const RoadmapPopup = ({ data, onClose }: { data: MarkerData; onClose: () => void }) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 20 }}
      transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[95%] max-w-lg bg-slate-900/80 backdrop-blur-2xl rounded-[2rem] border border-white/10 p-8 shadow-2xl z-50 overflow-hidden"
    >
      <div className="flex justify-between items-start mb-8 relative z-10">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 flex items-center justify-center text-indigo-400">
            <Activity size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2 text-indigo-400 mb-1">
              <MapPin size={12} />
              <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Node Terminal</span>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              {data.name} Expansion
            </h2>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-white/10 rounded-full transition-all active:scale-95 group text-slate-400 hover:text-white"
        >
          <X size={20} />
        </button>
      </div>

      <div className="space-y-4 relative z-10">
        {data.roadmap.map((step, idx) => (
          <div key={idx} className="flex gap-5 items-start group">
            <div className="flex flex-col items-center">
              <div className="w-6 h-6 rounded-full border-2 border-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-400 group-hover:border-indigo-500 group-hover:text-indigo-400 transition-colors duration-200">
                {idx + 1}
              </div>
              {idx < data.roadmap.length - 1 && (
                <div className="w-px h-10 bg-slate-800 my-1" />
              )}
            </div>
            <div className="flex-1 pt-1">
              <p className="text-sm font-medium text-slate-300 group-hover:text-white transition-colors duration-200">
                {step}
              </p>
              <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-wider">Scheduled for Q{idx + 1} 2026</p>
            </div>
            <ArrowRight size={14} className="mt-2 text-slate-600 opacity-0 group-hover:opacity-100 group-hover:text-indigo-400 -translate-x-2 group-hover:translate-x-0 transition-all duration-200" />
          </div>
        ))}
      </div>

      <button
        onClick={onClose}
        className="w-full mt-10 py-4 bg-white text-slate-900 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-slate-100 transition-colors active:scale-[0.97] relative z-10"
      >
        Synchronize Data
      </button>
      
      <div className="absolute -top-20 -right-20 w-64 h-64 bg-indigo-500/20 rounded-full blur-[80px] pointer-events-none" />
    </motion.div>
  );
};


// --- Main Component ---

export default function Globe3D() {
  const [selectedRegion, setSelectedRegion] = useState<MarkerData | null>(null);

  return (
    <div className="relative w-full h-[700px] overflow-hidden rounded-[3rem] group">
      {/* UI Overlay: Header */}
      <div className="absolute top-10 left-10 z-10 pointer-events-none">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: [0.19, 1, 0.22, 1] }}
        >
          <h3 className="text-white text-sm font-bold tracking-[0.4em] uppercase opacity-60">
            Global Infrastructure
          </h3>
          <h1 className="text-4xl font-light tracking-tighter text-white mt-2">Neural <span className="font-bold text-indigo-400">Nodes</span></h1>
          <p className="text-slate-400 text-xs mt-4 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live Network Status: 100% Operational
          </p>
        </motion.div>
      </div>

      {/* 3D Canvas */}
      <Suspense fallback={
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-transparent">
          <div className="w-12 h-12 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin mb-4" />
        </div>
      }>
        <Canvas dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
          {/* Pushed camera back to avoid clipping/darkness */}
          <PerspectiveCamera makeDefault position={[0, 0, 7]} fov={35} />
          
          <ambientLight intensity={1.5} />
          <pointLight position={[10, 10, 10]} intensity={2} color="#818cf8" />
          
          <GlobeScene onMarkerClick={setSelectedRegion} />
          
          <OrbitControls 
            enablePan={false} 
            minDistance={4} 
            maxDistance={9} 
            autoRotate={!selectedRegion}
            autoRotateSpeed={0.8}
            enableDamping
            dampingFactor={0.05}
          />
        </Canvas>
      </Suspense>

      {/* Roadmap Popup & Backdrop */}
      <AnimatePresence>
        {selectedRegion && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setSelectedRegion(null)}
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-md z-40"
            />
            <RoadmapPopup 
              data={selectedRegion} 
              onClose={() => setSelectedRegion(null)} 
            />
          </>
        )}
      </AnimatePresence>

      {/* Navigation Help */}
      <div className="absolute bottom-10 right-10 flex items-center gap-6 z-10 pointer-events-none opacity-60 transition-opacity duration-300 group-hover:opacity-100">
        <div className="text-[10px] text-slate-400 uppercase tracking-[0.2em] text-right">
          Interactive Environment<br />
          Drag to explore
        </div>
        <div className="w-px h-10 bg-white/20" />
        <div className="flex gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
          <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
          <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
        </div>
      </div>
    </div>
  );
}
