from app.scanner.seo.audit import evaluate_seo, collect_seo

def test_seo_checks_report_missing_metadata_and_noindex():
    result = evaluate_seo({"title": "Example", "h1_count": 2, "missing_alt": 1}, 200, "noindex")
    checks = {c["name"]: c for c in result["checks"]}
    assert checks["Page title"]["status"] == "pass"
    assert checks["Meta description"]["status"] == "review"
    assert checks["Indexing directive"]["status"] == "review"
    assert checks["Primary heading"]["status"] == "review"

def test_seo_healthy_page():
    result = evaluate_seo({"title": "Example", "description": "A description", "h1_count": 1, "canonical": "https://example.com/", "language": "en", "missing_alt": 0}, 200)
    assert all(c["status"] == "pass" for c in result["checks"])

def test_seo_browser_error_is_not_a_success():
    class BrokenPage:
        def evaluate(self, _):
            raise RuntimeError("closed")
    assert "error" in collect_seo(BrokenPage(), None)
