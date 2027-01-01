# Instructions for Claude working in ProjectHub

## Always render what is meant to be rendered (hard rule, Jeff, 2026-12-26)

If text is written in a markup, the site shows the result, never the source. LaTeX shows as
an equation, markdown as formatted text, a link as a link. The only exception is when Jeff
says otherwise, or when the source itself is the content (code, an editor's text box).

- Text that comes from data (notes, questions, tasks, reports, calendar, agents) is shown
  with `<RichText text={…} />` from `src/lib/math/RichText.svelte`, never as a bare `{…}`.
- Markdown goes through `renderMarkdown(md, $typeset)` in `src/lib/study/tree/markdown.js`.
- Both typeset `$…$`, `$$…$$`, `\(…\)`, `\[…\]`, `\begin{…}` and equations typed as plain symbols
  (`SE = σ/√n`, `θ̂ = 1/x̄`). The rules for what counts as math live in `src/lib/math/`, nowhere else.
- When you write new content, write math as LaTeX between dollar signs. A real dollar sign
  next to math is `\$`.
- Labels painted on a canvas can't hold a typeset equation: pass them through `mathToText`
  so LaTeX source never shows, and prefer an HTML overlay when the label is an equation.
- `tests/unit/math.test.js` fails when a page prints data text without RichText.

## Working on the code

- Before pushing: `npm run test:unit`, `npm run build`, `npm run e2e`.
- In-page controls only (`src/lib/components/ui/`), no native selects, number, date or time inputs.
- The site and this repo are public: no personal notes or data in the code or in fixtures.
