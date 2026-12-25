/* ---------------------------------------------------------------
   Sky atlas controller.

   Boots Aladin Lite as the sky itself, draws the constellation
   figures over it, hands the captured fields to the fields layer,
   and wires up the rail, the map controls and the pointer.
   --------------------------------------------------------------- */

import {
  formatAngle,
  formatDec,
  formatHours,
  formatRa,
  loadCatalogue,
  loadSkyLines,
  prizeFeature,
  searchIndex,
  topAward,
} from './data.js';
import { closeDetail, openDetail, setConstellationNames, setLocateHandler } from './detail.js';
import { createFieldsLayer } from './sky-fields.js';

const $ = (id) => document.getElementById(id);

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const WHOLE_SKY_FOV = 240;
const MIN_FOV = 0.03;
const MAX_FOV = 320;

// The opening view fills its window with sky. This is how much closer than the
// bare minimum it sits, so the corners show stars and not the stretched rim of
// the map.
const OPENING_CLOSER = 0.92;

// Overlay colours. These sit on top of a photographic wide view, Mellinger or
// the Gaia sky behind it, whose Milky Way band is bright and warm in either
// case, so they are pitched light and cool enough to stay legible over it as
// well as over empty sky.
const FIGURE_COLOUR = '#a3b6cf';
const BORDER_COLOUR = '#66748d';
const LABEL_COLOUR = '#e2e6ec';
const GRID_COLOUR = '#6e7a90';

// Where the sky imagery comes from. Strasbourg is preferred whenever it
// answers, because it is the only source carrying Mellinger, PanSTARRS and the
// H-alpha map. Every other survey names ESA's copy as a second source.
//
// A direct service URL rather than a short id matters: an id makes Aladin probe
// mirrors first, and one of them answers without CORS headers. IPAC is absent
// for the same reason. It mirrors most of these, but serves its tiles with no
// Access-Control-Allow-Origin, so the renderer cannot use them as textures.
//
// The mirrors come from two places. ESA carries the all-sky surveys, and the
// Space Telescope archive keeps PanSTARRS on S3, which is the only copy of it
// outside Strasbourg.
const CDS = 'https://alasky.cds.unistra.fr';
const ESA = 'https://skies.esac.esa.int';
const MAST = 'https://stpubdata.s3.us-east-1.amazonaws.com/mast/skybackgrounds';

// Our own copy, built from ESA's published Gaia sky and served from this site.
// Nothing outside can take it away, which is the whole point of it.
const SELF = new URL('../sky/gaia', import.meta.url).href;

const SURVEYS = [
  { key: 'gaia', self: SELF },
  { key: 'mellinger', cds: CDS + '/MellingerRGB' },
  { key: 'dss2', cds: CDS + '/DSS/DSSColor', mirror: ESA + '/DSSColor' },
  { key: 'panstarrs', cds: CDS + '/Pan-STARRS/DR1/color-i-r-g', mirror: MAST + '/PanSTARRS' },
  { key: 'halpha', cds: CDS + '/FinkbeinerHalpha' },
  { key: 'allwise', cds: CDS + '/AllWISE/RGB-W4-W2-W1', mirror: ESA + '/AllWISEColor' },
  { key: '2mass', cds: CDS + '/2MASS/Color', mirror: ESA + '/2MASSColor' },
  { key: 'dss2red', cds: CDS + '/DSS/DSS2Merged' },
];

// The wide view is Mellinger, which is what this atlas was built around. It is
// a photographic mosaic of the whole sky, and nothing else at that scale reads
// as warmly: DSS2 shows its plate seams, AllWISE its scan tracks, and 2MASS,
// the best of a bad set, is infrared and reads as the wrong colour entirely.
//
// Mellinger lives only in Strasbourg, so when that data centre went dark in
// October 2026 the atlas lost it. The answer was to build our own whole-sky map
// from Gaia's colour sky, which ESA publishes as a 40000 by 20000 image,
// reprojected here into sky tiles. At 26 arcsec per pixel it is a shade finer
// than Mellinger's own 36, and it cannot go offline while the site is up.
//
// Strasbourg is answering again, so Mellinger is the default once more and the
// Gaia sky stands behind it. Which one you get is decided per visit by the
// probe below, and either way the picker offers both.
//
// Both soften as you zoom, as any whole-sky map does, so DSS2 takes over once
// the field is small enough for the difference to show.
const WIDE_KEY = 'mellinger';
const WIDE_SPARE_KEY = 'gaia';
const SHARP_KEY = 'dss2';

