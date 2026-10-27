'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useApi, apiClient } from '../lib/api';
import { DataState, ChartFrame } from './ui/Shared';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Upload, AlertTriangle, FileText, CheckCircle2, Info } from 'lucide-react';
import { motion } from 'framer-motion';

// --- Interfaces for API Responses ---
interface MetaDataResponse {
  kpis: {
    raw_records: number;
    unique_units: number;
    completeness: { title_abstract_date_non_empty_share: number; rule: string };
    coverage: { first_date: string; last_date: string; partial_year: number };
  };
}

interface TrendPoint { time: string; count: number; is_partial: boolean }
interface HeatmapPoint { year: number; month: number; count: number }
interface SourcePoint { source: string; year: number; count: number }
interface CountryPoint { country: string; count: number }

interface TopicResult { topic_id: number; top_terms: string[] }
interface TopicYearCount { publication_year: string | number; topic_id: number; count: number }
interface LeaderboardRow { n_topics: string | number; ARI_two_seeds: string | number; topic_diversity: string | number; selection_score: string | number }
interface TopicsDataResponse {
  topics: TopicResult[];
  selection_score_nmf: number;
  sample_size: number;
  year_counts: TopicYearCount[];
  leaderboard: LeaderboardRow[];
}
interface TopicExample { canonical_unit_id: string; publication_year: string; title: string; patent_lookup_url: string }

interface QualityMissingness { field: string; missing_n: number; missing_pct: number | string }
interface QualityProvenance { source_systems: string; n: number }
interface QualityDataResponse {
  audit_passes: boolean;
  missingness: QualityMissingness[];
  provenance: QualityProvenance[];
}

interface UploadPreviewData {
  column_mapping: Record<string, string>;
  preview: Record<string, string | number>[];
  warnings: string[];
}

interface UploadAnalyzeData {
  summary: string;
  kpis: { row_count: number; data_quality: number; missing_values_after_cleaning: number };
}

// --- Component Code ---
const SUB_TABS = [
  { id: 'overview', label: 'Data Overview' },
  { id: 'trends', label: 'EDA Trends' },
  { id: 'topics', label: 'Topic Explorer' },
  { id: 'quality', label: 'Quality & Provenance' },
  { id: 'upload', label: 'Upload File' }
];

