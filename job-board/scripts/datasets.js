// The datasets the find-startups pipeline publishes, bundled with the site in public/data/.
//
// find-startups' refresh.sh writes them there (jobs.csv, companies.csv, the occupation and
// OSCA indexes, the invitation round and manifest.json), and they are committed with the
// site. The app fetches them from /data/ at runtime (src/dataUrl.ts); the build reads them
// too: scripts/seo-assets.js writes a static page per role, the sitemap and
// recent-jobs.csv from the same rows.
//
//   node scripts/datasets.js        (runs before `npm run build` / `build:pages`)
//
// It fails the build when jobs.csv is missing, or when its header - or the manifest's
// "columns" - differs from the board's own list (src/jobColumns.json): the pipeline changed
// its contract, and the board must move with it. Deploying would otherwise show a board
// with blank or shifted columns.
//
// It also fails when any published CSV names the source the listings were crawled from: the
// repository is public, and the pipeline blanks such cells before publishing, so a hit
// means something slipped past it.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATASETS_DIR = path.join(ROOT, 'public', 'data');

/** The files the build reads, by their name in public/data/. */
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

const datasetPath = (name) => path.join(DATASETS_DIR, name);

/** Text that must never be published: the listings' source, by name or by link. */
const SOURCE_MENTION = /dealroom/i;

/** Fails the build when a dataset mentions the listings' source. */
function checkNoSourceMentions(name, csv) {
  const line = csv.split(/\r?\n/).findIndex((text) => SOURCE_MENTION.test(text));
  if (line !== -1) {
    throw new Error(
      `${name} line ${line + 1} names the listings' source - it must not be published. ` +
        "Rerun find-startups' publish step, which removes it."
    );
  }
}

/** Fails when the bundled datasets are missing or don't match the board's columns. */
function checkDatasets() {
  const missing = [...DATASETS, 'manifest.json'].filter((n) => !fs.existsSync(datasetPath(n)));
  if (missing.length) {
    throw new Error(
      `public/data/ has no ${missing.join(', ')} - run find-startups' refresh.sh, ` +
        'or restore them with `git checkout public/data`'
    );
  }
  const jobs = fs.readFileSync(datasetPath('jobs.csv'), 'utf8');
  checkColumns(jobs, JSON.parse(fs.readFileSync(datasetPath('manifest.json'), 'utf8')));
  for (const name of DATASETS) {
    checkNoSourceMentions(name, fs.readFileSync(datasetPath(name), 'utf8'));
  }
  console.log(`datasets: public/data/ matches src/jobColumns.json and names no source`);
}

module.exports = {
  DATASETS,
  COLUMNS,
  datasetPath,
  checkDatasets,
  headerOf,
  columnMismatch,
  checkColumns,
  checkNoSourceMentions,
};

if (require.main === module) {
  try {
    checkDatasets();
  } catch (err) {
    console.error(`datasets: ${err.message}`);
    process.exit(1);
  }
}
