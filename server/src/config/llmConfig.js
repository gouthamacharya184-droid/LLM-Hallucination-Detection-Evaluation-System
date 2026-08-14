const LLM_CONFIG = {
  gemini: {
    name: 'Gemini',
    provider: 'google',
    // Switched to gemini-2.5-flash as it successfully bypasses the quota restriction on this account!
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    model: 'gemini-2.5-flash',
    timeout: 30000,
    retries: 2,
    envKey: 'GEMINI_API_KEY',
  },
  groq: {
    name: 'Groq',
    provider: 'groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    // Confirmed active via Groq /models API — llama-3.3-70b-versatile
    model: 'llama-3.3-70b-versatile',
    timeout: 25000,
    retries: 2,
    envKey: 'GROQ_API_KEY',
  },
  openrouter: {
    name: 'OpenRouter',
    provider: 'openrouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    // Confirmed active via live OpenRouter /models API — meta-llama/llama-3.3-70b-instruct:free
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    timeout: 40000,
    retries: 2,
    envKey: 'OPENROUTER_API_KEY',
  },
  openai: {
    name: 'OpenAI API',
    provider: 'openai',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    timeout: 30000,
    retries: 2,
    envKey: 'OPENAI_API_KEY',
  },
  huggingface: {
    name: 'Hugging Face',
    provider: 'huggingface',
    endpoint: 'https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.3',
    timeout: 30000,
    retries: 2,
    envKey: 'HUGGINGFACE_API_KEY',
  },
};

const ENVIRONMENT_VARIABLES = [
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
  'OPENROUTER_API_KEY',
  'OPENAI_API_KEY',
  'HUGGINGFACE_API_KEY',
];

export { LLM_CONFIG, ENVIRONMENT_VARIABLES };
