import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const ORIGIN = 'https://blastline.sighton.ca/';

const jsonLd = () => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .map(match => JSON.parse(match[1]));

test('the page has one brand-first title, a search-length description and a canonical URL', () => {
  const titles = [...html.matchAll(/<title>([^<]+)<\/title>/g)];
  assert.equal(titles.length, 1);
  assert.match(titles[0][1], /^Blastline/);
  assert.ok(titles[0][1].length <= 60, 'title fits a results page');
  const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(description.length >= 70 && description.length <= 160, `description is ${description.length} chars`);
  assert.match(html, new RegExp(`<link rel="canonical" href="${ORIGIN}" />`));
});

test('Open Graph and Twitter cards point at the absolute share image', () => {
  for (const property of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type', 'og:site_name', 'og:locale']) {
    assert.match(html, new RegExp(`property="${property}"`), property);
  }
  assert.match(html, /property="og:image" content="https:\/\/blastline\.sighton\.ca\/assets\/seo\/share-card\.png"/);
  assert.ok(fs.existsSync(new URL('../assets/seo/share-card.png', import.meta.url)));
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
});

test('structured data names the site and the game for search results', () => {
  const blocks = jsonLd();
  const site = blocks.find(block => block['@type'] === 'WebSite');
  const game = blocks.find(block => block['@type'] === 'VideoGame');
  assert.ok(site, 'WebSite block gives Google the site name');
  assert.equal(site.name, 'Blastline');
  assert.equal(site.url, ORIGIN);
  assert.ok(game, 'VideoGame block');
  assert.equal(game.url, ORIGIN);
  assert.equal(game.offers.price, '0');
});

test('the page heading names the game and an apple touch icon exists', () => {
  assert.match(html, /<h1 class="sr-only">Blastline: Endless Bridge Defense Game<\/h1>/);
  assert.match(html, /<link rel="apple-touch-icon" href="assets\/seo\/apple-touch-icon\.png" \/>/);
  assert.ok(fs.existsSync(new URL('../assets/seo/apple-touch-icon.png', import.meta.url)));
});

test('robots.txt and the sitemap agree on the canonical origin', () => {
  const robots = read('robots.txt');
  const sitemap = read('sitemap.xml');
  assert.match(robots, /^User-agent: \*$/m);
  assert.doesNotMatch(robots, /^Disallow: \/$/m);
  assert.match(robots, new RegExp(`^Sitemap: ${ORIGIN}sitemap\\.xml$`, 'm'));
  assert.match(sitemap, new RegExp(`<loc>${ORIGIN}</loc>`));
  const lastmod = sitemap.match(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/)[1];
  assert.ok(lastmod >= '2026-12-19', `sitemap lastmod ${lastmod} reflects this release`);
});
