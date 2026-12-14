/* Runs before first paint so the sky matches the clock without a flash. */
(function () {
  try {
    var t = localStorage.getItem('hs.theme') || 'night';
    var h = new Date().getHours();
    var s = t === 'auto' ? (h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'dusk' : 'night') : t;
    document.documentElement.dataset.sky = s;
    // hidden ink is on unless the person turned it off, so text never flashes readable on load
    var st = JSON.parse(localStorage.getItem('hs.settings') || '{}');
    if (st.hide !== false) document.documentElement.classList.add('hide');
  } catch (e) {
    document.documentElement.dataset.sky = 'night';
  }
})();
