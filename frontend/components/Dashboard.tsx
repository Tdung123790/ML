'use client';

import React, { useState } from 'react';
import { Upload, Database, FileText, PieChart, Loader2, AlertCircle, BarChart3, Hexagon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { API_BASE_URL } from '../lib/api';

// --- Types ---
interface KPI {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: string;
}

interface TopicResult {
  id: number;
  name: string;
  keywords: string[];
  weight: number;
}

interface RecordSample {
  id: string;
  title: string;
  w_score: number;
  category: string;
}

// --- Mock Data ---
const TOPIC_RESULTS: TopicResult[] = [
  { id: 1, name: "Market Dynamics", keywords: ["growth", "volatility", "entry", "expansion", "scale"], weight: 0.85 },
  { id: 2, name: "Consumer Behavior", keywords: ["retention", "satisfaction", "churn", "loyalty"], weight: 0.72 },
  { id: 3, name: "Operational Efficiency", keywords: ["cost", "waste", "lean", "optimize", "agile"], weight: 0.64 },
  { id: 4, name: "Digital Transformation", keywords: ["cloud", "automation", "api", "integration"], weight: 0.58 },
  { id: 5, name: "Risk Management", keywords: ["hedging", "exposure", "credit", "compliance"], weight: 0.49 },
  { id: 6, name: "Supply Chain Resilience", keywords: ["logistics", "latency", "node", "network", "freight"], weight: 0.42 },
];

const SAMPLE_RECORDS: RecordSample[] = Array.from({ length: 8 }).map((_, i) => ({
  id: `REC-${1000 + i}`,
  title: `Analysis of Strategic Node ${i + 1}`,
  w_score: (0.95 - i * 0.03),
  category: i % 2 === 0 ? "Strategic" : "Tactical",
}));

// --- Sub-Components ---

const KPICard = ({ label, value, icon, trend }: KPI) => (
  <div className="bg-slate-900/40 backdrop-blur-xl p-6 rounded-[2rem] border border-white/10 flex flex-col gap-4 group hover:bg-slate-800/60 transition-colors duration-300 relative overflow-hidden">
    <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
    <div className="flex justify-between items-start relative z-10">
      <div className="p-2.5 bg-white/5 rounded-xl border border-white/10 text-slate-400 group-hover:text-indigo-400 group-hover:border-indigo-500/30 transition-colors duration-300">
        {icon}
      </div>
      {trend && <span className="text-[10px] font-bold text-emerald-400 bg-emerald-400/10 px-2.5 py-1 rounded-md uppercase tracking-widest border border-emerald-400/20">{trend}</span>}
    </div>
    <div className="relative z-10">
      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">{label}</p>
      <h3 className="text-3xl font-light tracking-tighter text-white mt-1.5">{value}</h3>
    </div>
  </div>
);

// EXPLODING OBJECTS COMPONENT
const ExplodingTopic = ({ topic }: { topic: TopicResult }) => {
  return (
    <motion.div 
      className="relative flex items-center justify-center p-6 h-40 bg-slate-800/40 border border-white/5 rounded-[2rem] hover:bg-slate-800/80 hover:border-indigo-500/30 transition-colors cursor-crosshair group overflow-hidden"
      whileHover="hover"
      initial="rest"
    >
      <div className="absolute z-10 text-center pointer-events-none">
        <div className="flex justify-center mb-2 text-indigo-400/50 group-hover:text-indigo-400 transition-colors">
          <Hexagon size={24} />
        </div>
        <p className="text-sm font-medium text-white group-hover:text-indigo-300 transition-colors">{topic.name}</p>
      </div>

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {topic.keywords.map((kw, idx) => {
          const angle = (idx / topic.keywords.length) * Math.PI * 2;
          const radius = 60; // Distance to explode to
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;

          return (
            <motion.div
              key={kw}
              variants={{
                rest: { x: 0, y: 0, opacity: 0, scale: 0.5, filter: "blur(4px)" },
                hover: { 
                  x, y, opacity: 1, scale: 1, filter: "blur(0px)",
                  transition: { type: "spring", stiffness: 200, damping: 12, delay: idx * 0.04 }
                }
              }}
              className="absolute z-20 bg-indigo-500/20 backdrop-blur-md border border-indigo-500/30 text-indigo-200 text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-md whitespace-nowrap shadow-[0_0_15px_rgba(99,102,241,0.2)]"
            >
              {kw}
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
};


// --- Main Component ---

export default function Dashboard() {
  const [loading, setLoading] = useState(false);
  const [kpiData, setKpiData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${API_BASE_URL}/api/upload-eda`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      setKpiData(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 space-y-8 relative z-10">
      
      {/* Header & Upload */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h1 className="text-3xl font-light tracking-tighter text-white">Exploratory Data Analysis</h1>
          <p className="text-slate-400 mt-1 text-sm">Upload and analyze datasets via the clean-pipeline.</p>
        </div>
        <div className="relative group">
          <input
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-20"
            id="file-upload"
            disabled={loading}
          />
          <button
            className={`flex items-center gap-2.5 px-6 py-3.5 rounded-xl font-bold text-xs uppercase tracking-widest transition-all active:scale-[0.97] border relative z-10
              ${loading 
                ? 'bg-slate-800/80 text-slate-500 border-white/5 backdrop-blur-md' 
                : 'bg-white/10 backdrop-blur-md text-white border-white/20 group-hover:bg-white group-hover:text-slate-900 group-hover:border-white shadow-[0_0_20px_rgba(255,255,255,0.1)]'}`}
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            {loading ? 'Processing...' : 'Ingest CSV'}
          </button>
        </div>
      </div>

      {/* KPI Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <KPICard label="Total Records" value={kpiData?.row_count || '24.8k'} icon={<Database size={20} />} trend="+12%" />
        <KPICard label="Unique Units" value="1,242" icon={<PieChart size={20} />} />
        <KPICard label="Data Quality" value="98.2%" icon={<AlertCircle size={20} />} trend="Stable" />
        <KPICard label="Analysis Speed" value="450ms" icon={<BarChart3 size={20} />} />
      </div>

      <AnimatePresence>
        {error && (
          <motion.div 
            initial={{ opacity: 0, height: 0, clipPath: 'inset(0 0 100% 0)' }} 
            animate={{ opacity: 1, height: 'auto', clipPath: 'inset(0 0 0 0)' }} 
            exit={{ opacity: 0, height: 0, clipPath: 'inset(100% 0 0 0)' }}
            transition={{ type: "spring", bounce: 0, duration: 0.4 }}
            className="bg-rose-500/10 backdrop-blur-md border border-rose-500/20 p-4 rounded-xl flex items-center gap-3 text-rose-400 text-sm overflow-hidden"
          >
            <AlertCircle size={18} />
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Analysis Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* NMF Results - Exploding Objects */}
        <div className="lg:col-span-2 bg-slate-900/40 backdrop-blur-xl rounded-[2.5rem] border border-white/10 overflow-hidden p-8 flex flex-col relative">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(99,102,241,0.05),transparent_50%)] pointer-events-none" />
          
          <div className="flex justify-between items-center mb-8 relative z-10">
            <h3 className="text-lg font-medium text-white flex items-center gap-2">
              <Hexagon size={18} className="text-indigo-400" />
              Topic Clusters (NMF)
            </h3>
            <span className="text-[9px] font-bold text-indigo-400/80 uppercase tracking-[0.2em] bg-indigo-500/10 px-3 py-1.5 rounded-lg border border-indigo-500/20">
              Coherence: 0.68
            </span>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 relative z-10">
             {TOPIC_RESULTS.map((topic) => (
                <ExplodingTopic key={topic.id} topic={topic} />
             ))}
          </div>
        </div>

        {/* W-Score Table */}
        <div className="bg-slate-900/40 backdrop-blur-xl rounded-[2.5rem] border border-white/10 flex flex-col overflow-hidden relative">
          <div className="px-8 py-6 border-b border-white/10 relative z-10">
            <h3 className="text-lg font-medium text-white flex items-center gap-2">
              <FileText size={18} className="text-emerald-400" />
              Top Signatures
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto p-4 relative z-10">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-900/80 backdrop-blur-xl z-20">
                <tr>
                  <th className="px-4 py-3 text-[9px] font-bold text-slate-500 uppercase tracking-[0.2em] border-b border-white/5">Record</th>
                  <th className="px-4 py-3 text-[9px] font-bold text-slate-500 uppercase tracking-[0.2em] text-right border-b border-white/5">W-Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {SAMPLE_RECORDS.map((rec) => (
                  <tr key={rec.id} className="group hover:bg-white/5 transition-colors duration-200">
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-slate-300 line-clamp-1 group-hover:text-white transition-colors">{rec.title}</p>
                      <p className="text-[10px] text-slate-500 mt-1 font-mono">{rec.id}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                       <span className="font-mono text-[11px] font-medium text-emerald-400 bg-emerald-400/10 px-2 py-1.5 rounded-md border border-emerald-400/20 shadow-[0_0_10px_rgba(52,211,153,0.1)]">
                         {rec.w_score.toFixed(4)}
                       </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
