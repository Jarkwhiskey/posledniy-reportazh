/* ------------------------------------------------------------------
   Точка входа.
------------------------------------------------------------------- */
(function () {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('view');
    try {
      const game = new window.Catacombs.Game(canvas);
      game.init();
    } catch (err) {
      console.error(err);
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
        'background:#05060a;color:#d8cfb8;font:14px "Courier New",monospace;padding:40px;text-align:center;z-index:999;';
      box.innerHTML = 'Не удалось запустить игру.<br><br>' +
        'Нужен браузер с поддержкой WebGL.<br><br><span style="color:#8d8474">' +
        String(err && err.message ? err.message : err).replace(/</g, '&lt;') + '</span>';
      document.body.appendChild(box);
    }
  });
})();
