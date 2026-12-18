(() => {
  const layers = [
    document.querySelector('#hero-photo-a'),
    document.querySelector('#hero-photo-b')
  ];
  const locationOutput = document.querySelector('#hero-photo-location');
  const authorWrap = document.querySelector('#hero-photo-author-wrap');
  const authorOutput = document.querySelector('#hero-photo-author');
  const sourceLink = document.querySelector('#hero-photo-source');
  const licenseLink = document.querySelector('#hero-photo-license');
  const statusOutput = document.querySelector('#hero-photo-status');
  const toggle = document.querySelector('#hero-photo-toggle');
  const regions = [
    ['Kyoto Japan', 'Seoul South Korea', 'Hanoi Vietnam'],
    ['Venice Italy', 'Paris France', 'Athens Greece'],
    ['Marrakech Morocco', 'Cape Town South Africa', 'Cairo Egypt'],
    ['Machu Picchu Peru', 'Rio de Janeiro Brazil', 'Mexico City Mexico'],
    ['Sydney Australia', 'Queenstown New Zealand', 'Suva Fiji']
  ];

  let slides = [];
  let failedSlides = new Set();
  let imageLoads = new Map();
  let currentIndex = -1;
  let activeLayer = 0;
  let timer;
  let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function choose(items) {
    return items[Math.floor(Math.random() * items.length)];
  }

  function randomize(items) {
    return items
      .map(item => ({ item, sort: Math.random() }))
      .sort((a, b) => a.sort - b.sort)
      .map(entry => entry.item);
  }

  function isTrustedUrl(value, allowedHosts) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && allowedHosts.includes(url.hostname);
    } catch {
      return false;
    }
  }

  function plainText(value) {
    const parsed = new DOMParser().parseFromString(value || '', 'text/html');
    return (parsed.body.textContent || '').trim();
  }

  async function findPhoto(location) {
    const api = new URL('https://commons.wikimedia.org/w/api.php');
    const parameters = {
      action: 'query',
      generator: 'search',
      gsrsearch: `${location.replace(',', '')} filetype:bitmap`,
      gsrnamespace: '6',
      gsrlimit: '12',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata|mime|size',
      iiurlwidth: '1600',
      format: 'json',
      origin: '*'
    };
    for (const [key, value] of Object.entries(parameters)) {
      api.searchParams.set(key, value);
    }

    const response = await fetch(api);
    if (!response.ok) throw new Error(`Wikimedia Commons returned ${response.status}.`);
    const data = await response.json();
    if (data.error) throw new Error(data.error.info || 'Wikimedia Commons search failed.');

    const candidates = Object.values(data.query?.pages || {})
      .map(page => {
        const info = page.imageinfo?.[0];
        if (!info || !info.mime?.startsWith('image/')) return null;
        if (!isTrustedUrl(info.thumburl, ['thumb.wikimedia.org', 'upload.wikimedia.org'])) return null;
        if (!isTrustedUrl(info.descriptionurl, ['commons.wikimedia.org'])) return null;
        if (info.thumbwidth < 900 || info.thumbheight < 500) return null;
        return {
          location,
          image: info.thumburl,
          source: info.descriptionurl,
          author: plainText(info.extmetadata?.Artist?.value) || 'Creator not listed',
          license: plainText(info.extmetadata?.LicenseShortName?.value),
          licenseUrl: info.extmetadata?.LicenseUrl?.value
        };
      })
      .filter(Boolean);

    return candidates.length ? choose(candidates) : null;
  }

  function preload(index) {
    if (!imageLoads.has(index)) {
      imageLoads.set(index, new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
        image.src = slides[index].image;
      }));
    }
    return imageLoads.get(index);
  }

  function nextAvailableIndex(fromIndex) {
    for (let offset = 1; offset <= slides.length; offset += 1) {
      const index = (fromIndex + offset) % slides.length;
      if (!failedSlides.has(index)) return index;
    }
    return -1;
  }

  function setStatus(message) {
    statusOutput.textContent = message;
    statusOutput.hidden = !message;
  }

  function updateAttribution(slide) {
    locationOutput.textContent = slide.location;
    authorOutput.textContent = slide.author;
    authorWrap.hidden = false;
    sourceLink.href = slide.source;
    sourceLink.hidden = false;

    if (slide.license && isTrustedUrl(slide.licenseUrl, ['creativecommons.org'])) {
      licenseLink.href = slide.licenseUrl;
      licenseLink.textContent = slide.license;
      licenseLink.hidden = false;
    } else {
      licenseLink.hidden = true;
    }
  }

  function updateToggle() {
    toggle.textContent = paused ? 'Play slideshow' : 'Pause slideshow';
    toggle.setAttribute('aria-pressed', String(paused));
  }

  function scheduleNext() {
    window.clearTimeout(timer);
    if (paused || slides.length < 2) return;

    const nextIndex = nextAvailableIndex(currentIndex);
    if (nextIndex < 0) return;
    preload(nextIndex);
    timer = window.setTimeout(() => showSlide(nextIndex), 4000);
  }

  async function showSlide(requestedIndex) {
    let index = requestedIndex;
    for (let attempts = 0; attempts < slides.length; attempts += 1) {
      const loaded = await preload(index);
      if (loaded) {
        const nextLayer = 1 - activeLayer;
        layers[nextLayer].src = slides[index].image;
        layers[nextLayer].classList.add('is-active');
        layers[activeLayer].classList.remove('is-active');
        activeLayer = nextLayer;
        currentIndex = index;
        updateAttribution(slides[index]);
        scheduleNext();
        return;
      }

      failedSlides.add(index);
      imageLoads.delete(index);
      index = nextAvailableIndex(index);
      if (index < 0) break;
    }

    window.clearTimeout(timer);
    setStatus('Destination photos could not be loaded. Showing the featured image.');
    toggle.hidden = true;
  }

  async function start() {
    const gallery = document.querySelector('#hero-slides');
    if (gallery) {
      slides = JSON.parse(gallery.textContent);
      toggle.hidden = slides.length < 2;
      updateToggle();
      await showSlide(0);
      return;
    }
    const locations = regions.map(choose);
    const results = await Promise.allSettled(locations.map(findPhoto));
    slides = randomize(results
      .filter(result => result.status === 'fulfilled' && result.value)
      .map(result => result.value));

    if (slides.length === 0) {
      setStatus('Live destination photos are unavailable. Showing the featured image.');
      return;
    }

    if (slides.length < regions.length) {
      setStatus('Some destination photos could not be found; showing the available images.');
    }
    toggle.hidden = slides.length < 2;
    if (toggle.hidden) paused = true;
    updateToggle();
    await showSlide(0);
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    updateToggle();
    if (paused) {
      window.clearTimeout(timer);
    } else {
      scheduleNext();
    }
  });

  start();
})();
