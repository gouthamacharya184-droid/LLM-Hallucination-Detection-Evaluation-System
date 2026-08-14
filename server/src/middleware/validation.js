export const validateEvaluationRequest = (req, res, next) => {
  const { query } = req.body;

  if (!query || typeof query !== 'string' || query.trim().length === 0) {
    return res.status(400).json({ error: 'Query is required and must be a non-empty string' });
  }

  if (query.length > 5000) {
    return res.status(400).json({ error: 'Query must be less than 5000 characters' });
  }

  next();
};
