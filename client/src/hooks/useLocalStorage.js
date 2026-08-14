import { useState, useEffect } from 'react';

export function useLocalStorage(key) {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    const stored = localStorage.getItem(key);
    if (stored) {
      try {
        setHistory(JSON.parse(stored));
      } catch (error) {
        console.error('Failed to parse storage:', error);
      }
    }
  }, [key]);

  const saveToHistory = (evaluation) => {
    setHistory((prev) => {
      const updated = [evaluation, ...prev].slice(0, 50);
      localStorage.setItem(key, JSON.stringify(updated));
      return updated;
    });
  };

  const exportHistory = () => {
    const dataStr = JSON.stringify(history, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hallucination-history-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return { history, saveToHistory, exportHistory };
}
