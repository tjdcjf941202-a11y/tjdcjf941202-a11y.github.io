import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = JSON.parse(await readFile(path.join(root, "data/site.json"), "utf8"));
const menu = JSON.parse(await readFile(path.join(root, "data/menu.json"), "utf8"));
const images = JSON.parse(await readFile(path.join(root, "data/images.json"), "utf8"));
const ko = await readFile(path.join(root, "index.html"), "utf8");
const en = await readFile(path.join(root, "en/index.html"), "utf8");
const robots = await readFile(path.join(root, "robots.txt"), "utf8");
const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
const llms = await readFile(path.join(root, "llms.txt"), "utf8");
const origin = site.siteUrl.replace(/\/+$/, "");
const errors = [];

function fail(message) {
  errors.push(message);
}

function ld(html) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!match) {
    fail("Missing JSON-LD");
    return null;
  }
  try {
    return JSON.parse(match[1]);
  } catch (error) {
    fail(`JSON-LD parse error: ${error.message}`);
    return null;
  }
}

function textOf(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");
}

function grouped(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

for (const [name, html, lang] of [
  ["ko", ko, "ko"],
  ["en", en, "en"],
]) {
  if (!html.includes(`<html lang="${lang}">`)) fail(`${name} lang`);
  if (!html.includes('rel="canonical"')) fail(`${name} canonical`);
  for (const code of ["ko", "en", "x-default"]) {
    if (!html.includes(`hreflang="${code}"`)) fail(`${name} hreflang ${code}`);
  }
  if (!html.includes('property="og:image"')) fail(`${name} og:image`);
  if (!html.includes("/images/01_storefront.webp")) fail(`${name} storefront og`);
  if (!html.includes('name="twitter:card"')) fail(`${name} twitter`);
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  if (!title) fail(`${name} title`);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
  if (!desc || desc.length < 40) fail(`${name} description`);
  if (lang === "ko" && !html.includes(site.conceptKo)) fail("concept");
  if (lang === "en" && !html.includes("Charcoal-grill Korean barbecue, prepared as a full table.")) fail("en concept");
  const visible = textOf(html);
  if (!visible.includes(site.nameKo)) fail(`${name} visible Korean name`);
  if (!visible.includes(site.nameEn)) fail(`${name} visible English name`);
  if (!visible.includes(site.address.fullKo)) fail(`${name} visible Korean address`);
  if (!visible.includes(site.address.fullEn)) fail(`${name} visible English address`);
  if (!visible.includes(site.phones.primary.display)) fail(`${name} primary phone`);
  if (!visible.includes(site.phones.secondary.display)) fail(`${name} secondary phone`);
  if (!html.includes(`tel:${site.phones.primary.tel}`)) fail(`${name} tel`);
  for (const key of ["opens", "closes", "breakStart", "breakEnd", "lastOrder"]) {
    if (!visible.includes(site.hours[key])) fail(`${name} hours ${key}`);
  }
  for (const section of menu.sections) {
    for (const item of section.items) {
      const itemName = item[lang === "ko" ? "name_ko" : "name_en"];
      const itemDesc = item[lang === "ko" ? "desc_ko" : "desc_en"];
      if (!visible.includes(itemName)) fail(`${name} missing item ${item.id}`);
      if (!visible.includes(itemDesc)) fail(`${name} missing desc ${item.id}`);
      if (item.price_krw === 0) {
        const label = lang === "ko" ? item.price_label_ko : item.price_label_en;
        if (!visible.includes(label)) fail(`${name} free label`);
      } else if (!visible.includes(grouped(item.price_krw))) {
        fail(`${name} price ${item.price_krw}`);
      }
      if (item.weight_g != null && !visible.includes(`${item.weight_g}g`)) fail(`${name} weight ${item.id}`);
    }
  }
  const data = ld(html);
  if (!data) continue;
  const graph = data["@graph"];
  if (!Array.isArray(graph)) fail(`${name} graph`);
  const restaurant = graph.find((node) => node["@type"] === "Restaurant");
  const faq = graph.find((node) => node["@type"] === "FAQPage");
  const menuLd = graph.find((node) => node["@type"] === "Menu");
  if (!restaurant || !faq || !menuLd) fail(`${name} missing schema type`);
  if (restaurant.name !== site.nameKo) fail(`${name} schema name`);
  if (restaurant.telephone !== site.phones.primary.display) fail(`${name} schema phone`);
  if (restaurant.address.streetAddress !== site.address.streetAddress) fail(`${name} street`);
  if (restaurant.address.postalCode !== site.address.postalCode) fail(`${name} postal`);
  if (restaurant.address.addressCountry !== "KR") fail(`${name} country`);
  if (restaurant.geo.latitude !== site.geo.latitude || restaurant.geo.longitude !== site.geo.longitude) {
    fail(`${name} geo`);
  }
  const specs = restaurant.openingHoursSpecification;
  if (specs.length !== 2) fail(`${name} hours specs`);
  if (specs[0].opens !== site.hours.opens || specs[0].closes !== site.hours.breakStart) fail(`${name} morning hours`);
  if (specs[1].opens !== site.hours.breakEnd || specs[1].closes !== site.hours.closes) fail(`${name} evening hours`);
  if (!specs[0].dayOfWeek.includes("https://schema.org/Sunday")) fail(`${name} days`);
  const landline = restaurant.additionalProperty.find((entry) => entry.name === "landlineTelephone");
  if (!landline || landline.value !== site.phones.secondary.display) fail(`${name} landline property`);
  const last = restaurant.additionalProperty.find((entry) => entry.name === "lastOrder");
  if (!last || last.value !== site.hours.lastOrder) fail(`${name} last order`);
  if (restaurant.sameAs.some((url) => /instagram/i.test(url))) fail(`${name} instagram in schema`);
  if (restaurant.slogan !== site.conceptKo) fail(`${name} slogan`);
  if (!Array.isArray(restaurant.image) || restaurant.image.length !== 10 || restaurant.image.some((url) => url.includes("undefined"))) {
    fail(`${name} schema images`);
  }
  const items = menuLd.hasMenuSection.flatMap((section) => section.hasMenuItem);
  const expected = menu.sections.flatMap((section) => section.items);
  if (items.length !== expected.length) fail(`${name} menu count ${items.length}`);
  for (const item of expected) {
    const name = item[lang === "ko" ? "name_ko" : "name_en"];
    const found = items.find((entry) => entry.name === name);
    if (!found) fail(`${name} schema item ${item.id}`);
    else if (found.offers.price !== String(item.price_krw)) fail(`${name} schema price ${item.id}`);
    else if (!found.description.includes(item[lang === "ko" ? "desc_ko" : "desc_en"])) fail(`${name} schema desc ${item.id}`);
  }
  if (faq.mainEntity.length !== 8) fail(`${name} faq count`);
  for (const question of faq.mainEntity) {
    if (!question.name || !question.acceptedAnswer?.text) fail(`${name} faq shape`);
    if (!visible.includes(question.name) || !visible.includes(question.acceptedAnswer.text)) {
      fail(`${name} faq not visible: ${question.name}`);
    }
  }
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const dupes = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (dupes.length) fail(`${name} duplicate ids ${dupes.join(",")}`);
  for (const href of [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1])) {
    if (!ids.includes(href)) fail(`${name} missing anchor #${href}`);
  }
  const imgs = [...html.matchAll(/<img\b([^>]*)>/g)];
  if (imgs.length !== 10) fail(`${name} image count ${imgs.length}`);
  let lazy = 0;
  for (const [, attrs] of imgs) {
    if (!/alt="[^"]+"/.test(attrs)) fail(`${name} img alt`);
    if (!/width="\d+"/.test(attrs) || !/height="\d+"/.test(attrs)) fail(`${name} img size`);
    if (/loading="lazy"/.test(attrs)) lazy += 1;
    else if (!/fetchpriority="high"/.test(attrs)) fail(`${name} hero priority`);
  }
  if (lazy !== 9) fail(`${name} lazy count ${lazy}`);
}

