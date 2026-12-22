import urllib.request, time
U = ["layoff-index (+https://github.com/wownicko123/layoff-index)", "wownicko123 layoff-index wownicko123@users.noreply.github.com",
     "layoff-index refresh wownicko123@users.noreply.github.com", "wownicko123/layoff-index https://github.com/wownicko123/layoff-index",
     "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36", "curl/8.5.0",
     "layoff-index weekly refresh (github.com/wownicko123/layoff-index)"]
for ua in U:
    for url in ["https://www.sec.gov/files/company_tickers.json", "https://data.sec.gov/api/xbrl/companyfacts/CIK0001018724.json"]:
        try:
            b = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": ua, "Accept-Encoding": "identity"}), timeout=30).read()
            print("OK  ", len(b), "|", ua[:60], "|", url[-30:])
        except Exception as e:
            print("FAIL", str(e)[:40], "|", ua[:60], "|", url[-30:])
        time.sleep(0.5)
