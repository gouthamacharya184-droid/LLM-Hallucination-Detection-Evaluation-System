import React, { useState, useEffect, useCallback } from 'react';
import QueryInput from './components/QueryInput';
import EvaluationDashboard from './components/EvaluationDashboard';
import InsightsPanel from './components/InsightsPanel';
import HistoryPanel from './components/HistoryPanel';
import { useEvaluation } from './hooks/useEvaluation';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const BrainIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z"/>
    <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z"/>
  </svg>
);

const ShieldIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
);

const ZapIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
  </svg>
);

function App() {
  const [activeTab, setActiveTab] = useState('evaluate');
  const [query, setQuery] = useState('');
  const [ragEndpoint, setRagEndpoint] = useState('');
  const [selectedModels, setSelectedModels] = useState([]);
  
  // Mobile / tablet query panel drawer toggle
  const [showQueryDrawer, setShowQueryDrawer] = useState(false);

  // History state
  const [historyData, setHistoryData] = useState({ history: [], pagination: {}, stats: {} });
  const [historyPage, setHistoryPage] = useState(1);
  const [historySearch, setHistorySearch] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);

  const { result, loading, error, status, statusMessage, evaluate, clearResult } = useEvaluation();

  // Load history from backend database
  const loadHistory = useCallback(async (page = 1, search = '') => {
    setHistoryLoading(true);
    try {
      const q = encodeURIComponent(search);
      const res = await fetch(`${API_BASE}/api/v1/history?page=${page}&limit=10&search=${q}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data);
      }
    } catch (err) {
      console.error('Failed to load evaluation history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // Delete history item from database
  const deleteHistoryItem = async (id) => {
    if (!window.confirm('Are you sure you want to delete this evaluation run?')) return;
    try {
      const res = await fetch(`${API_BASE}/api/v1/history/${id}`, { method: 'DELETE' });
      if (res.ok) {
        loadHistory(historyPage, historySearch);
        if (result && result.id === id) {
          clearResult();
        }
      }
    } catch (err) {
      console.error('Failed to delete history item:', err);
    }
  };

  // Trigger evaluation
  const handleEvaluate = useCallback(async () => {
    if (!query.trim()) return;
    setShowQueryDrawer(false); // Close mobile drawer if open
    const data = await evaluate({ query, ragEndpoint, selectedModels });
    if (data) {
      // Reload history to capture newly saved database record
      loadHistory(1, '');
      setHistoryPage(1);
      setHistorySearch('');
    }
  }, [query, ragEndpoint, selectedModels, evaluate, loadHistory]);

  // Load history on mount or parameters change
  useEffect(() => {
    loadHistory(historyPage, historySearch);
  }, [historyPage, historySearch, loadHistory]);

  return (
    <div className="relative min-h-screen text-slate-100 flex flex-col font-sans">
      {/* Background canvas layers */}
      <div className="bg-canvas" />
      <div className="bg-grid" />

      {/* Floating neon blobs */}
      <div className="fixed top-1/4 left-1/4 w-96 h-96 rounded-full pointer-events-none z-0"
        style={{ background: 'radial-gradient(circle, rgba(37,99,235,0.06) 0%, transparent 70%)', filter: 'blur(50px)' }} />
      <div className="fixed bottom-1/4 right-1/4 w-80 h-80 rounded-full pointer-events-none z-0"
        style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.05) 0%, transparent 70%)', filter: 'blur(50px)' }} />

      {/* App Container */}
      <div className="relative z-10 flex flex-col min-h-screen">
        
        {/* ── Navigation Header ── */}
        <header className="sticky top-0 z-50 glass border-b border-blue-500/10 backdrop-blur-xl">
          <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-blue-400"
                style={{ background: 'linear-gradient(135deg, rgba(37,99,235,0.25), rgba(139,92,246,0.25))', border: '1px solid rgba(59,130,246,0.3)' }}>
                <BrainIcon />
              </div>
              <div>
                <h1 className="text-sm font-extrabold tracking-tight text-gradient-blue">
                  HalluciCheck
                </h1>
                <p className="text-[9px] text-slate-500 font-bold tracking-widest uppercase">Enterprise AI Evaluation</p>
              </div>
            </div>

            {/* Quick stats pills */}
            <div className="hidden lg:flex items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs text-emerald-400 font-semibold bg-emerald-500/10 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 pulse-dot" />
                System Online
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-blue-400 font-semibold bg-blue-500/10 border border-blue-500/20">
                <ZapIcon /> Parallel Engine Active
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-purple-400 font-semibold bg-purple-500/10 border border-purple-500/20">
                <ShieldIcon /> 10 Scoring Metrics
              </div>
            </div>

            {/* Navigation Tabs */}
            <nav className="flex items-center gap-4 sm:gap-6">
              {[
                { id: 'evaluate', label: 'Evaluation Console' },
                { id: 'history', label: `History${historyData.stats?.totalEvaluations > 0 ? ` (${historyData.stats.totalEvaluations})` : ''}` },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id === 'history') loadHistory(historyPage, historySearch);
                  }}
                  className={`tab-btn text-xs sm:text-sm pb-1 font-semibold ${activeTab === tab.id ? 'active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
        </header>

        {/* ── Main Application Section ── */}
        <main className="flex-1 max-w-screen-2xl w-full mx-auto flex flex-col md:flex-row relative">
          
          {activeTab === 'evaluate' ? (
            <>
              {/* Desktop view left sidebar */}
              <div className="hidden md:block w-[360px] lg:w-[380px] flex-shrink-0 border-r border-blue-500/10 p-6 overflow-y-auto"
                style={{ height: 'calc(100vh - 64px)' }}>
                <QueryInput
                  query={query}
                  ragEndpoint={ragEndpoint}
                  selectedModels={selectedModels}
                  onQueryChange={setQuery}
                  onRagEndpointChange={setRagEndpoint}
                  onSelectedModelsChange={setSelectedModels}
                  onEvaluate={handleEvaluate}
                  loading={loading}
                />
              </div>

              {/* Mobile query toggle float button */}
              <div className="md:hidden fixed bottom-6 right-6 z-40">
                <button
                  onClick={() => setShowQueryDrawer(!showQueryDrawer)}
                  className="btn-primary w-12 h-12 rounded-full shadow-lg flex items-center justify-center text-xl"
                >
                  {showQueryDrawer ? '✕' : '⚙️'}
                </button>
              </div>

              {/* Mobile overlay query slide-in drawer */}
              {showQueryDrawer && (
                <div className="md:hidden fixed inset-0 z-30 flex">
                  {/* Backdrop */}
                  <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md" onClick={() => setShowQueryDrawer(false)} />
                  {/* Drawer Content */}
                  <div className="relative w-80 max-w-xs bg-slate-900 border-r border-blue-500/10 p-5 overflow-y-auto flex flex-col gap-4 animate-slide-right">
                    <h3 className="font-extrabold text-sm text-slate-300 uppercase tracking-wider">Evaluation Setup</h3>
                    <QueryInput
                      query={query}
                      ragEndpoint={ragEndpoint}
                      selectedModels={selectedModels}
                      onQueryChange={setQuery}
                      onRagEndpointChange={setRagEndpoint}
                      onSelectedModelsChange={setSelectedModels}
                      onEvaluate={handleEvaluate}
                      loading={loading}
                    />
                  </div>
                </div>
              )}

              {/* Right panel: Evaluation results */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6" style={{ height: 'calc(100vh - 64px)' }}>
                {loading && <RealtimeProgressTimeline status={status} message={statusMessage} />}
                
                {error && !loading && (
                  <div className="rounded-2xl p-6 glass border border-red-500/30 bg-red-950/25 max-w-2xl mx-auto my-4 fade-up">
                    <div className="flex items-start gap-4">
                      <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400 font-bold text-lg">⚠️</div>
                      <div className="flex-1">
                        <h4 className="font-bold text-red-300">Pipeline Execution Interrupted</h4>
                        <p className="text-sm text-red-400/80 font-mono mt-1 leading-relaxed">{error}</p>
                      </div>
                    </div>
                    <button onClick={clearResult} className="mt-4 px-4 py-2 bg-red-500/20 border border-red-500/40 hover:bg-red-500/35 text-red-300 text-xs font-semibold rounded-lg transition-colors">
                      Reset Console
                    </button>
                  </div>
                )}

                {result && !loading && (
                  <div className="space-y-6 max-w-6xl mx-auto">
                    <EvaluationDashboard result={result} />
                    <InsightsPanel result={result} />
                  </div>
                )}

                {!result && !loading && !error && (
                  <div className="max-w-4xl mx-auto h-full flex items-center justify-center">
                    <EmptyStageInfo onSelectSample={(q, r) => {
                      setQuery(q);
                      setRagEndpoint(r);
                    }} />
                  </div>
                )}
              </div>
            </>
          ) : (
            // Database history panel
            <div className="flex-1 overflow-y-auto p-4 sm:p-6" style={{ height: 'calc(100vh - 64px)' }}>
              <HistoryPanel
                historyData={historyData}
                loading={historyLoading}
                currentPage={historyPage}
                onPageChange={setHistoryPage}
                search={historySearch}
                onSearchChange={setHistorySearch}
                onDelete={deleteHistoryItem}
                onExport={() => window.open(`${API_BASE}/api/v1/history/export`)}
              />
            </div>
          )}
        </main>

        {/* ── Sticky footer status ── */}
        <footer className="text-center py-4 text-[11px] text-slate-500 border-t border-blue-500/5 bg-slate-950/20">
          <span>HalluciCheck v3.0 • Premium AI Factual Grounding Engine • </span>
          <span className="text-blue-500 font-semibold">Socket.IO real-time pipelines</span>
        </footer>
      </div>
    </div>
  );
}

// Real-time WebSocket Progress Stepper
function RealtimeProgressTimeline({ status, message }) {
  const steps = [
    { id: 'fetching_context', label: 'RAG Fetching', desc: 'Acquiring source references' },
    { id: 'generating_responses', label: 'Generation', desc: 'Running model inferences' },
    { id: 'scoring_dimensions', label: 'Evaluation', desc: '10-dimensional factual analysis' },
    { id: 'saving_history', label: 'Archiving', desc: 'Persisting metrics' },
  ];

  const getStepIndex = (s) => {
    if (s === 'complete') return 4;
    return steps.findIndex(step => step.id === s);
  };

  const currentIndex = getStepIndex(status);

  return (
    <div className="glass rounded-2xl p-8 sm:p-12 max-w-xl mx-auto my-12 flex flex-col items-center justify-center gap-8 fade-up border border-blue-500/10">
      
      {/* Concentric rotating loaders */}
      <div className="relative w-24 h-24 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border-2 border-blue-500/10 border-t-blue-500 animate-spin" />
        <div className="absolute inset-2 rounded-full border border-purple-500/5 border-t-purple-500 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.4s' }} />
        <div className="w-14 h-14 rounded-full bg-slate-900 flex items-center justify-center text-blue-400">
          <BrainIcon />
        </div>
      </div>

      <div className="text-center space-y-2">
        <h3 className="text-base font-extrabold text-slate-200">Evaluating Responses</h3>
        <p className="text-xs text-blue-400 font-mono tracking-wide">{message || 'Processing live evaluation steps...'}</p>
      </div>

      {/* Steps checklist visualizer */}
      <div className="w-full space-y-4">
        {steps.map((step, idx) => {
          const isDone = idx < currentIndex;
          const isActive = idx === currentIndex;
          return (
            <div key={step.id} className="flex items-center gap-4 transition-all duration-300" style={{ opacity: isDone || isActive ? 1 : 0.35 }}>
              
              {/* Checkpoint bullet */}
              <div className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold transition-all"
                style={{
                  background: isDone ? 'rgba(16,185,129,0.15)' : isActive ? 'rgba(37,99,235,0.15)' : 'rgba(30,41,59,0.5)',
                  border: isDone ? '1px solid rgba(16,185,129,0.3)' : isActive ? '1px solid rgba(37,99,235,0.3)' : '1px solid rgba(255,255,255,0.05)',
                  color: isDone ? '#34d399' : isActive ? '#60a5fa' : '#64748b'
                }}>
                {isDone ? '✓' : idx + 1}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-xs font-extrabold text-slate-300">{step.label}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">{step.desc}</p>
              </div>

              {isActive && (
                <span className="text-[10px] font-semibold text-blue-400 pulse-dot">ACTIVE</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Beautiful initial loading / empty stage
function EmptyStageInfo({ onSelectSample }) {
  const samples = [
    {
      label: 'Capital of France',
      query: 'What is the capital of France and what famous landmarks are located there?',
      rag: 'https://raw.githubusercontent.com/run-llama/llama_index/main/docs/docs/examples/data/paul_graham/paul_graham_essay.txt' // dummy or simple text placeholder
    },
    {
      label: 'RAG grounding example',
      query: 'Who was Paul Graham and what was his early career?',
      rag: 'https://raw.githubusercontent.com/run-llama/llama_index/main/docs/docs/examples/data/paul_graham/paul_graham_essay.txt'
    }
  ];

  return (
    <div className="glass rounded-3xl p-8 sm:p-12 text-center max-w-2xl w-full border border-blue-500/10 fade-up">
      <div className="w-16 h-16 mx-auto mb-6 rounded-2xl flex items-center justify-center text-blue-400"
        style={{ background: 'linear-gradient(135deg, rgba(37,99,235,0.12), rgba(139,92,246,0.12))', border: '1px solid rgba(59,130,246,0.2)' }}>
        <BrainIcon />
      </div>

      <h2 className="text-xl font-extrabold text-slate-200 mb-2">Hallucination Verification Console</h2>
      <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed mb-8">
        Run real-time multi-LLM benchmark validations against specific contextual sources. Analyze grounding indexes, lexical overlap, and sentence-level correctness in seconds.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
        <div className="p-4 rounded-2xl bg-slate-950/40 border border-blue-500/5">
          <span className="text-lg">⚡</span>
          <h4 className="text-xs font-bold text-slate-300 mt-1.5">Parallel Processing</h4>
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Runs evaluations across Gemini, Groq, OpenRouter and others concurrently.</p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-950/40 border border-blue-500/5">
          <span className="text-lg">🔍</span>
          <h4 className="text-xs font-bold text-slate-300 mt-1.5">Sentence-Level Grounding</h4>
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Visualizes text alignment highlights to show exactly which parts are factual or fake.</p>
        </div>
      </div>

      <div className="divider my-8" />

      <div>
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3">Load Sample Evaluation</p>
        <div className="flex gap-2 justify-center flex-wrap">
          {samples.map((s, i) => (
            <button
              key={i}
              onClick={() => onSelectSample(s.query, s.rag)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-500/5 hover:bg-blue-500/15 border border-blue-500/10 text-blue-400 hover:text-blue-300 transition-all"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default App;
