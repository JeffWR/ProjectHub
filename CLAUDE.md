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

## Design rules (Jeff, 2027-01-01)

- No scroll bars, vertical or horizontal. `src/routes/+layout.svelte` hides them for the whole site;
  don't style one back in. Things still scroll, so let content that continues be cut off visibly.
- No emoji in designs: words or line icons (lucide). That includes text an AI writes for the page.
- Use the space. On a wide screen put an explanation beside what it shows, not in a thin column.
- Learning should feel effortless to use: test what someone knows, never how well they type or
  find their way around. No copying and pasting answers.

## Working on the code

- Before pushing: `npm run test:unit`, `npm run build`, `npm run e2e`.
- In-page controls only (`src/lib/components/ui/`), no native selects, number, date or time inputs.
- The site and this repo are public: no personal notes or data in the code or in fixtures.
