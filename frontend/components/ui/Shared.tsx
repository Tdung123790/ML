import React, { useState } from 'react';
import { RefreshCw, AlertTriangle, Download, Table, BarChart2 } from 'lucide-react';
import type { ApiError } from '../../lib/api';

export function RunBadge({ run, verified = false }: { run: { run_id?: string; is_demo?: boolean; model_version?: string; data_version?: string; evaluated_period?: string; sample_size?: number } | null; verified?: boolean }) {
  if (!run) return null;
  const isDemo = run.is_demo;

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs uppercase font-bold tracking-widest ${
      isDemo ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' 
      : verified ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
      : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'
    }`}>
      {isDemo ? (
        <>
          <AlertTriangle size={14} />
          <span>DEMO DATA</span>
        </>
      ) : verified ? (
        <span>Verified run: {run.run_id}</span>
      ) : (
        <span>Run: {run.run_id}</span>
      )}
      <span className="text-slate-500 border-l border-white/10 pl-2 ml-1">
        {run.model_version} | {run.data_version} | {run.evaluated_period} | n={run.sample_size}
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
        <p className="text-sm font-medium uppercase tracking-widest">Loading: {processName}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-6 text-center">
        <AlertTriangle size={24} className="text-rose-400 mx-auto mb-3" />
        <p className="text-rose-400 text-sm font-medium mb-4">{error.message || 'An error occurred while loading data'}</p>
        {onRetry && (
          <button onClick={onRetry} className="px-4 py-2 bg-rose-500/20 text-rose-300 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-rose-500/30 transition-colors">
            Retry
          </button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="border border-dashed border-white/10 rounded-2xl p-12 text-center">
        <p className="text-slate-400 text-sm mb-4">No data available for the selected filters</p>
        {onResetFilters && (
          <button onClick={onResetFilters} className="px-4 py-2 bg-white/5 text-white rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-white/10 transition-colors">
            Clear filters
          </button>
        )}
      </div>
    );
  }

  return <>{children}</>;
}

export function ChartFrame({ 
  title, 
  unit, 
  legend, 
  onDownloadCsv, 
  data,
  columns,
  children 
}: { 
  title: string; 
  unit?: string; 
  legend?: React.ReactNode; 
  onDownloadCsv?: () => void;
  data?: Record<string, unknown>[];
  columns?: { key: string; label: string }[];
  children: React.ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);

  return (
    <div className="bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-[2.5rem] p-6 flex flex-col relative">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <h3 className="text-lg font-medium text-white">{title}</h3>
          {unit && <p className="text-xs text-slate-500 uppercase tracking-widest mt-1">Unit: {unit}</p>}
        </div>
        <div className="flex items-center gap-3">
          {legend}
          {data && columns && (
            <button 
              onClick={() => setShowTable(!showTable)}
              aria-pressed={showTable}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest border transition-colors ${showTable ? 'bg-indigo-500 text-white border-indigo-400' : 'bg-slate-800 text-slate-300 border-white/10 hover:bg-slate-700'}`}
            >
              {showTable ? <BarChart2 size={16} /> : <Table size={16} />} 
              <span className="hidden sm:inline">{showTable ? 'Chart' : 'Table'}</span>
            </button>
          )}
          {onDownloadCsv && (
            <button onClick={onDownloadCsv} className="p-2 bg-white/5 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition-colors" aria-label="Download CSV">
              <Download size={16} />
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 min-h-[300px] relative flex flex-col">
        {showTable && data && columns ? (
          <div className="absolute inset-0 overflow-auto bg-slate-950/50 rounded-xl border border-white/5 p-4">
            <table className="w-full text-left text-sm text-slate-300 whitespace-nowrap">
              <thead className="text-xs text-slate-400 uppercase border-b border-white/10">
                <tr>
                  {columns.map((col, idx) => <th key={idx} className="pb-3 px-4">{col.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.map((row, i) => (
                  <tr key={i} className="border-b border-white/5 hover:bg-white/5">
                    {columns.map((col, idx) => (
                      <td key={idx} className="py-3 px-4">{row[col.key] !== undefined && row[col.key] !== null ? String(row[col.key]) : '--'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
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