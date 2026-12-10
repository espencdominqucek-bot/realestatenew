import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const TARGET_COUNTRIES = new Set([
  'US','AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE',
  'IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE'
]);
const MIN_POPULATION = 5000;
const OUTPUT = path.resolve('data/cities-us-eu.json');

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'estate-reach-geonames-'));
try {
  const zipPath = path.join(tempDir, 'cities5000.zip');
  const response = await fetch('https://download.geonames.org/export/dump/cities5000.zip');
  if (!response.ok) throw new Error(`GeoNames download failed: HTTP ${response.status}`);
  await fs.writeFile(zipPath, Buffer.from(await response.arrayBuffer()));
  execFileSync('unzip', ['-q', zipPath, 'cities5000.txt', '-d', tempDir]);

  const text = await fs.readFile(path.join(tempDir, 'cities5000.txt'), 'utf8');
  const cities = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const col = line.split('\t');
    const country = col[8];
    const population = Number(col[14]) || 0;
    if (!TARGET_COUNTRIES.has(country) || population < MIN_POPULATION) continue;
    cities.push({
      name: col[1], country_code: country, state_code: country === 'US' ? col[10] : '',
      admin1: col[10] || '', population
    });
  }

  cities.sort((a, b) => a.country_code.localeCompare(b.country_code) ||
    (a.state_code || a.admin1).localeCompare(b.state_code || b.admin1) ||
    b.population - a.population || a.name.localeCompare(b.name));
  await fs.mkdir(path.dirname(OUTPUT), { recursive: true });
  await fs.writeFile(OUTPUT, `${JSON.stringify(cities, null, 2)}\n`);
  console.log(`Wrote all ${cities.length} GeoNames cities with population >= ${MIN_POPULATION} in the US and EU to ${OUTPUT}`);
} finally {
  await fs.rm(tempDir, { recursive: true, force: true });
}
