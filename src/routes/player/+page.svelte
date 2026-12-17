<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import ChapterList from '#lib/components/player/ChapterList.svelte';
	import ShortcutsDialog from '#lib/components/player/ShortcutsDialog.svelte';
	import SpeedChip from '#lib/components/player/SpeedChip.svelte';
	import TransportControls from '#lib/components/player/TransportControls.svelte';
	import {
		chapterProgress,
		findActiveChapterIndex,
		findNextUnskippedIndex,
		formatTimestamp,
		isChosenToPlay,
		parseChapters,
		setChapterMarked,
		unskippedProgressPercent,
	} from '#lib/utils/chapters.js';
	import { PLAYER_CHAPTERS_KEY, loadChapters, loadSpeed, saveChapters, saveSpeed } from '#lib/utils/player-storage.js';
	import { rateLimit } from '#lib/utils/rate-limit.js';

	const MIN_SPEED = 0.25;
	const MAX_SPEED = 4;
	const SPEED_STEP = 0.05;
	const SPEED_STEP_INTERVAL_MS = 50;
	/** Moving further than this between two ticks can only be the result of a seek. */
	const SEEK_JUMP_SECONDS = 1.5;
	/** After the video ends, a restart that lands this close to the start counts as natural playback. */
	const RESTART_WINDOW_SECONDS = 0.5;

	const SEEK_KEYS: Record<string, number> = { KeyJ: -10, KeyL: 10, KeyH: -30, Semicolon: 30 };
	const SPEED_KEYS: Record<string, 1 | -1> = { BracketLeft: -1, Comma: -1, BracketRight: 1, Period: 1 };
	const TYPING_TARGET_SELECTOR = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

	function clampSpeed(value: number): number {
		const rounded = Math.round(value * 100) / 100;
		return Math.min(MAX_SPEED, Math.max(MIN_SPEED, rounded));
	}

	let chaptersText = $state(browser ? loadChapters() : '');
	let parsed = $derived(parseChapters(chaptersText));
	let skippedCount = $derived(parsed.chapters.filter((chapter) => chapter.isSkipped).length);
	let stats = $derived(
		[
			`${parsed.chapters.length} ${parsed.chapters.length === 1 ? 'chapter' : 'chapters'}`,
			skippedCount > 0 ? `${skippedCount} skip marked` : '',
			parsed.ignored > 0 ? `${parsed.ignored} ${parsed.ignored === 1 ? 'line' : 'lines'} ignored` : '',
		]
			.filter(Boolean)
			.join(' · '),
	);

	let objectUrl = $state('');
	let fileName = $state('');
	let duration = $state(0);
	let currentTime = $state(0);
	let isPlaying = $state(false);
	let playbackRate = $state(clampSpeed(browser ? (loadSpeed() ?? 1) : 1));
	let shortcutsOpen = $state(false);
	let dragOver = $state(false);

	// The chapter `S` marks or unmarks for skipping.
	let hoveredChapter = $state(-1);
	let keyboardFocusedChapter = $state(-1);
	/** Keyboard focus outranks the pointer, so a keyboard user is not hijacked by a resting mouse. */
	let skipToggleTarget = $derived(keyboardFocusedChapter >= 0 ? keyboardFocusedChapter : hoveredChapter);

	let video: HTMLVideoElement | undefined = $state();
	let fileInput: HTMLInputElement | undefined = $state();

	let hasVideo = $derived(objectUrl !== '');
	let activeIndex = $derived(findActiveChapterIndex(parsed.chapters, currentTime));
	let activeProgress = $derived(
		activeIndex >= 0 ? chapterProgress(parsed.chapters, activeIndex, currentTime, duration) : 0,
	);
	let progressPercent = $derived(duration > 0 ? (currentTime / duration) * 100 : 0);
	// The same position with every chapter marked for skipping counted as zero length.
	// Only worth showing when it can differ from the plain position.
	let unskippedPercent = $derived(
		skippedCount > 0 ? unskippedProgressPercent(parsed.chapters, currentTime, duration) : null,
	);

	let columnEl: HTMLElement | undefined = $state();
	let chromeEl: HTMLElement | undefined = $state();

	/** Intrinsic width / height of the loaded video. */
	let videoAspect = $state(16 / 9);
	/** Rendered size of the video element: as large as the column allows, aspect ratio preserved. */
	let videoSize = $state({ width: 0, height: 0 });

	// The video fills the space the column leaves beneath the header and above the controls.
	// Re-measured whenever the column, the controls or the video's aspect ratio change.
	$effect(() => {
		if (!columnEl || !chromeEl) return;
		const aspect = videoAspect;
		const stacked = window.matchMedia('(width < 48rem)');

		const fit = () => {
			const gap = parseFloat(getComputedStyle(columnEl!).rowGap) || 0;
			const availableHeight = stacked.matches ? Infinity : columnEl!.clientHeight - chromeEl!.offsetHeight - gap;
			const scale = Math.max(0, Math.min(columnEl!.clientWidth / aspect, availableHeight));
			videoSize = { width: Math.floor(scale * aspect), height: Math.floor(scale) };
		};

		fit();
		const observer = new ResizeObserver(fit);
		observer.observe(columnEl);
		observer.observe(chromeEl);
		return () => observer.disconnect();
	});

	// Persistence
	$effect(() => saveChapters(chaptersText));
	$effect(() => saveSpeed(playbackRate));
	$effect(() => {
		if (video) video.playbackRate = playbackRate;
	});

	// Picks up chapters handed off from the generator in another tab.
	$effect(() => {
		const onStorage = (event: StorageEvent) => {
			if (event.key === PLAYER_CHAPTERS_KEY && event.newValue !== null) chaptersText = event.newValue;
		};
		window.addEventListener('storage', onStorage);
		return () => window.removeEventListener('storage', onStorage);
	});

	onMount(() => {
		return () => {
			stopLoop();
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	});

	/*
	 * Skip engine. Playback is sampled every animation frame while playing (and on every
	 * `timeupdate`, which keeps working in background tabs). A chapter is skipped only when
	 * playback walks into it; arriving by seek — a chapter click, the skip buttons, the native
	 * scrubber — is an explicit choice to play it, until playback leaves that chapter. Sub-items
	 * are skipped along with a marked parent, and playing that parent by choice covers them too.
	 */
	let previousTime = 0;
	let lastActiveIndex = -1;
	let optedInIndex = -1;
	let seekRequested = false;
	let restartPending = false;
	let frameId = 0;

	function tick() {
		if (!video) return;

		const time = video.currentTime;
		let jumped =
			seekRequested || video.seeking || Math.abs(time - previousTime) > SEEK_JUMP_SECONDS * Math.max(1, playbackRate);
		if (restartPending) {
			restartPending = false;
			if (time < RESTART_WINDOW_SECONDS) jumped = false;
		}
		previousTime = time;
		seekRequested = false;
		currentTime = time;

		const index = findActiveChapterIndex(parsed.chapters, time);
		if (index === lastActiveIndex) return;

		const chapter = parsed.chapters[index];
		if (jumped) {
			optedInIndex = chapter?.isSkipped ? index : -1;
		} else if (chapter?.isSkipped && !video.paused && !isChosenToPlay(parsed.chapters, index, optedInIndex)) {
			const next = findNextUnskippedIndex(parsed.chapters, index);
			if (next === -1) video.pause();
			seekTo(next === -1 ? video.duration : parsed.chapters[next].start);
		}
		lastActiveIndex = index;
	}

	function startLoop() {
		stopLoop();
		const step = () => {
			tick();
			frameId = requestAnimationFrame(step);
		};
		frameId = requestAnimationFrame(step);
	}

	function stopLoop() {
		cancelAnimationFrame(frameId);
		frameId = 0;
	}

	function togglePlayback() {
		if (!video) return;
		if (video.paused) void video.play();
		else video.pause();
	}

	function seekBy(delta: number) {
		if (!video) return;
		seekTo(video.currentTime + delta);
	}

	function seekTo(time: number) {
		if (!video || Number.isNaN(video.duration)) return;
		seekRequested = true;
		video.currentTime = Math.min(Math.max(0, time), video.duration);
	}

	function selectChapter(index: number) {
		const chapter = parsed.chapters[index];
		if (chapter) seekTo(chapter.start);
	}

	/** Marks the hovered or keyboard-focused chapter for skipping, or unmarks it. */
	function toggleChapterSkip() {
		const index = skipToggleTarget;
		if (index < 0) return;
		chaptersText = setChapterMarked(chaptersText, parsed.chapters, index, !parsed.chapters[index]?.isMarked);
	}

	function setSpeed(value: number) {
		playbackRate = clampSpeed(value);
	}

	// Wheel and keyboard share one limiter so neither can change the speed faster than this.
	const stepSpeed = rateLimit(
		(direction: 1 | -1) => setSpeed(playbackRate + direction * SPEED_STEP),
		SPEED_STEP_INTERVAL_MS,
	);

	function handleRateChange() {
		if (!video) return;
		const rate = clampSpeed(video.playbackRate);
		if (rate !== playbackRate) playbackRate = rate;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;

		const target = event.target instanceof HTMLElement ? event.target : null;
		// `S` acts on the chapter under the pointer even while a text field still has focus:
		// right after pasting the chapters, hovering a row and pressing S is the next thing to do.
		const sOverChapter = event.code === 'KeyS' && hoveredChapter >= 0;
		if (!sOverChapter && target?.closest(TYPING_TARGET_SELECTOR)) return;

		if (shortcutsOpen) {
			if (event.code === 'Slash') {
				event.preventDefault();
				shortcutsOpen = false;
			}
			return;
		}

		if (event.code === 'Slash') {
			event.preventDefault();
			shortcutsOpen = true;
			return;
		}

		if (event.code === 'Space') {
			// The native player and focused buttons handle Space themselves.
			if (target?.closest('button, a, video')) return;
			event.preventDefault();
			if (!event.repeat) togglePlayback();
			return;
		}

		if (event.code === 'KeyK') {
			if (!event.repeat) togglePlayback();
			return;
		}

		if (event.code === 'KeyS') {
			event.preventDefault();
			if (!event.repeat) toggleChapterSkip();
			return;
		}

		const seekDelta = SEEK_KEYS[event.code];
		if (seekDelta !== undefined) {
			if (!event.repeat) seekBy(seekDelta);
			return;
		}

		const speedDirection = SPEED_KEYS[event.code];
		if (speedDirection !== undefined) stepSpeed(speedDirection);
	}

	function loadFile(file: File) {
		const url = URL.createObjectURL(file);
		if (objectUrl) URL.revokeObjectURL(objectUrl);
		objectUrl = url;
		fileName = file.name;
		duration = 0;
		currentTime = 0;
		isPlaying = false;
		stopLoop();
		previousTime = 0;
		lastActiveIndex = -1;
		optedInIndex = -1;
		restartPending = false;
	}

	function handleFileChange() {
		const file = fileInput?.files?.[0];
		if (fileInput) fileInput.value = '';
		if (file) loadFile(file);
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		dragOver = false;
		const file = event.dataTransfer?.files?.[0];
		if (file) loadFile(file);
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<main class="player">
	<header class="topbar">
		<h1>Chapter Player</h1>
		{#if hasVideo}
			<button class="change" onclick={() => fileInput?.click()}>Change video</button>
		{/if}
		<a class="nav" href={resolve('/')}>Generator</a>
		<button
			class="help"
			onclick={() => (shortcutsOpen = true)}
			aria-label="Keyboard shortcuts"
			title="Keyboard shortcuts (/)"
		>
			?
		</button>
	</header>

	<div class="workspace">
		<section
			class="video-col"
			class:drag-over={dragOver}
			aria-label="Video"
			ondragover={(event) => event.preventDefault()}
			ondragenter={() => (dragOver = true)}
			ondragleave={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) dragOver = false;
			}}
			ondrop={handleDrop}
			bind:this={columnEl}
		>
			<div class="stage" class:empty={!hasVideo}>
				{#if hasVideo}
					<!-- Local files have no caption tracks to offer; the browser's native controls are the only UI. -->
					<!-- svelte-ignore a11y_media_has_caption -->
					<video
						bind:this={video}
						src={objectUrl}
						controls
						preload="metadata"
						style:width={videoSize.width ? `${videoSize.width}px` : undefined}
						style:height={videoSize.height ? `${videoSize.height}px` : undefined}
						onplay={() => {
							isPlaying = true;
							lastActiveIndex = -1;
							startLoop();
						}}
						onpause={() => {
							isPlaying = false;
							stopLoop();
							tick();
						}}
						onended={() => {
							restartPending = true;
							optedInIndex = -1;
						}}
						ontimeupdate={() => tick()}
						onloadedmetadata={() => {
							duration = video?.duration ?? 0;
							if (video?.videoWidth && video.videoHeight) {
								videoAspect = video.videoWidth / video.videoHeight;
							}
							if (video) video.playbackRate = playbackRate;
						}}
						onratechange={handleRateChange}
					></video>
				{:else}
					<div class="dropzone">
						<button class="browse" onclick={() => fileInput?.click()}>Browse for video</button>
						<p>or drop a video or audio file here</p>
					</div>
				{/if}
			</div>
			<input type="file" accept="video/*,audio/*" hidden bind:this={fileInput} onchange={handleFileChange} />

			{#if hasVideo}
				<div class="chrome" bind:this={chromeEl}>
					<div class="meta">
						<span class="name" title={fileName}>{fileName}</span>
						{#if duration > 0}
							<span class="clock">
								<span class="current">{formatTimestamp(currentTime)}</span> / {formatTimestamp(duration)}
								<span class="percent">
									({progressPercent.toFixed(1)}%{#if unskippedPercent !== null}, including skipped {unskippedPercent.toFixed(
											1,
										)}%{/if})
								</span>
							</span>
						{/if}
					</div>
					<div class="controls">
						<div class="transport">
							<TransportControls playing={isPlaying} onseek={seekBy} ontoggle={togglePlayback} />
						</div>
						<div class="speed">
							<SpeedChip speed={playbackRate} onstep={stepSpeed} onreset={() => setSpeed(1)} />
						</div>
					</div>
				</div>
			{/if}
		</section>

		<section class="chapters-col" aria-label="Chapters">
			<div class="list-wrap">
				{#if parsed.chapters.length > 0}
					<ChapterList
						chapters={parsed.chapters}
						{activeIndex}
						progress={activeProgress}
						onselect={selectChapter}
						onhover={(index) => (hoveredChapter = index)}
						onkeyboardfocus={(index) => (keyboardFocusedChapter = index)}
					/>
				{:else}
					<p class="empty">Paste a chapter list below — it shows up here as you type.</p>
				{/if}
			</div>
		</section>
	</div>

	<section class="editor">
		<div class="editor-head">
			<label for="chapters">Chapters</label>
			{#if parsed.chapters.length > 0}
				<span class="stats">{stats}</span>
			{/if}
		</div>
		<textarea
			id="chapters"
			bind:value={chaptersText}
			spellcheck="false"
			placeholder="00:00:27 🙎‍♂️ Intro and personal life updates&#10;  00:00:36 - Holiday shopping for a three-year-old&#10;00:09:36 💩 Stage Tour impressions and launch problems"
		></textarea>
	</section>
</main>

<ShortcutsDialog bind:open={shortcutsOpen} />

<style>
	.player {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		gap: var(--spacing-md);
		height: 100dvh;
		max-width: 100rem;
		margin-inline: auto;
		padding: var(--spacing-md) var(--spacing-lg);
	}

	.topbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-md);

		& h1 {
			margin: 0;
			font-size: 1.25rem;
			color: var(--color-accent);
		}

		& .change {
			flex-shrink: 0;
			padding: var(--spacing-xs) var(--spacing-md);
			border: 1px solid var(--color-border);
			border-radius: var(--radius-sm);
			background: transparent;
			color: var(--color-text);
			font-size: 0.8rem;
			font-weight: 600;
			white-space: nowrap;
			cursor: pointer;
			transition:
				border-color 0.15s,
				background-color 0.15s;

			&:hover {
				border-color: var(--color-accent);
				background: color-mix(in oklch, var(--color-accent), transparent 85%);
			}
		}

		& .nav {
			margin-inline-start: auto;
			padding: var(--spacing-xs) var(--spacing-md);
			border: 1px solid var(--color-border);
			border-radius: var(--radius-sm);
			color: var(--color-text);
			font-size: 0.85rem;
			font-weight: 600;
			text-decoration: none;
			transition:
				border-color 0.15s,
				background-color 0.15s;

			&:hover {
				border-color: var(--color-accent);
				background: color-mix(in oklch, var(--color-accent), transparent 85%);
			}
		}

		& .help {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 2rem;
			height: 2rem;
			padding: 0;
			border: 1px solid var(--color-border);
			border-radius: 50%;
			background: transparent;
			color: var(--color-text-muted);
			font-size: 0.9rem;
			font-weight: 700;
			cursor: pointer;
			transition:
				border-color 0.15s,
				color 0.15s;

			&:hover {
				border-color: var(--color-accent);
				color: var(--color-accent);
			}
		}
	}

	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: var(--spacing-lg);
		min-height: 0;
	}

	.video-col {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		min-width: 0;
		min-height: 0;
	}

	.stage {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		border-radius: var(--radius);

		/* Only the empty state stretches to fill the column; with a video it hugs the fitted element. */
		&.empty {
			flex: 1;
			min-height: 0;
			overflow: hidden;
		}

		& video {
			display: block;
			max-width: 100%;
			border-radius: var(--radius);
			background: #000;
		}
	}

	.dropzone {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-sm);
		align-self: stretch;
		width: 100%;
		border: 1px dashed var(--color-border);
		border-radius: var(--radius);
		background: var(--color-surface);
		transition:
			border-color 0.15s,
			background-color 0.15s;

		& p {
			margin: 0;
			color: var(--color-text-muted);
			font-size: 0.9rem;
		}
	}

	.drag-over .dropzone {
		border-color: var(--color-accent);
		background: color-mix(in oklch, var(--color-accent), transparent 90%);
	}

	.drag-over .stage:has(video) {
		outline: 2px dashed var(--color-accent);
		outline-offset: -2px;
	}

	.browse {
		padding: var(--spacing-sm) var(--spacing-xl);
		border: none;
		border-radius: var(--radius);
		background: var(--color-accent);
		color: #000;
		font-size: 1rem;
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color 0.15s,
			scale 0.1s;

		&:hover {
			background: var(--color-accent-hover);
			scale: 1.02;
		}

		&:active {
			scale: 0.98;
		}

		&:focus-visible {
			outline: 2px solid var(--color-text);
			outline-offset: 2px;
		}
	}

	.chrome {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.meta {
		display: flex;
		align-items: center;
		gap: var(--spacing-md);
		min-width: 0;
		font-size: 0.85rem;

		& .name {
			flex: 1;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-family: var(--font-mono);
		}

		& .clock {
			flex-shrink: 0;
			font-family: var(--font-mono);
			font-variant-numeric: tabular-nums;
			color: var(--color-text-muted);
			white-space: nowrap;

			& .current {
				color: var(--color-text);
			}

			& .percent {
				color: var(--color-accent-dim);
			}
		}
	}

	.controls {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;

		& .transport {
			grid-column: 2;
		}

		& .speed {
			grid-column: 3;
			justify-self: end;
		}
	}

	.chapters-col {
		min-width: 0;
		min-height: 0;

		& .list-wrap {
			display: flex;
			flex-direction: column;
			height: 100%;
			min-height: 0;
			border-block: 1px solid var(--color-border);
		}

		& .empty {
			margin: auto;
			padding: var(--spacing-lg);
			color: var(--color-text-muted);
			text-align: center;
		}
	}

	.editor {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);

		& .editor-head {
			display: flex;
			align-items: baseline;
			justify-content: space-between;
		}

		& label {
			font-weight: 600;
			font-size: 0.875rem;
			text-transform: uppercase;
			letter-spacing: 0.05em;
			color: var(--color-text-muted);
		}

		& .stats {
			font-family: var(--font-mono);
			font-size: 0.75rem;
			color: var(--color-text-muted);
		}

		& textarea {
			width: 100%;
			height: 10rem;
			padding: var(--spacing-md);
			border: 1px solid var(--color-border);
			border-radius: var(--radius);
			background: var(--color-surface);
			color: var(--color-text);
			font-family: var(--font-mono);
			font-size: 0.85rem;
			line-height: 1.7;
			resize: vertical;
			transition: border-color 0.2s;

			&:focus {
				outline: none;
				border-color: var(--color-accent);
			}

			&::placeholder {
				color: color-mix(in oklch, var(--color-text-muted), transparent 40%);
			}
		}
	}

	@media (width < 48rem) {
		.player {
			height: auto;
			min-height: 100dvh;
		}

		.workspace {
			grid-template-columns: 1fr;
		}

		.chapters-col .list-wrap {
			height: auto;
			max-height: 50dvh;
		}
	}
</style>
