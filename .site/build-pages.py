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
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="https://idevapp.me/img/og.jpg">
<meta property="og:type" content="{ogtype}">
<meta property="og:locale" content="th_TH">
<meta name="theme-color" content="#1d3f8b">
<link rel="icon" type="image/png" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/plugins/assets/docs.css">
<link rel="stylesheet" href="/guides/assets/guides.css">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={pub}" crossorigin="anonymous"></script>
<meta name="google-adsense-account" content="{pub}">
{jsonld}
</head>
<body>
<header>
  <div class="wrap nav">
    <a class="brand" href="/" aria-label="iDevApp หน้าแรก"><img src="/img/idevapp-logo.png" alt="iDevApp" width="46" height="40"></a>
    <ul>
      <li><a href="/#products">ผลิตภัณฑ์</a></li>
      <li><a href="/plugins/">ปลั๊กอิน WordPress</a></li>
      <li><a href="/tools/">เครื่องมือฟรี</a></li>
      <li><a href="/guides/"{cur_guides}>บทความ</a></li>
      <li><a href="/about/"{cur_about}>เกี่ยวกับเรา</a></li>
      <li><a href="/contact/"{cur_contact}>ติดต่อ</a></li>
    </ul>
    <a class="btn btn-primary" href="/contact/">ติดต่อเรา</a>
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
<script src="/tools/assets/ads.js" defer></script>
</body>
</html>
'''

AD = ('<aside class="ad-box"><p class="ad-label">โฆษณา</p><ins class="adsbygoogle" style="display:block" data-ad-client="%s" '
      'data-ad-slot="6279420467" data-ad-format="auto" data-full-width-responsive="true"></ins></aside>' % PUB)

TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
def thai_date(iso):
    d = datetime.date.fromisoformat(iso)
    return '%d %s %d' % (d.day, TH_MONTHS[d.month - 1], d.year + 543)

def build(p, guides):
    url = SITE + p['path']
    kind = p.get('kind', 'page')
    body = p['body']
    if kind == 'article':
        # one in-content ad, placed after the second section of the article (never above the first heading)
        parts = re.split(r'(?=<h2)', body)
        if len(parts) > 3: body = ''.join(parts[:3]) + AD + ''.join(parts[3:])
        related = [g for g in guides if g['path'] != p['path']][:3]
        body += ('\n<section class="related"><h2>บทความที่เกี่ยวข้อง</h2><ul>%s</ul></section>'
                 % ''.join('<li><a href="%s">%s</a></li>' % (g['path'], html.escape(g['h1'])) for g in related))
    if p['path'] == '/guides/':
        body = body.replace('{{GUIDE_LIST}}', ''.join(
            '<li class="g-card"><a href="%s"><b>%s</b><span>%s</span><small>อัปเดต %s</small></a></li>'
            % (g['path'], html.escape(g['h1']), html.escape(g['description']), thai_date(g['date'])) for g in guides))
    crumb = '<a href="/">หน้าแรก</a>'
    if kind == 'article': crumb += ' / <a href="/guides/">บทความและคู่มือ</a>'
    meta = ''
    jsonld = ''
    if kind == 'article':
        meta = '<p class="g-meta">โดย ทีมงาน iDevApp · เผยแพร่ %s%s</p>' % (
            thai_date(p['date']), (' · ปรับปรุง ' + thai_date(p['updated'])) if p.get('updated') else '')
        jsonld = ('<script type="application/ld+json">{"@context":"https://schema.org","@type":"Article","headline":%s,"description":%s,'
                  '"datePublished":"%s","dateModified":"%s","inLanguage":"th","mainEntityOfPage":"%s",'
                  '"author":{"@type":"Organization","name":"iDevApp","url":"https://idevapp.me/"},'
                  '"publisher":{"@type":"Organization","name":"iDevApp","logo":{"@type":"ImageObject","url":"https://idevapp.me/img/idevapp-logo.png"}}}</script>'
                  % (json_str(p['h1']), json_str(p['description']), p['date'], p.get('updated', p['date']), url))
    out = TPL.format(
        title=html.escape(p['title']), desc=html.escape(p['description']), url=url, pub=PUB,
        ogtype='article' if kind == 'article' else 'website', jsonld=jsonld,
        cur_guides=' aria-current="page"' if p['path'].startswith('/guides/') else '',
        cur_about=' aria-current="page"' if p['path'] == '/about/' else '',
        cur_contact=' aria-current="page"' if p['path'] == '/contact/' else '',
        crumb=crumb, eyebrow=p['eyebrow'], h1=html.escape(p['h1']), lead=p['lead'], meta=meta,
        body=body.strip(), foot_links=FOOT_LINKS)
    dst = os.path.join(ROOT, p['path'].strip('/'), 'index.html')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, 'w', encoding='utf8').write(out)
    return dst

def json_str(s):
    import json; return json.dumps(s, ensure_ascii=False)

pages = [runpy.run_path(f)['PAGE'] for f in sorted(glob.glob(os.path.join(ROOT, '.site', 'pages', '*.py')))]
guides = sorted([p for p in pages if p.get('kind') == 'article'], key=lambda g: g.get('order', 99))
for p in pages: print('built', os.path.relpath(build(p, guides), ROOT))

# sitemap: every public HTML page (Thai + English), not the admin/app screens
SKIP = ('tiwphakko/admin/', 'tiwphakko/app/', '.')
today = datetime.date.today().isoformat()
urls = []
for rel in sorted(glob.glob('**/index.html', root_dir=ROOT, recursive=True)):
    if rel.startswith(SKIP) or '/files/' in rel or rel.startswith('workers/'): continue
    path = '/' + rel[:-len('index.html')]
    src = open(os.path.join(ROOT, rel), encoding='utf8').read()
    if 'noindex' in src: continue
    urls.append(path)
xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
for u in urls:
    xml.append('  <url><loc>%s%s</loc></url>' % (SITE, u))
xml.append('</urlset>')
open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf8').write('\n'.join(xml) + '\n')
print('sitemap.xml: %d urls' % len(urls))
