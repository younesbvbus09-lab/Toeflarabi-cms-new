# TOEFLArabi — Pages CMS migration

A static rebuild of the existing TOEFLArabi website where **articles and static
pages are managed through Pages CMS**, while the original design, URLs and
interactive tools stay exactly as they were.

The original export is preserved untouched outside this repository. This project
contains only the migrated source, content, build script and deployment config.

## What changed

- Article and page content now lives in Markdown files under `src/content/`.
- A small zero-framework generator (`build.js`) renders the original HTML shell
  around that content into `dist/`.
- Editors use Pages CMS to create, edit and delete articles and pages; they never
  edit HTML files by hand.
- The 11 interactive tool pages, theme assets, fonts, images, `404.html`,
  `robots.txt` and `_redirects` are copied verbatim.
- Every public URL is unchanged.

Nothing was redesigned. The templates reproduce the existing header, footer,
cards, article shell, category pages, archive, homepage and tools page.

## Requirements

- Node.js 18 or newer
- No framework, no database, no server runtime

## Local development

```bash
npm install
npm run build
npm run preview      # http://localhost:3000
```

Other scripts:

```bash
npm run validate     # check content fields, slugs and references
npm run verify       # compare dist/ with the untouched original export
npm run import       # re-import content from the original export (one-off)
```

`dist/` is generated and git-ignored. Netlify rebuilds it on every push.

> On Windows PowerShell, if `npm.ps1` is blocked by the execution policy, use
> `npm.cmd` (for example `npm.cmd run build`) or call the scripts directly with
> `node build.js`.

## Project structure

```
.
├─ .pages.yml                 # Pages CMS configuration
├─ build.js                   # static generator
├─ netlify.toml               # Netlify build, publish and headers
├─ package.json
├─ docs/
│  ├─ AUDIT.md                # inventory and audit of the original site
│  ├─ MIGRATION.md            # architecture, content model, URL map
│  └─ VERIFICATION.md         # parity results and how to reproduce them
├─ scripts/
│  ├─ import-from-original.js # one-off importer
│  ├─ serve.js                # local preview server
│  ├─ validate-content.js     # content and reference checks
│  └─ verify-parity.js        # original-vs-generated checker
└─ src/
   ├─ content/
   │  ├─ articles/            # 33 articles: frontmatter + HTML body
   │  ├─ pages/               # 6 static pages
   │  ├─ tools-index.md       # tools landing page
   │  ├─ home.yml             # homepage copy and card lists
   │  ├─ archive.yml          # articles archive copy
   │  ├─ categories.yml       # category metadata and homepage order
   │  └─ site.yml             # site, author and schema settings
   └─ static/                 # copied verbatim into dist/
      ├─ wp-content/          # theme/plugin assets and uploads
      ├─ tools/               # 11 interactive tool applications
      ├─ articles/page/2|3/   # legacy pagination redirects
      ├─ 404.html
      ├─ favicon.svg
      ├─ robots.txt
      └─ _redirects
```

## Editing content with Pages CMS

Connect the GitHub repository at <https://app.pagescms.org>. Pages CMS reads
`.pages.yml` from the repository root and exposes:

| Section | What it manages |
| --- | --- |
| **المقالات** | Create, edit, rename and delete articles |
| **الصفحات الثابتة** | Create, edit, rename and delete static pages |
| **صفحة الأدوات التفاعلية** | Edit the tools landing page |
| **إعدادات الموقع** | Homepage, archive, categories, site and author settings |

### Article fields

Each article stores:

- title, slug, SEO title and meta description
- the archive card excerpt plus three context-specific variants
- category, reading time and update year
- published and modified dates
- featured image, alt text and dimensions
- Twitter and Schema.org copy
- table-of-contents entries
- related article slugs
- the article HTML body

The body is a **code** field (`format: html`), not a visual rich-text field.
This is intentional: the original article bodies use inline styles, callout
boxes and tables that a visual editor would strip, which would visibly break the
design.

### Add an article

1. Open **المقالات** → **New entry**.
2. Fill in the title, slug, SEO title and description.
3. Pick a category, reading time and dates.
4. Select a featured image from the media library.
5. Fill the excerpt fields (empty variants fall back automatically).
6. Add table-of-contents rows matching the `id` values of the article's `<h2>`
   headings.
7. Add related article slugs, or leave empty to let the build choose articles
   from the same category.
8. Paste the article HTML into the body field.
9. Commit. Netlify rebuilds and publishes `/<slug>/index.html`.

### Add a page

Use **الصفحات الثابتة** → **New entry**. The slug becomes the public URL. The
page uses the same shell as the existing static pages.

### Delete content

Deleting an entry removes its source file. The next build stops writing that
route and removes it from the sitemap.

### Media

Uploads go to `src/static/wp-content/uploads/` and are referenced as
`/wp-content/uploads/...`, matching the existing upload paths.

## Deployment

### 1. Push to GitHub

Create an empty repository and push this project. Do **not** commit `dist/`,
`node_modules/` or `.netlify/`; `.gitignore` already excludes them.

```bash
git init
git add .
git commit -m "Migrate TOEFLArabi to Pages CMS"
git branch -M main
git remote add origin <your-repository-url>
git push -u origin main
```

### 2. Connect Netlify

Import the repository in Netlify. `netlify.toml` already defines:

```toml
[build]
  command = "node build.js"
  publish = "dist"
```

Netlify installs the single dependency (`js-yaml`) and runs the build. The
security headers and cache rules from the original site are preserved.

`_redirects` is copied into `dist/` and keeps the legacy tool redirects and the
404 fallback working.

### 3. Connect Pages CMS

1. Go to <https://app.pagescms.org> and sign in with GitHub.
2. Add the repository.
3. Pages CMS loads `.pages.yml` automatically.
4. Invite editors if needed. Their commits trigger Netlify builds.

No environment variables or API keys are required.

## Verification

The generated site was compared against the untouched original export:

- 66 of 66 HTML pages match on title, meta description, canonical URL, Open
  Graph and Twitter metadata, body class, visible text, links, images, headings
  and JSON-LD.
- All 359 files under `wp-content/` are byte-identical.
- All 11 interactive tool pages are byte-identical.
- `robots.txt`, `_redirects` and `sitemap.xml` are byte-identical (52 URLs).
- Creating, editing and deleting an article through the content files correctly
  adds, updates and removes both the route and the sitemap entry.

Run the same checks with:

```bash
npm run build
npm run verify
```

See `docs/VERIFICATION.md` for the full report.

## Notes

- `scripts/import-from-original.js` is only for re-importing the original
  export. Day-to-day editing happens through Pages CMS.
- The original site and ZIP are not part of this repository.
- Arabic content is stored as UTF-8.
