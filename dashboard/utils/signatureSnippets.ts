/**
 * Exemples affichés dans la fiche d'une destination pour vérifier l'en-tête X-Webhook-Signature.
 * Ils sont exécutés par server/test/unit/signature-snippets.test.ts contre une vraie signature du moteur.
 * Les barres obliques inverses sont évitées volontairement : le texte affiché est exactement le code copié.
 */
export type SnippetLang = 'node' | 'python' | 'php' | 'go';

export const SIGNATURE_SNIPPETS: Record<SnippetLang, string> = {
  node: `const crypto = require('crypto');

// rawBody : corps brut de la requête, avant tout parsing JSON
// header : valeur de X-Webhook-Signature, « t=<horodatage>,v1=<signature> »
function verifyEventOpsSignature(rawBody, header, secret, toleranceSeconds = 300) {
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.trim().split('=')));
  const t = Number(parts.t);
  if (!t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSeconds) return false;

  const expected = Buffer.from(
    crypto.createHmac('sha256', secret).update(t + '.').update(rawBody).digest('hex'),
  );
  const received = Buffer.from(parts.v1);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}`,

  python: `import hashlib
import hmac
import time

# raw_body : corps brut de la requête, avant tout parsing JSON
# header : valeur de X-Webhook-Signature, « t=<horodatage>,v1=<signature> »
def verify_eventops_signature(raw_body: bytes, header: str, secret: str, tolerance_seconds: int = 300) -> bool:
    try:
        parts = dict(p.strip().split("=", 1) for p in (header or "").split(","))
        t = int(parts["t"])
        received = parts["v1"]
    except (KeyError, ValueError):
        return False
    if abs(time.time() - t) > tolerance_seconds:
        return False
    expected = hmac.new(secret.encode(), f"{t}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), received.encode())`,

  php: `<?php
// $rawBody : corps brut de la requête, file_get_contents('php://input')
// $header : valeur de X-Webhook-Signature, « t=<horodatage>,v1=<signature> »
function verifyEventOpsSignature(string $rawBody, string $header, string $secret, int $tolerance = 300): bool {
    parse_str(str_replace(',', '&', $header), $parts);
    $t = (int) ($parts['t'] ?? 0);
    $received = $parts['v1'] ?? '';
    if ($t === 0 || !is_string($received) || abs(time() - $t) > $tolerance) {
        return false;
    }
    $expected = hash_hmac('sha256', $t . '.' . $rawBody, $secret);
    return hash_equals($expected, $received);
}`,

  go: `package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"strings"
	"time"
)

// rawBody : corps brut de la requête, avant tout parsing JSON
// header : valeur de X-Webhook-Signature, « t=<horodatage>,v1=<signature> »
func VerifyEventOpsSignature(rawBody []byte, header, secret string) bool {
	var t, received string
	for _, part := range strings.Split(header, ",") {
		key, value, _ := strings.Cut(strings.TrimSpace(part), "=")
		switch key {
		case "t":
			t = value
		case "v1":
			received = value
		}
	}
	sentAt, err := strconv.ParseInt(t, 10, 64)
	if err != nil {
		return false
	}
	if age := time.Since(time.Unix(sentAt, 0)); age > 5*time.Minute || age < -5*time.Minute {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(t + "."))
	mac.Write(rawBody)
	return hmac.Equal([]byte(hex.EncodeToString(mac.Sum(nil))), []byte(received))
}`,
};
