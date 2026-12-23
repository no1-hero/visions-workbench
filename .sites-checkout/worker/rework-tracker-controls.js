(() => {
  const toggle = document.querySelector('[data-rework-custom-toggle]');
  const panel = document.getElementById('additional-custom-units');
  if (!toggle || !panel) return;
  const label = toggle.querySelector('span');
  toggle.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Hide additional custom units' : 'Show additional custom units';
    if(open)panel.scrollIntoView({block:'nearest',behavior:'instant'});
  });
})();
