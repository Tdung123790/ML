'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Database, BarChart2, Globe, ChevronRight, Info } from 'lucide-react';
import { useApi } from '../lib/api';
import { RunBadge, WarningsStrip } from './ui/Shared';

interface MetaResponse {
  kpis?: {
    raw_records?: number;
    unique_units?: number;
    models_compared?: number;
  };
  warnings?: string[];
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
  const { data, loading } = useApi<MetaResponse>('/api/meta');
  const kpis = data?.data?.kpis;
  const warnings = data?.data?.warnings;
  const run = data?.run;

  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-2 md:px-4 relative z-10 py-8 md:py-16 space-y-16">
      
      {/* Hero Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="max-w-4xl mx-auto"
      >
        <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-[0.2em] mb-4">
          AI-COMMERCE PATENT INTELLIGENCE
        </p>
        <h1 className="text-4xl md:text-6xl lg:text-7xl font-light tracking-tighter text-white mb-6 leading-tight">
          From Patent Data to <span className="font-medium bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-emerald-400">Technology Roadmaps</span>
        </h1>
        <p className="text-slate-400 text-base md:text-xl max-w-2xl mx-auto mb-8 font-light leading-relaxed">
          Ứng dụng Machine Learning để phân loại sáng chế AI-Commerce, khám phá các chủ đề công nghệ và dự báo xu hướng đến năm 2030.
        </p>

        {/* Cảnh báo và RunBadge */}
        <div className="max-w-2xl mx-auto mb-10 flex flex-col items-center gap-4">
          <RunBadge run={(run as unknown as RunType) || null} />
          {!loading && <WarningsStrip warnings={warnings} />}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={() => onNavigate('dashboard')}
            className="px-8 py-4 bg-white text-slate-900 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-indigo-50 transition-colors flex items-center gap-3 shadow-[0_0_30px_rgba(255,255,255,0.2)] hover:scale-105 duration-300"
          >
            Khám phá dữ liệu <ArrowRight size={16} />
          </button>
          <button
            onClick={() => onNavigate('compare')}
            className="px-8 py-4 bg-slate-900/50 backdrop-blur-xl text-white border border-white/10 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-slate-800 transition-colors flex items-center gap-3 hover:scale-105 duration-300"
          >
            Thử phân loại sáng chế <ArrowRight size={16} />
          </button>
        </div>
      </motion.div>

      {/* Pipeline Strip */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="w-full max-w-4xl mx-auto flex flex-wrap items-center justify-center gap-2 md:gap-4 text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-widest bg-slate-900/40 p-4 rounded-2xl border border-white/10"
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
        className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full text-left"
      >
        <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 group">
          <div className="flex justify-between items-start mb-2">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5">
              Raw publication records 
              <span title="Số dòng bản ghi thô trước khi deduplicate" className="flex items-center">
                <Info size={14} className="cursor-help text-slate-400 hover:text-white transition-colors" />
              </span>
            </p>
          </div>
          <h4 className="text-3xl font-light text-white">{loading ? '...' : (kpis?.raw_records?.toLocaleString() || '--')}</h4>
        </div>
        <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 group">
          <div className="flex justify-between items-start mb-2">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5">
              Unique patent units 
              <span title="Số canonical_unit_id duy nhất sau khi nhóm theo hồ sơ công bố ban đầu" className="flex items-center">
                <Info size={14} className="cursor-help text-slate-400 hover:text-white transition-colors" />
              </span>
            </p>
          </div>
          <h4 className="text-3xl font-light text-white">{loading ? '...' : (kpis?.unique_units?.toLocaleString() || '--')}</h4>
        </div>
        <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 group">
          <div className="flex justify-between items-start mb-2">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5">
              Models compared 
              <span title="Số lượng thuật toán được thử nghiệm và đối chiếu chéo trong Round 1" className="flex items-center">
                <Info size={14} className="cursor-help text-slate-400 hover:text-white transition-colors" />
              </span>
            </p>
          </div>
          <h4 className="text-3xl font-light text-white">{loading ? '...' : (kpis?.models_compared || '--')}</h4>
        </div>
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
          <p className="text-sm text-slate-400 leading-relaxed">Chuẩn hóa WIPO, USPTO, BigQuery và khám phá dữ liệu sáng chế.</p>
        </div>
        
        <div className="p-6 rounded-[2rem] bg-slate-900/40 backdrop-blur-xl border border-white/5">
          <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mb-6">
            <BarChart2 size={20} className="text-rose-400"/>
          </div>
          <h3 className="text-lg font-medium text-white mb-2">ML Patent Classification</h3>
          <p className="text-sm text-slate-400 leading-relaxed">Đối chiếu năm mô hình và phân loại R0/R1/R2 theo Codebook.</p>
        </div>
        
        <div className="p-6 rounded-[2rem] bg-slate-900/40 backdrop-blur-xl border border-white/5">
          <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mb-6">
            <Globe size={20} className="text-emerald-400"/>
          </div>
          <h3 className="text-lg font-medium text-white mb-2">Technology Forecast & Global Atlas</h3>
          <p className="text-sm text-slate-400 leading-relaxed">Dự báo theo giai đoạn và khám phá roadmap từng quốc gia.</p>
        </div>
      </motion.div>

      {/* Footer Meta */}
      <div className="text-[10px] text-slate-500 max-w-3xl mx-auto text-center pb-8">
        Nguồn dữ liệu: WIPO, USPTO, Google Patents Public Datasets (BigQuery). {run?.dataset_id ? `Dataset ID: ${run.dataset_id}` : ''}
      </div>

    </div>
  );
}