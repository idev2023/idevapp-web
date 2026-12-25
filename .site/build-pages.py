#!/usr/bin/env python3
"""Builds the Thai-only content pages (about, contact, privacy, terms, guides) from .site/pages/*.py data
and writes sitemap.xml.

    python3 .site/build-pages.py

Pages share one header/footer here, so they stay consistent. Each page file in .site/pages/ defines
PAGE = dict(path, title, description, h1, eyebrow, lead, body, [date], [kind]).
"""
import glob, html, os, re, runpy, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://idevapp.me'
PUB = 'ca-pub-3825099327874088'

FOOT_LINKS = ('<nav class="foot-legal" aria-label="ข้อมูลเว็บไซต์"><a href="/about/">เกี่ยวกับเรา</a> · <a href="/guides/">บทความและคู่มือ</a> · '
              '<a href="/contact/">ติดต่อเรา</a> · <a href="/privacy/">นโยบายความเป็นส่วนตัว</a> · <a href="/terms/">ข้อกำหนดการใช้งาน</a></nav>')

TPL = '''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{ogimage}">
<meta property="og:type" content="{ogtype}">
<meta property="og:locale" content="{locale}">{hreflang}
<meta name="theme-color" content="#1d3f8b">
<link rel="icon" type="image/png" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/plugins/assets/docs.css">
<link rel="stylesheet" href="/guides/assets/guides.css?v=2">
{adloader}<meta name="google-adsense-account" content="{pub}">
{jsonld}
</head>
<body>
<header>
  <div class="wrap nav">
    <a class="brand" href="/" aria-label="iDevApp หน้าแรก"><img src="/img/idevapp-logo.png" alt="iDevApp" width="46" height="40"></a>
    <ul id="menu"><li><a href="/#products">ผลิตภัณฑ์</a></li></ul>
    {switch}<a class="btn btn-primary" href="/#contact">ขอสาธิตระบบ</a>
  </div>
</header>
<main>
<div class="chero g-hero"><div class="wrap">
  <p class="crumb">{crumb}</p>
  <span class="eyebrow">{eyebrow}</span>
  <h1>{h1}</h1>
  <p class="lead">{lead}</p>
  {meta}
</div></div>
<div class="wrap">
<article class="prose">
{body}
</article>
</div>
</main>
<footer>
  <div class="wrap foot">
    <a class="brand" href="/"><img src="/img/idevapp-logo.png" alt="iDevApp" width="39" height="34"></a>
    <div>© <span id="yr">2026</span> iDevApp</div>
    <div class="foot-c"><a href="tel:0956380007">โทร 095-638-0007</a> · <a href="https://line.me/ti/p/gq9me8enag" target="_blank" rel="noopener">LINE</a> · <a href="mailto:idevapp2023@gmail.com">idevapp2023@gmail.com</a></div>
    {foot_links}
  </div>
</footer>
<script>document.getElementById('yr').textContent = new Date().getFullYear();</script>
{adfill}</body>
</html>
'''

# ads run only on articles; the other pages here (about, contact, legal, guide list) carry the account meta tag alone
AD_LOADER = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=%s" crossorigin="anonymous"></script>\n' % PUB
AD_FILL = '<script src="/tools/assets/ads.js" defer></script>\n'

# byline and author box of every article
AUTHOR = 'ทีม iDevApp'
AUTHOR_ROLE = 'ทีมพัฒนาระบบและดูแลความปลอดภัยไซเบอร์'
AUTHOR_BOX = ('<aside class="g-author"><img src="/img/idevapp-logo.png" alt="" width="56" height="49"><div><p><b>ทีม iDevApp</b> พัฒนาระบบงานให้องค์กร สถานพยาบาล และธุรกิจในประเทศไทย '
              'บทความเขียนจากประสบการณ์พัฒนาระบบ ดูแลเครือข่าย และความปลอดภัยไซเบอร์ในงานจริง โดยผู้เขียนถือใบรับรอง ISC2 Certified in Cybersecurity (CC)</p>'
              '<p><a href="/about/#team">เกี่ยวกับทีมผู้เขียน</a></p></div></aside>')

AD = ('<aside class="ad-box"><p class="ad-label">โฆษณา</p><ins class="adsbygoogle" style="display:block" data-ad-client="%s" '
      'data-ad-slot="6279420467" data-ad-format="auto" data-full-width-responsive="true"></ins></aside>' % PUB)


SWITCH_CSS = ('<style id="lang-sw-css">.lang-sw{display:inline-flex;border:1px solid #d6dce6;border-radius:999px;overflow:hidden;font:700 13px/1 inherit;margin:0 10px;flex:none}'
              '.lang-sw a{padding:7px 11px;color:#4b5563;text-decoration:none}.lang-sw a[aria-current]{background:#1d3f8b;color:#fff}</style>')
