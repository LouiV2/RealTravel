const advisoryList = document.querySelector('#advisory-ticker-list');
const advisoryStatus = document.querySelector('#advisory-ticker-status');
const advisoryToggle = document.querySelector('#advisory-scroll-toggle');
const advisoryMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const advisoryDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const advisoryRefreshMs = 5 * 60 * 1000;
let advisoryPaused = advisoryMotion.matches;
let advisoryVisible = false;
let displayedAdvisories = '';

function updateAdvisoryToggle() {
  advisoryToggle.textContent = advisoryPaused ? 'Resume scrolling' : 'Pause scrolling';
}

advisoryToggle.addEventListener('click', () => {
  advisoryPaused = !advisoryPaused;
  updateAdvisoryToggle();
});

advisoryMotion.addEventListener('change', event => {
  advisoryPaused = event.matches;
  updateAdvisoryToggle();
});

const advisoryObserver = new IntersectionObserver(([entry]) => {
  advisoryVisible = entry.isIntersecting;
});
advisoryObserver.observe(advisoryList);

setInterval(() => {
  if (!advisoryVisible || document.hidden || advisoryPaused ||
      advisoryList.matches(':hover, :focus-within')) return;
  const end = advisoryList.scrollWidth - advisoryList.clientWidth;
  if (end > 0) advisoryList.scrollLeft = advisoryList.scrollLeft >= end - 1
    ? 0
    : advisoryList.scrollLeft + 1;
}, 40);

async function advisoryWikiQuery(host, params) {
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*', ...params
  });
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Destination photos unavailable');
  return (await response.json()).query;
}

async function addAdvisoryPhotos(items) {
  const names = [...new Set(items.map(item => item.dataset.destination).filter(name => !name.includes('|')))];
  if (!names.length) return;
  const articles = await advisoryWikiQuery('en.wikivoyage.org', {
    titles: names.join('|'), redirects: '1', prop: 'revisions',
    rvprop: 'content', rvslots: 'main', rvsection: '0'
  });
  const banners = new Map();
  for (const page of articles.pages) {
    const content = page.revisions?.[0]?.slots?.main?.content ?? '';
    const file = content.match(/\{\{pagebanner\s*\|\s*(?:File:)?([^|{}\n]+\.(?:jpe?g|webp|png))\s*[|}]/i)?.[1];
    if (file && !/default banner/i.test(file)) banners.set(page.title, `File:${file.replaceAll('_', ' ')}`);
  }
  for (const { from, to } of [...(articles.normalized ?? []), ...(articles.redirects ?? [])].reverse()) {
    if (banners.has(to)) banners.set(from, banners.get(to));
  }
  if (!banners.size) return;

  const commons = await advisoryWikiQuery('commons.wikimedia.org', {
    titles: [...new Set(banners.values())].join('|'), prop: 'imageinfo',
    iiprop: 'url|extmetadata', iiurlwidth: '640', iiextmetadatafilter: 'Artist|LicenseShortName'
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
    credit.className = 'advisory-photo-credit';
    credit.href = info.descriptionurl;
    credit.target = '_blank';
    credit.rel = 'noopener';
    credit.textContent = ['Photo', author.content.textContent.trim(), info.extmetadata?.LicenseShortName?.value]
      .filter(Boolean).join(' · ');
    credit.title = credit.textContent;
    credit.hidden = true;
    const image = document.createElement('img');
    image.className = 'advisory-photo';
    image.alt = '';
    image.loading = 'lazy';
    image.addEventListener('load', () => {
      item.classList.add('has-advisory-photo');
      credit.hidden = false;
    }, { once: true });
    image.src = info.thumburl;
    item.prepend(image);
    item.append(credit);
  }
}

async function refreshAdvisories() {
  try {
    const response = await fetch('/api/advisories');
    if (!response.ok) throw new Error('Travel advisories unavailable');
    const { advisories, checkedAt } = await response.json();
    const snapshot = JSON.stringify(advisories);
    if (snapshot !== displayedAdvisories && advisoryList.matches(':focus-within') && displayedAdvisories) {
      advisoryStatus.textContent = 'New advisories available. Move focus outside the list to refresh.';
      advisoryStatus.hidden = false;
      return;
    }
    if (snapshot !== displayedAdvisories) {
      const items = advisories.map(({ name, advice, summary, updated, url }) => {
        const item = document.createElement('li');
        item.dataset.destination = name;
        const link = document.createElement('a');
        link.className = 'advisory-card-link';
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';

        const title = document.createElement('strong');
        title.textContent = name;
        const guidance = document.createElement('span');
        guidance.textContent = advice;
        const details = document.createElement('span');
        details.textContent = summary;
        const date = document.createElement('time');
        date.dateTime = updated.slice(0, 10);
        date.textContent = advisoryDate.format(new Date(date.dateTime));
        link.append(title, guidance);
        if (summary) link.append(details);
        link.append(date);
        item.append(link);
        return item;
      });
      advisoryList.replaceChildren(...items);
      advisoryList.hidden = false;
      advisoryToggle.hidden = false;
      displayedAdvisories = snapshot;
      addAdvisoryPhotos(items).catch(() => {});
    }
    document.querySelector('#advisory-checked').textContent = 'Last checked ' + new Date(checkedAt).toLocaleString();
    advisoryStatus.hidden = true;
  } catch {
    advisoryStatus.textContent = displayedAdvisories
      ? 'Live updates are temporarily unavailable. The ticker shows the last advisories retrieved.'
      : 'Travel advisories are temporarily unavailable. Use the official links above for current guidance.';
    advisoryStatus.hidden = false;
  } finally {
    advisoryTimer = setTimeout(refreshAdvisories, advisoryRefreshMs);
  }
}

let advisoryTimer;
function resumeAdvisories() {
  if (!document.hidden && advisoryTimer) {
    clearTimeout(advisoryTimer);
    advisoryTimer = undefined;
    refreshAdvisories();
  }
}
document.addEventListener('visibilitychange', resumeAdvisories);
advisoryList.addEventListener('focusout', event => {
  if (!advisoryList.contains(event.relatedTarget) && !advisoryStatus.hidden) resumeAdvisories();
});
updateAdvisoryToggle();
refreshAdvisories();
