/* ---------------------------------------------------------------
   Gallery: the whole collection, hung as matted prints or listed
   as an index, both filtered by the same controls and both
   opening the shared record.
   --------------------------------------------------------------- */

import {
  apodFeature,
  formatCount,
  formatHours,
  loadCatalogue,
  loadSkyLines,
  searchIndex,
  prizeFeature,
  topAward,
} from './data.js';
import { openDetail, setConstellationNames, setLocateHandler } from './detail.js';

const $ = (id) => document.getElementById(id);

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const SORTS = {
  published: (a, b) => (b.published || '').localeCompare(a.published || ''),
  oldest: (a, b) => a.plate - b.plate,
  integration: (a, b) => b.acquisitions.totalHours - a.acquisitions.totalHours,
  likes: (a, b) => b.stats.likes - a.stats.likes,
  title: (a, b) => a.title.localeCompare(b.title),
};

const AWARD_MATCH = {
  apy: (i) => !!prizeFeature(i),
  apod: (i) => !!apodFeature(i),
  iotd: (i) => i.awards.isIotd,
  tp: (i) => i.awards.isTopPick,
  tpn: (i) => i.awards.isTopPickNomination,
};

/* A day, month and year with no punctuation to line up, e.g. 2 Dec 2026. */
const shortDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';

/* The index. Five columns can order the whole collection, and they do it
   by driving the same control the gallery uses, so the two views can never
   disagree about what they are showing. The optional columns give way first
   on narrower screens. */
const INDEX_COLUMNS = [
  { head: 'No.', sort: 'oldest', dir: 'ascending', cls: 'index__no' },
  { head: 'Title', sort: 'title', dir: 'ascending' },
  { head: 'Constellation', cls: 'index__opt' },
  { head: 'Integration', sort: 'integration', dir: 'descending', cls: 'index__num' },
  { head: 'Subframes', cls: 'index__num index__extra' },
  { head: 'Nights', cls: 'index__num index__extra' },
  { head: 'Bortle', cls: 'index__num index__extra' },
  { head: 'Likes', sort: 'likes', dir: 'descending', cls: 'index__num index__extra' },
  { head: 'Published', sort: 'published', dir: 'descending', cls: 'index__opt' },
  { head: 'Recognition', cls: 'index__opt' },
];

