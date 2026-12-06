from __future__ import annotations

from flask import Flask, jsonify, make_response, redirect, request

app = Flask(__name__)

# In-memory test session cookie for authenticated testing fixture
AUTH_COOKIE = "fixture_auth"


@app.get("/")
def index():
    return """<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>GhostQA Testing Laboratory</title></head>
<body style="font-family: system-ui; background: #0C0C0E; color: #F5F5F7; padding: 48px;">
  <h1>GhostQA Testing Laboratory</h1>
  <p>Local demonstration fixtures for evaluating detection accuracy and false-positive rates.</p>
  <ul>
    <li><a href="/buggy/">Buggy SaaS Demo Site (14+ intentional defects)</a></li>
    <li><a href="/healthy/">Healthy SaaS Demo Site (intentional overlays &amp; accessible patterns)</a></li>
  </ul>
</body>
</html>"""


@app.get("/buggy/")
def buggy_home():
    return """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PulseFlow — Buggy Demo App</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #ffffff; color: #18181b; }
    /* Bug 14: Sticky header covering top CTA when scrolled or positioned awkwardly */
    .sticky-promo { position: fixed; top: 64px; left: 0; right: 0; height: 48px; background: #18181b; color: #fff; display: flex; align-items: center; justify-content: center; z-index: 999; }
    /* Bug 1 & 3: Fixed-width nav causes horizontal overflow on 390px mobile */
    nav { display: flex; align-items: center; justify-content: space-between; padding: 16px 24px; border-bottom: 1px solid #e4e4e7; width: 680px; }
    .nav-links { display: flex; gap: 28px; white-space: nowrap; }
    .hero { padding: 36px 24px; max-width: 960px; margin: 0 auto; }
    /* Bug 5: Low contrast text */
    .low-contrast { color: #9ca3af; background: #f3f4f6; padding: 8px 12px; display: inline-block; }
    /* Bug 2: Overlapping buttons via negative margin */
    .cta-row { display: flex; margin-top: 20px; }
    .btn-primary { background: #111827; color: #fff; border: none; padding: 12px 20px; cursor: pointer; }
    .btn-secondary { background: #e5e7eb; color: #111827; border: none; padding: 12px 20px; margin-left: -48px; cursor: pointer; }
    /* Bug 8: Clipped text */
    .clipped-card { width: 210px; height: 34px; overflow: hidden; border: 1px solid #d4d4d8; padding: 8px; margin-top: 20px; }
    /* Bug 13: Offscreen modal on mobile */
    .broken-modal { display: none; position: fixed; top: 40px; left: 20px; width: 620px; background: #fff; border: 2px solid #111; padding: 24px; z-index: 2000; }
    .broken-modal.open { display: block; }
  </style>
</head>
<body>
  <header>
    <nav aria-label="Main navigation">
      <strong>PulseFlow</strong>
      <div class="nav-links">
        <a href="/buggy/">Home</a>
        <a href="/buggy/pricing">Pricing</a>
        <a href="/buggy/faq">FAQ</a>
        <a href="/buggy/login">Sign In</a>
        <!-- Bug 11: Broken internal link -->
        <a href="/buggy/nonexistent-docs">Docs</a>
      </div>
    </nav>
  </header>

  <div class="sticky-promo">Limited Beta Access — Automated Layout Overlap Banner</div>

  <main class="hero">
    <div id="cls-slot"></div>
    <h1>Ship faster with PulseFlow</h1>
    <p class="low-contrast">Low contrast subtitle that fails WCAG AA readability checks.</p>

    <div class="cta-row">
      <button type="button" class="btn-primary" id="covered-cta">Start Free Trial</button>
      <button type="button" class="btn-secondary" id="overlap-cta">Watch Demo</button>
    </div>

    <div style="margin-top: 20px; display: flex; gap: 12px; flex-wrap: wrap;">
      <!-- Bug 9: Unresponsive dropdown button -->
      <button type="button" aria-haspopup="true" aria-expanded="false" id="dead-dropdown">Filter Plans</button>
      <!-- Bug 13: Offscreen modal trigger -->
      <button type="button" id="open-broken-modal" onclick="document.getElementById('broken-modal').classList.add('open')">Open Preview Modal</button>
    </div>

    <div class="clipped-card">
      This feature summary paragraph is much longer than its fixed 34px box and gets clipped vertically without ellipsis.
    </div>

    <!-- Bug 4: Broken image -->
    <div style="margin-top: 20px;">
      <img src="/buggy/missing-hero-illustration.png" alt="Product preview" width="320" height="180" />
    </div>

    <!-- Bug 10: Missing form label -->
    <form style="margin-top: 20px;">
      <input type="email" name="newsletter" placeholder="Work email address" />
      <button type="submit">Join</button>
    </form>
  </main>

  <div id="broken-modal" class="broken-modal" role="dialog" aria-label="Broken Preview">
    <h2>Oversized Modal</h2>
    <p>This modal is 620px wide and overflows smaller viewports, with no Escape handler.</p>
  </div>

  <script>
    // Bug 12: Intentional CLS layout shift after initial render
    setTimeout(() => {
      const slot = document.getElementById('cls-slot');
      if (slot) {
        slot.innerHTML = '<div style="height: 84px; background: #fef3c7; padding: 12px; margin-bottom: 16px;">Dynamic announcement banner injected late!</div>';
      }
    }, 150);

    // Bug 7: Failed API call
    fetch('/buggy/api/pricing-tier').catch(() => {});

    // Bug 6: Unhandled JS exception
    setTimeout(() => {
      const missingWidget = null;
      missingWidget.initialize();
    }, 100);
  </script>
</body>
</html>"""


