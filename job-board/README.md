# The app

How the data, build and deploy work. For what the project *is*, start at the
[root README](../README.md).

Create React App + TypeScript. Builds into `../docs/`, which GitHub Pages serves.

```bash
npm install
npm start            # the app, on :3000
npm test
npm run build:pages  # build into ../docs for Pages
```

The app reads all of the board's data from the find-startups pipeline at runtime
(see [Where the data lives](#where-the-data-lives)), so `npm start` needs only
`REACT_APP_DATA_BASE_URL` in `.env`. There is no local data server.

## The build, step by step

`npm run build:pages` is three steps chained by npm's automatic `postbuild:pages`
hook, each independently runnable:

```bash
# 1. compile the app into ../docs
REACT_APP_BUILD_DATE=$(date +%Y-%m-%d) BUILD_PATH=../docs npx react-scripts build
touch ../docs/.nojekyll

node scripts/datasets.js             # 2. download jobs.csv + companies.csv into .datasets/
node scripts/seo-assets.js ../docs   # 3. write 404.html, sitemap.xml, robots.txt,
                                     #    a page per address, and recent-jobs.csv
```

Step 1 is the slow one. The app reads the board's data from the pipeline at
runtime, so a new data run needs no deploy. What a deploy does refresh are the
static role pages, the sitemap and `recent-jobs.csv`: if `../docs` already holds a
build, steps 2 and 3 alone redo them from the latest data without rebuilding the app
itself. Step 3 is safe to repeat over the same folder: it strips its own previous
output before writing.

### The newest three days, pre-loaded

`jobs.csv` and `companies.csv` are ~6.5 MB between them, and the board can't show
anything until they've downloaded and parsed. So step 3 also writes
**`recent-jobs.csv`** - the newest three days of roles, ~130 KB (~23 KB gzipped) -
and the landing page's static HTML lists the same roles in full. Two consumers:

- **A crawler with no JavaScript** reads them straight from the HTML: title,
  employer, city, pay, posted date, sponsor status, each a link to its own page.
- **The app** fetches `recent-jobs.csv` first (`loadRecentJobs` in `src/jobs.ts`,
  kicked off in `src/index.tsx` before React mounts) and shows those roles in place
  of loading placeholders while the full board arrives. It says so above the list,
  and it steps aside for any link that asked for something specific - filters, a page
  number, or a role that isn't in the snapshot - rather than flash the wrong list.

**"Three days" ends on the newest posting, not on today** (`scripts/recent-window.js`).
The snapshot is taken when the site is built, not daily, so a window measured
from the wall clock would shrink and then empty out the longer the data sat. The
heading only says "Posted in the last 3 days" while the newest posting is from today
or yesterday; otherwise it says "Latest roles" and gives the dates.

The file is a build artefact: it lives in `../docs` and doesn't exist under
`npm start` (the loader treats that as "no snapshot").

---

## Design

The interface follows *Refactoring UI*; the reasoning behind specific choices is
in comments in `src/App.css` next to the rules they explain.

Two rules worth knowing when touching the page structure:

- **One `<h1>` per page, chosen by what the page is.** On a role's own address the
  role's title is the `<h1>` and the board's headline becomes a paragraph; on the
  board, the headline is the `<h1>` and the role beside the list is an `<h2>`. They
  look identical either way - size comes from the class, not the tag (*"separate
  visual hierarchy from document hierarchy"*).
- **The page scrolls; the top bar and the open role stay.** On the board and the
  companies page alike, the intro, filters and list move up together as you read, the
  top bar is sticky, and on the board the role beside the list is pinned
  (`.detail-panel`, `position: sticky`). The role can be longer than the window, so what
  scrolls inside the pane is `.detail-scroll` - and only once the pane is *pinned*
  (`@container scroll-state(stuck: top)`). Before that the wheel belongs to the page:
  scrolling the pane while its bottom edge was still below the fold ran the role out of
  sight and jammed a few lines short of the end. Browsers without scroll-state queries
  (Firefox, Safari so far) scroll the pane throughout and hand the wheel to the page at
  its ends. An edge shadow (`background-attachment: local`) shows there is more. Anything
  that scrolls to an element must clear the bar with `scroll-margin-top: var(--topbar-h)`.
- **The companies page uses the board's frame.** Both are: intro on white, the filter
  band full width, then results on the tinted surface, all on `--gutter` so the
  headline, filters and first card share a left edge. Don't give one page its own
  padding - change the frame and both move.
- **Pagination is links, and the page is in the address.** `<Pagination>` renders
  `‹ Prev  3 4 5  Next ›` (`1 2 3 Next ›` on the first page, `‹ Prev 9 10` on the last),
  each control a real `<a href="…?page=N">` so it can be opened in a new tab or followed
  by a crawler. `?page=N` counts as a view, like filters: arriving on one does not swap
  the default filters in underneath it. The page resets only when the filters *say*
  something different, not when the object is rebuilt.
- **"Last 24 hours" is calendar days.** Roles carry a date, not a time, so `cutoff` in
  `jobFilters.ts` counts days back from today; a rolling `now - 24h` was empty by
  mid-morning even on fresh data. With no time to go on, it means today and yesterday.
- **A role's state is not known.** The CSV's `State` column is the employer's, so
  pairing it with a role's city prints "Melbourne, New South Wales" on ~15% of roles.
  Nothing outside the employer's own card shows it, and structured data omits
  `addressRegion` rather than assert one.

---

## Where the data lives

The board's data is produced by the **find-startups** pipeline (a separate
repository), which publishes it to S3 behind CloudFront every day. The app reads
it from there at runtime, from `REACT_APP_DATA_BASE_URL` in `.env` (the pipeline's
`datasets_base_url` Terraform output). `src/dataUrl.ts` builds every URL.

| File | What it is |
|---|---|
| `jobs.csv` | **The board.** One row per open role, with the employer's columns repeated on each of its roles |
| `companies.csv` | Every Australian startup/scaleup, whether or not it has a role listed |
| `occupation-index.json` | ANZSCO code → occupation, lists, visas, assessing authority |
| `osca-index.json` | OSCA code → occupation and unit group |
| `invitation-round.json` | Which SkillSelect round the jobs' *Invited Score* was read from |

`occupation-index.json` also carries a profile for every ANZSCO occupation and unit
group: its ABS skill level, the industries employing most people in it (from Jobs and
Skills Australia, refreshed quarterly) and its JSA profile page. The role page shows
those beside the OSCA unit group, which comes from `osca-index.json`.

The two CSVs carry the same company columns, and the jobs file adds the role's.
Neither is derived from the other: the companies file includes employers with
nothing listed.

**They are joined at load.** The jobs export leaves *Hires international
students* blank on every row and that question is only recorded on the
companies list, so `loadJobs` fetches both and fills each employer's blanks from
its company record. The jobs row wins wherever it says something: it is the
newer of the two. An employer missing from the companies file is left as it
came, and a companies file that fails to load costs the merge, not the board.

### The jobs CSV

```
Company name, Segment, Type, Website, Growth stage, Employees, Industries,
HQ city, HQ address, Tagline, LinkedIn, Job openings,
Accredited sponsor, Hires international students,          ← the employer
Job title, Job type, ANZSCO occupation, ANZSCO 2022, ANZSCO 2013,
Job city, Job country, Date posted, Job URL, Job ID,
Invited Score                                               ← the role
```

The column list lives in `src/jobColumns.json`, which `src/jobs.ts` imports. The
pipeline's `schemas.py` must say the same, and its tests hold a copy of the file. The
build (`scripts/datasets.js`) fails if a downloaded `jobs.csv` header, or the
`columns` in `manifest.json`, differs from it. Change the board first (it parses by
header name), then the pipeline. Salary columns
are read only when *Salary source* is `advert`: the board shows the employer's own
figure or nothing.

Notes on reading it:

- **Roles lapse two months after they were posted.** There is no closing date
  in the file, so the posting date is what the board ages them by. The window is
  calendar months, measured against the *viewer's* date rather than the build's,
  so the board goes stale as it is read. `MONTHS_LISTED` in `src/jobs.ts` is the
  one place it is set. A role with no readable date stays — there is nothing to
  judge it by, and dropping it would hide a listing over a fault in its
  metadata.
- **Multi-value cells** accept `;`, `|` or `, ` — all three appear.
- **ANZSCO codes are read by shape** (`\b\d{6}\b`), so `261312|261313`,
  `261312, 261313` and `ANZSCO 261312 / 261313` all parse the same.
- **The two code columns stay apart.** Subclasses 186 and 482 are assessed
  against ANZSCO 2022 and every other visa against ANZSCO 2013. They agree for
  most occupations but not all, so merging them would hand the wrong code to
  whichever visa lost. Only the 2022 code links to ABS, because the browser we
  link to *is* the 2022 classification.
- **Blank is not "no"** in the two migration columns. It means nobody has
  checked, and the site says so in those words.

Everything about visas is derived from the codes — the occupation name, the
skilled lists, the visas it can lead to and the assessing authority all come
from `occupation-index.json`. Nothing about a role's visa consequences is typed
in by hand any more, which removes a whole class of disagreement: a role could
previously name one assessor while its occupation named another.

### "The board is empty"

Almost always one of two things:

1. **`REACT_APP_DATA_BASE_URL` is wrong.** Check `.env` against the pipeline's
   `datasets_base_url` output, and restart `npm start` (CRA reads `.env` once).
   `curl -sI "$URL/jobs.csv"` should answer `200`.
2. **A stale process holding port 3000.** A dev server left running from days ago
   can hold the port while answering nothing. Check and clear it:

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN
lsof -ti:3000 | xargs kill
```

---

## The skilled occupation list

The occupation reference is built by the find-startups pipeline from the Home
Affairs skilled occupation list (refreshed quarterly) and published as
`occupation-index.json`. The facts that shape how the board reads it:

- **There is no official download.** The whole table ships inside the Home
  Affairs page, as the JSON blob in a hidden form field that drives the page's
  own search box. The pipeline reads that field and fails loudly if it moves.
- **ABS owns the classification, Home Affairs the migration facts.** ABS
  publishes ANZSCO and its successor, [OSCA 2024](https://www.abs.gov.au/statistics/classifications/osca-occupation-standard-classification-australia/latest-release).
  Which lists an occupation is on, which visas it unlocks and who assesses it
  come only from Home Affairs. The authoritative source is the legislative
  instrument, [LIN 19/051](https://www.legislation.gov.au/F2019L00278/latest/text).
- **Two ANZSCO versions.** Subclasses 186 and 482 use ANZSCO 2022, and every
  other visa still uses ANZSCO 2013. The index keeps both codes and is keyed by
  each, so a role carrying either resolves.

---

## Deploy

```bash
npm run build:pages
```

Then commit the updated `docs/` folder and push. A GitHub Action,
[`.github/workflows/rebuild-site.yml`](../.github/workflows/rebuild-site.yml), does
exactly that every morning at about 05:30 Melbourne time, after the pipeline's 03:00
run, and can be started by hand from the *Actions* tab. It builds with the
`REACT_APP_DATA_BASE_URL` repository variable and commits `docs/` only if it changed.
The board's data itself is not part of the deploy: the app reads it from the pipeline, so it updates every day on
its own. The build needs that URL to answer, because it writes a static page per
role from the latest `jobs.csv`, and it fails rather than deploy a site without
them.

---

## Notes

- **Backend.** Occupations, companies and jobs are headed for an AWS database.
  Reads go through the loader modules (`jobs.ts`, `companies.ts`, `references.ts`),
  so the swap is a change of URL and parsing rather than of call sites. Keep new
  data access behind those.
- **No admin.** Roles reach the board only through the pipeline; a correction to
  one goes into the pipeline's hand-corrections file, not this repository.
- **Design.** The UI follows *Refactoring UI*; the reasoning behind specific
  choices is in comments in `src/App.css` next to the rules they explain.

## Where a role is: two location filters, and the pages built on them

The old State / Location / Head office filters are gone. The pipeline (`find-startups`,
`python3 build.py locate`) works out a **city and state** for each company and each role from
the free text Dealroom gives - a suburb, a council, "Sunshine Coast Regional" - so the filters
list one thing per place, "Melbourne, Victoria", not 100 spellings. The four columns are
`Company city`, `Company state`, `Job location city`, `Job location state`; `Job city` and
`HQ city` stay as the advert wrote them. The app folds each pair into one value
(`placeKey`), and the two filters are **Job location** and **Employer HQ location** (the
companies page has the second only). A role whose place is a name in several states
("Ashfield") is left blank rather than guessed - blank simply isn't in the filter. The row's
own `State` is the employer's, so it is never used for the role's place.

### Landing pages: the board with filters on

`/jobs-in/melbourne`, `/roles/sales`, `/jobs-in/sydney/backend-development`,
`/visa-sponsorship`, `/visa-sponsorship/in/perth`, `/visa-sponsorship/roles/legal` - each is
the board with those filters switched on, and the address is the filters written as a path:

- **Same address either way.** The app reads a landing address back into filters
  (`src/landing.ts`), and whenever the filters are *exactly* one of those views - one place,
  one kind of work, sponsors only, nothing else on - the address bar shows that path. Add any
  other filter and it becomes `/?...` with the query. Open a role and it is
  `/jobs/ID?location=...`, so the view rides along.
- **A page needs ten roles** (`MIN_ROLES`). `scripts/landing-pages.js` decides which exist and
  writes what each says from its own roles - heading, count, employers, sponsor share, the pay
  range (only if five or more roles state one). `seo-assets.js` writes each as a real file with
  `CollectionPage` + `BreadcrumbList` data, links onward to its neighbours, and lists it in the
  sitemap. The home, role and landing pages link to the pages that apply, and the board has a
  "Browse jobs" band (`BrowseLinks`) with the same links.
- **Two implementations, one contract.** The generator (Node) and `src/landing.ts` (the app)
  each write slugs, headings and addresses; `src/landing.test.ts` runs both on the same input.
  Change one and that test tells you about the other.
- A reader who lands on an address the board has no such place for (`/jobs-in/atlantis`) gets
  the whole board at `/`.

### "Updated every day", and what's new

`Freshness` says the board is updated daily and shows how many roles arrived in the last 24
hours - but only while the newest role is at most two days old (`freshness.ts`); after a missed
refresh it says "Last updated <date>" instead, so it never claims what the data contradicts.
`WhatsNew` shows the newest entry of `src/whatsNew.ts`, dated, dismissible (remembered per
entry, and it works with storage blocked), retiring after 21 days, with earlier entries behind
"Earlier updates". Add an entry there when something notable ships.

### Events

Besides page views, `src/analytics.ts` sends: `filter_change` (which filter, which value,
added/removed), `filter_clear`, `search` (after typing stops, with `has_results`), `role_open`, `apply_click`,
`browse_link`, `freshness_click`, `whats_new`. Role events carry job type, location and whether
the employer sponsors - nothing about the person. All are no-ops without the tag.

### Static pages are checked at build

`seo-assets.js` fails the build if a page's description was written wrongly. It used to pass
descriptions through `String.replace` with a replacement *string*, where `$1` is a
back-reference - so "Pay around A$104k" spliced a fragment of the page's own `<meta>` into the
description of every role paid over A$100k.

### Addresses end in a slash

GitHub Pages serves each page from its folder at `/path/` and answers `/path` with a **301**.
So every canonical, `og:url`, sitemap entry, structured-data URL and internal link in the static
pages uses the slashed form (`served()` in `seo-assets.js`; `at()` in `src/seo.ts` for the app),
and only `/` is unslashed. The unslashed form used everywhere before made every sitemap URL a
redirect and every canonical point at a redirect that pointed back - Search Console's "Page
with redirect" - which is a likely reason pages weren't being indexed. Don't write a URL without
it. (Google Analytics `page_path` for these pages now has the slash too.)
