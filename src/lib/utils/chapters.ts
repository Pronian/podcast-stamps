/** A chapter whose title contains this marker is skipped during normal playback. */
export const SKIP_MARKER = '💩';

export interface Chapter {
	/** Position in the parsed list */
	index: number;
	/** Zero-based number of the source line the chapter was parsed from */
	line: number;
	/** Start time in seconds */
	start: number;
	/** Start time formatted as `H:MM:SS` */
	timestamp: string;
	/** Title with the timestamp and bullet stripped */
	title: string;
	/** The line was indented or bulleted */
	isSubItem: boolean;
	/**
	 * The top-level chapter this sub-item belongs to, or -1 for top-level chapters and for
	 * sub-items that appear before the first top-level chapter.
	 */
	parentIndex: number;
	/** The title contains the skip marker */
	isMarked: boolean;
	/** Skipped during normal playback: marked itself, or a sub-item of a marked chapter */
	isSkipped: boolean;
}

export interface ParsedChapters {
	chapters: Chapter[];
	/** Number of non-empty lines that could not be parsed as a chapter */
	ignored: number;
}

export interface ChapterGroup {
	/** Top-level chapter, or `null` for sub-items that appear before any top-level chapter */
	header: Chapter | null;
	items: Chapter[];
}

// Leading indentation, optional [brackets] around a `H:MM:SS` / `M:SS` stamp, optional `- ` bullet, then the title.
// The `d` flag exposes where each group starts, which lets the title be edited in place.
const CHAPTER_REGEX = /^(\s*)\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*(-\s*)?(.*)$/d;
const TITLE_GROUP = 4;

export function parseChapters(text: string): ParsedChapters {
	const chapters: Chapter[] = [];
	/** The top-level chapter that the sub-items that follow belong to. */
	let parentIndex = -1;
	let ignored = 0;
	let lineNumber = 0;

	for (const line of text.split(/\r?\n/)) {
		const match = CHAPTER_REGEX.exec(line);
		const currentIndex = lineNumber;
		lineNumber++;

		if (!match) {
			if (line.trim()) ignored++;
			continue;
		}

		const [, indent, stamp, bullet, title] = match;
		const start = parseTimestamp(stamp);
		const cleanTitle = title.trim();
		const isSubItem = indent.length > 0 || bullet !== undefined;
		const isMarked = cleanTitle.includes(SKIP_MARKER);
		const parent = isSubItem ? chapters[parentIndex] : undefined;
		if (!isSubItem) parentIndex = chapters.length;

		chapters.push({
			index: chapters.length,
			line: currentIndex,
			start,
			timestamp: formatTimestamp(start),
			title: cleanTitle,
			isSubItem,
			parentIndex: isSubItem ? parentIndex : -1,
			isMarked,
			// Sub-items are skipped along with their parent, without each needing its own marker.
			isSkipped: isMarked || Boolean(parent?.isMarked),
		});
	}

	return { chapters, ignored };
}

/**
 * Returns `text` with the source line of chapter `index` rewritten so its title starts with
 * the skip marker (followed by a space) or no longer contains it. Everything else on the line
 * — indentation, brackets, bullet, trailing space — and every other line is left untouched,
 * so marking a chapter does not write markers into its sub-items.
 */
export function setChapterMarked(text: string, chapters: Chapter[], index: number, marked: boolean): string {
	const chapter = chapters[index];
	if (!chapter || chapter.isMarked === marked) return text;

	const line = findLine(text, chapter.line);
	const match = line && CHAPTER_REGEX.exec(line.text);
	if (!line || !match) return text;

	const titleRange = match.indices?.[TITLE_GROUP];
	if (!titleRange) return text;

	const [titleStart, titleEnd] = titleRange;
	const title = match[TITLE_GROUP];
	const from = line.start + titleStart;
	const to = line.start + titleEnd;

	if (marked) {
		return text.slice(0, from) + SKIP_MARKER + ' ' + text.slice(from);
	}

	const markerAt = title.indexOf(SKIP_MARKER);
	const withoutMarker = title.slice(0, markerAt) + title.slice(markerAt + SKIP_MARKER.length).replace(/^ /, '');
	const cleaned = withoutMarker.trim().replace(/\s{2,}/g, ' ');

	return text.slice(0, from) + cleaned + text.slice(to);
}

