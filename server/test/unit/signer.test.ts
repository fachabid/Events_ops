import { describe, it, expect } from 'vitest';
import { signWebhookPayload, verifyWebhookSignature } from '../../src/services/signer.js';

describe('HMAC-SHA256 Webhook Signer Service', () => {
  const secret = 'whsec_test_secret_key_1234567890abcdef';
  const payload = { event: 'payment.succeeded', amount: 9900, currency: 'EUR' };

  it('génère un en-tête de signature avec timestamp et hash v1', () => {
    const timestamp = 1758925200;
    const res = signWebhookPayload(secret, payload, timestamp);

    expect(res.timestamp).toBe(timestamp);
    expect(res.signature).toMatch(/^[a-f0-9]{64}$/); // SHA-256 hex = 64 caractères
    expect(res.headerValue).toBe(`t=${timestamp},v1=${res.signature}`);
  });

  it('valide avec succès une signature légitime et fraîche', () => {
    const now = Math.floor(Date.now() / 1000);
    const { headerValue } = signWebhookPayload(secret, payload, now);

    const verification = verifyWebhookSignature(secret, payload, headerValue);
    expect(verification.isValid).toBe(true);
    expect(verification.reason).toBeUndefined();
  });

  it('échoue si le payload a été altéré par un attaquant', () => {
    const now = Math.floor(Date.now() / 1000);
    const { headerValue } = signWebhookPayload(secret, payload, now);

    const tamperedPayload = { ...payload, amount: 10 }; // Montant modifié !
    const verification = verifyWebhookSignature(secret, tamperedPayload, headerValue);

    expect(verification.isValid).toBe(false);
    expect(verification.reason).toContain('La signature ne correspond pas');
  });

  it('échoue si la clé secrète ne correspond pas', () => {
    const now = Math.floor(Date.now() / 1000);
    const { headerValue } = signWebhookPayload(secret, payload, now);

    const wrongSecret = 'whsec_wrong_key_9999999999';
    const verification = verifyWebhookSignature(wrongSecret, payload, headerValue);

    expect(verification.isValid).toBe(false);
  });

  it('échoue si l horodatage est expiré (attaque par rejeu)', () => {
    const oldTimestamp = Math.floor(Date.now() / 1000) - 600; // Il y a 10 minutes (tolérance défaut 5 min)
    const { headerValue } = signWebhookPayload(secret, payload, oldTimestamp);

    const verification = verifyWebhookSignature(secret, payload, headerValue, 300);
    expect(verification.isValid).toBe(false);
    expect(verification.reason).toContain('Horodatage expiré');
  });
});
