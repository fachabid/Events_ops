import { describe, it, expect } from 'vitest';
import {
  calculateNextRetryDelay,
  isRetryableHttpStatus,
  isRetryableNetworkError,
} from '../../src/services/retry.js';

describe('Retry & Backoff Service', () => {
  describe('calculateNextRetryDelay', () => {
    it('augmente exponentiellement le délai en fonction des tentatives', () => {
      const opts = { initialDelayMs: 1000, backoffFactor: 2, jitterFactor: 0 };
      const d1 = calculateNextRetryDelay(1, opts);
      const d2 = calculateNextRetryDelay(2, opts);
      const d3 = calculateNextRetryDelay(3, opts);

      expect(d1).toBe(1000); // 1000 * 2^0
      expect(d2).toBe(2000); // 1000 * 2^1
      expect(d3).toBe(4000); // 1000 * 2^2
    });

    it('respecte le plafond maximal configuré (maxDelayMs)', () => {
      const opts = { initialDelayMs: 1000, maxDelayMs: 5000, backoffFactor: 2, jitterFactor: 0 };
      const d10 = calculateNextRetryDelay(10, opts);

      expect(d10).toBe(5000);
    });

    it('applique un jitter positif lorsque spécifié', () => {
      const opts = { initialDelayMs: 1000, backoffFactor: 2, jitterFactor: 0.5 };
      const delays = new Set<number>();

      for (let i = 0; i < 20; i++) {
        delays.add(calculateNextRetryDelay(2, opts));
      }

      // Avec jitter aléatoire, les valeurs ne doivent pas être toutes identiques
      expect(delays.size).toBeGreaterThan(1);
    });
  });

  describe('isRetryableHttpStatus', () => {
    it('considère 2xx comme des succès non réessayables', () => {
      expect(isRetryableHttpStatus(200)).toBe(false);
      expect(isRetryableHttpStatus(201)).toBe(false);
      expect(isRetryableHttpStatus(204)).toBe(false);
    });

    it('considère 408 et 429 comme réessayables', () => {
      expect(isRetryableHttpStatus(408)).toBe(true); // Request Timeout
      expect(isRetryableHttpStatus(429)).toBe(true); // Rate Limit
    });

    it('considère les erreurs 4xx définitives comme non réessayables (abandon immédiat)', () => {
      expect(isRetryableHttpStatus(400)).toBe(false); // Bad Request
      expect(isRetryableHttpStatus(401)).toBe(false); // Unauthorized
      expect(isRetryableHttpStatus(403)).toBe(false); // Forbidden
      expect(isRetryableHttpStatus(404)).toBe(false); // Not Found
      expect(isRetryableHttpStatus(422)).toBe(false); // Unprocessable Entity
    });

    it('considère les erreurs serveur 5xx comme réessayables', () => {
      expect(isRetryableHttpStatus(500)).toBe(true);
      expect(isRetryableHttpStatus(502)).toBe(true);
      expect(isRetryableHttpStatus(503)).toBe(true);
      expect(isRetryableHttpStatus(504)).toBe(true);
    });
  });

  describe('isRetryableNetworkError', () => {
    it('identifie les erreurs réseau classiques comme réessayables', () => {
      expect(isRetryableNetworkError({ code: 'ECONNRESET' })).toBe(true);
      expect(isRetryableNetworkError({ code: 'ETIMEDOUT' })).toBe(true);
      expect(isRetryableNetworkError({ code: 'ECONNREFUSED' })).toBe(true);
      expect(isRetryableNetworkError(new Error('socket hang up'))).toBe(true);
    });

    it('retourne false pour des erreurs applicatives sans rapport avec le réseau', () => {
      expect(isRetryableNetworkError(new Error('JSON parse error'))).toBe(false);
      expect(isRetryableNetworkError(null)).toBe(false);
    });
  });
});
