import express from 'express';
import storageService from '../services/storageService.js';

const router = express.Router();

// GET all evaluations with pagination, search, and overall metrics
router.get('/', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || '';

    const results = await storageService.getAll(page, limit, search);
    res.status(200).json(results);
  } catch (error) {
    next(error);
  }
});

// POST to save a new manual evaluation run
router.post('/save', async (req, res, next) => {
  try {
    const evaluation = req.body;
    const newEntry = await storageService.save(evaluation);
    res.status(201).json({
      message: 'Evaluation saved successfully',
      id: newEntry.id,
      entry: newEntry
    });
  } catch (error) {
    res.status(400).json({ error: 'Failed to save evaluation', details: error.message });
  }
});

// DELETE a specific evaluation run by ID
router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await storageService.delete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Evaluation not found' });
    }
    res.status(200).json({ message: 'Evaluation deleted successfully' });
  } catch (error) {
    next(error);
  }
});

// GET export of all history records
router.get('/export', async (req, res, next) => {
  try {
    const data = await storageService.readHistory();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="evaluation-history.json"');
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
});

export default router;
