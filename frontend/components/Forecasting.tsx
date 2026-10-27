'use client';

import React, { useState } from 'react';
import { useApi, API_BASE_URL } from '../lib/api';
import { DataState, ChartFrame } from './ui/Shared';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, ReferenceLine } from 'recharts';
import { AlertTriangle, Info } from 'lucide-react';

interface ForecastRecord {
  domain: string;
  year?: string;
  n_patents?: number;
  test_year?: string;
  actual?: string | number;
  prediction?: string | number;
  abs_error?: string | number;
  scenario?: string;
  forecast?: number;
  target_year?: string;
  status?: string;
}

interface ForecastMetrics {
  R2: number;
  MAE: number;
  RMSE: number;
  n_domains: number;
  locked_model?: string;
}

interface ForecastResponseData {
  series?: ForecastRecord[];
  domains?: ForecastRecord[];
  scenarios?: ForecastRecord[];
  metrics?: ForecastMetrics;
  explanation?: string;
  warning?: { message: string; recomputed: Record<string, number> };
  method?: string;
  notice?: string;
}

interface ForecastTableData {
  table: ForecastRecord[];
}

interface ForecastMetricItem {
  period: string;
  test_year: string | number;
}

interface ForecastMetricsResponse {
  metrics: ForecastMetricItem[];
}

interface YearlyData {
  year: string;
  [key: string]: string | number | undefined;
}

interface ScenarioData {
  year: string;
  low: number;
  base: number;
  high: number;
}

interface MetaDataResponse {
  kpis: {
    coverage: {
      last_date: string;
    };
  };
}

