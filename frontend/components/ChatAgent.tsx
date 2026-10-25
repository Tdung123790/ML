'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Bot, User, Loader2, Database, Search, Cpu, Quote, ShieldCheck } from 'lucide-react';
import { API_BASE_URL } from '../lib/api';

// --- Types ---
interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: string;
  confidence?: number;
}

const STREAMING_STEPS = [
  { label: "Generating query...", icon: <Search size={14} /> },
  { label: "Querying BigQuery...", icon: <Database size={14} /> },
  { label: "Running model...", icon: <Cpu size={14} /> },
];

// --- Main Component ---

export default function ChatAgent() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Hello! I am your AI Data Analyst. Ask me about forecast projections or inventory status.',
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(-1);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, step]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    // UX Streaming State Simulation
    for (let i = 0; i < STREAMING_STEPS.length; i++) {
      setStep(i);
      await new Promise(r => setTimeout(r, 800));
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input }),
      });
      const data = await res.json();
      
      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.result,
        source: data.source,
        confidence: data.confidence,
      };
      setMessages(prev => [...prev, assistantMsg]);
    } catch (error) {
      console.error("Chat failed", error);
    } finally {
      setLoading(false);
      setStep(-1);
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-180px)] flex flex-col bg-slate-900/40 backdrop-blur-xl rounded-[2.5rem] border border-white/10 shadow-2xl overflow-hidden relative z-10">
      
      {/* Subtle Inner Glow */}
      <div className="absolute inset-0 bg-gradient-to-b from-indigo-500/5 to-transparent pointer-events-none" />

      {/* Chat Header */}
      <div className="px-8 py-5 border-b border-white/10 flex justify-between items-center bg-slate-900/60 backdrop-blur-md relative z-10">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 flex items-center justify-center text-indigo-400 border border-indigo-500/30">
            <Bot size={20} />
          </div>
          <div>
            <h3 className="text-base font-medium text-white">Neural Analyst Agent</h3>
            <p className="text-[10px] text-emerald-400 font-bold uppercase tracking-[0.2em] flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              Active • Safe AI Routing
            </p>
          </div>
        </div>
      </div>

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-8 space-y-8 scroll-smooth relative z-10">
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', damping: 20, stiffness: 300 }}
              className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center border
                ${msg.role === 'user' ? 'bg-slate-800/80 border-white/10 text-slate-400' : 'bg-indigo-500/20 border-indigo-500/30 text-indigo-400'}`}
              >
                {msg.role === 'user' ? <User size={14} /> : <Bot size={14} />}
              </div>
              <div className={`flex flex-col gap-2 max-w-[80%] ${msg.role === 'user' ? 'items-end' : ''}`}>
                <div className={`px-5 py-3.5 rounded-2xl text-sm leading-relaxed backdrop-blur-md border shadow-lg
                  ${msg.role === 'user' 
                    ? 'bg-indigo-500 text-white border-indigo-400/50 shadow-indigo-500/20' 
                    : 'bg-slate-800/60 text-slate-200 border-white/10'}`}
                >
                  {msg.content}
                </div>
                
                {/* Data Provenance Footnote */}
                {msg.source && (
                  <div className="flex items-center gap-2 px-2 mt-1">
                    <Quote size={10} className="text-indigo-400/80" />
                    <span className="text-[10px] font-mono text-slate-500">
                      Source: <span className="text-indigo-400/80">{msg.source}</span> {msg.confidence && `• Conf: ${(msg.confidence * 100).toFixed(1)}%`}
                    </span>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
          
          {/* Streaming Steps UX */}
          {loading && step >= 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex gap-4"
            >
              <div className="w-8 h-8 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <Loader2 size={14} className="animate-spin" />
              </div>
              <div className="flex flex-col gap-2">
                <div className="px-5 py-3.5 rounded-2xl bg-slate-800/40 backdrop-blur-md border border-white/5 shadow-lg">
                  <div className="flex items-center gap-3 text-xs text-indigo-400">
                    {STREAMING_STEPS[step].icon}
                    <span className="font-medium animate-pulse">{STREAMING_STEPS[step].label}</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Chat Input */}
      <div className="p-6 bg-slate-900/60 backdrop-blur-xl border-t border-white/10 relative z-10">
        <form onSubmit={handleSend} className="relative max-w-3xl mx-auto">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            placeholder="Query analytical parameters..."
            className="w-full bg-slate-950/50 border border-white/10 rounded-2xl px-6 py-4 pr-16 text-sm text-white focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all disabled:opacity-50 shadow-inner placeholder:text-slate-600"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="absolute right-2 top-2 bottom-2 w-12 bg-white text-slate-900 rounded-xl transition-all active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-200 flex items-center justify-center shadow-[0_0_15px_rgba(255,255,255,0.1)]"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </form>
        <div className="flex justify-center mt-4">
          <p className="text-[9px] font-bold text-slate-500 uppercase tracking-[0.3em] flex items-center gap-1.5">
            <ShieldCheck size={10} className="text-emerald-500" />
            Verified Safe-Response Protocol Active
          </p>
        </div>
      </div>
    </div>
  );
}
