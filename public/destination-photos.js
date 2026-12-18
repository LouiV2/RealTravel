function showDestinationPhoto(banner, place) {
  const featured = [...document.querySelectorAll('.destination[data-place]')]
    .find(card => card.dataset.place === place.name);
  const lookup = async () => {
    const title = place.name.trim().replace(/,\s*/g, ', ').replace(/(^|\s)\p{Ll}/gu, letter => letter.toUpperCase());
    // Resolve qualified names before using a city guide, e.g. Paris, Texas.
    const article = async () => {
      const query = await destinationWikiQuery('en.wikipedia.org', {
        titles: title, redirects: '1', prop: 'pageimages|pageprops',
        ppprop: 'disambiguation', pilicense: 'free', piprop: 'name'
      });
      return query.pages.find(page => !page.missing && page.pageprops?.disambiguation === undefined);
    };
    const page = title.includes(',') ? await article() : null;
    banner.dataset.destination = (page?.title || title).replace(/^(.+), ([^,]+)$/, '$1 ($2)');
    await addDestinationPhotos([banner], 1600);
    if (!banner.isConnected || banner.querySelector('img')) return;
    const file = (page || await article())?.pageimage;
    if (file && /\.(jpe?g|webp|png)$/i.test(file) && !/flag of|coat of arms|locator map/i.test(file)) {
      await attachPhotos([banner], new Map([[banner.dataset.destination, 'File:' + file.replaceAll('_', ' ')]]), 1600);
    }
  };
  const url = featured?.style.getPropertyValue('--photo').match(/https:\/\/images\.unsplash\.com\/[^'")]+/)?.[0];
  if (!url) return lookup().catch(() => {});
  const image = new Image();
  image.className = 'destination-photo';
  image.alt = '';
  image.onload = () => banner.classList.add('has-destination-photo');
  image.onerror = () => {
    image.remove();
    if (banner.isConnected) lookup().catch(() => {});
  };
  image.src = url.replace('w=750', 'w=1600');
  banner.prepend(image);
}

async function destinationWikiQuery(host, params) {
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*', ...params
  });
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Destination photos unavailable');
  return (await response.json()).query;
}

async function addDestinationPhotos(items, width = 640) {
  const names = [...new Set(items.map(item => item.dataset.destination).filter(name => !name.includes('|')))];
  if (!names.length) return;
  const articles = await destinationWikiQuery('en.wikivoyage.org', {
    titles: names.join('|'), redirects: '1', prop: 'revisions',
    rvprop: 'content', rvslots: 'main', rvsection: '0'
  });
  const banners = new Map();
  for (const page of articles.pages) {
    const content = page.revisions?.[0]?.slots?.main?.content ?? '';
    const file = content.match(/\{\{pagebanner\s*\|\s*(?:File:)?([^|{}\n]+\.(?:jpe?g|webp|png))\s*[|}]/i)?.[1];
    if (file && !/default/i.test(file)) banners.set(page.title, `File:${file.replaceAll('_', ' ')}`);
  }
  for (const { from, to } of [...(articles.normalized ?? []), ...(articles.redirects ?? [])].reverse()) {
    if (banners.has(to)) banners.set(from, banners.get(to));
  }
  if (!banners.size) return;
  await attachPhotos(items, banners, width);
}

async function attachPhotos(items, banners, width) {
  const commons = await destinationWikiQuery('commons.wikimedia.org', {
    titles: [...new Set(banners.values())].join('|'), prop: 'imageinfo',
    iiprop: 'url|extmetadata', iiurlwidth: String(width), iiextmetadatafilter: 'Artist|LicenseShortName'
  });
  const files = new Map(commons.pages.map(page => [page.title, page.imageinfo?.[0]]));
  for (const item of items) {
    if (!item.isConnected) continue;
    const info = files.get(banners.get(item.dataset.destination));
    if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(info?.thumburl ?? '') ||
        !info.descriptionurl?.startsWith('https://commons.wikimedia.org/')) continue;
    const author = document.createElement('template');
    author.innerHTML = info.extmetadata?.Artist?.value ?? '';
    const credit = document.createElement('a');
    credit.className = 'destination-photo-credit';
    credit.href = info.descriptionurl;
    credit.target = '_blank';
    credit.rel = 'noopener';
    credit.textContent = ['Photo', author.content.textContent.trim(), info.extmetadata?.LicenseShortName?.value]
      .filter(Boolean).join(' · ');
    credit.title = credit.textContent;
    credit.hidden = true;
    const image = document.createElement('img');
    image.className = 'destination-photo';
    image.alt = '';
    image.loading = 'lazy';
    image.addEventListener('load', () => {
      item.classList.add('has-destination-photo');
      credit.hidden = false;
    }, { once: true });
    image.addEventListener('error', () => image.remove(), { once: true });
    image.src = info.thumburl;
    item.prepend(image);
    item.append(credit);
  }
}
