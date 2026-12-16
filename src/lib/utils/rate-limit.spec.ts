import { describe, expect, it, vi } from 'vitest';
import { rateLimit } from './rate-limit';

describe('rateLimit', () => {
	it('runs immediately on the first call', () => {
		const now = 0;
		const fn = vi.fn();
		const limited = rateLimit(fn, 80, () => now);

		limited('a');

		expect(fn).toHaveBeenCalledExactlyOnceWith('a');
	});

	it('drops calls that arrive within the wait window', () => {
		let now = 0;
		const fn = vi.fn();
		const limited = rateLimit(fn, 80, () => now);

		limited();
		now = 10;
		limited();
		now = 79.99;
		limited();

		expect(fn).toHaveBeenCalledTimes(1);
	});

	it('runs again once the wait window has passed', () => {
		let now = 0;
		const fn = vi.fn();
		const limited = rateLimit(fn, 80, () => now);

		limited();
		now = 80;
		limited(1, 2);
		now = 160;
		limited();

		expect(fn).toHaveBeenCalledTimes(3);
		expect(fn).toHaveBeenLastCalledWith();
		expect(fn).toHaveBeenCalledWith(1, 2);
	});

	it('measures the window from the last call that ran, not from dropped calls', () => {
		let now = 0;
		const fn = vi.fn();
		const limited = rateLimit(fn, 100, () => now);

		limited();
		now = 90;
		limited();
		now = 150;
		limited();

		// The third call is only 60ms after the dropped one but 150ms after the last run, so it goes through.
		expect(fn).toHaveBeenCalledTimes(2);
	});
});
