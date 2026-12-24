import dns from 'dns/promises';
import net from 'net';

/** Plages IPv4 non joignables publiquement (registre IANA des adresses à usage spécial). */
const BLOCKED_IPV4 = new net.BlockList();
for (const [base, bits] of [
  ['0.0.0.0', 8], // « ce réseau »
  ['10.0.0.0', 8], // RFC 1918
  ['100.64.0.0', 10], // CGNAT, réseaux internes de fournisseurs cloud (dont des métadonnées)
  ['127.0.0.0', 8], // boucle locale
  ['169.254.0.0', 16], // lien local, métadonnées AWS/GCP/Azure
  ['172.16.0.0', 12], // RFC 1918
  ['192.0.0.0', 24], // affectations IETF
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // relais 6to4
  ['192.168.0.0', 16], // RFC 1918
  ['198.18.0.0', 15], // bancs de test
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // réservé et broadcast
] as const) {
  BLOCKED_IPV4.addSubnet(base, bits, 'ipv4');
}

/** En IPv6, seul l'espace public (2000::/3) est accepté, moins les plages spéciales qu'il contient. */
const PUBLIC_IPV6 = new net.BlockList();
PUBLIC_IPV6.addSubnet('2000::', 3, 'ipv6');
const BLOCKED_IPV6 = new net.BlockList();
for (const [base, bits] of [
  ['2001::', 23], // affectations IETF, dont Teredo
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4 : encapsule une IPv4 arbitraire
  ['3fff::', 20], // documentation
] as const) {
  BLOCKED_IPV6.addSubnet(base, bits, 'ipv6');
}

/**
 * Extrait l'IPv4 portée par une IPv6 mappée (::ffff:0:0/96) ou NAT64 (64:ff9b::/96),
 * quelle que soit son écriture (::ffff:10.0.0.1 ou ::ffff:a00:1).
 */
function embeddedIpv4(ip: string): string | null {
  const canonical = new URL(`http://[${ip}]`).hostname.slice(1, -1);
  const match = /^(?:::ffff:|64:ff9b::)(?:([0-9a-f]{1,4}):)?([0-9a-f]{1,4})$/.exec(canonical);
  if (!match) return null;
  const high = parseInt(match[1] ?? '0', 16);
  const low = parseInt(match[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

/**
 * Vérifie si une adresse IP (IPv4 ou IPv6) est privée, interne ou réservée.
 */
export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) return BLOCKED_IPV4.check(ip, 'ipv4');
  if (net.isIPv6(ip) && !ip.includes('%')) {
    const ipv4 = embeddedIpv4(ip);
    if (ipv4) return isPrivateIp(ipv4);
    return !PUBLIC_IPV6.check(ip, 'ipv6') || BLOCKED_IPV6.check(ip, 'ipv6');
  }
  return true; // Format inconnu ou adresse avec zone (fe80::1%eth0) : refus par prudence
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

  // Une IPv6 littérale est entre crochets dans une URL
  const hostname = parsed.hostname.replace(/^\[(.*)\]$/, '$1');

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
