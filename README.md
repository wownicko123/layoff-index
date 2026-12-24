# Hire/Fire index

[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/nickgardnei)

Layoff notices that tech and finance employers filed with US states since 1988, set against hiring, job postings, share prices, interest rates, credit and company filings.

The repository and web address keep the earlier name, `layoff-index`.

**Live page:** https://wownicko123.github.io/layoff-index/

The page is static. `docs/index.html` loads its stylesheet and scripts with a `?v=` tag; change the tag when you change those files so browsers fetch the new ones. Everything in `docs/` is served by GitHub Pages, and a weekly GitHub Actions job rebuilds the data files in `docs/data/`.

## What is on the page

- Two layoff indexes, tech and finance, on one scale, with recession bands.
- A score for who has the upper hand, employers or employees, from hires, job openings and quits for each layoff.
- A player that starts by itself and draws every dated chart in month by month. It does not start for visitors who ask their device for reduced motion.
- Any layoff or hiring measure paired with a market, credit or jobs series, side by side or one divided by the other, with a lead and lag view.
- Company filings added up by sector or by layoff cluster: debt raised, shares issued, capital spending, buybacks, cash and revenue, in dollars or as a share of revenue.
- "Pivot or pullback?": layoffs measured against job postings, hires, share prices and borrowing, and each year sorted by whether sales and investment were still growing.
- State maps: workers, workers for every 100,000 residents or $bn of GDP, and layoffs divided by job postings. A space-time cube whose floor can show each state's presidential vote, population or GDP for the year in view, and a 3D map where states rise with their layoffs.
- The world: unemployment rates for about 30 countries and job postings for ten, as a flat map, a globe or a cube through time. Only the US publishes layoff notices, so the world view has no layoff counts.
- A key message under each chart, worked out from whatever is in view.
- Job postings by role family, a cross-tab explorer (3D surface, heat map, tree map) and company clusters.
- Every notice in a searchable table, with a link to the state's copy of the letter where one exists.

## How the weekly refresh works

`.github/workflows/refresh.yml` runs every Monday at 06:17 UTC, and whenever `pipeline/` changes. It can also be run by hand from the Actions tab.

1. Clones the two source repositories (state notices and job postings).
2. `pipeline/build.py` sorts employers into sectors, removes duplicates, groups companies into clusters and writes `notices.json`, `meta.json`, `companies.json`, `clusters.json` and `hiring.json`.
3. `pipeline/fetch_markets.py` downloads the market, credit, jobs and hiring-survey series (`markets.json`), each state's population and GDP by year (`stateyear.json`), unemployment rates by country (`world.json`) and, if a contact is set, company filings (`filings.json`).
4. Commits `docs/data/` if anything changed. The build refuses to publish if the number of notices drops by more than a tenth, which would mean a source broke.

### Company filings

The money panels read yearly figures from SEC filings for every company in the index that has a stock ticker, about 190 of them. The SEC requires automated readers to give a name and an email address it can reach, so this step only runs when the repository has one:

1. In the repository, open Settings, then Secrets and variables, then Actions.
2. Add a secret named `SEC_CONTACT` with a value such as `Your Name you@example.com`.
3. Run the workflow. `docs/data/filings.json` is rewritten and the panels show on the page.

The secret is set on this repository and the step runs each week. Companies it could not read are listed under `missed` in the first row of `filings.json`. A company whose filings fail to download keeps last week's figures.

Tickers come from the notices themselves. `EXTRA_TICKERS` in `pipeline/rules.py` adds listed insurers, lenders and investment firms by hand, each with a word that must appear in the SEC's own name for that ticker, so a reused ticker is skipped and reported.

### Files that are built by hand

- `docs/data/president.json`: the winner of each state's presidential vote, 1988 to 2024. Run `python pipeline/president.py` after an election and add the new source to the script.
- `docs/topojson/usa_floor.json`: the state shapes cut into triangles for the 3D maps. Run `python pipeline/make_floor.py` only if the map outline file changes.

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
| Company filings | SEC EDGAR | Public |
| State population and GDP | US Census Bureau and Bureau of Economic Analysis, through FRED | See each series on FRED |
| Unemployment by country | OECD monthly rates, through FRED; the US uses its own official rate | See each series on FRED |
| Job postings by country | [Indeed Hiring Lab job postings tracker](https://github.com/hiring-lab/job_postings_tracker) | CC BY 4.0 |
| Map outlines | [sane-topojson](https://github.com/etpinard/sane-topojson), from Natural Earth | MIT |
| Presidential results by state | [MIT Election Data and Science Lab](https://electionlab.mit.edu/data), U.S. President 1976-2020, read from [Plotly's copy](https://github.com/plotly/Figure-Friday); 2024 from [county returns collected by Tony McGovern](https://github.com/tonmcg/US_County_Level_Election_Results_08-24) | See each source for its terms |
| Music | Skrillex, Summit (feat. Ellie Goulding), SHEXPIR remix; SHEXPIR, ID 4 | Licensed to the site owner |
| Charts | [Plotly.js](https://plotly.com/javascript/) | MIT |

## Limits

- The federal WARN Act took effect in February 1989. Until 1997 only Georgia, Illinois and Oregon have surviving lists, and Arkansas, New Hampshire and Wyoming publish none.
- States rarely record an industry, so companies are sorted by name. Expect gaps and a few in the wrong sector.
- Small cuts, buyouts and cuts spread across sites often need no notice, so totals are a floor.
- Notices do not record job titles in a form that can be counted. Role types come from the job postings data.
- Links between layoffs and markets are correlations over a few cycles and do not show cause.
- Filing figures are for whole companies worldwide and their financial years. Sector and cluster totals step up when a company first reports, so the share-of-revenue view is the like-for-like one. Revenue is not adjusted for inflation.
- The pivot-or-pullback labels are a rule of thumb: a heavy layoff year with revenue and capital spending both rising is marked as cutting while investing. The filings do not say what the spending is for.
- State GDP on today's definitions starts in 1997 and is at each year's prices. State job postings start in 2020 and cover all kinds of work.
- The world view compares unemployment and job postings, not layoffs. Countries report a month or more late, so each shows its latest figure from the past six months; countries with only quarterly figures, such as Switzerland and New Zealand, are left out. Software and banking postings exist for six countries.
- The vote colours on the cube are context. Nothing here tests whether a state's politics bears on its layoffs.
