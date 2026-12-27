# AstraPharma · astrophotography site

The website for **AstraPharma** (Ali Alobaidly). Its centrepiece is an
interactive atlas of the real sky: pan and zoom anywhere on the celestial
sphere, and every photograph is painted into the exact patch of sky it was
taken from, at the right size and rotation, worked out from its plate solve.
Click a frame to open everything known about it.

No build step, no framework, nothing to install. Plain HTML, CSS and JavaScript
modules, a couple of JSON data files, and self-hosted fonts.

## Running it locally

```bash
npm start
```

Then open <http://localhost:4173>. The pages must be served over HTTP rather
than opened as `file://`, because they fetch the data files.

## What is where

**Everything deployable lives in `public/`.** Tooling lives outside it and is
never uploaded or reachable from the web.

```
public/
  index.html            Sky atlas, the main page
  pages/gallery.html    The whole collection, hung as prints or listed as an index
  pages/videos.html     The YouTube channel
  pages/about.html      Story, observing sites, full equipment list
  pages/_template.html  Copy this to start a new page

  css/fonts.css         Self-hosted Bodoni Moda and Jost
  css/base.css          Design tokens and everything shared (masthead, menu, footer, record)
  css/skymap.css        The atlas
  css/gallery.css       The hang and the index
  css/videos.css        The videos page
  css/about.css         The about page

  js/chrome.js          Masthead, menu and footer. THE PAGE LIST LIVES HERE
  js/data.js            Loads the data files; all the formatting helpers
  js/detail.js          The record of one photograph, shared by atlas and gallery
  js/sky-fields.js      Draws the photographs onto the sky, and hit-tests clicks
  js/skymap.js          Atlas controller: Aladin, overlays, rail, controls
  js/gallery.js         Gallery page
  js/videos.js          Videos page
  js/about.js           About page

  data/images.json      The catalogue: every image and everything about it
  data/sky-lines.json   Constellation figures, borders and label positions
  data/channel.json     Brand details, social links, bio and the video list

  assets/               Logo files, hero photograph, fonts, favicon

scripts/harvest.mjs             Rebuilds public/data/images.json from AstroBin
scripts/build-constellations.mjs  Builds public/data/sky-lines.json
scripts/build-brand.mjs         Builds the mark and favicon from the lockup
scripts/fetch-fonts.mjs         Re-downloads the two typefaces into assets/fonts
scripts/sources/                Raw d3-celestial files, build inputs only
scripts/serve.mjs               The local dev server (serves public/ only)
wrangler.jsonc                  Cloudflare config: which folder to deploy
```

## Adding a new page

1. Copy `public/pages/_template.html` and rename it.
2. Add one entry to the `PAGES` list at the top of `public/js/chrome.js`. The
   masthead, the menu and the footer are generated from that list, so the page
   appears in all three, everywhere, at once.
3. Add it to the `PAGES` list in `scripts/build-meta.mjs` and run:

```bash
node scripts/build-meta.mjs
```

That writes the share-preview tags and canonical URL into every page and
rebuilds `sitemap.xml`. It is safe to run repeatedly: it replaces its own
output rather than stacking up duplicates.

## Link previews

When the address is pasted into WhatsApp, X, Facebook or a group chat, the
preview comes from `public/assets/share-card.jpg`, a 1200×630 card built from
the M8 mosaic with the wordmark on it. To change which photograph it uses, edit
`scripts/build-meta.mjs`'s companion card build, or simply replace that file
with any 1200×630 image.

Social networks cache these hard. After changing the card, re-scrape it with
Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/) and
X's [Card Validator](https://cards-dev.twitter.com/validator), or the old
preview will keep appearing for days.

## Refreshing the data

**Images.** Everything about the photographs comes from `data/images.json`.
After publishing new work on AstroBin, copy the new image hashes (the
`/i/xxxxxx` part of each image URL) into the `HASHES` list at the top of
`scripts/harvest.mjs`, then:

```bash
npm run harvest
```

That re-reads every image from AstroBin's public API and rewrites the
catalogue: titles, descriptions, plate solves, equipment, integration times,
locations, view and like counts. All three pages pick it up on reload.

