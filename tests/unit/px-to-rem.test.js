import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toRem, pxToRem } from '../../scripts/px-to-rem.js';

test('sizes become rem, hairlines and names with px in them do not', () => {
	assert.equal(toRem('12px 1px -20px'), '0.75rem 1px -1.25rem');
	assert.equal(toRem('minmax(360px, 440px)'), 'minmax(22.5rem, 27.5rem)');
	assert.equal(toRem('calc(100vh - 68px)'), 'calc(100vh - 4.25rem)');
	assert.equal(toRem('url(a-16px.png) 16px'), 'url(a-16px.png) 1rem');
});

test('borders and shadows keep their px', () => {
	const run = (prop, value) => {
		const d = { prop, value };
		pxToRem().Declaration(d);
		return d.value;
	};
	assert.equal(run('border-left', '4px solid red'), '4px solid red');
	assert.equal(run('box-shadow', '0 8px 24px #000'), '0 8px 24px #000');
	assert.equal(run('border-radius', '16px'), '1rem');
});
