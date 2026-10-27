import React from 'react';
import { RefreshCw, AlertTriangle, Download, Table } from 'lucide-react';
import type { ApiError } from '../../lib/api';

export function RunBadge({ run }: { run: { run_id?: string; is_demo?: boolean; model_version?: string; data_version?: string; evaluated_period?: string; sample_size?: number } | null }) {
  if (!run) return null;
  const isDemo = run.is_demo;

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[10px] uppercase font-bold tracking-widest ${
      isDemo ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'
    }`}>
      {isDemo ? (
        <>
          <AlertTriangle size={12} />
          <span>DỮ LIỆU MINH HỌA</span>
        </>
      ) : (
        <>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>Verified run: {run.run_id}</span>
        </>
      )}
      <span className="text-slate-500 border-l border-white/10 pl-2 ml-1">
        v{run.model_version} | {run.data_version} | {run.evaluated_period} | n={run.sample_size}
      </span>
    </div>
  );
}

export function DataState({
  loading,
  error,
  isEmpty,
  processName,
  onRetry,
  onResetFilters,
  children
}: {
  loading: boolean;
  error: ApiError | null;
  isEmpty?: boolean;
  processName: string;
  onRetry?: () => void;
  onResetFilters?: () => void;
  children: React.ReactNode;
}) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <RefreshCw size={24} className="animate-spin mb-4 text-indigo-400" />
        <p className="text-sm font-medium uppercase tracking-widest">Đang tải: {processName}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-6 text-center">
        <AlertTriangle size={24} className="text-rose-400 mx-auto mb-3" />
        <p className="text-rose-400 text-sm font-medium mb-4">{error.message || 'Đã xảy ra lỗi khi tải dữ liệu'}</p>
        {onRetry && (
          <button onClick={onRetry} className="px-4 py-2 bg-rose-500/20 text-rose-300 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-rose-500/30 transition-colors">
            Thử lại
          </button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="border border-dashed border-white/10 rounded-2xl p-12 text-center">
        <p className="text-slate-400 text-sm mb-4">Chưa có dữ liệu cho bộ lọc đang chọn</p>
        {onResetFilters && (
          <button onClick={onResetFilters} className="px-4 py-2 bg-white/5 text-white rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-white/10 transition-colors">
            Xóa bộ lọc
          </button>
        )}
      </div>
    );
  }

  return <>{children}</>;
}

export function ChartFrame({ title, unit, legend, onDownloadCsv, children }: { title: string, unit?: string, legend?: React.ReactNode, onDownloadCsv?: () => void, children: React.ReactNode }) {
  return (
    <div className="bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-[2.5rem] p-6 flex flex-col relative">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <h3 className="text-lg font-medium text-white">{title}</h3>
          {unit && <p className="text-[10px] text-slate-500 uppercase tracking-widest mt-1">Đơn vị: {unit}</p>}
        </div>
        <div className="flex items-center gap-3">
          {legend}
          {onDownloadCsv && (
            <button onClick={onDownloadCsv} className="p-2 bg-white/5 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition-colors" aria-label="Tải CSV">
              <Download size={16} />
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 min-h-[300px] relative">
        {children}
        <div className="absolute bottom-0 right-0 p-2 opacity-0 hover:opacity-100 transition-opacity">
           <button className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 rounded-lg text-[10px] font-bold text-slate-300 uppercase tracking-widest border border-white/10 shadow-lg">
             <Table size={12} /> Xem dạng bảng
           </button>
        </div>
      </div>
    </div>
  );
}

export function WarningsStrip({ warnings }: { warnings?: string[] }) {
  if (!warnings || warnings.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 mb-6">
      {warnings.map((w, i) => (
        <div key={i} className="flex items-center gap-3 bg-amber-500/10 border border-amber-500/20 text-amber-400 px-4 py-3 rounded-xl text-sm font-medium">
          <AlertTriangle size={16} className="shrink-0" />
          <p>{w}</p>
        </div>
      ))}
    </div>
  );
}