import fetch from 'node-fetch';
import { LLM_CONFIG } from '../config/llmConfig.js';

// Placeholder sentinel values — skip these providers
const PLACEHOLDER_PREFIXES = ['your_', 'sk-xxx', 'placeholder', 'add_your'];

function isRealKey(key) {
  if (!key || key.trim() === '') return false;
  const lower = key.toLowerCase().trim();
  return !PLACEHOLDER_PREFIXES.some(p => lower.startsWith(p));
}

// Fetch with AbortController timeout (node-fetch v3 compatible)
async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

class LLMService {
  constructor() {
    this.providers = {};
    this.initializeProviders();
  }

  initializeProviders() {
    Object.entries(LLM_CONFIG).forEach(([key, config]) => {
      this.providers[key] = config;
    });
  }

  // ─── Gemini ────────────────────────────────────────────────────────────────
  async callGemini(query, context) {
    const config = this.providers.gemini;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!isRealKey(apiKey)) throw new Error('GEMINI_API_KEY not configured');

    const prompt = context
      ? `Context:\n${context}\n\nQuestion: ${query}\n\nAnswer based only on the context above:`
      : `Question: ${query}\n\nAnswer:`;

    // Free models to try in order to bypass rate limits
    const GEMINI_MODELS = [
      'gemini-2.5-flash',
      'gemini-2.0-flash',
      'gemini-1.5-flash',
      'gemini-1.5-pro'
    ];

