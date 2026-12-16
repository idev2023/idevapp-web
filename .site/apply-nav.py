#!/usr/bin/env python3
"""Gives every Thai page the same top menu (and a mobile menu button). Safe to run again.
Run before .i18n/build-en.py, which copies the menu into the English pages.

    python3 .site/apply-nav.py
"""
import glob, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ITEMS = [('/#products', 'ผลิตภัณฑ์', ('/products/',)),
         ('/plugins/', 'ปลั๊กอิน WordPress', ('/plugins/',)),
         ('/themes/', 'ธีม WordPress', ('/themes/',)),
         ('/tools/', 'เครื่องมือฟรี', ('/tools/',)),
         ('/guides/', 'บทความ', ('/guides/',)),
         ('/about/', 'เกี่ยวกับเรา', ('/about/',)),
         ('/contact/', 'ติดต่อ', ('/contact/',))]
CSS = ('<style id="site-nav-css">.nav{position:relative}.nav .brand span{display:none}.menu-btn{display:none;background:none;border:0;padding:8px;cursor:pointer;color:#262b3a;flex:none}'
       '.nav ul#menu{display:flex;gap:22px;list-style:none;margin:0 auto;padding:0}.nav ul#menu a{white-space:nowrap}'
       '@media (max-width:1180px){.nav ul#menu{gap:14px}.nav ul#menu a{font-size:14px}}'
       '@media (max-width:1060px){.nav>.btn{display:none}}'
       '@media (max-width:980px){.nav ul#menu{display:none}.nav ul#menu.open{display:flex;flex-direction:column;position:absolute;top:72px;left:0;right:0;background:#fff;'
       'padding:12px 20px 20px;gap:4px;border-bottom:1px solid #e3e7ef;box-shadow:0 12px 32px -12px rgba(20,30,60,.18);z-index:60}'
       '.nav ul#menu.open a{display:block;padding:10px 0;font-size:16px}.menu-btn{display:block}.nav .lang-sw{margin-left:auto}}</style>')
BTN = ('<button class="menu-btn" type="button" aria-label="เมนู" onclick="document.getElementById(\'menu\').classList.toggle(\'open\')">'
       '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>')
SKIP = ('en/', '.', 'tiwphakko/', 'quote/', 'i-clinic-pro/')  # own app / landing-page menus

def menu(url):
    li = []
    for href, label, cur in ITEMS:
        on = url.startswith(cur) and not (href == '/#products' and url == '/')
        li.append('      <li><a href="%s"%s>%s</a></li>' % (href, ' aria-current="page"' if on else '', label))
    return '<ul id="menu">\n' + '\n'.join(li) + '\n    </ul>'

def apply(s, url):
    m = re.search(r'<header\b.*?</header>', s, flags=re.S)
    if not m: return s
    h = re.sub(r'<ul\b[^>]*>.*?</ul>', lambda _: menu(url), m.group(0), count=1, flags=re.S)
    h = re.sub(r'\s*<button class="menu-btn".*?</button>', '', h, flags=re.S)
    h = re.sub(r'(\s*</div>\s*</header>)$', BTN + r'\1', h)
    # the main button always asks for a demo, on the home page's contact form
    h = re.sub(r'<a class="btn btn-primary" href="[^"]*">[^<]*</a>', '<a class="btn btn-primary" href="/#contact">ขอสาธิตระบบ</a>', h, count=1)
    s = s[:m.start()] + h + s[m.end():]
    s = re.sub(r'\s*<style id="site-nav-css">.*?</style>', '', s, flags=re.S)
    return s.replace('</head>', CSS + '\n</head>', 1)

if __name__ == '__main__':
    for rel in sorted(glob.glob('**/index.html', root_dir=ROOT, recursive=True)):
        if rel.startswith(SKIP) or '/files/' in rel: continue
        f = os.path.join(ROOT, rel); s = open(f, encoding='utf8').read()
        if '<header' not in s: continue
        open(f, 'w', encoding='utf8').write(apply(s, '/' + rel[:-len('index.html')]))
        print('menu', rel)
