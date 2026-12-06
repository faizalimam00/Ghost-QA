from __future__ import annotations

import hashlib
from typing import Any

from playwright.sync_api import Page

from app.scanner.screenshots.capture import normalize_bounding_box
from app.scanner.types import DetectedIssue, DeviceSpec


def make_fingerprint(category: str, code: str, selector: str, page_path: str, device: str = "") -> str:
    raw = f"{category}:{code}:{selector}:{page_path}:{device}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


DOM_AUDIT_SCRIPT = r"""
() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docEl = document.documentElement;
  const body = document.body;

  function isActuallyVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) {
      return false;
    }
    if (el.closest('[hidden], [aria-hidden="true"], .sr-only, .visually-hidden')) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0.5 || rect.height <= 0.5) return false;
    return true;
  }

  function cssSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + CSS.escape(el.id);
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 4) {
      let tag = cur.tagName.toLowerCase();
      if (cur.id) {
        parts.unshift('#' + CSS.escape(cur.id));
        break;
      }
      const cls = Array.from(cur.classList || []).filter(c => c && !c.startsWith('css-')).slice(0, 2);
      if (cls.length) tag += '.' + cls.map(c => CSS.escape(c)).join('.');
      else if (cur.parentElement) {
        const siblings = Array.from(cur.parentElement.children).filter(s => s.tagName === cur.tagName);
        if (siblings.length > 1) {
          tag += `:nth-of-type(${siblings.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(tag);
      cur = cur.parentElement;
      depth++;
    }
    return parts.join(' > ').slice(0, 240);
  }

  function rectBox(el) {
    const r = el.getBoundingClientRect();
    return { x: Math.max(0, r.left), y: Math.max(0, r.top), width: r.width, height: r.height, right: r.right, bottom: r.bottom };
  }

  function parseRgba(str) {
    if (!str || str === 'transparent') return [0, 0, 0, 0];
    const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10), m[4] !== undefined ? parseFloat(m[4]) : 1];
  }

  function relLuminance([r, g, b]) {
    const f = c => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }

  function contrastRatio(rgb1, rgb2) {
    const l1 = relLuminance(rgb1);
    const l2 = relLuminance(rgb2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function effectiveBg(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const bg = parseRgba(window.getComputedStyle(cur).backgroundColor);
      if (bg && bg[3] > 0.85) return bg;
      cur = cur.parentElement;
    }
    return [255, 255, 255, 1];
  }

  const findings = {
    horizontalOverflowPx: Math.max(0, Math.round(docEl.scrollWidth - vw)),
    overflowOffenders: [],
    overlaps: [],
    clippedText: [],
    brokenImages: [],
    contrastIssues: [],
    smallTargets: [],
    stickyOcclusions: [],
    missingLabels: [],
    tableOverflows: [],
    tinyText: [],
    failedFonts: [],
    blankPage: false,
    domSummary: {},
  };

  const textLen = (body ? body.innerText || '' : '').trim().length;
  const visibleImgs = Array.from(document.querySelectorAll('img')).filter(isActuallyVisible).length;
  const visibleSvgs = Array.from(document.querySelectorAll('svg')).filter(isActuallyVisible).length;
  findings.blankPage = textLen < 12 && visibleImgs === 0 && visibleSvgs === 0;
  findings.domSummary = {
    totalElements: document.querySelectorAll('*').length,
    headingCount: document.querySelectorAll('h1,h2,h3,h4,h5,h6').length,
    interactiveCount: document.querySelectorAll('a[href],button,input,select,textarea').length,
    imageCount: document.querySelectorAll('img').length,
    textLength: textLen,
  };

  // 1. Overflowing elements
  if (findings.horizontalOverflowPx > 2) {
    const all = Array.from(document.querySelectorAll('body *'));
    for (const el of all) {
      if (!isActuallyVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 2 && r.width > 12) {
        // Skip if parent already clips overflow-x
        const p = el.parentElement;
        if (p && ['hidden', 'clip', 'auto', 'scroll'].includes(window.getComputedStyle(p).overflowX)) continue;
        findings.overflowOffenders.push({
          selector: cssSelector(el),
          tag: el.tagName.toLowerCase(),
          overflowPx: Math.round(r.right - vw),
          box: rectBox(el),
          html: el.outerHTML.slice(0, 220),
          inNav: !!el.closest('nav, header'),
        });
        if (findings.overflowOffenders.length >= 6) break;
      }
    }
  }

  // 2. Broken images
  for (const img of document.querySelectorAll('img')) {
    const style = window.getComputedStyle(img);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    if (img.complete && img.naturalWidth === 0) {
      const r = img.getBoundingClientRect();
      findings.brokenImages.push({
        selector: cssSelector(img),
        src: (img.getAttribute('src') || '').slice(0, 250),
        alt: img.getAttribute('alt') || '',
        box: r.width > 0 && r.height > 0 ? rectBox(img) : { x: Math.max(0, r.left), y: Math.max(0, r.top), width: 48, height: 48 },
        html: img.outerHTML.slice(0, 220),
      });
    }
  }

  // 3. Clipped text (scrollWidth > clientWidth or scrollHeight > clientHeight inside overflow:hidden)
  const textCandidates = Array.from(document.querySelectorAll('p, span, a, button, h1, h2, h3, h4, li, label, div'));
  for (const el of textCandidates) {
    if (!isActuallyVisible(el)) continue;
    if (el.children.length > 0 && el.tagName.toLowerCase() === 'div') continue;
    const txt = (el.innerText || '').trim();
    if (txt.length < 4) continue;
    const style = window.getComputedStyle(el);
    if (style.textOverflow === 'ellipsis') continue; // Intentional truncation
    const clipX = (style.overflowX === 'hidden' || style.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 6 && el.clientWidth > 20;
    const clipY = (style.overflowY === 'hidden' || style.overflowY === 'clip') && el.scrollHeight > el.clientHeight + 6 && el.clientHeight > 10;
    if (clipX || clipY) {
      findings.clippedText.push({
        selector: cssSelector(el),
        text: txt.slice(0, 100),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        box: rectBox(el),
        html: el.outerHTML.slice(0, 200),
      });
      if (findings.clippedText.length >= 6) break;
    }
  }

  // 4. Overlapping interactive controls / text blocks
  const interactives = Array.from(document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea'))
    .filter(el => {
      if (!isActuallyVisible(el)) return false;
      const st = window.getComputedStyle(el);
      if (st.pointerEvents === 'none') return false;
      const r = el.getBoundingClientRect();
      return r.top < vh && r.bottom > 0 && r.left < vw && r.right > 0;
    });

  for (let i = 0; i < interactives.length; i++) {
    const a = interactives[i];
    const ra = a.getBoundingClientRect();
    for (let j = i + 1; j < interactives.length; j++) {
      const b = interactives[j];
      if (a.contains(b) || b.contains(a)) continue;
      const rb = b.getBoundingClientRect();
      const ix = Math.max(0, Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left));
      const iy = Math.max(0, Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top));
      if (ix > 6 && iy > 6) {
        const minArea = Math.min(ra.width * ra.height, rb.width * rb.height);
        if (minArea > 0 && (ix * iy) / minArea > 0.15) {
          findings.overlaps.push({
            selectorA: cssSelector(a),
            selectorB: cssSelector(b),
            textA: (a.innerText || a.getAttribute('aria-label') || a.tagName).trim().slice(0, 40),
            textB: (b.innerText || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 40),
            box: rectBox(a),
            overlapAreaPct: Math.round(((ix * iy) / minArea) * 100),
          });
          if (findings.overlaps.length >= 5) break;
        }
      }
    }
    if (findings.overlaps.length >= 5) break;
  }

  // 5. Sticky / fixed occlusion of interactive elements (elementFromPoint check)
  for (const el of interactives.slice(0, 40)) {
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > vh || r.left < 0 || r.right > vw) continue;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
      const hitStyle = window.getComputedStyle(hit);
      // Skip invisible overlays or inside closed modals
      if (hitStyle.pointerEvents === 'none') continue;
      findings.stickyOcclusions.push({
        targetSelector: cssSelector(el),
        targetText: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 50),
        occluderSelector: cssSelector(hit),
        box: rectBox(el),
      });
      if (findings.stickyOcclusions.length >= 4) break;
    }
  }

  // 6. Small mobile tap targets (< 24x24px)
  if (vw <= 480) {
    for (const el of interactives) {
      const r = el.getBoundingClientRect();
      if (r.width < 24 || r.height < 24) {
        findings.smallTargets.push({
          selector: cssSelector(el),
          text: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40),
          width: Math.round(r.width),
          height: Math.round(r.height),
          box: rectBox(el),
        });
        if (findings.smallTargets.length >= 6) break;
      }
    }
  }

  // 7. Color contrast check on visible text elements
  const contrastNodes = Array.from(document.querySelectorAll('h1,h2,h3,h4,p,a,button,label,span'))
    .filter(el => {
      if (!isActuallyVisible(el)) return false;
      const directText = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
      return directText;
    }).slice(0, 80);

  for (const el of contrastNodes) {
    const style = window.getComputedStyle(el);
    if (style.backgroundImage && style.backgroundImage !== 'none') continue; // avoid false positives on gradient/photo hero text
    const fg = parseRgba(style.color);
    const bg = effectiveBg(el);
    if (!fg || !bg || fg[3] < 0.5) continue;
    const ratio = contrastRatio(fg, bg);
    const fontSize = parseFloat(style.fontSize || '16');
    const isBold = parseInt(style.fontWeight || '400', 10) >= 700;
    const isLarge = fontSize >= 24 || (isBold && fontSize >= 18.66);
    const minReq = isLarge ? 3.0 : 4.5;
    if (ratio < minReq) {
      findings.contrastIssues.push({
        selector: cssSelector(el),
        text: (el.innerText || '').trim().slice(0, 60),
        ratio: Math.round(ratio * 100) / 100,
        required: minReq,
        color: style.color,
        backgroundColor: `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`,
        fontSize: Math.round(fontSize),
        box: rectBox(el),
      });
      if (findings.contrastIssues.length >= 6) break;
    }
  }

  // 8. Missing form labels
  for (const inp of document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea')) {
    if (!isActuallyVisible(inp)) continue;
    const id = inp.id;
    const hasForLabel = id ? !!document.querySelector(`label[for="${CSS.escape(id)}"]`) : false;
    const wrappedLabel = !!inp.closest('label');
    const hasAria = !!(inp.getAttribute('aria-label') || inp.getAttribute('aria-labelledby'));
    if (!hasForLabel && !wrappedLabel && !hasAria) {
      findings.missingLabels.push({
        selector: cssSelector(inp),
        inputType: inp.getAttribute('type') || inp.tagName.toLowerCase(),
        placeholder: inp.getAttribute('placeholder') || '',
        box: rectBox(inp),
        html: inp.outerHTML.slice(0, 200),
      });
      if (findings.missingLabels.length >= 6) break;
    }
  }

  // 9. Tables extending beyond container/viewport without horizontal scroll wrapper
  for (const tbl of document.querySelectorAll('table')) {
    if (!isActuallyVisible(tbl)) continue;
    const r = tbl.getBoundingClientRect();
    const p = tbl.parentElement;
    const pStyle = p ? window.getComputedStyle(p) : null;
    const hasScrollWrap = pStyle && ['auto', 'scroll'].includes(pStyle.overflowX);
    if (!hasScrollWrap && r.right > vw + 4) {
      findings.tableOverflows.push({
        selector: cssSelector(tbl),
        tableWidth: Math.round(r.width),
        viewportWidth: vw,
        box: rectBox(tbl),
      });
      if (findings.tableOverflows.length >= 4) break;
    }
  }

  // 10. Unreadable tiny body text (< 11px)
  for (const el of document.querySelectorAll('p, li, td, label, span')) {
    if (!isActuallyVisible(el)) continue;
    const txt = (el.innerText || '').trim();
    if (txt.length < 18) continue;
    const fs = parseFloat(window.getComputedStyle(el).fontSize || '16');
    if (fs > 0 && fs < 11) {
      findings.tinyText.push({
        selector: cssSelector(el),
        fontSize: Math.round(fs * 10) / 10,
        text: txt.slice(0, 60),
        box: rectBox(el),
      });
      if (findings.tinyText.length >= 4) break;
    }
  }

  // 11. Failed font faces
  try {
    if (document.fonts && document.fonts.size > 0) {
      for (const f of document.fonts) {
        if (f.status === 'error') {
          findings.failedFonts.push({ family: f.family, weight: f.weight, style: f.style });
        }
      }
    }
  } catch (_) {}

  return findings;
}
"""


