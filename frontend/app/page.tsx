'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'framer-motion';
import HomeTab from '../components/HomeTab'; // Thêm dòng này
import { LayoutDashboard, BarChart2, Globe, MessageSquare, ShieldCheck, TrendingUp, Home as HomeIcon } from 'lucide-react'; // Thêm HomeIcon
import Dashboard from '../components/Dashboard';
import ModelCompare from '../components/ModelCompare';
import Globe3D from '../components/Globe3D';
import ChatAgent from '../components/ChatAgent';
import InteractiveBackground from '../components/InteractiveBackground';
import Forecasting from '../components/Forecasting';
// --- Types ---
type TabId = 'home' | 'dashboard' | 'compare' | 'forecast' | 'globe' | 'chat'; // Thêm 'home'


interface NavItem {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: <HomeIcon size={18} /> }, // Tab Home mới
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { id: 'compare', label: 'Model Compare', icon: <BarChart2 size={18} /> },
  { id: 'forecast', label: 'Forecasting', icon: <TrendingUp size={18} /> },
  { id: 'globe', label: '3D Roadmap', icon: <Globe size={18} /> },
  { id: 'chat', label: 'AI Agent', icon: <MessageSquare size={18} /> },
];
export default function Home() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab') as TabId;
      if (tab && NAV_ITEMS.some(i => i.id === tab)) {
        setActiveTab(tab);
      } else {
        setActiveTab('home');
      }
    };

    // Initial load
    handlePopState();

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleTabChange = (id: TabId) => {
    setActiveTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', id);
    window.history.pushState({}, '', url.toString());
  };

  return (
    <MotionConfig reducedMotion="user">
      <>
        <InteractiveBackground paused={activeTab === 'globe' || !!prefersReducedMotion} />
        <main className="min-h-[100dvh] text-slate-100 selection:bg-indigo-500/30 overflow-x-hidden flex flex-col relative z-10">
          {/* Top Navigation */}
          <nav className="sticky top-0 z-50 bg-slate-950/40 backdrop-blur-xl border-b border-white/5">
            <div className="max-w-7xl mx-auto px-8 h-20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-slate-950 shadow-[0_0_15px_rgba(255,255,255,0.2)]">
                  <ShieldCheck size={22} />
                </div>
                <span className="font-semibold tracking-tight text-xl">ML <span className="text-indigo-400 font-light">Research Lab</span></span>
              </div>

              <div className="flex gap-1 p-1.5 bg-white/5 rounded-2xl border border-white/5 backdrop-blur-md">
                {NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handleTabChange(item.id)}
                    aria-label={item.label}
                    className={`flex items-center gap-2.5 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors relative
                      ${activeTab === item.id 
                        ? 'text-slate-950' 
                        : 'text-slate-400 hover:text-white'}`}
                  >
                    <span className="relative z-10 flex items-center gap-2.5">
                      {item.icon}
                      <span className="hidden md:inline">{item.label}</span>
                    </span>
                    
                    {activeTab === item.id && (
                      <motion.div
                        layoutId="nav-pill"
                        className="absolute inset-0 bg-white z-0 rounded-xl shadow-lg"
                        transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </nav>

          {/* Main Content Container - Immersive Reveal */}
          <div className="flex-1 w-full max-w-7xl mx-auto px-8 py-8 relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                // CRITICAL STEP 2: Immersive Reveal Animation using clip-path circle from bottom center
                initial={{ clipPath: 'circle(0% at 50% 100%)', opacity: 0 }}
                animate={{ clipPath: 'circle(150% at 50% 50%)', opacity: 1 }}
                exit={{ clipPath: 'circle(0% at 50% 100%)', opacity: 0 }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} // Elegant, slow-in, fast-out curve
                className="w-full h-full"
              >
                 {activeTab === 'home' && (
                   <HomeTab
                     onNavigate={(tab) => {
                       if (NAV_ITEMS.some((item) => item.id === tab)) {
                         setActiveTab(tab as TabId);
                       }
                     }}
                   />
                 )}
                 {activeTab === 'dashboard' && <Dashboard />}
                 {activeTab === 'compare' && <ModelCompare />}
                 {activeTab === 'forecast' && <Forecasting />} {/* Render component mới */}
                 {activeTab === 'globe' && (
                   <div className="h-full pt-4">
                     <Globe3D />
                   </div>
                 )}
                 {activeTab === 'chat' && <ChatAgent />}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Footer */}
          <footer className="mt-auto border-t border-white/5 py-8 bg-slate-950/20 backdrop-blur-md relative z-10">
            <div className="max-w-7xl mx-auto px-8 flex flex-col md:flex-row justify-between items-center gap-6 text-[10px] font-bold text-slate-500 uppercase tracking-[0.3em]">
              <div className="flex items-center gap-4">
                 <span>&copy; 2026 ML Research Lab</span>
              </div>
            </div>
          </footer>
        </main>
      </>
    </MotionConfig>
  );
}
