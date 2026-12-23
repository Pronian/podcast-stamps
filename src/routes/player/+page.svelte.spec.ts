import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';

const SAMPLE = [
	'00:00:27 🙎‍♂️ Intro and personal life updates',
	'  00:00:36 - Holiday shopping for a three-year-old',
	'00:09:36 💩 Stage Tour impressions and launch problems',
	'00:38:25 🎲 Extraction genre and PvE modes',
	'  00:45:01 - 💩 Call of Duty DMZ PvE mode and PvP fragmentation',
	'  00:54:13 - Marathon PvE/roguelike approach',
].join('\n');

/** Builds a silent 16-bit mono WAV so the tests get a real, seekable media element. */
function makeSilentWav(seconds: number): File {
	const sampleRate = 8000;
	const bytesPerSample = 2;
	const dataSize = seconds * sampleRate * bytesPerSample;
	const buffer = new ArrayBuffer(44 + dataSize);
	const view = new DataView(buffer);
	const writeText = (offset: number, text: string) => {
		for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
	};

	writeText(0, 'RIFF');
	view.setUint32(4, 36 + dataSize, true);
	writeText(8, 'WAVE');
	writeText(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * bytesPerSample, true);
	view.setUint16(32, bytesPerSample, true);
	view.setUint16(34, 16, true);
	writeText(36, 'data');
	view.setUint32(40, dataSize, true);

	return new File([buffer], 'episode.wav', { type: 'audio/wav' });
}

async function loadVideo(): Promise<void> {
	const input = document.querySelector<HTMLInputElement>('input[type="file"]');
	expect(input).not.toBeNull();
	await userEvent.upload(input!, makeSilentWav(60));
	await expect.element(page.getByText('0:00:00 / 0:01:00 (0.0%)')).toBeInTheDocument();
}

function currentVideoTime(): number {
	return document.querySelector('video')?.currentTime ?? -1;
}

function pressPlay(): Promise<void> {
	return page.getByRole('group', { name: 'Playback controls' }).getByRole('button', { name: 'Play' }).click();
}

