'use client';

import React, { useState, useRef } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from 'framer-motion';
import { Activity, Search, AlertTriangle, CheckCircle2, Zap, History, LayoutGrid } from 'lucide-react';
import { API_BASE_URL } from '../lib/api';

// --- Types ---
interface Metrics {
  accuracy: string;
  f1_score: string;
  temporal_drift: string;
}

// --- Mock Data ---
const PERFORMANCE_METRICS: Metrics = {
  accuracy: "67.99%",
  f1_score: "0.642",
  temporal_drift: "Low",
};

const CONFUSION_MATRIX = [
  [142, 12, 5],
  [8, 128, 14],
  [2, 21, 134],
];

// --- Sub-Components ---

const MatrixCell = ({ value, max }: { value: number; max: number }) => {
  const intensity = value / max;
  return (
    <div 
      className="h-16 flex items-center justify-center font-mono text-sm rounded-xl border transition-colors duration-300"
      style={{ 
        backgroundColor: `rgba(99, 102, 241, ${intensity * 0.4 + 0.05})`,
        borderColor: `rgba(255, 255, 255, ${intensity * 0.2 + 0.05})`,
        color: intensity > 0.5 ? '#fff' : '#94a3b8',
        textShadow: intensity > 0.5 ? '0 2px 4px rgba(0,0,0,0.5)' : 'none'
      }}
    >
      {value}
    </div>
  );
};

// --- Main Component ---

