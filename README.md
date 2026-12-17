# QORVA website

Static multi-page site built with [Astro](https://astro.build). No database, no server to maintain.

## Run it

Requires **Node.js 22.23.4 or newer** (Astro 7). Check with `node -v`.

```bash
npm install
npm run dev        # http://localhost:4321 (sample projects are visible in dev)
npm run build      # production build into /dist (drafts are hidden)
```

To preview a production build *with* the sample content: `PUBLIC_SHOW_DRAFTS=1 npm run build && npm run preview`.

## Before going live (fill in `src/config/site.ts` and `astro.config.mjs`)

1. `email`: the address that receives enquiries. While empty, the contact form opens WhatsApp instead.
2. `site` in `astro.config.mjs`: the real domain (canonical URLs and social tags).
3. Delete the `sample-*.md` projects and `sample.md` testimonial (or leave them: they are `draft: true` and never ship).
4. Add an Open Graph image and a sitemap once the domain is set.
5. Confirm what the assistant Worker stores before promising anything about data retention in the UI.

## Adding projects and client testimonials

**From the admin panel** (`/admin`): fill the form, upload images, tick *Approved* for testimonials, save. Decap commits the file to GitHub and the site redeploys.

**By hand**: add a Markdown file in `src/content/projects/` or `src/content/testimonials/`. Fields are defined in `src/content.config.ts`.

Rules built into the site: a project with `draft: true` never reaches production; a testimonial only shows if `approved: true`; with no projects the Work section shows a neutral "on the way" message instead of fake content.

### Making `/admin` work online

Decap needs a GitHub sign-in. On Cloudflare Pages the simplest route is a small OAuth proxy (a Cloudflare Worker) and setting `base_url` in `public/admin/config.yml`. Until then, add content as Markdown files or via the GitHub web editor.

## Structure

```
src/config/site.ts      contact details, navigation, assistant endpoint
src/data/services.ts    services, process steps, FAQ
src/content/            projects + testimonials (managed by /admin)
src/pages/              home, services, work, work/[slug], about, contact, 404
src/scripts/hero.js     live hero (tangle -> grid + pointer shader)
src/scripts/waaw-ui.js  waaw.design motion layer: top bar, services dropdown, reveal, card light, process dial
src/scripts/waaw/       original waaw.design scripts and extracted blocks (reference; see SOURCE.md)
src/scripts/chat.js     assistant
src/styles/global.css   design tokens and components
```

Design tokens live at the top of `global.css` (`--coral`, `--bg`, `--ink`...). Change a colour once and it changes everywhere.

The top bar, "What we do" service cards and the About process dial use the motion and layout patterns from [waaw.design](https://waaw.design), adapted to QORVA's copy and coral palette. `src/scripts/waaw/` holds the unmodified source files pulled from the live site; `SOURCE.md` there lists what each file and extracted block drives.
