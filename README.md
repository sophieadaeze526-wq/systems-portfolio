# Systems Portfolio

[Open the live portfolio](https://sophieadaeze526-wq.github.io/systems-portfolio/)

- [SignalDesk demo](https://sophieadaeze526-wq.github.io/systems-portfolio/signaldesk/)
- [Payout Reconciliation Lab demo](https://sophieadaeze526-wq.github.io/systems-portfolio/payout-reconciliation/)
- [SmartShyft demo](https://sophieadaeze526-wq.github.io/systems-portfolio/smartshyft/)
- [WorkSphere demo](https://sophieadaeze526-wq.github.io/systems-portfolio/worksphere/)
- [CloudHelix demo](https://sophieadaeze526-wq.github.io/systems-portfolio/cloudhelix/)

Interactive browser applications for five workplace problems. This is a portfolio demonstration: all fixtures are fictional and no app sends an email, handles a payment, or connects to a production service.

## Run locally

Open `dist/index.html` in a modern browser, or run `python3 -m http.server 8000 --directory dist` and browse to `http://localhost:8000`. No dependencies, secrets, or account are needed. Use only fictional data; CSV imports are parsed in the browser, and local exports are generated on the device.

| Project | Problem and working workflow |
| --- | --- |
| SmartShyft | Disconnected absence requests and schedules. Follow an approved absence into an open shift, assign backup, and export the roster. |
| WorkSphere | Hidden downstream delays when restaurant opening tasks slip. Run a supplier-delay scenario, review the changed critical path, and download an operational handoff. |
| CloudHelix | Double-bookings and premature check-ins. Check room inventory for a date range, verify a simulated payment, and export a front-desk handoff without guest names. |
| Payout Reconciliation Lab | Missing transactions, duplicate records, and amount discrepancies between two ledgers. Load sample or synthetic CSV files, review exceptions, and export the results. |
| SignalDesk | Lost requests and unclear priorities. Triage tickets by impact and urgency, manage the queue and test response deadlines with a simulated clock. |

SmartShyft, WorkSphere, and CloudHelix adapt Trent University team coursework. Sophia's coursework contributions are attributed on each page. The reconciliation and service desk labs are additional portfolio prototypes, not employer systems. Operational benefits are design goals, not claims of measured outcomes.

## Functional checks

Run `node tests/desk.cjs` for the service desk checks and `node --check dist/shell.js` (likewise for each JS module). For a browser smoke test, follow **Try this first** on each page. Expected outcomes: a leave approval opens a shift; the WorkSphere supplier scenario changes the baseline finish; a verified payment enables an otherwise eligible check-in; sample ledgers expose multiple exception types; advancing the service desk clock changes the deadline indicators.
