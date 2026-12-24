"""Verify Firebase ID tokens with Google's rotating public signing keys."""
import hashlib
import re
from threading import Lock
from time import monotonic, time

import jwt
import requests
from cryptography import x509
from fastapi import HTTPException

from . import config

PROJECT = "career-assistant-601b3"
CERTS = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
_keys = {}
_expires = 0
_lock = Lock()


def signing_key(kid):
    global _keys, _expires
    with _lock:
        if monotonic() >= _expires:
            try:
                response = requests.get(CERTS, timeout=6)
                response.raise_for_status()
                keys = {name: x509.load_pem_x509_certificate(cert.encode()).public_key()
                        for name, cert in response.json().items()}
                ttl = re.search(r"max-age=(\d+)", response.headers.get("Cache-Control", ""))
                age = int(response.headers.get("Age", 0))
                _expires = monotonic() + max(0, (int(ttl[1]) if ttl else 300) - age)
                _keys = keys
            except (requests.RequestException, ValueError, AttributeError) as exc:
                raise HTTPException(503, "Cannot reach Firebase signing keys. Retry shortly.") from exc
        return _keys[kid]


def verify(token):
    try:
        header = jwt.get_unverified_header(token)
        if header.get("alg") != "RS256" or not isinstance(header.get("kid"), str):
            raise ValueError
        claims = jwt.decode(token, signing_key(header["kid"]), algorithms=["RS256"],
                            audience=PROJECT, issuer=f"https://securetoken.google.com/{PROJECT}",
                            options={"require": ["exp", "iat", "auth_time", "sub"], "strict_aud": True})
        uid = claims["sub"]
        if not isinstance(uid, str) or not 1 <= len(uid) <= 128 or not 0 < claims["auth_time"] <= time():
            raise ValueError
        if claims.get("firebase", {}).get("sign_in_provider") not in ("google.com", "github.com", "password"):
            raise ValueError
        return uid
    except (jwt.InvalidTokenError, ValueError, KeyError, TypeError, AttributeError, OverflowError) as exc:
        raise HTTPException(401, "Invalid or expired sign-in.", headers={"WWW-Authenticate": "Bearer"}) from exc


def account_key(uid):
    if config.OWNER_UID and uid == config.OWNER_UID:
        return None
    return hashlib.sha256(uid.encode()).hexdigest()