@app.get("/buggy/pricing")
def buggy_pricing():
    return """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Pricing — PulseFlow</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; padding: 24px; }
    .billing-toggle { display: flex; gap: 8px; margin-bottom: 20px; }
    .active-price { font-size: 28px; font-weight: 700; }
  </style>
</head>
<body>
  <nav><a href="/buggy/">Home</a> · <a href="/buggy/pricing">Pricing</a> · <a href="/buggy/faq">FAQ</a></nav>
  <h1>Pricing Plans</h1>
  <div class="billing-toggle">
    <button type="button" id="monthly-btn" aria-pressed="true" onclick="setPlan('monthly')">Monthly</button>
    <button type="button" id="yearly-btn" aria-pressed="false" onclick="setPlan('yearly')">Yearly (Save 20%)</button>
  </div>
  <div id="price-display" class="active-price">$29 / month</div>
  <script>
    function setPlan(mode) {
      document.getElementById('price-display').textContent = mode === 'yearly' ? '$23 / month (billed yearly)' : '$29 / month';
      document.getElementById('monthly-btn').setAttribute('aria-pressed', mode === 'monthly');
      document.getElementById('yearly-btn').setAttribute('aria-pressed', mode === 'yearly');
    }
  </script>
</body>
</html>"""


@app.get("/buggy/faq")
def buggy_faq():
    return """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FAQ — PulseFlow</title>
</head>
<body style="font-family: system-ui, sans-serif; margin: 0; padding: 24px;">
  <nav><a href="/buggy/">Home</a> · <a href="/buggy/pricing">Pricing</a> · <a href="/buggy/faq">FAQ</a></nav>
  <h1>Frequently Asked Questions</h1>
  <button type="button" aria-expanded="false" onclick="const p=document.getElementById('faq-a1'); const open=p.style.display==='block'; p.style.display=open?'none':'block'; this.setAttribute('aria-expanded', String(!open));">
    How does billing work?
  </button>
  <div id="faq-a1" style="display:none; padding: 12px 0;">You can cancel anytime from project settings.</div>
</body>
</html>"""


@app.get("/buggy/api/pricing-tier")
def buggy_api_error():
    return jsonify({"error": "Upstream pricing service unavailable"}), 500


@app.route("/buggy/login", methods=["GET", "POST"])
def buggy_login():
    if request.method == "POST":
        email = request.form.get("email", "")
        password = request.form.get("password", "")
        if email == "tester@ghostqa.local" and password == "SafeTest123!":
            resp = make_response(redirect("/buggy/app"))
            resp.set_cookie(AUTH_COOKIE, "valid-session", httponly=True)
            return resp
        return "Invalid test credentials", 401
    return """<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Sign In — PulseFlow</title></head>
<body style="font-family: system-ui; padding: 32px;">
  <h1>Sign In to PulseFlow</h1>
  <form method="POST" action="/buggy/login">
    <label for="email">Email</label>
    <input id="email" name="email" type="email" required />
    <label for="password">Password</label>
    <input id="password" name="password" type="password" required />
    <button type="submit">Sign in</button>
  </form>
</body>
</html>"""


@app.get("/buggy/app")
def buggy_authenticated_app():
    if request.cookies.get(AUTH_COOKIE) != "valid-session":
        return redirect("/buggy/login")
    return """<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Dashboard — PulseFlow Authenticated</title></head>
<body style="font-family: system-ui; padding: 32px;">
  <h1>Authenticated Workspace</h1>
  <p id="auth-welcome">Welcome, tester@ghostqa.local</p>
  <img src="/buggy/missing-chart.png" alt="Usage chart" width="240" height="120" />
</body>
</html>"""


# ---------------- HEALTHY FIXTURE SITE (FALSE-POSITIVE EVALUATION) ----------------

