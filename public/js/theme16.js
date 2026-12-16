(() => {
  const key = 'ih.theme',
    apply = () =>
      document.documentElement.classList.toggle('ih-dark', localStorage.getItem(key) === 'dark');
  apply();
  window.addEventListener('storage', apply);
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'theme16';
    b.title = 'Mode terang / gelap';
    b.textContent = '◐';
    b.setAttribute('aria-label', b.title);
    b.onclick = () => {
      localStorage.setItem(key, localStorage.getItem(key) === 'dark' ? 'light' : 'dark');
      apply();
    };
    document.querySelector('.top-actions,header div')?.prepend(b);
    if (document.getElementById('bellDot') && 'EventSource' in window) {
      const source = new EventSource('/api/live16');
      source.onmessage = (e) => {
        document.getElementById('bellDot').hidden = Number(e.data) === 0;
      };
      window.addEventListener('pagehide', () => source.close(), { once: true });
    }
  });
})();
