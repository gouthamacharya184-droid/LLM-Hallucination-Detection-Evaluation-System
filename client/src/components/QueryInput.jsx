import React from 'react';

const MODELS = [
  { id: 'gemini',      name: 'Gemini',      provider: 'Google',      color: '#4285f4', icon: '🔵' },
  { id: 'groq',        name: 'Groq',         provider: 'Meta / Llama', color: '#f97316', icon: '⚡' },
  { id: 'openrouter',  name: 'OpenRouter',   provider: 'Multi-model',  color: '#8b5cf6', icon: '🌐' },
  { id: 'openai',      name: 'OpenAI API',   provider: 'OpenAI',       color: '#10a37f', icon: '🤖' },
  { id: 'huggingface', name: 'HuggingFace',  provider: 'HF Hub',       color: '#f59e0b', icon: '🤗' },
];

function QueryInput({ query, ragEndpoint, selectedModels, onQueryChange, onRagEndpointChange, onSelectedModelsChange, onEvaluate, loading }) {
  const toggle = (id) =>
    onSelectedModelsChange(prev =>
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    );

  const allSelected = selectedModels.length === MODELS.length;
  const toggleAll = () => onSelectedModelsChange(allSelected ? [] : MODELS.map(m => m.id));

  const ready = query.trim().length > 0 && !loading;
  const charPct = Math.min((query.length / 5000) * 100, 100);

  return (
    <div className="glass rounded-2xl p-6 flex flex-col gap-6 h-fit">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-base text-slate-100">Evaluation Setup</h2>
        <div className="text-xs text-slate-500 mono px-2 py-1 rounded-md"
          style={{ background: 'rgba(30,50,90,0.4)', border: '1px solid rgba(37,99,235,0.15)' }}>
          v2.0
        </div>
      </div>

      {/* Query textarea */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Query</label>
          <span className={`text-xs mono ${query.length > 4500 ? 'text-red-400' : 'text-slate-600'}`}>
            {query.length}/5000
          </span>
        </div>
        <textarea
          id="query-input"
          value={query}
          onChange={e => onQueryChange(e.target.value)}
          maxLength={5000}
          placeholder="What is the capital of France? Who invented the telephone?"
          rows={5}
          className="field w-full p-4 rounded-xl text-sm resize-none leading-relaxed"
        />
        {/* Char bar */}
        <div className="metric-bar-track mt-2">
          <div className="metric-bar-fill" style={{
            width: `${charPct}%`,
            background: charPct > 90 ? '#ef4444' : 'linear-gradient(90deg, #3b82f6, #8b5cf6)'
          }} />
        </div>
      </div>

      {/* RAG endpoint */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">RAG Endpoint</label>
          <span className="text-[10px] px-1.5 py-0.5 rounded text-slate-500" style={{ background: 'rgba(30,50,90,0.5)', border: '1px solid rgba(37,99,235,0.12)' }}>Optional</span>
        </div>
        <input
          id="rag-endpoint-input"
          type="url"
          value={ragEndpoint}
          onChange={e => onRagEndpointChange(e.target.value)}
          placeholder="https://your-rag.api/retrieve"
          className="field w-full px-4 py-3 rounded-xl text-sm"
        />
        <p className="text-[11px] text-slate-600 mt-2">Leave empty to evaluate without external context</p>
      </div>

      {/* Model selection */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">LLM Models</label>
          <button onClick={toggleAll} className="text-[11px] text-blue-400 hover:text-blue-300 transition-colors font-medium">
            {allSelected ? 'Deselect All' : 'Select All'}
          </button>
        </div>
        <div className="space-y-2">
          {MODELS.map(model => {
            const active = selectedModels.includes(model.id);
            return (
              <button
                key={model.id}
                id={`model-${model.id}`}
                onClick={() => toggle(model.id)}
                className={`model-chip w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left ${active ? 'active' : ''}`}
              >
                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-base flex-shrink-0"
                  style={{ background: `${model.color}18`, border: `1px solid ${model.color}30` }}>
                  {model.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-200">{model.name}</p>
                  <p className="text-[11px] text-slate-500">{model.provider}</p>
                </div>
                {/* Checkbox indicator */}
                <div className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0 transition-all"
                  style={{
                    background: active ? '#2563eb' : 'rgba(30,50,90,0.6)',
                    border: `1.5px solid ${active ? '#3b82f6' : 'rgba(37,99,235,0.25)'}`,
                    boxShadow: active ? '0 0 8px rgba(59,130,246,0.4)' : 'none'
                  }}>
                  {active && (
                    <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
                      <path d="M1.5 4.5L3.5 6.5L7.5 2.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  )}
                </div>
              </button>
            );
          })}
        </div>
        {selectedModels.length === 0 && (
          <p className="text-xs text-slate-600 mt-2">No models selected — all will run by default</p>
        )}
      </div>

      <div className="divider" />

      {/* Run button */}
      <button
        id="run-evaluation-btn"
        onClick={onEvaluate}
        disabled={!ready}
        className="btn-primary w-full py-3.5 rounded-xl text-sm flex items-center justify-center gap-2"
      >
        <span>
          {loading ? (
            <span className="flex items-center gap-2">
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full inline-block" style={{ animation: 'spin 0.8s linear infinite' }} />
              Evaluating…
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              Run Evaluation
            </span>
          )}
        </span>
      </button>
    </div>
  );
}

export default QueryInput;
