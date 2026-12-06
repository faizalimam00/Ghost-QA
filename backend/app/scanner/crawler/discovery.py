from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from collections import deque
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

import httpx
from playwright.sync_api import Page

from app.security.ssrf import canonicalize_internal_link, is_same_origin_scope, validate_url_for_ssrf

NOISY_ASSET_EXTS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico", ".pdf",
    ".zip", ".tar", ".gz", ".mp4", ".mp3", ".woff", ".woff2", ".ttf", ".css", ".js",
}

NOISY_QUERY_KEYS = {"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "page", "sort", "filter", "date", "month", "year"}


def normalize_crawl_url(url: str) -> str:
    parsed = urlparse(url)
    path = re.sub(r"/{2,}", "/", parsed.path or "/")
    if len(path) > 1 and path.endswith("/"):
        path = path.rstrip("/")
    qs = parse_qs(parsed.query, keep_blank_values=False)
    filtered_qs = {k: v for k, v in qs.items() if k.lower() not in NOISY_QUERY_KEYS}
    query_str = urlencode(sorted((k, v[0]) for k, v in filtered_qs.items())) if filtered_qs else ""
    return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), path, "", query_str, ""))


def should_skip_url(url: str, root_url: str, excluded_paths: list[str] | None = None) -> bool:
    if not is_same_origin_scope(url, root_url):
        return True
    parsed = urlparse(url)
    lower_path = parsed.path.lower()
    if any(lower_path.endswith(ext) for ext in NOISY_ASSET_EXTS):
        return True
    # Avoid endless calendar/pagination archives
    if re.search(r"/\d{4}/\d{2}(/\d{2})?", lower_path):
        return True
    if excluded_paths:
        for prefix in excluded_paths:
            prefix_clean = prefix.strip()
            if prefix_clean and lower_path.startswith(prefix_clean.lower()):
                return True
    return False


def fetch_sitemap_urls(root_url: str, allow_local: bool = False, limit: int = 20) -> list[str]:
    parsed = urlparse(root_url)
    sitemap_url = f"{parsed.scheme}://{parsed.netloc}/sitemap.xml"
    urls: list[str] = []
    try:
        validate_url_for_ssrf(sitemap_url, allow_local=allow_local)
        with httpx.Client(timeout=5.0, follow_redirects=False) as client:
            resp = client.get(sitemap_url)
            if resp.status_code != 200 or "<urlset" not in resp.text[:500].lower():
                return []
            root = ET.fromstring(resp.text)
            for loc in root.iter():
                if loc.tag.endswith("loc") and loc.text:
                    cand = normalize_crawl_url(loc.text.strip())
                    if is_same_origin_scope(cand, root_url) and cand not in urls:
                        urls.append(cand)
                        if len(urls) >= limit:
                            break
    except Exception:
        return []
    return urls


def extract_page_links(page: Page, current_url: str, root_url: str, excluded_paths: list[str] | None = None) -> list[dict]:
    raw_links = page.evaluate(
        """() => {
            const out = [];
            const seen = new Set();
            const anchors = document.querySelectorAll('a[href]');
            for (const a of anchors) {
                const href = a.getAttribute('href') || '';
                if (!href || seen.has(href)) continue;
                seen.add(href);
                const inNav = !!a.closest('nav, header');
                const inFooter = !!a.closest('footer');
                const rect = a.getBoundingClientRect();
                out.push({
                    href,
                    text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 80),
                    source: inNav ? 'nav' : (inFooter ? 'footer' : 'body'),
                    visible: rect.width > 0 && rect.height > 0,
                });
            }
            return out;
        }"""
    )

    discovered: list[dict] = []
    seen_norm: set[str] = set()
    for item in raw_links or []:
        canon = canonicalize_internal_link(item.get("href", ""), current_url)
        if not canon:
            continue
        norm = normalize_crawl_url(canon)
        if norm in seen_norm:
            continue
        if should_skip_url(norm, root_url, excluded_paths=excluded_paths):
            continue
        seen_norm.add(norm)
        discovered.append(
            {
                "url": norm,
                "text": item.get("text", ""),
                "source": item.get("source", "body"),
                "visible": bool(item.get("visible", False)),
            }
        )
    # Prioritize nav links first, then body, then footer
    priority = {"nav": 0, "body": 1, "footer": 2}
    discovered.sort(key=lambda x: priority.get(x["source"], 3))
    return discovered


class CrawlFrontier:
    """Bounded breadth-first frontier prioritizing header/nav pages and sitemap entries."""

    def __init__(self, root_url: str, max_pages: int = 8, max_depth: int = 2, excluded_paths: list[str] | None = None) -> None:
        self.root_url = normalize_crawl_url(root_url)
        self.max_pages = max_pages
        self.max_depth = max_depth
        self.excluded_paths = excluded_paths or []
        self.visited: set[str] = set()
        self.queued: set[str] = {self.root_url}
        self.queue: deque[tuple[str, int, str]] = deque([(self.root_url, 0, "seed")])
        self.edges: list[dict[str, str]] = []

    def add_candidates(self, parent_url: str, depth: int, links: list[dict], source_override: str | None = None) -> int:
        added = 0
        if depth > self.max_depth:
            return 0
        for link in links:
            u = normalize_crawl_url(link["url"] if isinstance(link, dict) else str(link))
            src = source_override or (link.get("source", "link") if isinstance(link, dict) else "link")
            self.edges.append({"from": parent_url, "to": u, "source": src})
            if u in self.visited or u in self.queued:
                continue
            if should_skip_url(u, self.root_url, excluded_paths=self.excluded_paths):
                continue
            if len(self.visited) + len(self.queue) >= self.max_pages * 3:
                continue
            self.queued.add(u)
            self.queue.append((u, depth, src))
            added += 1
        return added

    def next_url(self) -> tuple[str, int, str] | None:
        while self.queue and len(self.visited) < self.max_pages:
            url, depth, src = self.queue.popleft()
            if url in self.visited:
                continue
            self.visited.add(url)
            return url, depth, src
        return None
