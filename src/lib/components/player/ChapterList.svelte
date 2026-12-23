<script lang="ts">
	import { groupChapters, type Chapter } from '#lib/utils/chapters.js';

	interface Props {
		chapters: Chapter[];
		activeIndex: number;
		/** Progress through the active chapter, from 0 to 1 */
		progress: number;
		onselect: (index: number) => void;
		/** The pointer moved onto a chapter, or off every chapter (`-1`) */
		onhover: (index: number) => void;
		/**
		 * A chapter gained keyboard focus, or lost it (`-1`). Focus that came from a mouse
		 * click is reported as `-1`, so pointer users are not outranked by their last click.
		 */
		onkeyboardfocus: (index: number) => void;
	}
	let { chapters, activeIndex, progress, onselect, onhover, onkeyboardfocus }: Props = $props();

	let list: HTMLOListElement | undefined = $state();

	const groups = $derived(groupChapters(chapters));
	/** How far playback has got through the active chapter, as a percentage with one decimal. */
	const percentLabel = $derived(`${(progress * 100).toFixed(1)}%`);

	// Keep the active chapter at the top of the list whenever it changes. The chapters themselves
	// are deliberately not read here: editing the text replaces them all, and marking a chapter
	// with S must not pull the reader back from wherever they have scrolled to.
	$effect(() => {
		if (!list || activeIndex < 0) return;

		const frame = requestAnimationFrame(() => scrollToActive());
		// Rows above the active one are still resizing during the font-size transition, so
		// re-measure once they have settled and correct the few pixels of drift.
		const timer = setTimeout(() => scrollToActive('auto'), 350);

		return () => {
			cancelAnimationFrame(frame);
			clearTimeout(timer);
		};
	});

	// A sub-item is parked just below its parent's sticky header so the section stays in view.
	function scrollToActive(behavior?: ScrollBehavior) {
		const active = list?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
		if (!list || !active) return;

		const header = active.classList.contains('sub')
			? active.closest('.group')?.querySelector<HTMLElement>('.chapter:not(.sub)')
			: null;
		const stickyOffset = header ? header.getBoundingClientRect().height : 0;
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		list.scrollTo({
			top: list.scrollTop + active.getBoundingClientRect().top - list.getBoundingClientRect().top - stickyOffset,
			behavior: behavior ?? (reduceMotion ? 'auto' : 'smooth'),
		});
	}

	function styleFor(chapter: Chapter): string {
		return chapter.index === activeIndex ? `--progress: ${(progress * 100).toFixed(2)}%` : '';
	}
</script>

<ol class="chapters" bind:this={list}>
	{#each groups as group (group.header?.index ?? -1)}
		<li class="group">
			{#if group.header}
				{@render chapterButton(group.header)}
			{/if}
			{#if group.items.length > 0}
				<ol class="subitems">
					{#each group.items as chapter (chapter.index)}
						<li>{@render chapterButton(chapter)}</li>
					{/each}
				</ol>
			{/if}
		</li>
	{/each}
</ol>

{#snippet chapterButton(chapter: Chapter)}
	<button
		class="chapter"
		class:sub={chapter.isSubItem}
		class:active={chapter.index === activeIndex}
		class:skipped={chapter.isSkipped}
		data-index={chapter.index}
		aria-current={chapter.index === activeIndex ? 'true' : undefined}
		style={styleFor(chapter)}
		onclick={() => onselect(chapter.index)}
		onmouseenter={() => onhover(chapter.index)}
		onmouseleave={() => onhover(-1)}
		onfocus={(event) => onkeyboardfocus(event.currentTarget.matches(':focus-visible') ? chapter.index : -1)}
		onblur={() => onkeyboardfocus(-1)}
	>
		<span class="time">{chapter.timestamp}</span>
		<span class="title">{chapter.title}</span>
		{#if chapter.index === activeIndex}
			<span class="percent">{percentLabel}</span>
		{/if}
	</button>
{/snippet}

<style>
	.chapters {
		--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);

		list-style: none;
		margin: 0;
		padding: 0 var(--spacing-sm) 0 0;
		overflow-y: auto;
		min-height: 0;

		/* A full-height spacer so even the final chapters can scroll up to the top. */
		&::after {
			content: '';
			display: block;
			height: calc(100% + 3rem);
		}
	}

	/* Top-level chapters stick while their sub-items scroll past. */
	.group > .chapter {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--color-bg);
	}

	.subitems {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.chapter {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: baseline;
		column-gap: var(--spacing-sm);
		width: 100%;
		padding: 0.3rem 0.6rem;
		border: none;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--color-text);
		font: inherit;
		font-size: 1rem;
		line-height: 1.5;
		text-align: start;
		cursor: pointer;
		transition:
			font-size 0.3s var(--ease-out),
			color 0.3s ease;

		/* Track behind the text */
		&::before {
			content: '';
			position: absolute;
			inset: 0;
			z-index: -1;
			border-radius: inherit;
			background: color-mix(in oklch, var(--color-accent) 10%, transparent);
			opacity: 0;
			transition: opacity 0.3s ease;
		}

		/* Progress fill, grows from the inline-start edge */
		&::after {
			content: '';
			position: absolute;
			inset-block: 0;
			inset-inline-start: 0;
			z-index: -1;
			width: 0;
			border-radius: inherit;
			background: color-mix(in oklch, var(--color-accent) 25%, transparent);
			transition: width 0.4s var(--ease-out);
		}

		&:not(.active)::after {
			transition-duration: 0.2s;
		}

		&:hover::before {
			opacity: 1;
		}

		/* Keyboard focus gets a ring; pointer users already have the hover tint. */
		&:focus-visible {
			outline: 2px solid var(--color-accent);
			outline-offset: -2px;
		}

		&.sub {
			padding-inline-start: 1.75rem;
			font-size: 0.875rem;
		}

		&.skipped:not(.active) {
			color: var(--color-text-muted);
		}

		&.active {
			/* A third column holds the percentage. */
			grid-template-columns: auto 1fr auto;
			font-size: 1.25rem;
			color: var(--color-chapter-active);

			&.sub {
				font-size: 1.09375rem;
			}

			&::before {
				opacity: 1;
			}

			&::after {
				width: var(--progress, 0%);
			}
		}

		/* How far playback has got through the active chapter, in its bottom inline-end corner.
		   Aligned to the bottom edge rather than the baseline, so it stays in the corner when
		   the title wraps onto further lines. */
		& .percent {
			align-self: end;
			/* As wide as `100.0%`, so the title does not re-wrap as the number grows. */
			min-width: 6ch;
			font-family: var(--font-mono);
			font-size: 12px;
			font-variant-numeric: tabular-nums;
			text-align: end;
			white-space: nowrap;
			color: var(--color-accent-dim);
		}

		& .time {
			font-family: var(--font-mono);
			font-size: 0.85em;
			font-variant-numeric: tabular-nums;
			color: var(--color-text-muted);
		}

		&.active .time {
			color: inherit;
		}

		& .title {
			overflow-wrap: anywhere;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.chapter,
		.chapter::before,
		.chapter::after {
			transition: none;
		}
	}
</style>
