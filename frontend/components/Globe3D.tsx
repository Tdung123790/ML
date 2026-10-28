'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApi } from '../lib/api';
import { numericToIso2, getCountryName } from '../lib/isoMap';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, useCursor } from '@react-three/drei';
import * as THREE from 'three';
import * as topojson from 'topojson-client';
import { geoEquirectangular, geoPath, geoContains, GeoPermissibleObjects } from 'd3-geo';
import worldData from 'world-atlas/countries-110m.json';
import { AlertTriangle, Globe, Info, BarChart2, RefreshCw, X } from 'lucide-react';
import { isVerifiedRun } from '../lib/api';
import { RunBadge, ChartFrame } from './ui/Shared';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface AtlasCountryItem {
  country: string;
  count: number;
  share_of_total: number;
  years_observed: number;
  has_data: boolean;
}

interface AtlasUnmappedData {
  count: number;
  offices: Record<string, number>;
}

interface AtlasCountriesData {
  definition: string;
  total_collected_units: number;
  countries: AtlasCountryItem[];
  unmapped: AtlasUnmappedData;
  source_file: string;
}

interface CountryRoadmapItem {
  technology: string;
  priority_score: number;
  patents_2025: number;
  ratio_2025_to_2022: number;
  roadmap_phase: string;
  source: string;
}

interface TechMixItem {
  technology: string;
  count: number;
  share: number;
}

interface AtlasCountryProfileData {
  iso2: string;
  overview: {
    total_units: number;
    share_of_global: number;
    years_observed: number;
    first_year?: number;
    last_year?: number;
    data_completeness: number;
  };
  yearly_history: Array<{ publication_year: string; n: number }>;
  technology_mix: TechMixItem[];
  technology_mix_notice: string;
  representative_patents: Array<{ record_id: string; title: string; publication_year: string; patent_lookup_url: string }>;
  forecast_available: boolean;
  forecast_notice: string;
  country_roadmap_available: boolean;
  roadmap: CountryRoadmapItem[];
  roadmap_notice: string;
  roadmap_formula: string;
}

interface AtlasCompareData {
  common_period: string;
  countries: Record<string, { total_count: number; share_of_global: number; top_domain: string }>;
}

const typedWorldData = worldData as unknown as { objects: { countries: unknown } };
const geoFeatures = ((topojson as unknown as { feature: (topo: unknown, obj: unknown) => { features: Array<Record<string, unknown>> } })
  .feature(typedWorldData, typedWorldData.objects.countries)).features;

const TECHNOLOGIES = [
  "Recommendation & Personalization", "Pricing & Promotions",
  "Search & Discovery", "Generative & Conversational AI",
  "Trust, Fraud & Payments", "Intelligent Logistics & Inventory",
  "Immersive & Virtual Commerce", "Marketing & Customer Analytics"
];