A photograph that is deleted on AstroBin and submitted again comes back under a
new hash, so swap the old one in the list for the new one. If any image cannot
be read after a few tries, the script says which and leaves the catalogue as it
was, so a bad connection can never quietly drop a photograph from the site.

A photograph that has been revised keeps its hash. The version marked final on
AstroBin is the one the site uses, for the picture, its size and its place in the
sky. If the new version was cropped differently it needs a plate solve of its
own there: without one it still appears in the gallery, but not on the atlas.

**Videos, bio and links.** These live in `data/channel.json` and are edited by
hand. The video list and bio were taken from the channel; to refresh them, edit
that file.

**Recognition earned outside AstroBin**, such as a NASA APOD, a magazine feature
or a competition, cannot be harvested, so it is declared in the `EXTERNAL_FEATURES`
map at the top of `scripts/harvest.mjs`, keyed by image hash. Entries there
survive every re-harvest. Two kinds are understood. `apod` is a NASA Astronomy
Picture of the Day, which M106 has: it appears under the photograph in the
gallery, as a panel in its record, and among the honours on the About page.
`apy` is the overall title of Astronomy Photographer of the Year, which the Shark
Nebula won in 2026. It outranks everything else, and it also leads the
Recognition section on the About page and is credited on the opening view of the
atlas. The wording in all of those places comes from that one entry.

## Collaborations and credit

Three images are joint work. AstroBin models this as one owner plus named
collaborators, and `scripts/harvest.mjs` collects both, so the detail panel can
show an "A collaboration" block listing everyone with a link to their own
AstroBin profile.

Two of those three are **owned by Ali's collaborators**, not by him:

| Image | Owner | With |
| --- | --- | --- |
| NGC 1333, the Embryo Nebula | Ali Alobaidly | Bakry Abdullah, Rabeea Alkuwari |
| LBN 96 | Rabeea Alkuwari | Bakry Abdullah, Ali Alobaidly |
| SH2-136, the Ghost Nebula | Bakry Abdullah | Ali Alobaidly |

They appear in Ali's AstroBin gallery because collaborations show in the gallery
of everyone involved, which is why the harvester picks them up. The credit block
names the owner explicitly so the site never quietly presents someone else's
image as Ali's. It appears only on images that have collaborators; the rest show
nothing.

Note that the footer's copyright line covers the site as a whole. If the two
images owned by others need different wording, that is a deliberate decision
rather than something the harvester can work out.

## The design

One dark room, lit for the photographs. The whole site is a single theme: a
warm near black ground, ivory type, and one accent, a pale champagne gold, kept
for the few things that should catch the eye. The rules that hold it together
live in `css/base.css`:

- **Two typefaces.** Bodoni Moda, a high contrast Didone, sets the titles and
  everything that is read. Jost, a geometric sans, sets the small capitals of
  labels, figures and controls. Nothing else is used anywhere. Both are served
  from this site in their variable versions, so each style is one file that
  carries every weight.
- **The photographs are never cropped.** In the gallery each one hangs in a
  mat, the way a print is framed, and sits inside it whole at its own
  proportions. Rows alternate between two large frames and three small ones;
  on a phone the mat takes the shape of the photograph instead.
- **Hairlines, not boxes.** No gradient buttons, no rounded corners, no drop
  shadows and no frosted glass. Thin rules do the dividing.
- **Numbers that stay put.** Every photograph carries a number, given in the
  order it entered the collection, oldest first. It appears beside the title
  in the gallery, the rail and the record, and it does not move when a page
  is sorted another way.
- **Restraint in motion.** Nothing fades in on scroll. Movement is kept for
  things that genuinely move: the record sliding in, a photograph arriving
  once it has loaded, and the opening card of the atlas, which waits until
  the sky is ready.

### The sky

The atlas fills the window below the masthead, with the collection in a rail
beside it. Aladin paints the space around its projection in a fixed grey of
its own; `js/skymap.js` holds that clear colour at the page's near black, so
the sky sits in the room rather than on a grey card. Mellinger's panorama is
the default wide view, and the Gaia map built for this site stands behind it
(see the surveys section below).

The opening view always covers its window. The whole sky is an oval, so showing
all of it leaves black around the edges; `coveringFov` works out, from the shape
of the window alone, the widest field that leaves none. It keeps to that until
the visitor steps in, through any resizing or turning of a phone. The "Whole
sky" button still pulls all the way back to the full oval.

