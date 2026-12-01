#!/usr/bin/env node
/**
 * Static site generator for TOEFLArabi.
 *
 * Reads CMS-managed content from src/content, renders the original theme shell
 * from src/templates, copies verbatim assets and legacy tool pages from
 * src/static, and writes the deployable site to dist/.
 *
 * Run with: node build.js
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const CONTENT = path.join(SRC, 'content');
const STATIC = path.join(SRC, 'static');
const DIST = path.join(ROOT, 'dist');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function readYaml(file) {
  return yaml.load(fs.readFileSync(file, 'utf8'));
}

function readMarkdown(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: raw };
  return { data: yaml.load(match[1]) || {}, body: match[2] || '' };
}

function attrEsc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function asset(prefix, value) {
  const str = String(value || '');
  if (/^https?:\/\//.test(str)) return str;
  return prefix + str.replace(/^\//, '');
}

function absoluteUrl(value) {
  const str = String(value || '');
  if (/^https?:\/\//.test(str)) return str;
  return site.url + (str.startsWith('/') ? str : `/${str}`);
}

function writeFile(relative, contents) {
  const file = path.join(DIST, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents, 'utf8');
}

function truncate(value, max) {
  const str = String(value || '').replace(/\s+/g, ' ').trim();
  if (str.length <= max) return str;
  return `${str.slice(0, max).replace(/\s+\S*$/, '')}...`;
}

// ---------------------------------------------------------------------------
// Load content
// ---------------------------------------------------------------------------
const site = readYaml(path.join(CONTENT, 'site.yml'));
const home = readYaml(path.join(CONTENT, 'home.yml'));
const archive = readYaml(path.join(CONTENT, 'archive.yml'));
const categories = readYaml(path.join(CONTENT, 'categories.yml'));
const categoryBySlug = Object.fromEntries(categories.map(c => [c.slug, c]));

function loadCollection(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter(name => name.endsWith('.md'))
    .map(name => {
      const { data, body } = readMarkdown(path.join(dir, name));
      return { ...data, body };
    });
}

const articles = loadCollection(path.join(CONTENT, 'articles')).sort((a, b) =>
  String(a.slug).localeCompare(String(b.slug))
);
const pages = loadCollection(path.join(CONTENT, 'pages')).sort((a, b) =>
  String(a.slug).localeCompare(String(b.slug))
);
const toolsIndex = readMarkdown(path.join(CONTENT, 'tools-index.md'));
const articleBySlug = Object.fromEntries(articles.map(a => [a.slug, a]));

function categoryLabel(slug) {
  return categoryBySlug[slug] ? categoryBySlug[slug].label : slug;
}

function articlesInCategory(slug) {
  return articles.filter(a => a.category === slug);
}

// ---------------------------------------------------------------------------
// Shared chrome
// ---------------------------------------------------------------------------
function renderHeader(prefix) {
  return `<header class="tba-header">
	<div class="tba-wrap tba-header__inner">
		<a class="tba-brand" href="${prefix}index.html" rel="home" aria-label="توفل بالعربي — دليلك العربي لاختبار التوفل">
			<svg class="tba-mark" width="42" height="42" viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
				<defs>
					<linearGradient id="navMarkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
						<stop offset="0%" stop-color="#172D4B" />
						<stop offset="100%" stop-color="#0F1D31" />
					</linearGradient>
					<linearGradient id="navMarkTeal" x1="0%" y1="100%" x2="100%" y2="0%">
						<stop offset="0%" stop-color="#118783" />
						<stop offset="100%" stop-color="#16A6A1" />
					</linearGradient>
				</defs>
				<rect width="64" height="64" rx="16" fill="url(#navMarkGrad)" />
				<path d="M16 46 C16 46, 24 50, 32 50 C40 50, 48 46, 48 46 L48 28 C48 28, 40 31, 32 31 C24 31, 16 28, 16 28 Z" fill="url(#navMarkTeal)" />
				<path d="M28 50 L32 17 L36 50 Z" fill="#FFFFFF" />
				<polygon points="32,11 36,19 28,19" fill="#E58A2B" />
				<path d="M21 36 L32 31 L43 36" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.8" />
			</svg>
			<span class="tba-brand__text">
				<span class="tba-brand__name">توفل بالعربي</span>
				<span class="tba-brand__latin" lang="en" dir="ltr">TOEFL BEL ARABI</span>
			</span>
		</a>
		<button class="tba-menu-toggle" aria-expanded="false" aria-controls="tba-nav" aria-label="تبديل القائمة">
			<span class="tba-menu-toggle__bars" aria-hidden="true"></span>
			<span class="screen-reader-text">القائمة</span>
		</button>
		<nav id="tba-nav" class="tba-nav" aria-label="القائمة الرئيسية">
			<ul class="tba-nav__list">
				<li><a href="${prefix}index.html">الرئيسية</a></li>
				<li><a href="${prefix}category/test-guide/index.html">دليل الاختبار</a></li>
				<li><a href="${prefix}articles/index.html">المقالات</a></li>
				<li><a href="${prefix}tools/index.html">أدوات التدريب</a></li>
				<li><a href="${prefix}category/study-plans/index.html">خطط الدراسة</a></li>
				<li><a href="${prefix}about/index.html">عن الكاتب</a></li>
			</ul>
			<a class="tba-nav__cta" href="${prefix}tools/index.html">ابدأ التدريب مجاناً</a>
		</nav>
	</div>
</header>`;
}

function renderFooter(prefix) {
  return `<footer class="tba-footer">
	<div class="tba-wrap tba-footer__grid">
		<div class="tba-footer__about">
			<a class="tba-brand tba-brand--footer" href="${prefix}index.html">
				<svg class="tba-mark" width="38" height="38" viewBox="0 0 64 64" fill="none" aria-hidden="true">
					<rect width="64" height="64" rx="16" fill="#16A6A1" />
					<path d="M16 46 C16 46, 24 50, 32 50 C40 50, 48 46, 48 46 L48 28 C48 28, 40 31, 32 31 C24 31, 16 28, 16 28 Z" fill="#172D4B" />
					<path d="M28 50 L32 17 L36 50 Z" fill="#FFFFFF" />
					<polygon points="32,11 36,19 28,19" fill="#FEF6EC" />
				</svg>
				<span class="tba-brand__text">
					<span class="tba-brand__name" style="color:#FFFFFF;">توفل بالعربي</span>
					<span class="tba-brand__latin" lang="en" dir="ltr" style="color:#16A6A1;">TOEFL BEL ARABI</span>
				</span>
			</a>
			<p>منصة تعليمية عربية رائدة ومستقلة، متخصصة في تدريب وتأهيل الطلاب والباحثين لاختبار TOEFL، وتقديم استراتيجيات وأدوات تطبيقية مبنية على معايير أكاديمية موثوقة بإشراف الأستاذ مصطفى أحمد.</p>
		</div>
		<div>
			<h2 class="tba-footer__title">أقسام الاختبار</h2>
			<ul class="tba-footer__list">
				<li><a href="${prefix}category/test-guide/index.html">دليل الاختبار الشامل</a></li>
				<li><a href="${prefix}category/reading/index.html">قسم القراءة (Reading)</a></li>
				<li><a href="${prefix}category/listening/index.html">قسم الاستماع (Listening)</a></li>
				<li><a href="${prefix}category/speaking/index.html">قسم التحدث (Speaking)</a></li>
				<li><a href="${prefix}category/writing/index.html">قسم الكتابة (Writing)</a></li>
				<li><a href="${prefix}category/scores/index.html">نظام الدرجات والتقييم</a></li>
			</ul>
		</div>
		<div>
			<h2 class="tba-footer__title">أدوات ومصادر</h2>
			<ul class="tba-footer__list">
				<li><a href="${prefix}tools/index.html">أدوات التدريب التفاعلية</a></li>
				<li><a href="${prefix}category/study-plans/index.html">خطط التحضير المكثفة</a></li>
				<li><a href="${prefix}category/grammar-vocabulary/index.html">القواعد والمفردات الأكاديمية</a></li>
				<li><a href="${prefix}category/free-resources/index.html">نماذج واختبارات تجريبية</a></li>
				<li><a href="${prefix}category/registration/index.html">إجراءات التسجيل والمواعيد</a></li>
			</ul>
		</div>
		<div>
			<h2 class="tba-footer__title">عن المنصة</h2>
			<ul class="tba-footer__list">
				<li><a href="${prefix}about/index.html">عن مصطفى أحمد والمنصة</a></li>
				<li><a href="${prefix}editorial-policy/index.html">منهجية المحتوى والتدقيق</a></li>
				<li><a href="${prefix}contact/index.html">تواصل معنا واستفسر</a></li>
				<li><a href="${prefix}privacy-policy/index.html">سياسة الخصوصية</a></li>
				<li><a href="${prefix}terms/index.html">شروط الاستخدام</a></li>
				<li><a href="${prefix}disclaimer/index.html">إخلاء المسؤولية الأكاديمية</a></li>
			</ul>
		</div>
	</div>
	<div class="tba-wrap tba-footer__bottom">
		<p>© 2026 توفل بالعربي — جميع الحقوق محفوظة. دليلك العربي لاختبار التوفل TOEFL iBT</p>
		<p>TOEFL هي علامة تجارية مسجلة لمؤسسة Educational Testing Service (ETS). توفل بالعربي منصة تدريب تعليمية مستقلة.</p>
	</div>
</footer>`;
}

function renderShare() {
  return `<div class="tba-callout" style="border-right-color:#16A6A1;background:#fff;margin:32px 0;">
	<p style="font-weight:800;color:#172D4B;margin:0 0 10px;">أفادك هذا الدليل؟ شاركه مع زملائك المستعدين لاختبار TOEFL:</p>
	<div style="display:flex;flex-wrap:wrap;gap:8px;">
		<a href="https://wa.me/?text=${site.url}" target="_blank" rel="noopener" class="tba-btn tba-btn--primary" style="padding:6px 14px;font-size:13px;border-radius:999px;">واتساب</a>
		<a href="https://t.me/share/url?url=${site.url}" target="_blank" rel="noopener" class="tba-btn tba-btn--navy" style="padding:6px 14px;font-size:13px;border-radius:999px;">تيليغرام</a>
		<a href="https://twitter.com/intent/tweet?url=${site.url}" target="_blank" rel="noopener" class="tba-btn tba-btn--secondary" style="padding:6px 14px;font-size:13px;border-radius:999px;">منصة X</a>
		<button type="button" onclick="navigator.clipboard.writeText(window.location.href);alert('تم نسخ الرابط بنجاح!');" class="tba-btn tba-btn--secondary" style="padding:6px 14px;font-size:13px;border-radius:999px;">نسخ الرابط</button>
	</div>
</div>`;
}

function renderAuthorBox() {
  return `<aside class="tba-author-box" aria-label="عن الكاتب">
	<div class="tba-author-box__avatar" style="background:#172D4B;display:flex;align-items:center;justify-content:center;color:#fff;">
		<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
			<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
			<circle cx="12" cy="7" r="4"></circle>
		</svg>
	</div>
	<div class="tba-author-box__content">
		<div class="tba-author-box__badge">خبير معتمد • 8 سنوات خبرة</div>
		<h3 class="tba-author-box__name">${site.author}</h3>
		<p class="tba-author-box__title">${site.authorJobTitle}</p>
		<p class="tba-author-box__bio">${site.author} متخصص في تعليم اللغة الإنجليزية والتحضير لاختبارات الكفاءة اللغوية، يمتلك خبرة مهنية تمتد لثماني سنوات في تطوير المهارات اللغوية ومساعدة المتعلمين على الاستعداد للاختبارات الأكاديمية. يهتم بتقديم شروحات واضحة واستراتيجيات عملية وموارد تعليمية تساعد الطلاب على تحسين مستواهم اللغوي وتحقيق أهدافهم الأكاديمية.</p>
	</div>
</aside>`;
}

// ---------------------------------------------------------------------------
// Head templates
// ---------------------------------------------------------------------------
function renderHeadArticle(article) {
  const canonical = `${site.url}/${article.slug}/`;
  const image = absoluteUrl(article.image || site.defaultImage);
  const website = {
    '@type': 'WebSite',
    '@id': `${site.url}/#website`,
    url: site.url,
    name: site.name,
    description: site.websiteDescriptionArticle || site.websiteDescription,
    inLanguage: site.language,
  };
  const person = {
    '@type': 'Person',
    '@id': `${site.url}/#author`,
    name: site.author,
    jobTitle: site.authorJobTitle,
    description: site.authorDescription,
    url: site.authorUrl,
  };
  const articleSchema = {
    '@type': 'Article',
    '@id': `${canonical}#article`,
    isPartOf: { '@id': `${site.url}/#website` },
    author: { '@id': `${site.url}/#author` },
    headline: article.title,
    description: article.schemaDescription || article.description,
    datePublished: article.datePublished,
    dateModified: article.dateModified,
    mainEntityOfPage: { '@id': canonical },
    image: { '@type': 'ImageObject', url: image },
    articleSection: [categoryLabel(article.category)],
    inLanguage: site.language,
  };
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    '@id': `${canonical}#breadcrumb`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${site.url}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: categoryLabel(article.category),
        item: `${site.url}/category/${article.category}/`,
      },
      { '@type': 'ListItem', position: 3, name: article.title, item: canonical },
    ],
  };
  const jsonld = JSON.stringify({ '@context': 'https://schema.org', '@graph': [website, person, articleSchema, breadcrumb] }, null, 2);

  return `<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>${article.seoTitle}</title>
	<meta name="description" content="${attrEsc(article.description)}">
	<link rel="canonical" href="${canonical}">
	
	<!-- Preload Local Arabic Font -->
	<link rel="preload" href="../wp-content/themes/toeflbilarabi/assets/fonts/cairo.woff2" as="font" type="font/woff2" crossorigin>
	<meta name="theme-color" content="#172D4B">
	<link rel="icon" type="image/svg+xml" href="../favicon.svg">
	
	<!-- Open Graph Metadata -->
	<meta property="og:locale" content="ar_AR">
	<meta property="og:type" content="article">
	<meta property="og:title" content="${attrEsc(article.seoTitle)}">
	<meta property="og:description" content="${attrEsc(article.description)}">
	<meta property="og:url" content="${canonical}">
	<meta property="og:site_name" content="${site.name}">
	<meta property="og:image" content="${image}">
	<meta name="author" content="${site.author}">
	
	<!-- Twitter Cards -->
	<meta name="twitter:card" content="summary_large_image">
	<meta name="twitter:title" content="${attrEsc(article.twitterTitle || article.title)}">
	<meta name="twitter:description" content="${attrEsc(article.twitterDescription || article.description)}">
	
	<!-- Stylesheets -->
	<link rel="stylesheet" href="../wp-content/themes/toeflbilarabi/style8a54.css">
	<link rel="stylesheet" href="../wp-content/plugins/toeflbilarabi-tools/assets/tools20b9.css">
	
	<!-- JSON-LD Structured Data -->
	<script type="application/ld+json">
	${jsonld}
	</script>
</head>`;
}

function renderHeadPage(data, { toolsCss = false } = {}) {
  const canonical = `${site.url}/${data.slug}/`;
  const image = absoluteUrl(data.image || site.defaultImage);
  const title = data.seoTitle || data.title;
  const description = data.description || data.heroDesc || '';
  return `<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>${title}</title>
	<meta name="description" content="${attrEsc(description)}">
	<link rel="canonical" href="${canonical}">
	<link rel="preload" href="../wp-content/themes/toeflbilarabi/assets/fonts/cairo.woff2" as="font" type="font/woff2" crossorigin>
	<meta name="theme-color" content="#172D4B">
	<link rel="icon" type="image/svg+xml" href="../favicon.svg">
	<link rel="stylesheet" href="../wp-content/themes/toeflbilarabi/style8a54.css">
	${toolsCss ? '<link rel="stylesheet" href="../wp-content/plugins/toeflbilarabi-tools/assets/tools20b9.css">\n\t' : ''}<meta property="og:type" content="website">
	<meta property="og:locale" content="ar_AR">
	<meta property="og:site_name" content="${site.name}">
	<meta property="og:title" content="${attrEsc(title)}">
	<meta property="og:description" content="${attrEsc(description)}">
	<meta property="og:url" content="${canonical}">
	<meta property="og:image" content="${image}">
	<meta name="twitter:card" content="summary_large_image">
	<meta name="twitter:title" content="${attrEsc(data.twitterTitle || title)}">
	<meta name="twitter:description" content="${attrEsc(data.twitterDescription || description)}">
	<meta name="twitter:image" content="${image}">
</head>`;
}

function renderHeadArchive(data, prefix = '../') {
  const title = data.seoTitle || data.title;
  const description = data.description || '';
  const image = absoluteUrl(data.ogImage || site.defaultImage);
  return `<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>${title}</title>
	<meta name="description" content="${attrEsc(description)}">
	<link rel="canonical" href="${data.canonical}">
	<link rel="preload" href="${prefix}wp-content/themes/toeflbilarabi/assets/fonts/cairo.woff2" as="font" type="font/woff2" crossorigin>
	<meta name="theme-color" content="#172D4B">
	<link rel="icon" type="image/svg+xml" href="${prefix}favicon.svg">
	<link rel="stylesheet" href="${prefix}wp-content/themes/toeflbilarabi/style8a54.css">
	<meta property="og:type" content="website">
	<meta property="og:locale" content="ar_AR">
	<meta property="og:site_name" content="${site.name}">
	<meta property="og:title" content="${attrEsc(title)}">
	<meta property="og:description" content="${attrEsc(description)}">
	<meta property="og:url" content="${data.canonical}">
	<meta property="og:image" content="${image}">
	<meta name="twitter:card" content="summary_large_image">
	<meta name="twitter:title" content="${attrEsc(data.twitterTitle || title)}">
	<meta name="twitter:description" content="${attrEsc(data.twitterDescription || description)}">
	<meta name="twitter:image" content="${image}">
</head>`;
}

function renderHeadHome() {
  const jsonld = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          '@id': `${site.url}/#website`,
          url: site.url,
          name: site.name,
          description: site.websiteDescription,
          inLanguage: site.language,
        },
        {
          '@type': 'EducationalOrganization',
          '@id': `${site.url}/#organization`,
          name: site.name,
          url: site.url,
          logo: site.logo,
          slogan: site.slogan,
          description: site.organizationDescription,
        },
        {
          '@type': 'Person',
          '@id': `${site.url}/#author`,
          name: site.author,
          jobTitle: site.authorJobTitle,
          description: site.authorDescriptionShort,
          url: site.authorUrl,
        },
      ],
    },
    null,
    2
  );
  return `<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>${home.seoTitle}</title>
	<meta name="description" content="${attrEsc(home.description)}">
	<link rel="canonical" href="${site.url}/">
	
	<!-- Preload Font -->
	<link rel="preload" href="wp-content/themes/toeflbilarabi/assets/fonts/cairo.woff2" as="font" type="font/woff2" crossorigin>
	<meta name="theme-color" content="#172D4B">
	<link rel="icon" type="image/svg+xml" href="favicon.svg">
	
	<!-- Open Graph -->
	<meta property="og:locale" content="ar_AR">
	<meta property="og:type" content="website">
	<meta property="og:title" content="${attrEsc(home.seoTitle)}">
	<meta property="og:description" content="${attrEsc(home.ogDescription)}">
	<meta property="og:url" content="${site.url}/">
	<meta property="og:site_name" content="${site.name}">
	
	<!-- Stylesheets -->
	<link rel="stylesheet" href="wp-content/themes/toeflbilarabi/style8a54.css">
	<link rel="stylesheet" href="wp-content/plugins/toeflbilarabi-tools/assets/tools20b9.css">
	
	<!-- Schema Structured Data -->
	<script type="application/ld+json">
	${jsonld}
	</script>
</head>`;
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------
function renderCard(article, options) {
  const {
    prefix,
    heading = 'h3',
    headingStyle = '',
    footer,
    excerpt,
    lazy = true,
  } = options;
  const loading = lazy ? ' loading="lazy"' : '';
  const excerptValue = typeof excerpt === 'function' ? excerpt(article) : excerpt || article.excerpt;
  return `<article class="tba-card">
	<a class="tba-card__link" href="${prefix}${article.slug}/index.html">
		<div class="tba-card__img">
			<img src="${asset(prefix, article.image)}" alt="${attrEsc(article.imageAlt || article.title)}"${loading} width="640" height="336">
		</div>
		<div class="tba-card__body">
			<div class="tba-card__meta">
				<span class="tba-card__tag">${categoryLabel(article.category)}</span>
				<span>${article.readingTime}</span>
			</div>
			<${heading} class="tba-card__title"${headingStyle ? ` style="${headingStyle}"` : ''}>${article.title}</${heading}>
			<p class="tba-card__excerpt">${excerptValue}</p>
			<div class="tba-card__footer">${footer}</div>
		</div>
	</a>
</article>`;
}

function renderCards(list, options) {
  return list.map(article => renderCard(article, options)).join('');
}

// ---------------------------------------------------------------------------
// Article pages
// ---------------------------------------------------------------------------
function resolveToc(article) {
  if (Array.isArray(article.toc) && article.toc.length) return article.toc;
  const toc = [];
  for (const match of String(article.body).matchAll(/<h2[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)) {
    toc.push({ id: match[1], label: match[2].replace(/<[^>]+>/g, '').trim() });
  }
  return toc;
}

function resolveRelated(article) {
  const chosen = [];
  for (const slug of Array.isArray(article.related) ? article.related : []) {
    const found = articleBySlug[slug];
    if (found && found.slug !== article.slug && !chosen.includes(found)) chosen.push(found);
  }
  if (chosen.length < 3) {
    const sameCategory = articles.filter(
      a => a.slug !== article.slug && a.category === article.category && !chosen.includes(a)
    );
    for (const candidate of sameCategory) {
      if (chosen.length >= 3) break;
      chosen.push(candidate);
    }
  }
  if (chosen.length < 3) {
    for (const candidate of articles) {
      if (chosen.length >= 3) break;
      if (candidate.slug !== article.slug && !chosen.includes(candidate)) chosen.push(candidate);
    }
  }
  return chosen.slice(0, 3);
}

function renderArticlePage(article) {
  const toc = resolveToc(article);
  const related = resolveRelated(article);
  const tocHtml = toc.length
    ? `<nav class="tba-toc" aria-label="فهرس المقال">
				<details open>
					<summary>محتويات الدليل الدراسي</summary>
					<ol>
						${toc.map(item => `<li><a href="#${attrEsc(item.id)}">${item.label}</a></li>`).join('')}
					</ol>
				</details>
			</nav>`
    : '';
  const relatedCards = renderCards(related, {
    prefix: '../',
    heading: 'h3',
    footer: 'اقرأ الدليل الكامل ←',
    excerpt: item => item.excerptRelated || truncate(item.excerpt, 110),
    lazy: true,
  });

  return `<!doctype html>
<html dir="rtl" lang="ar">
${renderHeadArticle(article)}
<body class="single-post">
	<a class="tba-skip" href="#main-content">الانتقال للمحتوى الرئيسي</a>
	
	${renderHeader('../')}
	
	<main id="main-content" class="tba-main">
		<header class="tba-single__header">
			<div class="tba-wrap tba-wrap--narrow">
				<nav class="tba-breadcrumbs" aria-label="مسار التنقل">
					<span>
						<a href="../index.html">الرئيسية</a> &gt; 
						<a href="../category/${article.category}/index.html">${categoryLabel(article.category)}</a> &gt; 
						<span aria-current="page">${article.title}</span>
					</span>
				</nav>
				<div style="margin-bottom:12px;">
					<a href="../category/${article.category}/index.html" class="tba-chip">${categoryLabel(article.category)}</a>
				</div>
				<h1 class="tba-single__title">${article.title}</h1>
				<div class="tba-single__meta">
					<span class="tba-single__meta-item">✍️ إعداد: <strong>${site.author}</strong></span>
					<span class="tba-single__meta-item">⏱️ وقت القراءة: ${article.readingTime}</span>
					<span class="tba-single__meta-item">📅 تحديث: ${article.updated || '2026'}</span>
					<span class="tba-single__meta-item" style="color:#16A6A1;">✓ تدقيق أكاديمي</span>
				</div>
			</div>
		</header>
		
		<div class="tba-wrap tba-wrap--narrow">
			<div class="tba-single__featured-img">
				<img src="${asset('../', article.image)}" alt="${attrEsc(article.imageAlt || article.title)}" width="${article.imageWidth || 1024}" height="${article.imageHeight || 538}">
			</div>
		</div>
		
		<div class="tba-wrap tba-wrap--narrow tba-content">
			${tocHtml}
			
			${article.body}
			
			${renderShare()}
			
			${renderAuthorBox()}
		</div>
		
		<section class="tba-section tba-related" style="padding-top:20px;">
	<div class="tba-wrap tba-wrap--narrow">
		<h2 class="tba-section__title" style="margin-bottom:24px;">أدلة أكاديمية ذات صلة</h2>
		<div class="tba-grid tba-grid--3" style="grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));">
			${relatedCards}
		</div>
	</div>
</section>
	</main>
	
	${renderFooter('../')}
	
	<script defer src="../wp-content/themes/toeflbilarabi/assets/js/main8a54.js"></script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Static pages
// ---------------------------------------------------------------------------
function renderPage(data, options = {}) {
  const { toolsCss = data.toolsCss, extraScripts = [] } = options;
  const bodyClass = data.bodyClass || 'page';
  const scripts = extraScripts.map(src => `<script src="../${src}"></script>`).join('\n\t');
  return `<!doctype html>
<html dir="rtl" lang="ar">
${renderHeadPage(data, { toolsCss })}
<body class="${bodyClass}">
	<a class="tba-skip" href="#main-content">الانتقال للمحتوى الرئيسي</a>
	${renderHeader('../')}
	<main id="main-content" class="tba-main">
		<header class="tba-single__header">
			<div class="tba-wrap tba-wrap--narrow">
				<nav class="tba-breadcrumbs" aria-label="مسار التنقل">
					<span>
						<a href="../index.html">الرئيسية</a> &gt; 
						<span aria-current="page">${data.breadcrumb}</span>
					</span>
				</nav>
				<h1 class="tba-single__title">${data.title}</h1>
				<p class="tba-hero__desc" style="margin-bottom:0;">${data.heroDesc}</p>
			</div>
		</header>
		<div class="tba-wrap tba-wrap--narrow tba-content">
			${data.body}
		</div>
	</main>
	${renderFooter('../')}
	${scripts ? `${scripts}\n\t` : ''}<script defer src="../wp-content/themes/toeflbilarabi/assets/js/main8a54.js"></script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Category pages
// ---------------------------------------------------------------------------
function renderCategoryPage(category) {
  const list = articlesInCategory(category.slug);
  const data = {
    seoTitle: category.seoTitle,
    description: category.seoDescription,
    canonical: `${site.url}/category/${category.slug}/`,
    ogImage: site.defaultImage,
    twitterTitle: category.seoTitle,
    twitterDescription: category.seoDescription,
  };
  return `<!doctype html>
<html dir="rtl" lang="ar">
${renderHeadArchive(data, '../../')}
<body class="archive category">
	<a class="tba-skip" href="#main-content">الانتقال للمحتوى الرئيسي</a>
	${renderHeader('../../')}
	<main id="main-content" class="tba-main">
		<header class="tba-hero" style="padding:48px 0;background:#fff;">
			<div class="tba-wrap">
				<nav class="tba-breadcrumbs" aria-label="مسار التنقل">
					<span>
						<a href="../../index.html">الرئيسية</a> &gt; 
						<span aria-current="page">${category.label}</span>
					</span>
				</nav>
				<h1 class="tba-hero__title" style="font-size:36px;margin-bottom:12px;">${category.h1}</h1>
				<p class="tba-hero__desc" style="margin-bottom:0;max-width:700px;">${category.description}</p>
			</div>
		</header>
		<section class="tba-section">
			<div class="tba-wrap">
				<div class="tba-grid tba-grid--3" style="grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));">
					${renderCards(list, {
    prefix: '../../',
    heading: 'h2',
    headingStyle: 'font-size:17.5px;',
    footer: archive.cardFooter || 'اقرأ الدليل الكامل ←',
    excerpt: undefined,
    lazy: true,
  })}
				</div>
			</div>
		</section>
	</main>
	${renderFooter('../../')}
	<script defer src="../../wp-content/themes/toeflbilarabi/assets/js/main8a54.js"></script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Archive page
// ---------------------------------------------------------------------------
function renderArchivePage() {
  const data = {
    seoTitle: archive.seoTitle,
    description: archive.description,
    canonical: `${site.url}/articles/`,
    ogImage: archive.ogImage,
    twitterTitle: archive.twitterTitle,
    twitterDescription: archive.twitterDescription,
  };
  const heroDesc = String(archive.heroDescTemplate || '').replace(/\{count\}/g, articles.length);
  return `<!doctype html>
<html dir="rtl" lang="ar">
${renderHeadArchive(data)}
<body class="archive">
	<a class="tba-skip" href="#main-content">الانتقال للمحتوى الرئيسي</a>
	${renderHeader('../')}
	<main id="main-content" class="tba-main">
		<header class="tba-hero" style="padding:48px 0;background:#fff;">
			<div class="tba-wrap">
				<span class="tba-hero__tag">${archive.heroTag}</span>
				<h1 class="tba-hero__title" style="font-size:36px;margin-bottom:12px;">${archive.heroTitle}</h1>
				<p class="tba-hero__desc" style="margin-bottom:0;max-width:700px;">${heroDesc}</p>
			</div>
		</header>
		<section class="tba-section">
			<div class="tba-wrap">
				<div class="tba-grid tba-grid--3" style="grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));">
					${renderCards(articles, {
    prefix: '../',
    heading: 'h2',
    headingStyle: 'font-size:17.5px;',
    footer: archive.cardFooter || 'اقرأ الدليل الكامل ←',
    excerpt: undefined,
    lazy: true,
  })}
				</div>
			</div>
		</section>
	</main>
	${renderFooter('../')}
	<script defer src="../wp-content/themes/toeflbilarabi/assets/js/main8a54.js"></script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Home page
// ---------------------------------------------------------------------------
function renderHomePage() {
  const categoryCards = home.categoryOrder
    .map(slug => categoryBySlug[slug])
    .filter(Boolean)
    .map(
      category => `<a class="tba-cat-card" href="category/${category.slug}/index.html">
		<div class="tba-cat-card__icon">${category.icon}</div>
		<h3 class="tba-cat-card__title">${category.label}</h3>
		<p class="tba-cat-card__desc">${category.homeDescription}</p>
	</a>`
    )
    .join('');
  const featured = home.featured.slugs.map(slug => articleBySlug[slug]).filter(Boolean);
  const latest = home.latest.slugs.map(slug => articleBySlug[slug]).filter(Boolean);
  const categoryLink = String(home.categorySection.linkLabel || '').replace(/\{count\}/g, articles.length);

  return `<!doctype html>
<html dir="rtl" lang="ar">
${renderHeadHome()}
<body class="home">
	<a class="tba-skip" href="#main-content">الانتقال للمحتوى الرئيسي</a>
	
	${renderHeader('')}
	
	<main id="main-content" class="tba-main">
		<!-- HERO SECTION -->
		<section class="tba-hero">
			<div class="tba-wrap tba-hero__grid">
				<div>
					<span class="tba-hero__tag">
						<span>${home.heroTagIcon}</span> ${home.heroTagText}
					</span>
					<h1 class="tba-hero__title">
						${home.heroTitleHtml}
					</h1>
					<p class="tba-hero__desc">
						${home.heroDescHtml}
					</p>
					<div class="tba-hero__actions">
						<a class="tba-btn tba-btn--primary" href="tools/index.html">ابدأ التدريب التفاعلي مجاناً ←</a>
						<a class="tba-btn tba-btn--secondary" href="category/study-plans/index.html">استكشف خطط الدراسة</a>
					</div>
					<div class="tba-hero__stats">
						${home.stats
              .map(
                stat => `<div>
							<span class="tba-hero__stat-num">${stat.num}</span>
							<span class="tba-hero__stat-lbl">${stat.label}</span>
						</div>`
              )
              .join('\n\t\t\t\t\t\t')}
					</div>
				</div>
				
				<!-- HERO QUICK START PANEL -->
				<div class="tba-hero__panel">
					<div class="tba-hero__panel-head">
						<h2 class="tba-hero__panel-title">مسارات الانطلاق السريع</h2>
						<span class="tba-chip">دليل 2026</span>
					</div>
					<div class="tba-quick-links">
						${home.quickLinks
              .map(
                link => `<a class="tba-quick-card" href="${link.href}">
							<div class="tba-quick-card__icon">${link.icon}</div>
							<div>
								<h3 class="tba-quick-card__title">${link.title}</h3>
								<p class="tba-quick-card__meta">${link.meta}</p>
							</div>
						</a>`
              )
              .join('\n\t\t\t\t\t\t')}
					</div>
				</div>
			</div>
		</section>
		
		<!-- CATEGORIES SECTION -->
		<section class="tba-section">
			<div class="tba-wrap">
				<div class="tba-section__head">
					<div>
						<span class="tba-section__subtitle">${home.categorySection.subtitle}</span>
						<h2 class="tba-section__title">${home.categorySection.title}</h2>
					</div>
					<a class="tba-section__link" href="articles/index.html">${categoryLink}</a>
				</div>
				<div class="tba-grid tba-grid--4" style="grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));">
					${categoryCards}
				</div>
			</div>
		</section>
		
		<!-- FEATURED CORE GUIDES -->
		<section class="tba-section tba-section--alt">
			<div class="tba-wrap">
				<div class="tba-section__head">
					<div>
						<span class="tba-section__subtitle">${home.featured.subtitle}</span>
						<h2 class="tba-section__title">${home.featured.title}</h2>
					</div>
				</div>
				<div class="tba-grid tba-grid--3" style="grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));">
					${renderCards(featured, {
            prefix: '',
            heading: 'h3',
            footer: home.featured.footer,
            excerpt: item => item.excerptFeatured || item.excerpt,
            lazy: false,
          })}
				</div>
			</div>
		</section>
		
		<!-- INTERACTIVE TOOLS HIGHLIGHT BANNER -->
		<section class="tba-section" style="background:linear-gradient(135deg, #172D4B 0%, #0F1D31 100%);color:#fff;padding:60px 0;">
			<div class="tba-wrap" style="display:flex;align-items:center;justify-content:space-between;gap:36px;flex-wrap:wrap;">
				<div style="max-width:620px;">
					<span style="display:inline-block;padding:5px 12px;background:rgba(22,166,161,0.25);color:#16A6A1;font-weight:800;border-radius:999px;font-size:13px;margin-bottom:12px;">${home.toolsBanner.tag}</span>
					<h2 style="font-size:32px;font-weight:900;margin:0 0 14px;color:#fff;line-height:1.3;">${home.toolsBanner.title}</h2>
					<p style="font-size:16.5px;line-height:1.8;color:#B5C5D8;margin:0;">
						${home.toolsBanner.description}
					</p>
				</div>
				<div>
					<a class="tba-btn tba-btn--primary" href="${home.toolsBanner.buttonHref}" style="font-size:16px;padding:14px 28px;">${home.toolsBanner.buttonLabel}</a>
				</div>
			</div>
		</section>
		
		<!-- LATEST ARTICLES GRID -->
		<section class="tba-section">
			<div class="tba-wrap">
				<div class="tba-section__head">
					<div>
						<span class="tba-section__subtitle">${home.latest.subtitle}</span>
						<h2 class="tba-section__title">${home.latest.title}</h2>
					</div>
					<a class="tba-section__link" href="articles/index.html">${home.latest.linkLabel}</a>
				</div>
				<div class="tba-grid tba-grid--3" style="grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));">
					${renderCards(latest, {
            prefix: '',
            heading: 'h3',
            footer: home.latest.footer,
            excerpt: item => item.excerptLatest || truncate(item.excerpt, 115),
            lazy: true,
          })}
				</div>
			</div>
		</section>
		
		<!-- AUTHOR PROFILE HIGHLIGHT -->
		<section class="tba-section tba-section--alt">
			<div class="tba-wrap tba-wrap--narrow">
				<div style="text-align:center;margin-bottom:32px;">
					<span class="tba-section__subtitle">${home.author.subtitle}</span>
					<h2 class="tba-section__title">${home.author.title}</h2>
				</div>
				${renderAuthorBox()}
			</div>
		</section>
		
		<!-- 30-MINUTE DAILY ROUTINE CALLOUT -->
		<section class="tba-section">
			<div class="tba-wrap tba-wrap--narrow">
				<div class="tba-callout" style="border-right-color:#16A6A1;background:#fff;padding:36px;box-shadow:0 6px 24px rgba(23,45,75,0.06);">
					<span class="tba-chip" style="margin-bottom:12px;">${home.callout.chip}</span>
					<h3 style="font-size:24px;font-weight:900;color:#172D4B;margin:0 0 12px;">${home.callout.title}</h3>
					<p style="font-size:16px;line-height:1.8;color:#5A6A7E;margin:0 0 20px;">
						${home.callout.text}
					</p>
					<a class="tba-btn tba-btn--primary" href="${home.callout.buttonHref}">${home.callout.buttonLabel}</a>
				</div>
			</div>
		</section>
	</main>
	
	${renderFooter('')}
	
	<script defer src="wp-content/themes/toeflbilarabi/assets/js/main8a54.js"></script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Sitemap
// ---------------------------------------------------------------------------
function renderSitemap() {
  const entries = [];
  const add = (loc, lastmod, priority) => entries.push({ loc, lastmod, priority });
  add(`${site.url}/`, site.sitemapLastmod, '1.0');
  add(`${site.url}/articles/`, site.sitemapLastmod, '0.9');
  add(`${site.url}/tools/`, site.sitemapLastmod, '0.9');
  for (const page of pages) add(`${site.url}/${page.slug}/`, site.sitemapLastmod, '0.9');
  // Preserve the original sitemap order: about, contact, editorial-policy, disclaimer, privacy-policy, terms.
  const preferred = ['about', 'contact', 'editorial-policy', 'disclaimer', 'privacy-policy', 'terms'];
  const pageEntries = entries.splice(3);
  pageEntries.sort((a, b) => preferred.indexOf(a.loc.split('/').filter(Boolean).pop()) - preferred.indexOf(b.loc.split('/').filter(Boolean).pop()));
  entries.push(...pageEntries);
  for (const category of categories) add(`${site.url}/category/${category.slug}/`, site.sitemapLastmod, '0.8');
  for (const article of articles) add(`${site.url}/${article.slug}/`, String(article.dateModified || site.sitemapLastmod).slice(0, 10), '0.9');
  // The original export uses CRLF with no trailing newline; match it exactly.
  const rows = entries
    .map(
      entry => `  <url>
    <loc>${entry.loc}</loc>
    <lastmod>${entry.lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows}
</urlset>`.replace(/\n/g, '\r\n');
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// Copy verbatim assets, legacy tool pages, redirect stubs and 404.
if (fs.existsSync(STATIC)) {
  for (const entry of fs.readdirSync(STATIC)) {
    fs.cpSync(path.join(STATIC, entry), path.join(DIST, entry), { recursive: true });
  }
}

writeFile('index.html', renderHomePage());
writeFile('articles/index.html', renderArchivePage());
writeFile('tools/index.html', renderPage({ ...toolsIndex.data, body: toolsIndex.body }, {
  toolsCss: toolsIndex.data.toolsCss,
  extraScripts: toolsIndex.data.extraScripts || [],
}));
for (const page of pages) writeFile(`${page.slug}/index.html`, renderPage(page));
for (const category of categories) writeFile(`category/${category.slug}/index.html`, renderCategoryPage(category));
for (const article of articles) writeFile(`${article.slug}/index.html`, renderArticlePage(article));
writeFile('sitemap.xml', renderSitemap());

console.log(`Built ${articles.length} articles, ${pages.length} pages, ${categories.length} categories, homepage, archive and tools index into dist/.`);