EN_CHROME = [('aria-label="iDevApp หน้าแรก"', 'aria-label="iDevApp home"'), ('>ขอสาธิตระบบ<', '>Request a demo<'),
             ('aria-label="ข้อมูลเว็บไซต์"', 'aria-label="Site information"'), ('>เกี่ยวกับเรา<', '>About us<'), ('>บทความและคู่มือ<', '>Guides (Thai)<'),
             ('>ติดต่อเรา<', '>Contact us<'), ('>นโยบายความเป็นส่วนตัว<', '>Privacy policy<'), ('>ข้อกำหนดการใช้งาน<', '>Terms of use<'),
             ('>โทร 095-638-0007<', '>Tel. 095-638-0007<'), ('>หน้าแรก<', '>Home<'), ('>โฆษณา<', '>Advertisement<'), ('>ผลิตภัณฑ์<', '>Products<'), ('>ปลั๊กอิน WordPress<', '>WordPress plugins<'),
             ('>ธีม WordPress<', '>WordPress themes<'), ('>เครื่องมือฟรี<', '>Free tools<'), ('>บทความ<', '>Guides (TH)<'), ('>ติดต่อ<', '>Contact<'), ('aria-label="เมนู"', 'aria-label="Menu"')]
def to_english(s):
    for a, b in EN_CHROME: s = s.replace(a, b)
    # site links go to the English pages, except the Thai-only guides and app pages
    s = re.sub(r'href="/(?!en/|guides/|tiwphakko/|img/|tools/assets/|plugins/assets/)([^"]*)"', lambda m: 'href="/en/%s"' % m.group(1), s)
    return s

TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
def thai_date(iso):
    d = datetime.date.fromisoformat(iso)
    return '%d %s %d' % (d.day, TH_MONTHS[d.month - 1], d.year + 543)

def card_img(g):
    """Card picture of an article: guides/img/card/<slug>.webp, 720x405. Every new article needs one."""
    src = '/guides/img/card/%s.webp' % g['path'].strip('/').split('/')[-1]
    if not os.path.exists(ROOT + src): raise SystemExit('missing card image: ' + src)
    return src

def build(p, guides):
    url = SITE + p['path']
    kind = p.get('kind', 'page')
    body = p['body']
    if kind == 'article':
        # one in-content ad, placed after the second section of the article (never above the first heading)
        parts = re.split(r'(?=<h2)', body)
        if len(parts) > 3: body = ''.join(parts[:3]) + AD + ''.join(parts[3:])
        related = [g for g in guides if g['path'] != p['path']][:3]
        body += '\n' + AUTHOR_BOX
        body += ('\n<section class="related"><h2>บทความที่เกี่ยวข้อง</h2><ul>%s</ul></section>'
                 % ''.join('<li><a href="%s">%s</a></li>' % (g['path'], html.escape(g['h1'])) for g in related))
    if p['path'] == '/guides/':
        body = body.replace('{{GUIDE_LIST}}', ''.join(
            '<li class="g-card"><a href="%s"><img src="%s" alt="" width="720" height="405"%s><b>%s</b><span>%s</span><small>อัปเดต %s</small></a></li>'
            % (g['path'], card_img(g), ' loading="lazy"' if i > 2 else '', html.escape(g['h1']), html.escape(g['description']), thai_date(g.get('updated', g['date']))) for i, g in enumerate(guides)))
    crumb = '<a href="/">หน้าแรก</a>'
    if kind == 'article': crumb += ' / <a href="/guides/">บทความและคู่มือ</a>'
    meta = ''
    jsonld = ''
    pic = re.search(r'<img src="(/[^"]+)"', p['body'])
    og_image = SITE + (pic.group(1) if kind == 'article' and pic else '/img/og.jpg')
    if kind == 'article':
        meta = '<p class="g-meta">เขียนโดย <a href="/about/#team">%s</a> · %s<br>เผยแพร่ %s%s</p>' % (
            AUTHOR, AUTHOR_ROLE,
            thai_date(p['date']), (' · ปรับปรุง ' + thai_date(p['updated'])) if p.get('updated') else '')
        jsonld = ('<script type="application/ld+json">{"@context":"https://schema.org","@type":"Article","headline":%s,"description":%s,'
                  '"datePublished":"%s","dateModified":"%s","inLanguage":"th","mainEntityOfPage":"%s",'
                  '"author":{"@type":"Organization","name":"ทีม iDevApp","url":"https://idevapp.me/about/#team"},"image":"%s",'
                  '"publisher":{"@type":"Organization","name":"iDevApp","logo":{"@type":"ImageObject","url":"https://idevapp.me/img/idevapp-logo.png"}}}</script>'
                  % (json_str(p['h1']), json_str(p['description']), p['date'], p.get('updated', p['date']), url, og_image))
    lang = p.get('lang', 'th')
    pair = EN_OF.get(p['path']) or p.get('th_path')
    hreflang = switch = ''
    if not pair and lang == 'th':  # Thai-only page: EN goes to the English home page
        switch = SWITCH_CSS + ('<nav class="lang-sw" aria-label="Language / ภาษา"><a href="%s" hreflang="th" lang="th" aria-current="true">TH</a>'
                               '<a href="/en/" hreflang="en" lang="en" title="English version not available: go to the English home page">EN</a></nav>' % p['path'])
    if pair:
        th, en = (p['path'], pair) if lang == 'th' else (pair, p['path'])
        hreflang = ('\n<link rel="alternate" hreflang="th" href="%s%s">\n<link rel="alternate" hreflang="en" href="%s%s">\n<link rel="alternate" hreflang="x-default" href="%s%s">' % (SITE, th, SITE, en, SITE, th))
        switch = SWITCH_CSS + ('<nav class="lang-sw" aria-label="Language / ภาษา"><a href="%s" hreflang="th" lang="th"%s>TH</a><a href="%s" hreflang="en" lang="en"%s>EN</a></nav>'
                  % (th, ' aria-current="true"' if lang == 'th' else '', en, ' aria-current="true"' if lang == 'en' else ''))
    out = TPL.format(
        title=html.escape(p['title']), desc=html.escape(p['description']), url=url, pub=PUB,
        ogtype='article' if kind == 'article' else 'website', jsonld=jsonld,
        ogimage=og_image, adloader=AD_LOADER if kind == 'article' else '', adfill=AD_FILL if kind == 'article' else '',
        lang=lang, locale='en_US' if lang == 'en' else 'th_TH', hreflang=hreflang, switch=switch,
        crumb=crumb, eyebrow=p['eyebrow'], h1=html.escape(p['h1']), lead=p['lead'], meta=meta,
        body=body.strip(), foot_links=FOOT_LINKS)
    out = NAV['apply'](out, pair if lang == 'en' else p['path'])
    if lang == 'en': out = to_english(out)
    dst = os.path.join(ROOT, p['path'].strip('/'), 'index.html')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, 'w', encoding='utf8').write(out)
    return dst

