# Financial Calculation Methodology

Implementation: [`backend/app/engine/finance.py`](../backend/app/engine/finance.py). Tests: [`backend/tests/test_finance.py`](../backend/tests/test_finance.py).

## 1. Inputs

| Symbol | Input | Default | Notes |
|---|---|---|---|
| C₀ | Implementation cost | — | One-time, at t = 0, ≥ 0 |
| m | Monthly operating cost | — | Starts at go-live, ≥ 0 |
| S | Annual savings | — | At full adoption; may be negative |
| R | Annual revenue impact | 0 | At full adoption; may be negative |
| μ | Contribution margin | none | Share of R that is profit. **Required whenever R ≠ 0** (see §2a) |
| a | Adoption rate | 100% | Share of the benefit realised |
| p | Productivity multiplier | 1.0 | Scenario lever on savings |
| d | Implementation delay | 0 months | Months before go-live |
| r | Discount rate | 10% | Annual |
| N | Horizon | 5 years | 1–10 |

## 2. Annual cash flows

Steady-state values for a full live year:

```
Gross benefit  B  = a × (S × p + R × μ)
Operating cost O  = 12 × m
Net benefit       = B − O
```

**Implementation delay.** Year t covers months (t−1)·12 to t·12. The live fraction is:

```
f_t = clamp(t·12 − d, 0, 12) / 12
```

So a 6-month delay makes year 1 half-live (f₁ = 0.5). Benefits **and** operating costs are pro-rated, because you do not pay to run a system that is not live yet.

```
CF₀ = −C₀
CF_t = (B − O) × f_t        for t = 1..N
```

## 2a. Revenue is not profit (changed in engine 0.2.0)

Version 0.1 assumed a 100% margin on revenue when none was given, which overstated benefits. Now:

- If R ≠ 0 and no margin is supplied, revenue is **excluded** (counted as 0), the result is flagged `complete = false` with `missing_assumptions = ["revenue_margin"]`, and a note explains why.
- The recommendation engine caps an incomplete evaluation at **Reassess** until the margin is entered.
- A margin of 0% is a valid, explicit assumption and counts as complete.

## 3. Metrics

| Metric | Formula | When undefined |
|---|---|---|
| Total net benefit | Σ CF_t (t = 1..N) | — |
| **ROI** | (Σ CF_t − C₀) / C₀ | C₀ = 0 → `null` ("division by zero") |
| **NPV** | Σ CF_t / (1 + r)^t, t = 0..N | Always defined |
| **IRR** | r* such that NPV(r*) = 0 | No sign change, or more than one (non-unique) → `null` with reason |
| **Payback** | First t where cumulative ≥ 0, interpolated: (t−1) + (−Cum_{t−1}) / CF_t | Not reached within N → `null` |
| Discounted payback | Same, using discounted CF_t | Same |
| Break-even net benefit | B*: C₀ / K, where K = Σ f_t / (1 + r)^t | Never live in horizon → `null` |
| Break-even adoption | a* = (C₀ + O·K) / (G·K), where G = S·p + R·μ | G ≤ 0 → `null`; a* > 100% → note "not achievable" |
| 3- and 5-year checkpoints | Cumulative net position at end of years 3 and 5 | Always computed (projection runs to at least 5 years) |

**ROI** here is *total* ROI over the horizon, not annualised. An ROI of 2.5 means every $1 invested returned $2.50 *on top of* getting the $1 back.

**Why break-even is solved on NPV, not undiscounted cash:** it answers "what is the smallest benefit that still creates value at our cost of capital?", which is the question an executive actually asks.

## 4. Worked example (verified by unit test)

C₀ = 100, net benefit 50/year from day one, r = 10%, N = 3.

| t | CF_t | Discount factor 1/(1.1)^t | PV | Cumulative cash |
|---|---|---|---|---|
| 0 | −100 | 1.0000 | −100.00 | −100 |
| 1 | 50 | 0.9091 | 45.45 | −50 |
| 2 | 50 | 0.8264 | 41.32 | 0 |
| 3 | 50 | 0.7513 | 37.57 | 50 |

- NPV = 24.34
- ROI = (150 − 100) / 100 = 50%
- Payback = 2.0 years
- IRR ≈ 23.38% (NPV at that rate ≈ 0)

## 5. Edge cases and how they are handled

| Situation | Behaviour |
|---|---|
| Zero implementation cost | ROI `null` with explanation; payback = 0; IRR `null` |
| Benefits ≤ operating costs | Note: "loses money every year it runs"; payback and IRR `null` |
| Negative savings or revenue | Allowed (e.g. cannibalised revenue); flows through formulas |
| Go-live after the horizon | No benefits counted; break-even `null`; note added |
| Non-conventional cash flows | IRR not reported; user directed to NPV |
| Revenue impact without a contribution margin | Revenue excluded, evaluation marked incomplete, recommendation capped at Reassess |
| Invalid inputs (negative cost, adoption > 100%, r ≥ 100%, horizon outside 1–10) | Rejected with field-level messages (engine `FinancialInputError`, API 422, DB CHECK) |

## 6. Limitations (v1)

- Annual periods with end-of-year discounting (no monthly compounding).
- No taxes, depreciation, inflation or terminal value.
- Benefits are flat once live (no adoption ramp curve). Scenario analysis (Phase 4) is the way to explore this.
- All figures in a single currency.
