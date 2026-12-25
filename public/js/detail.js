/* ---------------------------------------------------------------
   The panel that sets out everything known about one photograph.
   Shared by the sky atlas and the gallery so the two never drift
   apart. The atlas shows it as a panel beside the sky; the gallery
   styles the same markup across the whole screen.
   --------------------------------------------------------------- */

import {
  apodFeature,
  prizeFeature,
  descriptionParagraphs,
  filterColour,
  formatCount,
  formatDate,
  formatDec,
  formatFov,
  formatHours,
  formatNightRange,
  formatRa,
  subjectLabel,
  topAward,
} from './data.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const CLOSE_ICON =
  '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" stroke-width="1.2" fill="none"/></svg>';

let constellationNames = new Map();
let locateHandler = null;
let dom = null;
let current = null;

/** Feeds in "Lac" to "Lacerta" style names once the sky data has loaded. */
export function setConstellationNames(list) {
  constellationNames = new Map((list ?? []).map((c) => [c.id, c.name]));
}

/**
 * Registers the "show it on the atlas" action. The sky map passes a function
 * that flies the view to the image; the gallery passes one that navigates.
 */
export function setLocateHandler(fn) {
  locateHandler = fn;
}

function build() {
  const backdrop = document.createElement('div');
  backdrop.className = 'drawer-backdrop';

  const drawer = document.createElement('aside');
  drawer.className = 'drawer';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-modal', 'true');
  drawer.setAttribute('aria-label', 'Photograph details');
  drawer.innerHTML =
    `<button class="drawer__close" type="button" aria-label="Close">${CLOSE_ICON}</button>` +
    '<div class="drawer__body"></div>';

  document.body.append(backdrop, drawer);

  backdrop.addEventListener('click', closeDetail);
  drawer.querySelector('.drawer__close').addEventListener('click', closeDetail);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) closeDetail();
  });

  return { backdrop, drawer, body: drawer.querySelector('.drawer__body') };
}

/* --- Section renderers -------------------------------------------- */

/**
 * The line of tags under the title: honours first, in the accent, then the
 * constellation, the kind of subject and AstroBin's own theme tags.
 */
function tags(image) {
  const out = [];
  const prize = prizeFeature(image);
  if (prize) out.push([prize.label, true]);
  if (apodFeature(image)) out.push(['NASA APOD', true]);

  const a = image.awards;
  if (a.isIotd) out.push(['Image of the Day', true]);
  else if (a.isTopPick) out.push(['Top Pick', false]);
  else if (a.isTopPickNomination) out.push(['Top Pick nomination', false]);

  if (image.constellation) {
    out.push([constellationNames.get(image.constellation) ?? image.constellation, false]);
  }
  out.push([subjectLabel(image.subjectType), false]);
  for (const theme of image.themes ?? []) out.push([themeLabel(theme), false]);

  return out
    .map(([text, award]) => `<span${award ? ' class="is-award"' : ''}>${esc(text)}</span>`)
    .join('');
}

// AstroBin's theme tags come through as raw constants; some are acronyms that
// should stay capitalised, the rest read better as ordinary words.
const THEME_LABELS = {
  LRGB: 'LRGB',
  RGB: 'RGB',
  HDR: 'HDR',
  NARROWBAND: 'Narrowband',
  BROADBAND: 'Broadband',
  MONOCHROME: 'Monochrome',
  WIDEFIELD: 'Wide field',
  MOSAIC: 'Mosaic',
};

const themeLabel = (theme) =>
  THEME_LABELS[theme] ??
  theme.replace(/_/g, ' ').replace(/\w\S*/g, (w) => w[0] + w.slice(1).toLowerCase());

const DATA_SOURCE_LABELS = {
  BACKYARD: 'Backyard',
  TRAVELLER: 'Travelled to a dark site',
  OWN_REMOTE: 'Own remote observatory',
  AMATEUR_HOSTING: 'Hosted remote rig',
  PUBLIC_AMATEUR_DATA: 'Public amateur data',
  PRO_DATA: 'Professional survey data',
  MIX: 'Mixed sources',
  OTHER: 'Other',
  UNKNOWN: 'Not recorded',
};

const factRows = (rows) =>
  `<div class="facts">${rows
    .map(
      ([k, v]) =>
        `<div class="fact"><div class="fact__k">${esc(k)}</div><div class="fact__v">${v}</div></div>`,
    )
    .join('')}</div>`;