function GlobeMesh({
  data,
  hoveredIso,
  setHoveredIso,
  selectedIsos,
  onClickIso
}: {
  data: AtlasCountryItem[],
  hoveredIso: string | null,
  setHoveredIso: (i: string | null) => void,
  selectedIsos: string[],
  onClickIso: (i: string) => void
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);

  const dataMap = useMemo(() => {
    const map = new Map<string, number>();
    let max = 1;
    data.forEach(d => {
      map.set(d.country, d.count);
      if (d.count > max) max = d.count;
    });
    return { map, max };
  }, [data]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    if (!textureRef.current && typeof document !== 'undefined') {
      const cvs = document.createElement('canvas');
      cvs.width = 2048;
      cvs.height = 1024;
      const tex = new THREE.CanvasTexture(cvs);
      tex.colorSpace = THREE.SRGBColorSpace;
      textureRef.current = tex;

      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
    }

    const texture = textureRef.current;
    if (!texture) return;
    const cvs = texture.image as HTMLCanvasElement;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    
    const projection = geoEquirectangular().scale(2048 / (2 * Math.PI)).translate([1024, 512]);
    const path = geoPath(projection, ctx);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 2048, 1024);

    geoFeatures.forEach((feat) => {
      const numId = feat.id as string;
      const iso2 = numericToIso2[numId];
      const count = iso2 ? (dataMap.map.get(iso2) || 0) : 0;
      
      ctx.beginPath();
      path(feat as unknown as GeoPermissibleObjects);
      
      const isSelected = iso2 && selectedIsos.includes(iso2);
      const isHovered = iso2 === hoveredIso;

      if (isSelected) {
        ctx.fillStyle = '#f59e0b';
      } else if (isHovered) {
        ctx.fillStyle = '#38bdf8';
      } else if (count > 0) {
        const intensity = 0.2 + (count / dataMap.max) * 0.8;
        ctx.fillStyle = `rgba(52, 211, 153, ${intensity})`;
      } else {
        ctx.fillStyle = '#1e293b';
      }
      
      ctx.fill();
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    texture.needsUpdate = true;
  }, [dataMap, hoveredIso, selectedIsos]);

  useEffect(() => {
    return () => {
      if (textureRef.current) {
        textureRef.current.dispose();
      }
    };
  }, []);

  useCursor(!!hoveredIso);
  
  const prefersReducedMotion = useRef(false);
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotion.current = mediaQuery.matches;
    const handler = (e: MediaQueryListEvent) => { prefersReducedMotion.current = e.matches; };
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  useFrame((_, delta) => {
    if (meshRef.current && !hoveredIso && !prefersReducedMotion.current) {
      meshRef.current.rotation.y += 0.05 * delta;
    }
  });

  const handlePointerMove = (e: THREE.Event & { uv?: THREE.Vector2 }) => {
    if (!e.uv) return;
    const lon = (e.uv.x - 0.5) * 360;
    const lat = (e.uv.y - 0.5) * 180;
    
    let foundIso: string | null = null;
    for (let i = 0; i < geoFeatures.length; i++) {
      if (geoContains(geoFeatures[i] as unknown as GeoPermissibleObjects, [lon, lat])) {
        const numId = geoFeatures[i].id as string;
        foundIso = numericToIso2[numId] || null;
        break;
      }
    }
    setHoveredIso(foundIso);
  };

  const handlePointerUp = (e: THREE.Event & { delta?: number, uv?: THREE.Vector2 }) => {
    if (e.delta && e.delta > 3) return; 
    if (!e.uv) return;
    
    const lon = (e.uv.x - 0.5) * 360;
    const lat = (e.uv.y - 0.5) * 180;
    
    let foundIso: string | null = null;
    for (let i = 0; i < geoFeatures.length; i++) {
      if (geoContains(geoFeatures[i] as unknown as GeoPermissibleObjects, [lon, lat])) {
        const numId = geoFeatures[i].id as string;
        foundIso = numericToIso2[numId] || null;
        break;
      }
    }
    if (foundIso) {
      onClickIso(foundIso);
    }
  };

  return (
    <mesh 
      ref={meshRef} 
      onPointerMove={handlePointerMove} 
      onPointerOut={() => setHoveredIso(null)}
      onPointerUp={handlePointerUp}
    >
      <sphereGeometry args={[2, 64, 64]} />
      <meshStandardMaterial 
        roughness={0.6} 
        metalness={0.1} 
      />
    </mesh>
  );
}

