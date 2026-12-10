# Case study page for shivanipuram.me

`index.html` is a self-contained page generated from `docs/case-study.md`. It has no external fonts, scripts or trackers, and supports light and dark mode.

Two ways to publish it:

- **From this repository (automatic):** the workflow `.github/workflows/pages.yml` publishes this folder to `https://shibiriyani.github.io/aigraveyard/`. One-time setup: Settings → Pages → Source: **GitHub Actions**.
- **On shivanipuram.me:** copy this folder into the site repository (for example as `projects/aigraveyard/`) and link to it.

GitHub Pages serves only static files, so it shows the case study, **not** the running app. After the app is deployed (see `docs/deployment.md`) and the smoke-test checklist passes, add a "Try the live demo" link. Do not add one before then.