function factsSection(image) {
  const sky = image.sky;
  return section(
    'Position in the sky',
    factRows([
      ['Right ascension', sky ? esc(formatRa(sky.ra)) : 'Not recorded'],
      ['Declination', sky ? esc(formatDec(sky.dec)) : 'Not recorded'],
      ['Field of view', sky ? esc(formatFov(sky)) : 'Not recorded'],
      ['Pixel scale', sky?.pixscale ? `${sky.pixscale.toFixed(2)}″ per pixel` : 'Not recorded'],
      ['Rotation', sky?.orientation != null ? `${sky.orientation.toFixed(1)}°` : 'Not recorded'],
      ['Resolution', `${image.width} × ${image.height}`],
    ]),
  );
}

function objectsSection(image) {
  const objects = image.sky?.objectsInField ?? [];
  if (!objects.length) return '';
  return section(
    'Catalogued in this field',
    `<p class="objects">${objects.map((o) => `<span>${esc(o)}</span>`).join('')}</p>`,
  );
}

function integrationSection(image) {
  const acq = image.acquisitions;
  if (!acq?.totalSeconds) return '';

  const bar = acq.byFilter
    .map(
      (f) =>
        `<div class="integration__seg" style="width:${(
          (f.seconds / acq.totalSeconds) * 100
        ).toFixed(3)}%;background:${filterColour(f.filterType)}" title="${esc(f.filter)}"></div>`,
    )
    .join('');

  const rows = acq.byFilter
    .map(
      (f) => `<div class="integration__row">
        <span class="integration__dot" style="background:${filterColour(f.filterType)}"></span>
        <span class="integration__name">${esc(f.filter)}</span>
        <span class="integration__subs">${f.frames} × ${f.subLengths
          .map((s) => `${s}s`)
          .join(' / ')}</span>
        <span class="integration__time">${esc(formatHours(f.hours))}</span>
      </div>`,
    )
    .join('');

  const summary = factRows([
    ['Total integration', esc(formatHours(acq.totalHours))],
    ['Subframes', String(acq.totalFrames)],
    ['Collected over', esc(formatNightRange(acq))],
  ]);

  return section(
    'Integration',
    `${summary}<div class="integration__bar">${bar}</div><div class="integration__rows">${rows}</div>`,
  );
}

// Hardware only. Software is harvested but deliberately not listed here.
const GEAR_LABELS = {
  telescopes: 'Optics',
  cameras: 'Camera',
  mounts: 'Mount',
  filters: 'Filters',
  accessories: 'Accessories',
  guidingTelescopes: 'Guide scope',
  guidingCameras: 'Guide camera',
};

function equipmentSection(image) {
  const rows = Object.entries(GEAR_LABELS)
    .map(([key, label]) => [label, image.equipment[key] ?? []])
    .filter(([, items]) => items.length)
    .map(
      ([label, items]) => `<div class="gear__row">
        <div class="gear__k">${esc(label)}</div>
        <div class="gear__v">${items.map((i) => `<span>${esc(i.name)}</span>`).join('')}</div>
      </div>`,
    )
    .join('');
  return rows ? section('Equipment', `<div class="gear">${rows}</div>`) : '';
}

function conditionsSection(image) {
  const rows = [];
  if (image.location) {
    const place = [image.location.name, image.location.state].filter(Boolean).join(', ');
    rows.push(['Location', esc(place)]);
    if (image.location.bortle != null) rows.push(['Bortle class', String(image.location.bortle)]);
  }
  if (image.moon?.averageIllumination != null) {
    rows.push(['Mean moon', `${Math.round(image.moon.averageIllumination * 100)}% lit`]);
  }
  if (image.dataSource) {
    rows.push(['Captured from', esc(DATA_SOURCE_LABELS[image.dataSource] ?? image.dataSource)]);
  }
  return rows.length ? section('Conditions', factRows(rows)) : '';
}

/**
 * Who made the image. Shown only for collaborations, listing the owner first
 * and then everyone else, each linking to their own AstroBin profile. Two of
 * these images belong to Ali's collaborators rather than to him, so the owner
 * is named explicitly rather than assumed.
 */
function creditSection(image) {
  const others = image.collaborators ?? [];
  if (!others.length) return '';

  const seen = new Set();
  const people = [{ ...image.owner, role: 'Image owner' }, ...others]
    .filter((p) => p && p.username && !seen.has(p.username) && seen.add(p.username));

  const rows = people
    .map(
      (p) => `<a class="credit" href="${esc(p.url)}" target="_blank" rel="noopener">
        ${p.avatar ? `<img class="credit__avatar" src="${esc(p.avatar)}" alt="">` : '<span class="credit__avatar"></span>'}
        <span class="credit__name">${esc(p.name)}</span>
        ${p.role ? `<span class="credit__role">${esc(p.role)}</span>` : ''}
      </a>`,
    )
    .join('');

  return section('A collaboration', `<div class="credits">${rows}</div>`);
}

