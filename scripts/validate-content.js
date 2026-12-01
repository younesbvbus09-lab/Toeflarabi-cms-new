#!/usr/bin/env node
/**
 * Validates CMS-managed content before a build.
 *
 * Checks required fields, unique slugs, category and related-article
 * references, TOC anchors, homepage slug lists and image paths.
 *
 * Usage: node scripts/validate-content.js
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const ROOT = path.resolve(__dirname, '..');
const CONTENT = path.join(ROOT, 'src', 'content');
const STATIC = path.join(ROOT, 'src', 'static');

const errors = [];
const warnings = [];

function readYaml(file) {
  return yaml.load(fs.readFileSync(file, 'utf8'));
}

function readMarkdown(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: raw };
  return { data: yaml.load(match[1]) || {}, body: match[2] || '' };
}

function loadCollection(dir) {
  return fs
    .readdirSync(dir)
    .filter(name => name.endsWith('.md'))
    .map(name => {
      const { data, body } = readMarkdown(path.join(dir, name));
      return { ...data, body, file: path.join(dir, name) };
    });
}

function requireField(item, field, label) {
  if (item[field] === undefined || item[field] === null || String(item[field]).trim() === '') {
    errors.push(`${label}: missing "${field}"`);
  }
}

function checkSlug(item, label) {
  requireField(item, 'slug', label);
  if (item.slug && !/^[a-z0-9-]+$/.test(item.slug)) {
    errors.push(`${label}: slug "${item.slug}" must use lowercase letters, numbers and hyphens`);
  }
}

function checkImage(item, label) {
  if (!item.image) return;
  const relative = String(item.image).replace(/^\//, '');
  if (/^https?:\/\//.test(item.image)) return;
  if (!fs.existsSync(path.join(STATIC, relative))) {
    errors.push(`${label}: image not found: ${item.image}`);
  }
}

const site = readYaml(path.join(CONTENT, 'site.yml'));
const home = readYaml(path.join(CONTENT, 'home.yml'));
const archive = readYaml(path.join(CONTENT, 'archive.yml'));
const categories = readYaml(path.join(CONTENT, 'categories.yml'));
const categorySlugs = new Set(categories.map(category => category.slug));

for (const field of ['name', 'url', 'author', 'defaultImage']) {
  requireField(site, field, 'site.yml');
}

for (const field of ['seoTitle', 'description', 'heroTitleHtml', 'heroDescHtml']) {
  requireField(home, field, 'home.yml');
}
if (!Array.isArray(home.featured?.slugs) || !home.featured.slugs.length) {
  errors.push('home.yml: featured.slugs must be a non-empty list');
}
if (!Array.isArray(home.latest?.slugs) || !home.latest.slugs.length) {
  errors.push('home.yml: latest.slugs must be a non-empty list');
}
if (!Array.isArray(home.categoryOrder) || !home.categoryOrder.length) {
  errors.push('home.yml: categoryOrder must be a non-empty list');
}

for (const field of ['seoTitle', 'description', 'heroTitle', 'heroDescTemplate']) {
  requireField(archive, field, 'archive.yml');
}

const articles = loadCollection(path.join(CONTENT, 'articles'));
const pages = loadCollection(path.join(CONTENT, 'pages'));
const toolsIndex = readMarkdown(path.join(CONTENT, 'tools-index.md'));
const articleSlugs = new Set();

for (const article of articles) {
  const label = `articles/${path.basename(article.file)}`;
  for (const field of ['title', 'seoTitle', 'description', 'excerpt', 'category', 'readingTime', 'datePublished', 'dateModified', 'image', 'body']) {
    requireField(article, field, label);
  }
  checkSlug(article, label);
  checkImage(article, label);

  if (article.slug) {
    if (articleSlugs.has(article.slug)) errors.push(`${label}: duplicate slug "${article.slug}"`);
    articleSlugs.add(article.slug);
  }

  if (article.category && !categorySlugs.has(article.category)) {
    errors.push(`${label}: unknown category "${article.category}"`);
  }

  if (!Array.isArray(article.toc) || !article.toc.length) {
    warnings.push(`${label}: no table-of-contents entries`);
  } else {
    for (const item of article.toc) {
      if (!item.id || !item.label) errors.push(`${label}: each toc entry needs id and label`);
      else if (!new RegExp(`id=["']${item.id}["']`).test(article.body)) {
        warnings.push(`${label}: toc id "${item.id}" not found in body (pre-existing legacy anchor)`);
      }
    }
  }

  if (Array.isArray(article.related)) {
    for (const slug of article.related) {
      if (slug === article.slug) errors.push(`${label}: related list includes itself`);
      else if (!fs.existsSync(path.join(CONTENT, 'articles', `${slug}.md`))) {
        errors.push(`${label}: related article not found: ${slug}`);
      }
    }
  }
}

for (const page of pages) {
  const label = `pages/${path.basename(page.file)}`;
  for (const field of ['title', 'seoTitle', 'description', 'breadcrumb', 'heroDesc', 'image', 'body']) {
    requireField(page, field, label);
  }
  checkSlug(page, label);
  checkImage(page, label);
}

requireField(toolsIndex.data, 'title', 'tools-index.md');
requireField(toolsIndex.data, 'seoTitle', 'tools-index.md');
requireField(toolsIndex.data, 'description', 'tools-index.md');
requireField(toolsIndex.data, 'breadcrumb', 'tools-index.md');
requireField(toolsIndex.data, 'heroDesc', 'tools-index.md');
requireField(toolsIndex.data, 'image', 'tools-index.md');
checkImage(toolsIndex.data, 'tools-index.md');
if (!toolsIndex.body.trim()) errors.push('tools-index.md: body is empty');

for (const slug of [...home.featured.slugs, ...home.latest.slugs]) {
  if (!articleSlugs.has(slug)) errors.push(`home.yml: article not found: ${slug}`);
}
for (const slug of home.categoryOrder) {
  if (!categorySlugs.has(slug)) errors.push(`home.yml: category not found: ${slug}`);
}

for (const warning of warnings) console.warn(`warning: ${warning}`);
for (const error of errors) console.error(`error: ${error}`);

if (errors.length) {
  console.error(`\nContent validation failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log(
  `Content OK: ${articles.length} articles, ${pages.length} pages, ${categories.length} categories. ` +
    `${warnings.length} warning(s).`
);
