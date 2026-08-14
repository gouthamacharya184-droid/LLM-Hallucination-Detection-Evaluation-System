import llmService from '../services/llmService.js';
import ragService from '../services/ragService.js';
import hallucinationService from '../services/hallucinationService.js';
import storageService from '../services/storageService.js';

class EvaluationController {
  constructor() {
    this.evaluate = this.evaluate.bind(this);
    this.streamEvaluation = this.streamEvaluation.bind(this);
  }
  
  // Helper: Emit progress safety-checked to a specific socket room
  emitProgress(req, socketId, status, details = {}) {
    if (req.io && socketId && socketId.trim() !== '') {
      req.io.to(socketId).emit('evaluation_progress', {
        status,
        timestamp: new Date().toISOString(),
        ...details
      });
      console.log(`[Socket Stream] Sent status: "${status}" to client ${socketId}`);
    }
  }

  async evaluate(req, res) {
    try {
      const { query, ragEndpoint, selectedModels, socketId } = req.body;

      if (!query || query.trim().length === 0) {
        return res.status(400).json({ error: 'Query is required' });
      }

      const startTime = Date.now();
      
      // 1. Fetch RAG Context
      this.emitProgress(req, socketId, 'fetching_context', { message: 'Retrieving context from RAG source...' });
      const context = await ragService.fetchContext(ragEndpoint, query);
      const normalizedContext = await ragService.normalizeContext(context);

      // 2. Generate LLM Responses
      this.emitProgress(req, socketId, 'generating_responses', { message: 'Contacting configured LLMs in parallel...' });
      const models = selectedModels && selectedModels.length > 0 ? selectedModels : ['gemini', 'groq'];
      const llmResults = await llmService.callAllProviders(query, normalizedContext, models);

      // 3. Score Responses
      this.emitProgress(req, socketId, 'scoring_dimensions', { message: 'Computing multi-dimensional factual grounding...' });
      
      const evaluations = await Promise.all(
        llmResults.map(async (result) => {
          if (result.error) {
            return {
              model: result.model,
              response: null,
              error: result.error,
              hallucination: {
                score: null,
                verdict: 'Error',
              },
              dimensions: null,
              groundedSentences: []
            };
          }

          // Calculate composite scores and retrieve sentence grounding alignments
          const scores = await hallucinationService.calculateCompositeScore(
            result.response,
            normalizedContext
          );

          return {
            model: result.model,
            response: result.response,
            tokens: result.tokens,
            hallucination: scores.hallucination,
            dimensions: scores.dimensions,
            details: scores.details,
            groundedSentences: scores.groundedSentences
          };
        })
      );

      const endTime = Date.now();

      // Calculate aggregate stats
      const validEvaluations = evaluations.filter((e) => !e.error);
      const bestModel = validEvaluations.length > 0 ? validEvaluations.reduce((prev, current) =>
        prev.hallucination.score < current.hallucination.score ? prev : current
      ) : null;
      const worstModel = validEvaluations.length > 0 ? validEvaluations.reduce((prev, current) =>
        prev.hallucination.score > current.hallucination.score ? prev : current
      ) : null;
      const averageScore =
        validEvaluations.length > 0 
          ? validEvaluations.reduce((sum, e) => sum + (e.hallucination.score || 0), 0) / validEvaluations.length
          : 0;

      const result = {
        query,
        context: normalizedContext, // return the full normalized context so UI can highlight it
        timestamp: new Date().toISOString(),
        executionTime: endTime - startTime,
        evaluations,
        summary: {
          bestModel: bestModel?.model || 'N/A',
          worstModel: worstModel?.model || 'N/A',
          averageHallucination: averageScore,
          totalModels: evaluations.length,
          successfulModels: validEvaluations.length,
        },
      };

      // 4. Save to database history
      this.emitProgress(req, socketId, 'saving_history', { message: 'Recording evaluation stats...' });
      const savedResult = await storageService.save(result);

      // 5. Complete
      this.emitProgress(req, socketId, 'complete', { result: savedResult });

      return res.status(200).json(savedResult);
    } catch (error) {
      console.error('Evaluation Controller Error:', error);
      res.status(500).json({
        error: 'Evaluation failed',
        message: error.message,
      });
    }
  }

  async streamEvaluation(req, res) {
    // Keep this chunked HTTP endpoint for legacy compatibility, but hook it up to storageService
    try {
      const { query, ragEndpoint, selectedModels } = req.body;

      if (!query || query.trim().length === 0) {
        return res.status(400).json({ error: 'Query is required' });
      }

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Transfer-Encoding', 'chunked');

      const sendUpdate = (data) => {
        res.write(JSON.stringify(data) + '\n');
      };

      try {
        sendUpdate({ status: 'Fetching RAG context...' });
        const context = await ragService.fetchContext(ragEndpoint, query);
        const normalizedContext = await ragService.normalizeContext(context);

        sendUpdate({ status: 'Calling LLM providers...' });
        const models = selectedModels && selectedModels.length > 0 ? selectedModels : ['gemini', 'groq'];
        const llmResults = await llmService.callAllProviders(query, normalizedContext, models);

        sendUpdate({ status: 'Calculating scores...' });
        const evaluations = [];

        for (const result of llmResults) {
          if (result.error) {
            evaluations.push({
              model: result.model,
              response: null,
              error: result.error,
            });
            continue;
          }

          const scores = await hallucinationService.calculateCompositeScore(
            result.response,
            normalizedContext
          );

          const evaluation = {
            model: result.model,
            response: result.response,
            tokens: result.tokens,
            hallucination: scores.hallucination,
            dimensions: scores.dimensions,
            groundedSentences: scores.groundedSentences
          };

          evaluations.push(evaluation);
          sendUpdate({
            status: `Completed: ${result.model}`,
            evaluation,
          });
        }

        const endTime = Date.now();
        const finalResult = {
          query,
          context: normalizedContext,
          timestamp: new Date().toISOString(),
          executionTime: 3000, // mock duration for chunked
          evaluations,
          summary: {
            bestModel: evaluations.filter(e => !e.error).reduce((p, c) => p.hallucination.score < c.hallucination.score ? p : c)?.model || 'N/A',
            worstModel: evaluations.filter(e => !e.error).reduce((p, c) => p.hallucination.score > c.hallucination.score ? p : c)?.model || 'N/A',
            averageHallucination: evaluations.filter(e => !e.error).reduce((sum, e) => sum + e.hallucination.score, 0) / evaluations.length || 0,
            totalModels: evaluations.length,
            successfulModels: evaluations.filter(e => !e.error).length
          }
        };

        const savedResult = await storageService.save(finalResult);
        sendUpdate({ status: 'completed', evaluations, finalResult: savedResult });
        res.end();
      } catch (error) {
        sendUpdate({ error: error.message });
        res.end();
      }
    } catch (error) {
      console.error('Stream evaluation error:', error);
      res.status(500).json({ error: 'Stream evaluation failed' });
    }
  }
}

export default new EvaluationController();
