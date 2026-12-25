/* แบนเนอร์ AdSense ของเวอร์ชันเว็บ (สร้างโดย scripts/build-web.mjs) */
(() => {
  const box = document.createElement('div');
  box.id = 'webad';
  box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:20;background:var(--bg);border-top:1px solid var(--line);text-align:center;padding-bottom:env(safe-area-inset-bottom);display:none';
  box.innerHTML = '<ins class="adsbygoogle" style="display:block;width:100%;height:60px" data-ad-client="ca-pub-3825099327874088" data-ad-slot="6279420467" data-ad-format="horizontal" data-full-width-responsive="false"></ins>';
  document.body.appendChild(box);
  let pushed = false;
  window.Ads.banner = show => {
    show = !!show && !!document.querySelector('script[src*="pagead2.googlesyndication.com"]') && !(window.Member && Member.isActive());
    box.style.display = show ? 'block' : 'none';
    document.body.style.setProperty('--ad-space', show ? 'calc(62px + env(safe-area-inset-bottom))' : '0px');
    if (show && !pushed) { pushed = true; try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {} }
    // โฆษณาแนะนำเนื้อหา (Multiplex) ท้ายหน้าบทความและหน้าผลคะแนนเท่านั้น
    const route = (location.hash || '#home').slice(1).split('/')[0], view = document.getElementById('view');
    if ("3803632068" && show && (route === 'article' || route === 'result') && view && !view.querySelector('.webmx')) {
      const mx = document.createElement('div');
      mx.className = 'webmx'; mx.setAttribute('data-noread', '');
      mx.style.cssText = 'margin:18px 0 8px';
      mx.innerHTML = '<p class="small" style="margin:0 0 6px">โฆษณา</p><ins class="adsbygoogle" style="display:block" data-ad-format="autorelaxed" data-ad-client="ca-pub-3825099327874088" data-ad-slot="3803632068"></ins>';
      view.appendChild(mx);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    }
  };
})();
