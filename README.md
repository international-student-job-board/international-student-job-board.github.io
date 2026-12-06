# International Student Job Board

**Startup and scaleup jobs across Australia for international students and
graduates, mapped with migration pathways and visa requirements**

**[international-student-job-board.github.io](https://international-student-job-board.github.io/)** 👀

## Running it

```bash
cd international-student-job-board.github.io/job-board
npm install
npm start                   # app on :3000
```

```bash
npm test
npm run build:pages         # build into ../docs, which GitHub Pages serves
```

The jobs, companies and occupation data come from the find-startups pipeline,
which publishes them daily behind CloudFront. The app reads them from
`REACT_APP_DATA_BASE_URL` in `job-board/.env`.

Deploying is `npm run build:pages`, then commit and push. The *Rebuild the site*
GitHub Action ([.github/workflows/rebuild-site.yml](.github/workflows/rebuild-site.yml))
does that every morning after the pipeline runs, and on demand from the *Actions*
tab. It rebuilds `docs/` from scratch, so anything hand-added there is lost — put
static files in `job-board/public/` instead. For the build broken into its
individual steps, see [job-board/README.md](job-board/README.md#the-build-step-by-step).

## Credits

Built and maintained by **Milindi Kodikara**, an international STEM student in
Australia.

[My Two Rupees](https://medium.com/@milindi.beeloud/list/my-two-rupees-2311414b6960)
· [Buy me a coffee](https://ko-fi.com/milindi)
· [Report a problem](https://github.com/international-student-job-board/international-student-job-board.github.io/issues/new)

Visa information here is a general guide compiled from public government
sources, not immigration advice. Always check with a registered migration agent
about your own situation.
