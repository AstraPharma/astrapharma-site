/* ---------------------------------------------------------------
   Page chrome: the masthead, its menu for narrow screens, and the
   footer.

   Every page carries <header data-nav></header> and
   <footer data-footer></footer>; this fills them in. To add a page to
   the site, add one entry to PAGES below and nothing else.
   --------------------------------------------------------------- */

/* Site root, worked out from this file's own URL, so the links are
   correct whether the page sits at / or /pages/. */
const ROOT = new URL('../', import.meta.url).pathname;

export const PAGES = [
  { href: 'index.html', label: 'Sky Atlas' },
  { href: 'pages/gallery.html', label: 'Gallery' },
  { href: 'pages/videos.html', label: 'Videos' },
  { href: 'pages/about.html', label: 'About' },
];

export const LINKS = {
  astrobin: 'https://app.astrobin.com/u/AstraPharma',
  youtube: 'https://www.youtube.com/@AstraPharmaq8',
  instagram: 'https://www.instagram.com/astrapharma_q8',
};

const ICONS = {
  youtube:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23.5 6.5a3 3 0 0 0-2.1-2.1C19.5 3.9 12 3.9 12 3.9s-7.5 0-9.4.5A3 3 0 0 0 .5 6.5C0 8.4 0 12 0 12s0 3.6.5 5.5a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.5.5-5.5s0-3.6-.5-5.5ZM9.6 15.6V8.4l6.2 3.6-6.2 3.6Z"/></svg>',
  instagram:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.7.1 4.9s0 3.6-.1 4.9c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.7.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.9c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4 1.3-.1 1.7-.1 4.8-.1Zm0 3.8A6 6 0 1 0 18 12a6 6 0 0 0-6-6Zm0 9.9A3.9 3.9 0 1 1 15.9 12 3.9 3.9 0 0 1 12 15.9Zm7.6-10.1a1.4 1.4 0 1 1-1.4-1.4 1.4 1.4 0 0 1 1.4 1.4Z"/></svg>',
};

const isActive = (href, path) => {
  const page = href.split('/').pop();
  if (page === 'index.html') return path === ROOT || path.endsWith('/index.html');
  return path.endsWith('/' + page);
};

const pageLink = (page, path, cls) =>
  `<a class="${cls}" href="${ROOT}${page.href}"${
    isActive(page.href, path) ? ' aria-current="page"' : ''
  }>${page.label}</a>`;

const outLink = (key, label) =>
  `<a href="${LINKS[key]}" target="_blank" rel="noopener">${label}</a>`;

/* --- Markup --------------------------------------------------------- */

function mastheadHtml() {
  const path = window.location.pathname;
  // The mark sits between the pages, so they are split either side of it.
  const half = Math.ceil(PAGES.length / 2);
  const start = PAGES.slice(0, half).map((p) => pageLink(p, path, 'nav__link')).join('');
  const end = PAGES.slice(half).map((p) => pageLink(p, path, 'nav__link')).join('');

  const socials = [
    ['youtube', 'YouTube'],
    ['instagram', 'Instagram'],
  ]
    .map(
      ([key, label]) =>
        `<a class="nav__social" href="${LINKS[key]}" target="_blank" rel="noopener"
            aria-label="${label}" title="${label}">${ICONS[key]}</a>`,
    )
    .join('');

  return `<nav class="nav" aria-label="Site">
      <div class="nav__side">${start}</div>
      <a class="nav__brand" href="${ROOT}index.html" aria-label="AstraPharma, home">
        <span class="brand-mark" aria-hidden="true"></span>
        <span class="nav__wordmark">AstraPharma</span>
      </a>
      <div class="nav__side nav__side--end">
        ${end}
        <span class="nav__divider" aria-hidden="true"></span>
        <span class="nav__socials">${socials}</span>
      </div>
      <button class="nav__menu" type="button" aria-expanded="false" aria-controls="site-menu">
        <span class="nav__menu-label">Menu</span>
        <span class="nav__menu-icon" aria-hidden="true"></span>
      </button>
    </nav>
    <div class="menu" id="site-menu">
      <nav class="menu__links" aria-label="Site">
        ${PAGES.map((p) => pageLink(p, path, '')).join('')}
      </nav>
      <div class="menu__foot">
        ${outLink('youtube', 'YouTube')}
        ${outLink('instagram', 'Instagram')}
        ${outLink('astrobin', 'AstroBin')}
      </div>
    </div>`;
}

function footerHtml() {
  const pages = PAGES.map((p) => `<a href="${ROOT}${p.href}">${p.label}</a>`).join('');

  return `<div class="wrap">
      <div class="footer__top">
        <a href="${ROOT}index.html" aria-label="AstraPharma, home">
          <span class="brand-lockup footer__lockup" aria-hidden="true"></span>
        </a>
        <p class="footer__line">
          Deep sky photography from the Kuwaiti desert, and an atlas of exactly
          where in the sky each frame was taken.
        </p>
        <nav class="footer__nav" aria-label="Pages">${pages}</nav>
        <nav class="footer__nav footer__nav--quiet" aria-label="Elsewhere">
          ${outLink('youtube', 'YouTube')}
          ${outLink('instagram', 'Instagram')}
          ${outLink('astrobin', 'AstroBin')}
        </nav>
      </div>
      <div class="footer__base">
        <p class="footer__colophon">
          Set in Bodoni Moda and Jost, both served from this domain. Photographs are
          numbered in the order they entered the collection, and every figure shown,
          from the integration time down to the pixel scale, comes from the
          acquisition records filed with each image on AstroBin. The sky behind the
          atlas is Axel Mellinger’s all sky panorama, served by the Strasbourg
          astronomical data centre. When Strasbourg cannot be reached, a map built
          here from the Gaia DR2 colour sky published by ESA stands in, under
          <a href="https://creativecommons.org/licenses/by-sa/3.0/igo/" target="_blank" rel="noopener">CC BY-SA 3.0 IGO</a>.
        </p>
        <p class="footer__copy">© <span data-year></span> Ali Alobaidly. All rights reserved.</p>
      </div>
    </div>`;
}

/* --- Behaviour ------------------------------------------------------ */

function wireMenu(header) {
  const button = header.querySelector('.nav__menu');
  const menu = header.querySelector('.menu');
  const label = header.querySelector('.nav__menu-label');
  if (!button || !menu) return;

  const set = (open) => {
    menu.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Close' : 'Menu';
    document.body.classList.toggle('menu-open', open);
  };

  button.addEventListener('click', () => set(!menu.classList.contains('is-open')));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.classList.contains('is-open')) set(false);
  });
  // Widening the window past the menu's breakpoint brings the pages back
  // into the masthead, so a menu left open would cover them.
  window.matchMedia('(min-width: 961px)').addEventListener('change', (event) => {
    if (event.matches) set(false);
  });
}

export function mountChrome() {
  const header = document.querySelector('[data-nav]');
  if (header) {
    header.className = 'masthead';
    header.innerHTML = mastheadHtml();
    wireMenu(header);
  }

  const footer = document.querySelector('[data-footer]');
  if (footer) {
    footer.className = 'footer';
    footer.innerHTML = footerHtml();
  }

  for (const el of document.querySelectorAll('[data-year]')) {
    el.textContent = String(new Date().getFullYear());
  }
}

mountChrome();