SVG_HERO = """<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 320 160">
  <rect width="320" height="160" rx="8" fill="#18181b"/>
  <rect x="24" y="24" width="120" height="16" rx="4" fill="#c7f36b"/>
  <rect x="24" y="54" width="240" height="10" rx="3" fill="#3f3f46"/>
  <rect x="24" y="74" width="200" height="10" rx="3" fill="#3f3f46"/>
</svg>"""


@app.get("/healthy/hero.svg")
def healthy_svg():
    return app.response_class(SVG_HERO, mimetype="image/svg+xml")


@app.get("/healthy/")
def healthy_home():
    return """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CleanCraft — Healthy Reference App</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; background: #ffffff; color: #18181b; line-height: 1.5; }
    header { border-bottom: 1px solid #e4e4e7; padding: 14px 20px; position: relative; }
    nav { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; max-width: 1040px; margin: 0 auto; }
    .nav-links { display: flex; flex-wrap: wrap; gap: 16px; }
    .nav-links a { color: #18181b; text-decoration: none; padding: 10px 8px; min-height: 44px; display: inline-flex; align-items: center; }
    main { max-width: 1040px; margin: 0 auto; padding: 36px 20px; position: relative; }
    /* Intentional decorative overlay with pointer-events: none (should NOT trigger false positive!) */
    .decorative-glow { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at top right, rgba(73, 108, 22, 0.06), transparent 60%); }
    /* Legitimate visually-hidden skip text */
    .visually-hidden { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; white-space: nowrap; }
    .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; min-width: 44px; padding: 10px 18px; border-radius: 6px; border: 1px solid #18181b; background: #18181b; color: #ffffff; cursor: pointer; font-size: 15px; }
    .btn-outline { background: #ffffff; color: #18181b; }
    .ellipsis-note { max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #3f3f46; }
    dialog { max-width: calc(100vw - 2rem); width: 420px; border: 1px solid #d4d4d8; border-radius: 8px; padding: 24px; }
  </style>
</head>
<body>
  <header>
    <a href="#main-content" class="visually-hidden">Skip to main content</a>
    <nav aria-label="Primary">
      <strong>CleanCraft</strong>
      <div class="nav-links">
        <a href="/healthy/">Overview</a>
        <a href="/healthy/features">Features</a>
      </div>
    </nav>
  </header>

  <main id="main-content">
    <div class="decorative-glow" aria-hidden="true"></div>
    <h1>Reliable interfaces by default</h1>
    <p style="color: #3f3f46;">High contrast body copy with proper responsive layout and zero console errors.</p>
    <p class="ellipsis-note">Intentional single-line truncation with ellipsis should not be flagged as clipped text.</p>

    <div style="display: flex; flex-wrap: wrap; gap: 12px; margin: 20px 0;">
      <button type="button" class="btn" id="healthy-modal-btn" onclick="document.getElementById('healthy-dlg').showModal()">Open Details</button>
      <button type="button" class="btn btn-outline" aria-expanded="false" onclick="const d=document.getElementById('healthy-panel'); const o=d.hidden; d.hidden=!o; this.setAttribute('aria-expanded', String(o));">Toggle FAQ</button>
    </div>

    <div id="healthy-panel" hidden style="padding: 12px; border: 1px solid #e4e4e7; border-radius: 6px; margin-bottom: 20px;">
      Accessible disclosure panel content.
    </div>

    <img src="/healthy/hero.svg" alt="CleanCraft interface preview" width="320" height="160" />

    <form style="margin-top: 24px; max-width: 360px;">
      <label for="healthy-email" style="display: block; margin-bottom: 6px; font-weight: 600;">Work email</label>
      <input id="healthy-email" name="email" type="email" autocomplete="email" style="width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid #52525b; border-radius: 6px;" />
      <button type="submit" class="btn" style="margin-top: 12px;">Request Access</button>
    </form>
  </main>

  <dialog id="healthy-dlg" aria-labelledby="dlg-title">
    <h2 id="dlg-title" style="margin-top: 0;">CleanCraft Summary</h2>
    <p>This native dialog stays within the viewport and closes on Escape or button click.</p>
    <button type="button" class="btn" onclick="document.getElementById('healthy-dlg').close()">Close</button>
  </dialog>
</body>
</html>"""


@app.get("/healthy/features")
def healthy_features():
    return """<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Features — CleanCraft</title></head>
<body style="font-family: system-ui; padding: 24px; color: #18181b;">
  <nav aria-label="Primary"><a href="/healthy/">Overview</a> · <a href="/healthy/features">Features</a></nav>
  <main>
    <h1>Features</h1>
    <p>Every internal route returns HTTP 200 with zero overflow.</p>
  </main>
</body>
</html>"""


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5055, debug=False)
