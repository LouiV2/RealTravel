(() => {
  const input = document.querySelector('#destination');
  const list = document.querySelector('#destination-options');
  let timer, pending, active = -1;

  function close() {
    clearTimeout(timer);
    pending?.abort();
    active = -1;
    input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-expanded', 'false');
    list.hidden = true;
    list.replaceChildren();
  }

  function suggest() {
    close();
    const query = input.value.trim();
    if (query.length < 2 || query.length > 80) return;
    timer = setTimeout(async () => {
      pending = new AbortController();
      const { signal } = pending;
      try {
        const response = await fetch('/api/destination-suggestions?q=' + encodeURIComponent(query), { signal });
        if (!response.ok) return;
        const labels = await response.json();
        if (signal.aborted || !labels.length || input.value.trim() !== query) return;
        labels.forEach((label, index) => {
          const option = document.createElement('li');
          option.id = 'destination-option-' + index;
          option.setAttribute('role', 'option');
          option.setAttribute('aria-selected', 'false');
          option.textContent = label;
          list.append(option);
        });
        list.hidden = false;
        list.scrollTop = 0;
        input.setAttribute('aria-expanded', 'true');
      } catch {
        // Free-form search remains available when suggestions are unavailable.
      }
    }, 160);
  }

  function choose(option) {
    input.value = option.textContent;
    close();
  }

  input.addEventListener('input', suggest);
  input.addEventListener('focus', suggest);
  input.addEventListener('blur', close);
  input.form.addEventListener('submit', close, true);
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const option = event.target.closest('[role=option]');
    if (option) choose(option);
  });
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') return close();
    if (list.hidden) return;
    const options = list.children;
    if (event.key === 'Enter' && active >= 0) {
      choose(options[active]);
      return; // Let the form submit the selected destination.
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    options[active]?.setAttribute('aria-selected', 'false');
    if (event.key === 'ArrowDown') active = (active + 1) % options.length;
    else active = active <= 0 ? options.length - 1 : active - 1;
    options[active].setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', options[active].id);
    options[active].scrollIntoView({ block: 'nearest' });
  });
})();
