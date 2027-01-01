# Proving Ground (AppADay 238)

Test a stock trading idea on past prices, then try to prove it was luck. Pretend money only.

**Live:** https://augustineiacopelli.github.io/appaday-238-proving-ground/

## How it works

1. Type an idea in plain English (optional, needs your own Claude key), build the rules by hand, or start from one of six.
2. Pick prices: made-up samples, your own free Alpaca account, or a CSV file with Date, Open and Close columns.
3. Test. Your idea is shown against buying and holding, with four checks: enough trades, luck (the market's days shuffled 500 times, counting how many versions you have tried), nudge (small changes to your numbers) and the sealed years (the last 30%, opened once).
4. Lock the rules and follow them forward with pretend money. The app replays them on each new day and compares the record with what the past test predicted.

## What to know

- A test on past prices, not investment advice. No orders are ever placed.
- A decision uses the day's close and fills at the next day's open. Cost is 0.05% each way unless you change it. Taxes are not counted.
- Stops are checked once a day at the close, so a loss can be larger than the number you set.
- Only companies that still exist are easy to pick, which flatters results.
- Alpaca data starts in 2016. Depending on the account it may be from one exchange (IEX) only; the app says so.
- Forward following needs real prices or a CSV file. Sample prices end, so they only have a demo.

## Privacy

Ideas stay in your browser, prices in its IndexedDB. The Alpaca key is kept on this device, goes only to data.alpaca.markets and is left out of backups. Claude is sent only the words you type. No real price data is included in this repo: Alpaca does not allow redistributing it. Not affiliated with Alpaca.

## Build and test

`python3 scripts/build.py` writes `index.html`. `node tests/test.js` runs the engine and data checks. `node tests/e2e.js` runs the browser checks (needs Playwright, and keys.js and models.js from the portal repo in `/tmp/portal`).