def json_str(s):
    import json; return json.dumps(s, ensure_ascii=False)

EN_OF = {}
NAV = runpy.run_path(os.path.join(ROOT, '.site', 'apply-nav.py'))
pages = [runpy.run_path(f)['PAGE'] for f in sorted(glob.glob(os.path.join(ROOT, '.site', 'pages', '*.py')))]
for p in pages:
    if p.get('th_path'): EN_OF[p['th_path']] = p['path']
guides = sorted([p for p in pages if p.get('kind') == 'article'], key=lambda g: g.get('order', 99))
for p in pages: print('built', os.path.relpath(build(p, guides), ROOT))

# latest articles on the Thai home page (between the guides:start / guides:end marks)
FEATURED = ['/guides/continuous-paper-setup/', '/guides/running-event-registration/', '/guides/print-bridge/', '/guides/pdf-privacy/', '/guides/qr-code-print/', '/guides/edit-thai-text-pdf/']
cards = []
for path in FEATURED:
    g = next(x for x in guides if x['path'] == path)
    cards.append('<li><a href="%s"><img src="%s" alt="" width="720" height="405" loading="lazy"><b>%s</b><span>%s</span><small>อัปเดต %s</small></a></li>'
                 % (path, card_img(g), html.escape(g['h1']), html.escape(g['lead']), thai_date(g.get('updated', g['date']))))
home = os.path.join(ROOT, 'index.html')
s = open(home, encoding='utf8').read()
s = re.sub(r'(<!-- guides:start -->).*?(<!-- guides:end -->)', lambda m: m.group(1) + '\n' + '\n'.join(cards) + '\n' + m.group(2), s, flags=re.S)
open(home, 'w', encoding='utf8').write(s)

# lastmod only where the page has a real content date
LASTMOD = {g['path']: g.get('updated', g['date']) for g in guides}
LASTMOD['/guides/'] = max(LASTMOD.values())

# sitemap: every public HTML page (Thai + English), not the admin/app screens
SKIP = ('tiwphakko/admin/', 'tiwphakko/app/', '.')
urls = []
for rel in sorted(glob.glob('**/index.html', root_dir=ROOT, recursive=True)):
    if rel.startswith(SKIP) or '/files/' in rel or rel.startswith('workers/'): continue
    path = '/' + rel[:-len('index.html')]
    src = open(os.path.join(ROOT, rel), encoding='utf8').read()
    if 'noindex' in src: continue
    urls.append(path)
xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
for u in urls:
    xml.append('  <url><loc>%s%s</loc>%s</url>' % (SITE, u, '<lastmod>%s</lastmod>' % LASTMOD[u] if u in LASTMOD else ''))
xml.append('</urlset>')
open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf8').write('\n'.join(xml) + '\n')
print('sitemap.xml: %d urls' % len(urls))
