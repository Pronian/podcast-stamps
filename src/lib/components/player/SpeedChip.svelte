<script lang="ts">
	import type { Action } from 'svelte/action';

	interface Props {
		speed: number;
		/** Adjust the speed by one step; the owner decides how large a step is and how often it may happen */
		onstep: (direction: 1 | -1) => void;
		onreset: () => void;
	}
	let { speed, onstep, onreset }: Props = $props();

	/**
	 * `wheel` needs a non-passive listener so `preventDefault()` can stop the
	 * page from scrolling while the speed is being adjusted.
	 */
	const nonPassiveWheel: Action<HTMLElement, (event: WheelEvent) => void> = (node, handler) => {
		node.addEventListener('wheel', handler, { passive: false });

		return {
			update(next) {
				node.removeEventListener('wheel', handler);
				node.addEventListener('wheel', next, { passive: false });
				handler = next;
			},
			destroy() {
				node.removeEventListener('wheel', handler);
			},
		};
	};

	function handleWheel(event: WheelEvent) {
		event.preventDefault();
		if (event.deltaY === 0) return;
		onstep(event.deltaY < 0 ? 1 : -1);
	}
</script>

<button
	class="chip"
	use:nonPassiveWheel={handleWheel}
	onclick={onreset}
	aria-label="Playback speed {speed.toFixed(2)}×. Scroll to change, click to reset to 1×."
	title="Scroll to change speed · click for 1×"
>
	{speed.toFixed(2)}×
</button>

<style>
	.chip {
		min-width: 4rem;
		padding: var(--spacing-xs) var(--spacing-sm);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		text-align: center;
		cursor: pointer;
		transition:
			border-color 0.15s,
			background-color 0.15s;

		&:hover {
			border-color: var(--color-accent);
			background: color-mix(in oklch, var(--color-accent), transparent 85%);
		}

		&:active {
			background: color-mix(in oklch, var(--color-accent), transparent 70%);
		}

		&:focus-visible {
			outline: 2px solid var(--color-accent);
			outline-offset: 2px;
		}
	}
</style>