def run_dom_detectors(
    page: Page,
    page_url: str,
    device: DeviceSpec,
    image_width: int,
    image_height: int,
    telemetry: dict[str, list[dict[str, Any]]],
) -> tuple[list[DetectedIssue], dict[str, Any]]:
    raw = page.evaluate(DOM_AUDIT_SCRIPT) or {}
    issues: list[DetectedIssue] = []

    from urllib.parse import urlparse
    page_path = urlparse(page_url).path or "/"

    # 1. Blank page detection
    if raw.get("blankPage"):
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("visual", "blank_page", "body", page_path, device.name),
                title="Page renders blank or near-empty content",
                category="visual",
                severity="critical",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="body",
                explanation="The page rendered with almost no visible text, images, or vector graphics.",
                why_it_matters="Visitors see an empty screen, usually caused by a crashed frontend bundle or failed data fetch.",
                expected_behavior="Meaningful page content should render visibly inside the viewport.",
                observed_behavior=f"Visible text length was {raw.get('domSummary', {}).get('textLength', 0)} characters.",
                reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}."],
                evidence=raw.get("domSummary", {}),
                bounding_box=normalize_bounding_box({"x": 0, "y": 0, "width": device.width, "height": device.height}, image_width, image_height),
                suggested_fix="Check browser console errors and runtime hydration failures preventing the root component from mounting.",
            )
        )

    # 2. Horizontal overflow
    overflow_px = int(raw.get("horizontalOverflowPx", 0) or 0)
    offenders = raw.get("overflowOffenders", [])
    if overflow_px > 2:
        first = offenders[0] if offenders else {}
        sel = first.get("selector", "html")
        in_nav = bool(first.get("inNav"))
        cat = "responsive" if device.is_mobile else "layout"
        title = (
            f"Mobile navigation overflows viewport by {overflow_px}px"
            if (device.is_mobile and in_nav)
            else f"Horizontal page overflow ({overflow_px}px wider than {device.width}px viewport)"
        )
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint(cat, "horizontal_overflow", sel, page_path, device.name),
                title=title,
                category=cat,
                severity="high" if device.is_mobile else "medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Content extends {overflow_px}px beyond the {device.width}px viewport width, forcing horizontal scrolling.",
                why_it_matters="Horizontal scrolling makes mobile and smaller screens awkward to read and signals a broken responsive container.",
                expected_behavior=f"All layout containers should fit cleanly within {device.width}px.",
                observed_behavior=f"document.documentElement.scrollWidth exceeds window.innerWidth by {overflow_px}px.",
                reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}.", f"Inspect element `{sel}`."],
                evidence={"overflow_px": overflow_px, "offenders": offenders[:3]},
                bounding_box=normalize_bounding_box(first.get("box"), image_width, image_height),
                suggested_fix="Replace fixed pixel widths with responsive units (max-width: 100%, min-width: 0 on flex/grid children, or flex-wrap: wrap).",
            )
        )

    # 3. Broken images
    for img in raw.get("brokenImages", []):
        sel = img.get("selector", "img")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("visual", "broken_image", sel, page_path, device.name),
                title=f"Broken image fails to load ({img.get('src', 'unknown')[:45]})",
                category="visual",
                severity="high",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Image `{img.get('src')}` finished loading with naturalWidth = 0.",
                why_it_matters="Broken image placeholders degrade user trust and leave visual gaps.",
                expected_behavior="Image asset loads with valid dimensions.",
                observed_behavior="Image rendered with 0 natural width.",
                reproduction_steps=[f"Navigate to {page_url}.", f"Inspect `{sel}`."],
                evidence=img,
                bounding_box=normalize_bounding_box(img.get("box"), image_width, image_height),
                suggested_fix="Verify the image file exists at the referenced URL/path and returns HTTP 200 with an image Content-Type.",
            )
        )

    # 4. Overlapping interactive controls
    for ov in raw.get("overlaps", []):
        sel = ov.get("selectorA", "button")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("layout", "element_overlap", f"{sel}|{ov.get('selectorB')}", page_path, device.name),
                title=f"Interactive elements overlap ({ov.get('textA') or 'control'} & {ov.get('textB') or 'control'})",
                category="layout",
                severity="high",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"`{sel}` overlaps `{ov.get('selectorB')}` by ~{ov.get('overlapAreaPct')}% at {device.width}x{device.height}.",
                why_it_matters="Overlapping buttons or links intercept clicks and confuse users.",
                expected_behavior="Interactive controls should have clear separation without overlapping hit areas.",
                observed_behavior=f"Bounding boxes intersect by {ov.get('overlapAreaPct')}%.",
                reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}.", f"Compare `{sel}` and `{ov.get('selectorB')}`."],
                evidence=ov,
                bounding_box=normalize_bounding_box(ov.get("box"), image_width, image_height),
                suggested_fix="Add flex/grid gap or remove conflicting negative margins / absolute positioning.",
            )
        )

    # 5. Clipped text
    for clip in raw.get("clippedText", []):
        sel = clip.get("selector", "")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("layout", "clipped_text", sel, page_path, device.name),
                title=f"Text clipped inside overflow-hidden container",
                category="layout",
                severity="medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Text (`{clip.get('text', '')[:45]}...`) overflows its container bounds and is clipped without ellipsis.",
                why_it_matters="Cut-off labels or headings hide critical information from users.",
                expected_behavior="Text should wrap cleanly or resize to fit its container.",
                observed_behavior=f"Content size ({clip.get('scrollWidth')}x{clip.get('scrollHeight')}) exceeds box ({clip.get('clientWidth')}x{clip.get('clientHeight')}).",
                reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}.", f"Inspect `{sel}`."],
                evidence=clip,
                bounding_box=normalize_bounding_box(clip.get("box"), image_width, image_height),
                suggested_fix="Remove fixed height/width constraints or allow text wrapping (`white-space: normal; overflow-wrap: anywhere`).",
            )
        )

    # 6. Sticky / covered controls
    for occ in raw.get("stickyOcclusions", []):
        sel = occ.get("targetSelector", "")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("layout", "sticky_occlusion", sel, page_path, device.name),
                title=f"Interactive control covered by another element (`{occ.get('occluderSelector', '')[:30]}`)",
                category="layout",
                severity="high",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Center point of `{sel}` ({occ.get('targetText')}) is covered by `{occ.get('occluderSelector')}`.",
                why_it_matters="Users cannot click buttons or inputs that sit behind a sticky header, banner, or misaligned layer.",
                expected_behavior="Interactive controls should be topmost at their clickable center.",
                observed_behavior=f"document.elementFromPoint resolved to `{occ.get('occluderSelector')}` instead of `{sel}`.",
                reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}.", f"Try clicking `{sel}`."],
                evidence=occ,
                bounding_box=normalize_bounding_box(occ.get("box"), image_width, image_height),
                suggested_fix="Adjust z-index layering, add top padding/scroll-margin below sticky headers, or reposition the covering layer.",
            )
        )

    # 7. Small mobile tap targets
    for tgt in raw.get("smallTargets", []):
        sel = tgt.get("selector", "")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("responsive", "small_tap_target", sel, page_path, device.name),
                title=f"Mobile tap target too small ({tgt.get('width')}x{tgt.get('height')}px)",
                category="responsive",
                severity="medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Interactive control `{sel}` measures {tgt.get('width')}x{tgt.get('height')}px, below the 24x24px WCAG minimum.",
                why_it_matters="Tiny buttons and links cause mis-taps on touchscreens.",
                expected_behavior="Touch targets should be at least 24x24px (ideally 44x44px).",
                observed_behavior=f"Measured {tgt.get('width')}x{tgt.get('height')}px.",
                reproduction_steps=[f"Open {page_url} on mobile ({device.width}x{device.height}).", f"Inspect `{sel}`."],
                evidence=tgt,
                bounding_box=normalize_bounding_box(tgt.get("box"), image_width, image_height),
                suggested_fix="Increase padding or set `min-width: 44px; min-height: 44px` on mobile interactive controls.",
            )
        )

    # 8. Color contrast
    for con in raw.get("contrastIssues", []):
        sel = con.get("selector", "")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("visual", "low_contrast", sel, page_path),
                title=f"Low text contrast ({con.get('ratio')}:1 vs {con.get('required')}:1 required)",
                category="visual",
                severity="medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Text `{con.get('text')}` has {con.get('color')} on {con.get('backgroundColor')} ({con.get('ratio')}:1).",
                why_it_matters="Low contrast text is hard to read on mobile screens, sunlight, and for users with low vision.",
                expected_behavior=f"Contrast ratio should be at least {con.get('required')}:1.",
                observed_behavior=f"Computed contrast ratio is {con.get('ratio')}:1.",
                reproduction_steps=[f"Inspect `{sel}` on {page_url}."],
                evidence=con,
                bounding_box=normalize_bounding_box(con.get("box"), image_width, image_height),
                suggested_fix="Darken or lighten the text/background token until contrast meets WCAG AA (>= 4.5:1 normal, >= 3:1 large).",
            )
        )

    # 9. Missing form labels
    for lbl in raw.get("missingLabels", []):
        sel = lbl.get("selector", "input")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("accessibility", "missing_form_label", sel, page_path),
                title=f"Form input missing accessible label ({lbl.get('inputType')})",
                category="accessibility",
                severity="high",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Form field `{sel}` has no associated `<label for=...>`, wrapping `<label>`, or ARIA label.",
                why_it_matters="Screen readers and password managers cannot reliably identify unlabeled fields.",
                expected_behavior="Every visible input should have a programmatically associated `<label>`.",
                observed_behavior="No label or aria-label found.",
                reproduction_steps=[f"Open {page_url}.", f"Inspect `{sel}`."],
                evidence=lbl,
                bounding_box=normalize_bounding_box(lbl.get("box"), image_width, image_height),
                suggested_fix="Add a visible `<label for=\"...\">` matching the input's `id`.",
            )
        )

    # 9b. Overflowing tables
    for tbl in raw.get("tableOverflows", []):
        sel = tbl.get("selector", "table")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("responsive", "table_overflow", sel, page_path, device.name),
                title=f"Table extends beyond viewport ({tbl.get('tableWidth')}px > {tbl.get('viewportWidth')}px)",
                category="responsive",
                severity="medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Table `{sel}` has width {tbl.get('tableWidth')}px without an `overflow-x: auto` wrapper at {device.width}px.",
                why_it_matters="Wide data tables push mobile layouts off-screen unless wrapped or stacked.",
                expected_behavior="Tables should adapt or scroll inside their own container.",
                observed_behavior=f"Table right edge exceeds {device.width}px viewport.",
                reproduction_steps=[f"Open {page_url} at {device.width}x{device.height}."],
                evidence=tbl,
                bounding_box=normalize_bounding_box(tbl.get("box"), image_width, image_height),
                suggested_fix="Wrap the table in a container with `overflow-x: auto; max-width: 100%;` or use responsive cards on mobile.",
            )
        )

    # 9c. Tiny unreadable text
    for tt in raw.get("tinyText", []):
        sel = tt.get("selector", "p")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("responsive", "tiny_text", sel, page_path, device.name),
                title=f"Unreadable small text ({tt.get('fontSize')}px)",
                category="responsive",
                severity="low",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector=sel,
                explanation=f"Text inside `{sel}` renders at {tt.get('fontSize')}px, below a comfortable 12px–14px minimum.",
                why_it_matters="Very small copy strains readability, especially on mobile devices.",
                expected_behavior="Body and label copy should render at >= 12px (ideally 14px–16px).",
                observed_behavior=f"Computed font-size is {tt.get('fontSize')}px.",
                reproduction_steps=[f"Open {page_url} at {device.width}x{device.height} and inspect `{sel}`."],
                evidence=tt,
                bounding_box=normalize_bounding_box(tt.get("box"), image_width, image_height),
                suggested_fix="Increase computed `font-size` to at least `0.875rem` (14px).",
            )
        )

    # 9d. Failed web fonts
    for ff in raw.get("failedFonts", [])[:3]:
        fam = ff.get("family", "web-font")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("visual", "failed_font", fam, page_path),
                title=f"Web font failed to load ({fam})",
                category="visual",
                severity="medium",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="head",
                explanation=f"Font face `{fam}` (weight {ff.get('weight')}) reported loading status `error`.",
                why_it_matters="Failed font loads cause fallback typography and layout shifts.",
                expected_behavior="Declared web fonts should load cleanly or gracefully fall back.",
                observed_behavior=f"`document.fonts` reported error for `{fam}`.",
                reproduction_steps=[f"Open {page_url} and inspect Network/Fonts in DevTools."],
                evidence=ff,
                bounding_box=None,
                suggested_fix="Verify the font file URL/CORS headers or host the `.woff2` font reliably.",
            )
        )

    # 10. Console errors & uncaught JS exceptions
    for err in telemetry.get("page_errors", [])[:5]:
        msg = err.get("message", "Uncaught JavaScript exception")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("functional", "page_error", msg[:60], page_path),
                title=f"Uncaught JavaScript exception: {msg[:70]}",
                category="functional",
                severity="critical",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="window",
                explanation=f"An unhandled runtime JavaScript error occurred while loading {page_url}.",
                why_it_matters="Unhandled exceptions frequently break interactive UI, state updates, or page rendering.",
                expected_behavior="Zero uncaught runtime exceptions during page load.",
                observed_behavior=msg,
                reproduction_steps=[f"Open {page_url} with browser DevTools Console open."],
                evidence=err,
                bounding_box=None,
                suggested_fix="Inspect the stack trace / error message and guard null references or failed async calls.",
            )
        )

    for ce in telemetry.get("console_errors", [])[:5]:
        txt = ce.get("text", "Console error")
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("functional", "console_error", txt[:60], page_path),
                title=f"Browser console error: {txt[:70]}",
                category="functional",
                severity="high",
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="console",
                explanation=f"Console error logged on {page_url}: {txt}",
                why_it_matters="Console errors often indicate failed API calls, hydration mismatches, or broken assets.",
                expected_behavior="No console.error logs during normal page load.",
                observed_behavior=txt,
                reproduction_steps=[f"Open {page_url} and inspect browser console."],
                evidence=ce,
                bounding_box=None,
                suggested_fix="Resolve the failing script, asset, or React/DOM warning shown in the console message.",
            )
        )

    # 11. Failed API / asset network requests
    seen_req_urls: set[str] = set()
    for req in telemetry.get("failed_requests", [])[:8]:
        req_url = req.get("url", "")
        if req_url in seen_req_urls:
            continue
        seen_req_urls.add(req_url)
        status = req.get("status", 0)
        rtype = req.get("resource_type", "resource")
        is_api = rtype in {"fetch", "xhr"} or "/api/" in req_url
        sev = "critical" if (is_api and status >= 500) else "high"
        issues.append(
            DetectedIssue(
                fingerprint=make_fingerprint("functional", "failed_request", f"{status}:{req_url[:80]}", page_path),
                title=f"Failed {rtype.upper()} request ({status or 'network error'}): {req_url[-55:]}",
                category="functional" if is_api else "visual",
                severity=sev,
                confidence="confirmed",
                detection_source="deterministic",
                page_url=page_url,
                device_name=device.name,
                viewport_width=device.width,
                viewport_height=device.height,
                selector="network",
                explanation=f"{req.get('method', 'GET')} `{req_url}` failed with status {status or req.get('error', 'error')}.",
                why_it_matters="Failed API or asset requests cause missing data, stuck loaders, or broken functionality.",
                expected_behavior="All page requests should return HTTP 2xx/3xx.",
                observed_behavior=f"Received status {status or req.get('error', 'network failure')}.",
                reproduction_steps=[f"Open {page_url} and check the Network tab for `{req_url}`."],
                evidence=req,
                bounding_box=None,
                suggested_fix="Check the endpoint route, CORS headers, or asset path so the server responds with HTTP 200.",
            )
        )

    return issues, raw.get("domSummary", {})
