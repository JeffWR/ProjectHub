// PostCSS plugin: sizes written in px in any page or component come out as rem, so the whole
// site grows together with the root font size on a big monitor (see --ui in +layout.svelte).
// At the normal root size of 16px the result is identical to the px that was written.
// Hairlines (under 4px), borders, shadows and filters stay in px, and so do media queries.
const KEEP = /^(border(-(top|right|bottom|left))?(-width)?|outline.*|box-shadow|text-shadow|letter-spacing|filter|(-webkit-)?backdrop-filter|--shadow)$/;

/** '12px 1px' -> '0.75rem 1px' */
export const toRem = (value) =>
	value.replace(/(url\([^)]*\)|"[^"]*"|'[^']*')|(?<![\w.#-])(-?)(\d*\.?\d+)px\b/g, (all, skip, sign, n) =>
		skip || +n < 4 ? all : `${sign}${+(n / 16).toFixed(5)}rem`
	);

export const pxToRem = () => ({
	postcssPlugin: 'px-to-rem',
	Declaration(decl) {
		if (KEEP.test(decl.prop) || !decl.value.includes('px')) return;
		const v = toRem(decl.value);
		if (v !== decl.value) decl.value = v;
	}
});
pxToRem.postcss = true;
