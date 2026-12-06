from __future__ import annotations

import logging
from contextlib import contextmanager
from typing import Any, Iterator

from playwright.sync_api import Browser, BrowserContext, Page, Route, sync_playwright

from app.config import get_settings
from app.security.ssrf import is_subrequest_allowed, validate_url_for_ssrf

logger = logging.getLogger(__name__)


class BrowserSessionManager:
    """Manages an isolated Playwright Chromium context with SSRF & safety guards."""

    def __init__(self, allow_local: bool | None = None, navigation_timeout_ms: int = 15000) -> None:
        settings = get_settings()
        self.allow_local = settings.ALLOW_LOCAL_TESTING if allow_local is None else allow_local
        self.navigation_timeout_ms = navigation_timeout_ms

    @contextmanager
    def open_browser(self) -> Iterator[Browser]:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                chromium_sandbox=True,
                args=[
                    "--disable-dev-shm-usage",
                    "--disable-background-networking",
                    "--disable-default-apps",
                ],
            )
            try:
                yield browser
            finally:
                browser.close()

    @contextmanager
    def isolated_context(
        self,
        browser: Browser,
        width: int = 1440,
        height: int = 900,
        is_mobile: bool = False,
        storage_state: dict[str, Any] | None = None,
    ) -> Iterator[BrowserContext]:
        context = browser.new_context(
            viewport={"width": width, "height": height},
            is_mobile=is_mobile,
            has_touch=is_mobile,
            accept_downloads=False,
            ignore_https_errors=False,
            storage_state=storage_state,
            user_agent=(
                "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 GhostQA/1.0"
                if is_mobile
                else "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 GhostQA/1.0"
            ),
        )
        context.set_default_navigation_timeout(self.navigation_timeout_ms)
        context.set_default_timeout(min(self.navigation_timeout_ms, 10000))
        context.add_init_script(
            """() => {
                window.__ghostqaLongTasks = [];
                try {
                    new PerformanceObserver((list) => {
                        for (const entry of list.getEntries()) {
                            window.__ghostqaLongTasks.push({
                                durationMs: Math.round(entry.duration),
                                startTimeMs: Math.round(entry.startTime),
                            });
                        }
                    }).observe({ type: 'longtask', buffered: true });
                } catch (_) {}
            }"""
        )

        def _ssrf_route_handler(route: Route) -> None:
            req_url = route.request.url
            if not is_subrequest_allowed(req_url, allow_local=self.allow_local):
                logger.warning("SSRF guard aborted browser request to restricted URL: %s", req_url)
                route.abort("blockedbyclient")
                return
            route.continue_()

        context.route("**/*", _ssrf_route_handler)
        try:
            yield context
        finally:
            context.close()


def attach_telemetry_listeners(page: Page) -> dict[str, list[dict[str, Any]]]:
    telemetry: dict[str, list[dict[str, Any]]] = {
        "console_errors": [],
        "page_errors": [],
        "failed_requests": [],
    }

    def on_console(msg) -> None:
        if msg.type in {"error", "assert"}:
            telemetry["console_errors"].append(
                {
                    "type": msg.type,
                    "text": msg.text[:500],
                    "location": str(msg.location.get("url", ""))[:300] if isinstance(msg.location, dict) else "",
                }
            )

    def on_pageerror(err) -> None:
        telemetry["page_errors"].append({"message": str(err)[:500]})

    def on_response(resp) -> None:
        try:
            status = resp.status
            if status >= 400:
                telemetry["failed_requests"].append(
                    {
                        "url": resp.url[:400],
                        "status": status,
                        "resource_type": resp.request.resource_type,
                        "method": resp.request.method,
                    }
                )
        except Exception:
            pass

    def on_request_failed(req) -> None:
        try:
            failure = req.failure or "request_failed"
            if "ERR_ABORTED" in str(failure):
                return
            telemetry["failed_requests"].append(
                {
                    "url": req.url[:400],
                    "status": 0,
                    "resource_type": req.resource_type,
                    "method": req.method,
                    "error": str(failure)[:200],
                }
            )
        except Exception:
            pass

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("response", on_response)
    page.on("requestfailed", on_request_failed)
    return telemetry


def perform_authenticated_login(
    context: BrowserContext,
    login_url: str,
    username: str,
    password: str,
    username_selector: str = "",
    password_selector: str = "",
    submit_selector: str = "",
    success_indicator: str = "",
    allow_local: bool = False,
) -> tuple[bool, str]:
    """Authenticate inside an isolated BrowserContext using test credentials."""
    try:
        safe_login_url = validate_url_for_ssrf(login_url, allow_local=allow_local)
    except Exception as exc:
        return False, f"Login URL blocked by security policy: {exc}"

    page = context.new_page()
    try:
        page.goto(safe_login_url, wait_until="domcontentloaded")
        page.wait_for_timeout(600)

        # Detect CAPTCHA / MFA gates - never attempt to bypass
        body_text = (page.inner_text("body") or "").lower()
        if any(marker in body_text for marker in ["captcha", "verify you are human", "two-factor", "one-time code", "authenticator app"]):
            return False, "Login page requires CAPTCHA or MFA verification, which GhostQA will not bypass."

        user_loc = (
            page.locator(username_selector).first
            if username_selector
            else page.locator('input[type="email"], input[name*="email" i], input[name*="user" i], input[type="text"]').first
        )
        pass_loc = (
            page.locator(password_selector).first
            if password_selector
            else page.locator('input[type="password"]').first
        )

        if user_loc.count() == 0 or pass_loc.count() == 0:
            return False, "Could not locate username and password inputs on the login page."

        user_loc.fill(username)
        pass_loc.fill(password)

        submit_loc = (
            page.locator(submit_selector).first
            if submit_selector
            else page.locator('button[type="submit"], input[type="submit"], button:has-text("Sign in"), button:has-text("Log in"), button:has-text("Login")').first
        )
        if submit_loc.count() == 0:
            pass_loc.press("Enter")
        else:
            submit_loc.click()

        page.wait_for_timeout(1500)

        if success_indicator:
            if success_indicator.startswith("/") or success_indicator.startswith("http"):
                if success_indicator in page.url:
                    return True, "Authenticated session verified via URL indicator."
            else:
                body_match = success_indicator.lower() in (page.inner_text("body") or "").lower()
                selector_match = False
                if not body_match:
                    try:
                        selector_match = page.locator(success_indicator).count() > 0
                    except Exception:
                        selector_match = False
                if body_match or selector_match:
                    return True, "Authenticated session verified via page indicator."
            return False, f"Login submitted, but expected success indicator '{success_indicator}' was not observed."

        # Heuristic verification: password field disappeared or URL changed off login page
        if page.locator('input[type="password"]').count() == 0 or page.url.rstrip("/") != safe_login_url.rstrip("/"):
            return True, "Authenticated session established."
        return False, "Login form remained visible after submit; check test credentials or selectors."
    except Exception as exc:
        return False, f"Authentication error: {exc}"
    finally:
        page.close()
