'use client';

import React, { useState, useEffect } from 'react';
import { useApi, apiClient, isVerifiedRun } from '../lib/api';
import { RunBadge, DataState } from './ui/Shared';
import { Download, AlertTriangle, CheckCircle2, FlaskConical, Target, ListTree, Activity, MessageSquareWarning } from 'lucide-react';

interface SplitSizes {
  train_validation_through_2023: number;
  test_from_2024: number;
}

interface CoderMetrics {
  agreement_rate: number;
  cohen_kappa: number;
  simulated_marker_rows: number;
  label_status?: string;
}

interface SetupData {
  split_sizes: SplitSizes;
  coder_metrics: CoderMetrics;
  label_status: string;
}

interface Round1Model {
  model: string;
  macro_F1_2023: string | number;
  accuracy_2023: string | number;
}

interface LeaderboardData {
  round1_models: Round1Model[];
}

interface Round2Config {
  config: string;
  macro_F1_2023: string | number;
  accuracy_2023: string | number;
}

interface HoldoutMetrics {
  selected_configuration: string;
  n_test_from_2024: number;
  test_accuracy: number;
  test_macro_F1: number;
}

interface ClassReportMetrics {
  precision: number;
  recall: number;
  support: number;
}

interface PerYearPerf {
  year: string;
  n_samples: number;
  accuracy: number;
  macro_F1: number;
}

interface TuningData {
  round2_configs: Round2Config[];
  holdout_metrics: HoldoutMetrics;
  confusion_matrix: number[][];
  classification_report: Record<string, ClassReportMetrics>;
  validation_vs_test_gap: {
    validation_macro_F1_2023: number;
    test_macro_F1: number;
    absolute_difference: number;
  };
  per_year_performance: PerYearPerf[];
}

interface ClassifyResult {
  label: string;
  label_meaning: string;
  model_version: string;
  processing_ms: number;
  supporting_terms?: string[];
  decision_margin?: number | null;
  warnings?: string[];
}

interface WarningItem {
  code: string;
  message: string;
  severity: string;
}

interface MetaData {
  kpis?: {
    coverage?: {
      first_date: string;
      last_date: string;
    };
  };
  warnings?: WarningItem[];
}

interface RunType {
  run_id?: string;
  is_demo?: boolean;
  model_version?: string;
  data_version?: string;
  evaluated_period?: string;
  sample_size?: number;
}

function SetupTab({ coverage }: { coverage?: { first_date: string; last_date: string } }) {
  const { data, loading, error, retry } = useApi<SetupData>('/api/models/setup');
  
  const firstYear = coverage?.first_date?.substring(0, 4) || '2015';
  const lastYear = coverage?.last_date?.substring(0, 4) || '2026';
  const valCutoff = '2023';

  return (
    <DataState loading={loading} error={error} processName="Experiment Setup" onRetry={retry}>
      {data && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
            <h3 className="text-lg font-medium text-white mb-4">Data Allocation</h3>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex justify-between border-b border-white/5 pb-2">
                <span>Train &amp; Validation ({firstYear}-{valCutoff}):</span> 
                <strong>{data.data.split_sizes.train_validation_through_2023?.toLocaleString('en-US')}</strong>
              </li>
              <li className="flex justify-between border-b border-white/5 pb-2">
                <span>Holdout Test ({parseInt(valCutoff) + 1}-{lastYear}):</span> 
                <strong>{data.data.split_sizes.test_from_2024?.toLocaleString('en-US')}</strong>
              </li>
            </ul>
          </div>
          
          <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
            <h3 className="text-lg font-medium text-white mb-4">Coder Metrics</h3>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex justify-between border-b border-white/5 pb-2">
                <span>Agreement Rate:</span> 
                <strong>{(data.data.coder_metrics.agreement_rate * 100).toFixed(1)}%</strong>
              </li>
              <li className="flex justify-between border-b border-white/5 pb-2">
                <span>Cohen&apos;s Kappa:</span> 
                <strong>{data.data.coder_metrics.cohen_kappa.toFixed(3)}</strong>
              </li>
              <li className="flex justify-between border-b border-white/5 pb-2">
                <span>Simulated Marker Rows:</span> 
                <strong>{data.data.coder_metrics.simulated_marker_rows?.toLocaleString('en-US')}</strong>
              </li>
            </ul>
          </div>
        </div>
      )}
    </DataState>
  );
}

