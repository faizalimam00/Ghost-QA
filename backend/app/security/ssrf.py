from __future__ import annotations

import ipaddress
import re
import socket
import threading
import time
from urllib.parse import urljoin, urlparse, urlunparse

from app.config import get_settings

_SUBREQUEST_CACHE: dict[tuple[str, bool], tuple[bool, float]] = {}
_SUBREQUEST_LOCK = threading.Lock()

BLOCKED_METADATA_HOSTS = {
    "metadata.google.internal",
    "metadata.goog",
    "169.254.169.254",
    "100.100.100.200",
    "fd00:ec2::254",
}

BLOCKED_NETWORKS = [
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.0.0.0/24"),
    ipaddress.ip_network("192.0.2.0/24"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("198.18.0.0/15"),
    ipaddress.ip_network("198.51.100.0/24"),
    ipaddress.ip_network("203.0.113.0/24"),
    ipaddress.ip_network("224.0.0.0/4"),
    ipaddress.ip_network("240.0.0.0/4"),
    ipaddress.ip_network("::/128"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
    ipaddress.ip_network("ff00::/8"),
]

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "[::1]"}


class URLValidationError(ValueError):
    """Raised when a URL violates SSRF or protocol safety rules."""


def is_ip_blocked(ip_str: str, allow_local: bool = False) -> bool:
    try:
        ip_obj = ipaddress.ip_address(ip_str.split("%")[0])
    except ValueError:
        return True

    # Unwrap IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1, ::ffff:169.254.169.254)
    if getattr(ip_obj, "ipv4_mapped", None) is not None:
        ip_obj = ip_obj.ipv4_mapped

    if ip_obj.is_loopback and allow_local:
        return False

    if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_multicast or ip_obj.is_reserved or ip_obj.is_unspecified:
        return True

    for net in BLOCKED_NETWORKS:
        if ip_obj in net:
            if allow_local and ip_obj.is_loopback:
                continue
            return True
    return False


def normalize_target_url(raw_url: str) -> str:
    url = raw_url.strip()
    if not url:
        raise URLValidationError("Website URL is required.")
    if "://" not in url:
        url = f"https://{url}"
    parsed = urlparse(url)
    if parsed.scheme.lower() not in {"http", "https"}:
        raise URLValidationError("Only http:// and https:// URLs are supported.")
    if not parsed.netloc or not parsed.hostname:
        raise URLValidationError("Invalid website URL: missing hostname.")
    if parsed.username or parsed.password:
        raise URLValidationError("URLs containing embedded credentials are not allowed.")
    try:
        parsed.port
    except ValueError as exc:
        raise URLValidationError("Invalid URL port.") from exc
    path = parsed.path or "/"
    normalized = urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), path, "", parsed.query, ""))
    return normalized


def validate_url_for_ssrf(url: str, allow_local: bool | None = None) -> str:
    settings = get_settings()
    if allow_local is None:
        allow_local = settings.ALLOW_LOCAL_TESTING

    normalized = normalize_target_url(url)
    parsed = urlparse(normalized)
    host = (parsed.hostname or "").lower().strip("[]")

    if not host:
        raise URLValidationError("Invalid hostname.")

    if host in BLOCKED_METADATA_HOSTS:
        raise URLValidationError(f"Access to metadata host '{host}' is blocked.")

    # Direct IP literal check
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        if is_ip_blocked(host, allow_local=allow_local):
            raise URLValidationError(f"Target IP '{host}' is in a restricted network range.")
        return normalized

    if host in LOCAL_HOSTS:
        if not allow_local:
            raise URLValidationError("Localhost scanning is disabled unless ALLOW_LOCAL_TESTING=true.")
        return normalized

    # Resolve DNS and inspect all A/AAAA records
    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except socket.gaierror as exc:
        raise URLValidationError(f"Could not resolve hostname '{host}': {exc}") from exc

    if not infos:
        raise URLValidationError(f"DNS lookup returned no addresses for '{host}'.")

    for info in infos:
        ip_addr = info[4][0]
        if is_ip_blocked(ip_addr, allow_local=allow_local):
            raise URLValidationError(
                f"Hostname '{host}' resolves to restricted IP '{ip_addr}'."
            )

    return normalized


def is_subrequest_allowed(url: str, allow_local: bool | None = None) -> bool:
    """Fast cached check for Playwright route interception (allows data:/blob: while blocking SSRF)."""
    lowered = url.strip().lower()
    if lowered.startswith(("data:", "blob:", "about:")):
        return True
    settings = get_settings()
    eff_local = settings.ALLOW_LOCAL_TESTING if allow_local is None else allow_local
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    cache_key = (f"{parsed.scheme.lower()}://{host}:{parsed.port or ''}", eff_local)
    now = time.monotonic()

    with _SUBREQUEST_LOCK:
        cached = _SUBREQUEST_CACHE.get(cache_key)
        if cached and cached[1] > now:
            return cached[0]

    try:
        validate_url_for_ssrf(url, allow_local=eff_local)
        allowed = True
    except URLValidationError:
        allowed = False

    with _SUBREQUEST_LOCK:
        if len(_SUBREQUEST_CACHE) > 2000:
            _SUBREQUEST_CACHE.clear()
        # Short 3s TTL reduces DNS lookup overhead per page load while mitigating DNS rebinding
        _SUBREQUEST_CACHE[cache_key] = (allowed, now + 3.0)
    return allowed


def validate_ai_provider_base_url(base_url: str, provider_type: str) -> str:
    """
    Validates external AI provider base URLs against SSRF.
    Loopback is permitted ONLY for local Ollama; cloud metadata and private networks are always blocked.
    """
    allow_loopback = provider_type == "ollama"
    return validate_url_for_ssrf(base_url, allow_local=allow_loopback)


def is_same_origin_scope(candidate_url: str, root_url: str) -> bool:
    cand = urlparse(candidate_url)
    root = urlparse(root_url)
    if cand.scheme.lower() not in {"http", "https"}:
        return False
    return (cand.hostname or "").lower() == (root.hostname or "").lower() and (
        (cand.port or (443 if cand.scheme == "https" else 80))
        == (root.port or (443 if root.scheme == "https" else 80))
    )


def canonicalize_internal_link(href: str, current_url: str) -> str | None:
    if not href:
        return None
    href = href.strip()
    if href.startswith(("#", "mailto:", "tel:", "javascript:", "data:")):
        return None
    joined = urljoin(current_url, href)
    parsed = urlparse(joined)
    if parsed.scheme.lower() not in {"http", "https"}:
        return None
    clean_path = re.sub(r"/{2,}", "/", parsed.path or "/")
    if len(clean_path) > 1 and clean_path.endswith("/"):
        clean_path = clean_path.rstrip("/")
    return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), clean_path, "", parsed.query, ""))


SECRET_PATTERNS = [
    re.compile(r"(sk-[A-Za-z0-9_\-]{12,})"),
    re.compile(r"(AIza[0-9A-Za-z\-_]{20,})"),
    re.compile(r"(Bearer\s+[A-Za-z0-9\-._~+/]+=*)", re.IGNORECASE),
    re.compile(r"(password['\"]?\s*[:=]\s*['\"]?[^'\"\s]{3,})", re.IGNORECASE),
]


def redact_sensitive_text(text: str) -> str:
    redacted = text
    for pattern in SECRET_PATTERNS:
        redacted = pattern.sub("[REDACTED]", redacted)
    return redacted
