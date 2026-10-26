'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, AlertTriangle, TrendingDown, Layers, Calendar, Filter } from 'lucide-react';
import { 
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine 
} from 'recharts';

// Dữ liệu mô phỏng theo Hình 31 (Chương 7.7)
const FORECAST_DATA = [
  { domain: 'Recommendation', observed: 95, predicted: 185, residual: -90 },
  { domain: 'Pricing', observed: 30, predicted: 40, residual: -10 },
  { domain: 'Search', observed: 52, predicted: 81, residual: -29 },
  { domain: 'Generative AI', observed: 119, predicted: 161, residual: -42 },
  { domain: 'Trust & Fraud', observed: 69, predicted: 88, residual: -19 },
  { domain: 'Logistics', observed: 62, predicted: 92, residual: -30 },
  { domain: 'Immersive', observed: 8, predicted: 6, residual: 2 },
  { domain: 'Marketing', observed: 30, predicted: 40, residual: -10 },
];

export default function Forecasting() {
  const [dataset, setDataset] = useState('ML_R2');
  const [period, setPeriod] = useState('Jan-Aug 2026');

  // Custom Tooltip cho Recharts để đồng bộ Dark Theme
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900/90 backdrop-blur-md border border-white/10 p-4 rounded-xl shadow-2xl">
          <p className="text-xs font-bold text-slate-300 uppercase tracking-widest mb-3">{label}</p>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center gap-3 text-sm mb-1">
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="text-slate-400">{entry.name}:</span>
              <span className="text-white font-mono">{entry.value}</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="p-8 space-y-8 relative z-10">
      {/* Tiêu đề & Bộ lọc */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h1 className="text-3xl font-light tracking-tighter text-white">Market Forecasting</h1>
          <p className="text-slate-400 mt-1 text-sm">Đối chiếu dữ liệu quan sát thực tế và kịch bản dự báo.</p>
        </div>
        
        {/* Control Panel */}
        <div className="flex gap-3 bg-slate-900/40 backdrop-blur-xl p-1.5 rounded-2xl border border-white/10">
          <div className="flex items-center gap-2 px-3 border-r border-white/10">
            <Layers size={14} className="text-slate-500" />
            <select 
              value={dataset} 
              onChange={(e) => setDataset(e.target.value)}
              className="bg-transparent text-xs font-bold uppercase tracking-widest text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="ML_R2">ML_R2 (Filtered)</option>
              <option value="ALL_MASTER">ALL_MASTER</option>
            </select>
          </div>
          <div className="flex items-center gap-2 px-3">
            <Calendar size={14} className="text-slate-500" />
            <select 
              value={period} 
              onChange={(e) => setPeriod(e.target.value)}
              className="bg-transparent text-xs font-bold uppercase tracking-widest text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="Jan-Aug 2026">Jan–Aug 2026</option>
              <option value="FY 2025">FY 2025</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards & Cảnh báo - Nhấn mạnh R2 âm */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-2 bg-rose-500/10 backdrop-blur-xl border border-rose-500/20 p-6 rounded-[2rem] flex items-center gap-5 shadow-[0_0_30px_rgba(244,63,94,0.05)]">
          <div className="p-3 bg-rose-500/20 rounded-2xl text-rose-400 border border-rose-500/30">
            <AlertTriangle size={24} />
          </div>
          <div>
            <h5 className="text-sm font-bold text-rose-400 uppercase tracking-widest mb-1">Dự báo chệch (Over-forecast)</h5>
            <p className="text-xs text-rose-300/80 leading-relaxed">
              Mô hình Damped Trend 3Y đang dự báo cao hơn thực tế ở hầu hết các nhóm công nghệ. Cần cập nhật dữ liệu để hiệu chuẩn.
            </p>
          </div>
        </div>

        <div className="bg-slate-900/60 backdrop-blur-xl p-6 rounded-[2rem] border border-white/10 hover:border-rose-500/30 transition-colors group">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-2 flex items-center gap-2">
            R² Score <TrendingDown size={12} className="text-rose-400" />
          </p>
          <h4 className="text-4xl font-light text-rose-400 font-mono">-0.3080</h4>
        </div>
        
        <div className="bg-slate-900/60 backdrop-blur-xl p-6 rounded-[2rem] border border-white/10 hover:bg-slate-800/60 transition-colors">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-2">RMSE</p>
          <h4 className="text-4xl font-light text-white font-mono">42.15</h4>
        </div>
      </div>

      {/* Biểu đồ chính */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Observed vs Forecast Bar Chart */}
        <div className="lg:col-span-2 bg-slate-900/40 backdrop-blur-xl p-8 rounded-[2.5rem] border border-white/10 h-[450px] flex flex-col relative overflow-hidden">
          <h3 className="text-lg font-medium text-white mb-6 flex items-center gap-2 relative z-10">
            <Activity size={18} className="text-indigo-400" />
            Observed versus Forecast (Jan-Aug 2026)
          </h3>
          <div className="flex-1 w-full h-full relative z-10">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={FORECAST_DATA} margin={{ top: 10, right: 10, left: -20, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis 
                  dataKey="domain" 
                  stroke="#64748b" 
                  fontSize={10} 
                  tickMargin={15}
                  angle={-35}
                  textAnchor="end"
                  tick={{ fill: '#64748b' }}
                />
                <YAxis stroke="#64748b" fontSize={10} tick={{ fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }}/>
                <Bar dataKey="observed" name="Observed (Actual)" fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={40} />
                <Bar dataKey="predicted" name="Predicted (ML)" fill="#d97706" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Residual/Sai số phân bố */}
        <div className="bg-slate-900/40 backdrop-blur-xl p-8 rounded-[2.5rem] border border-white/10 h-[450px] flex flex-col relative">
          <h3 className="text-lg font-medium text-white mb-6 flex items-center gap-2">
            <Filter size={18} className="text-rose-400" />
            Phân bố sai số (Residuals)
          </h3>
          <div className="flex-1 w-full h-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={FORECAST_DATA} margin={{ top: 10, right: 10, left: -20, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="domain" hide />
                <YAxis stroke="#64748b" fontSize={10} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <ReferenceLine y={0} stroke="#34d399" strokeDasharray="3 3" />
                <Line 
                  type="monotone" 
                  dataKey="residual" 
                  name="Residual Error" 
                  stroke="#f43f5e" 
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#f43f5e', strokeWidth: 2, stroke: '#1e293b' }} 
                  activeDot={{ r: 6 }} 
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 text-center">
             <p className="text-[10px] text-slate-500 uppercase tracking-widest">Đường tham chiếu 0: Dự báo chuẩn xác</p>
          </div>
        </div>
      </div>
    </div>
  );
}