<script>
	// Shows a piece of text with its equations typeset. House rule: any text that comes from
	// data (notes, questions, tasks, reports, calendar) is shown with <RichText text={…} />,
	// never as a bare {…}, so LaTeX always renders. Notes in markdown use renderMarkdown.
	import { splitMath } from './split.js';
	import { typeset, loadTypeset } from './render.js';
	import './math.css';

	export let text = '';

	$: parts = splitMath(text);
	$: if (typeof window !== 'undefined' && parts.some((p) => p.tex != null)) loadTypeset();
</script>

<!-- prettier-ignore -->
{#each parts as p}{#if p.tex == null}{p.text}{:else if $typeset}{@html $typeset(p.tex, p.display, p.src)}{:else}{p.src}{/if}{/each}
