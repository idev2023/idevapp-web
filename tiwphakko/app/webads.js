/* แบนเนอร์ AdSense ของเวอร์ชันเว็บ (สร้างโดย scripts/build-web.mjs) */
(() => {
  const box = document.createElement('div');
  box.id = 'webad';
  box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:20;background:var(--bg);border-top:1px solid var(--line);text-align:center;padding-bottom:env(safe-area-inset-bottom);display:none';
  box.innerHTML = '<ins class="adsbygoogle" style="display:block;width:100%;height:60px" data-ad-client="ca-pub-3825099327874088" data-ad-slot="6279420467" data-ad-format="horizontal" data-full-width-responsive="false"></ins>';
  document.body.appendChild(box);
  let pushed = false;
  window.Ads.banner = show => {
    show = !!show && !(window.Member && Member.isActive());
    box.style.display = show ? 'block' : 'none';
    document.body.style.setProperty('--ad-space', show ? 'calc(62px + env(safe-area-inset-bottom))' : '0px');
    if (show && !pushed) { pushed = true; try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {} }
  };
})();
