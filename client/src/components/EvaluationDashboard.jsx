import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, Cell
} from 'recharts';

/* ─── Helpers ─── */
function scoreColor(s) {
  if (s < 0.33) return '#10b981'; // Green (Low Hallucination / Grounded)
  if (s < 0.67) return '#f59e0b'; // Amber (Medium Hallucination)
  return '#ef4444'; // Red (High Hallucination)
}

function verdictClass(s) {
  if (s < 0.33) return 'verdict-low';
  if (s < 0.67) return 'verdict-medium';
  return 'verdict-high';
}

function computeCost(tokens, modelName) {
  if (!tokens) return '$0.0000';
  const name = modelName.toLowerCase();
  let inputRate = 0.15 / 1000000;  // per token
  let outputRate = 0.60 / 1000000;
  
  if (name.includes('gemini')) {
    inputRate = 0.075 / 1000000;
    outputRate = 0.30 / 1000000;
  } else if (name.includes('groq') || name.includes('llama')) {
    inputRate = 0.05 / 1000000;
    outputRate = 0.10 / 1000000;
  } else if (name.includes('openai') || name.includes('gpt')) {
    inputRate = 0.150 / 1000000;
    outputRate = 0.600 / 1000000;
  }
  
  const cost = (tokens.input * inputRate) + (tokens.output * outputRate);
  return `$${cost.toFixed(5)}`;
}

/* ─── Animated Counter ─── */
function AnimatedNumber({ value, decimals = 1 }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const target = parseFloat(value);
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min((now - start) / 800, 1);
      setDisplay(((1 - Math.pow(1 - t, 3)) * target).toFixed(decimals));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [value, decimals]);
  return <>{display}</>;
}

/* ─── Score Radial Ring ─── */
function ScoreRing({ score, size = 80 }) {
  const pct = Math.round(score * 100);
  const color = scoreColor(score);
  return (
    <div className="score-ring flex-shrink-0"
      style={{ '--p': pct, '--ring-color': color, width: size, height: size }}>
      <span className="relative z-10 text-xs font-extrabold mono" style={{ color }}>{pct}%</span>
    </div>
  );
}

/* ─── Metric progress bars ─── */
function MetricBar({ label, value }) {
  const pct = Math.round(value * 100);
  // High metric score is good (e.g. faithfulness, precision)
  const color = value >= 0.67 ? '#10b981' : value >= 0.33 ? '#f59e0b' : '#ef4444';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px]">
        <span className="text-slate-400 font-semibold">{label}</span>
        <span className="mono font-extrabold" style={{ color }}>{pct}%</span>
      </div>
      <div className="metric-bar-track">
        <div className="metric-bar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

/* ─── Custom Chart Tooltip ─── */
const ChartTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl px-3 py-2 text-xs glass border border-blue-500/20 backdrop-blur-md">
      <p className="font-extrabold text-slate-200 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="mono mt-0.5" style={{ color: p.color }}>
          {p.name}: {parseFloat(p.value).toFixed(1)}%
        </p>
      ))}
    </div>
  );
};

/* ═══════════════════════════════════════════════════
   DETAILED GROUNDING VISUALIZER (Interactive highlights)
   ════════════════════════════════════════════════════ */
