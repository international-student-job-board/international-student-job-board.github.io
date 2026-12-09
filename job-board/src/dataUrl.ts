// Where the app's data comes from.
//
// The board's datasets (jobs, companies, the occupation and OSCA indexes, the invitation
// round) are written by the find-startups pipeline into public/data/ and ship with the
// site, so they are served from the same origin as the app.
//
// The bundle and the stylesheet carry a content hash in their filenames, so a deploy gives
// them new URLs and a browser can never serve a stale one. The data files don't:
// /data/jobs.csv is /data/jobs.csv forever, and GitHub Pages sends
// `cache-control: max-age=600` with it. Without a stamp, someone who visited in the last
// ten minutes keeps the old board after a deploy - and there is no way for them to know,
// because the page looks fine. The stamp is set once per build, so the file is still
// cached between visits; it only changes when there is something new to fetch.

const BUILD = process.env.REACT_APP_BUILD_ID || '';

/** "/recent-jobs.csv" -> "/recent-jobs.csv?v=1786…", or unchanged when nothing set it. */
export function dataUrl(path: string): string {
  const base = `${process.env.PUBLIC_URL || ''}${path}`;
  return BUILD ? `${base}?v=${encodeURIComponent(BUILD)}` : base;
}

/** "jobs.csv" -> "/data/jobs.csv?v=1786…" - a dataset the pipeline published. */
export function datasetUrl(name: string): string {
  return dataUrl(`/data/${name}`);
}
