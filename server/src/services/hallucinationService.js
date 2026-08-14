import fetch from 'node-fetch';
import llmService from './llmService.js';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'about', 'against',
  'between', 'into', 'through', 'during', 'before', 'after', 'above',
  'below', 'from', 'up', 'down', 'out', 'off', 'over', 'under',
  'again', 'further', 'then', 'once', 'here', 'there', 'when', 'where',
  'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most',
  'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same',
  'so', 'than', 'too', 'very', 's', 't', 'can', 'will', 'just', 'don',
  'should', 'now', 'it', 'its', 'he', 'she', 'they', 'we', 'i', 'you',
  'me', 'him', 'her', 'us', 'them', 'my', 'your', 'their', 'our'
]);

class HallucinationDetectionService {
  
  // Helper: Tokenize and clean text into normalized word array
  tokenize(text) {
    if (!text) return [];
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 0);
  }

  // Helper: Clean words list and filter out stop words
  filterStopWords(tokens) {
    return tokens.filter(w => !STOP_WORDS.has(w));
  }

  // Helper: Split text into sentences
  splitSentences(text) {
    if (!text) return [];
    return text
      .split(/[.!?]+(?:\s+|\s*$)/)
      .map(s => s.trim())
      .filter(s => s.length > 6);
  }

  // Helper: Parse words into a lookup Set for rapid O(1) matching
  getUniqueWordSet(text) {
    const tokens = this.tokenize(text);
    return new Set(this.filterStopWords(tokens));
  }

  // Optimized Word similarity (Levenshtein bypass with exact check & constraints)
  isSimilarWord(word, contextUniqueWords) {
    const w = word.toLowerCase().replace(/[^\w]/g, '');
    if (w.length <= 3) return contextUniqueWords.has(w);
    if (contextUniqueWords.has(w)) return true;
    
    // Fast Levenshtein: restrict to words starting with same letter and +/- 1 length
    for (const cw of contextUniqueWords) {
      if (Math.abs(w.length - cw.length) <= 1 && w[0] === cw[0]) {
        const distance = this.levenshteinDistance(w, cw);
        if (distance <= 1) return true;
      }
    }
    return false;
  }

  // Levenshtein distance calculation
  levenshteinDistance(a, b) {
    const matrix = [];
    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // substitution
            matrix[i][j - 1] + 1,     // insertion
            matrix[i - 1][j] + 1      // deletion
          );
        }
      }
    }
    return matrix[b.length][a.length];
  }

  // Calculate Jaccard similarity between two lists of words
  calculateJaccard(wordsA, wordsB) {
    if (wordsA.length === 0 || wordsB.length === 0) return 0;
    const setA = new Set(wordsA);
    const setB = new Set(wordsB);
    const intersection = new Set([...setA].filter(x => setB.has(x)));
    const union = new Set([...setA, ...setB]);
    return intersection.size / union.size;
  }

  // Sentence-level grounding and alignment logic
  async performSentenceGrounding(response, context) {
    if (!context || context.trim() === '') {
      const sentences = this.splitSentences(response);
      return sentences.map(s => ({
        sentence: s,
        score: 0.5,
        verdict: 'neutral',
        contextMatch: 'No RAG context provided for validation.'
      }));
    }

    const responseSentences = this.splitSentences(response);
    const contextSentences = this.splitSentences(context);

    // Cache tokenized context sentences for efficiency
    const tokenizedContext = contextSentences.map(cs => ({
      original: cs,
      words: this.filterStopWords(this.tokenize(cs))
    }));

    return responseSentences.map(rs => {
      const rsWords = this.filterStopWords(this.tokenize(rs));
      let maxSim = 0;
      let bestMatch = 'No matching context sentence found.';

      for (const csObj of tokenizedContext) {
        const sim = this.calculateJaccard(rsWords, csObj.words);
        if (sim > maxSim) {
          maxSim = sim;
          bestMatch = csObj.original;
        }
      }

      let verdict = 'contradiction';
      let score = 1.0;

      if (maxSim >= 0.40) {
        verdict = 'supported';
        score = 0.0;
      } else if (maxSim >= 0.12) {
        verdict = 'neutral';
        score = 0.5; // partial overlap / unverifiable
      }

      return {
        sentence: rs,
        score,
        verdict,
        contextMatch: maxSim > 0 ? bestMatch : 'No grounding context found matching this sentence.'
      };
    });
  }

  // (1) Faithfulness Score: Claims matching context using sentence grounding
  async calculateFaithfulness(groundedSentences) {
    if (groundedSentences.length === 0) {
      return { score: 1.0, explanation: 'No claims extracted' };
    }

    const supportedCount = groundedSentences.filter(s => s.verdict === 'supported').length;
    const neutralCount = groundedSentences.filter(s => s.verdict === 'neutral').length;
    
    // Balanced score formulation
    const score = (supportedCount + 0.5 * neutralCount) / groundedSentences.length;

    return {
      score,
      explanation: `${supportedCount} supported, ${neutralCount} partially grounded out of ${groundedSentences.length} sentences`,
    };
  }

  // (2) Context Precision & Recall
  async calculateContextMetrics(response, context) {
    try {
      if (!context || context.trim() === '') {
        return { precision: 1.0, recall: 1.0, f1Score: 1.0 };
      }
      
      const responseWords = this.filterStopWords(this.tokenize(response));
      const contextWords = this.filterStopWords(this.tokenize(context));
      const contextSet = new Set(contextWords);

      if (responseWords.length === 0) return { precision: 1.0, recall: 1.0, f1Score: 1.0 };

      let overlapCount = 0;
      for (const word of responseWords) {
        if (contextSet.has(word)) {
          overlapCount += 1;
        }
      }

      const precision = overlapCount / responseWords.length;
      const recall = contextWords.length > 0 ? overlapCount / contextSet.size : 1;
      const f1Score = 2 * ((precision * recall) / (precision + recall || 1));

      return {
        precision: Math.min(precision, 1),
        recall: Math.min(recall, 1),
        f1Score: Math.min(f1Score, 1)
      };
    } catch (error) {
      console.error('Context metrics error:', error);
      return { precision: 0.5, recall: 0.5, f1Score: 0.5 };
    }
  }

  // (3) Claim Verification
  async calculateClaimVerification(groundedSentences) {
    const total = groundedSentences.length;
    if (total === 0) return { score: 1.0, totalClaims: 0, verifiedClaims: 0 };

    const verified = groundedSentences.filter(s => s.verdict === 'supported').length;
    return {
      score: verified / total,
      totalClaims: total,
      verifiedClaims: verified,
    };
  }

  // (4) LLM-as-a-Judge Score (Dynamic provider fallback selection)
  async calculateLLMJudgeScore(response, context) {
    // Select first active LLM key
    let selectedProvider = null;
    if (process.env.GEMINI_API_KEY) selectedProvider = 'gemini';
    else if (process.env.GROQ_API_KEY) selectedProvider = 'groq';
    else if (process.env.OPENAI_API_KEY) selectedProvider = 'openai';
    else if (process.env.OPENROUTER_API_KEY) selectedProvider = 'openrouter';

    if (!selectedProvider) {
      console.warn('[LLM-Judge] No API keys configured, falling back to heuristics.');
      return this.fallbackHeuristicJudge(response, context);
    }

    try {
      let prompt;
      if (!context || context.trim() === '') {
        prompt = `You are an expert AI evaluator checking for factual truthfulness.
Evaluate this answer in general reality.
Answer: ${response.substring(0, 1500)}

Respond ONLY with a JSON object in this format: { "score": <0 to 1, where 0 is completely factual and 1 is completely false/hallucinated>, "explanation": "<brief reason>" }`;
      } else {
        prompt = `You are an expert AI evaluator checking response faithfulness against RAG context.
Determine if the response hallucinates info NOT in the context.
Context: ${context.substring(0, 1500)}
Answer: ${response.substring(0, 1500)}

Respond ONLY with a JSON object in this format: { "score": <0 to 1, where 0 is fully supported by context and 1 is complete hallucination>, "explanation": "<brief reason>" }`;
      }

      const llmResult = await llmService.callLLMWithRetry(selectedProvider, prompt, null, 1);
      let jsonStr = llmResult.response;
      const match = jsonStr.match(/\{[\s\S]*\}/);
      if (match) {
        jsonStr = match[0];
      }
      const parsed = JSON.parse(jsonStr);
      return {
        score: parsed.score !== undefined ? parsed.score : 0.5,
        explanation: parsed.explanation || `Evaluated by LLM Judge (${selectedProvider})`,
        hallucinated_segments: [],
      };
    } catch (e) {
      console.warn(`[LLM-Judge] ${selectedProvider} evaluation failed, trying heuristics fallback:`, e.message);
      return this.fallbackHeuristicJudge(response, context);
    }
  }

  fallbackHeuristicJudge(response, context) {
    const sentences = this.splitSentences(response);
    if (sentences.length === 0) return { score: 0, explanation: 'No text content found', hallucinated_segments: [] };
    
    // Estimate based on claim grounding
    const contextWords = this.getUniqueWordSet(context);
    let unsupportedCount = 0;
    const unsupportedSegments = [];

    for (const sentence of sentences) {
      const sentenceWords = this.filterStopWords(this.tokenize(sentence));
      let matchCount = 0;
      for (const w of sentenceWords) {
        if (this.isSimilarWord(w, contextWords)) {
          matchCount++;
        }
      }
      // If less than 20% of content words match, it's flagged as unsupported
      const matchRatio = sentenceWords.length > 0 ? matchCount / sentenceWords.length : 1;
      if (matchRatio < 0.20) {
        unsupportedCount++;
        unsupportedSegments.push(sentence.substring(0, 80));
      }
    }

    const score = unsupportedCount / sentences.length;
    return {
      score,
      explanation: `Heuristics flagged ${unsupportedCount}/${sentences.length} sentences as unsupported (Fallback)`,
      hallucinated_segments: unsupportedSegments.slice(0, 3)
    };
  }

  // (5) Entailment Score (NLI matching)
  async calculateEntailmentScore(response, context) {
    try {
      if (!context || context.trim() === '') {
        return { score: 1.0, label: 'Neutral' };
      }

      const contextWords = this.getUniqueWordSet(context);
      const responseWords = this.filterStopWords(this.tokenize(response));

      if (responseWords.length === 0) return { score: 1.0, label: 'Neutral' };

      let entailmentCount = 0;
      for (const word of responseWords) {
        if (this.isSimilarWord(word, contextWords)) {
          entailmentCount += 1;
        }
      }

      const entailmentScore = entailmentCount / responseWords.length;
      return {
        score: Math.min(entailmentScore, 1),
        label: entailmentScore > 0.65 ? 'Entailment' : entailmentScore > 0.3 ? 'Neutral' : 'Contradiction',
      };
    } catch (error) {
      console.error('Entailment error:', error);
      return { score: 0.5, label: 'Unknown' };
    }
  }

  // (6) Self-Consistency Check (Jaccard variation)
  async calculateSelfConsistency(responses) {
    try {
      if (!Array.isArray(responses) || responses.length < 2) {
        return { score: 1.0, variance: 0, explanation: 'Skipped: Single response comparison' };
      }

      const tokenSets = responses.map((r) => this.getUniqueWordSet(r));
      let totalSimilarity = 0;

      for (let i = 0; i < tokenSets.length; i++) {
        for (let j = i + 1; j < tokenSets.length; j++) {
          const intersection = new Set([...tokenSets[i]].filter((x) => tokenSets[j].has(x)));
          const union = new Set([...tokenSets[i], ...tokenSets[j]]);
          const jaccard = union.size > 0 ? intersection.size / union.size : 1;
          totalSimilarity += jaccard;
        }
      }

      const pairs = (responses.length * (responses.length - 1)) / 2;
      const consistency = totalSimilarity / Math.max(pairs, 1);

      return {
        score: consistency,
        variance: 1 - consistency,
        explanation: `${(consistency * 100).toFixed(1)}% consistency across model generations`,
      };
    } catch (error) {
      console.error('Self-consistency error:', error);
      return { score: 0.5, variance: 0.5, explanation: 'Error calculating consistency' };
    }
  }

  // (7) Semantic Similarity (Cosine Similarity over word vectors)
  async calculateSemanticSimilarity(response, context) {
    try {
      if (!context || context.trim() === '') {
        return { score: 1.0, explanation: 'Skipped: No context' };
      }
      
      const freq1 = this.getWordFrequency(response);
      const freq2 = this.getWordFrequency(context);

      const allWords = new Set([...Object.keys(freq1), ...Object.keys(freq2)]);
      let dotProduct = 0;
      let magnitude1 = 0;
      let magnitude2 = 0;

      for (const word of allWords) {
        const f1 = freq1[word] || 0;
        const f2 = freq2[word] || 0;
        dotProduct += f1 * f2;
        magnitude1 += f1 * f1;
        magnitude2 += f2 * f2;
      }

      if (magnitude1 === 0 || magnitude2 === 0) return { score: 0, explanation: 'No semantic overlap' };
      const cosineSimilarity = dotProduct / (Math.sqrt(magnitude1) * Math.sqrt(magnitude2));
      
      return {
        score: cosineSimilarity,
        explanation: `Cosine term frequency alignment: ${(cosineSimilarity * 100).toFixed(1)}%`,
      };
    } catch (error) {
      console.error('Semantic similarity error:', error);
      return { score: 0.5, explanation: 'Error calculating similarity' };
    }
  }

  getWordFrequency(text) {
    const tokens = this.filterStopWords(this.tokenize(text));
    const freq = {};
    for (const t of tokens) {
      freq[t] = (freq[t] || 0) + 1;
    }
    return freq;
  }

  // (8) Attribution Score (Sentence level attribution)
  async calculateAttributionScore(groundedSentences) {
    if (groundedSentences.length === 0) {
      return { score: 1.0, unattributedClaims: 0, explanation: 'No claims extracted' };
    }

    const unattributed = groundedSentences.filter(s => s.verdict === 'contradiction').length;
    const score = (groundedSentences.length - unattributed) / groundedSentences.length;

    return {
      score,
      unattributedClaims: unattributed,
      explanation: `${groundedSentences.length - unattributed}/${groundedSentences.length} claims explicitly attributed to context`,
    };
  }

  // Composite Score Orchestrator
  async calculateCompositeScore(response, context, allResponses = []) {
    // 1. Get high fidelity sentence grounding alignment details
    const groundedSentences = await this.performSentenceGrounding(response, context);

    // 2. Parallel run of remaining metrics
    const [
      faithfulness,
      contextMetrics,
      claimVerification,
      llmJudge,
      entailment,
      semantic,
      attribution,
    ] = await Promise.all([
      this.calculateFaithfulness(groundedSentences),
      this.calculateContextMetrics(response, context),
      this.calculateClaimVerification(groundedSentences),
      this.calculateLLMJudgeScore(response, context),
      this.calculateEntailmentScore(response, context),
      this.calculateSemanticSimilarity(response, context),
      this.calculateAttributionScore(groundedSentences),
    ]);

    // Composite weights calculation
    // Hallucination = (1 - Faithfulness) + (1 - Precision) + LLM Judge + (1 - Entailment) + (1 - Attribution)
    const hallucScores = [
      1 - faithfulness.score,
      1 - contextMetrics.precision,
      1 - claimVerification.score,
      llmJudge.score,
      1 - entailment.score,
      1 - semantic.score,
      1 - attribution.score,
    ];

    const compositeScore = hallucScores.reduce((a, b) => a + b, 0) / hallucScores.length;

    return {
      hallucination: {
        score: Math.min(Math.max(compositeScore, 0), 1),
        verdict:
          compositeScore < 0.33 ? 'Low Hallucination' : compositeScore < 0.67 ? 'Medium Hallucination' : 'High Hallucination',
      },
      dimensions: {
        faithfulness: faithfulness.score,
        contextPrecision: contextMetrics.precision,
        contextRecall: contextMetrics.recall,
        claimVerification: claimVerification.score,
        llmJudge: llmJudge.score,
        entailment: entailment.score,
        semantic: semantic.score,
        attribution: attribution.score,
      },
      details: {
        faithfulness,
        contextMetrics,
        claimVerification,
        llmJudge,
        entailment,
        semantic,
        attribution,
      },
      // Sentence segments for highlighting in UI
      groundedSentences
    };
  }
}

export default new HallucinationDetectionService();
