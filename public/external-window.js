(() => {
  const dialog = document.querySelector('#external-link-window');
  const title = document.querySelector('#external-window-title');
  const frame = document.querySelector('#external-window-frame');
  const fallback = document.querySelector('#external-window-fallback');

  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest('a[target="_blank"]');
    if (!link || link.hasAttribute('download')) return;

    const url = new URL(link.href, location.href);
    if (url.protocol !== 'https:' || url.origin === location.origin) return;

    event.preventDefault();
    const site = url.hostname.replace(/^www\./, '');
    title.textContent = `Visit ${site}`;
    frame.title = `Preview of ${site}`;
    frame.src = url.href;
    fallback.href = url.href;
    dialog.showModal();
  });

  dialog.addEventListener('close', () => {
    frame.src = 'about:blank';
  });
})();
