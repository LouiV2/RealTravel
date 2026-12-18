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
      addDestinationPhotos(items).catch(() => {});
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
