import express from 'express';
import { LLM_CONFIG } from '../config/llmConfig.js';

const router = express.Router();

router.get('/', (req, res) => {
  const models = Object.entries(LLM_CONFIG).map(([key, config]) => ({
    id: key,
    name: config.name,
    provider: config.provider,
    model: config.model,
    timeout: config.timeout,
  }));

  res.status(200).json({ models });
});

router.get('/:id', (req, res) => {
  const model = LLM_CONFIG[req.params.id];
  if (!model) {
    return res.status(404).json({ error: 'Model not found' });
  }

  res.status(200).json({
    id: req.params.id,
    ...model,
  });
});

export default router;
