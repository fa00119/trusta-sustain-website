#!/usr/bin/env python3
"""Dependency-free quality checks for Trusta's public brochure website."""
from html.parser import HTMLParser
from pathlib import Path
import sys
import json

ROOT = Path(__file__).resolve().parents[1]
PAGES = [
    "index.html", "products.html", "orbit.html", "poweros.html",
    "conform.html", "environmental-sustainability.html", "contact.html",
]
SPECIAL_LOCAL = (
    "/assets/mobile.css", "/assets/product-previews.css",
    "/assets/product-previews.js", "/assets/industrial-photography.css",
)

class Inspector(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.links = []
        self.images = []
        self.tabs = []
        self.panels = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "a":
            self.links.append(a.get("href", ""))
        if tag == "img":
            self.images.append(a)
        if a.get("role") == "tab":
            self.tabs.append(a)
        if a.get("role") == "tabpanel":
            self.panels.append(a)

errors = []
data = {}
for page in PAGES:
    source = ROOT / page
    if not source.is_file():
        errors.append(f"Missing critical page: {page}")
        continue
    html = source.read_text(encoding="utf-8")
    parser = Inspector()
    parser.feed(html)
    data[page] = (html, parser)
    if not html.lower().count('<meta name="viewport"'):
        errors.append(f"{page}: missing mobile viewport")
    if not html.lower().count('/assets/mobile.css'):
        errors.append(f"{page}: missing mobile stylesheet")
    if not html.lower().count('/assets/site.js'):
        errors.append(f"{page}: missing core site JS")
    for img in parser.images:
        if not img.get("alt") and img.get("alt") != "":
            errors.append(f"{page}: image without alt attribute")
    for href in parser.links:
        if not href or href.startswith(("http", "mailto:", "tel:", "#", "javascript:")):
            continue
        # Root-relative anchors have to point to a real local file.
        if href.startswith("/"):
            item = href.split("#", 1)[0].split("?", 1)[0].lstrip("/")
            if not item:
                continue
            # Restrict this to new commercial/product paths; legacy pages
            # may use external routing and are not rewritten here.
            if item in ["products.html", "orbit.html", "poweros.html", "conform.html", "contact.html"]:
                if not (ROOT / item).is_file():
                    errors.append(f"{page}: broken critical link {href}")

if "index.html" in data:
    html, parser = data["index.html"]
    for required in ('id="product-ui-previews"', 'trusta-photo-section', 'visual-showcase'):
        if required not in html:
            errors.append(f"Homepage missing visual module: {required}")
    expected = {
        "preview-tab-orbit": "preview-panel-orbit",
        "preview-tab-poweros": "preview-panel-poweros",
        "preview-tab-conform": "preview-panel-conform",
    }
    for tid, panel in expected.items():
        if tid not in parser.ids or panel not in parser.ids:
            errors.append(f"Homepage missing tab or panel: {tid} -> {panel}")
    if len(parser.tabs) != 3 or len(parser.panels) != 3:
        errors.append("Homepage preview tab/panel count must be three")
    for tab in parser.tabs:
        if tab.get("aria-controls") not in parser.ids:
            errors.append("Tab aria-controls points to missing panel")
    for lead_subject in ("ORBIT%20Site%20Screen%20Inquiry", "PowerOS%20Scenario%20Discussion", "CONFORM%20Evidence%20Review%20Inquiry"):
        if lead_subject not in html:
            errors.append(f"Homepage missing product inquiry CTA: {lead_subject}")
    for target in [
        "https://orbit.trusta-sustain.com/demo/orbit",
        "https://trusta-poweros-public-app-production.up.railway.app/",
        "https://trusta-conform-public-app-production.up.railway.app/",
    ]:
        if target not in html:
            errors.append(f"Homepage missing product demo link: {target}")
if "contact.html" in data:
    contact = data["contact.html"][0]
    for required in ('id="contact-email-options"', 'id="copy-growth-email"', '/assets/contact-email.js'):
        if required not in contact:
            errors.append(f"Contact page missing fallback: {required}")
if "products.html" in data and "/#product-ui-previews" not in data["products.html"][0]:
    errors.append("Products page lacks discoverable product preview link")
for name in [
    "assets/mobile.css", "assets/industrial-photography.css",
    "assets/product-previews.css", "assets/product-previews.js", "assets/contact-email.js",
]:
    if not (ROOT / name).is_file():
        errors.append(f"Missing core asset: {name}")

# Ensure the core product and brand pages retain search metadata.
class SEOInspector(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_head = False
        self.in_title = False
        self.in_schema = False
        self.titles = []
        self.meta = {}
        self.canonicals = []
        self.schema = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "head":
            self.in_head = True
        if not self.in_head:
            return
        if tag == "title":
            self.in_title = True
            self.titles.append("")
        if tag == "meta":
            key = a.get("name") or a.get("property")
            if key:
                self.meta.setdefault(key, []).append(a.get("content", ""))
        if tag == "link" and a.get("rel") == "canonical":
            self.canonicals.append(a.get("href", ""))
        if tag == "script" and a.get("type") == "application/ld+json":
            self.in_schema = True
            self.schema.append("")
    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        elif tag == "title":
            self.in_title = False
        elif tag == "script":
            self.in_schema = False
    def handle_data(self, value):
        if self.in_title:
            self.titles[-1] += value
        if self.in_schema:
            self.schema[-1] += value

seo_titles = set()
for page in ("index.html", "orbit.html", "poweros.html", "conform.html", "hydromemory.html"):
    canonical = "https://trusta-sustain.com/" + ("" if page == "index.html" else page)
    source = ROOT / page
    if not source.is_file():
        errors.append(f"SEO: missing page {page}")
        continue
    seo = SEOInspector()
    seo.feed(source.read_text(encoding="utf-8"))
    if len(seo.titles) != 1 or not seo.titles[0].strip():
        errors.append(f"SEO: {page} requires one non-empty title")
        continue
    title = seo.titles[0].strip()
    if title in seo_titles:
        errors.append(f"SEO: duplicate title on {page}")
    seo_titles.add(title)
    description = seo.meta.get("description", [])
    if len(description) != 1 or not description[0].strip():
        errors.append(f"SEO: {page} requires one non-empty description")
        continue
    if seo.canonicals != [canonical]:
        errors.append(f"SEO: {page} canonical mismatch")
    expected = {"og:title": title, "og:description": description[0], "og:url": canonical,
                "og:type": "website", "og:site_name": "Trusta Sustain"}
    for key, value in expected.items():
        if seo.meta.get(key) != [value]:
            errors.append(f"SEO: {page} missing or inconsistent {key}")
    if page == "index.html":
        try:
            nodes = [node for raw in seo.schema for node in json.loads(raw).get("@graph", [])]
            org = next(node for node in nodes if node.get("@type") == "Organization")
            website = next(node for node in nodes if node.get("@type") == "WebSite")
            if not (org.get("url") == website.get("url") == canonical
                    and org.get("@id")
                    and website.get("publisher", {}).get("@id") == org["@id"]):
                errors.append("SEO: homepage organization/site schema links are inconsistent")
        except (ValueError, TypeError, AttributeError, StopIteration):
            errors.append("SEO: homepage structured data is missing or invalid")

if errors:
    for err in errors:
        print("FAIL:", err)
    sys.exit(1)
print(f"PASS: {len(PAGES)} critical pages, mobile styles, photo/preview assets, product CTAs and accessible tabs")