// The renderer itself. This used to be a script tag in the page pointing at
// Strasbourg, which made the whole atlas wait on that one host: when the data
// centre went dark in October 2026 the tag blocked for 21 seconds and then
// failed, and nothing rendered in the meantime. A pinned copy on a CDN cannot
// take the page down with it.
const ENGINE_URL = 'https://cdn.jsdelivr.net/npm/aladin-lite@3.8.2/dist/aladin.js';

// Long enough for an honest round trip to France, short enough that nobody
// waits on a host that has stopped answering.
const CDS_PROBE_MS = 2500;

// Where DSS2 takes over, in degrees across the window. By 6 degrees the wide
// map is stretched to about twice its own resolution and its dark sky has
// washed out to grey. Most photographs land near 4 degrees, well inside that,
// so they arrive on a sky as crisp as they are. The way back out sits further
// off, so a slow zoom cannot flicker between the two.
const SHARPEN_BELOW = 6;
const SOFTEN_ABOVE = 8;

// How long the sharp survey takes to come up over the wide one, an opacity too
// faint to see but enough for the renderer to start fetching its tiles, and how
// often to look whether they have come.
const SHARPEN_MS = 900;
const UNSEEN = 0.001;
const ARRIVAL_POLL_MS = 90;

// Where to look for them, as fractions of the window: the middle and the corners.
const ARRIVAL_POINTS = [
  [0.5, 0.5],
  [0.08, 0.08],
  [0.92, 0.08],
  [0.08, 0.92],
  [0.92, 0.92],
];

/** Aladin's option and layer names vary between builds; never let one kill the page. */
function attempt(label, fn) {
  try {
    return fn();
  } catch (err) {
    console.warn('[atlas] ' + label + ':', err);
    return null;
  }
}

/**
 * The field that fills a window with sky and leaves no black around it.
 *
 * The whole sky is drawn as an oval, twice as wide as it is tall, so a window
 * is covered once its corners fall inside that oval. In this projection the
 * oval's half axes are 2√2 and √2 times the radius of the sky. That fixes how
 * large it has to be drawn, and the field across the middle then follows from
 * nothing but the shape of the window.
 */
function coveringFov(el) {
  const { width, height } = el.getBoundingClientRect();
  if (!width || !height) return WHOLE_SKY_FOV;
  const shape = height / width;
  const field = (8 * Math.asin(1 / Math.sqrt(2 + 8 * shape * shape)) * 180) / Math.PI;
  return Math.min(WHOLE_SKY_FOV, field * OPENING_CLOSER);
}

function showError(html) {
  const box = $('sky-loading');
  box.classList.remove('is-done');
  box.innerHTML = '<p class="sky-loading--error">' + html + '</p>';
}

/* ================================================================= */

/**
 * Decides which set of sources to use. Strasbourg either answers quickly or it
 * is treated as down. The answer is remembered for the tab, so moving between
 * pages does not pay for the probe over and over.
 */
async function strasbourgAnswers() {
  try {
    const seen = sessionStorage.getItem('sky-cds');
    if (seen !== null) return seen === 'yes';
  } catch (err) {
    /* private browsing: just run the probe */
  }

  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), CDS_PROBE_MS);
  let up = false;
  try {
    up = (await fetch(CDS + '/MellingerRGB/properties', { signal: control.signal })).ok;
  } catch (err) {
    up = false;
  } finally {
    clearTimeout(timer);
  }

  try {
    sessionStorage.setItem('sky-cds', up ? 'yes' : 'no');
  } catch (err) {
    /* nothing to remember it in; the probe simply runs again */
  }
  return up;
}

/** Fetches the renderer, handing back null rather than throwing if it cannot. */
async function loadEngine() {
  try {
    return (await import(ENGINE_URL)).default;
  } catch (err) {
    console.error('[atlas] sky engine:', err);
    return null;
  }
}

