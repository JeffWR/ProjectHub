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
- Canvas views (course animations, Swarm, Graph, War table) typeset too: `runCanvas` passes the
  context through `enableMath` (`src/lib/math/canvas.js`), and `fillText` then draws equations.
  A canvas that gets its context any other way must do the same. Data text that is shortened
  before drawing goes through `mathToText` first, so a cut never leaves LaTeX source.
- `tests/unit/math.test.js` fails when a page prints data text without RichText.

## Working on the code

- Before pushing: `npm run test:unit`, `npm run build`, `npm run e2e`.
- In-page controls only (`src/lib/components/ui/`), no native selects, number, date or time inputs.
- The site and this repo are public: no personal notes or data in the code or in fixtures.
