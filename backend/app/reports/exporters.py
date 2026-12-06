from __future__ import annotations

import html
import io
import json
from typing import Any

from PIL import Image, ImageDraw, ImageFont


def export_report_json(report_payload: dict[str, Any]) -> bytes:
    return json.dumps(report_payload, indent=2, default=str).encode("utf-8")


def export_report_html(report_payload: dict[str, Any]) -> bytes:
    scan = report_payload["scan"]
    issues = report_payload["issues"]
    pages = report_payload["pages"]
    limitations = scan.get("limitations", [])

    def esc(val: Any) -> str:
        return html.escape(str(val or ""))

    issue_rows = []
    for idx, iss in enumerate(issues, start=1):
        sev = esc(iss.get("severity", "medium")).upper()
        issue_rows.append(
            f"""
            <article class="issue">
              <div class="issue-head">
                <span class="badge sev-{esc(iss.get('severity'))}">{sev}</span>
                <span class="badge">{esc(iss.get('category'))}</span>
                <span class="badge">{esc(iss.get('confidence'))}</span>
                <span class="meta">{esc(iss.get('device_name'))} ({esc(iss.get('viewport_width'))}x{esc(iss.get('viewport_height'))})</span>
              </div>
              <h3>{idx}. {esc(iss.get('title'))}</h3>
              <p class="url">{esc(iss.get('page_url'))} · <code>{esc(iss.get('selector'))}</code></p>
              <p>{esc(iss.get('explanation'))}</p>
              <p><strong>Expected:</strong> {esc(iss.get('expected_behavior'))}</p>
              <p><strong>Observed:</strong> {esc(iss.get('observed_behavior'))}</p>
              <p><strong>Suggested Fix:</strong> {esc(iss.get('suggested_fix'))}</p>
            </article>
            """
        )

    page_rows = "".join(
        f"<tr><td>{esc(p.get('url'))}</td><td>{esc(p.get('status_code'))}</td><td>{esc(p.get('load_time_ms'))} ms</td><td>{len(p.get('console_errors', []))}</td></tr>"
        for p in pages
    )
    lim_items = "".join(f"<li>{esc(item)}</li>" for item in limitations)

    doc = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>GhostQA Report — {esc(scan.get('target_url'))}</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0C0C0E; color: #F5F5F7; margin: 0; padding: 32px; line-height: 1.5; }}
    .wrap {{ max-width: 960px; margin: 0 auto; }}
    header {{ border-bottom: 1px solid #2A2A30; padding-bottom: 20px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: baseline; }}
    .score {{ font-size: 36px; font-weight: 700; color: #C7F36B; }}
    .grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }}
    .card {{ background: #151518; border: 1px solid #2A2A30; border-radius: 8px; padding: 14px; }}
    .label {{ color: #A1A1AA; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; }}
    .val {{ font-size: 22px; font-weight: 600; margin-top: 4px; }}
    .issue {{ background: #151518; border: 1px solid #2A2A30; border-radius: 8px; padding: 16px; margin-bottom: 12px; }}
    .issue-head {{ display: flex; gap: 8px; align-items: center; margin-bottom: 8px; flex-wrap: wrap; }}
    .badge {{ font-size: 11px; padding: 2px 8px; border-radius: 4px; border: 1px solid #2A2A30; background: #1D1D21; }}
    .sev-critical {{ color: #EF4444; border-color: #EF4444; }}
    .sev-high {{ color: #F59E0B; border-color: #F59E0B; }}
    .url, .meta {{ color: #A1A1AA; font-size: 13px; }}
    code {{ font-family: ui-monospace, monospace; background: #1D1D21; padding: 2px 6px; border-radius: 4px; }}
    table {{ width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #151518; border: 1px solid #2A2A30; }}
    th, td {{ text-align: left; padding: 10px 12px; border-bottom: 1px solid #2A2A30; font-size: 13px; }}
    th {{ color: #A1A1AA; }}
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <div class="label">GhostQA Quality Audit Report</div>
        <h1 style="margin: 6px 0 4px;">{esc(scan.get('target_url'))}</h1>
        <div class="meta">Mode: {esc(scan.get('mode'))} · Status: {esc(scan.get('status'))} · Timestamp: {esc(scan.get('completed_at') or scan.get('created_at'))}</div>
      </div>
      <div class="score">{esc(scan.get('quality_score'))}/100</div>
    </header>
    <div class="grid">
      <div class="card"><div class="label">Pages Tested</div><div class="val">{esc(scan.get('pages_tested'))}</div></div>
      <div class="card"><div class="label">Checks Run</div><div class="val">{esc(scan.get('checks_completed'))}</div></div>
      <div class="card"><div class="label">Issues Found</div><div class="val">{len(issues)}</div></div>
      <div class="card"><div class="label">Critical</div><div class="val">{esc(scan.get('critical_count'))}</div></div>
    </div>
    <h2>Discovered Pages</h2>
    <table>
      <thead><tr><th>URL</th><th>Status</th><th>Load Time</th><th>Console Errors</th></tr></thead>
      <tbody>{page_rows}</tbody>
    </table>
    <h2>Detected Issues ({len(issues)})</h2>
    {''.join(issue_rows) if issue_rows else '<div class="card">No issues detected within the tested scan scope.</div>'}
    <h2>Testing Scope & Limitations</h2>
    <div class="card"><ul>{lim_items}</ul></div>
  </div>
</body>
</html>"""
    return doc.encode("utf-8")


def export_report_pdf(report_payload: dict[str, Any]) -> bytes:
    """Renders a clean multi-page PDF report using Pillow without external binary dependencies."""
    scan = report_payload["scan"]
    issues = report_payload["issues"]
    limitations = scan.get("limitations", [])

    page_w, page_h = 1240, 1754  # A4 @ ~150dpi
    margin = 72
    bg = (12, 12, 14)
    card_bg = (21, 21, 24)
    border = (42, 42, 48)
    fg = (245, 245, 247)
    muted = (161, 161, 170)
    accent = (199, 243, 107)

    font_lg = ImageFont.load_default(size=32)
    font_md = ImageFont.load_default(size=20)
    font_sm = ImageFont.load_default(size=15)

    pages_imgs: list[Image.Image] = []

    def new_canvas() -> tuple[Image.Image, ImageDraw.ImageDraw, int]:
        im = Image.new("RGB", (page_w, page_h), bg)
        dr = ImageDraw.Draw(im)
        return im, dr, margin

    def wrap_text(text: str, width_chars: int = 88) -> list[str]:
        words = str(text or "").split()
        lines: list[str] = []
        cur = ""
        for w in words:
            if len(cur) + len(w) + 1 <= width_chars:
                cur = f"{cur} {w}".strip()
            else:
                if cur:
                    lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        return lines or [""]

    img, draw, y = new_canvas()
    draw.text((margin, y), "GhostQA — Quality Assurance Report", fill=accent, font=font_sm)
    y += 28
    draw.text((margin, y), str(scan.get("target_url", ""))[:72], fill=fg, font=font_lg)
    y += 48
    draw.text(
        (margin, y),
        f"Score: {scan.get('quality_score', 'N/A')}/100  |  Mode: {scan.get('mode')}  |  Pages: {scan.get('pages_tested')}  |  Issues: {len(issues)}",
        fill=muted,
        font=font_md,
    )
    y += 44
    draw.line([(margin, y), (page_w - margin, y)], fill=border, width=2)
    y += 28

    for idx, iss in enumerate(issues[:30], start=1):
        lines = wrap_text(iss.get("explanation", ""), 92)[:3]
        fix_lines = wrap_text(f"Fix: {iss.get('suggested_fix', '')}", 92)[:2]
        box_h = 110 + len(lines) * 22 + len(fix_lines) * 22
        if y + box_h > page_h - margin:
            pages_imgs.append(img)
            img, draw, y = new_canvas()

        draw.rectangle([margin, y, page_w - margin, y + box_h], fill=card_bg, outline=border, width=2)
        iy = y + 16
        sev = str(iss.get("severity", "medium")).upper()
        draw.text(
            (margin + 18, iy),
            f"#{idx} [{sev}] {str(iss.get('title', ''))[:68]}",
            fill=fg,
            font=font_md,
        )
        iy += 30
        draw.text(
            (margin + 18, iy),
            f"{iss.get('device_name')} ({iss.get('viewport_width')}x{iss.get('viewport_height')})  ·  {str(iss.get('selector', ''))[:60]}",
            fill=muted,
            font=font_sm,
        )
        iy += 26
        for ln in lines:
            draw.text((margin + 18, iy), ln, fill=fg, font=font_sm)
            iy += 22
        for fl in fix_lines:
            draw.text((margin + 18, iy), fl, fill=accent, font=font_sm)
            iy += 22
        y += box_h + 14

    if y + 160 > page_h - margin:
        pages_imgs.append(img)
        img, draw, y = new_canvas()

    draw.text((margin, y + 12), "Scope & Limitations", fill=fg, font=font_md)
    y += 44
    for lim in limitations[:6]:
        for ln in wrap_text(f"- {lim}", 94):
            draw.text((margin, y), ln, fill=muted, font=font_sm)
            y += 22

    pages_imgs.append(img)

    buf = io.BytesIO()
    pages_imgs[0].save(
        buf,
        format="PDF",
        resolution=150.0,
        save_all=True,
        append_images=pages_imgs[1:],
    )
    return buf.getvalue()