### The gallery

The same filters drive two views: the collection hung as prints, or listed as
an index of the acquisition record whose column headings sort it. Both views
share the one sort control, so they can never disagree about what they are
showing. Every photograph opens on its full record; on a wide screen the
photograph and its record sit side by side.

## The brand

The logo files are single-colour vector paths, used as CSS masks rather than
`<img>`, so the mark takes whatever colour its container carries, champagne gold
in the masthead and the footer alike, from one cached file:

**`assets/astrapharma-lockup.svg` is the single source of truth**: the Saturn
emblem above the AstraPharma wordmark. Everything else is generated from it:

- `assets/astrapharma-mark.svg`: emblem only, inherits CSS colour
- `assets/astrapharma-mark-gold.svg`: emblem only, gold, transparent
- `assets/favicon.svg`: emblem in gold on a dark tile

Use the lockup and the mark in markup with the `.brand-lockup` and
`.brand-mark` classes. After replacing the lockup, regenerate the rest:

```bash
node scripts/build-brand.mjs
```

The script crops the emblem out of the lockup by viewBox (every emblem path
ends above the wordmark, so no path surgery is needed) and rounds the
coordinates, which halves the file size for no visible difference.

One caution: the folder these came from also holds logos for other, unrelated
brands. The AstraPharma logo is the calligraphy wrapped in Saturn's rings, not
the one with the soldering iron and gears.

### The portrait

The About page opens on **`assets/ali-portrait.jpg`**, shot against black. The
image is blended into the page with `mix-blend-mode: lighten`, which lifts the
studio black to exactly the page colour, and a mask fades its lower and left
edges away, so no frame shows. Any portrait on a dark background behaves the
same way. If the file is ever missing, the hero closes up around the gap, so
nothing looks broken.

## How the sky atlas works

