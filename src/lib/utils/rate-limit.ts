/**
 * Wraps `fn` so it runs immediately, after which further calls are ignored until
 * `wait` milliseconds have passed. Unlike a throttle with a trailing call, calls
 * that arrive during the lockout are dropped rather than deferred.
 */
export function rateLimit<A extends unknown[]>(
	fn: (...args: A) => void,
	wait: number,
	now: () => number = () => performance.now(),
): (...args: A) => void {
	let lastCall = Number.NEGATIVE_INFINITY;

	return (...args: A) => {
		const time = now();
		if (time - lastCall < wait) return;
		lastCall = time;
		fn(...args);
	};
}
