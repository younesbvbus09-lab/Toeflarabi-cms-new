# Migration architecture

## Directory layout

```
toeflarabi-cms/
├─ .pages.yml                  # Pages CMS configuration
├─ build.js                    # zero-dependency static generator
├─ netlify.toml                # build command, publish dir, headers
├─ package.json
├─ package-lock.json
├─ scripts/
│  ├─ import-from-original.js  # one-off importer from the original export
│  ├─ serve.js                 # local preview server
│  ├─ validate-content.js      # content/reference validation
│  └─ verify-parity.js         # original-vs-generated parity checker
├─ src/
│  ├─ content/
│  │  ├─ articles/             # 33 article .md files (frontmatter + HTML body)
│  │  ├─ pages/                # 6 static page .md files
│  │  ├─ tools-index.md        # tools landing page
│  │  ├─ home.yml              # homepage copy and card lists
│  │  ├─ archive.yml           # articles archive copy
│  │  ├─ categories.yml        # category metadata and homepage order
│  │  └─ site.yml              # site/author/schema settings
│  └─ static/
│     ├─ wp-content/           # theme/plugin assets and uploads (verbatim)
│     ├─ tools/                # 11 interactive tool pages (verbatim)
│     ├─ articles/page/2|3/    # archive redirect stubs (verbatim)
│     ├─ 404.html
│     ├─ favicon.svg
│     ├─ robots.txt
│     └─ _redirects
└─ dist/                       # generated output (git-ignored)
```

## Content model

### Articles — `src/content/articles/<slug>.md`

Frontmatter holds every value that used to be duplicated across the article
page, its archive card, its category card and its related cards:

- title, slug, SEO title, meta description
- excerpt + context-specific excerpt variants
- category, reading time, update year
- published/modified dates
- featured image, alt text, dimensions
- Twitter copy and Schema.org description
- table-of-contents entries
- related article slugs

The Markdown body is the article HTML between the table of contents and the
share block. It is stored in a Pages CMS **code** field (`format: html`), not a
rich-text field, because the original article bodies use inline styles, custom
callouts and tables. Pages CMS's visual rich-text editor intentionally strips
inline styles, scripts and iframes; a code field preserves the design exactly.

### Static pages — `src/content/pages/<slug>.md`

Frontmatter holds title, slug, SEO/meta, breadcrumb text, hero description,
social image and page flags. The body is the page HTML content.

### Tools page — `src/content/tools-index.md`

Same page shape as static pages, plus `bodyClass: page page-tools` and the two
extra tool scripts. The 11 tool applications themselves live under
`src/static/tools/` and are copied byte-for-byte.

### Homepage — `src/content/home.yml`

All homepage copy, hero HTML, stats, quick links, category order, featured and
latest article slug lists, tools banner, author section and routine callout.
`{count}` in the archive link label is replaced with the live article count.

### Archive — `src/content/archive.yml`

Archive SEO, hero copy, card footer label and a `{count}` template.

### Categories — `src/content/categories.yml`

A top-level list. Each category has slug, label, page H1, description, SEO,
icon and homepage card description. The list order is also the homepage
category order.

### Site — `src/content/site.yml`

Site name/URL, locale, slogan, logo, schema descriptions, author details,
sitemap date and default image.

## Build flow

`node build.js`:

1. Deletes `dist/`.
2. Copies `src/static/` verbatim (`wp-content`, tool pages, redirect stubs,
   404, favicon, robots, `_redirects`).
3. Renders:
   - `/index.html`
   - `/articles/index.html`
   - `/tools/index.html`
   - `/<page-slug>/index.html` for each static page
   - `/category/<slug>/index.html` for each category
   - `/<article-slug>/index.html` for each article
4. Generates `/sitemap.xml` from the same content, preserving the original URL
   order, priorities and `lastmod` values.
5. Writes everything to `dist/`.

## URL map

| Content | Source | Output |
| --- | --- | --- |
| Homepage | `home.yml` | `/index.html` |
| Article | `articles/<slug>.md` | `/<slug>/index.html` |
| Static page | `pages/<slug>.md` | `/<slug>/index.html` |
| Category | `categories.yml` + articles | `/category/<slug>/index.html` |
| Article archive | `archive.yml` + articles | `/articles/index.html` |
| Tools landing | `tools-index.md` | `/tools/index.html` |
| Tool app | `static/tools/<tool>/index.html` | `/tools/<tool>/index.html` |
| 404 | `static/404.html` | `/404.html` |
| Sitemap | generated | `/sitemap.xml` |

No existing public URL changes.

## Pages CMS editing

The `.pages.yml` configuration exposes:

- **المقالات** — create, edit, rename and delete articles.
- **الصفحات الثابتة** — create, edit, rename and delete static pages.
- **صفحة الأدوات التفاعلية** — edit the tools landing page.
- **إعدادات الموقع** — homepage, archive, categories and site/author settings.

### Add an article

1. Open **المقالات** → **New entry**.
2. Fill the title, slug, SEO title and description.
3. Choose a category and set reading time/date.
4. Choose a featured image from the media library.
5. Fill the excerpt fields. If the context-specific excerpts are left empty,
   the build falls back to the general excerpt.
6. Add table-of-contents rows matching the `id` values of the article's `<h2>`
   headings.
7. Add related article slugs, or leave empty to let the build choose articles
   from the same category.
8. Paste the article HTML into the body field (code editor).
9. Commit. Netlify rebuilds automatically.

The file is saved as `src/content/articles/<slug>.md` and the build writes
`/<slug>/index.html`.

### Add a static page

Use **الصفحات الثابتة** → **New entry**. The slug becomes the public URL. The
page uses the same shell as the existing static pages.

### Delete content

Deleting an entry removes the source file. The next build no longer writes that
route, and the sitemap is regenerated without it. Existing inbound links will
fall through to `404.html`.

### Edit the homepage

Use **إعدادات الموقع** → **الصفحة الرئيسية**. The featured/latest sections are
driven by slug lists, so adding a new article to the homepage means adding its
slug to the relevant list. Category order is controlled by `categoryOrder`.

### Add or change a category

Edit **إعدادات الموقع** → **التصنيفات**, then add the new value to the article
category dropdown in `.pages.yml` so editors can select it. The category page
and homepage card are generated from the same record.

## Deployment

### Netlify

The repository includes `netlify.toml`:

```toml
[build]
  command = "node build.js"
  publish = "dist"
```

Netlify runs `npm install` automatically for the `js-yaml` dependency.

### GitHub

Push the project (without `dist/`, `node_modules/` or `.netlify/`). The original
site and the ZIP are not part of this repository.

### Pages CMS

1. Connect the GitHub repository at <https://app.pagescms.org>.
2. Pages CMS reads `.pages.yml` from the repository root.
3. Editors work on content files; commits trigger the Netlify build.

## Local workflow

```bash
npm install
npm run validate    # content fields, slugs and references
npm run build
npm run preview     # http://localhost:3000
npm run verify      # compare dist/ with the original export
```

The importer is only needed when re-importing the untouched original export:

```bash
npm run import
```
