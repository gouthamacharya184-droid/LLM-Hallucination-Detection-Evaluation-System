import express from 'express';
import evaluationController from '../controllers/evaluationController.js';
import { validateEvaluationRequest } from '../middleware/validation.js';

const router = express.Router();

router.post('/run', validateEvaluationRequest, evaluationController.evaluate);
router.post('/stream', validateEvaluationRequest, evaluationController.streamEvaluation);

export default router;