const featurePanel = ({ url, badge, title, lines }) =>
  `<a class="feature" href="${esc(url)}" target="_blank" rel="noopener">
      <span class="feature__badge">${esc(badge)}</span>
      <span class="feature__text">
        <strong>${esc(title)}</strong>
        ${lines.map((line) => `<span>${esc(line)}</span>`).join('')}
      </span>
      <span class="feature__go" aria-hidden="true">↗</span>
    </a>`;

/** Recognition from outside AstroBin, each panel linking to where it was given. */
function featureSection(image) {
  const prize = prizeFeature(image);
  const apod = apodFeature(image);
  return [
    prize &&
      section(
        prize.short,
        featurePanel({
          url: prize.url,
          badge: prize.date.slice(0, 4),
          title: prize.title,
          lines: [`Overall winner, ${prize.host}`, prize.note],
        }),
      ),
    apod &&
      section(
        'Featured by NASA',
        featurePanel({
          url: apod.url,
          badge: 'APOD',
          title: apod.title,
          lines: [`${apod.label}, ${formatDate(apod.date)}`],
        }),
      ),
  ]
    .filter(Boolean)
    .join('');
}

function receptionSection(image) {
  const s = image.stats;
  return section(
    'On AstroBin',
    factRows([
      ['Likes', esc(formatCount(s.likes))],
      ['Bookmarks', esc(formatCount(s.bookmarks))],
      ['Comments', esc(formatCount(s.comments))],
      ['Published', esc(formatDate(image.published))],
    ]),
  );
}

const section = (title, html) =>
  `<section class="section"><h3 class="section__title">${esc(title)}</h3>${html}</section>`;

/* --- Public API ---------------------------------------------------- */

export function openDetail(image) {
  dom ??= build();
  current = image;

  const hero = image.thumbnails.hd ?? image.thumbnails.regular ?? image.thumbnails.card;
  const paragraphs = descriptionParagraphs(image.descriptionHtml);
  const place = image.constellation
    ? constellationNames.get(image.constellation) ?? image.constellation
    : subjectLabel(image.subjectType);
  const award = topAward(image);
  const locateButton = locateHandler
    ? `<button class="btn btn--gilt" type="button" data-locate>Show on the atlas</button>`
    : '';
  const unsolvedNote = image.sky
    ? ''
    : `<p class="drawer__note">A solar system subject, so it has no fixed place among the
       stars and does not appear on the atlas.</p>`;

  dom.body.innerHTML = `
    <div class="drawer__hero">
      <img class="fade-in" src="${esc(hero)}" alt="${esc(image.title)}"
           onload="this.classList.add('is-loaded')">
      <a class="drawer__full" href="${esc(image.astrobinUrl)}" target="_blank" rel="noopener">
        Full size ↗
      </a>
    </div>
    <div class="drawer__content">
      <p class="drawer__kicker">
        <span class="drawer__no">No. ${image.plate}</span>
        <span>${esc(place)}</span>
        ${award ? `<span class="visually-hidden">${esc(award.label)}</span>` : ''}
      </p>
      <h2 class="drawer__title">${esc(image.title)}</h2>
      <p class="drawer__tags">${tags(image)}</p>
      ${
        paragraphs.length
          ? `<div class="drawer__desc">${paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`
          : ''
      }
      ${unsolvedNote}
      <div class="drawer__actions">
        ${locateButton}
        <a class="btn" href="${esc(image.astrobinUrl)}" target="_blank" rel="noopener">Open on AstroBin</a>
      </div>
      ${creditSection(image)}
      ${featureSection(image)}
      ${factsSection(image)}
      ${integrationSection(image)}
      ${objectsSection(image)}
      ${equipmentSection(image)}
      ${conditionsSection(image)}
      ${receptionSection(image)}
    </div>`;

  const locate = dom.body.querySelector('[data-locate]');
  if (locate) {
    locate.addEventListener('click', () => {
      locateHandler(current);
    });
    locate.disabled = !image.sky;
  }

  // The gallery scrolls the record on its own beside the picture, the atlas
  // scrolls the whole panel, so both are wound back to the top.
  dom.body.scrollTop = 0;
  const content = dom.body.querySelector('.drawer__content');
  if (content) content.scrollTop = 0;

  dom.backdrop.classList.add('is-open');
  dom.drawer.classList.add('is-open');
  document.dispatchEvent(new CustomEvent('detail:open', { detail: image }));
}

export function closeDetail() {
  if (!dom) return;
  dom.backdrop.classList.remove('is-open');
  dom.drawer.classList.remove('is-open');
  current = null;
  document.dispatchEvent(new CustomEvent('detail:close'));
}

export const currentImage = () => current;
