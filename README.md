# US layoff notice index

Layoff notices that tech and finance employers filed with US states since 1988, set against hiring, share prices, interest rates and credit.

**Live page:** https://wownicko123.github.io/layoff-index/

The page is static. Everything in `docs/` is served by GitHub Pages, and a weekly GitHub Actions job rebuilds the data files in `docs/data/`.

## What is on the page

- Two layoff indexes, tech and finance, on one scale, with recession bands.
- A score for who has the upper hand, employers or employees, from hires, job openings and quits for each layoff.
- A player that steps every chart through the years.
- Any layoff or hiring measure paired with a market, credit or jobs series, with a lead and lag view.
- Job postings by role family, a cross-tab explorer (3D surface, heat map, tree map) and company clusters.
- Every notice in a searchable table, with a link to the state's copy of the letter where one exists.

## How the weekly refresh works

`.github/workflows/refresh.yml` runs every Monday at 06:17 UTC, and whenever `pipeline/` changes. It can also be run by hand from the Actions tab.

1. Clones the two source repositories (state notices and job postings).
2. `pipeline/build.py` sorts employers into sectors, removes duplicates, groups companies into clusters and writes `notices.json`, `meta.json`, `companies.json`, `clusters.json` and `hiring.json`.
3. `pipeline/fetch_markets.py` downloads the market, credit, jobs and hiring-survey series and writes `markets.json`.
4. Commits `docs/data/` if anything changed. The build refuses to publish if the number of notices drops by more than a tenth, which would mean a source broke.

### Optional: company filings

The page can also show each large company's yearly debt raised, capital spending, buybacks and cash from its SEC filings. The SEC requires automated readers to give a name and an email address it can reach, so this step is off until you add one:

1. In the repository, open Settings, then Secrets and variables, then Actions.
2. Add a secret named `SEC_CONTACT` with a value such as `Your Name you@example.com`.
3. Run the workflow. `docs/data/filings.json` appears and the panel shows on the page.

This step has not yet been run against the live SEC service.

## Changing which companies count

Company lists and matching rules are in `pipeline/rules.py`. Patterns are regular expressions matched at the start of the employer name a state recorded. Edit the file and push; the workflow rebuilds the data.

## Running it yourself

```bash
pip install -r pipeline/requirements.txt
git clone --depth 1 https://github.com/kadoa-org/layoffs-tracker sources/kadoa
git clone --depth 1 https://github.com/hiring-lab/job_postings_tracker sources/indeed
python pipeline/build.py --kadoa sources/kadoa --indeed sources/indeed --out docs/data
python pipeline/fetch_markets.py --out docs/data
python -m http.server --directory docs 8000
```

## Data and credit

| Data | Source | Terms |
| --- | --- | --- |
| Layoff notices | [Kadoa US Layoffs Tracker](https://github.com/kadoa-org/layoffs-tracker), collected from state labour department websites | MIT |
| Job postings by role family and state | [Indeed Hiring Lab job postings tracker](https://github.com/hiring-lab/job_postings_tracker) | CC BY 4.0 |
| Share indexes, rates, credit, jobs, hiring survey, recession dates | [FRED](https://fred.stlouisfed.org/), Federal Reserve Bank of St. Louis; hiring survey and jobs from the US Bureau of Labor Statistics | See each series on FRED |
| S&P 500 | Robert Shiller's data, via [datasets/s-and-p-500](https://github.com/datasets/s-and-p-500) | Public domain dedication |
| Company filings (optional) | SEC EDGAR | Public |
| Charts | [Plotly.js](https://plotly.com/javascript/) | MIT |

## Limits

- The federal WARN Act took effect in February 1989. Until 1997 only Georgia, Illinois and Oregon have surviving lists, and Arkansas, New Hampshire and Wyoming publish none.
- States rarely record an industry, so companies are sorted by name. Expect gaps and a few in the wrong sector.
- Small cuts, buyouts and cuts spread across sites often need no notice, so totals are a floor.
- Notices do not record job titles in a form that can be counted. Role types come from the job postings data.
- Links between layoffs and markets are correlations over a few cycles and do not show cause.
