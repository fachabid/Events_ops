import { describe, it, expect } from 'vitest';
import { dispatchWebhook } from '../../src/services/dispatcher.js';

describe('Webhook Dispatcher Service', () => {
  it('bloque immédiatement l expédition vers une cible privée locale (SSRF Guard)', async () => {
    const result = await dispatchWebhook({
      eventId: 'b328a6f4-1845-4209-90bc-98de5cf78190',
      url: 'http://127.0.0.1:8080/internal-admin',
      secret: 'whsec_test_secret_1234567890abcdef',
      payload: { test: true },
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain('SSRF_BLOCKED');
  });

  it('bloque immédiatement l expédition vers les métadonnées Cloud AWS/GCP', async () => {
    const result = await dispatchWebhook({
      eventId: 'b328a6f4-1845-4209-90bc-98de5cf78190',
      url: 'http://169.254.169.254/latest/meta-data/',
      secret: 'whsec_test_secret_1234567890abcdef',
      payload: { test: true },
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain('SSRF_BLOCKED');
  });
});
