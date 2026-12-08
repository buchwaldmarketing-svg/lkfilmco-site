// "Check my date" pop-up on /ready: the light first step for couples who aren't ready to book yet.
// Names, date, venue, phone. Sends to the same Formspree inbox and fires the same Meta Lead event.
// /ready?check=1 opens it straight away.
(() => {
  const dlg = document.getElementById('dc');
  const form = document.getElementById('dc-form');
  if (!dlg || !form || typeof dlg.showModal !== 'function') return;
  const $ = (id) => document.getElementById(id);
  const track = (name, params) => { if (window.gtag) gtag('event', name, params || {}); };
  const date = $('dc-date');
  const btn = $('dc-btn');
  const btnLabel = btn.textContent;

  const t = new Date();
  date.min = new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const pretty = () => new Date(date.value + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  const open = (via) => {
    dlg.showModal();
    document.documentElement.classList.add('dc-lock');
    track('date_check_open', { via });
  };
  const close = () => dlg.close();
  dlg.addEventListener('close', () => document.documentElement.classList.remove('dc-lock'));
  document.querySelectorAll('[data-date-check]').forEach((b) => b.addEventListener('click', () => open('button')));
  $('dc-x').addEventListener('click', close);
  // Tap outside the sheet closes it.
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  if (new URLSearchParams(location.search).get('check') === '1') open('link');

  const rules = {
    names: [$('dc-names'), () => $('dc-names').value.trim() ? '' : 'Add your names so I know who I\'m texting.'],
    date: [date, () => !date.value ? 'Pick your wedding date.' : date.value < date.min ? 'That date has already passed.' : ''],
    venue: [$('dc-venue'), () => $('dc-venue').value.trim() ? '' : 'A venue or city is plenty.'],
    phone: [$('dc-phone'), () => $('dc-phone').value.replace(/\D/g, '').length >= 10 ? '' : 'Add a number I can text.'],
  };
  const check = (k) => {
    const [el, rule] = rules[k];
    const msg = rule();
    $('dc-err-' + k).textContent = msg;
    el.setAttribute('aria-invalid', String(Boolean(msg)));
    return !msg;
  };
  Object.entries(rules).forEach(([k, [el]]) => el.addEventListener('blur', () => { if (el.value) check(k); }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bad = Object.keys(rules).filter((k) => !check(k));
    if (bad.length) { rules[bad[0]][0].focus(); return; }
    $('dc-date-summary').value = pretty();
    $('dc-subject').value = `DATE CHECK: ${$('dc-names').value.trim()} · ${pretty()} · ${$('dc-venue').value.trim()} · ${$('dc-phone').value.trim()}`;
    btn.textContent = 'Sending…';
    btn.disabled = true;
    $('dc-err-send').textContent = '';
    try {
      const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error();
      if (window.fbq) fbq('track', 'Lead', { content_name: 'Date Check' });
      track('generate_lead', { method: 'date_check' });
      const first = $('dc-names').value.trim().split(/\s+/)[0];
      $('dc-done-h').textContent = `Got it, ${first}.`;
      $('dc-done-p').textContent = `I'm checking ${pretty()} now and I'll text you, usually the same day.`;
      form.hidden = true;
      $('dc-done').hidden = false;
      $('dc-done').focus();
    } catch {
      $('dc-err-send').innerHTML = 'That didn\'t go through. Text me at <a href="sms:+12145774801">214-577-4801</a>.';
      btn.textContent = btnLabel;
      btn.disabled = false;
    }
  });
})();
