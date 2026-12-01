# Site audit (before migration)

This audit describes the untouched original export at:

```
original-source/toeflarabi-website-main/
```

The original ZIP remains untouched at
`C:\Users\Youne\Downloads\toeflarabi-website-main(1).zip`.

## Inventory

| Area | Count | Notes |
| --- | ---: | --- |
| HTML files | 66 | Every page is a static `index.html` |
| Articles | 33 | One directory per article: `/<slug>/index.html` |
| Static pages | 6 | `about`, `contact`, `editorial-policy`, `privacy-policy`, `terms`, `disclaimer` |
| Category archives | 10 | `/category/<slug>/index.html` |
| Article archive | 1 | `/articles/index.html` |
| Archive pagination stubs | 2 | `/articles/page/2/` and `/articles/page/3/`, meta-refresh to the archive |
| Tools index | 1 | `/tools/index.html` |
| Interactive tool pages | 11 | Self-contained pages under `/tools/<tool>/index.html` |
| Homepage | 1 | `/index.html` |
| 404 page | 1 | `/404.html` |
| Theme/plugin assets | 359 files | `wp-content/` (CSS, JS, fonts, images, uploads) |
| Sitemap | 1 | `/sitemap.xml`, 52 URLs |
| Redirects | 1 | `/_redirects` with legacy tool redirects and 404 fallback |

## Existing page families

### Articles (33)

Path pattern: `/<slug>/index.html`

Shared shell:

```
header
main
  article header (breadcrumbs, category chip, H1, meta)
  featured image
  content wrapper
    table of contents
    article body (intro callout + sections)
    share block
    author box
  related articles section
footer
```

All article pages use `body class="single-post"`, relative `../` links, a JSON-LD
`Article` + `BreadcrumbList` graph, and hand-written related-article lists.
Article bodies contain inline styles, callout boxes, tables and lists that are
part of the design.

### Static pages (6)

Path pattern: `/<slug>/index.html`

Shared shell:

```
header
main
  page header (breadcrumbs, H1, short description)
  content wrapper
    page body
footer
```

All six use `body class="page"`, load the tools CSS in addition to the theme CSS,
and have Open Graph/Twitter image metadata but no JSON-LD.

### Categories (10)

Path pattern: `/category/<slug>/index.html`

Each page has `body class="archive category"`, a hero header, and a grid of
article cards filtered by category. Cards are sorted alphabetically by slug.
Categories are:

`free-resources`, `grammar-vocabulary`, `listening`, `reading`, `registration`,
`scores`, `speaking`, `study-plans`, `test-guide`, `writing`.

### Article archive

Path: `/articles/index.html`

`body class="archive"`. Displays all 33 article cards in alphabetical slug order.
The two pagination stubs redirect to this page and are kept for URL compatibility.

### Homepage

Path: `/index.html`

`body class="home"`. Sections in order:

1. Hero with quick-start panel
2. Category grid (10 cards, fixed order)
3. Featured guides (3 cards)
4. Interactive tools banner
5. Latest articles (6 cards)
6. Author profile
7. 30-minute routine callout

### Tools

`/tools/index.html` is a normal page shell with `body class="page page-tools"`,
tool cards and a `#tbat-root` container. It loads the tools data/JS before the
theme JS.

The 11 tool pages are mirrored, self-contained HTML applications. They use
`../../wp-content/...` asset paths and must not be rewritten.

### 404

`/404.html` uses absolute `/` asset paths and is copied verbatim.

## Existing technical behavior

- Header and footer are duplicated in every generated page with a depth-specific
  prefix:
  - home: ``
  - article/static page/archive/tools: `../`
  - category: `../../`
  - pagination stubs: `../../../`
- Article, category and archive card excerpts are pre-truncated strings, with
  slightly different lengths for each context (archive/featured ≈123 chars,
  latest ≈118, related ≈113).
- Related articles are hand-picked per article and are not generated from
  category membership.
- The sitemap lists the homepage, archive, tools, six static pages, ten
  categories and 33 articles; all `lastmod` values are `2026-11-20`.
- `robots.txt` points to `https://toeflbilarabi.online/sitemap.xml`.
- `_redirects` contains legacy tool URL redirects, a `/toefl-bilarabi/*`
  redirect and a 404 fallback.

## Constraints found

- Article and page bodies rely on inline styles, tables and custom callout
  markup. A WYSIWYG editor that strips inline styles would visibly break the
  design.
- The existing `.pages.yml` in the export is not a reliable source of truth: it
  lists tool paths that do not exist and uses `format: code` with
  `operations: false`.
- `npm.ps1` is blocked by the local PowerShell execution policy; `node` and
  `npm.cmd` work.
- Arabic content must stay UTF-8; PowerShell console output can mangle it.

The migration therefore extracts the real HTML into CMS-managed content and
re-renders it with the original shell instead of rebuilding the design.
