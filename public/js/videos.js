/* ---------------------------------------------------------------
   Videos page. Reads data/channel.json and links out to YouTube;
   nothing is embedded, so no third-party player loads on this site.
   --------------------------------------------------------------- */

import { loadChannel } from './data.js';

const $ = (id) => document.getElementById(id);

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

// YouTube serves these stills straight from its own image host. The high
// quality one is 4:3 with the picture letterboxed inside, so the frames crop
// it back to 16:9.
const still = (id, size) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/${size}.jpg`;
const watchUrl = (id) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

/* Not every video has the full HD still. When it is missing YouTube answers
   with a small grey placeholder rather than an error, so the size is the
   tell, and the frame drops back to the still that always exists. */
window.__filmStill = (img) => {
  if (img.naturalWidth > 200) {
    img.classList.add('is-loaded');
    return;
  }
  img.onload = () => img.classList.add('is-loaded');
  img.src = img.dataset.fallback;
};

function lead(video) {
  return `<a class="lead-film__link" href="${watchUrl(video.id)}" target="_blank" rel="noopener">
      <span class="lead-film__frame">
        <img class="fade-in" src="${still(video.id, 'maxresdefault')}" data-fallback="${still(video.id, 'hqdefault')}"
             alt="" onload="__filmStill(this)" onerror="__filmStill(this)">
        <span class="play" aria-hidden="true"></span>
      </span>
      <span class="lead-film__text">
        <span class="lead-film__kicker">The latest</span>
        <span class="lead-film__title">${esc(video.title)}</span>
        <span class="lead-film__meta">${video.length ? esc(video.length) + ' · ' : ''}On YouTube</span>
        <span class="arrow-link arrow-link--out">Watch the video</span>
      </span>
    </a>`;
}

function film(video) {
  return `<a class="film" href="${watchUrl(video.id)}" target="_blank" rel="noopener">
      <span class="film__frame">
        <img class="fade-in" src="${still(video.id, 'hqdefault')}" alt="" loading="lazy"
             onload="this.classList.add('is-loaded')">
        ${video.length ? `<span class="film__length">${esc(video.length)}</span>` : ''}
      </span>
      <span class="film__title">${esc(video.title)}</span>
      <span class="film__go">Watch on YouTube</span>
    </a>`;
}

async function main() {
  const channel = await loadChannel();
  const { videoCount, videos } = channel.youtube;
  const [latest, ...rest] = videos;

  $('subscribe').href = channel.links.youtube;
  if (latest) $('lead-film').innerHTML = lead(latest);
  $('videos').innerHTML = rest.map(film).join('');
  $('films-count').textContent = `The ${videos.length} most recent of ${videoCount}`;
}

main().catch((err) => {
  console.error(err);
  $('videos-lede').textContent =
    'The channel list could not be loaded: ' + (err && err.message ? err.message : String(err));
});