export default function Forecasting() {
  const [scope, setScope] = useState('ALL_MASTER');
  const [period, setPeriod] = useState('FY');
  const [technology, setTechnology] = useState('');
  const [mode, setMode] = useState<'A' | 'B' | 'C'>('B');
  const [year, setYear] = useState('2024');
  const [targetYear, setTargetYear] = useState('2027');
  const [scenario, setScenario] = useState('base');

  const { data: metaData } = useApi<MetaDataResponse>('/api/meta');
  const lastDate = metaData?.data?.kpis?.coverage?.last_date || 'N/A';

  const { data: metricsResponse } = useApi<ForecastMetricsResponse>(`/api/forecast/metrics?scope=${scope}`);
  const availableMetrics = React.useMemo(() => metricsResponse?.data?.metrics || [], [metricsResponse]);

  React.useEffect(() => {
    if (mode === 'B' && availableMetrics.length > 0) {
      const exists = availableMetrics.some(m => m.period === period && String(m.test_year) === year);
      
      if (!exists) {
        setTimeout(() => {
          if (period === 'JAN_AUG') {
            const has2026 = availableMetrics.some(m => String(m.test_year) === '2026' && m.period === 'JAN_AUG');
            if (has2026) {
              setYear('2026');
            } else {
              const firstJanAug = availableMetrics.find(m => m.period === 'JAN_AUG');
              if (firstJanAug) {
                setYear(String(firstJanAug.test_year));
              } else {
                setPeriod('FY');
              }
            }
          } else {
            const validFY = availableMetrics.find(m => m.period === 'FY');
            if (validFY) {
              setYear(String(validFY.test_year));
            }
          }
        }, 0);
      }
    }
  }, [period, year, mode, availableMetrics]);

  const getQuery = () => {
    let q = `?scope=${scope}`;
    if (technology) q += `&domain=${encodeURIComponent(technology)}`;
    if (mode === 'A') return `/api/forecast${q}&mode=historical&period=${period}`;
    if (mode === 'B') return `/api/forecast${q}&mode=backtest&year=${year}&period=${period}`;
    if (mode === 'C') return `/api/forecast${q}&mode=future&year=${targetYear}`;
    return null;
  };

  const { data, loading, error, retry } = useApi<ForecastResponseData>(getQuery());
  const { data: tableData } = useApi<ForecastTableData>(
    mode === 'C' ? `/api/forecast/table?scope=${scope}&years=2027,2028,2029,2030` : null
  );

  const handleDownload = () => {
    let url = `${API_BASE_URL}/api/forecast/download?scope=${scope}&mode=${mode === 'A' ? 'historical' : mode === 'B' ? 'backtest' : 'future'}`;
    if (mode === 'A' || mode === 'B') url += `&period=${period}`;
    if (mode === 'B') url += `&year=${year}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    a.click();
  };

  const d = data?.data;
  let chartContent = null;
  let panelContent = null;

  if (mode === 'A' && d?.series) {
    const yearly = d.series.reduce((acc: Record<string, YearlyData>, curr: ForecastRecord) => {
      const y = curr.year || '';
      if (!acc[y]) acc[y] = { year: y };
      if (curr.domain) {
        acc[y][curr.domain] = curr.n_patents;
      }
      return acc;
    }, {});
    const chartData = Object.values(yearly).sort((a, b) => parseInt(a.year) - parseInt(b.year));
    const allDomains = ['Recommendation & Personalization', 'Pricing & Promotions', 'Search & Discovery', 'Generative & Conversational AI', 'Trust, Fraud & Payments', 'Intelligent Logistics & Inventory', 'Immersive & Virtual Commerce', 'Marketing & Customer Analytics'];
    
    chartContent = (
      <ChartFrame 
        title="Historical Patent Counts (2015-2026)" 
        unit="Units" 
        onDownloadCsv={handleDownload}
        data={chartData as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'year', label: 'Year' },
          ...(technology ? [{ key: technology, label: technology }] : allDomains.map(t => ({ key: t, label: t })))
        ]}
      >
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
            <YAxis stroke="#94a3b8" fontSize={12} />
            <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
            <Legend />
            {technology ? (
              <Line type="monotone" dataKey={technology} stroke="#818cf8" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
            ) : (
              allDomains.map((t, i) => (
                <Line key={t} type="monotone" dataKey={t} stroke={`hsl(${(i * 45) % 360}, 70%, 60%)`} strokeWidth={2} dot={false} />
              ))
            )}
            <ReferenceLine x="2026" stroke="#fbbf24" strokeDasharray="3 3" label={{ position: 'top', value: 'Partial', fill: '#fbbf24', fontSize: 12 }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartFrame>
    );

    panelContent = (
      <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 h-full">
        <h3 className="text-lg font-medium text-white mb-4">Historical Summary</h3>
        <p className="text-sm text-slate-300 mb-4">Actual data observed from 2015 to the latest period.</p>
        <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl text-sm text-amber-200">
           <AlertTriangle size={16} className="inline mr-2 mb-1" />
           Caution: The latest year may contain partial data. Direct comparison of total counts with full years is not recommended.
        </div>
      </div>
    );
  } else if (mode === 'B') {
    const rawDomains = d?.domains || [];
    const chartData = rawDomains.map((item: ForecastRecord) => ({
      domain: item.domain,
      actual: Number(item.actual || 0),
      predicted: Number(item.prediction || 0),
      residual: Number(item.actual || 0) - Number(item.prediction || 0)
    }));

    chartContent = (
      <div className="space-y-6">
        <ChartFrame 
          title={`Actual vs. Predicted by Domain — ${year === '2026' && period === 'JAN_AUG' ? 'Jan–Aug 2026' : `FY ${year}`}`} 
          unit="Units"
          data={chartData as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'domain', label: 'Domain' },
            { key: 'actual', label: 'Actual' },
            { key: 'predicted', label: 'Predicted' }
          ]}
        >
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="domain" stroke="#94a3b8" fontSize={12} angle={-15} textAnchor="end" height={60} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
              <Legend verticalAlign="top" height={36}/>
              <Bar dataKey="actual" name="Actual" fill="#818cf8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="predicted" name="Predicted" fill="#34d399" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
        
        <ChartFrame 
          title="Residuals (Actual - Predicted)" 
          unit="Units"
          data={chartData as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'domain', label: 'Domain' },
            { key: 'residual', label: 'Residual' }
          ]}
        >
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="domain" stroke="#94a3b8" fontSize={12} angle={-15} textAnchor="end" height={60} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <ReferenceLine y={0} stroke="#94a3b8" />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} cursor={{fill: 'rgba(255,255,255,0.05)'}} />
              <Bar dataKey="residual" name="Residual">
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.residual > 0 ? '#34d399' : '#f43f5e'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
      </div>
    );

    panelContent = (
      <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 h-full flex flex-col">
        <h3 className="text-lg font-medium text-white mb-4">Backtest Metrics ({year})</h3>
        <div className="space-y-4 flex-1">
          <div className="flex justify-between items-center border-b border-white/5 pb-3">
            <span className="text-slate-400 text-sm">R² Score</span>
            <span className="text-xl font-bold text-white">{d?.metrics?.R2 != null ? d.metrics.R2.toFixed(4) : '--'}</span>
          </div>
          <div className="flex justify-between items-center border-b border-white/5 pb-3">
            <span className="text-slate-400 text-sm">MAE</span>
            <span className="text-xl font-bold text-white">{d?.metrics?.MAE != null ? d.metrics.MAE.toFixed(2) : '--'}</span>
          </div>
          <div className="flex justify-between items-center border-b border-white/5 pb-3">
            <span className="text-slate-400 text-sm">RMSE</span>
            <span className="text-xl font-bold text-white">{d?.metrics?.RMSE != null ? d.metrics.RMSE.toFixed(2) : '--'}</span>
          </div>
          <div className="flex justify-between items-center pb-3">
            <span className="text-slate-400 text-sm">Domains (n)</span>
            <span className="text-xl font-bold text-white">{d?.metrics?.n_domains ?? '--'}</span>
          </div>
        </div>
        
        {d?.warning && (
          <div className="mt-4 bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl text-xs text-amber-200">
            <AlertTriangle size={14} className="inline mr-1" /> {d.warning.message}
          </div>
        )}
        
        {d?.explanation && (
          <div className="mt-6 bg-rose-500/10 border border-rose-500/20 p-4 rounded-xl text-sm text-rose-200 leading-relaxed">
            <AlertTriangle size={18} className="mb-2 text-rose-400" />
            {d.explanation}
          </div>
        )}
      </div>
    );
  } else if (mode === 'C' && d?.scenarios) {
    const tData = tableData?.data?.table || [];
    const allDomains = ['Recommendation & Personalization', 'Pricing & Promotions', 'Search & Discovery', 'Generative & Conversational AI', 'Trust, Fraud & Payments', 'Intelligent Logistics & Inventory', 'Immersive & Virtual Commerce', 'Marketing & Customer Analytics'];
    
    let chartData: Record<string, unknown>[] = [];
    let lines = null;
    let columns = [];

    if (technology) {
      const yearScen = tData.reduce((acc: Record<string, ScenarioData>, curr: ForecastRecord) => {
        if (curr.domain !== technology) return acc;
        const y = curr.target_year || '';
        if (!acc[y]) acc[y] = { year: y, low: 0, base: 0, high: 0 };
        if (curr.scenario === 'low') acc[y].low = Number(curr.forecast || 0);
        if (curr.scenario === 'base') acc[y].base = Number(curr.forecast || 0);
        if (curr.scenario === 'high') acc[y].high = Number(curr.forecast || 0);
        return acc;
      }, {});
      chartData = Object.values(yearScen).sort((a, b) => parseInt(a.year) - parseInt(b.year)) as unknown as Record<string, unknown>[];
      columns = [
        { key: 'year', label: 'Year' },
        { key: 'high', label: 'High Scenario' },
        { key: 'base', label: 'Base Scenario' },
        { key: 'low', label: 'Low Scenario' }
      ];
      lines = (
        <>
          <Line type="monotone" dataKey="high" name="High Scenario" stroke="#34d399" strokeWidth={2} strokeDasharray="5 5" />
          <Line type="monotone" dataKey="base" name="Base Scenario" stroke="#818cf8" strokeWidth={3} />
          <Line type="monotone" dataKey="low" name="Low Scenario" stroke="#f43f5e" strokeWidth={2} strokeDasharray="5 5" />
        </>
      );
    } else {
      const baseData = tData.filter((r: ForecastRecord) => r.scenario === scenario);
      const yearDom = baseData.reduce((acc: Record<string, Record<string, string | number>>, curr: ForecastRecord) => {
        const y = curr.target_year || '';
        if (!acc[y]) acc[y] = { year: y };
        acc[y][curr.domain] = Number(curr.forecast || 0);
        return acc;
      }, {});
      chartData = Object.values(yearDom).sort((a, b) => parseInt(String(a.year)) - parseInt(String(b.year))) as unknown as Record<string, unknown>[];
      columns = [
        { key: 'year', label: 'Year' },
        ...allDomains.map(t => ({ key: t, label: t }))
      ];
      lines = allDomains.map((t, i) => (
        <Line key={t} type="monotone" dataKey={t} stroke={`hsl(${(i * 45) % 360}, 70%, 60%)`} strokeWidth={2} dot={false} />
      ));
    }

    chartContent = (
      <div className="space-y-6">
        <ChartFrame 
          title={`Forecast (2027-2030) ${technology ? '- ' + technology : '- All Domains (' + scenario + ')'}`} 
          unit="Units" 
          onDownloadCsv={handleDownload}
          data={chartData}
          columns={columns}
        >
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
              <Legend />
              {lines}
            </LineChart>
          </ResponsiveContainer>
        </ChartFrame>
        
        <div className="bg-slate-900/40 border border-white/10 rounded-2xl overflow-x-auto p-4">
          <h4 className="text-sm font-medium text-slate-300 mb-4 px-2">
            Forecast Data Table ({scenario} scenario)
          </h4>
          <table className="w-full text-left text-sm text-slate-300 whitespace-nowrap">
            <thead className="text-xs text-slate-400 uppercase border-b border-white/10">
              <tr>
                <th className="pb-3 px-4">Domain</th>
                <th className="pb-3 px-4 text-right">2027</th>
                <th className="pb-3 px-4 text-right">2028</th>
                <th className="pb-3 px-4 text-right">2029</th>
                <th className="pb-3 px-4 text-right">2030</th>
              </tr>
            </thead>
            <tbody>
              {allDomains.map((domain) => {
                if (technology && technology !== domain) return null;
                const dData = tData.filter((r: ForecastRecord) => r.domain === domain && r.scenario === scenario);
                const getVal = (y: string) => {
                  const r = dData.find((item: ForecastRecord) => item.target_year === y);
                  return r && r.forecast != null && !isNaN(Number(r.forecast)) ? Number(r.forecast).toFixed(1) : '-';
                };
                return (
                  <tr key={domain} className="border-b border-white/5 hover:bg-white/5">
                    <td className="py-3 px-4 font-medium text-white max-w-[200px] truncate" title={domain}>{domain}</td>
                    <td className="py-3 px-4 text-right">{getVal('2027')}</td>
                    <td className="py-3 px-4 text-right">{getVal('2028')}</td>
                    <td className="py-3 px-4 text-right">{getVal('2029')}</td>
                    <td className="py-3 px-4 text-right">{getVal('2030')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );

    panelContent = (
      <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10 h-full">
        <h3 className="text-lg font-medium text-white mb-4">Scenario Details</h3>
        <p className="text-sm text-slate-300 mb-6">
          <strong>Method:</strong> {d.method}
        </p>
        <div className="bg-indigo-500/10 border border-indigo-500/20 p-4 rounded-xl text-sm text-indigo-200 mb-6">
           <Info size={16} className="inline mr-2 mb-1" />
           {d.notice}
        </div>
        <div className="space-y-3">
          <p className="text-xs text-slate-400 uppercase tracking-widest font-bold">Selected Config</p>
          <div className="flex justify-between border-b border-white/5 pb-2 text-sm">
            <span className="text-slate-300">Target Year</span>
            <span className="text-white font-bold">{targetYear}</span>
          </div>
          <div className="flex justify-between border-b border-white/5 pb-2 text-sm">
            <span className="text-slate-300">Scenario</span>
            <span className="text-white font-bold uppercase">{scenario}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 space-y-6 relative z-10">
      <div>
        <h1 className="text-3xl font-light tracking-tighter text-white">Patent Technology Forecasting</h1>
        <p className="text-slate-400 mt-1 text-sm">Time-series technology roadmap forecasting up to 2030.</p>
      </div>

      <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 flex flex-wrap gap-4 items-end">
        <div className="flex-1 min-w-[150px]">
          <label htmlFor="scope-select" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Scope</label>
          <select id="scope-select" value={scope} onChange={(e) => setScope(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500">
            <option value="ALL_MASTER">ALL_MASTER</option>
            <option value="ML_PRED_R2">ML_PRED_R2</option>
          </select>
        </div>
        <div className="flex-1 min-w-[120px]">
          <label htmlFor="period-select" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Period</label>
          <select 
            id="period-select"
            value={period} 
            onChange={(e) => {
              const selectedPeriod = e.target.value;
              setPeriod(selectedPeriod);
              if (mode === 'B') {
                const validCombo = availableMetrics.find(m => m.period === selectedPeriod && String(m.test_year) === year);
                if (!validCombo) {
                  const fallbackCombo = availableMetrics.find(m => m.period === selectedPeriod);
                  if (fallbackCombo) {
                    setYear(String(fallbackCombo.test_year));
                  }
                }
              }
            }} 
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="FY" disabled={mode === 'B' && !availableMetrics.some(m => m.period === 'FY')}>FY</option>
            <option value="JAN_AUG" disabled={mode === 'B' && !availableMetrics.some(m => m.period === 'JAN_AUG')}>Jan-Aug</option>
          </select>
        </div>
        <div className="flex-1 min-w-[200px]">
          <label htmlFor="technology-select" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Technology</label>
          <select id="technology-select" value={technology} onChange={(e) => setTechnology(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500">
            <option value="">All Domains</option>
            <option value="Recommendation & Personalization">Recommendation & Personalization</option>
            <option value="Pricing & Promotions">Pricing & Promotions</option>
            <option value="Search & Discovery">Search & Discovery</option>
            <option value="Generative & Conversational AI">Generative & Conversational AI</option>
            <option value="Trust, Fraud & Payments">Trust, Fraud & Payments</option>
            <option value="Intelligent Logistics & Inventory">Intelligent Logistics & Inventory</option>
            <option value="Immersive & Virtual Commerce">Immersive & Virtual Commerce</option>
            <option value="Marketing & Customer Analytics">Marketing & Customer Analytics</option>
          </select>
        </div>
        <div className="flex-1 min-w-[150px]">
          <label htmlFor="mode-select" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Mode</label>
          <select id="mode-select" value={mode} onChange={(e) => setMode(e.target.value as 'A'|'B'|'C')} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500">
            <option value="A">A - Historical</option>
            <option value="B">B - Backtesting</option>
            <option value="C">C - Future Forecast</option>
          </select>
        </div>
        
        {mode === 'B' && (
          <div className="flex-1 min-w-[100px]">
            <label htmlFor="year-select" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Test Year</label>
            <select 
              id="year-select"
              value={year} 
              onChange={(e) => {
                const selectedYear = e.target.value;
                setYear(selectedYear);
                const validCombo = availableMetrics.find(m => String(m.test_year) === selectedYear && m.period === period);
                if (!validCombo) {
                  const fallbackCombo = availableMetrics.find(m => String(m.test_year) === selectedYear);
                  if (fallbackCombo) {
                    setPeriod(fallbackCombo.period);
                  }
                }
              }} 
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="2024" disabled={!availableMetrics.some(m => String(m.test_year) === '2024')}>2024</option>
              <option value="2025" disabled={!availableMetrics.some(m => String(m.test_year) === '2025')}>2025</option>
              <option value="2026" disabled={!availableMetrics.some(m => String(m.test_year) === '2026')}>2026 (Jan-Aug)</option>
            </select>
          </div>
        )}
        
        {mode === 'C' && (
          <>
            <div className="flex-1 min-w-[100px]">
              <label htmlFor="target-year-select" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Target Year</label>
              <select id="target-year-select" value={targetYear} onChange={(e) => setTargetYear(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500">
                <option value="2027">2027</option>
                <option value="2028">2028</option>
                <option value="2029">2029</option>
                <option value="2030">2030</option>
              </select>
            </div>
            <div className="flex-1 min-w-[100px]">
              <label htmlFor="scenario-select" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Scenario</label>
              <select id="scenario-select" value={scenario} onChange={(e) => setScenario(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500">
                <option value="low">Low</option>
                <option value="base">Base</option>
                <option value="high">High</option>
              </select>
            </div>
          </>
        )}
      </div>

      {scope === 'ML_PRED_R2' && (
        <div className="text-xs text-amber-400 bg-amber-400/10 px-4 py-2 rounded-lg border border-amber-400/20 w-fit">
          <Info size={14} className="inline mr-1 mb-0.5" /> Note: ML-predicted R2 reflects relative rankings, not market adoption forecasts.
        </div>
      )}

      <div className="flex flex-wrap gap-4 items-center justify-between text-xs text-slate-400 bg-slate-900/30 p-3 rounded-xl border border-white/5">
         <div><strong>Data Cutoff:</strong> {lastDate}</div>
         <div><strong>Locked Model:</strong> {d?.metrics?.locked_model || d?.method || 'N/A'}</div>
         <div><strong>Test Scope:</strong> {d?.metrics?.n_domains ? `${d.metrics.n_domains} domains` : '8 domains'} ({mode === 'B' ? `${period} ${year}` : period})</div>
      </div>

      <DataState loading={loading} error={error} processName="Forecasting" onRetry={retry}>
        <div className="grid lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2">
             {chartContent}
          </div>
          <div className="lg:col-span-1 space-y-6">
             {panelContent}
             
             <div className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/10">
               <h3 className="text-sm font-bold text-slate-300 uppercase tracking-widest mb-4">Model Limitations</h3>
               <ul className="text-xs text-slate-400 space-y-2 list-disc pl-4 marker:text-slate-600">
                 <li>Groups are keyword-defined and counts overlap. Do not sum domains.</li>
                 <li>Time series are short (2015-2026), limiting complex forecasting models.</li>
                 <li>2026 data is partial (Jan-Aug).</li>
               </ul>
             </div>
          </div>
        </div>
      </DataState>
    </div>
  );
}