// The datasets the find-startups pipeline publishes, downloaded for the build.
//
// The app reads them from CloudFront at runtime (src/dataUrl.ts). The build needs them
// too: scripts/seo-assets.js writes a static page per role, the sitemap and
// recent-jobs.csv from the same rows. So before it runs, this downloads them into
// .datasets/ (gitignored) - one snapshot per build, so every page agrees with the others.
//
//   node scripts/datasets.js        (runs as part of `npm run build` / `build:pages`)
//
// A failed download fails the build. Carrying on would deploy a site with no role
// pages and an empty sitemap, which is worse than not deploying. So does a jobs.csv whose
// header - or the manifest's "columns" - differs from the board's own list
// (src/jobColumns.json): the pipeline changed its contract, and the board must move with it.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATASETS_DIR = path.join(ROOT, '.datasets');

/** The files the build reads, by their name under the published prefix. */
const DATASETS = ['jobs.csv', 'companies.csv'];

/** The jobs.csv columns the board reads - the same list src/jobs.ts imports. */
const COLUMNS = require('../src/jobColumns.json');

/** The column names on a CSV's first line. Names never contain commas or quotes. */
function headerOf(csv) {
  const line = csv.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0];
  return line.split(',').map((name) => name.trim().replace(/^"(.*)"$/, '$1'));
}

/** Why `found` is not the board's column list, or '' when it is. */
function columnMismatch(found, expected = COLUMNS) {
  if (!Array.isArray(found)) return 'no column list';
  const missing = expected.filter((c) => !found.includes(c));
  const extra = found.filter((c) => !expected.includes(c));
  if (missing.length || extra.length) {
    return [
      missing.length && `missing ${missing.join(', ')}`,
      extra.length && `unexpected ${extra.join(', ')}`,
    ]
      .filter(Boolean)
      .join('; ');
  }
  return found.join(',') === expected.join(',') ? '' : 'the same columns in a different order';
}

/** Fails the build when the published data's columns are not the board's. */
function checkColumns(jobsCsv, manifest) {
  const problems = [
    ['jobs.csv header', columnMismatch(headerOf(jobsCsv))],
    ['manifest.json "columns"', columnMismatch(manifest && manifest.columns)],
  ].filter(([, why]) => why);
  if (problems.length) {
    throw new Error(
      `the published datasets don't match src/jobColumns.json - ` +
        problems.map(([what, why]) => `${what}: ${why}`).join(' / ') +
        ". Update the board to the pipeline's columns (find-startups schemas.py) first."
    );
  }
}

/** REACT_APP_DATA_BASE_URL from the environment, else from .env - the value the app is built with. */
function dataBaseUrl() {
  if (!process.env.REACT_APP_DATA_BASE_URL && fs.existsSync(path.join(ROOT, '.env'))) {
    process.loadEnvFile(path.join(ROOT, '.env'));
  }
  const base = (process.env.REACT_APP_DATA_BASE_URL || '').replace(/\/+$/, '');
  if (!/^https?:\/\//.test(base)) {
    throw new Error(
      'REACT_APP_DATA_BASE_URL is not set to a URL - set it in .env to the find-startups ' +
        '`datasets_base_url` Terraform output'
    );
  }
  return base;
}

const datasetPath = (name) => path.join(DATASETS_DIR, name);

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not download ${url} (${res.status})`);
  return res.text();
}

async function downloadDatasets() {
  const base = dataBaseUrl();
  const bodies = {};
  for (const name of DATASETS) bodies[name] = await download(`${base}/${name}`);
  const manifest = JSON.parse(await download(`${base}/manifest.json`));
  // Checked before anything is written, so a mismatched snapshot never reaches the build.
  checkColumns(bodies['jobs.csv'], manifest);

  fs.mkdirSync(DATASETS_DIR, { recursive: true });
  for (const name of DATASETS) {
    fs.writeFileSync(datasetPath(name), bodies[name]);
    console.log(
      `datasets: ${base}/${name} -> .datasets/${name} (${bodies[name].length.toLocaleString()} bytes)`
    );
  }
}

module.exports = {
  DATASETS,
  COLUMNS,
  datasetPath,
  dataBaseUrl,
  headerOf,
  columnMismatch,
  checkColumns,
};

if (require.main === module) {
  downloadDatasets().catch((err) => {
    console.error(`datasets: ${err.message}`);
    process.exit(1);
  });
}