function OverviewTab() {
  const { data, loading, error, retry } = useApi<MetaDataResponse>('/api/meta');
  
  return (
    <DataState loading={loading} error={error} processName="Data Overview" onRetry={retry}>
      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Raw publication records</h4>
              <p className="text-4xl font-light text-white mt-3">{data.data.kpis.raw_records.toLocaleString('en-US')}</p>
              <p className="text-sm text-slate-500 mt-2">Total raw data rows collected before deduplication.</p>
            </div>
            
            <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Unique patent units</h4>
              <p className="text-4xl font-light text-white mt-3">{data.data.kpis.unique_units.toLocaleString('en-US')}</p>
              <p className="text-sm text-slate-500 mt-2">Number of unique patent units counted by canonical_unit_id.</p>
            </div>
            
            <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Data completeness</h4>
              <p className="text-4xl font-light text-white mt-3">
                {(data.data.kpis.completeness.title_abstract_date_non_empty_share * 100).toFixed(2)}%
              </p>
              <p className="text-sm text-slate-500 mt-2">{data.data.kpis.completeness.rule}</p>
            </div>
            
            <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Coverage period</h4>
              <p className="text-4xl font-light text-white mt-3">
                {data.data.kpis.coverage.first_date.substring(0,4)} – {data.data.kpis.coverage.last_date.substring(0,4)}
              </p>
              {data.data.kpis.coverage.partial_year && (
                <p className="text-sm text-slate-500 mt-2 flex items-center gap-1">
                  <AlertTriangle size={14} className="text-amber-400" />
                  Partial data recorded in year {data.data.kpis.coverage.partial_year}.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </DataState>
  );
}

function TrendsTab() {
  const { data: trendRes, loading: l1, error: e1, retry: r1 } = useApi<{ series: TrendPoint[] }>('/api/eda/trend?granularity=year');
  const { data: heatRes, loading: l2, error: e2, retry: r2 } = useApi<{ heatmap: HeatmapPoint[] }>('/api/eda/heatmap');
  const { data: srcRes, loading: l3, error: e3, retry: r3 } = useApi<{ sources: SourcePoint[] }>('/api/eda/sources');
  const { data: ctryRes, loading: l4, error: e4, retry: r4 } = useApi<{ countries: CountryPoint[] }>('/api/eda/countries?top=15');
  
  const pivotedSources = useMemo(() => {

    if (!srcRes) return { data: [], keys: [] };
    const map = new Map<number, Record<string, number | string>>();
    const srcSet = new Set<string>();
    srcRes.data.sources.forEach((item: SourcePoint) => {
      if (!map.has(item.year)) map.set(item.year, { year: item.year });
      const record = map.get(item.year)!;
      record[item.source] = item.count;
      srcSet.add(item.source);
    });
    return { 
      data: Array.from(map.values()).sort((a,b) => Number(a.year) - Number(b.year)), 
      keys: Array.from(srcSet) 
    };
  }, [srcRes]);

  const heatData = heatRes?.data?.heatmap || [];
  const heatYears = Array.from(new Set(heatData.map(d => d.year))).sort((a, b) => a - b);
  const heatMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const maxHeatVal = Math.max(...heatData.map(d => d.count), 1);

  const isLoading = l1 || l2 || l3 || l4;
  const firstError = e1 || e2 || e3 || e4;
  const handleRetry = () => { if (e1) r1(); if (e2) r2(); if (e3) r3(); if (e4) r4(); };

  return (
    <DataState loading={isLoading} error={firstError} processName="EDA Trends" onRetry={handleRetry}>
      <div className="space-y-6">
        <div className="grid lg:grid-cols-2 gap-6">
          <ChartFrame 
            title="Patent Trend over Time" 
            unit="Units"
            data={trendRes?.data?.series as unknown as Record<string, unknown>[]}
            columns={[
              { key: 'time', label: 'Time' },
              { key: 'count', label: 'Count' }
            ]}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendRes?.data?.series || []} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
                <Legend />
                <Line type="monotone" name="Count" dataKey="count" stroke="#818cf8" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartFrame>

          <ChartFrame 
            title="Monthly Registration Heatmap" 
            unit="Count"
            data={heatData as unknown as Record<string, unknown>[]}
            columns={[
              { key: 'year', label: 'Year' },
              { key: 'month', label: 'Month' },
              { key: 'count', label: 'Count' }
            ]}
          >
            <div className="flex-1 w-full overflow-x-auto min-h-[300px] flex flex-col justify-center pb-4">
               <div className="grid gap-1 min-w-[500px]" style={{ gridTemplateColumns: `40px repeat(${heatYears.length}, minmax(30px, 1fr))` }}>
                  <div className="text-xs text-slate-500 self-end text-center mb-2">Month</div>
                  {heatYears.map(y => <div key={`hy-${y}`} className="text-center text-xs text-slate-400 mb-2">{y}</div>)}
                  
                  {heatMonths.map(m => (
                     <React.Fragment key={`hm-${m}`}>
                       <div className="text-center pr-2 text-xs text-slate-400 self-center">{m}</div>
                       {heatYears.map(y => {
                          const val = heatData.find(d => d.year === y && d.month === m)?.count || 0;
                          const intensity = val > 0 ? 0.2 + (val / maxHeatVal) * 0.8 : 0;
                          return (
                             <div 
                               key={`${y}-${m}`} 
                               className="aspect-square rounded-md border border-white/5 flex items-center justify-center text-[10px] text-white/80 transition-colors" 
                               style={{ backgroundColor: val > 0 ? `rgba(52, 211, 153, ${intensity})` : 'rgba(30, 41, 59, 0.5)' }} 
                               title={`${m}/${y}: ${val.toLocaleString('en-US')} records`}
                             >
                               {val > 0 ? val : ''}
                             </div>
                          )
                       })}
                     </React.Fragment>
                  ))}
               </div>
            </div>
          </ChartFrame>

          <ChartFrame 
            title="Source Contribution" 
            unit="Raw publication records"
            data={pivotedSources.data as unknown as Record<string, unknown>[]}
            columns={[
              { key: 'year', label: 'Year' },
              ...pivotedSources.keys.map(k => ({ key: k, label: k }))
            ]}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pivotedSources.data} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
                <Legend />
                {pivotedSources.keys.map((key, i) => (
                  <Bar key={key} dataKey={key} stackId="a" fill={`hsl(${(i * 50) % 360}, 70%, 60%)`} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </ChartFrame>

          <ChartFrame 
            title="Top Jurisdictions" 
            unit="Unique units"
            data={ctryRes?.data?.countries as unknown as Record<string, unknown>[]}
            columns={[
              { key: 'country', label: 'Country' },
              { key: 'count', label: 'Count' }
            ]}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ctryRes?.data?.countries || []} layout="vertical" margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                <XAxis type="number" stroke="#94a3b8" fontSize={12} />
                <YAxis dataKey="country" type="category" stroke="#94a3b8" fontSize={12} width={60} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
                <Bar dataKey="count" name="Count" fill="#f43f5e" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartFrame>
        </div>
      </div>
    </DataState>
  );
}

const ExplodeWord = ({ word }: { word: string }) => (
  <motion.span 
    whileHover={{ y: -3, color: '#818cf8', scale: 1.05 }} 
    className="inline-block transition-colors px-1 cursor-default text-emerald-300 bg-emerald-500/10 rounded-md border border-emerald-500/20 mr-1.5 mb-1.5"
  >
    {word}
  </motion.span>
);

function TopicsTab() {
  const { data: topicsRes, loading, error, retry } = useApi<TopicsDataResponse>('/api/topics');
  const [selectedTopic, setSelectedTopic] = useState<number | null>(null);
  const [examples, setExamples] = useState<TopicExample[]>([]);
  const [loadingExamples, setLoadingExamples] = useState(false);

  const loadExamples = async (id: number) => {
    if (selectedTopic === id) return;
    setSelectedTopic(id);
    setLoadingExamples(true);
    try {
      const res = await apiClient<{ examples: TopicExample[] }>(`/api/topics/${id}/examples?limit=10`);
      setExamples(res.data.examples);
    } catch {
      setExamples([]);
    }
    setLoadingExamples(false);
  };

  const activeK = topicsRes?.data?.topics?.length || 0;
  const leaderboard = topicsRes?.data?.leaderboard || [];

  const topicChartData = useMemo(() => {
    if (!topicsRes || !selectedTopic) return [];
    const filtered = topicsRes.data.year_counts.filter(d => d.topic_id === selectedTopic);
    return filtered.sort((a, b) => Number(a.publication_year) - Number(b.publication_year));
  }, [topicsRes, selectedTopic]);

  return (
    <DataState loading={loading} error={error} processName="Topic Explorer" onRetry={retry}>
      {topicsRes && (
        <div className="space-y-6">
          <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 overflow-x-auto">
             <h3 className="text-lg font-medium text-white mb-4">Topic Selection Leaderboard</h3>
             <table className="w-full text-left text-sm text-slate-300">
               <thead className="text-xs text-slate-400 uppercase border-b border-white/10">
                 <tr>
                   <th className="pb-3 px-4">Number of clusters (k)</th>
                   <th className="pb-3 px-4">Diversity</th>
                   <th className="pb-3 px-4">ARI (Stability)</th>
                   <th className="pb-3 px-4">Selection Score</th>
                   <th className="pb-3 px-4">Status</th>
                 </tr>
               </thead>
               <tbody>
                 {leaderboard.map((row) => {
                   const k = Number(row.n_topics);
                   const isSelected = k === activeK;
                   return (
                     <tr key={k} className={`border-b border-white/5 ${isSelected ? 'bg-indigo-500/10' : ''}`}>
                       <td className="py-3 px-4">{k}</td>
                       <td className="py-3 px-4">{Number(row.topic_diversity).toFixed(3)}</td>
                       <td className="py-3 px-4">{Number(row.ARI_two_seeds).toFixed(3)}</td>
                       <td className="py-3 px-4 font-mono font-bold text-indigo-300">{Number(row.selection_score).toFixed(4)}</td>
                       <td className="py-3 px-4">
                         {isSelected ? <span className="text-indigo-400 font-bold flex items-center gap-2"><CheckCircle2 size={16}/> Selected</span> : <span className="text-slate-500">Not selected</span>}
                       </td>
                     </tr>
                   );
                 })}
               </tbody>
             </table>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
               <h3 className="text-lg font-medium text-white mb-4">Selected Topics (k={activeK})</h3>
               <div className="space-y-3">
                 {topicsRes.data.topics.map((t: TopicResult) => (
                   <button 
                     key={t.topic_id} 
                     onClick={() => loadExamples(t.topic_id)}
                     className={`text-left w-full p-4 rounded-xl border transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 ${selectedTopic === t.topic_id ? 'bg-white/10 border-indigo-500 shadow-md' : 'bg-slate-950 border-white/5 hover:bg-white/5'}`}
                   >
                     <p className="text-sm font-bold text-slate-300 mb-2">Topic {t.topic_id}</p>
                     <div className="flex flex-wrap">
                       {t.top_terms.map((term: string, idx: number) => <ExplodeWord key={idx} word={term} />)}
                     </div>
                   </button>
                 ))}
               </div>
            </div>

            <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 flex flex-col">
               <h3 className="text-lg font-medium text-white mb-1">Example Patents</h3>
               <p className="text-xs text-slate-500 mb-4">Sample of n={topicsRes.data.sample_size.toLocaleString('en-US')} records distributed by cluster.</p>
               
               <div className="flex-1 overflow-x-auto bg-slate-950 rounded-xl border border-slate-800 p-4">
                  {!selectedTopic ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500">
                       <Info size={32} className="mb-2 opacity-50" />
                       <p className="text-sm">Select a topic on the left to view example records.</p>
                    </div>
                  ) : loadingExamples ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500">
                       <p className="text-sm animate-pulse">Loading records...</p>
                    </div>
                  ) : examples.length > 0 ? (
                    <table className="w-full text-left text-sm text-slate-300 whitespace-nowrap">
                      <thead className="text-xs text-slate-400 uppercase border-b border-white/10">
                        <tr>
                          <th className="pb-3 px-2">Year</th>
                          <th className="pb-3 px-2">Record ID</th>
                          <th className="pb-3 px-2">Title</th>
                        </tr>
                      </thead>
                      <tbody>
                        {examples.map((ex, i) => (
                          <tr key={i} className="border-b border-white/5 hover:bg-white/5">
                            <td className="py-3 px-2">{ex.publication_year}</td>
                            <td className="py-3 px-2 font-mono text-xs text-indigo-300">
                               {ex.patent_lookup_url ? (
                                 <a href={ex.patent_lookup_url} target="_blank" rel="noopener noreferrer" className="hover:underline">{ex.canonical_unit_id}</a>
                               ) : (
                                 <span>{ex.canonical_unit_id}</span>
                               )}
                            </td>
                            <td className="py-3 px-2 max-w-[200px] truncate" title={ex.title}>{ex.title}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="text-sm text-slate-500 mt-4 text-center">No example records found for this topic.</p>
                  )}
               </div>
            </div>
          </div>

          {selectedTopic && topicChartData.length > 0 && (
            <div className="mt-6">
              <ChartFrame 
                title={`Topic ${selectedTopic} Trends over Time`} 
                unit="Patents"
                data={topicChartData as unknown as Record<string, unknown>[]}
                columns={[
                  { key: 'publication_year', label: 'Year' },
                  { key: 'count', label: 'Count' }
                ]}
              >
                <p className="text-xs text-slate-500 mb-4 px-2">Based on a sample of n={topicsRes.data.sample_size.toLocaleString('en-US')} assigned records.</p>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={topicChartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="publication_year" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
                    <Bar dataKey="count" name="Documents Count" fill="#34d399" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartFrame>
            </div>
          )}
        </div>
      )}
    </DataState>
  );
}

function QualityTab() {
  const { data, loading, error, retry } = useApi<QualityDataResponse>('/api/eda/quality');
  
  return (
    <DataState loading={loading} error={error} processName="Quality & Provenance" onRetry={retry}>
      {data && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
            <h3 className="text-lg font-medium text-white mb-4">Data Quality Audit</h3>
            <div className={`p-4 rounded-xl border flex items-start gap-3 mb-6 ${data.data.audit_passes ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-rose-500/10 border-rose-500/20 text-rose-400'}`}>
              <CheckCircle2 size={24} className="shrink-0" />
              <div>
                 <p className="font-bold">{data.data.audit_passes ? 'Passed Audit' : 'Audit Warning'}</p>
                 <p className="text-sm opacity-80 mt-1">Data integrity evaluation (data_quality_audit) based on row counts and expected source logic.</p>
              </div>
            </div>
            
            <h4 className="text-sm font-medium text-slate-400 uppercase tracking-widest mb-3">Missingness Indicators</h4>
            <table className="w-full text-left text-sm text-slate-300">
               <thead className="text-xs text-slate-500 border-b border-white/10">
                 <tr>
                   <th className="pb-2">Data Field</th>
                   <th className="pb-2">Null Count</th>
                   <th className="pb-2">% Ratio</th>
                 </tr>
               </thead>
               <tbody>
                 {data.data.missingness.map((m: QualityMissingness, i: number) => (
                   <tr key={i} className="border-b border-white/5">
                     <td className="py-2">{m.field}</td>
                     <td className="py-2">{m.missing_n}</td>
                     <td className="py-2">{Number(m.missing_pct).toFixed(2)}%</td>
                   </tr>
                 ))}
               </tbody>
            </table>
          </div>

          <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
             <h3 className="text-lg font-medium text-white mb-4">Data Provenance</h3>
             <p className="text-sm text-slate-400 mb-4">Canonical Unit ID is generated to deduplicate records belonging to the same patent (WIPO, USPTO, BigQuery).</p>
             <table className="w-full text-left text-sm text-slate-300">
               <thead className="text-xs text-slate-500 border-b border-white/10">
                 <tr>
                   <th className="pb-2">Source System</th>
                   <th className="pb-2">Number of Records</th>
                 </tr>
               </thead>
               <tbody>
                 {data.data.provenance.map((p: QualityProvenance, i: number) => (
                   <tr key={i} className="border-b border-white/5">
                     <td className="py-2">{p.source_systems}</td>
                     <td className="py-2">{p.n.toLocaleString('en-US')}</td>
                   </tr>
                 ))}
               </tbody>
            </table>
          </div>
        </div>
      )}
    </DataState>
  );
}

function UploadTab() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<UploadPreviewData | null>(null);
  const [analyze, setAnalyze] = useState<UploadAnalyzeData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handlePreview = async () => {
    if (!file) return;
    setLoading(true); setError(''); setPreview(null); setAnalyze(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiClient<UploadPreviewData>('/api/upload/preview', { method: 'POST', body: fd });
      setPreview(res.data);
    } catch (e: unknown) {
      const err = e as { message?: string };
      setError(err.message || 'File upload error');
    }
    setLoading(false);
  };

  const handleAnalyze = async () => {
    if (!file) return;
    setLoading(true); setError(''); setAnalyze(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiClient<UploadAnalyzeData>('/api/upload/analyze', { method: 'POST', body: fd });
      setAnalyze(res.data);
    } catch (e: unknown) {
      const err = e as { message?: string };
      setError(err.message || 'Analysis error');
    }
    setLoading(false);
  };

  return (
    <div className="space-y-6">
       <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 flex flex-col md:flex-row items-center gap-4">
         <div className="flex-1 w-full relative">
           <input type="file" id="upload-csv" accept=".csv" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
           <label htmlFor="upload-csv" className="flex flex-col items-center justify-center w-full h-32 border-2 border-slate-700 border-dashed rounded-xl cursor-pointer hover:bg-slate-800/50 transition-colors focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-indigo-500">
             <div className="flex flex-col items-center justify-center pt-5 pb-6">
               <Upload className="w-8 h-8 mb-3 text-slate-500" />
               <p className="mb-2 text-sm text-slate-400">
                 <span className="font-semibold text-white">Click to upload</span> or drag and drop file
               </p>
               <p className="text-xs text-slate-500">CSV files only (Max 20MB)</p>
             </div>
           </label>
         </div>
         <div className="flex flex-col gap-3 shrink-0 w-full md:w-auto">
           {file && <div className="text-sm font-bold text-emerald-400 truncate max-w-[200px]"><FileText size={16} className="inline mr-1 mb-0.5"/> {file.name}</div>}
           <button onClick={handlePreview} disabled={!file || loading} className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold uppercase tracking-widest rounded-xl disabled:opacity-50 transition-colors">
             {loading && !preview && !analyze ? 'Processing...' : 'Preview'}
           </button>
           <button onClick={handleAnalyze} disabled={!preview || loading} className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-white border border-white/10 text-xs font-bold uppercase tracking-widest rounded-xl disabled:opacity-50 transition-colors">
             {loading && preview && !analyze ? 'Analyzing...' : 'EDA Analysis'}
           </button>
         </div>
       </div>

       {error && (
         <div className="bg-rose-500/10 border border-rose-500/20 px-6 py-4 rounded-xl text-sm text-rose-400 font-bold flex items-center gap-3">
           <AlertTriangle size={20} /> {error}
         </div>
       )}

       {preview && !analyze && (
         <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 overflow-x-auto">
           <h3 className="text-lg font-medium text-white mb-4">Preview & Column Mapping</h3>
           {preview.warnings && preview.warnings.length > 0 && (
             <div className="mb-4 space-y-2">
               {preview.warnings.map((w: string, i: number) => (
                 <p key={i} className="text-xs text-amber-400 bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">{w}</p>
               ))}
             </div>
           )}
           <table className="w-full text-left text-sm text-slate-300 whitespace-nowrap">
             <thead className="text-xs text-slate-400 uppercase border-b border-white/10">
               <tr>
                 {Object.keys(preview.column_mapping).map(k => <th key={k} className="pb-3 px-3">{k}</th>)}
               </tr>
             </thead>
             <tbody>
               {preview.preview.map((row: Record<string, string | number>, i: number) => (
                 <tr key={i} className="border-b border-white/5 hover:bg-white/5">
                   {Object.keys(preview.column_mapping).map(k => (
                     <td key={k} className="py-3 px-3 max-w-[150px] truncate" title={String(row[k])}>{row[k]}</td>
                   ))}
                 </tr>
               ))}
             </tbody>
           </table>
         </div>
       )}

       {analyze && (
         <div className="bg-emerald-900/20 p-6 rounded-2xl border border-emerald-500/30">
           <div className="flex items-center gap-3 mb-6 border-b border-emerald-500/20 pb-4">
             <CheckCircle2 size={24} className="text-emerald-400" />
             <div>
               <h3 className="text-lg font-bold text-emerald-300">Your file (not part of the research dataset)</h3>
               <p className="text-sm text-emerald-400/80 mt-1">{analyze.summary}</p>
             </div>
           </div>
           
           <div className="grid md:grid-cols-3 gap-4 mb-6">
              <div className="bg-slate-950/50 p-4 rounded-xl border border-white/5">
                <p className="text-xs text-slate-400 uppercase tracking-widest font-bold">Row Count</p>
                <p className="text-2xl font-light text-white mt-1">{analyze.kpis.row_count.toLocaleString('en-US')}</p>
              </div>
              <div className="bg-slate-950/50 p-4 rounded-xl border border-white/5">
                <p className="text-xs text-slate-400 uppercase tracking-widest font-bold">Valid Data</p>
                <p className="text-2xl font-light text-white mt-1">{analyze.kpis.data_quality}%</p>
              </div>
              <div className="bg-slate-950/50 p-4 rounded-xl border border-white/5">
                <p className="text-xs text-slate-400 uppercase tracking-widest font-bold">Missing Values</p>
                <p className="text-2xl font-light text-white mt-1">{analyze.kpis.missing_values_after_cleaning.toLocaleString('en-US')}</p>
              </div>
           </div>
         </div>
       )}
    </div>
  );
}

export default function Dashboard() {
  const [activeSub, setActiveSub] = useState('overview');
  
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const sub = params.get('sub');
      if (sub && SUB_TABS.some(t => t.id === sub)) {
        setActiveSub(sub);
      } else {
        setActiveSub('overview');
      }
    };
    handlePopState();
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSubChange = (sub: string) => {
    setActiveSub(sub);
    const url = new URL(window.location.href);
    url.searchParams.set('sub', sub);
    window.history.pushState({}, '', url.toString());
  };

  return (
    <div className="p-4 md:p-8 space-y-6 relative z-10">
      <div>
        <h1 className="text-3xl font-light tracking-tighter text-white">Data & EDA</h1>
        <p className="text-slate-400 mt-1 text-sm">Explore WIPO, USPTO, BigQuery data and NMF clustering.</p>
      </div>

      <div className="flex gap-2 border-b border-white/10 pb-4 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        {SUB_TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => handleSubChange(tab.id)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
              activeSub === tab.id ? 'bg-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.4)]' : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="min-h-[500px] pt-4">
        {activeSub === 'overview' && <OverviewTab />}
        {activeSub === 'trends' && <TrendsTab />}
        {activeSub === 'topics' && <TopicsTab />}
        {activeSub === 'quality' && <QualityTab />}
        {activeSub === 'upload' && <UploadTab />}
      </div>
    </div>
  );
}