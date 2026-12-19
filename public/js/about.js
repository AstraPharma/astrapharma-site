/* ---------------------------------------------------------------
   About page. The figures, sites and equipment list are generated
   from the catalogue so they never drift out of date; the story is
   Ali's own words, taken from the channel data.
   --------------------------------------------------------------- */

import { loadCatalogue, loadChannel } from './data.js';

const $ = (id) => document.getElementById(id);

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const COUNTRIES = { KW: 'Kuwait' };

/* A date written out in full, e.g. 2 December 2026. */
const longDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

const plural = (n, one, many) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

// Hardware only. Software is harvested but deliberately not listed here.
const GEAR_GROUPS = [
  ['telescopes', 'Telescopes'],
  ['cameras', 'Cameras'],
  ['mounts', 'Mounts'],
  ['filters', 'Filters'],
  ['accessories', 'Accessories'],
  ['guidingTelescopes', 'Guiding optics'],
  ['guidingCameras', 'Guiding cameras'],
];

// Two columns of three; anything past that folds away behind a toggle.
const VISIBLE_GEAR = 6;

const listSentence = (parts) =>
  parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;

async function main() {
  const [catalogue, channel] = await Promise.all([loadCatalogue(), loadChannel()]);
  const { totals, equipment, sites } = catalogue;

  /* --- Portrait -------------------------------------------------------- */

  // Let the name take the width rather than show a broken frame.
  const portrait = $('portrait');
  const noPortrait = () => $('hero').classList.add('no-portrait');
  portrait.addEventListener('error', noPortrait);
  if (portrait.complete && portrait.naturalWidth === 0) noPortrait();

  /* --- Figures ---------------------------------------------------------- */

  const stats = [
    [String(totals.images), 'Photographs'],
    [Math.round(totals.integrationHours).toLocaleString('en-GB'), 'Hours of exposure'],
    [totals.frames.toLocaleString('en-GB'), 'Subframes'],
    [String(totals.constellations.length), 'Constellations'],
    [String(totals.iotd + totals.topPicks), 'AstroBin awards'],
    [String(totals.apod), 'NASA APOD'],
  ];
  $('stats').innerHTML = stats
    .map(
      ([value, label]) =>
        `<div class="figure"><span class="figure__v">${esc(value)}</span>` +
        `<span class="figure__k">${esc(label)}</span></div>`,
    )
    .join('');

  $('stats-note').textContent = `Figures from the catalogue as of ${longDate(catalogue.generated)}`;

  /* --- Story --------------------------------------------------------------- */

  // Ali's own account. Each paragraph may carry a style: "lede" opens the
  // piece larger, "feature" is the line the story turns on, "quote" is spoken.
  const story = channel.story;
  $('bio').innerHTML =
    story.paragraphs
      .map((paragraph) => {
        const text = esc(paragraph.text);
        if (paragraph.style === 'quote') return `<blockquote>${text}</blockquote>`;
        if (paragraph.style === 'feature') return `<p class="is-feature"><span>${text}</span></p>`;
        const cls = paragraph.style ? ` class="is-${paragraph.style}"` : '';
        return `<p${cls}>${text}</p>`;
      })
      .join('') +
    `<p class="story__signature"><span class="story__name">${esc(story.signature)}</span>` +
    `<span class="story__date">${esc(longDate(story.date))}</span></p>`;

  /* --- Observing sites ------------------------------------------------------ */

  $('sites').innerHTML = sites
    .map((site) => {
      const where = [site.state, COUNTRIES[site.country] ?? site.country]
        .filter(Boolean)
        .join(', ');
      const facts = [plural(site.images, 'photograph', 'photographs')];
      if (site.bortle != null) facts.push(`Bortle ${site.bortle}`);
      return `<div class="site">
          <h3 class="site__name">${esc(site.name)}</h3>
          <p class="site__where">${esc(where)}</p>
          <p class="site__facts">${esc(facts.join(' · '))}</p>
        </div>`;
    })
    .join('');

  /* --- Equipment --------------------------------------------------------------- */

  const gearLine = (g) =>
    `<li class="gear__item"><span>${esc(g.name)}</span>` +
    `<span class="gear__count" title="Credited on ${esc(plural(g.images, 'photograph', 'photographs'))}">${g.images}</span></li>`;

  $('gear').innerHTML = GEAR_GROUPS.map(([key, label]) => {
    const items = equipment.filter((g) => g.category === key);
    if (!items.length) return '';

    const rest = items.slice(VISIBLE_GEAR);
    const more = rest.length
      ? `<button class="gear__toggle arrow-link" type="button" aria-expanded="false"
                 data-count="${rest.length}">Show ${rest.length} more</button>`
      : '';

    return `<div class="gear__group">
        <h3 class="gear__label">${esc(label)}</h3>
        <div class="gear__body">
          <ul class="gear__list">${items.slice(0, VISIBLE_GEAR).map(gearLine).join('')}</ul>
          ${rest.length ? `<ul class="gear__list gear__more">${rest.map(gearLine).join('')}</ul>` : ''}
          ${more}
        </div>
      </div>`;
  }).join('');

  $('gear').addEventListener('click', (event) => {
    const toggle = event.target.closest('.gear__toggle');
    if (!toggle) return;
    const group = toggle.closest('.gear__group');
    const open = group.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Show fewer' : `Show ${toggle.dataset.count} more`;
  });

  /* --- Recognition --------------------------------------------------------------- */

  const awards = [];
  if (totals.iotd) awards.push(plural(totals.iotd, 'Image of the Day', 'Images of the Day'));
  if (totals.topPicks) awards.push(plural(totals.topPicks, 'Top Pick', 'Top Picks'));
  if (totals.topPickNominations)
    awards.push(plural(totals.topPickNominations, 'Top Pick nomination', 'Top Pick nominations'));

  $('awards-text').textContent = awards.length
    ? `In all, AstroBin’s editors have given the collection ${listSentence(awards)}.`
    : '';

  // The two honours that deserve more than a line in a paragraph: a NASA
  // Astronomy Picture of the Day, and an AstroBin Image of the Day.
  const honours = [];

  for (const image of catalogue.images) {
    const apod = (image.features ?? []).find((f) => f.kind === 'apod');
    if (!apod) continue;
    honours.push({
      image,
      kicker: 'NASA Astronomy Picture of the Day',
      title: apod.title,
      date: apod.date,
      url: apod.url,
      cta: 'Read it on apod.nasa.gov',
    });
  }

  for (const image of catalogue.images) {
    if (!image.awards.isIotd) continue;
    honours.push({
      image,
      kicker: 'AstroBin Image of the Day',
      title: image.title,
      date: image.awards.iotdDate ?? image.published,
      url: image.astrobinUrl,
      cta: 'View it on AstroBin',
    });
  }

  $('honours').innerHTML = honours
    .map((h) => {
      const small = h.image.thumbnails.regular || h.image.thumbnails.card || '';
      const large = h.image.thumbnails.hd || small;
      // The APOD title differs from the photograph's own; an Image of the
      // Day is the photograph itself, so there is nothing to repeat.
      const subject = h.title === h.image.title ? '' : ` · ${h.image.title}`;
      return `<a class="honour" href="${esc(h.url)}" target="_blank" rel="noopener">
          <span class="honour__frame">
            <img class="fade-in" src="${esc(small)}" srcset="${esc(small)} 620w, ${esc(large)} 1824w"
                 sizes="(max-width: 640px) 88vw, (max-width: 1000px) 44vw, 380px"
                 alt="${esc(h.image.title)}" loading="lazy" onload="this.classList.add('is-loaded')">
          </span>
          <span class="honour__kicker">${esc(h.kicker)}</span>
          <span class="honour__title">${esc(h.title)}</span>
          <span class="honour__meta">${esc(longDate(h.date))}${esc(subject)}</span>
          <span class="honour__link arrow-link arrow-link--out">${esc(h.cta)}</span>
        </a>`;
    })
    .join('');
}

main().catch((err) => {
  console.error(err);
  const awards = $('awards-text');
  if (awards) awards.textContent = 'The collection data could not be loaded.';
});
