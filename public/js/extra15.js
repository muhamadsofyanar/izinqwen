(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const el = (id) => document.getElementById(id),
    box = el('biaya');
  if (!box) return;
  const { ga, pixel } = box.dataset;
  if (ga || pixel) {
    const consent = document.createElement('button');
    consent.textContent = 'Izinkan analitik kunjungan';
    box.append(consent);
    consent.onclick = () => {
      const script = (src) => {
        const s = document.createElement('script');
        s.async = true;
        s.src = src;
        document.head.append(s);
      };
      if (ga) {
        window.dataLayer = window.dataLayer || [];
        function gtag() {
          window.dataLayer.push(arguments);
        }
        gtag('js', new Date());
        gtag('config', ga);
        script('https://www.googletagmanager.com/gtag/js?id=' + ga);
      }
      if (pixel) {
        const f = (window.fbq = function () {
          f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments);
        });
        f.queue = [];
        f.loaded = true;
        f.version = '2.0';
        window._fbq = f;
        f('init', pixel);
        f('track', 'PageView');
        script('https://connect.facebook.net/en_US/fbevents.js');
      }
      consent.remove();
    };
  }
  const out = el('total15');
  try {
    for (const s of await (await fetch('/api/public/services')).json())
      el('svc15').add(new Option(s.name, s.id));
    el('quote15').onclick = async () => {
      try {
        const r = await fetch('/api/v15/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: +el('svc15').value, voucher: el('promo15').value.trim() }),
        });
        const x = await r.json();
        out.textContent = x.error || 'Estimasi jasa Rp' + x.total.toLocaleString('id-ID');
      } catch {
        out.textContent = 'Periksa koneksi';
      }
    };
  } catch {
    out.textContent = 'Katalog tidak tersedia';
  }
})();
