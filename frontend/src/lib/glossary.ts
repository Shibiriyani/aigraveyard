// Plain-language definitions shown in tooltips across the app.

export const GLOSSARY: Record<string, string> = {
  roi: "Return on investment over the analysis horizon: (total net benefit − investment) ÷ investment. 150% means every $1 invested returns $1.50 on top of the original $1.",
  npv: "Net present value: all future net cash flows discounted to today at the discount rate, minus the investment. Positive means the project earns more than the cost of capital.",
  irr: "Internal rate of return: the discount rate at which NPV equals zero. Only shown when cash flows change sign exactly once, so the answer is unique.",
  payback: "Years until cumulative cash flow covers the investment, interpolated within the year it happens.",
  discountedPayback: "Payback using discounted cash flows, so money received later counts for less.",
  discountRate: "The annual return the organisation could earn elsewhere at similar risk (its cost of capital). Used to discount future cash flows.",
  horizon: "How many years of benefits and costs are counted. Shorter horizons are more conservative.",
  adoption: "Share of the expected benefit actually realised, for example because not every team uses the tool.",
  margin: "Contribution margin: the share of new revenue that becomes profit after direct costs. Required whenever a revenue impact is entered; revenue is not profit.",
  delay: "Months between the investment date and go-live. Benefits and operating costs start at go-live.",
  productivity: "Scales the savings estimate. 1.0 = as estimated, 0.8 = 20% weaker than estimated.",
  breakEvenBenefit: "The smallest steady annual net benefit that makes NPV exactly zero over the horizon.",
  breakEvenAdoption: "The lowest adoption rate at which NPV reaches zero, holding everything else constant.",
  opex: "Recurring cost to run the solution (licences, cloud, support), counted from go-live.",
  score: "Weighted opportunity score from 0 to 100. Each criterion is rated 1–10, flipped where lower is better, mapped to 0–1 and multiplied by its weight.",
  severity: "Probability (1–5) × impact (1–5). 15 or more is critical; 10–14 is high.",
  stale: "Inputs or framework settings changed after this evaluation ran. Re-evaluate to update it; the old result stays in history.",
  portfolioRoi: "Calculated from totals, (sum of net benefits − sum of investments) ÷ sum of investments, not by averaging ROI percentages.",
};
