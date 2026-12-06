// Where the app's data comes from.
//
// The board's datasets (jobs, companies, the occupation and OSCA indexes, the invitation
// round) are published by the find-startups pipeline to S3 and served through CloudFront.
// They change daily, independently of a deploy of this site, so they are read from there
// at runtime - never bundled. REACT_APP_DATA_BASE_URL is that pipeline's `datasets_base_url`
// Terraform output, e.g. https://d123.cloudfront.net/v1, and is set in .env.
//
// CloudFront sends the datasets with a short max-age, so a browser picks up a new run
// within minutes without any stamp in the URL.
//
// recent-jobs.csv still ships with the site, so it uses dataUrl: the bundle and
// stylesheet carry a content hash in their filenames, that file doesn't, and GitHub Pages sends `cache-control: max-age=600` with them. The build stamp makes a
// deploy reach someone who visited in the last ten minutes.

const BUILD = process.env.REACT_APP_BUILD_ID || '';
const DATA_BASE_URL = (process.env.REACT_APP_DATA_BASE_URL || '').replace(/\/+$/, '');

/** "/recent-jobs.csv" -> "/recent-jobs.csv?v=1786…", or unchanged when nothing set it. */
export function dataUrl(path: string): string {
  const base = `${process.env.PUBLIC_URL || ''}${path}`;
  return BUILD ? `${base}?v=${encodeURIComponent(BUILD)}` : base;
}

/** "jobs.csv" -> "https://d123.cloudfront.net/v1/jobs.csv" - a published dataset. */
export function datasetUrl(name: string): string {
  return `${DATA_BASE_URL}/${name}`;
}
