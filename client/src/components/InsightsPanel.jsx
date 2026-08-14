import React, { useMemo } from 'react';

const TYPE_STYLES = {
  performance: { border: 'rgba(59,130,246,0.3)',  bg: 'rgba(37,99,235,0.08)',  text: '#93c5fd', dot: '#3b82f6' },
  warning:     { border: 'rgba(245,158,11,0.3)',  bg: 'rgba(245,158,11,0.08)', text: '#fcd34d', dot: '#f59e0b' },
  success:     { border: 'rgba(16,185,129,0.3)',  bg: 'rgba(16,185,129,0.08)', text: '#6ee7b7', dot: '#10b981' },
  danger:      { border: 'rgba(239,68,68,0.3)',   bg: 'rgba(239,68,68,0.08)',  text: '#fca5a5', dot: '#ef4444' },
};

const DIMENSIONS = [
  { key: 'faithfulness',       label: 'Faithfulness',       desc: 'Claim-to-context matching' },
  { key: 'contextPrecision',   label: 'Context Precision',  desc: 'Token overlap precision' },
  { key: 'entailment',         label: 'Entailment',         desc: 'NLI scoring' },
  { key: 'attribution',        label: 'Attribution',        desc: 'Claim grounding' },
  { key: 'claimVerification',  label: 'Claim Verification', desc: 'Factual validation' },
];

function InsightsPanel({ result }) {
  const insights = useMemo(() => {
    const evals = result.evaluations.filter(e => !e.error);
    if (!evals.length) return [];

    const best  = evals.reduce((a, b) => a.hallucination.score < b.hallucination.score ? a : b);
    const worst = evals.reduce((a, b) => a.hallucination.score > b.hallucination.score ? a : b);
    const avgH  = result.summary.averageHallucination || 0;
    const avgF  = evals.reduce((s, e) => s + e.dimensions.faithfulness, 0) / evals.length;

    const list = [
      {
        type: 'performance', icon: '🏆',
        title: 'Best Performer',
        description: `${best.model} achieved the lowest hallucination rate (${(best.hallucination.score * 100).toFixed(1)}%), demonstrating strong grounding in the provided context.`,
      },
      {
        type: 'warning', icon: '⚠️',
        title: 'Highest Risk Model',
        description: `${worst.model} shows a ${(worst.hallucination.score * 100).toFixed(1)}% hallucination rate. Apply additional validation before deploying this model's outputs.`,
      },
    ];

    if (avgH < 0.33) list.push({ type: 'success', icon: '✅', title: 'Overall Reliable', description: 'Ensemble average hallucination is under 33%. Models are generally faithful to context.' });
    else if (avgH > 0.67) list.push({ type: 'danger', icon: '🔴', title: 'Context Mismatch Detected', description: 'High average hallucination suggests models struggle with the given context. Provide clearer, more structured information.' });

    if (avgF > 0.8) list.push({ type: 'success', icon: '🎯', title: 'Strong Claim Support', description: `Over 80% of claims are supported by context (avg faithfulness ${(avgF * 100).toFixed(1)}%). Models demonstrate good attribution and grounding.` });

    if (evals.length > 1) {
      const spread = worst.hallucination.score - best.hallucination.score;
      if (spread > 0.3) list.push({ type: 'warning', icon: '📊', title: 'High Model Variance', description: `${(spread * 100).toFixed(1)}% spread between best and worst model. Consider model selection carefully for production use.` });
    }

    return list;
  }, [result]);

  const evals = result.evaluations.filter(e => !e.error);
  const firstEval = evals[0];

  return (
    <div className="space-y-5 fade-up fade-up-d4">
      {/* Insights cards */}
      <div className="glass rounded-2xl p-6">
        <h3 className="text-sm font-bold text-slate-200 mb-5 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          AI-Generated Insights
        </h3>
        {insights.length === 0 ? (
          <p className="text-sm text-slate-500">No insights generated.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {insights.map((ins, i) => {
              const s = TYPE_STYLES[ins.type];
              return (
                <div key={i} className="rounded-xl p-4 flex gap-3"
                  style={{ background: s.bg, border: `1px solid ${s.border}` }}>
                  <span className="text-xl flex-shrink-0 mt-0.5">{ins.icon}</span>
                  <div>
                    <p className="text-sm font-semibold mb-1" style={{ color: s.text }}>{ins.title}</p>
                    <p className="text-xs leading-relaxed" style={{ color: s.text, opacity: 0.75 }}>{ins.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dimension breakdown table */}
      {firstEval && (
        <div className="glass rounded-2xl p-6">
          <h3 className="text-sm font-bold text-slate-200 mb-5 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
            Dimension Breakdown — {firstEval.model}
          </h3>
          <div className="space-y-4">
            {DIMENSIONS.map(dim => {
              const val = firstEval.dimensions[dim.key] ?? 0;
              const pct = Math.round(val * 100);
              const color = pct > 66 ? '#10b981' : pct > 33 ? '#f59e0b' : '#ef4444';
              return (
                <div key={dim.key}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div>
                      <span className="text-xs font-semibold text-slate-300">{dim.label}</span>
                      <span className="text-[10px] text-slate-600 ml-2">{dim.desc}</span>
                    </div>
                    <span className="text-xs font-bold mono" style={{ color }}>{pct}%</span>
                  </div>
                  <div className="metric-bar-track">
                    <div className="metric-bar-fill" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}aa, ${color})` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Methodology */}
      <div className="glass rounded-2xl p-6">
        <h3 className="text-sm font-bold text-slate-200 mb-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-purple-400" />
          Evaluation Methodology
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            '①  Faithfulness — claim extraction & context matching',
            '②  Context Precision & Recall — token overlap',
            '③  Claim Verification — factual statement validation',
            '④  LLM-as-a-Judge — meta evaluation heuristics',
            '⑤  Entailment — NLI contradiction detection',
            '⑥  Self-Consistency — Jaccard semantic variance',
            '⑦  Semantic Similarity — cosine embedding match',
            '⑧  Factual Accuracy — ground truth comparison',
            '⑨  Token Confidence — probabilistic claim scoring',
            '⑩  Attribution — claim grounding in source context',
          ].map((m, i) => (
            <div key={i} className="text-xs text-slate-500 flex items-start gap-2 py-1.5 px-3 rounded-lg"
              style={{ background: 'rgba(10,18,35,0.5)' }}>
              {m}
            </div>
          ))}
        </div>
        <div className="divider mt-4" />
        <div className="mt-4 p-3 rounded-xl mono text-xs text-slate-500 leading-relaxed"
          style={{ background: 'rgba(8,15,30,0.6)', border: '1px solid rgba(37,99,235,0.1)' }}>
          <span className="text-blue-400">Composite Score</span> = AVG(1−Faithfulness, 1−Precision, LLM-Judge, 1−Entailment, 1−Attribution)<br/>
          <span className="text-emerald-400">0–33%</span> Low · <span className="text-amber-400">33–67%</span> Medium · <span className="text-red-400">67–100%</span> High
        </div>
      </div>
    </div>
  );
}

export default InsightsPanel;