The background sky is [Aladin Lite v3](https://aladin.cds.unistra.fr/AladinLite/),
written at the Strasbourg astronomical data centre, and loaded from a pinned
copy on a CDN. It handles all the panning, zooming and projection. Which survey
is showing, and how sharp it is, is covered below.

It used to be loaded from Strasbourg itself, as a blocking script tag. When that
data centre went dark on 22 October 2026 the tag sat there for 21 seconds before
failing, and because the controller gave up at that point the image rail never
rendered either. One unreachable host in France was taking down the whole front
page. Hence the CDN, and hence the second sources below.

Everything of yours is drawn on a canvas over the top by `js/sky-fields.js`:

- Zoomed out, each image is a small gold diamond, so the whole collection is
  visible across the sky at once.
- Zoom in and each diamond becomes the photograph itself, clipped to its real
  four-corner outline.
- Hovering shows a card; clicking opens the photograph's record.

The corner positions come from AstroBin's plate solve, so the frames line up
with the survey underneath. Placement was checked against SIMBAD catalogue
positions and lands within about 0.1 arcminutes.

Things worth knowing:

- All-sky projections have a seam. A frame lying across it projects to opposite
  edges of the map, which would smear the photograph right across the sky, so
  any frame that lands far larger than its true angular size can account for is
  reduced to a marker instead.
- One image (the lunar mosaic) has no fixed position among the stars, so it
  appears in the gallery but not on the atlas.
- Photographs load straight from AstroBin's CDN rather than being copied into
  this repository, so the site needs an internet connection and stays in step
  with any re-processing you upload.
- Aladin Lite pings a usage counter at CDS on startup, sending the page URL and
  the referrer. Since our deep links carry the hash of whichever photograph is
  open, that told a third party what each visitor was looking at. It is off:
  the library takes a `log` option, and the atlas passes `log: false`.
- The videos page links out to YouTube rather than embedding a player, so no
  third-party player loads and no tracking cookies are set.

### Sky surveys and resolution

The background survey is chosen in the Layers panel. They differ enormously in
detail, and that is a property of the data rather than a setting:

| Survey | Resolution | Sky covered | Served from |
| --- | --- | --- | --- |
| Mellinger wide field | 36 arcsec/pixel | all | Strasbourg only |
| Gaia colour sky | 26 arcsec/pixel | all | this site |
| DSS2 colour | 0.8 arcsec/pixel | all | Strasbourg, ESA |
| PanSTARRS | 0.2 arcsec/pixel | 76 per cent, everything above dec −30 | Strasbourg, Space Telescope archive |
| AllWISE, 2MASS | infrared | all | Strasbourg, ESA |
| Finkbeiner Hα, DSS2 red | | all | Strasbourg only |

Every survey here lives at Strasbourg. Most are mirrored somewhere, and the
atlas probes Strasbourg once at startup and quietly uses the mirrors when it
does not answer. The surveys with no second source drop out of the picker while
that is true. IPAC mirrors far more of them but serves tiles without
Access-Control-Allow-Origin, so a browser cannot use those as textures.

Mellinger, the wide view, is mirrored nowhere. The IVOA registry lists 689 HiPS
services worldwide and 642 of them are at Strasbourg; Mellinger is registered
exactly once. When Strasbourg went dark in October 2026 the atlas lost it, so a
second whole-sky map was built here from the Gaia colour sky that ESA publishes
as a 40000 by 20000 image. It is real optical data, a shade finer than
Mellinger's own 36 arcsec per pixel, and no outage anywhere can take it away.

Strasbourg answers again, so Mellinger is the default once more and the Gaia map
stands behind it. The choice is made per visit by the startup probe: Mellinger
is the only survey in the list with no second source at all, so its presence in
the picker is itself the test, and the wide view falls back to our own map
exactly when the original cannot be served.

So the atlas uses two layers. "Sharpen when zoomed in" is on by default: the
view starts on the wide map, DSS2 fades in over it once the field drops below 6
degrees, and it fades away again above 8. By 6 degrees the wide map is stretched
to about twice its own resolution and its dark sky has washed out to grey, while
most of the photographs land near 4, so flying to one arrives on a sky as crisp
as it is. The two limits differ so a slow zoom cannot flicker between them; both
are constants at the top of `js/skymap.js`. Choosing any survey by hand turns the
sharpening off and keeps your choice.

DSS2 is laid over the wide map rather than swapped for it, and stays unseen until
its tiles have actually come. Either shortcut blacks out the sky for as long as
the survey's server takes to answer, which can be several seconds. Once it has
faded away it is taken off again, because a layer nobody can see still downloads
its tiles.

#### Rebuilding the sky map

The tiles live in `public/sky/gaia` and are built by `scripts/build-sky.py`,
which reprojects an equirectangular galactic image into HiPS tiles. It needs
`numpy`, `pillow` and `astropy-healpix`. There is no reason to rerun it
unless ESA publishes a better source image:

```
python scripts/build-sky.py gaia40k.png public/sky/gaia 82
```

None of this affects Ali's own photographs. They are drawn from AstroBin's
full-size renditions on top of whatever survey is showing.

## Publishing it

Hosted on Cloudflare, deployed straight from the GitHub repository: push to
`main` and it goes live a minute later. No build step runs.

`wrangler.jsonc` is what makes that work: it names `./public` as the assets
directory. Without it Cloudflare auto-detects and serves the repository root,
which sweeps in `node_modules` (Wrangler alone is ~144 MiB, far past the 25 MiB
per-asset limit) and the deploy fails. If you ever move the site files, update
that path.

Any other static host works the same way: point it at `public/`, no build
command.

## Credits

- Sky rendering: [Aladin Lite v3](https://aladin.cds.unistra.fr/AladinLite/),
  CDS Strasbourg (GPL-3.0), loaded from jsDelivr.
- Wide-field sky map: Axel Mellinger's all-sky panorama, served as HiPS tiles by
  CDS Strasbourg.
- Standby wide-field map: Gaia colour sky, ESA/Gaia/DPAC, used under
  [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) and
  reprojected here into HiPS tiles.
- Other survey imagery via CDS, ESA and the Space Telescope archive.
- Constellation figures and borders:
  [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn
  (BSD-3-Clause).
- Typefaces: Bodoni Moda and Jost, both by Owen Earl, under the SIL Open
  Font License 1.1, served from this domain.
- Image data: [AstroBin](https://app.astrobin.com/u/AstraPharma).
  All photographs © Ali Alobaidly, all rights reserved.
