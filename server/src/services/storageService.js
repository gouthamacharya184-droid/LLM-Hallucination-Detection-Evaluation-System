import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const FILE_PATH = path.join(DATA_DIR, 'history.json');

class StorageService {
  constructor() {
    this.initialized = this.init();
  }

  async init() {
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      try {
        await fs.access(FILE_PATH);
      } catch {
        // File does not exist, write an empty array
        await fs.writeFile(FILE_PATH, JSON.stringify([], null, 2), 'utf-8');
      }
    } catch (err) {
      console.error('Storage initialization failed:', err);
    }
  }

  async readHistory() {
    await this.initialized;
    try {
      const data = await fs.readFile(FILE_PATH, 'utf-8');
      return JSON.parse(data);
    } catch (err) {
      console.error('Error reading history file, resetting database:', err);
      return [];
    }
  }

  async saveHistory(history) {
    await this.initialized;
    // Atomic write pattern: write to temp file then rename
    const tempPath = `${FILE_PATH}.tmp`;
    try {
      await fs.writeFile(tempPath, JSON.stringify(history, null, 2), 'utf-8');
      await fs.rename(tempPath, FILE_PATH);
      return true;
    } catch (err) {
      console.error('Failed to write history atomically:', err);
      try {
        await fs.unlink(tempPath);
      } catch {}
      throw new Error('Database write error');
    }
  }

  async getAll(page = 1, limit = 10, search = '') {
    const list = await this.readHistory();
    
    // Sort reverse chronological
    let filtered = [...list].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    if (search && search.trim() !== '') {
      const queryLower = search.toLowerCase().trim();
      filtered = filtered.filter(item => 
        item.query?.toLowerCase().includes(queryLower) ||
        item.summary?.bestModel?.toLowerCase().includes(queryLower)
      );
    }

    // Pagination
    const startIndex = (page - 1) * limit;
    const endIndex = page * limit;
    const paginatedItems = filtered.slice(startIndex, endIndex);

    // Compute stats
    const totalRuns = list.length;
    let avgHallucination = 0;
    let lowRiskRuns = 0;

    if (totalRuns > 0) {
      const sum = list.reduce((s, h) => s + (h.summary?.averageHallucination || 0), 0);
      avgHallucination = sum / totalRuns;
      lowRiskRuns = list.filter(h => (h.summary?.averageHallucination || 0) < 0.33).length;
    }

    return {
      history: paginatedItems,
      pagination: {
        totalItems: filtered.length,
        totalPages: Math.ceil(filtered.length / limit),
        currentPage: page,
        limit,
      },
      stats: {
        totalEvaluations: totalRuns,
        averageHallucination: avgHallucination,
        lowRiskRuns,
      }
    };
  }

  async save(evaluation) {
    const history = await this.readHistory();
    const newEntry = {
      ...evaluation,
      id: `eval_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      savedAt: new Date().toISOString(),
    };
    
    history.push(newEntry);
    
    // Keep max 200 items in history for local storage bounds
    if (history.length > 200) {
      history.shift();
    }

    await this.saveHistory(history);
    return newEntry;
  }

  async delete(id) {
    const history = await this.readHistory();
    const filtered = history.filter(item => item.id !== id);
    if (filtered.length === history.length) {
      return false; // Not found
    }
    await this.saveHistory(filtered);
    return true;
  }
}

export default new StorageService();
