const menuToggle = document.querySelector('.menu-toggle');
const siteNav = document.querySelector('.site-nav');
const siteHeader = document.querySelector('.site-header');
const dropdowns = [...document.querySelectorAll('[data-nav-dropdown]')];

let navScrim = document.querySelector('.nav-scrim');
if (!navScrim && siteHeader) {
  navScrim = document.createElement('div');
  navScrim.className = 'nav-scrim';
  navScrim.setAttribute('aria-hidden', 'true');
  siteHeader.after(navScrim);
}

function closeDropdowns(except = null) {
  dropdowns.forEach((dropdown) => {
    if (dropdown === except) return;
    const trigger = dropdown.querySelector('[data-dropdown-trigger]');
    const menu = dropdown.querySelector('[data-dropdown-menu]');
    dropdown.classList.remove('is-open');
    trigger?.setAttribute('aria-expanded', 'false');
    if (menu) menu.hidden = true;
  });
}

function setMenuOpen(nextOpen) {
  if (!siteNav || !menuToggle) return;
  siteNav.classList.toggle('is-open', nextOpen);
  menuToggle.setAttribute('aria-expanded', String(nextOpen));
  document.body.classList.toggle('nav-open', nextOpen);
  navScrim?.classList.toggle('is-visible', nextOpen);
  if (!nextOpen) closeDropdowns();
}

function closeMenu() {
  closeDropdowns();
  setMenuOpen(false);
}

menuToggle?.addEventListener('click', (event) => {
  event.stopPropagation();
  const nextOpen = !siteNav?.classList.contains('is-open');
  setMenuOpen(nextOpen);
});

navScrim?.addEventListener('click', closeMenu);

dropdowns.forEach((dropdown) => {
  const trigger = dropdown.querySelector('[data-dropdown-trigger]');
  const menu = dropdown.querySelector('[data-dropdown-menu]');
  if (!trigger || !menu) return;

  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    const nextOpen = menu.hidden;
    closeDropdowns(dropdown);
    dropdown.classList.toggle('is-open', nextOpen);
    trigger.setAttribute('aria-expanded', String(nextOpen));
    menu.hidden = !nextOpen;
  });

  menu.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', closeMenu);
  });
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-nav-dropdown]')) {
    closeDropdowns();
  }
  if (siteNav?.classList.contains('is-open') && !event.target.closest('.site-nav') && !event.target.closest('.menu-toggle')) {
    closeMenu();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const openDropdown = dropdowns.find((dropdown) => dropdown.classList.contains('is-open'));
  if (openDropdown && window.innerWidth > 760) {
    const trigger = openDropdown.querySelector('[data-dropdown-trigger]');
    closeDropdowns();
    trigger?.focus();
    return;
  }
  if (siteNav?.classList.contains('is-open')) {
    closeMenu();
    menuToggle?.focus();
  }
});

document.querySelectorAll('.site-nav a').forEach((link) => {
  link.addEventListener('click', closeMenu);
});

const tabs = [...document.querySelectorAll('.showcase-tab')];
const panels = [...document.querySelectorAll('.showcase-panel')];

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    });
    panels.forEach((panel) => {
      const active = panel.dataset.panel === target;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
  });
});

const revealItems = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px' });

  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add('is-visible'));
}

const chartLines = document.querySelectorAll('.chart-line, .deep-line');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reducedMotion) {
  chartLines.forEach((line) => {
    line.style.strokeDasharray = '1';
    line.style.strokeDashoffset = '1';
    requestAnimationFrame(() => {
      line.style.transition = 'stroke-dashoffset 1.15s cubic-bezier(.2,.75,.25,1)';
      line.style.strokeDashoffset = '0';
    });
  });
}

window.addEventListener('resize', () => {
  if (window.innerWidth > 760) closeMenu();
});
