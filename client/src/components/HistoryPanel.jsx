import React, { useState } from 'react';

function verdictClass(score) {
  if (score < 0.33) return 'verdict-low';
  if (score < 0.67) return 'verdict-medium';
  return 'verdict-high';
}

function scoreColor(score) {
  if (score < 0.33) return '#10b981';
  if (score < 0.67) return '#f59e0b';
  return '#ef4444';
}

function HistoryPanel({ historyData, loading, currentPage, onPageChange, search, onSearchChange, onDelete, onExport }) {
  const items = historyData.history || [];
  const pagination = historyData.pagination || { totalPages: 1, totalItems: 0 };
  const stats = historyData.stats || { totalEvaluations: 0, averageHallucination: 0, lowRiskRuns: 0 };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
  };

  return (
    <div className="space-y-6 fade-up max-w-5xl mx-auto">
      
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-blue-500/10 pb-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-100 uppercase tracking-wider">Factual Grounding History</h2>
          <p className="text-xs text-slate-500 mt-1">Archived evaluations in server repository</p>
        </div>
        
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {/* Search form */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:flex-initial">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            <input
              type="text"
              placeholder="Search evaluation queries..."
              value={search}
              onChange={e => {
                onSearchChange(e.target.value);
                onPageChange(1); // Reset to page 1 on search
              }}
              className="field pl-9 pr-4 py-2 rounded-xl text-xs w-full sm:w-56"
            />
          </form>

          {/* Export Button */}
          <button
            onClick={onExport}
            className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 flex-shrink-0"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Export DB
          </button>
        </div>
      </div>

      {/* Aggregate Stats Dashboard Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total Runs Saved', value: stats.totalEvaluations, color: '#3b82f6' },
          { label: 'Ensemble Avg Hallucination', value: `${(stats.averageHallucination * 100).toFixed(1)}%`, color: scoreColor(stats.averageHallucination) },
          { label: 'Low Risk Evaluations', value: stats.lowRiskRuns, color: '#10b981' }
        ].map((s, i) => (
          <div key={i} className="glass rounded-xl p-4 border border-blue-500/10">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">{s.label}</p>
            <p className="text-xl font-extrabold mono" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* List items or loading indicator */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-blue-500/10 border-t-blue-500 animate-spin" />
          <p className="text-xs text-slate-500 font-mono">Querying history database...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="glass rounded-2xl p-16 text-center max-w-md mx-auto border border-blue-500/10">
          <div className="text-4xl mb-4">📂</div>
          <h3 className="text-sm font-bold text-slate-300">No Evaluation History Found</h3>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            {search ? 'No saved items match your active search filters.' : 'Run your initial hallucination evaluations to record reports.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <HistoryItem key={item.id || idx} item={item} onDelete={onDelete} />
          ))}

          {/* Pagination Controls */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-blue-500/10 pt-4 mt-6">
              <button
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-blue-500/10 disabled:opacity-40 hover:border-blue-500/30 transition-all"
              >
                Previous
              </button>
              
              <span className="text-xs font-semibold text-slate-400">
                Page <span className="text-slate-200">{currentPage}</span> of <span className="text-slate-200">{pagination.totalPages}</span>
              </span>

              <button
                disabled={currentPage >= pagination.totalPages}
                onClick={() => onPageChange(currentPage + 1)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-blue-500/10 disabled:opacity-40 hover:border-blue-500/30 transition-all"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HistoryItem({ item, onDelete }) {
  const [open, setOpen] = useState(false);
  const ts = new Date(item.timestamp);
  const score = item.summary?.averageHallucination || 0;
  const color = scoreColor(score);

  const handleDeleteClick = (e) => {
    e.stopPropagation(); // Stop accordion dropdown trigger
    onDelete(item.id);
  };

  return (
    <div className="glass rounded-xl overflow-hidden border border-blue-500/5 card-hover cursor-pointer" onClick={() => setOpen(o => !o)}>
      <div className="p-4 flex items-center justify-between gap-4">
        
        {/* Left: score bubble & query snippet */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 text-xs font-extrabold mono"
            style={{ background: `${color}12`, border: `1px solid ${color}30`, color }}>
            {Math.round(score * 100)}%
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-200 line-clamp-1 pr-4">{item.query}</p>
            <div className="flex items-center gap-3 mt-1.5 flex-wrap">
              <span className="text-[10px] text-slate-500">{ts.toLocaleDateString()} · {ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${verdictClass(score)}`}>
                {score < 0.33 ? 'Low Risk' : score < 0.67 ? 'Medium Risk' : 'High Risk'}
              </span>
              {item.summary?.bestModel && (
                <span className="text-[10px] text-slate-500">Best: <span className="text-slate-300 font-semibold">{item.summary.bestModel}</span></span>
              )}
            </div>
          </div>
        </div>

        {/* Right Actions & Expand indicator */}
        <div className="flex items-center gap-3.5 flex-shrink-0">
          <span className="hidden sm:inline text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            {item.summary?.successfulModels}/{item.summary?.totalModels} LLMs
          </span>

          {/* Delete Button */}
          <button
            onClick={handleDeleteClick}
            className="w-7 h-7 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 hover:border-red-500/40 flex items-center justify-center text-red-400 hover:text-red-300 transition-colors"
            title="Delete this run"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>
            </svg>
          </button>

          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="2.5"
            className="transition-transform duration-300" style={{ transform: open ? 'rotate(180deg)' : 'none' }}>
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </div>
      </div>

      {/* Accordion dropdown body */}
      {open && item.evaluations && (
        <div className="px-5 pb-5 space-y-2.5 border-t border-blue-500/10 bg-slate-950/20 pt-4">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Evaluation model indexes:</p>
          {item.evaluations.map((ev, i) => {
            if (ev.error) {
              return (
                <div key={i} className="flex items-center justify-between px-3 py-2 rounded-lg bg-red-950/5 border border-red-500/5">
                  <span className="text-[11px] text-red-400 font-semibold">{ev.model}</span>
                  <span className="text-[10px] text-red-400 font-mono">Inference failed</span>
                </div>
              );
            }
            const evScore = ev.hallucination?.score || 0;
            const c = scoreColor(evScore);
            return (
              <div key={i} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900 border border-blue-500/5">
                <span className="text-[11px] text-slate-400 font-semibold">{ev.model}</span>
                <div className="flex items-center gap-3">
                  <div className="w-20 sm:w-24 h-1.5 rounded-full bg-slate-950">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${evScore * 100}%`, background: c }} />
                  </div>
                  <span className="text-[11px] font-extrabold mono" style={{ color: c }}>{(evScore * 100).toFixed(0)}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default HistoryPanel;
