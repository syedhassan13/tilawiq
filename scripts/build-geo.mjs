// Builds public/geo/*.json (country list + one city file per country) from the GeoNames dumps.
//   node scripts/build-geo.mjs <dir containing cities15000.txt, countryInfo.txt, admin1CodesASCII.txt>
// GeoNames data is CC BY 4.0 (https://www.geonames.org). Cities with population >= 15,000.
import fs from "node:fs";
import path from "node:path";

const src = process.argv[2];
if (!src) throw new Error("usage: node scripts/build-geo.mjs <geonames-dir>");
const out = path.join(import.meta.dirname, "..", "public", "geo");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const lines = (f) => fs.readFileSync(path.join(src, f), "utf8").split("\n").filter((l) => l && !l.startsWith("#"));

const countries = {};
for (const l of lines("countryInfo.txt")) {
  const p = l.split("\t");
  countries[p[0]] = p[4];
}
const admin = {};
for (const l of lines("admin1CodesASCII.txt")) {
  const p = l.split("\t");
  admin[p[0]] = p[1];
}

const byCountry = {};
for (const l of lines("cities15000.txt")) {
  const p = l.split("\t");
  const cc = p[8];
  (byCountry[cc] ??= []).push({ name: p[1], admin: admin[`${cc}.${p[10]}`] ?? "", lat: +p[4], lng: +p[5], pop: +p[14], tz: p[17] });
}

const list = [];
for (const [cc, cities] of Object.entries(byCountry)) {
  cities.sort((a, b) => b.pop - a.pop);
  const tzs = [...new Set(cities.map((c) => c.tz))];
  const rows = cities.map((c) => [c.name, c.admin === c.name ? "" : c.admin, +c.lat.toFixed(4), +c.lng.toFixed(4), tzs.indexOf(c.tz)]);
  fs.writeFileSync(path.join(out, `${cc}.json`), JSON.stringify({ tz: tzs, c: rows }));
  list.push({ c: cc, n: countries[cc] ?? cc, k: cities.length });
}
list.sort((a, b) => a.n.localeCompare(b.n));
fs.writeFileSync(path.join(out, "countries.json"), JSON.stringify(list));
console.log(`${list.length} countries, ${Object.values(byCountry).reduce((s, c) => s + c.length, 0)} cities`);
