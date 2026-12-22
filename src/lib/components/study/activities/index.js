// Renderer registry: activity type -> component. A new activity type an agent starts
// emitting needs one component here and nothing else; unknown types show a fallback.
import Explain from './Explain.svelte';
import Mcq from './Mcq.svelte';
import Numeric from './Numeric.svelte';
import FreeText from './FreeText.svelte';

export const RENDERERS = { explain: Explain, mcq: Mcq, numeric: Numeric, text: FreeText };
