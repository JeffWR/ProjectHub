// Svelte action for in-page popups (Picker menu, DateField calendar): moves the popup to
// <body> so a card's overflow or blur can never clip it or paint over it, and keeps it
// pinned under its trigger (or above it when there is no room below).
export function float(node, anchor) {
	document.body.appendChild(node);
	node.style.position = 'fixed';
	node.style.zIndex = '1100';
	const place = () => {
		if (!anchor?.isConnected) return;
		const r = anchor.getBoundingClientRect();
		const h = node.offsetHeight;
		const below = innerHeight - r.bottom - 8;
		const top = below < h && r.top > below ? r.top - h - 6 : r.bottom + 6;
		const left = Math.min(r.left, innerWidth - node.offsetWidth - 8);
		node.style.top = `${Math.max(8, top)}px`;
		node.style.left = `${Math.max(8, left)}px`;
		if (node.dataset.match) node.style.minWidth = `${r.width}px`;
	};
	place();
	addEventListener('scroll', place, true);
	addEventListener('resize', place);
	return {
		update(a) {
			anchor = a;
			place();
		},
		destroy() {
			removeEventListener('scroll', place, true);
			removeEventListener('resize', place);
			node.remove();
		}
	};
}
