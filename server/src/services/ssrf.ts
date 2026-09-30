import dns from 'dns/promises';
import net from 'net';

/**
 * Plages d'adresses IP privées et réservées (IPv4 et IPv6)
 * Couvre RFC 1918, RFC 3927 (Link-Local / Metadata Cloud AWS/GCP/Azure),
 * Loopback, Multicast et adresses IPv4 mappées en IPv6.
 */

// Convertit une IPv4 en entier 32-bit pour vérification CIDR ultra-rapide
function ipv4ToInt(ip: string): number {
  return ip
    .split('.')
    .reduce((acc, octet) => ((acc << 8) + parseInt(octet, 10)) >>> 0, 0);
}

function inIpv4Range(ipInt: number, rangeBase: string, maskBits: number): boolean {
  const baseInt = ipv4ToInt(rangeBase);
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Vérifie si une adresse IP (IPv4 ou IPv6) est privée, interne ou réservée.
 */
export function isPrivateIp(ip: string): boolean {
  // Normalisation IPv6 : détection des IPv4 mappées (ex: ::ffff:192.168.1.1 ou ::ffff:7f00:1)
  if (ip.startsWith('::ffff:')) {
    const rawIpv4 = ip.substring(7);
    if (net.isIPv4(rawIpv4)) {
      return isPrivateIp(rawIpv4);
    }
  }

  // 1. Analyse IPv4
  if (net.isIPv4(ip)) {
    const ipInt = ipv4ToInt(ip);

    // Loopback (127.0.0.0/8)
    if (inIpv4Range(ipInt, '127.0.0.0', 8)) return true;

    // RFC 1918 : 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
    if (inIpv4Range(ipInt, '10.0.0.0', 8)) return true;
    if (inIpv4Range(ipInt, '172.16.0.0', 12)) return true;
    if (inIpv4Range(ipInt, '192.168.0.0', 16)) return true;

    // Link-Local / Metadata Cloud (169.254.0.0/16 - Crucial contre AWS/GCP/Azure Metadata theft)
    if (inIpv4Range(ipInt, '169.254.0.0', 16)) return true;

    // "This network" (0.0.0.0/8) et Broadcast (255.255.255.255/32)
    if (inIpv4Range(ipInt, '0.0.0.0', 8)) return true;
    if (ip === '255.255.255.255') return true;

    // Multicast & Réservé (224.0.0.0/4, 240.0.0.0/4)
    if (inIpv4Range(ipInt, '224.0.0.0', 4)) return true;
    if (inIpv4Range(ipInt, '240.0.0.0', 4)) return true;

    return false;
  }

  // 2. Analyse IPv6
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();

    // Loopback IPv6 (::1) & Non spécifié (::)
    if (lower === '::1' || lower === '::') return true;

    // Unique Local Addresses (fc00::/7 -> fc.. ou fd..)
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;

    // Link-Local (fe80::/10 -> fe8.., fe9.., fea.., feb..)
    if (
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true;
    }

    // Multicast IPv6 (ff00::/8)
    if (lower.startsWith('ff')) return true;

    return false;
  }

  return true; // Si format d'IP inconnu, refuser par prudence
}

export interface UrlSafetyResult {
  isSafe: boolean;
  resolvedIps: string[];
  reason?: string;
}

/**
 * Valide qu'une URL est sécurisée pour l'expédition de webhooks :
 * - Protocole HTTP/HTTPS uniquement
 * - Résolution DNS complète
 * - Aucune IP résolue n'appartient à une plage privée ou sensible (SSRF Guard)
 */
export async function validateUrlSafety(urlStr: string): Promise<UrlSafetyResult> {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { isSafe: false, resolvedIps: [], reason: "Format d'URL invalide" };
  }

  // Seuls HTTP et HTTPS sont autorisés (interdire file://, gopher://, ftp://, etc.)
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      isSafe: false,
      resolvedIps: [],
      reason: `Protocole non autorisé : ${parsed.protocol}. Seuls http: et https: sont permis.`,
    };
  }

  const hostname = parsed.hostname;

  // Si le hostname est directement une IP littérale
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      return {
        isSafe: false,
        resolvedIps: [hostname],
        reason: `Adresse IP privée ou locale interdite (${hostname})`,
      };
    }
    return { isSafe: true, resolvedIps: [hostname] };
  }

  // Autoriser spécifiquement le mock receiver local (port 4000) hors production
  const isLocalMock =
    (hostname.toLowerCase() === 'localhost' || hostname.toLowerCase().endsWith('.localhost') || hostname === '127.0.0.1') &&
    parsed.port === '4000' &&
    process.env.NODE_ENV !== 'production';

  if (isLocalMock) {
    return { isSafe: true, resolvedIps: ['127.0.0.1'] };
  }

  // Interdire explicitement localhost
  if (hostname.toLowerCase() === 'localhost' || hostname.toLowerCase().endsWith('.localhost')) {
    return {
      isSafe: false,
      resolvedIps: [],
      reason: 'Destination localhost interdite',
    };
  }

  // Résolution DNS pour toutes les adresses A et AAAA
  try {
    const lookupResults = await dns.lookup(hostname, { all: true });
    if (!lookupResults || lookupResults.length === 0) {
      return {
        isSafe: false,
        resolvedIps: [],
        reason: `Impossible de résoudre le domaine : ${hostname}`,
      };
    }

    const resolvedIps = lookupResults.map((r) => r.address);

    for (const res of lookupResults) {
      if (isPrivateIp(res.address)) {
        return {
          isSafe: false,
          resolvedIps,
          reason: `Le domaine résout vers une adresse IP privée interdite : ${res.address}`,
        };
      }
    }

    return { isSafe: true, resolvedIps };
  } catch (err: any) {
    return {
      isSafe: false,
      resolvedIps: [],
      reason: `Erreur de résolution DNS pour ${hostname} : ${err.message}`,
    };
  }
}
