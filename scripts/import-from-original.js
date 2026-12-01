#!/usr/bin/env node
/**
 * One-off importer: reads the untouched original HTML export and writes the
 * CMS-managed content files under src/content.
 *
 * Usage:
 *   node scripts/import-from-original.js [path-to-original-root]
 *
 * The default path points at ../original-source/toeflarabi-website-main so the
 * migration can be reproduced without touching the original site.
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const projectRoot = path.resolve(__dirname, '..');
const sourceRoot = path.resolve(
  process.argv[2] || path.join(projectRoot, '..', 'original-source', 'toeflarabi-website-main')
);
const contentRoot = path.join(projectRoot, 'src', 'content');
const articlesDir = path.join(contentRoot, 'articles');
const pagesDir = path.join(contentRoot, 'pages');
const siteUrl = 'https://toeflbilarabi.online';
const defaultImage = '/wp-content/uploads/2026/10/new-toefl-2026-featured.webp';

for (const dir of [contentRoot, articlesDir, pagesDir]) fs.mkdirSync(dir, { recursive: true });

function read(rel) {
  return fs.readFileSync(path.join(sourceRoot, rel), 'utf8');
}
function between(html, start, end) {
  const i = html.indexOf(start);
  if (i < 0) return null;
  const j = html.indexOf(end, i + start.length);
  if (j < 0) return null;
  return html.slice(i + start.length, j);
}
function attr(tag, name) {
  if (!tag) return null;
  const m = tag.match(new RegExp(name + '="([^"]*)"'));
  return m ? m[1] : null;
}
function stripTags(s) {
  return String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}
function decode(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}
function text(s) {
  return decode(stripTags(s));
}
function normalizePath(value) {
  if (!value) return defaultImage;
  return value.replace(/^https?:\/\/toeflbilarabi\.online/, '');
}
function headData(html) {
  const head = between(html, '<head>', '</head>') || '';
  return {
    title: text((head.match(/<title>([\s\S]*?)<\/title>/) || [])[1]),
    description: decode(attr((head.match(/<meta name="description" content="[^"]*"/) || [])[0], 'content') || ''),
    canonical: attr((head.match(/<link rel="canonical" href="[^"]*"/) || [])[0], 'href'),
    ogImage: normalizePath(decode(attr((head.match(/<meta property="og:image" content="[^"]*"/) || [])[0], 'content') || '')),
    twitterTitle: decode(attr((head.match(/<meta name="twitter:title" content="[^"]*"/) || [])[0], 'content') || ''),
    twitterDescription: decode(attr((head.match(/<meta name="twitter:description" content="[^"]*"/) || [])[0], 'content') || ''),
    robots: attr((head.match(/<meta name="robots" content="[^"]*"/) || [])[0], 'content'),
    toolsCss: /tools20b9\.css/.test(head),
    jsonld: /application\/ld\+json/.test(head),
  };
}
function writeMarkdown(file, data, body) {
  const front = yaml.dump(data, { lineWidth: -1, noRefs: true, quotingType: '"', forceQuotes: true });
  const cleanBody = String(body || '').replace(/\r\n/g, '\n');
  fs.writeFileSync(file, `---\n${front}---\n${cleanBody}`, 'utf8');
}

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------
const archiveHtml = read('articles/index.html');
const archiveCards = [];
for (const m of archiveHtml.matchAll(/<article class="tba-card">([\s\S]*?)<\/article>/g)) {
  const block = m[1];
  const href = attr((block.match(/<a class="tba-card__link" href="([^"]*)"/) || [])[0], 'href');
  const imgTag = (block.match(/<img [^>]*>/) || [])[0] || '';
  const tag = (block.match(/<span class="tba-card__tag">([\s\S]*?)<\/span>/) || [])[1] || '';
  const time = (block.match(/<span class="tba-card__tag">[\s\S]*?<\/span>\s*<span>([\s\S]*?)<\/span>/) || [])[1] || '';
  archiveCards.push({
    slug: href ? href.replace(/^\.\.\//, '').replace(/\/index\.html$/, '') : null,
    image: normalizePath(attr(imgTag, 'src')),
    imageAlt: decode(attr(imgTag, 'alt') || ''),
    tag: text(tag),
    time: text(time),
    title: text((block.match(/<h2 class="tba-card__title"[^>]*>([\s\S]*?)<\/h2>/) || [])[1]),
    excerpt: text((block.match(/<p class="tba-card__excerpt">([\s\S]*?)<\/p>/) || [])[1]),
  });
}

// Homepage card excerpts (featured = first 3, latest = next 6)
const homeHtml = read('index.html');
const homeCardBlocks = [...homeHtml.matchAll(/<article class="tba-card">([\s\S]*?)<\/article>/g)].map(m => m[1]);
const homeExcerpts = {};
homeCardBlocks.forEach((block, index) => {
  const href = attr((block.match(/<a class="tba-card__link" href="([^"]*)"/) || [])[0], 'href');
  const slug = href ? href.replace(/\/index\.html$/, '') : null;
  if (!slug) return;
  homeExcerpts[slug] = homeExcerpts[slug] || {};
  homeExcerpts[slug][index < 3 ? 'featured' : 'latest'] = text(
    (block.match(/<p class="tba-card__excerpt">([\s\S]*?)<\/p>/) || [])[1]
  );
});

const articleFiles = fs
  .readdirSync(sourceRoot, { withFileTypes: true })
  .filter(e => e.isDirectory())
  .map(e => path.join(sourceRoot, e.name, 'index.html'))
  .filter(file => fs.existsSync(file) && /<body class="single-post">/.test(fs.readFileSync(file, 'utf8')));

const articleSlugs = [];
for (const file of articleFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const slug = path.basename(path.dirname(file));
  articleSlugs.push(slug);
  const head = between(html, '<head>', '</head>') || '';
  const main = between(html, '<main id="main-content" class="tba-main">', '</main>') || '';
  const tocBlock = between(main, '<nav class="tba-toc" aria-label="فهرس المقال">', '</nav>') || '';
  const toc = [...tocBlock.matchAll(/<li><a href="#([^"]+)">([\s\S]*?)<\/a><\/li>/g)].map(m => ({
    id: m[1],
    label: text(m[2]),
  }));
  const tocEnd = main.indexOf('</nav>', main.indexOf('<nav class="tba-toc"')) + '</nav>'.length;
  const shareMarker = '<div class="tba-callout" style="border-right-color:#16A6A1;background:#fff;margin:32px 0;">';
  const shareStart = main.indexOf(shareMarker, tocEnd);
  const body = tocEnd >= 0 && shareStart >= 0 ? main.slice(tocEnd, shareStart) : '';
  const relatedStart = main.indexOf('<section class="tba-section tba-related"');
  const relatedBlock = relatedStart >= 0 ? main.slice(relatedStart) : '';
  const related = [...relatedBlock.matchAll(/<article class="tba-card">([\s\S]*?)<\/article>/g)]
    .map(m => attr((m[1].match(/<a class="tba-card__link" href="([^"]*)"/) || [])[0], 'href'))
    .filter(Boolean)
    .map(href => href.replace(/^\.\.\//, '').replace(/\/index\.html$/, ''));
  let relatedExcerpt = '';
  const firstRelated = relatedBlock.match(/<p class="tba-card__excerpt">([\s\S]*?)<\/p>/);
  if (firstRelated) relatedExcerpt = text(firstRelated[1]);
  // Find this article's own related-card excerpt from any article that links to it.
  let ownRelatedExcerpt = '';
  for (const other of articleFiles) {
    const otherHtml = fs.readFileSync(other, 'utf8');
    const otherMain = between(otherHtml, '<main id="main-content" class="tba-main">', '</main>') || '';
    const relatedSection = otherMain.slice(otherMain.indexOf('<section class="tba-section tba-related"'));
    for (const m of relatedSection.matchAll(/<article class="tba-card">([\s\S]*?)<\/article>/g)) {
      const block = m[1];
      const href = attr((block.match(/<a class="tba-card__link" href="([^"]*)"/) || [])[0], 'href');
      if (href && href.replace(/^\.\.\//, '').replace(/\/index\.html$/, '') === slug) {
        ownRelatedExcerpt = text((block.match(/<p class="tba-card__excerpt">([\s\S]*?)<\/p>/) || [])[1]);
      }
    }
    if (ownRelatedExcerpt) break;
  }
  const h1 = text((main.match(/<h1 class="tba-single__title">([\s\S]*?)<\/h1>/) || [])[1]);
  const catHref = attr((main.match(/<a href="([^"]*)" class="tba-chip">/) || [])[0], 'href');
  const category = catHref ? catHref.replace(/^\.\.\/category\//, '').replace(/\/index\.html$/, '') : '';
  const readingTime = text((main.match(/⏱️ وقت القراءة: ([\s\S]*?)<\/span>/) || [])[1]);
  const updated = text((main.match(/📅 تحديث: ([\s\S]*?)<\/span>/) || [])[1]);
  const featuredImgTag = (main.match(/<div class="tba-single__featured-img">\s*<img ([^>]*)>/) || [])[1] || '';
  const schemaText = (head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1] || '';
  let schema = null;
  try { schema = JSON.parse(schemaText); } catch (e) { schema = null; }
  const articleSchema = schema && schema['@graph'] ? schema['@graph'].find(x => x['@type'] === 'Article') : null;
  const card = archiveCards.find(c => c.slug === slug) || {};
  const data = {
    title: h1,
    slug,
    seoTitle: text((head.match(/<title>([\s\S]*?)<\/title>/) || [])[1]),
    description: decode(attr((head.match(/<meta name="description" content="[^"]*"/) || [])[0], 'content') || ''),
    excerpt: card.excerpt || '',
    excerptFeatured: homeExcerpts[slug] && homeExcerpts[slug].featured ? homeExcerpts[slug].featured : '',
    excerptLatest: homeExcerpts[slug] && homeExcerpts[slug].latest ? homeExcerpts[slug].latest : '',
    excerptRelated: ownRelatedExcerpt || relatedExcerpt,
    category,
    readingTime,
    updated,
    datePublished: articleSchema ? articleSchema.datePublished : '2026-10-15T09:00:00+00:00',
    dateModified: articleSchema ? articleSchema.dateModified : '2026-11-20T14:30:00+00:00',
    image: normalizePath(attr(featuredImgTag, 'src')).replace(/^\.\.\//, '/'),
    imageAlt: decode(attr(featuredImgTag, 'alt') || h1),
    imageWidth: Number(attr(featuredImgTag, 'width') || 1024),
    imageHeight: Number(attr(featuredImgTag, 'height') || 538),
    twitterTitle: decode(attr((head.match(/<meta name="twitter:title" content="[^"]*"/) || [])[0], 'content') || ''),
    twitterDescription: decode(attr((head.match(/<meta name="twitter:description" content="[^"]*"/) || [])[0], 'content') || ''),
    schemaDescription: articleSchema ? articleSchema.description : '',
    toc,
    related,
  };
  writeMarkdown(path.join(articlesDir, `${slug}.md`), data, body);
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
const categoryDir = path.join(sourceRoot, 'category');
const categorySlugs = fs.readdirSync(categoryDir).filter(slug => fs.existsSync(path.join(categoryDir, slug, 'index.html')));
const homeCategoryOrder = [];
for (const m of homeHtml.matchAll(/<a class="tba-cat-card" href="category\/([^/]*)\/index\.html">\s*<div class="tba-cat-card__icon">([\s\S]*?)<\/div>\s*<h3 class="tba-cat-card__title">([\s\S]*?)<\/h3>\s*<p class="tba-cat-card__desc">([\s\S]*?)<\/p>/g)) {
  homeCategoryOrder.push({ slug: m[1], icon: text(m[2]), label: text(m[3]), desc: text(m[4]) });
}
const categories = [];
for (const slug of categorySlugs) {
  const html = read(`category/${slug}/index.html`);
  const main = between(html, '<main id="main-content" class="tba-main">', '</main>') || '';
  const header = between(main, '<header class="tba-hero" style="padding:48px 0;background:#fff;">', '</header>') || '';
  const homeCard = homeCategoryOrder.find(c => c.slug === slug);
  const head = headData(html);
  categories.push({
    slug,
    label: text((header.match(/<span aria-current="page">([\s\S]*?)<\/span>/) || [])[1]),
    h1: text((header.match(/<h1 class="tba-hero__title"[^>]*>([\s\S]*?)<\/h1>/) || [])[1]),
    description: text((header.match(/<p class="tba-hero__desc"[^>]*>([\s\S]*?)<\/p>/) || [])[1]),
    seoTitle: head.title,
    seoDescription: head.description,
    icon: homeCard ? homeCard.icon : '📚',
    homeDescription: homeCard ? homeCard.desc : '',
  });
}
const order = homeCategoryOrder.map(c => c.slug);
categories.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
fs.writeFileSync(path.join(contentRoot, 'categories.yml'), yaml.dump(categories, { lineWidth: -1, noRefs: true, quotingType: '"', forceQuotes: true }), 'utf8');

// ---------------------------------------------------------------------------
// Static pages
// ---------------------------------------------------------------------------
for (const slug of ['about', 'contact', 'editorial-policy', 'privacy-policy', 'terms', 'disclaimer']) {
  const html = read(`${slug}/index.html`);
  const main = between(html, '<main id="main-content" class="tba-main">', '</main>') || '';
  const header = between(main, '<header class="tba-single__header">', '</header>') || '';
  const contentStart = main.indexOf('<div class="tba-wrap tba-wrap--narrow tba-content">');
  const contentEnd = main.lastIndexOf('</div>');
  const body = contentStart >= 0 ? main.slice(contentStart + '<div class="tba-wrap tba-wrap--narrow tba-content">'.length, contentEnd) : main;
  const head = headData(html);
  const data = {
    title: text((header.match(/<h1 class="tba-single__title">([\s\S]*?)<\/h1>/) || [])[1]),
    slug,
    seoTitle: head.title,
    description: head.description,
    breadcrumb: text((header.match(/<span aria-current="page">([\s\S]*?)<\/span>/) || [])[1]),
    heroDesc: text((header.match(/<p class="tba-hero__desc"[^>]*>([\s\S]*?)<\/p>/) || [])[1]),
    image: normalizePath(head.ogImage),
    twitterTitle: head.twitterTitle,
    twitterDescription: head.twitterDescription,
    bodyClass: 'page',
    toolsCss: head.toolsCss,
  };
  writeMarkdown(path.join(pagesDir, `${slug}.md`), data, body);
}

// ---------------------------------------------------------------------------
// Homepage
// ---------------------------------------------------------------------------
const homeMain = between(homeHtml, '<main id="main-content" class="tba-main">', '</main>') || '';
const homeHead = headData(homeHtml);
const homeStats = [...homeMain.matchAll(/<span class="tba-hero__stat-num">([\s\S]*?)<\/span>\s*<span class="tba-hero__stat-lbl">([\s\S]*?)<\/span>/g)].map(m => ({
  num: text(m[1]),
  label: text(m[2]),
}));
const quickLinks = [...homeMain.matchAll(/<a class="tba-quick-card" href="([^"]*)">[\s\S]*?<div class="tba-quick-card__icon">([\s\S]*?)<\/div>[\s\S]*?<h3 class="tba-quick-card__title">([\s\S]*?)<\/h3>[\s\S]*?<p class="tba-quick-card__meta">([\s\S]*?)<\/p>/g)].map(m => ({
  href: m[1],
  icon: text(m[2]),
  title: text(m[3]),
  meta: text(m[4]),
}));
const homeCardSlugs = homeCardBlocks.map(block => {
  const href = attr((block.match(/<a class="tba-card__link" href="([^"]*)"/) || [])[0], 'href');
  return href ? href.replace(/\/index\.html$/, '') : null;
}).filter(Boolean);
const homeData = {
  seoTitle: homeHead.title,
  description: homeHead.description,
  ogDescription: decode(attr((homeHtml.match(/<meta property="og:description" content="[^"]*"/) || [])[0], 'content') || ''),
  ogImage: homeHead.ogImage,
  heroTagIcon: text((homeMain.match(/<span class="tba-hero__tag">\s*<span>([\s\S]*?)<\/span>/) || [])[1]),
  heroTagText: text((homeMain.match(/<span class="tba-hero__tag">\s*<span>[\s\S]*?<\/span>([\s\S]*?)<\/span>/) || [])[1]),
  heroTitleHtml: (homeMain.match(/<h1 class="tba-hero__title">([\s\S]*?)<\/h1>/) || [])[1].trim(),
  heroDescHtml: (homeMain.match(/<p class="tba-hero__desc">([\s\S]*?)<\/p>/) || [])[1].trim(),
  stats: homeStats,
  quickLinks,
  categorySection: {
    subtitle: text((homeMain.match(/<span class="tba-section__subtitle">([\s\S]*?)<\/span>/) || [])[1]),
    title: text((homeMain.match(/<h2 class="tba-section__title">([\s\S]*?)<\/h2>/) || [])[1]),
    linkLabel: text((homeMain.match(/<a class="tba-section__link" href="articles\/index\.html">([\s\S]*?)<\/a>/) || [])[1]).replace('(33)', '({count})'),
  },
  categoryOrder: order,
  featured: {
    subtitle: 'أدلة مختارة',
    title: 'أهم أدلة التحضير الموصى بالبدء بها',
    slugs: homeCardSlugs.slice(0, 3),
    footer: 'اقرأ الدليل الشامل ←',
  },
  toolsBanner: {
    tag: 'تدريب عملي موقوت',
    title: 'تدرّب على شاشات TOEFL الحقيقية مجاناً',
    description: text((homeMain.match(/<p style="font-size:16\.5px;line-height:1\.8;color:#B5C5D8;margin:0;">([\s\S]*?)<\/p>/) || [])[1]),
    buttonLabel: 'دخول جناح الأدوات التفاعلية ←',
    buttonHref: 'tools/index.html',
  },
  latest: {
    subtitle: 'أحدث الإضافات',
    title: 'شروحات ومقالات تعليمية متجددة',
    linkLabel: 'عرض الأرشيف الكامل ←',
    slugs: homeCardSlugs.slice(3),
    footer: 'قراءة الدليل ←',
  },
  author: {
    subtitle: 'المدرب الأكاديمي',
    title: 'عن كاتب ومعد محتوى منصة توفل بالعربي',
  },
  callout: {
    chip: 'نصيحة ذهبية للمشغولين',
    title: 'لا تملك سوى 30 دقيقة يومياً؟',
    text: text((homeMain.match(/<p style="font-size:16px;line-height:1\.8;color:#5A6A7E;margin:0 0 20px;">([\s\S]*?)<\/p>/) || [])[1]),
    buttonLabel: 'اكتشف تفاصيل الروتين اليومي ←',
    buttonHref: 'toefl-30-minute-daily-routine/index.html',
  },
};
fs.writeFileSync(path.join(contentRoot, 'home.yml'), yaml.dump(homeData, { lineWidth: -1, noRefs: true, quotingType: '"', forceQuotes: true }), 'utf8');

// ---------------------------------------------------------------------------
// Articles archive
// ---------------------------------------------------------------------------
const archiveMain = between(archiveHtml, '<main id="main-content" class="tba-main">', '</main>') || '';
const archiveHead = headData(archiveHtml);
const archiveData = {
  seoTitle: archiveHead.title,
  description: archiveHead.description,
  ogImage: archiveHead.ogImage,
  twitterTitle: archiveHead.twitterTitle,
  twitterDescription: archiveHead.twitterDescription,
  heroTag: text((archiveMain.match(/<span class="tba-hero__tag">([\s\S]*?)<\/span>/) || [])[1]),
  heroTitle: text((archiveMain.match(/<h1 class="tba-hero__title"[^>]*>([\s\S]*?)<\/h1>/) || [])[1]),
  heroDescTemplate: text((archiveMain.match(/<p class="tba-hero__desc"[^>]*>([\s\S]*?)<\/p>/) || [])[1]).replace('33', '{count}'),
  cardFooter: 'اقرأ الدليل الكامل ←',
};
fs.writeFileSync(path.join(contentRoot, 'archive.yml'), yaml.dump(archiveData, { lineWidth: -1, noRefs: true, quotingType: '"', forceQuotes: true }), 'utf8');

// ---------------------------------------------------------------------------
// Tools index
// ---------------------------------------------------------------------------
const toolsHtml = read('tools/index.html');
const toolsMain = between(toolsHtml, '<main id="main-content" class="tba-main">', '</main>') || '';
const toolsHeader = between(toolsMain, '<header class="tba-single__header">', '</header>') || '';
const toolsContentStart = toolsMain.indexOf('<div class="tba-wrap tba-wrap--narrow tba-content">');
const toolsContentEnd = toolsMain.lastIndexOf('</div>');
const toolsBody = toolsContentStart >= 0
  ? toolsMain.slice(toolsContentStart + '<div class="tba-wrap tba-wrap--narrow tba-content">'.length, toolsContentEnd)
  : toolsMain;
const toolsHead = headData(toolsHtml);
const toolsData = {
  title: text((toolsHeader.match(/<h1 class="tba-single__title">([\s\S]*?)<\/h1>/) || [])[1]),
  slug: 'tools',
  seoTitle: toolsHead.title,
  description: toolsHead.description,
  breadcrumb: 'أدوات التدريب التفاعلية',
  heroDesc: text((toolsHeader.match(/<p class="tba-hero__desc"[^>]*>([\s\S]*?)<\/p>/) || [])[1]),
  image: normalizePath(toolsHead.ogImage),
  twitterTitle: toolsHead.twitterTitle,
  twitterDescription: toolsHead.twitterDescription,
  bodyClass: 'page page-tools',
  toolsCss: true,
  extraScripts: [
    'wp-content/plugins/toeflbilarabi-tools/assets/data20b9.js',
    'wp-content/plugins/toeflbilarabi-tools/assets/tools20b9.js',
  ],
};
writeMarkdown(path.join(contentRoot, 'tools-index.md'), toolsData, toolsBody);

// ---------------------------------------------------------------------------
// Site settings
// ---------------------------------------------------------------------------
const siteData = {
  name: 'توفل بالعربي',
  url: siteUrl,
  locale: 'ar_AR',
  language: 'ar',
  slogan: 'دليلك العربي لاختبار التوفل TOEFL iBT',
  logo: 'https://toeflbilarabi.online/wp-content/themes/toeflbilarabi/assets/images/logo.svg',
  websiteDescription: 'منصة تعليمية عربية مستقلة متخصصة في التحضير لاختبار TOEFL',
  websiteDescriptionArticle: 'منصة تعليمية متخصصة في التحضير لاختبار TOEFL',
  organizationDescription: 'المنصة الأكاديمية الرائدة للتحضير لاختبار TOEFL الجديد لعام 2026 بإشراف الأستاذ مصطفى أحمد.',
  author: 'مصطفى أحمد',
  authorJobTitle: 'English Language & TOEFL Preparation Specialist',
  authorDescription: 'متخصص في تعليم اللغة الإنجليزية والتحضير لاختبارات الكفاءة اللغوية، يمتلك خبرة مهنية تمتد لثماني سنوات في تطوير المهارات اللغوية ومساعدة المتعلمين على الاستعداد للاختبارات الأكاديمية.',
  authorDescriptionShort: 'متخصص في تعليم اللغة الإنجليزية والتحضير لاختبارات الكفاءة اللغوية، يمتلك خبرة مهنية تمتد لثماني سنوات.',
  authorUrl: `${siteUrl}/about/`,
  sitemapLastmod: '2026-11-20',
  defaultImage,
};
fs.writeFileSync(path.join(contentRoot, 'site.yml'), yaml.dump(siteData, { lineWidth: -1, noRefs: true, quotingType: '"', forceQuotes: true }), 'utf8');

console.log(`Imported ${articleSlugs.length} articles, ${categories.length} categories, 6 pages, homepage, archive and tools index.`);
