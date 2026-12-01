#!/usr/bin/env node
/**
 * Parity verifier: compares the generated dist/ against the untouched original
 * HTML export. It checks SEO metadata, visible text, links, images, headings,
 * JSON-LD, sitemap, redirects and robots.txt.
 *
 * Usage: node scripts/verify-parity.js [path-to-original-root]
 */
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const originalRoot = path.resolve(
  process.argv[2] || path.join(projectRoot, '..', 'original-source', 'toeflarabi-website-main')
);
const distRoot = path.join(projectRoot, 'dist');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'wp-content') continue;
      walk(full, out);
    } else if (entry.name.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}

function decode(value) {
  return String(value || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function text(html) {
  return decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function attr(tag, name) {
  if (!tag) return null;
  const match = tag.match(new RegExp(`${name}="([^"]*)"`));
  return match ? decode(match[1]) : null;
}

function meta(html, key) {
  const tag =
    html.match(new RegExp(`<meta[^>]+(?:name|property)="${key}"[^>]*>`)) ||
    html.match(new RegExp(`<meta[^>]+content="[^"]*"[^>]+(?:name|property)="${key}"[^>]*>`));
  return tag ? attr(tag[0], 'content') : null;
}

function canonical(html) {
  const tag = html.match(/<link[^>]+rel="canonical"[^>]*>/);
  return tag ? attr(tag[0], 'href') : null;
}

function bodyClass(html) {
  const match = html.match(/<body class="([^"]*)"/);
  return match ? match[1] : '';
}

function headings(html) {
  const list = [];
  for (const match of html.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)) {
    list.push(`h${match[1]}:${text(match[2])}`);
  }
  return list;
}

function links(html) {
  return [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map(m => decode(m[1]));
}

function images(html) {
  return [...html.matchAll(/<img\b[^>]*\bsrc="([^"]*)"/g)].map(m => decode(m[1]));
}

function jsonld(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  return blocks.map(block => {
    try {
      return JSON.parse(block[1]);
    } catch (error) {
      return { parseError: error.message };
    }
  });
}

function compareArrays(label, a, b, problems) {
  if (a.length !== b.length) {
    problems.push(`${label}: length ${a.length} != ${b.length}`);
  }
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    if (a[i] !== b[i]) {
      problems.push(`${label}[${i}]: ${JSON.stringify(a[i])} != ${JSON.stringify(b[i])}`);
      if (problems.length > 30) return;
    }
  }
}

function comparePage(relative, problems) {
  const originalFile = path.join(originalRoot, relative);
  const generatedFile = path.join(distRoot, relative);
  if (!fs.existsSync(generatedFile)) {
    problems.push(`missing generated file: ${relative}`);
    return;
  }
  const original = fs.readFileSync(originalFile, 'utf8');
  const generated = fs.readFileSync(generatedFile, 'utf8');

  const fields = [
    ['title', text((original.match(/<title>([\s\S]*?)<\/title>/) || [])[1]), text((generated.match(/<title>([\s\S]*?)<\/title>/) || [])[1])],
    ['description', meta(original, 'description'), meta(generated, 'description')],
    ['canonical', canonical(original), canonical(generated)],
    ['og:title', meta(original, 'og:title'), meta(generated, 'og:title')],
    ['og:description', meta(original, 'og:description'), meta(generated, 'og:description')],
    ['og:url', meta(original, 'og:url'), meta(generated, 'og:url')],
    ['og:image', meta(original, 'og:image'), meta(generated, 'og:image')],
    ['twitter:title', meta(original, 'twitter:title'), meta(generated, 'twitter:title')],
    ['twitter:description', meta(original, 'twitter:description'), meta(generated, 'twitter:description')],
    ['twitter:image', meta(original, 'twitter:image'), meta(generated, 'twitter:image')],
    ['bodyClass', bodyClass(original), bodyClass(generated)],
  ];
  for (const [label, a, b] of fields) {
    if (a !== b) problems.push(`${label}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
  }

  const originalText = text(original);
  const generatedText = text(generated);
  if (originalText !== generatedText) {
    let index = 0;
    while (index < originalText.length && originalText[index] === generatedText[index]) index += 1;
    problems.push(
      `visible text differs at ${index}: original=${JSON.stringify(originalText.slice(Math.max(0, index - 80), index + 160))} generated=${JSON.stringify(generatedText.slice(Math.max(0, index - 80), index + 160))}`
    );
  }

  compareArrays('links', links(original), links(generated), problems);
  compareArrays('images', images(original), images(generated), problems);
  compareArrays('headings', headings(original), headings(generated), problems);

  const originalJson = jsonld(original);
  const generatedJson = jsonld(generated);
  if (originalJson.length !== generatedJson.length) {
    problems.push(`jsonld blocks: ${originalJson.length} != ${generatedJson.length}`);
  } else {
    for (let i = 0; i < originalJson.length; i += 1) {
      if (JSON.stringify(originalJson[i]) !== JSON.stringify(generatedJson[i])) {
        problems.push(`jsonld[${i}] differs`);
      }
    }
  }
}

const originalFiles = walk(originalRoot);
const results = [];
for (const file of originalFiles) {
  const relative = path.relative(originalRoot, file).replace(/\\/g, '/');
  const problems = [];
  comparePage(relative, problems);
  results.push({ relative, problems });
}

// Text assets that must stay byte-identical.
for (const asset of ['robots.txt', '_redirects', 'sitemap.xml']) {
  const original = fs.readFileSync(path.join(originalRoot, asset));
  const generated = fs.readFileSync(path.join(distRoot, asset));
  if (!original.equals(generated)) results.push({ relative: asset, problems: ['file differs'] });
}

// Sitemap: compare URL list, lastmod and priority values.
function sitemapEntries(file) {
  const xml = fs.readFileSync(file, 'utf8');
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(match => ({
    loc: (match[1].match(/<loc>([\s\S]*?)<\/loc>/) || [])[1],
    lastmod: (match[1].match(/<lastmod>([\s\S]*?)<\/lastmod>/) || [])[1],
    changefreq: (match[1].match(/<changefreq>([\s\S]*?)<\/changefreq>/) || [])[1],
    priority: (match[1].match(/<priority>([\s\S]*?)<\/priority>/) || [])[1],
  }));
}
const originalSitemap = sitemapEntries(path.join(originalRoot, 'sitemap.xml'));
const generatedSitemap = sitemapEntries(path.join(distRoot, 'sitemap.xml'));
if (JSON.stringify(originalSitemap) !== JSON.stringify(generatedSitemap)) {
  results.push({ relative: 'sitemap.xml', problems: ['sitemap entries differ'] });
}

const failures = results.filter(result => result.problems.length);

// Verbatim assets and legacy tool pages must be byte-identical.
function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}
function compareTree(relativeDir, skip = []) {
  const sourceDir = path.join(originalRoot, relativeDir);
  if (!fs.existsSync(sourceDir)) return;
  for (const file of walkFiles(sourceDir)) {
    const relative = path.relative(originalRoot, file).replace(/\\/g, '/');
    if (skip.includes(relative)) continue;
    const generated = path.join(distRoot, relative);
    if (!fs.existsSync(generated)) {
      failures.push({ relative, problems: ['missing copied asset'] });
      continue;
    }
    const a = fs.readFileSync(file);
    const b = fs.readFileSync(generated);
    if (!a.equals(b)) failures.push({ relative, problems: ['copied asset differs'] });
  }
}
compareTree('wp-content');
compareTree('tools', ['tools/index.html']);

for (const result of failures) {
  console.log(`\n${result.relative}`);
  for (const problem of result.problems) console.log(`  - ${problem}`);
}
console.log(`\nChecked ${originalFiles.length} HTML files. ${failures.length} file(s) with differences.`);
process.exitCode = failures.length ? 1 : 0;
