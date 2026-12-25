"""Bounded SEO observations from the browser already used for an authorized scan."""
import re

def evaluate_seo(metadata: dict, status: int | None, robots_header: str = "") -> dict:
    """Return evidence and actionable checks; this is not a search-ranking score."""
    title = str(metadata.get("title") or "").strip()
    description = str(metadata.get("description") or "").strip()
    robots = f"{metadata.get('robots', '')} {robots_header}".lower()
    headings = metadata.get("h1_count", 0)
    checks = [
        ("HTTP status", status is not None and 200 <= status < 300, str(status or "Unknown"), "Ensure the public page returns a successful HTTP status."),
        ("Page title", bool(title), title or "Missing", "Add a unique, descriptive title."),
        ("Meta description", bool(description), description or "Missing", "Add a concise, accurate description."),
        ("Primary heading", headings == 1, f"{headings} H1 elements", "Use one clear primary heading; review semantic hierarchy."),
        ("Canonical URL", bool(metadata.get("canonical")), metadata.get("canonical") or "Not declared", "Review whether a canonical URL is needed."),
        ("Indexing directive", not bool({"noindex", "none"} & set(re.findall(r"[a-z]+", robots))), robots.strip() or "No explicit restriction", "Keep intentional noindex directives; remove unintended restrictions on public pages."),
        ("Language", bool(metadata.get("language")), metadata.get("language") or "Missing", "Set the document language."),
        ("Image alt attributes", metadata.get("missing_alt", 0) == 0, f"{metadata.get('missing_alt', 0)} missing", "Add meaningful alt text or empty alt for decorative images."),
    ]
    return {"metadata": metadata, "checks": [{"name": n, "status": "pass" if ok else "review", "evidence": e, "recommendation": fix} for n, ok, e, fix in checks]}


def collect_seo(page, status: int | None, robots_header: str = "") -> dict:
    try:
        metadata = page.evaluate("""() => {
          const meta = name => [...document.querySelectorAll('meta[name]')].find(e => e.name.toLowerCase() === name)?.content || '';
          return { title: document.title.slice(0, 500), description: meta('description').slice(0, 1000),
            robots: [meta('robots'), meta('googlebot')].join(' ').slice(0, 500),
            canonical: (document.querySelector('link[rel~=canonical]')?.href || '').slice(0, 1024),
            language: document.documentElement.lang.slice(0, 40),
            h1_count: document.querySelectorAll('h1').length,
            missing_alt: document.querySelectorAll('img:not([alt])').length,
            structured_data_count: document.querySelectorAll('script[type="application/ld+json"]').length };
        }""")
        return evaluate_seo(metadata, status, robots_header[:500])
    except Exception:
        return {"error": "SEO metadata could not be collected from the rendered page."}


def inspect_discovery_files(root_url: str, allow_local: bool = False) -> list[dict]:
    """Check root discovery files once, without following redirects or reading unbounded bodies."""
    from urllib.parse import urlsplit, urlunsplit

    import httpx

    from app.security.ssrf import validate_url_for_ssrf

    base = urlsplit(root_url)
    results = []
    for path in ("/robots.txt", "/llms.txt", "/sitemap.xml"):
        url = urlunsplit((base.scheme, base.netloc, path, "", ""))
        try:
            validate_url_for_ssrf(url, allow_local=allow_local)
            with httpx.Client(timeout=3.0, follow_redirects=False, trust_env=False) as client:
                with client.stream("GET", url, headers={"Accept": "text/plain, application/xml, text/xml"}) as response:
                    mime = response.headers.get("content-type", "").split(";")[0].lower()
                    accepted = mime in ({"application/xml", "text/xml"} if path.endswith(".xml") else {"text/plain", "text/markdown"})
                    results.append({"path": path, "status": response.status_code, "content_type": mime, "available": response.status_code == 200 and accepted})
        except Exception:
            results.append({"path": path, "status": None, "available": False, "error": "Not reachable"})
    return results
