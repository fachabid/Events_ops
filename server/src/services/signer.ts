import crypto from 'crypto';

export interface SignatureResult {
  signature: string;
  timestamp: number;
  headerValue: string;
}

/**
 * Génère une signature cryptographique HMAC-SHA256 pour un webhook.
 * 
 * Format standardisé de l'en-tête (type Stripe / Svix) :
 * X-Webhook-Signature: t=1758925200,v1=5257a863e1b01f4093459c95...
 * 
 * Le payload signé combine l'horodatage et le corps brut : `${timestamp}.${rawPayload}`
 * Cela empêche toute altération du message et protège contre les attaques par rejeu.
 */
export function signWebhookPayload(
  secret: string,
  payload: string | object,
  timestamp: number = Math.floor(Date.now() / 1000)
): SignatureResult {
  const rawPayload = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const signaturePayload = `${timestamp}.${rawPayload}`;

  const signature = crypto
    .createHmac('sha256', secret)
    .update(signaturePayload, 'utf8')
    .digest('hex');

  const headerValue = `t=${timestamp},v1=${signature}`;

  return {
    signature,
    timestamp,
    headerValue,
  };
}

export interface VerificationResult {
  isValid: boolean;
  reason?: string;
}

/**
 * Vérifie l'authenticité d'une signature de webhook reçue avec tolérance d'horodatage.
 */
export function verifyWebhookSignature(
  secret: string,
  payload: string | object,
  headerValue: string,
  toleranceSeconds: number = 300 // 5 minutes par défaut
): VerificationResult {
  if (!headerValue) {
    return { isValid: false, reason: "En-tête de signature absent" };
  }

  // Parse des éléments t=... et v1=...
  const parts = headerValue.split(',');
  let timestampStr: string | undefined;
  let signatureReceived: string | undefined;

  for (const part of parts) {
    const [key, value] = part.trim().split('=');
    if (key === 't') timestampStr = value;
    if (key === 'v1') signatureReceived = value;
  }

  if (!timestampStr || !signatureReceived) {
    return { isValid: false, reason: "Format de signature invalide (t= ou v1= manquant)" };
  }

  const timestamp = parseInt(timestampStr, 10);
  if (isNaN(timestamp)) {
    return { isValid: false, reason: "Horodatage invalide" };
  }

  // Protection contre le rejeu : vérification de la fraîcheur du message
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > toleranceSeconds) {
    return {
      isValid: false,
      reason: `Horodatage expiré (différence de ${Math.abs(now - timestamp)}s > tolérance de ${toleranceSeconds}s)`,
    };
  }

  // Calcul de la signature attendue
  const expected = signWebhookPayload(secret, payload, timestamp);

  // Comparaison en temps constant (Timing Safe) pour empêcher les attaques par canal auxiliaire
  try {
    const expectedBuffer = Buffer.from(expected.signature, 'hex');
    const receivedBuffer = Buffer.from(signatureReceived, 'hex');

    if (expectedBuffer.length !== receivedBuffer.length) {
      return { isValid: false, reason: "Longueur de signature incorrecte" };
    }

    const matches = crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
    return matches
      ? { isValid: true }
      : { isValid: false, reason: "La signature ne correspond pas" };
  } catch (err: any) {
    return { isValid: false, reason: `Erreur de vérification : ${err.message}` };
  }
}
