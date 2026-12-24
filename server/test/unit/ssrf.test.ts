import { describe, it, expect } from 'vitest';
import { isPrivateIp, validateUrlSafety } from '../../src/services/ssrf.js';

describe('SSRF Protection Service', () => {
  describe('isPrivateIp', () => {
    it('bloque les adresses loopback IPv4', () => {
      expect(isPrivateIp('127.0.0.1')).toBe(true);
      expect(isPrivateIp('127.0.1.1')).toBe(true);
      expect(isPrivateIp('127.255.255.255')).toBe(true);
    });

    it('bloque les plages privées RFC 1918 (10.x, 172.16-31.x, 192.168.x)', () => {
      expect(isPrivateIp('10.0.0.1')).toBe(true);
      expect(isPrivateIp('10.255.255.255')).toBe(true);
      expect(isPrivateIp('172.16.0.1')).toBe(true);
      expect(isPrivateIp('172.31.255.255')).toBe(true);
      expect(isPrivateIp('192.168.0.1')).toBe(true);
      expect(isPrivateIp('192.168.1.100')).toBe(true);
    });

    it('bloque l adresse de métadonnées Cloud AWS/GCP/Azure (169.254.169.254)', () => {
      expect(isPrivateIp('169.254.169.254')).toBe(true);
      expect(isPrivateIp('169.254.1.1')).toBe(true);
    });

    it('bloque les adresses IPv6 privées et loopback', () => {
      expect(isPrivateIp('::1')).toBe(true);
      expect(isPrivateIp('fe80::1')).toBe(true);
      expect(isPrivateIp('fc00::1')).toBe(true);
      expect(isPrivateIp('fd00::1')).toBe(true);
    });

    it('bloque le contournement par IPv4 mappée en IPv6 (::ffff:127.0.0.1)', () => {
      expect(isPrivateIp('::ffff:127.0.0.1')).toBe(true);
      expect(isPrivateIp('::ffff:192.168.1.1')).toBe(true);
      expect(isPrivateIp('::ffff:169.254.169.254')).toBe(true);
    });

    it('bloque les plages internes et spéciales souvent oubliées', () => {
      for (const ip of ['100.64.0.1', '100.100.100.200', '198.18.0.1', '192.0.0.192', '203.0.113.5']) expect(isPrivateIp(ip), ip).toBe(true);
    });

    it('bloque les IPv4 internes encapsulées dans une IPv6, quelle que soit leur écriture', () => {
      for (const ip of ['::ffff:7f00:1', '::FFFF:A9FE:A9FE', '0:0:0:0:0:ffff:10.0.0.1', '64:ff9b::a9fe:a9fe', '64:ff9b::10.0.0.1', '2002:7f00:1::', '::127.0.0.1'])
        expect(isPrivateIp(ip), ip).toBe(true);
    });

    it('autorise les IPv6 publiques et les IPv4 publiques encapsulées', () => {
      for (const ip of ['2606:4700:4700::1111', '2001:4860:4860::8888', '::ffff:8.8.8.8', '64:ff9b::808:808']) expect(isPrivateIp(ip), ip).toBe(false);
    });

    it('autorise les adresses IPv4 publiques', () => {
      expect(isPrivateIp('8.8.8.8')).toBe(false);
      expect(isPrivateIp('1.1.1.1')).toBe(false);
      expect(isPrivateIp('93.184.216.34')).toBe(false);
    });
  });

  describe('validateUrlSafety', () => {
    it('rejette les protocoles non-HTTP (file, ftp, gopher)', async () => {
      const res = await validateUrlSafety('file:///etc/passwd');
      expect(res.isSafe).toBe(false);
      expect(res.reason).toContain('Protocole non autorisé');
    });

    it('rejette localhost', async () => {
      const res = await validateUrlSafety('http://localhost:8080/webhook');
      expect(res.isSafe).toBe(false);
      expect(res.reason).toContain('localhost');
    });

    it('rejette une IP privée directe', async () => {
      const res = await validateUrlSafety('http://192.168.1.50/api');
      expect(res.isSafe).toBe(false);
      expect(res.reason).toContain('privée ou locale interdite');
    });

    it('traite les IPv6 littérales', async () => {
      expect((await validateUrlSafety('http://[::1]:8080/')).reason).toContain('privée ou locale interdite');
      expect((await validateUrlSafety('http://[2606:4700:4700::1111]/')).isSafe).toBe(true);
    });

    it('rejette une IP de métadonnées Cloud', async () => {
      const res = await validateUrlSafety('http://169.254.169.254/latest/meta-data/');
      expect(res.isSafe).toBe(false);
    });

    it('autorise une URL publique valide', async () => {
      const res = await validateUrlSafety('https://api.github.com/events');
      expect(res.isSafe, `${res.reason} (${res.resolvedIps.join(', ')})`).toBe(true);
      expect(res.resolvedIps.length).toBeGreaterThan(0);
    });
  });
});
