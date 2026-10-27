'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Database, BarChart2, Globe, ChevronRight } from 'lucide-react';
import { useApi, isVerifiedRun } from '../lib/api';
import { RunBadge, WarningsStrip, DataState } from './ui/Shared';

interface MetaResponse {
  kpis?: {
    raw_records?: number;
    unique_units?: number;
    models_compared?: number;
  };
  warnings?: Array<{ code: string; message: string; severity: string }>;
}

type RunType = {
  run_id?: string;
  is_demo?: boolean;
  model_version?: string;
  data_version?: string;
  evaluated_period?: string;
  sample_size?: number;
};

export default function HomeTab({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { data, loading, error, retry } = useApi<MetaResponse>('/api/meta');
  const kpis = data?.data?.kpis;
  const warnings = data?.data?.warnings;
  const run = data?.run;

  const warningStrings = warnings?.map((w) => w.message) || [];
  const isVerified = isVerifiedRun(run as unknown as RunType, warnings);

  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-2 md:px-4 relative z-10 py-8 md:py-16 space-y-16">
      
      {/* Hero Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="max-w-4xl mx-auto"
      >
        <p className="text-xs font-bold text-indigo-400 uppercase tracking-[0.2em] mb-4">
          AI-COMMERCE PATENT INTELLIGENCE
        </p>
        <h1 className="text-4xl md:text-6xl lg:text-7xl font-light tracking-tighter text-white mb-6 leading-tight">
          From Patent Data to <span className="font-medium bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-emerald-400">Technology Roadmaps</span>
        </h1>
        <p className="text-slate-400 text-base md:text-xl max-w-2xl mx-auto mb-8 font-light leading-relaxed">
          Applying Machine Learning to classify AI-Commerce patents, explore technology themes, and forecast trends up to 2030.
        </p>

        {/* Alerts and RunBadge */}
        <div className="max-w-2xl mx-auto mb-10 flex flex-col items-center gap-4">
          <RunBadge run={(run as unknown as RunType) || null} verified={isVerified} />
          {!loading && <WarningsStrip warnings={warningStrings} />}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={() => onNavigate('dashboard')}
            className="px-8 py-4 bg-white text-slate-900 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-indigo-50 transition-colors flex items-center gap-3 shadow-[0_0_30px_rgba(255,255,255,0.2)] hover:scale-105 duration-300"
          >
            Explore Data <ArrowRight size={16} />
          </button>
          <button
            onClick={() => onNavigate('compare')}
            className="px-8 py-4 bg-slate-900/50 backdrop-blur-xl text-white border border-white/10 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-slate-800 transition-colors flex items-center gap-3 hover:scale-105 duration-300"
          >
            Try Patent Classification <ArrowRight size={16} />
          </button>
        </div>
      </motion.div>

      {/* Pipeline Strip */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="w-full max-w-4xl mx-auto flex flex-wrap items-center justify-center gap-2 md:gap-4 text-xs font-bold text-slate-400 uppercase tracking-widest bg-slate-900/40 p-4 rounded-2xl border border-white/10"
      >
        <span className="text-white">Raw</span> <ChevronRight size={14} className="text-slate-600" />
        <span className="text-white">ML</span> <ChevronRight size={14} className="text-slate-600" />
        <span className="text-white">NMF</span> <ChevronRight size={14} className="text-slate-600" />
        <span className="text-white">Forecast</span> <ChevronRight size={14} className="text-slate-600" />
        <span className="text-white">Atlas</span>
      </motion.div>

      {/* 3 KPI Cards */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="w-full max-w-5xl mx-auto"
      >
        <DataState loading={loading} error={error} processName="Overview KPIs" onRetry={retry}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full text-left">
            <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 flex flex-col justify-between">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em] mb-3">
                  Raw publication records
                </p>
                <h4 className="text-3xl font-light text-white mb-3">{kpis?.raw_records?.toLocaleString() || '--'}</h4>
              </div>
              <p className="text-xs text-slate-500 bg-slate-950 p-3 rounded-xl border border-white/5 leading-relaxed">
                Number of raw records collected from sources before deduplication.
              </p>
            </div>
            <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 flex flex-col justify-between">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em] mb-3">
                  Unique patent units
                </p>
                <h4 className="text-3xl font-light text-white mb-3">{kpis?.unique_units?.toLocaleString() || '--'}</h4>
              </div>
              <p className="text-xs text-slate-500 bg-slate-950 p-3 rounded-xl border border-white/5 leading-relaxed">
                Number of unique canonical_unit_ids after grouping by original records.
              </p>
            </div>
            <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 flex flex-col justify-between">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em] mb-3">
                  Models compared
                </p>
                <h4 className="text-3xl font-light text-white mb-3">{kpis?.models_compared || '--'}</h4>
              </div>
              <p className="text-xs text-slate-500 bg-slate-950 p-3 rounded-xl border border-white/5 leading-relaxed">
                Number of algorithms tested and cross-validated (Round 1).
              </p>
            </div>
          </div>
        </DataState>
      </motion.div>

      {/* Feature Cards */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.3 }}
        className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full text-left"
      >
        <div className="p-6 rounded-[2rem] bg-slate-900/40 backdrop-blur-xl border border-white/5">
          <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mb-6">
            <Database size={20} className="text-indigo-400"/>
          </div>
          <h3 className="text-lg font-medium text-white mb-2">Data Processing & EDA</h3>
          <p className="text-sm text-slate-400 leading-relaxed">Standardize WIPO, USPTO, BigQuery and explore patent data.</p>
        </div>
        
        <div className="p-6 rounded-[2rem] bg-slate-900/40 backdrop-blur-xl border border-white/5">
          <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mb-6">
            <BarChart2 size={20} className="text-rose-400"/>
          </div>
          <h3 className="text-lg font-medium text-white mb-2">ML Patent Classification</h3>
          <p className="text-sm text-slate-400 leading-relaxed">Benchmark five models and classify R0/R1/R2 according to the Codebook.</p>
        </div>
        
        <div className="p-6 rounded-[2rem] bg-slate-900/40 backdrop-blur-xl border border-white/5">
          <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mb-6">
            <Globe size={20} className="text-emerald-400"/>
          </div>
          <h3 className="text-lg font-medium text-white mb-2">Technology Forecast & Global Atlas</h3>
          <p className="text-sm text-slate-400 leading-relaxed">Forecast by phase and explore individual country roadmaps.</p>
        </div>
      </motion.div>

      {/* Footer Meta */}
      <div className="text-xs text-slate-500 max-w-3xl mx-auto text-center pb-8">
        Data sources: WIPO, USPTO, Google Patents Public Datasets (BigQuery). {run?.dataset_id ? `Dataset ID: ${run.dataset_id}` : ''}
      </div>

    </div>
  );
}