async function main() {
  const [catalogue, skyLines] = await Promise.all([loadCatalogue(), loadSkyLines()]);
  setConstellationNames(skyLines.constellations);
  setLocateHandler((image) => {
    window.location.href = '../index.html#' + image.hash;
  });

  const constellationName = new Map(skyLines.constellations.map((c) => [c.id, c.name]));
  const images = catalogue.images;
  const index = new Map(images.map((i) => [i.hash, searchIndex(i)]));
  const totals = catalogue.totals;

  /* --- The page head ---------------------------------------------------- */

  const first = images
    .map((i) => i.published)
    .filter(Boolean)
    .sort()[0];
  if (first) {
    const since = new Date(first).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    $('gallery-lede').textContent =
      `Every photograph published since ${since}. Each one opens on its full record: ` +
      'where it sits in the sky, the filters that built it, and the nights it was gathered over.';
  }

  $('gallery-figures').innerHTML = [
    [String(totals.images), 'Photographs'],
    [String(Math.round(totals.integrationHours)), 'Hours of exposure'],
    [totals.frames.toLocaleString('en-GB'), 'Subframes'],
    [String(totals.constellations.length), 'Constellations'],
  ]
    .map(
      ([value, label]) =>
        `<div class="figure"><span class="figure__v">${value}</span><span class="figure__k">${label}</span></div>`,
    )
    .join('');

  const constellationSelect = $('filter-constellation');
  for (const id of [...totals.constellations].sort((a, b) =>
    (constellationName.get(a) || a).localeCompare(constellationName.get(b) || b),
  )) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = constellationName.get(id) || id;
    constellationSelect.append(option);
  }

  const place = (image) =>
    image.constellation
      ? constellationName.get(image.constellation) || image.constellation
      : 'Solar system';

  /* --- The gallery --------------------------------------------------------
     Rows alternate between two large frames and three smaller ones. Every
     frame in a row is the same shape, and each photograph sits inside its
     frame uncropped, like a print in a mat, so the rows stay level whatever
     the pictures' proportions. */

  function work(image, size) {
    const award = topAward(image);
    const honour =
      award && award.className !== 'award--tpn'
        ? `<p class="work__award award ${award.className}">${esc(award.label)}</p>`
        : '';
    const hours = image.acquisitions.totalHours
      ? ` · ${esc(formatHours(image.acquisitions.totalHours))}`
      : '';
    const year = (image.published || '').slice(0, 4);
    const ratio = image.width && image.height ? image.width / image.height : 1.5;
    // Two sizes offered, so a frame stays sharp on a dense display without
    // every visitor paying for the large one.
    const small = image.thumbnails.regular || image.thumbnails.card || '';
    const large = image.thumbnails.hd || small;
    const sizes =
      size === 2
        ? '(max-width: 640px) 88vw, (max-width: 1000px) 42vw, 600px'
        : '(max-width: 640px) 88vw, (max-width: 1000px) 42vw, 380px';

    return `<article class="work" data-hash="${esc(image.hash)}" tabindex="0" role="button"
        aria-label="${esc(image.title)}" style="--ratio:${ratio.toFixed(4)}">
        <div class="work__frame">
          <img class="work__img fade-in" loading="lazy" src="${esc(small)}"
               srcset="${esc(small)} 620w, ${esc(large)} 1824w" sizes="${sizes}"
               alt="${esc(image.title)}" onload="this.classList.add('is-loaded')">
        </div>
        <div class="work__caption">
          <h2 class="work__title">${esc(image.title)}</h2>
          <span class="work__no">No. ${image.plate}</span>
          <p class="work__meta">${esc(place(image))}${hours}${year ? ' · ' + esc(year) : ''}</p>
          ${honour}
        </div>
      </article>`;
  }

  function hang(list) {
    let html = '';
    for (let i = 0, size = 2; i < list.length; i += size, size = size === 2 ? 3 : 2) {
      const row = list.slice(i, i + size);
      html += `<div class="hang hang--${size}">${row.map((image) => work(image, size)).join('')}</div>`;
    }
    return html;
  }

  /* --- The index ------------------------------------------------------------ */

  function indexRow(image) {
    const award = topAward(image);
    const acq = image.acquisitions;
    const cells = [
      image.plate,
      `<span class="index__title">
         <img class="index__thumb fade-in" loading="lazy" alt="" src="${esc(image.thumbnails.small || '')}"
              onload="this.classList.add('is-loaded')">
         <span class="index__name">${esc(image.title)}</span>
       </span>`,
      esc(place(image)),
      acq.totalHours ? esc(formatHours(acq.totalHours)) : '',
      acq.totalFrames ? acq.totalFrames.toLocaleString('en-GB') : '',
      acq.nightCount || '',
      image.location?.bortle ?? '',
      esc(formatCount(image.stats.likes)),
      esc(shortDate(image.published)),
      award ? `<span class="award ${award.className}">${esc(award.label)}</span>` : '',
    ];
    return `<tr data-hash="${esc(image.hash)}" tabindex="0">${cells
      .map((value, n) => {
        const cls = INDEX_COLUMNS[n].cls;
        const empty = value === '' || value == null;
        return `<td${cls ? ` class="${cls}"` : ''}>${empty ? '<span class="index__none">·</span>' : value}</td>`;
      })
      .join('')}</tr>`;
  }

  function indexHead(active) {
    return INDEX_COLUMNS.map((column) => {
      const attrs = column.sort
        ? ` data-sort="${column.sort}"${column.sort === active ? ` aria-sort="${column.dir}"` : ''}`
        : '';
      const cls = column.cls ? ` class="${column.cls}"` : '';
      return `<th scope="col"${cls}${attrs}>${column.head}</th>`;
    }).join('');
  }

  /* --- Rendering ------------------------------------------------------------ */

  const grid = $('grid');
  const ledger = $('ledger');
  let view = 'gallery';

  function visible() {
    const query = $('search').value.trim().toLowerCase();
    const constellation = constellationSelect.value;
    const award = $('filter-award').value;

    return images
      .filter((i) => !constellation || i.constellation === constellation)
      .filter((i) => !award || AWARD_MATCH[award](i))
      .filter((i) => !query || (index.get(i.hash) || '').includes(query))
      .sort(SORTS[$('sort').value] || SORTS.published);
  }

  function render() {
    const list = visible();
    // An empty result is reported in the gallery area whichever view is on,
    // because an empty table is just a row of headings.
    const asIndex = view === 'index' && list.length > 0;

    grid.innerHTML = !list.length
      ? `<div class="empty">
           <p>Nothing in the collection matches those filters.</p>
           <button class="arrow-link" type="button" data-clear>Clear the filters</button>
         </div>`
      : asIndex
        ? ''
        : hang(list);

    ledger.innerHTML = asIndex
      ? `<table class="index"><thead><tr>${indexHead($('sort').value)}</tr></thead>` +
        `<tbody>${list.map(indexRow).join('')}</tbody></table>`
      : '';

    grid.hidden = asIndex;
    ledger.hidden = !asIndex;

    $('count').textContent =
      list.length === images.length
        ? `All ${images.length} photographs`
        : `${list.length} of ${images.length} photographs`;
  }

  /* --- Events ------------------------------------------------------------------ */

  const open = (hash) => {
    const image = images.find((i) => i.hash === hash);
    if (image) openDetail(image);
  };

  const openFrom = (event) => {
    const el = event.target.closest('[data-hash]');
    if (el) open(el.dataset.hash);
  };

  for (const host of [grid, ledger]) {
    host.addEventListener('click', openFrom);
    host.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (!event.target.closest('[data-hash]')) return;
      event.preventDefault();
      openFrom(event);
    });
  }

  grid.addEventListener('click', (event) => {
    if (!event.target.closest('[data-clear]')) return;
    $('search').value = '';
    constellationSelect.value = '';
    $('filter-award').value = '';
    render();
  });

  ledger.addEventListener('click', (event) => {
    const header = event.target.closest('th[data-sort]');
    if (!header) return;
    $('sort').value = header.dataset.sort;
    render();
  });

  for (const id of ['search', 'filter-constellation', 'filter-award', 'sort']) {
    $(id).addEventListener(id === 'search' ? 'input' : 'change', render);
  }

  for (const button of document.querySelectorAll('[data-view]')) {
    button.addEventListener('click', () => {
      view = button.dataset.view;
      for (const other of document.querySelectorAll('[data-view]')) {
        other.setAttribute('aria-pressed', String(other.dataset.view === view));
      }
      render();
    });
  }

  render();

  // Allow /pages/gallery.html#hash to open one straight away.
  const deepLink = decodeURIComponent(location.hash.replace('#', ''));
  if (deepLink) open(deepLink);
}

main().catch((err) => {
  console.error(err);
  $('gallery-lede').textContent =
    'The collection could not be loaded: ' + (err && err.message ? err.message : String(err));
});
