# Outbound Studio

[Try the simulation](https://salesbrainy.com/tools/outbound/#risk-analysis) · [Sales Brainy](https://salesbrainy.com/)

How often would a sales plan reach its annual target? Build a monthly phone forecast, compare hiring scenarios and test the impact of email and LinkedIn on revenue, acquisition cost and downside risk.

## Example

The sample Growth plan starts with five reps, adds one per month and assumes a three-month ramp and two months to close. The annual phone forecast is $1,144,000. Reaching the $1.4M target in expectation requires eight starting reps with this hiring schedule. The simulation asks a different question by counting how many of 10,000 simulated years reach the goal.

## Model

- The TypeScript model calculates monthly headcount, productive capacity, funnel stages, pipeline and closed revenue. It excludes opening pipeline.
- The FastAPI endpoint uses NumPy to sample annual wins from independent binomial draws. Each channel draws one annual response rate per trial, uniformly within the relative range and capped at 100%. All other rates and deal size stay fixed. Activity eligible to close is rounded to whole touches by channel. The fixed seed makes repeated runs comparable within a runtime.
- Each touch represents a separate prospect. Remove duplicate prospects across channels. A sequence of repeated touches to the same person violates this assumption. The simulated range depends on user inputs and has no historical calibration.
- Base economics treat a win as one new customer and deal value as annual contract value. Contribution equals gross profit on closed contracts minus full-year acquisition spend. Simple payback assumes uniform monthly gross profit. Missing denominators produce null.
- Sensitivity changes one stage at a time by one percentage point. Do not add these lifts. The allocation model moves whole daily touches at fixed volume, maximizing expected revenue within 20% of each channel's baseline. It assumes equal effort per touch and stable rates. Treat the suggestion as a hypothesis to test.

## Local setup

Use Node 24 and Python 3.12. In a virtual environment run

```sh
python -m pip install -r requirements-dev.txt
npm test
python -m pytest -q outbound
npm start
```

Open http://127.0.0.1:4173. Alternatively build with `docker build -t outbound-studio .` and run `docker run --rm -p 127.0.0.1:4173:4173 outbound-studio`.

GET /api/outbound/ returns the OpenAPI definition. POST JSON to the same path to simulate. See outbound/test_api.py for example requests. The local server serves both the app and its API. The hosted version includes site navigation, fonts and transfers between tools.

Saved plans use browser storage. Running a simulation sends numerical assumptions to the API. The application does not persist requests on the server. Export the analysis CSV to retain the results.

## Rights

Copyright © 2026 Marcel Pasternak. Published for public inspection. No open-source license is granted.