export default function ModelCompare() {
  const [title, setTitle] = useState('');
  const [abstract, setAbstract] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ prediction: string; confidence: number; model_version: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const containerRef = useRef<HTMLDivElement>(null);

  // 3D Parallax Logic for the left panel
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  
  // High stiffness spring for responsive, fluid movement (Emil style)
  const springConfig = { damping: 25, stiffness: 200, mass: 0.5 };
  const mouseX = useSpring(x, springConfig);
  const mouseY = useSpring(y, springConfig);

  // Map mouse position to rotation angles (-8 to 8 degrees)
  const rotateX = useTransform(mouseY, [0, 1], ["8deg", "-8deg"]);
  const rotateY = useTransform(mouseX, [0, 1], ["-8deg", "8deg"]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pctX = (e.clientX - rect.left) / rect.width;
    const pctY = (e.clientY - rect.top) / rect.height;
    x.set(pctX);
    y.set(pctY);
  };

  const handleMouseLeave = () => {
    x.set(0.5);
    y.set(0.5);
  };

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !abstract) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, abstract }),
      });
      if (!res.ok) throw new Error("Inference failed");
      const data = await res.json();
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 space-y-8 relative z-10">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-light tracking-tighter text-white">Model Evaluation & Inference</h1>
        <p className="text-slate-400 mt-1 text-sm">Benchmarking performance against temporal drift datasets.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 perspective-[2000px]">
        
        {/* Left Column: Metrics & Matrix (3D Parallax Container) */}
        <motion.div 
          ref={containerRef}
          className="lg:col-span-2 space-y-6 relative"
          style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          {/* Base Glass Layer representing the 'board' */}
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-xl rounded-[3rem] border border-white/5 pointer-events-none" style={{ transform: "translateZ(-20px)" }} />

          {/* Metrics Row - Popped up in Z space */}
          <div className="text-[10px] text-slate-400 mb-2 font-bold uppercase tracking-widest pl-2">Demo Data</div>
          <div className="grid grid-cols-3 gap-4 relative z-10" style={{ transformStyle: "preserve-3d", transform: "translateZ(30px)" }}>
            <div className="bg-slate-900/60 backdrop-blur-xl p-6 rounded-[2rem] border border-white/10 hover:bg-slate-800/60 transition-colors shadow-2xl">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-2">Accuracy</p>
              <h4 className="text-4xl font-light text-white">{PERFORMANCE_METRICS.accuracy}</h4>
            </div>
            <div className="bg-slate-900/60 backdrop-blur-xl p-6 rounded-[2rem] border border-white/10 hover:bg-slate-800/60 transition-colors shadow-2xl">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-2">F1 Score</p>
              <h4 className="text-4xl font-light text-white">{PERFORMANCE_METRICS.f1_score}</h4>
            </div>
            <div className="bg-slate-900/60 backdrop-blur-xl p-6 rounded-[2rem] border border-white/10 flex items-center justify-between hover:bg-slate-800/60 transition-colors shadow-2xl">
              <div>
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-2">Mode</p>
                <h4 className="text-3xl font-light text-emerald-400">Demo</h4>
              </div>
              <Activity className="text-emerald-500/40" size={48} />
            </div>
          </div>

          {/* Temporal Drift Alert - Higher Z */}
          <div className="bg-amber-500/10 backdrop-blur-xl border border-amber-500/20 p-5 rounded-2xl flex items-center gap-4 relative z-10 shadow-2xl" style={{ transformStyle: "preserve-3d", transform: "translateZ(40px)" }}>
            <div className="p-2.5 bg-amber-500/20 rounded-xl text-amber-400 border border-amber-500/30">
              <AlertTriangle size={20} />
            </div>
            <div className="flex-1">
              <h5 className="text-sm font-medium text-amber-300">Temporal Drift Detected (Demo)</h5>
              <p className="text-[11px] text-amber-500/80 mt-1">Model performance may degrade on datasets post-2024. Retraining recommended.</p>
            </div>
          </div>

          {/* Confusion Matrix - Highest Z */}
          <div className="bg-slate-900/60 backdrop-blur-xl p-8 rounded-[2.5rem] border border-white/10 relative z-10 shadow-[0_30px_60px_rgba(0,0,0,0.4)]" style={{ transformStyle: "preserve-3d", transform: "translateZ(60px)" }}>
            <div className="flex justify-between items-center mb-8" style={{ transform: "translateZ(20px)" }}>
              <h3 className="text-xl font-medium text-white flex items-center gap-3">
                <LayoutGrid size={20} className="text-indigo-400" />
                Confusion Matrix <span className="text-xs text-slate-500 font-normal ml-2">(Demo Data)</span>
              </h3>
              <div className="flex gap-4 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-500">
                <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-indigo-500/40"/> Alpha</span>
                <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-indigo-500/70"/> Beta</span>
                <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]"/> Gamma</span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3" style={{ transformStyle: "preserve-3d", transform: "translateZ(10px)" }}>
              {CONFUSION_MATRIX.flat().map((v, i) => (
                <MatrixCell key={i} value={v} max={150} />
              ))}
            </div>
          </div>
        </motion.div>

        {/* Right Column: Prediction Form */}
        <div className="h-full">
          <div className="bg-slate-900/40 backdrop-blur-xl p-8 rounded-[2.5rem] border border-white/10 flex flex-col h-full shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-[80px] pointer-events-none" />

            <h3 className="text-xl font-medium text-white mb-8 flex items-center gap-3 relative z-10">
              <Zap size={20} className="text-indigo-400" />
              Live Inference
            </h3>
            
            <form onSubmit={handlePredict} className="space-y-6 flex-1 relative z-10">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-2.5 block">Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter document title..."
                  className="w-full bg-slate-950/60 border border-white/10 rounded-2xl px-5 py-4 text-base text-white focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-colors placeholder:text-slate-600 shadow-inner"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-2.5 block">Abstract Content</label>
                <textarea
                  value={abstract}
                  onChange={(e) => setAbstract(e.target.value)}
                  placeholder="Paste context data here..."
                  rows={5}
                  className="w-full bg-slate-950/60 border border-white/10 rounded-2xl px-5 py-4 text-base text-white focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-colors resize-none placeholder:text-slate-600 shadow-inner"
                />
              </div>
              
              <div className="pt-4">
                 <button
                   type="submit"
                   disabled={loading || !title || !abstract}
                   className="w-full bg-white text-slate-900 py-4 rounded-2xl font-bold text-[11px] uppercase tracking-[0.2em] transition-[background-color,opacity,transform] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-200 flex items-center justify-center gap-3 shadow-[0_0_20px_rgba(255,255,255,0.15)]"
                 >
                   {loading ? <Search className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
                   {loading ? 'Analyzing Vector...' : 'Execute Model'}
                 </button>
              </div>
            </form>

            <AnimatePresence>
              {error && (
                <motion.div
                  role="alert"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center gap-3 relative z-10"
                >
                  <AlertTriangle size={18} />
                  {error}
                </motion.div>
              )}
              {result && (
                <motion.div
                  initial={{ opacity: 0, height: 0, clipPath: 'inset(0 0 100% 0)' }}
                  animate={{ opacity: 1, height: 'auto', clipPath: 'inset(0 0 0 0)' }}
                  exit={{ opacity: 0, height: 0, clipPath: 'inset(100% 0 0 0)' }}
                  transition={{ type: "spring", bounce: 0, duration: 0.4 }}
                  className="mt-8 pt-8 border-t border-white/10 relative z-10"
                >
                  <div className="flex justify-between items-center mb-5">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-[0.2em]">Prediction Result (Demo)</span>
                    {result.confidence < 0.9 && (
                      <span className="text-[9px] bg-amber-500/10 text-amber-400 px-2.5 py-1 rounded font-bold uppercase tracking-widest border border-amber-500/20">
                        Human Review Req
                      </span>
                    )}
                  </div>
                  
                  <div className="bg-indigo-500/10 backdrop-blur-md p-5 rounded-2xl border border-indigo-500/20 relative overflow-hidden group hover:border-indigo-500/40 transition-colors">
                    <div className="relative z-10 flex justify-between items-end">
                      <div>
                        <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-[0.2em]">Detected Pattern</p>
                        <h4 className="text-2xl font-light text-white mt-1 capitalize group-hover:text-indigo-100 transition-colors">
                          {result.prediction.replace('_', ' ')}
                        </h4>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] text-slate-500 uppercase tracking-[0.2em] mb-1">Confidence</p>
                        <p className="font-mono text-xl font-medium text-indigo-400">{(result.confidence * 100).toFixed(1)}%</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-5 flex items-center justify-between text-[9px] font-bold uppercase tracking-[0.2em] text-slate-500">
                     <span className="flex items-center gap-1.5"><History size={12} /> Executed just now</span>
                     <span>Model: {result.model_version}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
