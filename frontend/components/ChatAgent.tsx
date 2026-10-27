// REPLACE WHOLE FILE
'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Send, AlertTriangle, ShieldCheck, Database, FileText } from 'lucide-react';
import { apiClient, isVerifiedRun, useApi } from '../lib/api';
import { RunBadge } from './ui/Shared';

interface ToolCallRecord {
  tool: string;
  args: Record<string, unknown>;
  source_file: string;
  row_count: number;
}

interface RunType {
  run_id?: string;
  is_demo?: boolean;
  model_version?: string;
  data_version?: string;
  evaluated_period?: string;
  sample_size?: number;
}

interface MetaPayload {
  warnings?: Array<{ code: string; message: string; severity: string }>;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  tool_calls?: ToolCallRecord[];
  refused?: boolean;
  run?: RunType;
}

interface ChatResponseData {
  answer: string;
  tool_calls: ToolCallRecord[];
  refused: boolean;
}

const SUGGESTIONS = [
  "Why is the forecast R2 negative?",
  "What is the difference between R1 and R2?",
  "Compare SGD Logistic and Linear SVM on the validation set",
  "Which technology groups stand out in Japan?",
  "Which evidence supports the 2027-2030 roadmap for the United States?"
];

export default function ChatAgent() {
  const { data: metaData } = useApi<MetaPayload>('/api/meta');
  const runInfo = (metaData?.run as unknown as RunType) || null;
  const isVerified = isVerifiedRun(runInfo, metaData?.data?.warnings);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: 'Hello! I can help you understand R0/R1/R2 labels, compare models, analyze forecast errors, and explore technology roadmaps by country.'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, error]);

  const sendMessage = async (text: string, currentMessages = messages) => {
    if (!text.trim() || loading) return;
    
    const newMessages: ChatMessage[] = [...currentMessages, { role: 'user', content: text }];
    setMessages(newMessages);
    setInput('');
    setLoading(true);
    setError(null);
    
    try {
      const res = await apiClient<ChatResponseData>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text })
      });
      
      setMessages([...newMessages, {
        role: 'assistant',
        content: res.data.answer,
        tool_calls: res.data.tool_calls,
        refused: res.data.refused,
        run: res.run as unknown as RunType
      }]);
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setError(errObj.message || 'An error occurred. Please try again.');
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const handleRetry = () => {
    const lastMsg = messages[messages.length - 1];
    if (lastMsg && lastMsg.role === 'user') {
      const prevMessages = messages.slice(0, -1);
      setMessages(prevMessages);
      sendMessage(lastMsg.content, prevMessages);
    }
  };

  return (
    <div className="p-4 md:p-8 space-y-6 relative z-10 h-full flex flex-col max-h-screen">
      <div className="shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-light tracking-tighter text-white">AI-Commerce Research Assistant</h1>
          <p className="text-slate-400 mt-1 text-sm">Assistant for explaining ML results, looking up patent records, and supporting forecast/roadmap analysis.</p>
        </div>
        {isVerified && (
          <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest shrink-0">
            <ShieldCheck size={16} />
            <span>Research Data Grounded</span>
          </div>
        )}
      </div>

      <div className="flex-1 flex flex-col bg-slate-900/40 backdrop-blur-xl rounded-[2.5rem] border border-white/10 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-live="polite" role="log">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[90%] md:max-w-[80%] rounded-2xl p-5 ${
                msg.role === 'user' 
                  ? 'bg-indigo-600 text-white rounded-br-none' 
                  : msg.refused 
                    ? 'bg-rose-500/10 border border-rose-500/20 text-rose-200 rounded-bl-none'
                    : 'bg-slate-950 border border-white/5 text-slate-300 rounded-bl-none'
              }`}>
                <div className="whitespace-pre-wrap leading-relaxed text-sm md:text-base">{msg.content}</div>
                
                {msg.role === 'assistant' && msg.tool_calls && msg.tool_calls.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Sources</p>
                    <div className="flex flex-wrap gap-2">
                      {msg.tool_calls.map((tc, tIdx) => (
                        <div key={tIdx} className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="bg-indigo-500/20 text-indigo-300 px-2 py-1 rounded-md border border-indigo-500/30 flex items-center gap-1">
                            <Database size={12} /> {tc.tool}
                          </span>
                          <span className="bg-slate-800 text-slate-400 px-2 py-1 rounded-md border border-white/5 flex items-center gap-1">
                            <FileText size={12} /> {tc.source_file} ({tc.row_count} rows)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {msg.role === 'assistant' && msg.run && (
                  <div className="mt-4">
                    <RunBadge run={msg.run} verified={isVerifiedRun(msg.run, [])} />
                  </div>
                )}
              </div>
            </div>
          ))}
          
          {loading && (
            <div className="flex justify-start">
              <div className="max-w-[80%] rounded-2xl p-5 bg-slate-950 border border-white/5 rounded-bl-none flex items-center gap-3">
                <div className="w-5 h-5 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
                <span className="text-xs font-bold uppercase tracking-widest text-slate-500">Searching and analyzing data...</span>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl">
              <div className="flex items-center gap-2 text-rose-400 text-sm">
                <AlertTriangle size={18} />
                <span>{error}</span>
              </div>
              <button 
                onClick={handleRetry} 
                className="px-4 py-2 bg-rose-500/20 text-rose-300 text-xs font-bold uppercase tracking-widest rounded-lg hover:bg-rose-500/30 transition-colors"
              >
                Retry
              </button>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="shrink-0 p-4 md:p-6 bg-slate-950/50 border-t border-white/5">
          {messages.length === 1 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s, idx) => (
                <button
                  key={idx}
                  onClick={() => sendMessage(s)}
                  disabled={loading}
                  className="px-4 py-2 bg-slate-800/50 hover:bg-slate-700 border border-white/5 rounded-xl text-xs text-slate-300 transition-colors text-left disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          
          <form 
            onSubmit={(e) => { e.preventDefault(); sendMessage(input); }}
            className="flex items-center gap-3 relative"
          >
            <label htmlFor="chat-input" className="sr-only">Ask about patents, models, countries, or technology trends...</label>
            <input
              id="chat-input"
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              placeholder="Ask about patents, models, countries, or technology trends..."
              className="flex-1 bg-slate-900 border border-slate-700 rounded-2xl pl-5 pr-14 py-4 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="absolute right-2 top-2 bottom-2 aspect-square bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-xl flex items-center justify-center transition-colors"
            >
              <Send size={18} className={input.trim() && !loading ? "ml-1" : ""} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}