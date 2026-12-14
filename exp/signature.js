// Signature experience page: reveal on scroll, clear nav over the hero, payment plan picker.
(() => {
  const cfg = JSON.parse(document.getElementById('sx-config').textContent);

  // Nav sits clear over the hero, solid after it.
  const nav = document.querySelector('nav');
  const hero = document.querySelector('.sx-hero');
  if (nav && hero) {
    const tick = () => nav.classList.toggle('n-clear', window.scrollY < hero.offsetHeight - 70);
    tick();
    window.addEventListener('scroll', tick, { passive: true });
  }

  // Reveal.
  const items = document.querySelectorAll('.sx-in');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -12% 0px' });
    items.forEach((el) => io.observe(el));
  } else {
    items.forEach((el) => el.classList.add('on'));
  }

  // Payment plan picker.
  const seg = document.querySelector('.sx-seg');
  const list = document.querySelector('.sx-sched');
  if (!seg || !list) return;

  const money = (cents) => {
    const whole = cents % 100 === 0;
    return '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  };
  const monthYear = (d) => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const total = Math.round(cfg.investment * 100);
  const retainer = Math.round(total * cfg.retainerPct / 100);
  const balance = total - retainer;

  // Dates only when the wedding date is set and far enough out to space payments.
  let finalDue = null;
  if (cfg.date) {
    const wd = new Date(cfg.date + 'T12:00:00');
    const fd = new Date(wd);
    fd.setMonth(fd.getMonth() - 1);
    if (fd - Date.now() > 1000 * 60 * 60 * 24 * 45) finalDue = fd;
  }

  const render = (n, picked = false) => {
    const each = Math.floor(balance / n);
    const rows = [`<li class="first"><b>Retainer</b><em>${money(retainer)}</em><small>Secures your date</small></li>`];
    for (let k = 1; k <= n; k++) {
      const amt = k === n ? balance - each * (n - 1) : each;
      const last = k === n;
      let when;
      if (finalDue) {
        const at = new Date(Date.now() + (finalDue - Date.now()) * (k / n));
        when = last ? `${monthYear(finalDue)} · one month before the wedding` : `Around ${monthYear(at)}`;
      } else {
        when = last ? 'One month before the wedding' : 'Evenly spaced';
      }
      rows.push(`<li><b>${last ? 'Final payment' : 'Payment ' + k}</b><em>${money(amt)}</em><small>${when}</small></li>`);
    }
    list.innerHTML = rows.join('');
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.n) === n)));
    if (picked && window.gtag) gtag('event', 'signature_plan_pick', { payments: n });
  };

  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-n]');
    if (b) render(Number(b.dataset.n), true);
  });
  seg.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const bs = [...seg.querySelectorAll('button')];
    const i = bs.indexOf(document.activeElement);
    const next = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
    next.focus();
    render(Number(next.dataset.n), true);
    e.preventDefault();
  });
  render(cfg.defaultPlan);
})();
