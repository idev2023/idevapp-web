/* AdSense on the free tools pages: fills every <ins class="adsbygoogle"> on the page.
   The ad boxes sit below the tool, never over it. */
(function () {
  var slots = document.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status])');
  for (var i = 0; i < slots.length; i++) {
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
  }
})();