async function boot() {
  // These four do not depend on each other, so the catalogue, the renderer and
  // the question of whether Strasbourg is up all go out at once.
  const [catalogue, skyLines, A, onCds] = await Promise.all([
    loadCatalogue(),
    loadSkyLines(),
    loadEngine(),
    strasbourgAnswers(),
  ]);
  setConstellationNames(skyLines.constellations);

  const constellationName = new Map(skyLines.constellations.map((c) => [c.id, c.name]));
  const images = catalogue.images;
  const mapped = images.filter((i) => i.sky && i.sky.footprint);
  const index = new Map(images.map((i) => [i.hash, searchIndex(i)]));

  if (!A) {
    showError(
      'The sky engine could not be loaded, so the atlas cannot draw the sky. The gallery, ' +
        'videos and about pages are unaffected.',
    );
    return;
  }

  // Resolve every survey to whatever can serve it today. Ours wins outright,
  // the rest prefer Strasbourg and fall back to a mirror, and the ones with no
  // mirror simply disappear from the picker while Strasbourg is offline.
  const surveyUrl = new Map();
  for (const survey of SURVEYS) {
    const url = survey.self || (onCds ? survey.cds : survey.mirror);
    if (url) surveyUrl.set(survey.key, url);
  }
  // Mellinger has no mirror, so it is in the map only when Strasbourg answered.
  // That makes its presence the test: the wide view falls back to our own sky
  // exactly when the original cannot be served.
  const defaultKey = surveyUrl.has(WIDE_KEY) ? WIDE_KEY : WIDE_SPARE_KEY;
  const DEFAULT_SURVEY = surveyUrl.get(defaultKey);
  const SHARP_SURVEY = surveyUrl.get(SHARP_KEY);
  if (!onCds) console.info('[atlas] Strasbourg is not answering. Using mirrors.');

  await A.init;

  const wrap = document.querySelector('.sky-wrap');
  const aladin = A.aladin($('sky'), {
    survey: DEFAULT_SURVEY,
    fov: coveringFov(wrap),
    projection: 'AIT',
    cooFrame: 'ICRS',
    target: '6 +10',
    backgroundColor: '#080706',
    showReticle: false,
    showZoomControl: false,
    showLayersControl: false,
    showFullscreenControl: false,
    showGotoControl: false,
    showShareControl: false,
    showSimbadPointerControl: false,
    showSettingsControl: false,
    showProjectionControl: false,
    showFrame: false,
    showCooGrid: false,
    showStatusBar: false,
    showContextMenu: false,
    realFullscreen: false,

    // Left on, the renderer posts the page URL, the referrer and what the
    // viewer is doing to a usage logger in Strasbourg. That hands a third
    // party the hash of whichever photograph each visitor opened, and while
    // the data centre is down it is also an uncaught error on every load.
    log: false,
  });

  // The renderer clears the space around the projected sky to a flat grey
  // and offers no setting for it (backgroundColor only reaches inside the
  // projection). Holding its clear colour at the page's own near black lets
  // the sky sit in the page instead of on a grey card.
  attempt('surround', () => {
    const canvas = $('sky').querySelector('.aladin-imageCanvas');
    const gl = canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
    if (!gl) return;
    const clear = gl.clearColor.bind(gl);
    const hold = () => clear(8 / 255, 7 / 255, 6 / 255, 1);
    gl.clearColor = hold;
    hold();
  });

  /* --- Constellation figures, borders and names ------------------- */

  const figuresOverlay = attempt('figures', () => {
    const overlay = A.graphicOverlay({ name: 'Constellation figures', color: FIGURE_COLOUR, lineWidth: 1.4 });
    aladin.addOverlay(overlay);
    for (const figure of skyLines.figures) {
      for (const line of figure.lines) overlay.add(A.polyline(line));
    }
    // Off by default: the first view should be the sky and the photographs,
    // with the reference layers there for whoever wants them.
    overlay.hide();
    return overlay;
  });

  const bordersOverlay = attempt('borders', () => {
    const overlay = A.graphicOverlay({ name: 'Constellation borders', color: BORDER_COLOUR, lineWidth: 1 });
    aladin.addOverlay(overlay);
    for (const line of skyLines.borders) overlay.add(A.polyline(line));
    overlay.hide();
    return overlay;
  });

  const namesCatalog = attempt('names', () => {
    const catalog = A.catalog({
      name: 'Constellation names',
      sourceSize: 8,
      color: 'rgba(0,0,0,0)',
      shape: 'square',
      displayLabel: true,
      labelColumn: 'name',
      labelColor: LABEL_COLOUR,
      // Italic capitals and lower case, the way the classical star atlases
      // letter their constellations.
      labelFont: 'italic 400 15px "Bodoni Moda", Didot, serif',
    });
    aladin.addCatalog(catalog);
    catalog.addSources(
      skyLines.constellations.map((c) => A.source(c.ra, c.dec, { name: c.name })),
    );
    catalog.hide();
    return catalog;
  });

  /* --- The captured fields ---------------------------------------- */

  const fields = createFieldsLayer({ canvas: $('sky-thumbs'), container: wrap, aladin });
  fields.setImages(mapped);

  /* --- View helpers ----------------------------------------------- */

  // Aitoff throughout. The projection only changes when the visitor picks a
  // different one — nothing switches under them as they zoom.
  let activeProjection = 'AIT';
  let introDismissed = false;

  /** Clears the opening panel the first time the visitor engages with the map. */
  function dismissIntro() {
    if (introDismissed) return;
    introDismissed = true;
    const intro = $('intro');
    if (intro) intro.classList.add('is-gone');
  }

  // Until the visitor steps in, the opening view is ours to keep. A window
  // dragged to a new shape, or a phone turned on its side, would otherwise
  // uncover the edge of the map.
  new ResizeObserver(() => {
    if (introDismissed) return;
    attempt('opening view', () => aladin.setFoV(coveringFov(wrap)));
  }).observe(wrap);

  const currentFov = () => {
    const fov = attempt('getFov', () => aladin.getFov());
    return Array.isArray(fov) ? fov[0] : WHOLE_SKY_FOV;
  };

  function setProjection(name) {
    if (name === activeProjection) return;
    activeProjection = name;
    attempt('setProjection', () => aladin.setProjection(name));
  }

  function setFov(value, arriving = false) {
    const clamped = Math.min(MAX_FOV, Math.max(MIN_FOV, value));
    attempt('setFoV', () => aladin.setFoV(clamped));
    // Answer the zoom straight away rather than waiting for the next frame.
    applySurvey(clamped, arriving);
  }

  /** Frames one image: centred, with room around it to see the context. */
  function flyTo(image) {
    if (!image.sky) return;
    const extent = Math.max(image.sky.fovWidth || 1, image.sky.fovHeight || 1);
    setFov(extent * 2.4, true);
    attempt('gotoRaDec', () => aladin.gotoRaDec(image.sky.ra, image.sky.dec));
    dismissIntro();
  }

  function resetView() {
    attempt('gotoRaDec', () => aladin.gotoRaDec(90, 10));
    attempt('setFoV', () => aladin.setFoV(WHOLE_SKY_FOV));
  }

  /* --- Selection --------------------------------------------------- */

  let selected = null;

  function select(image, { fly = false } = {}) {
    selected = image;
    fields.setSelected(image ? image.hash : null);
    markRailActive(image ? image.hash : null);
    if (!image) return;
    if (fly) flyTo(image);
    openDetail(image);
    history.replaceState(null, '', '#' + image.hash);
  }

  function clearSelection() {
    selected = null;
    fields.setSelected(null);
    markRailActive(null);
    history.replaceState(null, '', location.pathname + location.search);
  }

  document.addEventListener('detail:close', clearSelection);
  setLocateHandler((image) => {
    flyTo(image);
    if (window.matchMedia('(max-width: 900px)').matches) closeDetail();
  });

  /* --- The rail ---------------------------------------------------- */

  const listEl = $('rail-list');
  const countEl = $('rail-count');
  const searchEl = $('search');
  const constellationEl = $('filter-constellation');
  const sortEl = $('sort');

  for (const id of catalogue.totals.constellations) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = constellationName.get(id) || id;
    constellationEl.append(option);
  }

  const SORTS = {
    published: (a, b) => (b.published || '').localeCompare(a.published || ''),
    oldest: (a, b) => a.plate - b.plate,
    integration: (a, b) => b.acquisitions.totalHours - a.acquisitions.totalHours,
    likes: (a, b) => b.stats.likes - a.stats.likes,
    ra: (a, b) => (a.sky ? a.sky.ra : 999) - (b.sky ? b.sky.ra : 999),
    title: (a, b) => a.title.localeCompare(b.title),
  };

  function visibleImages() {
    const query = searchEl.value.trim().toLowerCase();
    const constellation = constellationEl.value;
    return images
      .filter((i) => !constellation || i.constellation === constellation)
      .filter((i) => !query || (index.get(i.hash) || '').includes(query))
      .sort(SORTS[sortEl.value] || SORTS.published);
  }

  function railItem(image) {
    // Nominations are left to the full record; the list names the honours
    // that set a photograph apart.
    const award = topAward(image);
    const honour =
      award && award.className !== 'award--tpn'
        ? `<span class="rail-item__award award ${award.className}">${esc(award.label)}</span>`
        : '';
    const place = image.constellation
      ? esc(constellationName.get(image.constellation) || image.constellation)
      : 'Solar system';
    const hours = image.acquisitions.totalHours
      ? ' · ' + esc(formatHours(image.acquisitions.totalHours))
      : '';

    return `<li class="rail-item" data-hash="${esc(image.hash)}" tabindex="0" role="button">
        <img class="rail-item__thumb fade-in" loading="lazy" alt=""
             src="${esc(image.thumbnails.small || '')}" onload="this.classList.add('is-loaded')">
        <div>
          <div class="rail-item__title">${esc(image.title)}</div>
          <div class="rail-item__meta">${place}${hours}</div>
          ${honour}
        </div>
        <span class="rail-item__no">${image.plate}</span>
      </li>`;
  }

  function renderRail() {
    const list = visibleImages();
    listEl.innerHTML = list.length
      ? list.map(railItem).join('')
      : '<li class="rail__empty">Nothing matches that search</li>';

    const total = images.length;
    countEl.textContent =
      list.length === total ? total + ' photographs' : list.length + ' of ' + total;

    markRailActive(selected ? selected.hash : null);
  }

  function markRailActive(hash) {
    for (const el of listEl.querySelectorAll('.rail-item')) {
      el.classList.toggle('is-active', el.dataset.hash === hash);
    }
    if (!hash) return;
    const active = listEl.querySelector('.rail-item.is-active');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  const imageFor = (hash) => images.find((i) => i.hash === hash) || null;

  listEl.addEventListener('click', (event) => {
    const item = event.target.closest('.rail-item');
    if (!item) return;
    const image = imageFor(item.dataset.hash);
    if (image) select(image, { fly: true });
  });

  listEl.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const item = event.target.closest('.rail-item');
    if (!item) return;
    event.preventDefault();
    const image = imageFor(item.dataset.hash);
    if (image) select(image, { fly: true });
  });

  listEl.addEventListener('pointerover', (event) => {
    const item = event.target.closest('.rail-item');
    fields.setHovered(item ? item.dataset.hash : null);
  });
  listEl.addEventListener('pointerleave', () => fields.setHovered(null));

  searchEl.addEventListener('input', renderRail);
  constellationEl.addEventListener('change', renderRail);
  sortEl.addEventListener('change', renderRail);
  renderRail();

  /* --- Map controls ------------------------------------------------ */

  for (const button of document.querySelectorAll('[data-zoom]')) {
    button.addEventListener('click', () => {
      const factor = button.dataset.zoom === 'in' ? 1 / 1.7 : 1.7;
      setFov(currentFov() * factor);
      dismissIntro();
    });
  }

  $('reset-view').addEventListener('click', resetView);

  const bindToggle = (id, handler) => {
    const el = $(id);
    el.addEventListener('change', () => handler(el.checked));
  };

  bindToggle('t-figures', (on) =>
    attempt('toggle figures', () => (on ? figuresOverlay.show() : figuresOverlay.hide())),
  );
  bindToggle('t-borders', (on) =>
    attempt('toggle borders', () => (on ? bordersOverlay.show() : bordersOverlay.hide())),
  );
  bindToggle('t-names', (on) =>
    attempt('toggle names', () => (on ? namesCatalog.show() : namesCatalog.hide())),
  );
  bindToggle('t-grid', (on) =>
    attempt('toggle grid', () => {
      if (aladin.setCooGrid) aladin.setCooGrid({ enabled: on, color: GRID_COLOUR });
      else if (on) aladin.showCooGrid();
      else aladin.hideCooGrid();
    }),
  );
  bindToggle('t-fields', (on) => fields.setShowFields(on));
  bindToggle('t-photos', (on) => fields.setShowPhotos(on));

  /* --- Survey, and sharpening as you zoom -------------------------- */

  const surveyEl = $('survey');
  for (const option of [...surveyEl.options]) {
    if (!surveyUrl.has(option.value)) option.remove();
  }
  surveyEl.value = defaultKey;

  let baseSurvey = DEFAULT_SURVEY;
  let sharp = false;
  let sharpLayer = null;
  let sharpLaid = false;
  let sharpFade = 0;
  let sharpWait = 0;

  /**
   * True once the sharp survey has its own picture of the current view. A point
   * reads as nothing until its tile is in. One of the five may be missing, so a
   * single tile that fails to load cannot hold the rest back.
   */
  function sharpHasArrived() {
    if (!sharpLayer.added) return false;
    const [width, height] = aladin.getSize();
    const seen = ARRIVAL_POINTS.filter(([x, y]) => sharpLayer.readPixel(width * x, height * y));
    return seen.length >= ARRIVAL_POINTS.length - 1;
  }

  /**
   * Brings the sharp survey up over the wide one, or lets it go again. It is
   * laid on top rather than swapped in, and held back until its tiles have
   * come, because either shortcut blacks out the sky right where the visitor is
   * looking. On a slow line the wide sky simply stays until there is something
   * better to show.
   */
  function fadeSharp(on) {
    clearTimeout(sharpWait);
    cancelAnimationFrame(sharpFade);

    if (on && !sharpLaid) {
      sharpLaid = !!attempt('sharp survey', () => {
        sharpLayer ??= A.imageHiPS(SHARP_SURVEY);
        aladin.setOverlayImageLayer(sharpLayer, 'sharp');
        sharpLayer.setOpacity(UNSEEN);
        return true;
      });
    }
    if (!sharpLaid) return;
    if (on && !attempt('sharp tiles', sharpHasArrived)) {
      sharpWait = setTimeout(fadeSharp, ARRIVAL_POLL_MS, true);
      return;
    }

    const from = sharpLayer.getOpacity();
    const to = on ? 1 : 0;
    const began = performance.now();
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - began) / SHARPEN_MS));
      const eased = t * t * (3 - 2 * t);
      sharpLayer.setOpacity(from + (to - from) * eased);
      if (t < 1) sharpFade = requestAnimationFrame(step);
      else if (!on) liftSharp();
    };
    sharpFade = requestAnimationFrame(step);
  }

  /**
   * Takes the faded survey off altogether, since a layer nobody can see still
   * downloads its tiles. One that was called for and then dropped before it had
   * even been laid has to arrive before it can be lifted.
   */
  function liftSharp() {
    if (!sharpLayer.added) {
      sharpWait = setTimeout(liftSharp, ARRIVAL_POLL_MS);
      return;
    }
    attempt('sharp survey', () => aladin.removeImageLayer('sharp'));
    sharpLaid = false;
  }

  /**
   * Decides whether the current field calls for the sharp survey, and acts only
   * when the answer changes, since this runs on every view update. Flying to a
   * photograph leans towards sharp, so that one landing between the two limits
   * still arrives on a crisp sky.
   */
  function applySurvey(fov, arriving = false) {
    const allowed = $('t-sharpen').checked && SHARP_SURVEY && baseSurvey === DEFAULT_SURVEY;
    const wanted = !!allowed && fov < (sharp || arriving ? SOFTEN_ABOVE : SHARPEN_BELOW);
    if (wanted === sharp) return;
    sharp = wanted;
    fadeSharp(sharp);
  }

  surveyEl.addEventListener('change', (event) => {
    baseSurvey = surveyUrl.get(event.target.value) || DEFAULT_SURVEY;
    attempt('setBaseImageLayer', () => aladin.setBaseImageLayer(baseSurvey));
    applySurvey(currentFov());
  });

  $('t-sharpen').addEventListener('change', () => applySurvey(currentFov()));

  $('projection').addEventListener('change', (event) => setProjection(event.target.value));

  const railEl = $('rail');
  const closeRail = () => railEl.classList.remove('is-open');
  $('rail-toggle').addEventListener('click', () => railEl.classList.toggle('is-open'));
  $('rail-close').addEventListener('click', closeRail);

  // On a narrow screen the rail covers the map, so picking an image should
  // hand the map back rather than leave the list in the way.
  const narrow = () => window.matchMedia('(max-width: 980px)').matches;
  listEl.addEventListener('click', () => {
    if (narrow()) closeRail();
  });

  /* --- Pointer ------------------------------------------------------
     Aladin stops propagation on its own canvas, so these listen in the
     capture phase and never call preventDefault. Panning and zooming
     stay entirely Aladin's; this only decides what was clicked.       */

  const tip = $('sky-tip');
  const tipImg = $('sky-tip-img');
  const tipTitle = $('sky-tip-title');
  const tipSub = $('sky-tip-sub');
  let press = null;

  // Proximity radius for the hit test. Fingertips need a far larger target
  // than a cursor.
  const HIT_TOLERANCE = { mouse: 15, pen: 18, touch: 30 };
  const toleranceFor = (type) => HIT_TOLERANCE[type] ?? HIT_TOLERANCE.touch;

  // Which image the tap-preview card is currently showing, so a second tap on
  // the same frame can open it rather than just re-previewing it.
  let previewed = null;

  function hideTip() {
    tip.hidden = true;
    tip.classList.remove('is-pinned');
    previewed = null;
    fields.setHovered(null);
    wrap.style.cursor = '';
  }

  // Anything drawn over the map that should absorb its own clicks rather than
  // selecting whatever frame happens to sit behind it.
  const isChrome = (target) =>
    target.closest('.sky-controls, .sky-readout, .rail-toggle, .rail, .intro');

  const localPoint = (event) => {
    const rect = wrap.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, rect };
  };

  /**
   * Fills the card. `pinned` is the touch presentation: the card sits at the
   * bottom of the map, takes taps of its own, and stays until dismissed.
   * Otherwise it trails the cursor and ignores the pointer.
   */
  function showTip(image, x, y, rect, pinned) {
    tipImg.src = image.thumbnails.small || '';
    tipTitle.textContent = image.title;
    const place = image.constellation
      ? constellationName.get(image.constellation) || image.constellation
      : 'Solar system';
    tipSub.textContent = place + ' · ' + formatHours(image.acquisitions.totalHours);
    tip.hidden = false;
    tip.classList.toggle('is-pinned', !!pinned);

    if (pinned) {
      tip.style.left = '';
      tip.style.top = '';
      return;
    }
    const width = tip.offsetWidth || 260;
    const height = tip.offsetHeight || 74;
    tip.style.left = Math.min(Math.max(8, x + 16), rect.width - width - 8) + 'px';
    tip.style.top = Math.min(Math.max(8, y + 16), rect.height - height - 8) + 'px';
  }

  /**
   * What a completed tap or click on the map means.
   *
   * With a cursor there is already a hover card, so a click goes straight to
   * the full details. With a finger there is no hover, so the first tap raises
   * the card and a second tap on the same frame opens it — which also gives
   * somewhere to aim when frames overlap.
   */
  function handleTap(image, type) {
    dismissIntro();
    if (type === 'mouse') {
      hideTip();
      select(image);
      return;
    }
    if (previewed === image.hash) {
      hideTip();
      select(image);
      return;
    }
    previewed = image.hash;
    fields.setHovered(image.hash);
    showTip(image, 0, 0, null, true);
  }

  wrap.addEventListener(
    'pointerdown',
    (event) => {
      if (isChrome(event.target) || tip.contains(event.target)) return;
      press = { type: event.pointerType };
    },
    true,
  );

  wrap.addEventListener(
    'pointermove',
    (event) => {
      // Moving onto the controls must clear the card too, or it is left
      // stranded over the map with nothing under the pointer.
      if (isChrome(event.target)) {
        if (!tip.classList.contains('is-pinned')) hideTip();
        return;
      }

      // Hover only exists for a cursor. On touch the card is raised by a tap
      // instead, further down.
      if (event.pointerType !== 'mouse') return;

      const { x, y, rect } = localPoint(event);
      const hit = fields.hitTest(x, y, toleranceFor('mouse'));
      fields.setHovered(hit ? hit.hash : null);
      wrap.style.cursor = hit ? 'pointer' : '';
      if (hit) showTip(hit, x, y, rect, false);
      else tip.hidden = true;
    },
    true,
  );

  /*
     Taps come from the click event rather than being reconstructed from
     pointerdown/pointerup. The browser already distinguishes a tap from a pan
     using the platform's own thresholds and its knowledge of the gesture the
     touch was consumed by — hand-rolling that from raw coordinates got it
     wrong on real hardware.
  */
  wrap.addEventListener(
    'click',
    (event) => {
      const type = press ? press.type : 'mouse';
      press = null;
      if (isChrome(event.target) || tip.contains(event.target)) return;

      const { x, y } = localPoint(event);
      const hit = fields.hitTest(x, y, toleranceFor(type));
      if (hit) handleTap(hit, type);
      else if (tip.classList.contains('is-pinned')) hideTip();
    },
    true,
  );

  // The card itself: tapping it opens the image, the cross dismisses it.
  tip.addEventListener('click', (event) => {
    event.stopPropagation();
    if (event.target.closest('.sky-tip__close')) {
      hideTip();
      return;
    }
    const image = previewed ? imageFor(previewed) : null;
    hideTip();
    if (image) select(image);
  });

  // A cancelled gesture (scroll takeover, call interruption) must not leave a
  // half-finished press behind.
  wrap.addEventListener('pointercancel', () => {
    press = null;
  }, true);

  wrap.addEventListener('pointerleave', () => {
    if (!tip.classList.contains('is-pinned')) hideTip();
  });
  // Opening the detail panel covers the map; the card underneath is just clutter.
  document.addEventListener('detail:open', hideTip);

  /* --- Readout and redraw loop -------------------------------------- */

  const roRa = $('ro-ra');
  const roDec = $('ro-dec');
  const roFov = $('ro-fov');
  let last = { ra: null, dec: null, fov: null };

  function tick() {
    const centre = attempt('getRaDec', () => aladin.getRaDec());
    const fov = currentFov();
    if (centre && (centre[0] !== last.ra || centre[1] !== last.dec || fov !== last.fov)) {
      last = { ra: centre[0], dec: centre[1], fov };
      applySurvey(fov);
      fields.draw();
      roRa.textContent = formatRa(centre[0]);
      roDec.textContent = formatDec(centre[1]);
      roFov.textContent = formatAngle(fov);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  /* --- Introduction, deep link, reveal -------------------------------- */

  const intro = $('intro');
  $('intro-stats').innerHTML = [
    [String(catalogue.totals.images), 'Photographs'],
    [String(Math.round(catalogue.totals.integrationHours)), 'Hours of exposure'],
    [String(catalogue.totals.constellations.length), 'Constellations'],
  ]
    .map(
      ([value, label]) =>
        `<div class="figure"><span class="figure__v">${value}</span><span class="figure__k">${label}</span></div>`,
    )
    .join('');

  $('intro-go').addEventListener('click', dismissIntro);

  // The photograph that took the Greenwich title is credited on the opening
  // view, and choosing the credit goes straight to its place in the sky.
  const prized = images.find(prizeFeature);
  if (prized) {
    const prize = prizeFeature(prized);
    const honour = $('intro-honour');
    honour.href = '#' + prized.hash;
    honour.innerHTML =
      `<span class="intro__honour-title">${esc(prize.label)}</span>` +
      `<span class="intro__honour-text">${esc(prize.host)}. ${esc(prize.note)}</span>` +
      '<span class="intro__honour-link arrow-link">See the photograph</span>';
    honour.hidden = false;
    honour.addEventListener('click', (event) => {
      event.preventDefault();
      dismissIntro();
      select(prized, { fly: true });
    });
  }
  intro.addEventListener('click', (event) => {
    if (event.target === intro) dismissIntro();
  });

  $('sky-loading').classList.add('is-done');

  const deepLink = decodeURIComponent(location.hash.replace('#', ''));
  if (deepLink) {
    const image = imageFor(deepLink);
    if (image) {
      dismissIntro();
      select(image, { fly: true });
    }
  }
}

boot().catch((err) => {
  console.error(err);
  showError(
    'Something went wrong loading the atlas: ' +
      esc(err && err.message ? err.message : String(err)) +
      '. Try reloading the page.',
  );
});