export default function Globe3D() {
  const [period, setPeriod] = useState('');
  const [label, setLabel] = useState('');
  const [tech, setTech] = useState('');
  
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);
  const [selectedIsos, setSelectedIsos] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const countryParam = params.get('country');
      if (countryParam) {
        const parsed = countryParam.split(',').filter(Boolean).slice(0, 3);
        if (parsed.length > 0) return parsed;
      }
    }
    return ['US'];
  });
  const [profileTab, setProfileTab] = useState<'overview' | 'history' | 'forecast' | 'roadmap'>('overview');

  const updateUrlCountries = (isos: string[]) => {
    const url = new URL(window.location.href);
    if (isos.length > 0) {
      url.searchParams.set('country', isos.join(','));
    } else {
      url.searchParams.delete('country');
    }
    window.history.pushState({}, '', url.toString());
  };

  const handleCountrySelect = (iso: string) => {
    setSelectedIsos(prev => {
      let next = [...prev];
      if (next.includes(iso)) {
        next = next.filter(c => c !== iso);
      } else {
        if (next.length >= 3) next.shift();
        next.push(iso);
      }
      if (next.length === 0) next = ['US'];
      return next;
    });
  };

  useEffect(() => {
    updateUrlCountries(selectedIsos);
  }, [selectedIsos]);

  const handleReset = () => {
    setPeriod('');
    setLabel('');
    setTech('');
    setSelectedIsos(['US']);
    updateUrlCountries(['US']);
  };

  const navigateToForecast = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'forecast');
    window.history.pushState({}, '', url.toString());
    window.dispatchEvent(new Event('popstate'));
  };

  const { data: metaData } = useApi<{ warnings?: { severity?: string }[] }>('/api/meta');
  const { data: atlasRes, loading: atlasLoading, error: atlasError, retry: retryAtlas } = useApi<AtlasCountriesData>(
    `/api/atlas/countries?period=${period}&label=${label}&technology=${encodeURIComponent(tech)}`
  );
  
  const activeIso = selectedIsos[selectedIsos.length - 1] || 'US';
  const { data: profRes, loading: profLoading, error: profError, retry: retryProf } = useApi<AtlasCountryProfileData>(
    selectedIsos.length === 1 ? `/api/atlas/country/${activeIso}` : null
  );

  const { data: compareRes, loading: compareLoading, error: compareError, retry: retryCompare } = useApi<AtlasCompareData>(
    selectedIsos.length > 1 ? `/api/atlas/compare?iso=${selectedIsos.join(',')}` : null
  );

  const run = profRes?.run || atlasRes?.run || null;
  const isVerified = isVerifiedRun(run as unknown as { is_demo?: boolean }, metaData?.data?.warnings);

  const countries = atlasRes?.data?.countries || [];
  const unmapped = atlasRes?.data?.unmapped;
  const prof = profRes?.data;
  const comp = compareRes?.data;
  
  const hoveredData = hoveredIso ? countries.find((c: AtlasCountryItem) => c.country === hoveredIso) : null;

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center gap-4 bg-slate-900/60 p-4 rounded-2xl border border-white/10 shrink-0">
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase">Period</label>
          <select value={period} onChange={e => setPeriod(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white mt-1">
            <option value="">All Years</option>
            <option value="2024">2024</option>
            <option value="2025">2025</option>
            <option value="2026">2026 (Jan-Aug)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase">Label</label>
          <select value={label} onChange={e => setLabel(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white mt-1">
            <option value="">All Labels</option>
            <option value="R2">R2 (AI-Commerce)</option>
            <option value="R1">R1 (Related)</option>
            <option value="R0">R0 (Insufficient)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase">Technology</label>
          <select value={tech} onChange={e => setTech(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white mt-1">
            <option value="">All Domains</option>
            {TECHNOLOGIES.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <button onClick={handleReset} className="mt-5 px-4 py-1.5 border border-slate-700 rounded-lg text-xs font-bold text-slate-300 hover:bg-slate-800 transition-colors uppercase tracking-wider">
            Reset View
          </button>
        </div>
        
        <div className="ml-auto text-right">
           <RunBadge run={(run as unknown as { is_demo?: boolean }) || null} verified={isVerified} />
           <p className="text-xs text-slate-500 mt-1">Country by publication jurisdiction; collected patent dataset only.</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row flex-1 gap-6 min-h-[680px]">
        <div className="lg:w-3/5 flex flex-col gap-4">
          <div className="h-[580px] shrink-0 bg-slate-900/40 rounded-[2.5rem] border border-white/10 relative overflow-hidden flex flex-col">
            <div className="absolute top-6 left-6 z-10 pointer-events-none">
              <h2 className="text-xl font-medium text-white flex items-center gap-2">
                <Globe size={24} className="text-emerald-400" /> Global Patent Atlas
              </h2>
              {atlasRes && atlasRes.data && (
                <p className="text-xs text-slate-400 mt-1">
                  {atlasRes.data.total_collected_units.toLocaleString('en-US')} units mapped
                </p>
              )}
            </div>
            
            <div className="absolute bottom-6 left-6 right-6 z-10 pointer-events-none flex justify-between items-end">
              <div>
                {hoveredIso && (
                  <div className="bg-slate-950/90 backdrop-blur-md p-4 rounded-xl border border-white/10 inline-block pointer-events-auto shadow-xl">
                    <h4 className="text-white font-bold">{getCountryName(hoveredIso)} ({hoveredIso})</h4>
                    {hoveredData ? (
                      <p className="text-emerald-400 text-sm font-medium mt-1">{hoveredData.count.toLocaleString('en-US')} patents ({ (hoveredData.share_of_total * 100).toFixed(2) }%)</p>
                    ) : (
                      <p className="text-slate-400 text-sm mt-1">No data in current filter</p>
                    )}
                    <p className="text-xs text-slate-500 uppercase mt-2">Click to select (max 3)</p>
                  </div>
                )}
              </div>
              <div className="bg-slate-950/80 p-3 rounded-lg border border-white/10 flex items-center gap-2 pointer-events-auto">
                <div className="w-4 h-4 rounded-sm" style={{ background: 'linear-gradient(to right, rgba(52,211,153,0.2), rgba(52,211,153,1))' }}></div>
                <span className="text-xs text-slate-300 font-medium">Patent Volume</span>
              </div>
            </div>

            {atlasLoading && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/60 backdrop-blur-sm">
                <RefreshCw size={24} className="animate-spin text-indigo-400 mb-3" />
                <span className="text-sm font-bold uppercase tracking-widest text-slate-300">Loading Map Data...</span>
              </div>
            )}
            
            {atlasError && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/80">
                <AlertTriangle size={32} className="text-rose-400 mb-3" />
                <span className="text-sm font-bold text-rose-300 mb-4">{atlasError.message}</span>
                <button onClick={retryAtlas} className="px-4 py-2 bg-rose-500/20 text-rose-300 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-rose-500/30">Retry</button>
              </div>
            )}

            <div className="flex-1 w-full relative">
                <Canvas camera={{ position: [0, 0, 5], fov: 45 }}>
                  <ambientLight intensity={0.5} />
                  <directionalLight position={[10, 10, 5]} intensity={1.5} />
                  <GlobeMesh 
                    data={countries} 
                    hoveredIso={hoveredIso} 
                    setHoveredIso={setHoveredIso} 
                    selectedIsos={selectedIsos}
                    onClickIso={handleCountrySelect} 
                  />
                  <OrbitControls enablePan={false} enableZoom={true} minDistance={2.5} maxDistance={8} />
                </Canvas>
            </div>
          </div>

          <div className="h-[180px] shrink-0 bg-slate-900/40 rounded-2xl border border-white/10 p-4 flex flex-col">
             <h3 className="text-sm font-bold text-slate-300 mb-2 flex items-center justify-between">
               <span>Country Data List (2D Fallback)</span>
               <span className="text-xs font-normal text-slate-500">Keyboard accessible</span>
             </h3>
             <div className="flex-1 min-h-0 overflow-y-auto border border-white/5 rounded-lg bg-slate-950 p-2 grid grid-cols-2 md:grid-cols-3 gap-2">
               {countries.map((c: AtlasCountryItem) => {
                 const isSel = selectedIsos.includes(c.country);
                 return (
                   <button 
                     key={c.country}
                     onClick={() => handleCountrySelect(c.country)}
                     onMouseEnter={() => setHoveredIso(c.country)}
                     onMouseLeave={() => setHoveredIso(null)}
                     className={`text-left p-2 rounded flex justify-between items-center text-xs transition-colors ${isSel ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-transparent'}`}
                   >
                     <span className="truncate mr-2 font-medium" title={getCountryName(c.country)}>{getCountryName(c.country)}</span>
                     <span className="font-mono opacity-75">{c.count}</span>
                   </button>
                 );
               })}
             </div>
             {unmapped && unmapped.count > 0 && (
               <div className="mt-3 text-xs text-slate-500">
                 <strong>Unmapped / Regional Offices:</strong> {unmapped.count.toLocaleString('en-US')} units 
                 ({Object.entries(unmapped.offices).map(([k, v]) => `${k}: ${v}`).join(', ')})
               </div>
             )}
          </div>
        </div>

        <div className="lg:w-2/5 bg-slate-900/40 rounded-[2.5rem] border border-white/10 p-6 flex flex-col relative overflow-hidden">
          
          {(profLoading || compareLoading) && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/60 backdrop-blur-sm rounded-[2.5rem]">
              <RefreshCw size={24} className="animate-spin text-indigo-400 mb-3" />
              <span className="text-sm font-bold uppercase tracking-widest text-slate-300">Loading Profile...</span>
            </div>
          )}
          {(profError || compareError) && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/80 rounded-[2.5rem]">
              <AlertTriangle size={32} className="text-rose-400 mb-3" />
              <span className="text-sm font-bold text-rose-300 mb-4">{profError?.message || compareError?.message}</span>
              <button onClick={() => { retryProf(); retryCompare(); }} className="px-4 py-2 bg-rose-500/20 text-rose-300 rounded-lg text-xs font-bold uppercase tracking-widest">Retry</button>
            </div>
          )}

          {selectedIsos.length > 1 ? (
            <div className="flex-1 flex flex-col">
              <div className="flex justify-between items-start mb-6 border-b border-white/10 pb-4">
                <div>
                  <h2 className="text-2xl font-light text-white mb-1">Compare Countries</h2>
                  <p className="text-sm text-slate-400">Comparing {selectedIsos.map(i => getCountryName(i)).join(' vs ')}</p>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto pr-2 space-y-4">
                {comp && Object.entries(comp.countries).map(([iso, cData]) => (
                  <div key={iso} className="bg-slate-950 p-4 rounded-xl border border-white/5 relative">
                    <button onClick={() => handleCountrySelect(iso)} className="absolute top-4 right-4 text-slate-500 hover:text-rose-400"><X size={16}/></button>
                    <h3 className="text-lg font-bold text-indigo-300 mb-2">{getCountryName(iso)} ({iso})</h3>
                    <div className="grid grid-cols-3 gap-2 mb-4 text-center">
                      <div className="bg-slate-900 p-2 rounded border border-slate-800">
                        <div className="text-[10px] text-slate-500 uppercase">Volume</div>
                        <div className="text-sm font-bold text-white">{cData.total_count.toLocaleString('en-US')}</div>
                      </div>
                      <div className="bg-slate-900 p-2 rounded border border-slate-800">
                        <div className="text-[10px] text-slate-500 uppercase">Share</div>
                        <div className="text-sm font-bold text-emerald-400">{(cData.share_of_global * 100).toFixed(2)}%</div>
                      </div>
                      <div className="bg-slate-900 p-2 rounded border border-slate-800">
                        <div className="text-[10px] text-slate-500 uppercase">Top Domain</div>
                        <div className="text-xs font-bold text-amber-300 truncate" title={cData.top_domain}>{cData.top_domain.split(' ')[0]}</div>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="text-xs text-slate-500 text-center mt-4">
                  Select a single country on the map to view its detailed profile and roadmap.
                </div>
              </div>
            </div>
          ) : prof ? (
            <>
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h2 className="text-2xl font-light text-white mb-1">
                    {getCountryName(prof.iso2)} <span className="text-sm text-slate-500 font-normal">({prof.iso2})</span>
                  </h2>
                  <p className="text-emerald-400 font-bold text-lg">{prof.overview.total_units.toLocaleString('en-US')} units</p>
                </div>
                <div className="text-right text-xs text-slate-400 uppercase bg-slate-950 p-2 rounded-lg border border-slate-800">
                  Global Share: {(prof.overview.share_of_global * 100).toFixed(2)}%<br/>
                  Observed: {prof.overview.years_observed} years
                </div>
              </div>
              
              <div className="bg-indigo-500/10 border border-indigo-500/20 px-3 py-2 rounded-lg text-xs text-indigo-200 mb-4 flex items-start gap-2">
                <Info size={14} className="shrink-0 mt-0.5" />
                <span>Note: Country profile metrics show all-time data and are independent of map filters.</span>
              </div>

              <div className="flex gap-2 border-b border-white/10 pb-4 mb-4 overflow-x-auto shrink-0">
                {(['overview', 'history', 'forecast', 'roadmap'] as const).map(tab => (
                  <button key={tab} onClick={() => setProfileTab(tab)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-colors ${profileTab === tab ? 'bg-indigo-500 text-white shadow-lg' : 'text-slate-400 hover:bg-white/5'}`}>
                    {tab}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto pr-2">
                {profileTab === 'overview' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="text-sm text-slate-300 font-bold mb-2">Top Technologies</h4>
                      <div className="space-y-2">
                        {prof.technology_mix.map((t: TechMixItem, i: number) => (
                          <div key={i} className="bg-slate-950 p-3 rounded-xl border border-white/5 flex justify-between items-center">
                            <span className="text-sm text-slate-300 truncate max-w-[200px]" title={t.technology}>{t.technology}</span>
                            <span className="text-emerald-400 font-mono text-sm font-bold">{t.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    
                    {prof.representative_patents && prof.representative_patents.length > 0 && (
                      <div>
                        <h4 className="text-sm text-slate-300 font-bold mb-2">Representative Patents (AI-Commerce)</h4>
                        <div className="space-y-2">
                          {prof.representative_patents.map((p, i) => (
                            <a key={i} href={p.patent_lookup_url || '#'} target="_blank" rel="noopener noreferrer" className="block bg-slate-950 p-3 rounded-xl border border-white/5 hover:border-indigo-500/50 transition-colors group">
                              <div className="flex justify-between items-start mb-1">
                                <span className="text-xs font-mono text-indigo-400">{p.record_id}</span>
                                <span className="text-xs text-slate-500 bg-slate-900 px-1.5 py-0.5 rounded">{p.publication_year}</span>
                              </div>
                              <p className="text-sm text-slate-300 line-clamp-2 group-hover:text-white transition-colors">{p.title}</p>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {profileTab === 'history' && (
                  <ChartFrame 
                    title="Volume History" 
                    unit="Units"
                    data={prof.yearly_history as unknown as Record<string, unknown>[]}
                    columns={[
                      { key: 'publication_year', label: 'Year' },
                      { key: 'n', label: 'Volume' }
                    ]}
                  >
                    <ResponsiveContainer width="100%" height={250}>
                      <LineChart data={prof.yearly_history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey="publication_year" stroke="#94a3b8" fontSize={10} />
                        <YAxis stroke="#94a3b8" fontSize={10} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
                        <Line type="monotone" dataKey="n" stroke="#818cf8" strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartFrame>
                )}

                {profileTab === 'forecast' && (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 border border-dashed border-slate-700 rounded-2xl min-h-[300px]">
                    <BarChart2 size={40} className="mb-4 opacity-40 text-indigo-400" />
                    <p className="font-bold text-white mb-2 text-lg">Local Forecast Unavailable</p>
                    <p className="text-sm mb-6 max-w-xs">{prof.forecast_notice}</p>
                    <button onClick={navigateToForecast} className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-widest transition-colors shadow-lg">
                      View Global Forecast
                    </button>
                  </div>
                )}

                {profileTab === 'roadmap' && (
                  <div className="space-y-4">
                    {!prof.country_roadmap_available && (
                      <div className="bg-slate-800/80 p-4 rounded-xl text-xs text-slate-300 border border-slate-700">
                         <Info size={16} className="inline mr-2 text-indigo-400" /> Insufficient local data. Displaying the global technology roadmap as a fallback.
                      </div>
                    )}
                    <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl text-xs text-amber-200">
                      <AlertTriangle size={16} className="inline mr-2" /> {prof.roadmap_notice}
                      <div className="mt-2 opacity-80 font-mono text-[10px] bg-amber-950/50 p-2 rounded">{prof.roadmap_formula} (Weights are not sensitivity-tested)</div>
                    </div>
                    <div className="space-y-3">
                      {prof.roadmap.map((rm: CountryRoadmapItem, i: number) => (
                        <div key={i} className="bg-slate-950 p-5 rounded-xl border border-white/5 relative overflow-hidden group hover:border-indigo-500/30 transition-colors">
                          <div className={`absolute top-0 left-0 w-1 h-full ${rm.roadmap_phase.includes('validate') ? 'bg-rose-500' : rm.roadmap_phase.includes('pilot') ? 'bg-amber-500' : 'bg-emerald-500'}`}></div>
                          <div className="flex justify-between items-start mb-3 pl-2">
                            <h5 className="text-sm font-bold text-white max-w-[70%]">{rm.technology}</h5>
                            <span className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full ${rm.roadmap_phase.includes('validate') ? 'bg-rose-500/20 text-rose-300' : rm.roadmap_phase.includes('pilot') ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                              {rm.roadmap_phase}
                            </span>
                          </div>
                          <div className="flex justify-between text-xs text-slate-400 bg-slate-900 p-2.5 rounded-lg pl-3">
                            <div className="flex flex-col"><span className="text-[10px] uppercase opacity-70">Priority</span><span className="font-bold text-white">{rm.priority_score.toFixed(3)}</span></div>
                            <div className="flex flex-col"><span className="text-[10px] uppercase opacity-70">Vol &apos;25</span><span className="font-bold text-white">{rm.patents_2025}</span></div>
                            <div className="flex flex-col"><span className="text-[10px] uppercase opacity-70">Growth</span><span className="font-bold text-white">{rm.ratio_2025_to_2022.toFixed(2)}x</span></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 text-center">
              <Globe size={48} className="mb-4 opacity-20" />
              <p>Select a country on the map to view its technology profile.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}