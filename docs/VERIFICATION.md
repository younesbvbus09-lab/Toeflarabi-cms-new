# Verification report

This report records the checks performed after migrating the original static
site to the Pages CMS architecture.

## Environment

| Item | Value |
| --- | --- |
| Node.js | v24.14.0 |
| npm | 11.9.0 |
| OS | Windows |
| Original source | `original-source/toeflarabi-website-main` (untouched) |
| Generated output | `dist/` |

## Build result

```text
Built 33 articles, 6 pages, 10 categories, homepage, archive and tools index into dist/.
```

`dist/` contains 429 files (66 HTML pages, 359 `wp-content` assets, tool pages,
sitemap, robots, redirects and 404), about 9.3 MB.

## HTML parity

`scripts/verify-parity.js` compares every original HTML page with the generated
page at the same path. For each of the 66 pages it checks:

- `<title>`
- meta description
- canonical URL
- `og:title`, `og:description`, `og:url`, `og:image`
- `twitter:title`, `twitter:description`, `twitter:image`
- `<body>` class
- visible text, in order
- every link `href`, in order
- every image `src`, in order
- every heading level and text, in order
- every JSON-LD block, parsed and compared as JSON

Result:

```text
Checked 66 HTML files. 0 file(s) with differences.
```

This covers the homepage, all 33 articles, all 6 static pages, all 10 category
pages, the article archive, the tools index, the two pagination stubs and the
404 page.

## Verbatim assets

| Asset group | Files | Result |
| --- | ---: | --- |
| `wp-content/` (theme, plugin, fonts, images, uploads) | 359 | Byte-identical |
| Interactive tool pages under `tools/<tool>/` | 11 | Byte-identical |
| `robots.txt` | 1 | Byte-identical |
| `_redirects` | 1 | Byte-identical |
| `sitemap.xml` | 1 | Byte-identical |

The 11 tool applications are copied, not reimplemented, so their JavaScript,
forms, timers and local storage behavior are unchanged.

## Sitemap

- Original: 52 URLs.
- Generated: 52 URLs.
- URL order, `lastmod`, `changefreq` and `priority` values match.
- The generated file is byte-identical to the original.

## Visual parity

Representative pages were rendered in the same browser at a 1000 px viewport
and captured as full-page screenshots at 1200 px maximum width. Screenshot
hashes were compared:

| Page | Screenshot result |
| --- | --- |
| Homepage `/` | Byte-identical |
| Article `/academic-vocabulary-toefl/` | Byte-identical |
| Category `/category/writing/` | Byte-identical |
| Static page `/about/` | Byte-identical |
| Tools index `/tools/` | Byte-identical |
| Archive `/articles/` | 99.9253% pixels identical |

The archive page has identical document height (`10207 px`) and identical
bounding boxes for the first six cards and their images. The remaining 0.0747%
of pixels differ only inside a featured-image band, with a maximum channel
difference of 15/255 and a mean absolute difference of about 0.0015. This is
browser image rasterization variance between two tabs, not a layout or content
difference.

## Content workflow

A temporary article was created, edited and deleted through the content files,
rebuilding after each step:

```text
PASS create: article route and sitemap entry generated
PASS edit: article body change rendered
PASS delete: article route and sitemap entry removed
```

This confirms that articles can be managed independently without editing the
templates or the generated HTML.

## Content validation

`scripts/validate-content.js` checks:

- required fields on articles, pages and settings
- unique, URL-safe slugs
- known categories
- existing featured images
- TOC anchors present in the article body
- related-article references
- homepage featured/latest slug lists
- homepage category order
- tools page body

Result:

```text
Content OK: 33 articles, 6 pages, 10 categories. 1 warning(s).
```

The single warning is a pre-existing issue in the original content: the article
`toefl-academic-discussion` links its TOC to `#common-pitfalls`, but the original
body never had an element with that id. It was preserved as-is rather than
silently changing the site.

## Pages CMS configuration

`.pages.yml` was parsed with `js-yaml` and checked against the Pages CMS
documentation:

- `articles` is a collection at `src/content/articles` with
  `filename: '{fields.slug}.md'`.
- `pages` is a collection at `src/content/pages`.
- `toolsIndex` is a single file with create/delete disabled.
- `settings` is a group containing the homepage, archive, categories and site
  files.
- `categories.yml` uses `list: true` because it is a top-level array.
- Article and page bodies use `type: code` with `options.format: html`, which
  preserves inline styles, callouts and tables.
- Media maps `src/static/wp-content/uploads` to `/wp-content/uploads`, matching
  the existing image paths.
- The article category dropdown lists all 10 categories.

A live Pages CMS connection still requires the repository owner to authorize
GitHub at <https://app.pagescms.org>; nothing else is needed.

## Netlify readiness

`netlify.toml` defines:

```toml
[build]
  command = "node build.js"
  publish = "dist"
```

- `js-yaml` is the only dependency and is installed by Netlify.
- Security headers from the original site are preserved.
- Cache headers for fonts, images, CSS and JS are preserved.
- `_redirects` is copied into `dist/`, so legacy tool redirects and the 404
  fallback keep working.
- `dist/` and `node_modules/` are git-ignored.

## Intentional differences

- Generated HTML uses LF line endings and normalized indentation; the original
  uses CRLF and different indentation. Rendered output is identical.
- Source content now lives in Markdown/YAML files under `src/content/`; the
  public URLs and HTML output are unchanged.
- `dist/` is generated, not committed.

## Reproduce

```bash
npm install
npm run validate
npm run build
npm run verify
```

`npm run verify` expects the untouched original export at
`../original-source/toeflarabi-website-main`, next to this project. That folder
is a migration reference and is not part of the deployable repository.
