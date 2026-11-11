"""Vérification de la signature EventOps côté récepteur (Python 3, bibliothèque standard).

En-tête reçu : X-Webhook-Signature: t=1731024000,v1=<hex>
Signature    : HMAC-SHA256 de « t.corps_brut » avec le secret de la destination.
"""
import hashlib
import hmac
import time


def verify_eventops_signature(raw_body: bytes, header: str, secret: str, tolerance_seconds: int = 300) -> bool:
    try:
        parts = dict(p.strip().split("=", 1) for p in (header or "").split(","))
        t = int(parts["t"])
        received = parts["v1"]
    except (KeyError, ValueError):
        return False
    if abs(time.time() - t) > tolerance_seconds:  # message trop ancien : rejeu possible
        return False
    expected = hmac.new(secret.encode(), f"{t}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, received)
