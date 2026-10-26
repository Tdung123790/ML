'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Database, BarChart2, ShieldCheck, Globe } from 'lucide-react';

export default function HomeTab({ onNavigate }: { onNavigate: (tab: string) => void }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-4 relative z-10 py-12 md:py-20">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
        className="max-w-4xl mx-auto"
      >
        

        <h1 className="text-5xl md:text-7xl font-light tracking-tighter text-white mb-6 leading-tight">
          Next-Gen <span className="font-medium bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-emerald-400">ML Research</span> Hub
        </h1>

        <p className="text-slate-400 text-lg md:text-xl max-w-2xl mx-auto mb-12 font-light leading-relaxed">
          Nền tảng hợp nhất để làm sạch dữ liệu tự động, phát hiện độ lệch thời gian (Temporal Drift), và truy vấn thông minh với AI Agent được định tuyến an toàn.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={() => onNavigate('dashboard')}
            className="px-8 py-4 bg-white text-slate-900 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-indigo-50 transition-colors flex items-center gap-3 shadow-[0_0_30px_rgba(255,255,255,0.2)] hover:scale-105 duration-300"
          >
            Bắt đầu Phân tích <ArrowRight size={16} />
          </button>
          <button
            onClick={() => onNavigate('chat')}
            className="px-8 py-4 bg-slate-900/50 backdrop-blur-xl text-white border border-white/10 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-slate-800 transition-colors flex items-center gap-3 hover:scale-105 duration-300"
          >
            <ShieldCheck size={16} className="text-emerald-400" />
            Hỏi AI Agent
          </button>
        </div>
      </motion.div>

      {/* Feature Cards */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.2, ease: "easeOut" }}
        className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-24 max-w-5xl mx-auto w-full text-left"
      >
        {[
          { icon: <Database size={20} className="text-indigo-400"/>, title: "Automated EDA", desc: "Tự động làm sạch CSV và phân cụm chủ đề bằng thuật toán NMF thực tế." },
          { icon: <BarChart2 size={20} className="text-rose-400"/>, title: "Model Inference", desc: "Đánh giá hiệu suất ML và phát hiện Temporal Drift theo thời gian thực." },
          { icon: <Globe size={20} className="text-emerald-400"/>, title: "Global 3D Node", desc: "Trực quan hóa lộ trình mở rộng hạ tầng qua không gian 3 chiều." },
        ].map((feature, i) => (
          <div key={i} className="p-6 rounded-[2rem] bg-slate-900/40 backdrop-blur-xl border border-white/5 hover:border-white/10 transition-colors group cursor-default">
            <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
              {feature.icon}
            </div>
            <h3 className="text-lg font-medium text-white mb-2">{feature.title}</h3>
            <p className="text-sm text-slate-400 leading-relaxed">{feature.desc}</p>
          </div>
        ))}
      </motion.div>
    </div>
  );
}