import { describe, expect, it } from 'vitest';
import {
	chapterProgress,
	findActiveChapterIndex,
	findNextUnskippedIndex,
	formatTimestamp,
	groupChapters,
	parseChapters,
	setChapterSkipped,
	skippedSecondsBefore,
	unskippedProgressPercent,
} from './chapters';

const SAMPLE = [
	'00:00:27 🙎‍♂️ Intro and personal life updates',
	'  00:00:36 - Holiday shopping for a three-year-old',
	'00:09:36 💩 Stage Tour impressions and launch problems',
	'00:38:25 🎲 Extraction genre and PvE modes',
	'  00:45:01 - 💩 Call of Duty DMZ PvE mode and PvP fragmentation',
	'  00:54:13 - Marathon PvE/roguelike approach',
].join('\n');

describe('parseChapters', () => {
	it('parses timestamps, titles and start times', () => {
		const { chapters } = parseChapters('00:01:30 Let us begin\n01:02:03 📰 The News');

		expect(chapters.map((chapter) => chapter.timestamp)).toEqual(['0:01:30', '1:02:03']);
		expect(chapters.map((chapter) => chapter.title)).toEqual(['Let us begin', '📰 The News']);
		expect(chapters.map((chapter) => chapter.start)).toEqual([90, 3723]);
		expect(chapters.map((chapter) => chapter.index)).toEqual([0, 1]);
	});

	it('treats indented or bulleted lines as sub-items', () => {
		const { chapters } = parseChapters(SAMPLE);

		expect(chapters.map((chapter) => chapter.isSubItem)).toEqual([false, true, false, false, true, true]);
		expect(chapters[1].title).toBe('Holiday shopping for a three-year-old');
	});

	it('marks chapters whose title contains the skip marker anywhere', () => {
		const { chapters } = parseChapters(SAMPLE);

		expect(chapters.map((chapter) => chapter.isSkipped)).toEqual([false, false, true, false, true, false]);
	});

	it('accepts M:SS, MM:SS and H:MM:SS stamps with optional brackets', () => {
		const { chapters, ignored } = parseChapters('[1:05] First\n12:34 Second\n[1:02:03] Third');

		expect(ignored).toBe(0);
		expect(chapters.map((chapter) => chapter.start)).toEqual([65, 754, 3723]);
		expect(chapters.map((chapter) => chapter.timestamp)).toEqual(['0:01:05', '0:12:34', '1:02:03']);
	});

	it('ignores lines without a timestamp and counts the non-empty ones', () => {
		const { chapters, ignored } = parseChapters('Intro text\n\n00:00:10 Hello\nnot a chapter\n');

		expect(chapters).toHaveLength(1);
		expect(ignored).toBe(2);
	});

	it('returns nothing for empty input', () => {
		expect(parseChapters('')).toEqual({ chapters: [], ignored: 0 });
	});

	it('handles CRLF line endings', () => {
		const { chapters, ignored } = parseChapters('00:00:01 One\r\n00:00:02 Two\r\n');

		expect(ignored).toBe(0);
		expect(chapters.map((chapter) => chapter.title)).toEqual(['One', 'Two']);
	});
});

describe('groupChapters', () => {
	it('nests sub-items under the top-level chapter before them', () => {
		const { chapters } = parseChapters(SAMPLE);
		const groups = groupChapters(chapters);

		expect(groups.map((group) => group.header?.title)).toEqual([
			'🙎‍♂️ Intro and personal life updates',
			'💩 Stage Tour impressions and launch problems',
			'🎲 Extraction genre and PvE modes',
		]);
		expect(groups.map((group) => group.items.map((item) => item.index))).toEqual([[1], [], [4, 5]]);
	});

	it('keeps sub-items that appear before any top-level chapter in a header-less group', () => {
		const { chapters } = parseChapters('  00:00:01 - Orphan\n00:00:02 Parent\n  00:00:03 - Child');

		expect(groupChapters(chapters)).toEqual([
			{ header: null, items: [chapters[0]] },
			{ header: chapters[1], items: [chapters[2]] },
		]);
	});
});

