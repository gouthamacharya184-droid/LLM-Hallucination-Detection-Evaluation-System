import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export function useEvaluation() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('idle'); // idle, fetching_context, generating_responses, scoring_dimensions, saving_history, complete, error
  const [statusMessage, setStatusMessage] = useState('');
  
  const socketRef = useRef(null);
  const [socketId, setSocketId] = useState(null);

  // Initialize Socket.IO connection
  useEffect(() => {
    const socket = io(API_BASE, {
      transports: ['websocket'],
      autoConnect: true,
      reconnectionAttempts: 5,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('📡 Connected to evaluation server socket:', socket.id);
      setSocketId(socket.id);
    });

    socket.on('connect_error', (err) => {
      console.warn('⚠️ WebSocket connection failed. Using REST API fallback.', err.message);
      setSocketId(null);
    });

    // Real-time timeline status listener
    socket.on('evaluation_progress', (data) => {
      console.log('📊 Evaluation progress received:', data);
      if (data.status) {
        setStatus(data.status);
        setStatusMessage(data.message || '');
      }
    });

    socket.on('disconnect', () => {
      console.log('🔌 Disconnected from evaluation server socket');
      setSocketId(null);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const evaluate = async (payload) => {
    setLoading(true);
    setError(null);
    setStatus('fetching_context');
    setStatusMessage('Initiating evaluation pipeline...');

    // Attach socketId if connected
    const fullPayload = {
      ...payload,
      socketId: socketId || undefined
    };

    try {
      const response = await fetch(`${API_BASE}/api/v1/evaluate/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullPayload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Evaluation failed');
      }

      const data = await response.json();
      setResult(data);
      setStatus('complete');
      setStatusMessage('Evaluation completed successfully!');
      return data;
    } catch (err) {
      setError(err.message);
      setStatus('error');
      setStatusMessage('Evaluation failed');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const clearResult = () => {
    setResult(null);
    setError(null);
    setStatus('idle');
    setStatusMessage('');
  };

  return { result, loading, error, status, statusMessage, evaluate, clearResult };
}