function LeaderboardTab({ selectedModelVersion }: { selectedModelVersion: string }) {
  const { data, loading, error, retry } = useApi<LeaderboardData>('/api/models/leaderboard');
  const selectedModelName = selectedModelVersion.split(' / ')[0];

  return (
    <DataState loading={loading} error={error} processName="Model Leaderboard" onRetry={retry}>
      {data && (
        <div className="space-y-6">
          <div className="bg-indigo-500/10 border border-indigo-500/20 p-4 rounded-xl text-sm text-indigo-200">
            <strong>Selection Criteria:</strong> The model is chosen based on the highest Macro-F1 score on the 2023 Validation set.
          </div>
          
          <div className="bg-slate-900/40 rounded-2xl border border-white/10 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="text-xs text-slate-400 uppercase bg-slate-800/50">
                  <tr>
                    <th className="px-6 py-4 font-medium">Algorithm</th>
                    <th className="px-6 py-4 font-medium">Macro-F1 (2023)</th>
                    <th className="px-6 py-4 font-medium">Accuracy (2023)</th>
                    <th className="px-6 py-4 font-medium text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.data.round1_models.map((m: Round1Model, i: number) => {
                    const isSelected = m.model === selectedModelName;
                    return (
                      <tr key={i} className={`border-t border-white/5 hover:bg-white/5 ${isSelected ? 'bg-indigo-500/10 font-bold' : ''}`}>
                        <td className={`px-6 py-4 ${isSelected ? 'text-indigo-300' : 'text-white'}`}>{m.model}</td>
                        <td className="px-6 py-4">{Number(m.macro_F1_2023).toFixed(4)}</td>
                        <td className="px-6 py-4">{Number(m.accuracy_2023).toFixed(4)}</td>
                        <td className="px-6 py-4 text-center">
                           {isSelected ? <span className="inline-flex items-center gap-1 text-indigo-400"><CheckCircle2 size={16} /> Selected</span> : <span className="text-slate-500">-</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DataState>
  );
}

function TuningTab({ invariantWarnings }: { invariantWarnings: WarningItem[] }) {
  const { data, loading, error, retry } = useApi<TuningData>('/api/models/tuning');
  
  if (!data) return <DataState loading={loading} error={error} processName="Tuning &amp; Holdout" onRetry={retry}>{null}</DataState>;

  const td = data.data;
  const cm = td.confusion_matrix;
  
  let trace = 0;
  let sum = 0;
  if (cm && cm.length === 3) {
    trace = cm[0][0] + cm[1][1] + cm[2][2];
    sum = cm.flat().reduce((a: number, b: number) => a + b, 0);
  }
  const calcAcc = sum > 0 ? trace / sum : 0;
  const metricsAcc = td.holdout_metrics.test_accuracy || 0;
  const accMatch = Math.abs(calcAcc - metricsAcc) < 1e-5;

  return (
    <div className="space-y-8">
      {invariantWarnings.length > 0 && (
        <div className="bg-rose-500/10 border border-rose-500/20 p-4 rounded-xl">
          <h4 className="text-rose-400 font-bold mb-2 flex items-center gap-2">
            <AlertTriangle size={18}/> Invariant Failures Detected
          </h4>
          <ul className="list-disc pl-5 text-sm text-rose-300 space-y-1">
            {invariantWarnings.map((w, i) => <li key={i}>{w.message}</li>)}
          </ul>
        </div>
      )}
      
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 overflow-x-auto">
          <h3 className="text-lg font-medium text-white mb-4">Hyperparameter Tuning (Top 5)</h3>
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="text-xs text-slate-400 uppercase border-b border-white/10">
              <tr>
                <th className="pb-3">Configuration</th>
                <th className="pb-3">Macro-F1</th>
                <th className="pb-3">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {td.round2_configs.map((c: Round2Config, i: number) => (
                <tr key={i} className={`border-b border-white/5 ${c.config === td.holdout_metrics.selected_configuration ? 'bg-indigo-500/10 text-indigo-300 font-bold' : ''}`}>
                  <td className="py-3">{c.config}</td>
                  <td className="py-3">{Number(c.macro_F1_2023).toFixed(4)}</td>
                  <td className="py-3">{Number(c.accuracy_2023).toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 flex flex-col justify-center">
           <h3 className="text-lg font-medium text-white mb-4">Validation vs Test Gap</h3>
           <div className="space-y-4 text-sm text-slate-300">
             <div className="flex justify-between">
               <span>Validation Macro-F1:</span> 
               <strong>{td.validation_vs_test_gap.validation_macro_F1_2023.toFixed(4)}</strong>
             </div>
             <div className="flex justify-between">
               <span>Holdout Test Macro-F1:</span> 
               <strong>{td.validation_vs_test_gap.test_macro_F1.toFixed(4)}</strong>
             </div>
             <div className="flex justify-between text-amber-400 border-t border-white/10 pt-4 mt-2">
               <span>Generalization Gap:</span> 
               <strong>{td.validation_vs_test_gap.absolute_difference > 0 ? '+' : ''}{td.validation_vs_test_gap.absolute_difference.toFixed(4)}</strong>
             </div>
             <p className="text-xs text-slate-500 mt-2">Evaluates the model&apos;s generalization capability on an unseen test set.</p>
           </div>
        </div>
      </div>
      
      <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10">
        <h3 className="text-lg font-medium text-white mb-4">Holdout Test Metrics (n = {td.holdout_metrics.n_test_from_2024.toLocaleString('en-US')})</h3>
        
        <div className="mb-6 flex items-center gap-2 text-xs font-mono bg-slate-950 p-3 rounded-lg border border-slate-800 text-emerald-400">
          {accMatch ? <CheckCircle2 size={16}/> : <AlertTriangle size={16} className="text-rose-400" />}
          <span className={accMatch ? '' : 'text-rose-400'}>
            Recompute check: accuracy ({calcAcc.toFixed(4)}) == trace ({trace}) / sum ({sum})
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          <div className="overflow-x-auto">
            <h4 className="text-sm font-medium text-slate-400 mb-4 uppercase tracking-widest">Confusion Matrix (R0/R1/R2)</h4>
            {cm && cm.length === 3 ? (
              <table className="w-full text-center text-sm border-collapse">
                <thead>
                  <tr className="text-slate-500 text-xs">
                    <th className="pb-3 text-left">Actual \ Pred</th>
                    <th className="pb-3">R0</th>
                    <th className="pb-3">R1</th>
                    <th className="pb-3">R2</th>
                  </tr>
                </thead>
                <tbody>
                  {['R0', 'R1', 'R2'].map((label, i) => (
                    <tr key={label}>
                      <td className="py-3 text-slate-400 text-xs font-bold text-left">{label}</td>
                      {cm[i].map((val: number, j: number) => (
                        <td key={j} className={`py-3 border border-white/5 ${i === j ? 'bg-emerald-500/10 text-emerald-300 font-bold' : 'text-slate-300'}`}>
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-slate-500 text-sm">No matrix data available.</p>}
          </div>
          
          <div className="overflow-x-auto">
            <h4 className="text-sm font-medium text-slate-400 mb-4 uppercase tracking-widest">Classification Report</h4>
            <table className="w-full text-right text-sm">
               <thead className="text-slate-500 text-xs">
                 <tr>
                   <th className="text-left pb-3">Class</th>
                   <th className="pb-3">Precision</th>
                   <th className="pb-3">Recall</th>
                   <th className="pb-3">Support</th>
                 </tr>
               </thead>
               <tbody className="text-slate-300">
                 {['R0', 'R1', 'R2'].map(label => {
                   const metrics = td.classification_report[label];
                   if (!metrics) return null;
                   return (
                     <tr key={label} className="border-t border-white/5 hover:bg-white/5">
                       <td className="text-left py-3 font-bold text-slate-400">{label}</td>
                       <td className="py-3">{Number(metrics.precision).toFixed(4)}</td>
                       <td className="py-3">{Number(metrics.recall).toFixed(4)}</td>
                       <td className="py-3">{Number(metrics.support)}</td>
                     </tr>
                   );
                 })}
               </tbody>
            </table>
          </div>
        </div>
      </div>
      
      <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 overflow-x-auto">
         <h3 className="text-lg font-medium text-white mb-4">Test Performance by Year</h3>
         <table className="w-full text-left text-sm text-slate-300">
           <thead className="text-xs text-slate-400 uppercase border-b border-white/10">
             <tr>
               <th className="pb-3">Year</th>
               <th className="pb-3">Sample Size (n)</th>
               <th className="pb-3">Accuracy</th>
               <th className="pb-3">Macro-F1</th>
             </tr>
           </thead>
           <tbody>
             {td.per_year_performance.map((py: PerYearPerf) => (
               <tr key={py.year} className="border-b border-white/5 hover:bg-white/5">
                 <td className="py-3 font-medium text-white">{py.year}</td>
                 <td className="py-3">{py.n_samples}</td>
                 <td className="py-3">{Number(py.accuracy).toFixed(4)}</td>
                 <td className="py-3">{Number(py.macro_F1).toFixed(4)}</td>
               </tr>
             ))}
           </tbody>
         </table>
      </div>
    </div>
  );
}

function LiveClassificationTab({ onNavigate }: { onNavigate: (sub: string) => void }) {
  const [title, setTitle] = useState('');
  const [abstract, setAbstract] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ClassifyResult | null>(null);
  const [error, setError] = useState('');
  const [flagNote, setFlagNote] = useState('');
  const [flagSent, setFlagSent] = useState(false);
  const [flagError, setFlagError] = useState('');

  const handleClassify = async () => {
    if (!title.trim() && !abstract.trim()) {
      setError('Please provide at least a patent title or abstract.');
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);
    setFlagSent(false);
    setFlagError('');
    try {
      const res = await apiClient<ClassifyResult>('/api/classify', {
        method: 'POST',
        body: JSON.stringify({ title, abstract })
      });
      setResult(res.data);
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setError(errObj?.message || 'Error during classification.');
    } finally {
      setLoading(false);
    }
  };

  const handleFlag = async () => {
    if (!result) return;
    setFlagError('');
    try {
      await apiClient('/api/classify/flag', {
        method: 'POST',
        body: JSON.stringify({
          text: `Title: ${title}\nAbstract: ${abstract}`,
          label: result.label,
          note: flagNote
        })
      });
      setFlagSent(true);
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setFlagError(errObj?.message || 'Error sending review flag');
    }
  };

  const handleExport = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'classification_result.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid md:grid-cols-2 gap-8">
      <div className="space-y-4">
        <div className="bg-slate-900/40 p-6 rounded-2xl border border-white/10 space-y-4">
          <div>
            <label htmlFor="title-input" className="block text-sm font-medium text-slate-300 mb-2">Enter patent title</label>
            <input 
              id="title-input"
              type="text" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 transition-colors"
              placeholder="Title..."
            />
          </div>
          <div>
            <label htmlFor="abstract-input" className="block text-sm font-medium text-slate-300 mb-2">Paste patent abstract</label>
            <textarea 
              id="abstract-input"
              value={abstract}
              onChange={(e) => setAbstract(e.target.value)}
              className="w-full h-48 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 resize-none transition-colors"
              placeholder="Abstract..."
            />
          </div>
          {error && <p className="text-sm text-rose-400 font-medium">{error}</p>}
          <button 
            onClick={handleClassify}
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3.5 rounded-xl uppercase text-xs tracking-widest transition-colors disabled:opacity-50"
          >
            {loading ? 'Processing...' : 'Classify Patent'}
          </button>
        </div>
      </div>
      
      <div>
        {result ? (
          <div className="bg-slate-900/40 p-6 rounded-2xl border border-indigo-500/30 space-y-6">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-sm font-medium text-slate-400 uppercase tracking-widest mb-1">Prediction Result</h3>
                <div className="text-4xl font-bold text-white mb-2">{result.label}</div>
                <div className="text-indigo-300 text-sm font-medium">{result.label_meaning}</div>
              </div>
              <button onClick={handleExport} className="p-2 bg-white/5 hover:bg-white/10 rounded-lg text-slate-300 transition-colors" title="Export JSON">
                <Download size={18} />
              </button>
            </div>
            
            <div className="text-xs text-slate-500 space-y-1.5 bg-slate-950 p-4 rounded-xl border border-slate-800">
              <p><strong>Model version:</strong> {result.model_version}</p>
              <p><strong>Processing time:</strong> {result.processing_ms.toFixed(1)} ms</p>
              <p className="text-amber-500/80 mt-2">Note: The model is not calibrated, it does not provide probabilities or confidence %.</p>
            </div>
            
            {result.label === 'R1' && (
              <div className="flex gap-3 text-rose-400 bg-rose-500/10 p-4 rounded-xl text-sm border border-rose-500/20">
                <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                <p>
                  Caution: The R1 group has the lowest reliability. Please cross-reference with the{' '}
                  <button 
                    onClick={() => onNavigate('setup')} 
                    className="underline hover:text-rose-300 font-bold"
                  >
                    Codebook
                  </button>{' '}
                  to verify evidence.
                </p>
              </div>
            )}
            
            {result.supporting_terms && result.supporting_terms.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-slate-300 mb-3">Supporting Terms (Positive TF-IDF x Coef)</h4>
                <div className="flex flex-wrap gap-2">
                  {result.supporting_terms.map((t: string, i: number) => (
                    <span key={i} className="px-2.5 py-1 bg-emerald-500/10 text-emerald-300 rounded-md text-xs border border-emerald-500/20">{t}</span>
                  ))}
                </div>
              </div>
            )}
            
            <div className="border-t border-white/10 pt-5 mt-5">
              <h4 className="text-sm font-medium text-slate-300 mb-3 flex items-center gap-2">
                <MessageSquareWarning size={16}/> Submit a review flag
              </h4>
              {!flagSent ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <label htmlFor="flag-note" className="sr-only">Misclassification note</label>
                    <input 
                      id="flag-note"
                      type="text" 
                      value={flagNote}
                      onChange={(e) => setFlagNote(e.target.value)}
                      placeholder="Note why this label might be incorrect..."
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                    <button 
                      onClick={handleFlag}
                      className="bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-xl text-xs uppercase font-bold tracking-wider transition-colors"
                    >
                      Submit
                    </button>
                  </div>
                  {flagError && <p className="text-xs text-rose-400">{flagError}</p>}
                </div>
              ) : (
                <div className="text-emerald-400 text-sm flex items-center gap-2 bg-emerald-500/10 p-3 rounded-xl border border-emerald-500/20">
                  <CheckCircle2 size={16}/> Flag recorded for internal database review.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 border border-dashed border-slate-700 rounded-2xl p-8 text-center min-h-[300px]">
            <Target size={32} className="mb-4 opacity-50" />
            <p className="text-sm">Enter text and click &quot;Classify Patent&quot; to see the result.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ModelCompare() {
  const [activeSub, setActiveSub] = useState('setup');
  
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const sub = params.get('sub');
      if (sub && ['setup', 'leaderboard', 'tuning', 'live'].includes(sub)) {
        setActiveSub(sub);
      } else {
        setActiveSub('setup');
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

  const { data: metaData } = useApi<MetaData>('/api/meta');
  const run = (metaData?.run as unknown as RunType) || null;
  const warnings = metaData?.data?.warnings || [];
  
  const isVerified = isVerifiedRun(run, warnings);
  
  const labelWarning = warnings.find((w: WarningItem) => w.code === 'LABEL_STATUS');
  const invariantWarnings = warnings.filter((w: WarningItem) => w.code === 'CLASSIFIER_INVARIANT');

  const SUB_TABS = [
    { id: 'setup', label: 'Experiment Setup', icon: <FlaskConical size={16}/> },
    { id: 'leaderboard', label: 'Model Leaderboard', icon: <ListTree size={16}/> },
    { id: 'tuning', label: 'Hyperparameter & Holdout', icon: <Target size={16}/> },
    { id: 'live', label: 'Live Classification', icon: <Activity size={16}/> },
  ];

  return (
    <div className="p-4 md:p-8 space-y-6 relative z-10">
      <div>
        <h1 className="text-3xl font-light tracking-tighter text-white">AI-Commerce Patent Classification</h1>
        <p className="text-slate-400 mt-1 text-sm">Benchmark machine learning algorithms and classify records according to the Codebook.</p>
      </div>

      <div className="flex flex-col gap-4 mb-6">
        <RunBadge run={run || null} verified={isVerified} />
        {labelWarning && (
          <div className="flex items-center gap-3 text-amber-400 bg-amber-500/10 border border-amber-500/20 px-4 py-3 rounded-xl text-sm font-medium w-fit">
            <AlertTriangle size={18} />
            <span>Label Data Warning: {labelWarning.message}</span>
          </div>
        )}
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
          <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10">
            <div className="font-bold text-indigo-300 text-sm mb-2">R0: Insufficient evidence of AI-Commerce relevance</div>
            <div className="text-xs text-amber-400/90 bg-amber-400/10 px-2 py-1.5 rounded-lg border border-amber-400/20">Warning: Does not mean the patent uses no AI in any context.</div>
          </div>
          <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10">
            <div className="font-bold text-indigo-300 text-sm mb-2">R1: Shows related signs but lacks functional evidence</div>
            <div className="text-xs text-rose-400/90 bg-rose-400/10 px-2 py-1.5 rounded-lg border border-rose-400/20">Warning: High confusion rate group; requires text review.</div>
          </div>
          <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10">
            <div className="font-bold text-indigo-300 text-sm mb-2">R2: AI is directly applied in e-commerce</div>
            <div className="text-xs text-amber-400/90 bg-amber-400/10 px-2 py-1.5 rounded-lg border border-amber-400/20">Warning: Must prove AI mechanism is tied to business operations.</div>
          </div>
          <div className="bg-slate-900/60 p-4 rounded-xl border border-white/10">
            <div className="font-bold text-indigo-300 text-sm mb-2">R9: Undetermined due to missing information</div>
            <div className="text-xs text-amber-400/90 bg-amber-400/10 px-2 py-1.5 rounded-lg border border-amber-400/20">Warning: Do not force a 3-class model to return R9 if not trained on it.</div>
          </div>
        </div>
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
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      <div className="min-h-[500px] pt-4">
        {activeSub === 'setup' && <SetupTab coverage={metaData?.data?.kpis?.coverage} />}
        {activeSub === 'leaderboard' && <LeaderboardTab selectedModelVersion={run?.model_version || ''} />}
        {activeSub === 'tuning' && <TuningTab invariantWarnings={invariantWarnings} />}
        {activeSub === 'live' && <LiveClassificationTab onNavigate={handleSubChange} />}
      </div>
    </div>
  );
}