function SentenceGroundingDetail({ evaluation }) {
  const [selectedIdx, setSelectedIdx] = useState(null);
  const sentences = evaluation.groundedSentences || [];

  const handleSentenceClick = (idx) => {
    setSelectedIdx(selectedIdx === idx ? null : idx);
  };

  const selectedSentenceObj = selectedIdx !== null ? sentences[selectedIdx] : null;

  return (
    <div className="glass rounded-2xl overflow-hidden border border-blue-500/10 bg-slate-950/20 my-4 fade-up">
      {/* Visualizer Header */}
      <div className="flex items-center gap-2.5 px-5 py-4 border-b border-blue-500/10">
        <div className="w-5 h-5 rounded bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-xs">🔍</div>
        <h4 className="text-xs font-bold text-slate-200 uppercase tracking-widest">
          Interactive Grounding Inspector — {evaluation.model}
        </h4>
        <span className="ml-auto text-[10px] text-slate-500 font-medium">Click sentences to verify RAG sources</span>
      </div>

      <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Interactive Highlight Response */}
        <div className="space-y-4">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Model Response Highlight Map</p>
          <div className="rounded-xl p-4 bg-slate-900/60 border border-blue-500/5 leading-relaxed text-sm text-slate-200 select-text">
            {sentences.length === 0 ? (
              <p className="text-slate-400 italic">No sentence segment map calculated. Ensure query is run with context.</p>
            ) : (
              sentences.map((obj, i) => {
                let bgClass = '';
                let hoverClass = 'hover:bg-slate-800 hover:text-white';
                let style = {};

                if (obj.verdict === 'supported') {
                  bgClass = 'bg-emerald-500/10 text-emerald-300 border-b border-emerald-500/30';
                } else if (obj.verdict === 'neutral') {
                  bgClass = 'bg-amber-500/10 text-amber-300 border-b border-amber-500/30';
                } else {
                  bgClass = 'bg-red-500/10 text-red-400 border-b border-red-500/30';
                }

                const isCurrent = selectedIdx === i;
                if (isCurrent) {
                  style = {
                    boxShadow: '0 0 0 2px #2563eb, 0 4px 12px rgba(37,99,235,0.2)',
                    fontWeight: 'bold',
                    position: 'relative',
                    zIndex: 10
                  };
                }

                return (
                  <span
                    key={i}
                    onClick={() => handleSentenceClick(i)}
                    className={`inline-block mr-1.5 px-1 rounded-sm cursor-pointer transition-all ${bgClass} ${hoverClass}`}
                    style={style}
                  >
                    {obj.sentence}.
                  </span>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Grounding alignment inspection card */}
        <div className="flex flex-col justify-start">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Grounding Inspector Card</p>
          
          {selectedSentenceObj ? (
            <div className="rounded-xl p-4 bg-slate-900 border border-blue-500/10 space-y-4 fade-up">
              {/* Verdict Indicator */}
              <div className="flex items-center justify-between border-b border-blue-500/5 pb-2">
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${verdictClass(selectedSentenceObj.score)}`}>
                  {selectedSentenceObj.verdict}
                </span>
                <span className="text-xs text-slate-400 font-semibold">
                  Grounding Match: <span className="text-blue-400 font-mono font-bold">{Math.round((1 - selectedSentenceObj.score) * 100)}%</span>
                </span>
              </div>

              {/* Selected Sentence */}
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Claims Statement</p>
                <p className="text-xs text-slate-200 mt-1 italic leading-relaxed">"{selectedSentenceObj.sentence}."</p>
              </div>

              {/* RAG Context Alignment */}
              <div className="p-3.5 rounded-lg bg-slate-950 border border-blue-500/5">
                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                  RAG Grounding Reference Source
                </p>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed font-sans">
                  {selectedSentenceObj.contextMatch}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 rounded-xl p-6 bg-slate-900/20 border border-dashed border-blue-500/10 flex flex-col items-center justify-center text-center">
              <span className="text-2xl mb-2">🎯</span>
              <p className="text-xs text-slate-400 font-semibold">Select a sentence to open the Factual Alignment Details</p>
              <p className="text-[10px] text-slate-500 mt-1">Highlights map: Green = Verified · Yellow = Partial / Weak · Red = Unsupported</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODEL CARD DETAIL (Collapsed summary + grounding link)
   ════════════════════════════════════════════════════ */
function ModelResponseCard({ evaluation, index, isSelected, onSelect }) {
  if (evaluation.error) {
    return (
      <div className="rounded-2xl border border-red-500/20 bg-red-950/10 overflow-hidden fade-up" style={{ animationDelay: `${index * 0.05}s` }}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-red-500/10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 text-sm">✕</div>
            <div>
              <p className="text-sm font-bold text-slate-200">{evaluation.model}</p>
              <p className="text-[10px] text-red-400 font-semibold">Inference failed</p>
            </div>
          </div>
        </div>
        <div className="px-5 py-4 text-xs text-red-400/80 font-mono">{evaluation.error}</div>
      </div>
    );
  }

  const score = evaluation.hallucination.score;
  const dims = evaluation.dimensions;

  return (
    <div className="rounded-2xl border border-blue-500/10 bg-slate-900/40 overflow-hidden card-hover fade-up" style={{ animationDelay: `${index * 0.05}s` }}>
      
      {/* Summary Row */}
      <div className="p-5 flex flex-col md:flex-row md:items-center gap-5 justify-between">
        
        {/* Model info */}
        <div className="flex items-start gap-4">
          <ScoreRing score={score} size={64} />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-extrabold text-white">{evaluation.model}</p>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold tracking-wide ${verdictClass(score)}`}>
                {evaluation.hallucination.verdict}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              {evaluation.tokens ? `${evaluation.tokens.input} prompt / ${evaluation.tokens.output} response tokens` : 'Parallel response metrics'}
            </p>
          </div>
        </div>

        {/* 4 basic metrics */}
        <div className="flex-1 max-w-lg grid grid-cols-2 gap-x-6 gap-y-2">
          <MetricBar label="Faithfulness" value={dims.faithfulness} />
          <MetricBar label="Context Precision" value={dims.contextPrecision} />
          <MetricBar label="Entailment (NLI)" value={dims.entailment} />
          <MetricBar label="Attribution" value={dims.attribution} />
        </div>

        {/* Highlight inspection triggers */}
        <button
          onClick={onSelect}
          className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
            isSelected 
              ? 'bg-blue-500/20 border-blue-500 text-blue-300' 
              : 'bg-slate-950/60 border-blue-500/10 hover:border-blue-500/40 text-slate-400 hover:text-slate-200'
          }`}
        >
          {isSelected ? 'Close Alignment' : 'Grounding Inspector'}
        </button>
      </div>

      {/* Grounding inspector inline drawer */}
      {isSelected && (
        <div className="border-t border-blue-500/10">
          <SentenceGroundingDetail evaluation={evaluation} />
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MAIN DASHBOARD WRAPPER
   ════════════════════════════════════════════════════ */
function EvaluationDashboard({ result }) {
  const [activeInspectorIndex, setActiveInspectorIndex] = useState(0); // Default open first model grounding alignment
  const evals = useMemo(() => result.evaluations.filter(e => !e.error), [result]);
  const avgHallu = result.summary.averageHallucination || 0;

  const chartData = useMemo(() =>
    evals.map(e => ({
      name: e.model.length > 15 ? e.model.substring(0, 14) + '…' : e.model,
      'Hallucination %': +(e.hallucination.score * 100).toFixed(1),
      'Faithfulness %':  +(e.dimensions.faithfulness * 100).toFixed(1),
    })), [evals]);

  const radarData = useMemo(() => {
    if (!evals.length) return [];
    // Compute average of dimensions across all successful models
    const keys = ['faithfulness', 'contextPrecision', 'entailment', 'attribution', 'claimVerification'];
    const labels = {
      faithfulness: 'Faithfulness',
      contextPrecision: 'Precision',
      entailment: 'Entailment (NLI)',
      attribution: 'Attribution',
      claimVerification: 'Claim Verif.'
    };
    
    return keys.map(k => {
      let sum = 0;
      evals.forEach(e => {
        sum += (e.dimensions?.[k] || 0);
      });
      return {
        m: labels[k],
        v: +((sum / evals.length) * 100).toFixed(0)
      };
    });
  }, [evals]);

  return (
    <div className="space-y-6">
      
      {/* ── Model side-by-side comparison matrix table ── */}
      <div className="glass rounded-2xl p-5 border border-blue-500/10 overflow-hidden fade-up">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Model Comparison Matrix</h3>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-blue-500/10 text-slate-500 font-semibold">
                <th className="py-2.5 px-3">LLM Model</th>
                <th className="py-2.5 px-3 text-center">Composite Score</th>
                <th className="py-2.5 px-3 text-center">Grounding Accuracy</th>
                <th className="py-2.5 px-3 text-center">Response Latency</th>
                <th className="py-2.5 px-3 text-center">Token Consumption</th>
                <th className="py-2.5 px-3 text-center">Calculated cost</th>
                <th className="py-2.5 px-3 text-right">Grounding Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-500/5">
              {result.evaluations.map((ev, i) => {
                if (ev.error) {
                  return (
                    <tr key={i} className="text-red-400/80 bg-red-950/5">
                      <td className="py-3 px-3 font-bold">{ev.model}</td>
                      <td className="py-3 px-3 text-center font-mono">—</td>
                      <td className="py-3 px-3 text-center font-mono">—</td>
                      <td className="py-3 px-3 text-center font-mono">—</td>
                      <td className="py-3 px-3 text-center font-mono">—</td>
                      <td className="py-3 px-3 text-center font-mono">—</td>
                      <td className="py-3 px-3 text-right font-semibold">Inference Error</td>
                    </tr>
                  );
                }

                const score = ev.hallucination.score;
                const accuracy = 1 - score;
                return (
                  <tr key={i} className="hover:bg-blue-500/5 transition-colors font-sans text-slate-300">
                    <td className="py-3 px-3 font-extrabold text-white">{ev.model}</td>
                    <td className="py-3 px-3 text-center font-mono font-bold" style={{ color: scoreColor(score) }}>
                      {(score * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-emerald-400">
                      {(accuracy * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-400">
                      {result.executionTime ? `${(result.executionTime / 1000).toFixed(2)}s` : 'N/A'}
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-400">
                      {ev.tokens ? `${ev.tokens.input}↑ / ${ev.tokens.output}↓` : 'N/A'}
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-400">
                      {computeCost(ev.tokens, ev.model)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${verdictClass(score)}`}>
                        {ev.hallucination.verdict}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Summary statistics KPI Row ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 fade-up">
        <div className="glass rounded-2xl p-5 border border-blue-500/10 card-hover">
          <div className="flex items-center justify-between mb-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
            <span>Grounding Winner</span>
            <span>🏆</span>
          </div>
          <p className="text-lg font-extrabold text-amber-400 truncate">{result.summary.bestModel || 'N/A'}</p>
          <p className="text-[10px] text-slate-500 mt-1">Achieved the lowest hallucination score in this run</p>
        </div>

        <div className="glass rounded-2xl p-5 border border-blue-500/10 card-hover">
          <div className="flex items-center justify-between mb-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
            <span>Ensemble Average Hallucination</span>
            <span>📊</span>
          </div>
          <p className="text-2xl font-extrabold mono" style={{ color: scoreColor(avgHallu) }}>
            <AnimatedNumber value={(avgHallu * 100).toFixed(1)} />%
          </p>
          <p className="text-[10px] text-slate-500 mt-1">Average alignment rating across all tested LLMs</p>
        </div>

        <div className="glass rounded-2xl p-5 border border-blue-500/10 card-hover">
          <div className="flex items-center justify-between mb-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
            <span>Pipeline Benchmark Metrics</span>
            <span>⚡</span>
          </div>
          <p className="text-2xl font-extrabold text-blue-400 font-mono">
            {result.executionTime ? `${(result.executionTime / 1000).toFixed(1)}s` : 'Parallel'}
          </p>
          <p className="text-[10px] text-slate-500 mt-1">
            Checked {result.summary.successfulModels} / {result.summary.totalModels} models
          </p>
        </div>
      </div>

      {/* ── Detailed highlighting inspection breakdown list ── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span className="font-bold uppercase tracking-wider text-slate-400">Response Highlights &amp; Grounding Details</span>
          <span className="mono">Generated {new Date(result.timestamp).toLocaleTimeString()}</span>
        </div>
        
        {result.evaluations.map((ev, i) => (
          <ModelResponseCard
            key={i}
            evaluation={ev}
            index={i}
            isSelected={activeInspectorIndex === i}
            onSelect={() => setActiveInspectorIndex(activeInspectorIndex === i ? null : i)}
          />
        ))}
      </div>

      {/* ── Charts section ── */}
      {chartData.length >= 1 && (
        <div className={`grid gap-5 ${chartData.length > 1 ? 'grid-cols-1 lg:grid-cols-[1fr_300px]' : 'grid-cols-1'}`}>
          {/* Bar comparison chart */}
          <div className="glass rounded-2xl p-6 border border-blue-500/10 fade-up">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              Dimension Comparison Charts
            </h4>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={chartData} barGap={4} barCategoryGap="24%">
                <CartesianGrid stroke="rgba(37,99,235,0.05)" vertical={false} />
                <XAxis dataKey="name" stroke="#475569" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis stroke="#475569" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="Hallucination %" radius={[4, 4, 0, 0]}>
                  {chartData.map((d, i) => (
                    <Cell key={i} fill={scoreColor(d['Hallucination %'] / 100)} />
                  ))}
                </Bar>
                <Bar dataKey="Faithfulness %" fill="#3b82f6" radius={[4, 4, 0, 0]} opacity={0.8} />
              </BarChart>
            </ResponsiveContainer>
            <div className="flex items-center gap-6 mt-4 justify-center">
              {[['Hallucination Score', '#ef4444'], ['Faithfulness overlap', '#3b82f6']].map(([label, color]) => (
                <div key={label} className="flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
                  <div className="w-3 h-2 rounded-sm" style={{ background: color }} />
                  {label}
                </div>
              ))}
            </div>
          </div>

          {/* Radar details chart */}
          {radarData.length > 0 && (
            <div className="glass rounded-2xl p-5 border border-blue-500/10 fade-up">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                Aggregated Radar Profile
              </h4>
              <ResponsiveContainer width="100%" height={220}>
                <RadarChart data={radarData} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
                  <PolarGrid stroke="rgba(37,99,235,0.1)" />
                  <PolarAngleAxis dataKey="m" tick={{ fontSize: 8.5, fill: '#94a3b8', fontWeight: 'semibold' }} />
                  <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 8, fill: '#475569' }} tickCount={4} />
                  <Radar name="Run Profile" dataKey="v" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.15} strokeWidth={1.5} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default EvaluationDashboard;