describe('findActiveChapterIndex', () => {
	const { chapters } = parseChapters('00:00:10 A\n00:00:20 B\n00:00:20 C');

	it('returns the last chapter that has started, in pasted order', () => {
		expect(findActiveChapterIndex(chapters, 0)).toBe(-1);
		expect(findActiveChapterIndex(chapters, 10)).toBe(0);
		expect(findActiveChapterIndex(chapters, 19.9)).toBe(0);
		expect(findActiveChapterIndex(chapters, 20)).toBe(2);
	});

	it('returns -1 for an empty list', () => {
		expect(findActiveChapterIndex([], 100)).toBe(-1);
	});
});

describe('findNextUnskippedIndex', () => {
	const { chapters } = parseChapters('00:00:00 💩 A\n00:00:10 💩 B\n00:00:20 C\n00:00:30 💩 D');

	it('skips over marked chapters', () => {
		expect(findNextUnskippedIndex(chapters, 0)).toBe(2);
	});

	it('returns -1 when only marked chapters remain', () => {
		expect(findNextUnskippedIndex(chapters, 2)).toBe(-1);
	});
});

describe('chapterProgress', () => {
	const { chapters } = parseChapters('00:00:10 A\n00:00:20 B');

	it('measures progress from the chapter start to the next chapter start', () => {
		expect(chapterProgress(chapters, 0, 10, 100)).toBe(0);
		expect(chapterProgress(chapters, 0, 15, 100)).toBe(0.5);
		expect(chapterProgress(chapters, 0, 30, 100)).toBe(1);
	});

	it('uses the video duration for the last chapter', () => {
		expect(chapterProgress(chapters, 1, 30, 40)).toBe(0.5);
	});

	it('is clamped when time is outside the chapter', () => {
		expect(chapterProgress(chapters, 0, 5, 100)).toBe(0);
	});

	it('returns 0 without a usable end', () => {
		expect(chapterProgress(chapters, 1, 30, 0)).toBe(0);
		expect(chapterProgress(chapters, 1, 30, Number.NaN)).toBe(0);
		expect(chapterProgress([], 0, 0, 10)).toBe(0);
	});
});

describe('skippedSecondsBefore', () => {
	const { chapters } = parseChapters('00:00:00 A\n00:00:10 💩 B\n00:00:20 C\n00:00:30 💩 D');

	it('adds up marked chapters before the playhead', () => {
		expect(skippedSecondsBefore(chapters, 25, 50)).toBe(10);
		expect(skippedSecondsBefore(chapters, 50, 50)).toBe(30);
	});

	it('does not count marked chapters ahead of the playhead', () => {
		expect(skippedSecondsBefore(chapters, 5, 50)).toBe(0);
		expect(skippedSecondsBefore(chapters, 15, 50)).toBe(5);
	});

	it('uses the video duration as the end of the last chapter', () => {
		expect(skippedSecondsBefore(chapters, Number.POSITIVE_INFINITY, 45)).toBe(25);
	});
});

describe('unskippedProgressPercent', () => {
	const { chapters } = parseChapters('00:00:00 A\n00:00:10 💩 B\n00:00:20 C\n00:00:30 💩 D');

	it('treats marked chapters as taking no time', () => {
		// Unmarked content: 0–10 and 20–30, so 20 seconds in total.
		expect(unskippedProgressPercent(chapters, 5, 50)).toBe(25);
		expect(unskippedProgressPercent(chapters, 25, 50)).toBe(75);
		expect(unskippedProgressPercent(chapters, 50, 50)).toBe(100);
	});

	it('does not advance while inside a marked chapter', () => {
		expect(unskippedProgressPercent(chapters, 10, 50)).toBe(50);
		expect(unskippedProgressPercent(chapters, 15, 50)).toBe(50);
	});

	it('is null when nothing can be measured', () => {
		expect(unskippedProgressPercent(chapters, 10, 0)).toBeNull();
		expect(unskippedProgressPercent(chapters, 10, Number.NaN)).toBeNull();
		expect(unskippedProgressPercent(parseChapters('00:00:00 💩 Only').chapters, 10, 50)).toBeNull();
	});

	it('is the plain position when nothing is marked', () => {
		expect(unskippedProgressPercent([], 10, 50)).toBe(20);
		expect(unskippedProgressPercent(parseChapters('00:00:00 A\n00:00:20 B').chapters, 10, 50)).toBe(20);
	});
});

