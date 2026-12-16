<script lang="ts">
	let { open = $bindable(false) }: { open?: boolean } = $props();

	let dialog: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});

	function handleBackdropClick(event: MouseEvent) {
		if (event.target === dialog) open = false;
	}
</script>

<dialog bind:this={dialog} onclose={() => (open = false)} onclick={handleBackdropClick} aria-label="Keyboard shortcuts">
	<div class="sheet">
		<header>
			<h2>Keyboard shortcuts</h2>
			<button class="close" onclick={() => (open = false)} aria-label="Close" title="Close">×</button>
		</header>

		<section>
			<h3>Playback</h3>
			<div class="rows">
				<p>
					<span class="keys"><kbd>K</kbd> <span class="or">or</span> <kbd>Space</kbd></span><span class="desc">
						Play · Pause
					</span>
				</p>
			</div>
		</section>

		<section>
			<h3>Seek</h3>
			<div class="rows">
				<p><span class="keys"><kbd>J</kbd></span><span class="desc">Back 10 seconds</span></p>
				<p><span class="keys"><kbd>L</kbd></span><span class="desc">Forward 10 seconds</span></p>
				<p><span class="keys"><kbd>H</kbd></span><span class="desc">Back 30 seconds</span></p>
				<p><span class="keys"><kbd>;</kbd></span><span class="desc">Forward 30 seconds</span></p>
			</div>
		</section>

		<section>
			<h3>Chapters</h3>
			<div class="rows">
				<p>
					<span class="keys"><kbd>S</kbd></span><span class="desc">
						Toggle skip on the hovered or focused chapter
					</span>
				</p>
			</div>
		</section>

		<section>
			<h3>Speed</h3>
			<div class="rows">
				<p>
					<span class="keys"><kbd>[</kbd> <span class="or">or</span> <kbd>,</kbd></span><span class="desc">−0.05×</span>
				</p>
				<p>
					<span class="keys"><kbd>]</kbd> <span class="or">or</span> <kbd>.</kbd></span><span class="desc">+0.05×</span>
				</p>
				<p><span class="keys"><kbd>Scroll</kbd></span><span class="desc">on the speed chip</span></p>
				<p><span class="keys"><kbd>Click</kbd></span><span class="desc">the speed chip for 1×</span></p>
			</div>
		</section>

		<section>
			<h3>Other</h3>
			<div class="rows">
				<p><span class="keys"><kbd>/</kbd></span><span class="desc">This sheet</span></p>
				<p><span class="keys"><kbd>Esc</kbd></span><span class="desc">Close</span></p>
			</div>
		</section>
	</div>
</dialog>

<style>
	dialog {
		width: min(26rem, calc(100vw - 2rem));
		padding: 0;
		border: 1px solid var(--color-border);
		border-radius: var(--radius);
		background: var(--color-surface-raised);
		color: var(--color-text);

		&::backdrop {
			background: oklch(0 0 0 / 0.6);
		}

		&[open] {
			animation: sheet-in 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);

			&::backdrop {
				animation: backdrop-in 0.2s ease-out;
			}
		}
	}

	.sheet {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		padding: var(--spacing-lg);

		& header {
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding-block-end: var(--spacing-sm);
			border-block-end: 1px solid var(--color-border);

			& h2 {
				margin: 0;
				font-size: 1.125rem;
			}
		}

		& section {
			display: grid;
			grid-template-columns: 5.5rem 1fr;
			column-gap: var(--spacing-md);
			align-items: start;

			& h3 {
				margin: 0;
				padding-block-start: 0.15rem;
				font-size: 0.75rem;
				font-weight: 600;
				text-transform: uppercase;
				letter-spacing: 0.05em;
				color: var(--color-text-muted);
			}

			& .rows {
				display: grid;
				gap: var(--spacing-xs);
			}

			& p {
				display: grid;
				grid-template-columns: 6.5rem 1fr;
				align-items: center;
				column-gap: var(--spacing-sm);
				margin: 0;
			}
		}

		& .keys {
			white-space: nowrap;
		}

		& .or {
			margin-inline: 0.15em;
			font-size: 0.75rem;
			color: var(--color-text-muted);
		}

		& .desc {
			color: var(--color-text-muted);
			font-size: 0.9rem;
		}

		& kbd {
			display: inline-block;
			min-width: 1.6rem;
			padding: 0.1em 0.45em;
			border: 1px solid var(--color-border);
			border-block-end-width: 2px;
			border-radius: 0.25rem;
			background: var(--color-surface);
			font-family: var(--font-mono);
			font-size: 0.8rem;
			text-align: center;
			color: var(--color-text);
		}
	}

	.close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		padding: 0;
		border: none;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--color-text-muted);
		font-size: 1.5rem;
		line-height: 1;
		cursor: pointer;

		&:hover {
			background: var(--color-surface);
			color: var(--color-text);
		}

		&:focus-visible {
			outline: 2px solid var(--color-accent);
			outline-offset: 2px;
		}
	}

	@keyframes sheet-in {
		from {
			opacity: 0;
			translate: 0 0.5rem;
			scale: 0.98;
		}
	}

	@keyframes backdrop-in {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		dialog[open],
		dialog[open]::backdrop {
			animation: none;
		}
	}
</style>
