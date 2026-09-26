import { describe, it, expect } from 'vitest';
import { AuthService } from '../../src/services/auth.js';

describe('Auth & API Key Service', () => {
  it('hache et valide correctement un mot de passe avec bcrypt', async () => {
    const password = 'SecretDevOpsPassword2026!';
    const hash = await AuthService.hashPassword(password);

    expect(hash).not.toBe(password);
    expect(hash.startsWith('$2')).toBe(true);

    const isMatch = await AuthService.comparePassword(password, hash);
    expect(isMatch).toBe(true);

    const isWrong = await AuthService.comparePassword('WrongPassword123', hash);
    expect(isWrong).toBe(false);
  });

  it('génère une clé d API conforme au format ev_live_ avec hash SHA-256', () => {
    const apiKey = AuthService.generateApiKey('Service-Facturation', ['events:write']);

    expect(apiKey.name).toBe('Service-Facturation');
    expect(apiKey.rawKey.startsWith('ev_live_')).toBe(true);
    expect(apiKey.keyPrefix.startsWith('ev_live_')).toBe(true);
    expect(apiKey.keyHash).toMatch(/^[a-f0-9]{64}$/); // SHA-256 hex
    expect(apiKey.permissions).toEqual(['events:write']);

    // Vérifie que le hachage reproduit exactement le hash calculé
    const expectedHash = AuthService.hashApiKey(apiKey.rawKey);
    expect(apiKey.keyHash).toBe(expectedHash);
  });
});