describe('setChapterSkipped', () => {
	// Chapter 0 is "Stage Tour" (line 1), chapter 1 is the marked "Call of Duty" (line 2), chapter 2 is "Third".
	const SOURCE = [
		'Intro text',
		'00:00:10 Stage Tour impressions',
		'  00:00:20 - 💩 Call of Duty DMZ',
		'[0:30] Third',
	].join('\n');
	const { chapters } = parseChapters(SOURCE);

	it('records which source line each chapter came from', () => {
		expect(chapters.map((chapter) => chapter.line)).toEqual([1, 2, 3]);
	});

	it('adds the marker and a space before the title, leaving the rest of the line alone', () => {
		expect(setChapterSkipped(SOURCE, chapters, 0, true).split('\n')).toEqual([
			'Intro text',
			'00:00:10 💩 Stage Tour impressions',
			'  00:00:20 - 💩 Call of Duty DMZ',
			'[0:30] Third',
		]);
	});

	it('adds the marker after the bullet on sub-items', () => {
		const { chapters } = parseChapters('00:00:00 A\n  00:00:10 - Child');

		expect(setChapterSkipped('00:00:00 A\n  00:00:10 - Child', chapters, 1, true)).toBe(
			'00:00:00 A\n  00:00:10 - 💩 Child',
		);
	});

	it('removes the marker together with the space that followed it', () => {
		expect(setChapterSkipped(SOURCE, chapters, 1, false).split('\n')[2]).toBe('  00:00:20 - Call of Duty DMZ');
	});

	it('keeps other emojis and tidies the spaces around a removed marker', () => {
		const text = '00:00:00 💩🏆 Awards\n00:01:00 A 💩 B';
		const { chapters } = parseChapters(text);

		expect(setChapterSkipped(text, chapters, 0, false).split('\n')[0]).toBe('00:00:00 🏆 Awards');
		expect(setChapterSkipped(text, chapters, 1, false).split('\n')[1]).toBe('00:01:00 A B');
	});

	it('returns the text unchanged when the chapter already has that state', () => {
		expect(setChapterSkipped(SOURCE, chapters, 0, false)).toBe(SOURCE);
		expect(setChapterSkipped(SOURCE, chapters, 1, true)).toBe(SOURCE);
	});

	it('returns the text unchanged for an unknown chapter', () => {
		expect(setChapterSkipped(SOURCE, chapters, 99, true)).toBe(SOURCE);
		expect(setChapterSkipped(SOURCE, chapters, -1, true)).toBe(SOURCE);
	});

	it('preserves CRLF line endings', () => {
		const text = '00:00:00 A\r\n00:00:10 💩 B\r\n';
		const { chapters } = parseChapters(text);

		expect(setChapterSkipped(text, chapters, 0, true)).toBe('00:00:00 💩 A\r\n00:00:10 💩 B\r\n');
		expect(setChapterSkipped(text, chapters, 1, false)).toBe('00:00:00 A\r\n00:00:10 B\r\n');
	});
});

describe('formatTimestamp', () => {
	it('formats as H:MM:SS', () => {
		expect(formatTimestamp(0)).toBe('0:00:00');
		expect(formatTimestamp(27)).toBe('0:00:27');
		expect(formatTimestamp(3723)).toBe('1:02:03');
		expect(formatTimestamp(36000)).toBe('10:00:00');
	});

	it('floors fractional seconds and clamps negatives', () => {
		expect(formatTimestamp(59.99)).toBe('0:00:59');
		expect(formatTimestamp(-5)).toBe('0:00:00');
	});
});
