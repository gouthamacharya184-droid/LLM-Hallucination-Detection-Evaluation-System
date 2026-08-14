import fetch from 'node-fetch';

class RAGService {
  async fetchContext(ragEndpoint, query) {
    if (!ragEndpoint) {
      return '';
    }

    try {
      const response = await fetch(ragEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
        timeout: 10000,
      });

      if (!response.ok) {
        console.warn(`RAG endpoint returned ${response.status}`);
        return '';
      }

      const data = await response.json();
      
      // Handle different RAG response formats
      if (typeof data === 'string') return data;
      if (data.context) return data.context;
      if (data.results && Array.isArray(data.results)) {
        return data.results.map((r) => (typeof r === 'string' ? r : r.text || JSON.stringify(r))).join('\n\n');
      }
      if (data.documents && Array.isArray(data.documents)) {
        return data.documents.map((d) => (typeof d === 'string' ? d : d.content || JSON.stringify(d))).join('\n\n');
      }
      
      return JSON.stringify(data);
    } catch (error) {
      console.error('RAG fetch error:', error.message);
      return '';
    }
  }

  async normalizeContext(context) {
    if (typeof context !== 'string') {
      return JSON.stringify(context);
    }

    return context
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 5000);
  }
}

export default new RAGService();