/** The raw source line at a zero-based line number, without its line terminator. */
function findLine(text: string, lineNumber: number): { start: number; text: string } | null {
	let start = 0;

	for (let i = 0; i < lineNumber; i++) {
		const next = text.indexOf('\n', start);
		if (next === -1) return null;
		start = next + 1;
	}

	let end = text.indexOf('\n', start);
	if (end === -1) end = text.length;

	return { start, text: text.slice(start, end).replace(/\r$/, '') };
}

/** Groups sub-items under the top-level chapter that precedes them. */
export function groupChapters(chapters: Chapter[]): ChapterGroup[] {
	const groups: ChapterGroup[] = [];

	for (const chapter of chapters) {
		if (chapter.isSubItem && groups.length > 0) {
			groups[groups.length - 1].items.push(chapter);
		} else if (chapter.isSubItem) {
			groups.push({ header: null, items: [chapter] });
		} else {
			groups.push({ header: chapter, items: [] });
		}
	}

	return groups;
}

/** Index of the last chapter (in pasted order) that has started at `time`, or -1. */
export function findActiveChapterIndex(chapters: Chapter[], time: number): number {
	let active = -1;

	for (const chapter of chapters) {
		if (chapter.start > time) break;
		active = chapter.index;
	}

	return active;
}

/** Index of the first chapter after `index` that is not marked for skipping, or -1. */
export function findNextUnskippedIndex(chapters: Chapter[], index: number): number {
	for (let i = index + 1; i < chapters.length; i++) {
		if (!chapters[i].isSkipped) return i;
	}

	return -1;
}

/**
 * Whether playback was sent into the skipped chapter at `index` on purpose, so it should play
 * instead of being skipped: either that chapter was chosen itself, or its parent was.
 * `optedInIndex` is -1 when nothing was chosen.
 */
export function isChosenToPlay(chapters: Chapter[], index: number, optedInIndex: number): boolean {
	if (index === optedInIndex) return true;

	// Playing a marked chapter covers its sub-items too: they are part of the same section.
	const parentIndex = chapters[index]?.parentIndex ?? -1;
	return parentIndex >= 0 && parentIndex === optedInIndex;
}

/** How far playback has progressed through the chapter at `index`, from 0 to 1. */
export function chapterProgress(chapters: Chapter[], index: number, time: number, duration: number): number {
	const chapter = chapters[index];
	if (!chapter) return 0;

	const end = chapters[index + 1]?.start ?? duration;
	if (!Number.isFinite(end) || end <= chapter.start) return 0;

	return Math.min(1, Math.max(0, (time - chapter.start) / (end - chapter.start)));
}

/** Seconds of chapters marked for skipping that play before `time`. */
export function skippedSecondsBefore(chapters: Chapter[], time: number, duration: number): number {
	let skipped = 0;

	for (const [index, chapter] of chapters.entries()) {
		if (chapter.start >= time) break;
		if (chapter.isSkipped) {
			const end = Math.min(chapters[index + 1]?.start ?? duration, time);
			skipped += Math.max(0, end - chapter.start);
		}
	}

	return skipped;
}

/**
 * Playback progress with every chapter marked for skipping treated as taking no time:
 * the share of the unmarked content that has been watched. `null` when there is nothing
 * to measure (no duration, or everything is marked).
 */
export function unskippedProgressPercent(chapters: Chapter[], time: number, duration: number): number | null {
	if (!Number.isFinite(duration) || duration <= 0) return null;

	const unskippedTotal = duration - skippedSecondsBefore(chapters, Number.POSITIVE_INFINITY, duration);
	if (unskippedTotal <= 0) return null;

	const watched = time - skippedSecondsBefore(chapters, time, duration);
	return (Math.min(Math.max(watched, 0), unskippedTotal) / unskippedTotal) * 100;
}

function parseTimestamp(stamp: string): number {
	const parts = stamp.split(':').map(Number);
	return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
}

/** Formats seconds as `H:MM:SS` (hours are not padded, so widths stay consistent under 10h). */
export function formatTimestamp(totalSeconds: number): string {
	const total = Math.max(0, Math.floor(totalSeconds));
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = total % 60;
	return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
