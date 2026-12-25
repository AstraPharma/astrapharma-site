/* ---------------------------------------------------------------
   Loads the harvested catalogue and provides the formatting helpers
   the pages share. Paths resolve relative to this file, so the same
   module works from the site root and from /pages.
   --------------------------------------------------------------- */

const url = (path) => new URL(path, import.meta.url).href;

let cataloguePromise = null;
let skyLinesPromise = null;
let channelPromise = null;

export function loadCatalogue() {
  cataloguePromise ??= fetch(url('../data/images.json'))
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load the image catalogue (${r.status})`);
      return r.json();
    })
    .then(numberPlates);
  return cataloguePromise;
}

/**
 * Numbers every photograph in the order it entered the collection, oldest
 * first. The number is printed beside the title everywhere it appears, so it
 * has to stay the same whatever a page happens to be sorted by.
 */
function numberPlates(catalogue) {
  [...catalogue.images]
    .sort((a, b) => (a.published || '').localeCompare(b.published || ''))
    .forEach((image, i) => {
      image.plate = i + 1;
    });
  return catalogue;
}

export function loadSkyLines() {
  skyLinesPromise ??= fetch(url('../data/sky-lines.json')).then((r) => {
    if (!r.ok) throw new Error(`Could not load the constellation data (${r.status})`);
    return r.json();
  });
  return skyLinesPromise;
}

export function loadChannel() {
  channelPromise ??= fetch(url('../data/channel.json')).then((r) => {
    if (!r.ok) throw new Error(`Could not load the channel data (${r.status})`);
    return r.json();
  });
  return channelPromise;
}

/* --- Coordinates ------------------------------------------------- */

/**
 * Right ascension in degrees to sexagesimal hours, e.g. "22h 32m 17.0s".
 * Rounded to tenths of a second before it is split up, so a value a hair
 * under the hour reads 6h 00m 00.0s rather than 5h 59m 60.0s.
 */
export function formatRa(deg) {
  if (deg == null) return 'Not recorded';
  const hours = ((deg % 360) + 360) % 360 / 15;
  const tenths = Math.round(hours * 36000) % 864000;
  const h = Math.floor(tenths / 36000);
  const m = Math.floor((tenths % 36000) / 600);
  const s = (tenths % 600) / 10;
  return `${h}h ${String(m).padStart(2, '0')}m ${s.toFixed(1).padStart(4, '0')}s`;
}

/** Declination in degrees to sexagesimal, e.g. "+40° 37′ 12″", rounded the same way. */
export function formatDec(deg) {
  if (deg == null) return 'Not recorded';
  const sign = deg < 0 ? '−' : '+';
  const seconds = Math.round(Math.abs(deg) * 3600);
  const d = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${sign}${d}° ${String(m).padStart(2, '0')}′ ${String(s).padStart(2, '0')}″`;
}

/** Angle in degrees, switched to arcminutes below a degree. */
export function formatAngle(deg) {
  if (deg == null) return 'Not recorded';
  if (deg < 1) return `${(deg * 60).toFixed(1)}′`;
  return `${deg.toFixed(2)}°`;
}

export function formatFov(sky) {
  if (!sky?.fovWidth || !sky?.fovHeight) return 'Not recorded';
  return `${formatAngle(sky.fovWidth)} × ${formatAngle(sky.fovHeight)}`;
}

/* --- Numbers, times, dates --------------------------------------- */

export function formatHours(hours) {
  if (!hours) return 'Not recorded';
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  if (minutes === 60) return `${whole + 1}h`;
  return minutes ? `${whole}h ${minutes}m` : `${whole}h`;
}

export function formatCount(n) {
  if (n == null) return 'Not recorded';
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

export function formatDate(iso) {
  if (!iso) return 'Not recorded';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** The plain calendar date, for columns that have to line up. */
export const isoDate = (iso) => (iso ? String(iso).slice(0, 10) : '');

export function formatNightRange(acquisitions) {
  const { firstNight, lastNight, nightCount } = acquisitions ?? {};
  if (!firstNight) return 'Not recorded';
  const nights = `${nightCount} night${nightCount === 1 ? '' : 's'}`;
  if (firstNight === lastNight) return `${nights}, ${formatDate(firstNight)}`;
  return `${nights}, ${formatDate(firstNight)} to ${formatDate(lastNight)}`;
}

/* --- Presentation ------------------------------------------------ */

const FILTER_COLOURS = {
  L: 'var(--f-l)',
  R: 'var(--f-r)',
  G: 'var(--f-g)',
  B: 'var(--f-b)',
  H_ALPHA: 'var(--f-ha)',
  O_III: 'var(--f-oiii)',
  S_II: 'var(--f-sii)',
};

export const filterColour = (type) => FILTER_COLOURS[type] ?? 'var(--f-other)';

const featureOf = (image, kind) =>
  (image.features ?? []).find((f) => f.kind === kind) ?? null;

/** The Greenwich title, on the photograph that won it. */
export const prizeFeature = (image) => featureOf(image, 'apy');

/** The APOD entry for an image, if it has one. */
export const apodFeature = (image) => featureOf(image, 'apod');

/**
 * The single most significant honour on an image. Astronomy Photographer of the
 * Year stands above everything, then a NASA Astronomy Picture of the Day, which
 * outranks anything AstroBin awards.
 */
export function topAward(image) {
  const prize = prizeFeature(image);
  if (prize) {
    return { label: prize.label, short: prize.short, className: 'award--apy', url: prize.url };
  }
  const apod = apodFeature(image);
  if (apod) {
    return { label: 'NASA APOD', short: 'NASA APOD', className: 'award--apod', url: apod.url };
  }
  const a = image.awards;
  if (a.isIotd) return { label: 'Image of the Day', short: 'IOTD', className: 'award--iotd' };
  if (a.isTopPick) return { label: 'Top Pick', short: 'Top Pick', className: 'award--tp' };
  if (a.isTopPickNomination)
    return { label: 'Top Pick nomination', short: 'Nominated', className: 'award--tpn' };
  return null;
}

const SUBJECT_LABELS = {
  DEEP_SKY: 'Deep sky',
  SOLAR_SYSTEM: 'Solar system',
  WIDE_FIELD: 'Wide field',
  STAR_TRAILS: 'Star trails',
  NORTHERN_LIGHTS: 'Aurora',
  OTHER: 'Other',
};

export const subjectLabel = (type) => SUBJECT_LABELS[type] ?? 'Deep sky';

/** Strips AstroBin's description HTML down to safe text paragraphs. */
export function descriptionParagraphs(html) {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = [...doc.body.querySelectorAll('p, div, li')]
    .map((el) => el.textContent.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (blocks.length) return blocks;
  const flat = doc.body.textContent.replace(/\s+/g, ' ').trim();
  return flat ? [flat] : [];
}

/** Everything the search box should match against. */
export function searchIndex(image) {
  return [
    image.title,
    image.constellation,
    ...(image.sky?.objectsInField ?? []),
    ...Object.values(image.equipment).flat().map((g) => g.name),
    image.location?.name,
    ...descriptionParagraphs(image.descriptionHtml),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}
