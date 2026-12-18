function showDestinationPhoto(banner, place) {
  const featured = [...document.querySelectorAll('.destination[data-place]')]
    .find(card => card.dataset.place === place.name);
  const lookup = async () => {
    const title = place.name.trim().replace(/,\s*/g, ', ').replace(/(^|\s)\p{Ll}/gu, letter => letter.toUpperCase());
    const article = destinationWikiQuery('en.wikipedia.org', {
      titles: title, redirects: '1', prop: 'pageimages|pageprops',
      ppprop: 'disambiguation', pilicense: 'free', piprop: 'name|thumbnail', pithumbsize: '1600'
    }).then(query => query.pages.find(page => !page.missing && page.pageprops?.disambiguation === undefined))
      .catch(() => null);
    // Keep regional qualifiers unless the article resolves them to a canonical city.
    const guide = title.includes(',') ? (await article)?.title || title : title;
    banner.dataset.destination = guide.replace(/^(.+), ([^,]+)$/, '$1 ($2)');
    await addDestinationPhotos([banner], 1600).catch(() => {});
    if (!banner.isConnected || banner.querySelector('img')) return;

    const page = await article;
    const file = page?.pageimage;
    if (file && /\.(jpe?g|webp|png)$/i.test(file) && !/flag of|coat of arms|locator map/i.test(file)) {
      const name = 'File:' + file.replaceAll('_', ' ');
      await attachPhotos([banner], new Map([[banner.dataset.destination, name]]), 1600).catch(() => {});
      if (banner.querySelector('img')) return;
      // A Wikipedia thumbnail can still load when the Commons metadata API is down.
      if (page.thumbnail?.source && await displayPhoto(banner, {
        thumburl: page.thumbnail.source,
        descriptionurl: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file)
      })) return;
    }
    if (!banner.isConnected) return;
    const results = await destinationWikiQuery('commons.wikimedia.org', {
      generator: 'search', gsrnamespace: '6', gsrlimit: '10',
      gsrsearch: '"' + title.replaceAll(',', '') + '" filetype:bitmap',
      prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: '1600',
      iiextmetadatafilter: 'Artist|LicenseShortName'
    });
    const candidates = (results.pages || []).filter(result => {
      const info = result.imageinfo?.[0];
      return info?.width >= 900 && info.width > info.height &&
        !/flag|coat of arms|locator|\bmap\b|logo|diagram|portrait/i.test(result.title);
    }).sort((a, b) => a.index - b.index);
    for (const result of candidates.slice(0, 3)) {
      if (!banner.isConnected || await displayPhoto(banner, result.imageinfo[0])) break;
    }
  };
  if (place.name === 'Jamaica') {
    return displayPhoto(banner, {
      thumburl: '/jamaica.jpg',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Jamaica_banner.jpg',
      extmetadata: {
        Artist: { value: 'Konstantin Papushin' },
        LicenseShortName: { value: 'CC BY-SA 2.0' }
      }
    }).then(loaded => {
      if (!loaded && banner.isConnected) return lookup().catch(() => {});
    });
  }
  const url = featured?.style.getPropertyValue('--photo').match(/https:\/\/images\.unsplash\.com\/[^'")]+/)?.[0];
  if (!url && !place.image) return lookup().catch(() => {});
  const image = new Image();
  image.className = 'destination-photo';
  image.alt = '';
  image.onload = () => banner.classList.add('has-destination-photo');
  image.onerror = () => {
    image.remove();
    if (banner.isConnected) lookup().catch(() => {});
  };
  image.src = place.image || url.replace('w=750', 'w=1600');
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
    const file = content.match(/\{\{page[ _]?banner\s*\|\s*(?:File:)?([^|{}\n]+\.(?:jpe?g|webp|png))\s*[|}]/i)?.[1];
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
  for (const { from, to } of commons.normalized ?? []) {
    if (files.has(to)) files.set(from, files.get(to));
  }
  await Promise.all(items.map(item => displayPhoto(item, files.get(banners.get(item.dataset.destination)))));
}

async function displayPhoto(item, info) {
  if (!item.isConnected) return false;
  if ((info?.thumburl !== '/jamaica.jpg' && !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(info?.thumburl ?? '')) ||
      !info.descriptionurl?.startsWith('https://commons.wikimedia.org/')) return false;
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
  const banner = item.classList.contains('destination-banner');
  if (!banner) image.loading = 'lazy';
  return new Promise(resolve => {
    image.onload = () => {
      item.classList.add('has-destination-photo');
      credit.hidden = false;
      resolve(true);
    };
    image.onerror = () => {
      image.remove();
      credit.remove();
      resolve(false);
    };
    image.src = info.thumburl;
    item.prepend(image);
    item.append(credit);
  });
}
