(() => {
  const panel = document.getElementById('guild-war-evidence');
  if (!panel) return;
  const content = panel.querySelector('[data-gw-content]');
  const status = panel.querySelector('[data-gw-status]');
  let request, loading = false;
  const announce = message => {
    status.hidden = !message;
    status.textContent = message;
  };
  const fetchView = async (params, view, signal) => {
    params.set('view', view);
    const response = await fetch('/rework-tracker?' + params, {signal});
    if (!response.ok) throw new Error('Guild War usage unavailable');
    const {html} = await response.json();
    if (typeof html !== 'string') throw new Error('Invalid Guild War usage result');
    return html;
  };
  const bind = () => {
    const form = content.querySelector('[data-gw-filters]');
    const results = content.querySelector('[data-gw-results]');
    form.querySelector('button').hidden = true;
    let timer;
    const update = async () => {
      clearTimeout(timer);
      request?.abort();
      const current = request = new AbortController();
      const filters = new URLSearchParams([...new FormData(form)].filter(([,value])=>value));
      results.hidden = true;
      announce('Loading Guild War usage…');
      try {
        const html = await fetchView(new URLSearchParams(filters), 'guild-war-usage-results', current.signal);
        if (current !== request) return;
        results.innerHTML = html;
        results.hidden = false;
        announce('');
        history.replaceState(history.state, '', '/rework-tracker?' + filters + '#guild-war-evidence');
      } catch (error) {
        if (current !== request || error.name === 'AbortError') return;
        announce('Could not load this selection. Use View to try again.');
        form.querySelector('button').hidden = false;
      }
    };
    form.addEventListener('change', event => { if (event.target.type !== 'search') update(); });
    form.addEventListener('input', event => {
      if (event.target.type !== 'search') return;
      request?.abort();
      results.hidden = true;
      announce('Updating matches…');
      clearTimeout(timer);
      timer = setTimeout(update, 200);
    });
    form.addEventListener('submit', event => {
      if (!form.querySelector('button').hidden) return;
      event.preventDefault();
      update();
    });
  };
  if (content.hasAttribute('data-gw-loaded')) bind();
  else panel.addEventListener('toggle', async () => {
    if (!panel.open || loading || content.hasAttribute('data-gw-loaded')) return;
    loading = true;
    announce('Loading Guild War usage…');
    try {
      content.innerHTML = await fetchView(new URLSearchParams(), 'guild-war-usage-panel');
      content.setAttribute('data-gw-loaded', '');
      bind();
      announce('');
    } catch {
      announce('Could not load usage here. Use the link to open it.');
    } finally {
      loading = false;
    }
  });
})();
