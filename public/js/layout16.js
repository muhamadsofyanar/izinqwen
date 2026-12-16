(() => {
  if (!['/', '/index.html'].includes(location.pathname)) return;
  const main = document.querySelector('main'),
    style = document.createElement('style');
  document.head.append(style);
  function apply(c) {
    if (!Array.isArray(c?.order)) return;
    const list = c.order.map((id) => document.getElementById(id)).filter((x) => x?.parentNode === main);
    const marker = document.getElementById('biaya');
    if (!marker || marker.parentNode !== main) return;
    list.forEach((x) => {
      main.insertBefore(x, marker);
      x.style.display = c.hidden.includes(x.id) ? 'none' : '';
    });
    style.textContent =
      'body.public{font-size:' +
      Number(c.size) +
      'px}body.public main p{font-size:' +
      Number(c.size) +
      'px!important}' +
      (['Georgia', 'Arial', 'Montserrat'].includes(c.font)
        ? 'body.public main,body.public main :is(h1,h2,h3,p){font-family:' +
          c.font +
          ',sans-serif!important}'
        : '');
  }
  apply(JSON.parse(document.getElementById('layout16').textContent));
  window.addEventListener('message', (e) => {
    if (e.origin === location.origin && e.source === parent) apply(e.data?.layout16);
  });
})();