describe('/player/+page.svelte', () => {
	beforeEach(() => {
		localStorage.clear();
	});

	it('should render h1', async () => {
		await render(Page);

		const heading = page.getByRole('heading', { level: 1 });
		await expect.element(heading).toHaveTextContent('Chapter Player');
	});

	it('should link back to the generator', async () => {
		await render(Page);

		await expect.element(page.getByRole('link', { name: 'Generator' })).toHaveAttribute('href', '/');
	});

	it('should show a browse button and no video initially', async () => {
		await render(Page);

		await expect.element(page.getByRole('button', { name: 'Browse for video' })).toBeInTheDocument();
		expect(document.querySelector('video')).toBeNull();
	});

	it('should hide the transport controls until a video is loaded', async () => {
		await render(Page);

		await expect.element(page.getByRole('group', { name: 'Playback controls' })).not.toBeInTheDocument();
	});

	it('should render chapters as the textarea is edited', async () => {
		await render(Page);

		await page.getByRole('textbox', { name: 'Chapters' }).fill(SAMPLE);

		await expect.element(page.getByRole('button', { name: /Intro and personal life updates/ })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Marathon PvE\/roguelike approach/ })).toBeInTheDocument();
		expect(document.querySelectorAll('.chapter')).toHaveLength(6);
	});

	it('should indent sub-items under their parent', async () => {
		await render(Page);
		await page.getByRole('textbox', { name: 'Chapters' }).fill(SAMPLE);

		await expect.element(page.getByRole('button', { name: /Holiday shopping/ })).toHaveClass('sub');
		await expect.element(page.getByRole('button', { name: /Extraction genre/ })).not.toHaveClass('sub');
	});

	it('should dim chapters marked for skipping', async () => {
		await render(Page);
		await page.getByRole('textbox', { name: 'Chapters' }).fill(SAMPLE);

		await expect.element(page.getByRole('button', { name: /Stage Tour impressions/ })).toHaveClass('skipped');
		await expect.element(page.getByRole('button', { name: /Intro and personal/ })).not.toHaveClass('skipped');
	});

	it('should show chapter statistics', async () => {
		await render(Page);
		await page.getByRole('textbox', { name: 'Chapters' }).fill(`${SAMPLE}\nsome stray line`);

		await expect.element(page.getByText('6 chapters · 2 skip marked · 1 line ignored')).toBeInTheDocument();
	});

	it('should not throw when clicking a chapter without a video', async () => {
		await render(Page);
		await page.getByRole('textbox', { name: 'Chapters' }).fill(SAMPLE);

		await page.getByRole('button', { name: /Stage Tour impressions/ }).click();

		expect(document.querySelector('video')).toBeNull();
	});

	it('should persist the chapter text across remounts', async () => {
		const screen = await render(Page);
		await page.getByRole('textbox', { name: 'Chapters' }).fill(SAMPLE);

		await screen.unmount();
		await render(Page);

		await expect.element(page.getByRole('textbox', { name: 'Chapters' })).toHaveValue(SAMPLE);
	});

	it('should load a picked file and show the transport controls', async () => {
		await render(Page);

		await loadVideo();

		await expect.element(page.getByText('episode.wav')).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Change video' })).toBeInTheDocument();
		await expect.element(page.getByRole('group', { name: 'Playback controls' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Playback speed 1\.00×/ })).toBeInTheDocument();
	}, 15000);

	it('should seek to a chapter when it is clicked without starting playback', async () => {
		await render(Page);
		await loadVideo();
		await page.getByRole('textbox', { name: 'Chapters' }).fill('0:00:10 A\n0:00:20 B');

		await page.getByRole('button', { name: '0:00:20 B' }).click();

		await expect.poll(currentVideoTime).toBeCloseTo(20, 1);
		expect(document.querySelector('video')?.paused).toBe(true);
		await expect.element(page.getByText('0:00:20 / 0:01:00 (33.3%)')).toBeInTheDocument();
	}, 15000);

	it('should show progress treating marked chapters as taking no time', async () => {
		await render(Page);
		await loadVideo();
		await page.getByRole('textbox', { name: 'Chapters' }).fill('0:00 💩 A\n0:04 B\n0:30 💩 C\n0:40 D');

		await page.getByRole('button', { name: '0:00:40 D' }).click();

		await expect.element(page.getByText('0:00:40 / 0:01:00 (66.7%, including skipped 56.5%)')).toBeInTheDocument();
	}, 15000);

	/*
	 * Playback tests. The episode is 60 seconds long and plays in real time, so each skipped
	 * section is followed by a chapter near the end: reaching it within the poll timeout is only
	 * possible by skipping, never by playing through. The opposite checks, that a section plays,
	 * look for the playhead inside it instead.
	 */

	it('should skip a marked chapter when playback begins inside it', async () => {
		await render(Page);
		await loadVideo();
		await page.getByRole('textbox', { name: 'Chapters' }).fill('0:00 💩 Skipped\n0:50 Clean');

		await pressPlay();

		await expect.poll(currentVideoTime, { timeout: 8000 }).toBeGreaterThanOrEqual(50);
	}, 15000);

	it('should skip a marked chapter when playback walks into it', async () => {
		await render(Page);
		await loadVideo();
		await page.getByRole('textbox', { name: 'Chapters' }).fill('0:00 Start\n0:02 💩 Marked\n0:50 Clean');

		await pressPlay();

		await expect.poll(currentVideoTime, { timeout: 8000 }).toBeGreaterThanOrEqual(50);
	}, 15000);

	it('should skip a marked parent that follows unmarked sub-items', async () => {
		await render(Page);
		await loadVideo();
		await page
			.getByRole('textbox', { name: 'Chapters' })
			.fill('0:00 Parent A\n  0:02 - Sub A1\n  0:04 - Sub A2\n0:06 💩 Parent B\n0:50 Parent C');
		// Start inside the last unmarked sub-item, two seconds ahead of the marked parent.
		await page.getByRole('button', { name: '0:00:04 Sub A2' }).click();

		await pressPlay();

		await expect.poll(currentVideoTime, { timeout: 8000 }).toBeGreaterThanOrEqual(50);
	}, 15000);

	it('should skip the sub-items of a marked chapter along with it', async () => {
		await render(Page);
		await loadVideo();
		// The first sub-item starts 18 seconds into its parent, so skipping only the sub-item
		// would take longer than the poll allows: the parent itself has to be skipped.
		await page
			.getByRole('textbox', { name: 'Chapters' })
			.fill('0:00 Start\n0:02 💩 Parent\n  0:20 - Child\n0:50 After');

		await pressPlay();

		await expect.poll(currentVideoTime, { timeout: 8000 }).toBeGreaterThanOrEqual(50);
	}, 15000);

	it('should play a marked chapter that was clicked', async () => {
		await render(Page);
		await loadVideo();
		await page.getByRole('textbox', { name: 'Chapters' }).fill('0:00 Start\n0:02 💩 Marked\n0:50 After');

		await page.getByRole('button', { name: '0:00:02 💩 Marked' }).click();
		await pressPlay();

		await expect.poll(currentVideoTime, { timeout: 8000 }).toBeGreaterThanOrEqual(3);
		expect(currentVideoTime()).toBeLessThan(50);
	}, 15000);

	it('should play the sub-items of a marked chapter that was clicked', async () => {
		await render(Page);
		await loadVideo();
		await page
			.getByRole('textbox', { name: 'Chapters' })
			.fill('0:00 Start\n0:02 💩 Parent\n  0:04 - Child\n0:50 Clean');

		await page.getByRole('button', { name: '0:00:02 💩 Parent' }).click();
		await pressPlay();

		// Choosing the parent plays its whole section: playback passes through the child at 0:04.
		await expect.poll(currentVideoTime, { timeout: 8000 }).toBeGreaterThanOrEqual(4.5);
		expect(currentVideoTime()).toBeLessThan(50);
	}, 15000);

	it('should play only the marked sub-item that was clicked, then skip on', async () => {
		await render(Page);
		await loadVideo();
		await page
			.getByRole('textbox', { name: 'Chapters' })
			.fill('0:00 💩 Parent\n  0:02 - Child\n  0:04 - Child 2\n0:50 After');

		await page.getByRole('button', { name: '0:00:02 Child' }).click();
		await pressPlay();

		// The sibling sub-item at 0:04 was not chosen, so playback moves on from there.
		await expect.poll(currentVideoTime, { timeout: 8000 }).toBeGreaterThanOrEqual(50);
	}, 15000);

	it('should show how far the active chapter has progressed, as a percentage', async () => {
		await render(Page);
		await loadVideo();
		await page.getByRole('textbox', { name: 'Chapters' }).fill('0:00:10 A\n0:00:20 B\n0:00:40 C');
		const percent = () => document.querySelector('.chapter.active .percent')!;

		await page.getByRole('button', { name: '0:00:20 B' }).click();
		// A regex: the percentage is part of the active chapter's name.
		const active = page.getByRole('button', { name: /^0:00:20 B/ });
		await expect.element(active.getByText(/^0\.0%$/)).toBeInTheDocument();
		// Scoped to the list: the clock under the video shows percentages of its own.
		expect(document.querySelectorAll('.chapters .percent')).toHaveLength(1);

		// 7.2% of the way through the chapter, which runs from 0:20 to 0:40 — and 35.7% through the
		// video as a whole, so this tells the chapter's progress apart from the video's.
		document.querySelector('video')!.currentTime = 21.44;
		await expect.element(active.getByText(/^7\.2%$/)).toBeInTheDocument();
		const narrower = percent().getBoundingClientRect().width;

		// The label is a character wider now. The room set aside for it must not grow with it, or
		// the title would re-wrap partway through a chapter and push the chapters below it down.
		document.querySelector('video')!.currentTime = 29;
		await expect.element(active.getByText(/^45\.0%$/)).toBeInTheDocument();
		expect(percent().getBoundingClientRect().width).toBeCloseTo(narrower, 1);
	}, 15000);

	it('should adjust the speed with the wheel, the keyboard and a click', async () => {
		await render(Page);
		await loadVideo();
		const chip = page.getByRole('button', { name: /Playback speed/ });

		await userEvent.wheel(chip, { delta: { y: -100 } });
		await expect.element(chip).toHaveTextContent('1.05×');

		// Wheel and keyboard share one rate limiter, so give it time to re-arm.
		await new Promise((resolve) => setTimeout(resolve, 150));
		await userEvent.keyboard(']');
		await expect.element(chip).toHaveTextContent('1.10×');

		await chip.click();
		await expect.element(chip).toHaveTextContent('1.00×');
	}, 15000);

	it('should mark the hovered chapter for skipping with S, taking its sub-items along', async () => {
		await render(Page);
		const textarea = page.getByRole('textbox', { name: 'Chapters' });
		// Focus stays in the textarea after editing: hovering a row must still make S act on it.
		await textarea.fill(SAMPLE);
		await expect.element(textarea).toHaveFocus();
		const chapter = page.getByRole('button', { name: /Extraction genre/ });
		const subItem = page.getByRole('button', { name: /Marathon PvE\/roguelike approach/ });
		const marked = SAMPLE.replace('00:38:25 🎲 Extraction', '00:38:25 💩 🎲 Extraction');

		await chapter.hover();
		await userEvent.keyboard('s');

		await expect.element(chapter).toHaveClass('skipped');
		await expect.element(textarea).toHaveValue(marked);
		// The sub-item follows its parent: dimmed, but its line gains no marker of its own.
		await expect.element(subItem).toHaveClass('skipped');
		await expect.element(subItem).not.toHaveTextContent('💩');
		await expect.element(page.getByText('6 chapters · 4 skip marked')).toBeInTheDocument();

		await userEvent.keyboard('s');

		await expect.element(chapter).not.toHaveClass('skipped');
		await expect.element(subItem).not.toHaveClass('skipped');
		await expect.element(textarea).toHaveValue(SAMPLE);
	}, 15000);

	it('should leave the list where it was scrolled to when S marks a chapter', async () => {
		await render(Page);
		await loadVideo();
		await page
			.getByRole('textbox', { name: 'Chapters' })
			.fill(Array.from({ length: 30 }, (_, i) => `0:00:${String(i * 2).padStart(2, '0')} Chapter ${i}`).join('\n'));

		const active = page.getByRole('button', { name: '0:00:50 Chapter 25' });
		await expect.element(active).toBeInTheDocument();
		const list = document.querySelector<HTMLElement>('.chapters');
		expect(list).not.toBeNull();

		// The list follows the active chapter to the top of the view. Give it time to get there
		// and settle, then scroll back up to the start, away from the active chapter.
		await active.click();
		await new Promise((resolve) => setTimeout(resolve, 600));
		expect(list!.scrollHeight).toBeGreaterThan(list!.clientHeight);
		expect(list!.scrollTop).toBeGreaterThan(0);
		list!.scrollTop = 0;

		// A regex, because the marker that S adds becomes part of the button's name.
		const chapter = page.getByRole('button', { name: /Chapter 2$/ });
		await chapter.hover();
		await userEvent.keyboard('s');
		await expect.element(chapter).toHaveClass('skipped');
		// Longer than the list used to wait before re-measuring its scroll position.
		await new Promise((resolve) => setTimeout(resolve, 600));

		expect(list!.scrollTop).toBe(0);
	}, 15000);

	it('should mark the keyboard-focused chapter for skipping with S', async () => {
		await render(Page);
		await page.getByRole('textbox', { name: 'Chapters' }).fill(SAMPLE);
		const first = page.getByRole('button', { name: /Intro and personal life updates/ });

		// Leave the textarea, then tab past the header controls until a chapter button has focus.
		await page.getByRole('heading', { level: 1 }).click();
		for (let i = 0; i < 8 && !document.activeElement?.classList.contains('chapter'); i++) {
			await userEvent.tab();
		}
		await expect.element(first).toHaveFocus();

		await userEvent.keyboard('s');

		await expect.element(first).toHaveClass('skipped');
		await expect
			.element(page.getByRole('textbox', { name: 'Chapters' }))
			.toHaveValue(SAMPLE.replace('00:00:27 🙎‍♂️ Intro', '00:00:27 💩 🙎‍♂️ Intro'));
	}, 15000);

	it('should leave the chapters alone when S is pressed with nothing hovered or focused', async () => {
		await render(Page);
		await page.getByRole('textbox', { name: 'Chapters' }).fill(SAMPLE);
		await page.getByRole('heading', { level: 1 }).click();

		await userEvent.keyboard('s');

		await expect.element(page.getByRole('textbox', { name: 'Chapters' })).toHaveValue(SAMPLE);
	});

	it('should still type s into the chapters textarea', async () => {
		await render(Page);
		const textarea = page.getByRole('textbox', { name: 'Chapters' });
		await textarea.fill('00:00:01 Hello');

		await userEvent.keyboard('s');

		await expect.element(textarea).toHaveValue('00:00:01 Hellos');
	});

	it('should open the shortcuts sheet with / and close it with Escape', async () => {
		await render(Page);
		const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' });

		await userEvent.keyboard('/');
		await expect.element(sheet).toBeVisible();

		await userEvent.keyboard('{Escape}');
		// A closed <dialog> is display:none, so it leaves the accessibility tree altogether.
		await expect.element(sheet).not.toBeInTheDocument();
	});
});
