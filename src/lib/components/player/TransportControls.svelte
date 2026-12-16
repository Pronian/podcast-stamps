<script lang="ts">
	/*
	 * Icons follow the Tabler "rewind-forward-N" construction: a full ring with an open
	 * right-angle arrowhead, and digits drawn as stroked paths so they never depend on
	 * the viewer's fonts. The back buttons are the same drawing mirrored.
	 */
	interface Props {
		playing: boolean;
		/** Seek by a relative number of seconds */
		onseek: (delta: number) => void;
		ontoggle: () => void;
	}
	let { playing, onseek, ontoggle }: Props = $props();
</script>

{#snippet skipIcon(seconds: 10 | 30, back: boolean)}
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<!-- Only the ring and arrowhead are mirrored; the digits always read left to right. -->
		<g transform={back ? 'scale(-1 1) translate(-24 0)' : undefined}>
			<path
				d="M20.889 7.556C19.33 4.267 15.93 2 12 2C6.477 2 2 6.477 2 12C2 17.523 6.477 22 12 22C17.523 22 22 17.523 22 12"
			/>
			<path d="M22 4V8H18" />
		</g>
		<!-- Digits shrunk toward the centre so they keep a clear gap from the ring on a 1× display. -->
		<g transform="translate(12 12) scale(0.84) translate(-12 -12)">
			{#if seconds === 10}
				<path d="M9 16V9L7 9.53" />
				<path d="M17 12C17 10 16 8.5 14.5 8.5C13 8.5 12 10 12 12C12 14 13 15.5 14.5 15.5C16 15.5 17 14 17 12Z" />
			{:else}
				<path
					d="M6.4 9.8C6.8 8.9 7.5 8.5 8.3 8.6C9.3 8.7 10 9.4 10 10.3C10 11.3 9.1 12 7.9 12.2C9.3 12.3 10.1 12.8 10.1 13.9C10.1 15 9.3 15.7 8.2 15.6C7.4 15.5 6.8 15.3 6.4 14.9"
				/>
				<path d="M18 12C18 10 17 8.5 15.5 8.5C14 8.5 13 10 13 12C13 14 14 15.5 15.5 15.5C17 15.5 18 14 18 12Z" />
			{/if}
		</g>
	</svg>
{/snippet}

<div class="transport" role="group" aria-label="Playback controls">
	<button class="skip" onclick={() => onseek(-30)} aria-label="Back 30 seconds" title="Back 30 seconds">
		{@render skipIcon(30, true)}
	</button>
	<button class="skip" onclick={() => onseek(-10)} aria-label="Back 10 seconds" title="Back 10 seconds">
		{@render skipIcon(10, true)}
	</button>
	<button
		class="play-pause"
		onclick={ontoggle}
		aria-label={playing ? 'Pause' : 'Play'}
		title={playing ? 'Pause' : 'Play'}
	>
		{#if playing}
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<rect x="7" y="5" width="3.5" height="14" rx="1" />
				<rect x="13.5" y="5" width="3.5" height="14" rx="1" />
			</svg>
		{:else}
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M8 5.5v13a.6.6 0 0 0 .9.5l10.4-6.5a.6.6 0 0 0 0-1L8.9 5a.6.6 0 0 0-.9.5z" />
			</svg>
		{/if}
	</button>
	<button class="skip" onclick={() => onseek(10)} aria-label="Forward 10 seconds" title="Forward 10 seconds">
		{@render skipIcon(10, false)}
	</button>
	<button class="skip" onclick={() => onseek(30)} aria-label="Forward 30 seconds" title="Forward 30 seconds">
		{@render skipIcon(30, false)}
	</button>
</div>

<style>
	.transport {
		display: flex;
		align-items: center;
		gap: var(--spacing-xs);
	}

	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		padding: 0;
		border: none;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--color-text);
		cursor: pointer;
		transition:
			background-color 0.15s,
			color 0.15s,
			scale 0.1s;

		&:hover {
			background: var(--color-surface-raised);
		}

		&:active {
			scale: 0.92;
		}

		&:focus-visible {
			outline: 2px solid var(--color-accent);
			outline-offset: 2px;
		}
	}

	.play-pause {
		color: var(--color-accent);

		&:hover {
			background: color-mix(in oklch, var(--color-accent), transparent 85%);
		}
	}

	.skip svg {
		width: 2.25rem;
		height: 2.25rem;
		overflow: visible;

		& path {
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
	}

	.play-pause svg {
		width: 2rem;
		height: 2rem;

		& path,
		& rect {
			fill: currentColor;
		}
	}
</style>