    let lastError;
    for (const modelId of GEMINI_MODELS) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`;
        const res = await fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { maxOutputTokens: 1024, temperature: 0.7 },
            }),
          },
          config.timeout
        );

        if (res.status === 429) {
          const err = await res.json().catch(() => ({}));
          const msg = err.error?.message || res.statusText;
          const retryMatch = msg.match(/retry in ([\d.]+)s/i);
          const retryIn = retryMatch ? `Retry in ${Math.ceil(parseFloat(retryMatch[1]))}s.` : '';
          
          console.warn(`[Gemini] ${modelId} rate-limited, trying next model...`);
          lastError = new Error(`Gemini rate limited (429). ${retryIn}`);
          continue;
        }

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg = err.error?.message || res.statusText;
          console.warn(`[Gemini] ${modelId} failed (${res.status}): ${msg}`);
          lastError = new Error(`Gemini API error ${res.status}: ${msg}`);
          continue;
        }

        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          lastError = new Error('Gemini returned empty response');
          continue;
        }

        console.info(`[Gemini] Success with model: ${modelId}`);
        return {
          model: `Gemini (${modelId})`,
          response: text,
          tokens: {
            input: data.usageMetadata?.promptTokenCount || prompt.split(' ').length,
            output: data.usageMetadata?.candidatesTokenCount || text.split(' ').length,
          },
        };
      } catch (err) {
        console.warn(`[Gemini] ${modelId} threw: ${err.message}`);
        lastError = err;
      }
    }

    throw lastError || new Error('Gemini: all models failed or rate-limited');
  }

  // ─── Groq ──────────────────────────────────────────────────────────────────
  async callGroq(query, context) {
    const config = this.providers.groq;
    const apiKey = process.env.GROQ_API_KEY;
    if (!isRealKey(apiKey)) throw new Error('GROQ_API_KEY not configured');

    const messages = context
      ? [
          { role: 'system', content: `You are a helpful assistant. Answer questions using only the provided context.\n\nContext:\n${context}` },
          { role: 'user', content: query },
        ]
      : [{ role: 'user', content: query }];

    const res = await fetchWithTimeout(
      config.endpoint,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          temperature: 0.7,
          max_tokens: 1024,
        }),
      },
      config.timeout
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`Groq API error ${res.status}: ${err.error?.message || res.statusText}`);
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('Groq returned empty response');

    return {
      model: 'Groq',
      response: text,
      tokens: {
        input: data.usage?.prompt_tokens || 0,
        output: data.usage?.completion_tokens || 0,
      },
    };
  }

  // ─── OpenRouter ────────────────────────────────────────────────────────────
  // Tries multiple free models in sequence — falls through on 429 rate limits
  async callOpenRouter(query, context) {
    const config = this.providers.openrouter;
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!isRealKey(apiKey)) throw new Error('OPENROUTER_API_KEY not configured');

    // Free models to try in order — if one is rate-limited, try next
    const FREE_MODELS = [
      'meta-llama/llama-3.3-70b-instruct:free',
      'meta-llama/llama-3.2-3b-instruct:free',
      'google/gemma-4-31b-it:free',
      'qwen/qwen3-coder:free',
      'openai/gpt-oss-20b:free',
    ];

    const messages = context
      ? [
          { role: 'system', content: `Answer using only this context:\n${context}` },
          { role: 'user', content: query },
        ]
      : [{ role: 'user', content: query }];

    let lastError;
    for (const modelId of FREE_MODELS) {
      try {
        const res = await fetchWithTimeout(
          config.endpoint,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'http://localhost:5173',
              'X-Title': 'HalluciCheck',
            },
            body: JSON.stringify({
              model: modelId,
              messages,
              temperature: 0.7,
              max_tokens: 1024,
            }),
          },
          config.timeout
        );

        if (res.status === 429) {
          console.warn(`[OpenRouter] ${modelId} rate-limited, trying next model...`);
          lastError = new Error(`OpenRouter: all free models rate-limited (429)`);
          continue;
        }

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg = err.error?.message || res.statusText;
          console.warn(`[OpenRouter] ${modelId} failed (${res.status}): ${msg}`);
          lastError = new Error(`OpenRouter API error ${res.status}: ${msg}`);
          continue;
        }

        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (!text) {
          console.warn(`[OpenRouter] ${modelId} returned empty response`);
          lastError = new Error('OpenRouter returned empty response');
          continue;
        }

        console.info(`[OpenRouter] Success with model: ${modelId}`);
        return {
          model: `OpenRouter (${modelId.split('/').pop().replace(':free', '')})`,
          response: text,
          tokens: {
            input: data.usage?.prompt_tokens || 0,
            output: data.usage?.completion_tokens || 0,
          },
        };
      } catch (err) {
        console.warn(`[OpenRouter] ${modelId} threw: ${err.message}`);
        lastError = err;
      }
    }

    throw lastError || new Error('OpenRouter: all models failed');
  }

  // ─── OpenAI ──────────────────────────────────────────────────────────────
  async callOpenAI(query, context) {
    const config = this.providers.openai;
    const apiKey = process.env.OPENAI_API_KEY;
    if (!isRealKey(apiKey)) throw new Error('OPENAI_API_KEY not configured');

    const messages = context
      ? [
          { role: 'system', content: `Answer using only this context:\n${context}` },
          { role: 'user', content: query },
        ]
      : [{ role: 'user', content: query }];

    const res = await fetchWithTimeout(
      config.endpoint,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          temperature: 0.7,
          max_tokens: 1024,
        }),
      },
      config.timeout
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`OpenAI API error ${res.status}: ${err.error?.message || res.statusText}`);
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('OpenAI returned empty response');

    return {
      model: 'OpenAI API',
      response: text,
      tokens: {
        input: data.usage?.prompt_tokens || 0,
        output: data.usage?.completion_tokens || 0,
      },
    };
  }

  // ─── HuggingFace ───────────────────────────────────────────────────────────
  async callHuggingface(query, context) {
    const config = this.providers.huggingface;
    const apiKey = process.env.HUGGINGFACE_API_KEY;
    if (!isRealKey(apiKey)) throw new Error('HUGGINGFACE_API_KEY not configured');

    const prompt = context
      ? `<s>[INST] Context:\n${context}\n\nQuestion: ${query} [/INST]`
      : `<s>[INST] ${query} [/INST]`;

    const res = await fetchWithTimeout(
      config.endpoint,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: prompt,
          parameters: { max_new_tokens: 512, temperature: 0.7, return_full_text: false },
        }),
      },
      config.timeout
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`HuggingFace API error ${res.status}: ${err.error || res.statusText}`);
    }

    const data = await res.json();
    const text = Array.isArray(data) ? data[0]?.generated_text : data?.generated_text;
    if (!text) throw new Error('HuggingFace returned empty response');

    return {
      model: 'Hugging Face',
      response: text,
      tokens: {
        input: prompt.split(' ').length,
        output: text.split(' ').length,
      },
    };
  }

  // ─── Retry wrapper ─────────────────────────────────────────────────────────
  async callLLMWithRetry(provider, query, context, retries = 2) {
    // Map provider key → method name
    const methodMap = {
      gemini:      'callGemini',
      groq:        'callGroq',
      openrouter:  'callOpenRouter',
      openai:      'callOpenAI',
      huggingface: 'callHuggingface',
    };

    const method = methodMap[provider];
    if (!method || typeof this[method] !== 'function') {
      throw new Error(`Unknown provider: ${provider}`);
    }

    let lastError;
    for (let i = 0; i < retries; i++) {
      try {
        return await this[method](query, context);
      } catch (error) {
        lastError = error;
        console.warn(`[${provider}] Attempt ${i + 1}/${retries} failed: ${error.message}`);
        if (i < retries - 1) {
          await new Promise(r => setTimeout(r, 1000 * (i + 1)));
        }
      }
    }
    throw lastError;
  }

  // ─── Call all (or selected) providers ──────────────────────────────────────
  async callAllProviders(query, context, selectedProviders = []) {
    // Determine which providers to call
    const toCall = (selectedProviders && selectedProviders.length > 0)
      ? selectedProviders.filter(p => this.providers[p])
      : Object.keys(this.providers);

    // Filter out providers with missing/placeholder keys
    const eligible = toCall.filter(provider => {
      const envKey = this.providers[provider]?.envKey;
      const key = process.env[envKey];
      const ok = isRealKey(key);
      if (!ok) console.info(`[${provider}] Skipping — ${envKey} not set or is a placeholder`);
      return ok;
    });

    if (eligible.length === 0) {
      console.warn('No providers with valid API keys found!');
    }

    const results = await Promise.allSettled(
      eligible.map(provider => this.callLLMWithRetry(provider, query, context, 2))
    );

    return results.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      } else {
        return {
          model: this.providers[eligible[index]]?.name || eligible[index],
          error: result.reason?.message || 'Unknown error',
          response: null,
        };
      }
    });
  }
}

export default new LLMService();