if (ko.match(/<title>([^<]*)<\/title>/)[1] === en.match(/<title>([^<]*)<\/title>/)[1]) fail("titles not unique");
if (
  ko.match(/<meta name="description" content="([^"]*)"/)[1] ===
  en.match(/<meta name="description" content="([^"]*)"/)[1]
) {
  fail("descriptions not unique");
}

for (const agent of ["GPTBot", "Google-Extended", "PerplexityBot", "ClaudeBot", "OAI-SearchBot"]) {
  if (!robots.includes(`User-agent: ${agent}`) || !robots.includes("Allow: /")) fail(`robots ${agent}`);
}
if (!robots.includes(`${origin}/sitemap.xml`)) fail("robots sitemap");
if (!sitemap.includes(`${origin}/`) || !sitemap.includes(`${origin}/en/`)) fail("sitemap urls");
if (!sitemap.includes('hreflang="x-default"')) fail("sitemap hreflang");
for (const fact of [site.nameKo, site.address.fullKo, site.phones.primary.display, site.phones.secondary.display, "72"]) {
  if (!llms.includes(fact)) fail(`llms missing ${fact}`);
}
if (/instagram\.com|suchhyanggibonga/i.test(`${llms}\n${ko}\n${en}`)) fail("instagram account leaked");

for (const image of Object.values(images).filter((entry) => entry && entry.file)) {
  try {
    await readFile(path.join(root, "images", image.file));
  } catch {
    fail(`missing image ${image.file}`);
  }
}

const fullKo = `${site.address.addressRegion} ${site.address.addressLocality} ${site.address.streetAddress}`;
if (fullKo !== site.address.fullKo) fail(`address parts do not compose the published address:\n${fullKo}`);

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("Local checks passed.");
