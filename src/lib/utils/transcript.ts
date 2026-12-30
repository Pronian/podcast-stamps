/** A timestamp followed by any text, including none. */
const TIMESTAMP_REGEX = /^(\d{2}:\d{2}:\d{2})\s*(.*)$/;
const BRACKET_TIMESTAMP_REGEX = /\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g;

const PROFANITY_REGEX = /\[\s*_+\s*\]/g;

/** A cue ending like this completes its sentence; the next cue starts a new one. */
const TERMINAL_REGEX = /[.!?…]["')\]]*$/;

/**
 * Standalone hesitation sounds, together with the punctuation that follows them. `uh-huh` and
 * `mm-hmm` are answers and stay.
 */
const FILLER_TOKEN_REGEX = /(?<!-)\b(uh+|um+|mm+h?|hmm+|er+m?)\b(?:\s*[,.…]+)?(?!-)/gi;

/**
 * Immediate repeats: "the, the", "It's been, it's been", "I don't think, I don't think". The repeated
 * run is any sequence of repeatable words; it is only ever separated from its copy by commas or
 * spaces, so "Cool. Cool." stays.
 */
const REPEAT_REGEX = /\b((?:[A-Za-z']+[\s,]+)*[A-Za-z']+)(?:[\s,]+\1\b)+/gi;

/** "was a, like a walkathon" → "was a walkathon". */
const ARTICLE_LIKE_REGEX = /\b(a|an|the),\s*like\s+\1\b/gi;

const YOU_KNOW_REGEX = /\byou know\b(,)?/gi;
/** A verb phrase such as "did you know" or "would you know" is a real use, not filler. */
const YOU_KNOW_VERB_REGEX =
	/\b(do|does|did|don'?t|doesn'?t|didn'?t|would|could|should|can|to|let|makes?|made|thought|think)\s*$/i;

const MID_LIKE_REGEX =
	/(?<!\b(?:as|of|was|were|is|are|am|be|been|being|went|says?|said|just|'s|'re|'m)),\s*like,\s*(?!\s*["“‘])/gi;
const LEADING_LIKE_REGEX = /^like\b[,.]?\s+(.*)$/is;
/** "Like," that opens a sentence in the middle of a cue. */
const SENTENCE_LIKE_REGEX = /([.!?]\s+)(like\b[,.]?\s+.*)$/gi;
/** "Like that" / "like them" continues the previous sentence ("situations / like that"). */
const LIKE_PRONOUN_REGEX = /^(that|this|these|those|me|him|her|us|them|it|one|ones)\b/i;
/** "Like they do..." / "Like if you..." opening an utterance is filler; "Like Mario, ..." is a comparison. */
const LIKE_CLAUSE_STARTER_REGEX = /^(i|we|they|he|she|you|if|there)\b/i;
/** "Like I said" / "like you mentioned" mean "as", so the "like" is not filler. */
const LIKE_AS_IDIOM_REGEX = /^(i|you|we|they|he|she) (said|say|mentioned|mention|noted|note|wrote|write)\b/i;

const LEADING_I_MEAN_REGEX = /^i mean,\s*/i;
const MID_I_MEAN_REGEX = /,\s*i mean,\s*/gi;
/** Captures the first letter of what follows, so it can take over the sentence start. */
const SENTENCE_I_MEAN_REGEX = /([.!?]\s+)i mean,\s*([a-z])/gi;

/** Two hedges in a row say nothing twice: "yeah, I don't know" keeps the hedge with content. */
const STACKED_HEDGE_REGEX = /\byeah,\s+(?=i don'?t know\b)/gi;

/** Cue that is nothing but a connective; it is merged into the cue that follows it. */
const CONNECTOR_ONLY_REGEX = /^(and so|and|or|but|so|like|well|okay|ok|yeah|now|then)[\s,.!?;…]*$/i;
/** Connectives dropped from the start of a new sentence. `but` carries contrast and stays. */
const STRIPPABLE_CONNECTOR_REGEX = /^(and so|and|so|okay|ok)[,.…]?\s+/i;
const STRIPPABLE_CONNECTOR_ONLY_REGEX = /^(and so|and|so|okay|ok)[\s,.!?;…]*$/i;
const TRAILING_CONNECTOR_REGEX = /\s*\b(and so|and|but|or)[,.;…]*$/i;

/** Consecutive cues further apart than this are never treated as a restart of one another. */
const MAX_RESTART_GAP_SECONDS = 4;
/** Cues further apart than this are not merged into one line. */
const MAX_MERGE_GAP_SECONDS = 10;
/** Cues without punctuation around them are only merged when they follow closely. */
const MAX_UNPUNCTUATED_GAP_SECONDS = 4;
/** A cue that ends in a dangling "and"/"but" is continued by the next cue even after a long pause. */
const MAX_DANGLING_GAP_SECONDS = 30;
/** Hard limit on one line, so a row never spans more than about a sentence or two. */
const MAX_MERGED_CUES = 8;
const MAX_MERGED_WORDS = 100;
/**
 * A cue is taken to be punctuated when this many of the `2 * PUNCTUATED_WINDOW + 1` cues around it
 * contain sentence punctuation. Captions either mark sentence ends consistently or, in stretches
 * produced without punctuation, not at all; the count is never in between for long.
 */
const PUNCTUATED_WINDOW = 10;
const PUNCTUATED_THRESHOLD = 3;

/**
 * Words whose immediate repetition is a stutter. Repeats of any other word are left alone,
 * because they tend to be deliberate ("Cool. Cool.", "bigger, bigger", "very very").
 */
const REPEATABLE_WORDS = new Set(
	(
		'a an the and or but if because i you he she it we they me him her us them my your his its our their ' +
		'this that these those there here is are was were am be been being do does did have has will would can could should may might must ' +
		'not just only even also then now like what when where which who how all some any more most such ' +
		'in on at to for with from by of as into about up out over after before through ' +
		"it's that's he's she's there's here's what's who's how's i'll i'm i've i'd you're we're they're we've they've let's " +
		"don't didn't doesn't isn't wasn't won't wouldn't couldn't shouldn't can't aren't"
	).split(' '),
);

/**
 * A comma-delimited fragment that ends in one of these is incomplete, so when the next fragment
 * starts with the same word it is a restart of it ("they do like a, they do a bunch").
 */
const DANGLING_FRAGMENT_END_WORDS = new Set(
	(
		'a an the to and or but nor is was are were am be been being has have do does did will would can could should may might must ' +
		'that this these those i you we they he she there here if because when while just only also even not like with without for from by of about into ' +
		"it's that's he's she's there's here's i'll i'm i've i'd you're we're they're we've they've let's " +
		"don't didn't doesn't isn't wasn't won't wouldn't couldn't shouldn't can't aren't"
	).split(' '),
);

/** Every rule that can produce a `CompactionEdit`, in pipeline order. */
export const COMPACTION_RULES = [
	'filler-token',
	'repeat',
	'article-like',
	'fragment-restart',
	'you-know',
	'like',
	'i-mean',
	'stacked-hedge',
	'empty-cue',
	'prefix-restart',
	'merge',
	'trailing-connector',
	'leading-connector',
] as const;

/** Rule that produced a `CompactionEdit`. */
export type CompactionRule = (typeof COMPACTION_RULES)[number];

/** One change made to one cue, for auditing what the compaction removed. */
export interface CompactionEdit {
	rule: CompactionRule;
	/** Timestamp of the cue the edit was applied to */
	timestamp: string;
	before: string;
	after: string;
}

export interface CompactionReport {
	/** The compacted transcript */
	transcript: string;
	/** Every change in the order it was made */
	edits: CompactionEdit[];
	/** Spoken words before and after, not counting timestamps */
	words: { before: number; after: number };
	/** Timestamped lines before and after */
	lines: { before: number; after: number };
}

interface Cue {
	timestamp: string;
	/** Start time in seconds */
	start: number;
	text: string;
	/** Whether the surrounding cues carry sentence punctuation */
	punctuated: boolean;
}

interface Row {
	cues: Cue[];
	text: string;
}

/**
 * Removes disfluencies from a timestamped transcript so it can be handed to an LLM: hesitation
 * sounds, stutters, false starts and filler phrases, while keeping hedges and everything that
 * was actually said. Cues that break a sentence mid-way are joined into one line, stamped where
 * its first content word is spoken. Non-timestamp lines are passed through untouched.
 */
export function compactTranscript(transcript: string): string {
	return compactTranscriptWithReport(transcript).transcript;
}

/** `compactTranscript`, plus a log of every edit and before/after counts for auditing. */
export function compactTranscriptWithReport(transcript: string): CompactionReport {
	if (!transcript.trim()) {
		return { transcript: '', edits: [], words: { before: 0, after: 0 }, lines: { before: 0, after: 0 } };
	}

	const edits: CompactionEdit[] = [];
	const output: string[] = [];
	const words = { before: 0, after: 0 };
	const lines = { before: 0, after: 0 };
	const eol = transcript.includes('\r\n') ? '\r\n' : '\n';

	let run: Cue[] = [];
	const flush = () => {
		if (run.length > 0) compactRun(run, output, edits, words, lines);
		run = [];
	};

	for (const line of transcript.replace(PROFANITY_REGEX, '__').split(/\r?\n/)) {
		const match = TIMESTAMP_REGEX.exec(line);
		if (!match) {
			flush();
			output.push(line);
			continue;
		}

		run.push({ timestamp: match[1], start: toSeconds(match[1]), text: match[2], punctuated: false });
	}
	flush();

	return {
		transcript: output.join(eol),
		edits,
		words: { before: words.before, after: words.after },
		lines: { before: lines.before, after: lines.after },
	};
}

export function cleanPastedTimestamps(text: string): string {
	return text.replace(BRACKET_TIMESTAMP_REGEX, '$1');
}

/**
 * Converts a number of seconds (e.g. from a caption segment start) into an
 * `HH:MM:SS` timestamp string. Fractional seconds are floored so the timestamp
 * marks where the segment begins.
 */
export function formatSecondsAsTimestamp(totalSeconds: number): string {
	const clamped = Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : 0;
	const total = Math.floor(clamped);
	const hh = Math.floor(total / 3600);
	const mm = Math.floor((total % 3600) / 60);
	const ss = total % 60;
	return [hh, mm, ss].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Compacts one run of consecutive cues and appends the resulting lines to `output`. */
function compactRun(
	run: Cue[],
	output: string[],
	edits: CompactionEdit[],
	words: { before: number; after: number },
	lines: { before: number; after: number },
): void {
	lines.before += run.length;
	words.before += run.reduce((sum, cue) => sum + countWords(cue.text), 0);

	markPunctuated(run);

	// Word-level cleanup, in order. Each step sees the output of the previous one.
	let startsUtterance = true;
	run = run.filter((cue) => {
		const text = cleanCueText(cue.text, startsUtterance, cue.timestamp, edits);
		if (/[a-z0-9]/i.test(cue.text)) startsUtterance = TERMINAL_REGEX.test(cue.text);
		if (text) {
			cue.text = text;
			return true;
		}
		edits.push({ rule: 'empty-cue', timestamp: cue.timestamp, before: cue.text, after: '' });
		return false;
	});

	// A cue that the next one restarts word for word is a false start ("You made it." → "You made it this far."),
	// unless the two are far enough apart for the repetition to be deliberate.
	run = run.filter((cue, i) => {
		const next = run[i + 1];
		if (!next || next.start - cue.start > MAX_RESTART_GAP_SECONDS) return true;
		const a = normalizeForComparison(cue.text);
		const b = normalizeForComparison(next.text);
		if (!a || !b.startsWith(`${a} `) || b.length <= a.length) return true;
		edits.push({ rule: 'prefix-restart', timestamp: cue.timestamp, before: cue.text, after: next.text });
		return false;
	});

	// Join cues that break off mid-sentence with the cue that continues them.
	for (let i = 0; i < run.length; i++) {
		const first = run[i];
		if (!first) continue;
		const row: Row = { cues: [first], text: first.text };

		while (row.cues.length < MAX_MERGED_CUES && countWords(row.text) < MAX_MERGED_WORDS) {
			const next = run[i + 1];
			if (!next || !continuesRow(row, next)) break;
			row.text = `${row.text} ${lowercaseJoiner(next.text)}`;
			row.cues.push(next);
			i++;
		}

		if (row.cues.length > 1) {
			edits.push({
				rule: 'merge',
				timestamp: first.timestamp,
				before: row.cues.map((cue) => `[${cue.timestamp}] ${cue.text}`).join(' | '),
				after: row.text,
			});
		}

		// A dangling "and"/"but" with nothing left to continue it was never continued.
		const withoutTrailing = run[i + 1] ? row.text : row.text.replace(TRAILING_CONNECTOR_REGEX, '');
		if (withoutTrailing !== row.text) {
			edits.push({ rule: 'trailing-connector', timestamp: first.timestamp, before: row.text, after: withoutTrailing });
			row.text = withoutTrailing;
		}
		if (!row.text) continue;

		// Stutters that only became adjacent across a cue boundary ("overwhelmed and, | and, you don't want").
		const deduped = tidy(collapseRepeats(row.text));
		if (deduped !== row.text) {
			edits.push({ rule: 'repeat', timestamp: first.timestamp, before: row.text, after: deduped });
			row.text = deduped;
		}

		// "And"/"So" that open a sentence only connect it to the previous one. "so that" is a conjunction.
		const previous = output[output.length - 1];
		const opensSentence = previous === undefined || TERMINAL_REGEX.test(previous);
		const stripped =
			opensSentence && !/^so that\b/i.test(row.text) ? row.text.replace(STRIPPABLE_CONNECTOR_REGEX, '') : row.text;
		if (stripped !== row.text) {
			edits.push({ rule: 'leading-connector', timestamp: first.timestamp, before: row.text, after: stripped });
			row.text = stripped;
		}
		if (!/[a-z0-9]/i.test(row.text)) continue;

		output.push(`${timestampOf(row)} ${capitalize(row.text)}`);
		lines.after++;
		words.after += countWords(row.text);
	}
}

/** Flags cues by whether the captions around them carry sentence punctuation. */
function markPunctuated(run: Cue[]): void {
	const punctuated = run.map((cue) => /[.!?]/.test(cue.text));
	for (let i = 0; i < run.length; i++) {
		const from = Math.max(0, i - PUNCTUATED_WINDOW);
		const to = Math.min(run.length, i + PUNCTUATED_WINDOW + 1);
		const count = punctuated.slice(from, to).filter(Boolean).length;
		// A run too short to fill the window (it was cut by a non-timestamp line) is judged by majority.
		const threshold = to - from < 2 * PUNCTUATED_WINDOW + 1 ? Math.ceil((to - from) / 2) : PUNCTUATED_THRESHOLD;
		run[i].punctuated = count >= threshold;
	}
}

/** Whether `next` continues the sentence `row` ends in the middle of. */
function continuesRow(row: Row, next: Cue): boolean {
	if (TERMINAL_REGEX.test(row.text)) return false;

	const gap = next.start - (row.cues[row.cues.length - 1]?.start ?? next.start);
	// A cue ending in a dangling "and"/"but" is continued by the next cue even after a long pause.
	if (TRAILING_CONNECTOR_REGEX.test(row.text)) return gap <= MAX_DANGLING_GAP_SECONDS;
	if (row.cues[0]?.punctuated && next.punctuated) return gap <= MAX_MERGE_GAP_SECONDS;

	// Without punctuation to go by, cues that follow closely are one sentence; beyond that only a
	// cue that clearly breaks off is taken to be continued.
	if (gap <= MAX_UNPUNCTUATED_GAP_SECONDS) return true;
	return CONNECTOR_ONLY_REGEX.test(row.text) || isDanglingEnd(lastWord(row.text));
}

/** Where the row's first content word is spoken, so seeking there lands at the start of a sentence. */
function timestampOf(row: Row): string {
	return (row.cues.find((cue) => !STRIPPABLE_CONNECTOR_ONLY_REGEX.test(cue.text)) ?? row.cues[0])?.timestamp ?? '';
}

/** Word-level cleanup of a single cue, logging each step that changed something. */
function cleanCueText(raw: string, startsUtterance: boolean, timestamp: string, edits: CompactionEdit[]): string {
	const apply = (rule: CompactionRule, text: string, next: string): string => {
		if (next !== text) edits.push({ rule, timestamp, before: text, after: next });
		return next;
	};

	let text = apply('filler-token', raw, raw.replace(FILLER_TOKEN_REGEX, ''));
	text = apply('repeat', text, collapseRepeats(text));
	text = apply('article-like', text, text.replace(ARTICLE_LIKE_REGEX, '$1'));
	text = apply('fragment-restart', text, collapseFragmentRestarts(text));
	text = apply('you-know', text, removeYouKnow(text));
	text = apply('like', text, removeFillerLike(text, startsUtterance));
	text = apply('i-mean', text, removeIMean(text));
	text = apply('stacked-hedge', text, text.replace(STACKED_HEDGE_REGEX, ''));
	// Removing phrases can make stuttered words adjacent ("But he, you know, he wanted").
	text = apply('repeat', text, collapseRepeats(text));
	return tidy(text);
}

function collapseRepeats(text: string): string {
	return text.replace(REPEAT_REGEX, (match, run: string) => (run.split(/[\s,]+/).every(isRepeatable) ? run : match));
}

function isRepeatable(word: string): boolean {
	return REPEATABLE_WORDS.has(bareWord(word));
}

function isDanglingEnd(word: string): boolean {
	return DANGLING_FRAGMENT_END_WORDS.has(bareWord(word));
}

/** Lowercase word without surrounding punctuation, with a typographic apostrophe normalized. */
function bareWord(word: string): string {
	return word
		.toLowerCase()
		.replaceAll('’', "'")
		.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
}

/**
 * Drops a short comma-delimited fragment that breaks off and is restarted by the next fragment
 * with the same first word. Fragments that end in a complete phrase never qualify, so lists
 * ("by the economics of it, by the component shortages") are kept.
 */
function collapseFragmentRestarts(text: string): string {
	if (!text.includes(',')) return text;
	const fragments = text.split(/,\s+/);
	const kept: string[] = [fragments[0] ?? ''];
	let restarted = false;

	for (let i = 1; i < fragments.length; i++) {
		const previous = kept[kept.length - 1] ?? '';
		const candidate = fragments[i] ?? '';
		const previousWords = previous.split(/\s+/);
		const nextWords = firstSentencePiece(candidate).split(/\s+/);
		const isPureRepeat =
			nextWords.slice(0, previousWords.length).join(' ').toLowerCase() === previousWords.join(' ').toLowerCase();
		const isRestart =
			previousWords.length <= 6 &&
			!/[.!?]/.test(previous) &&
			nextWords.length >= 2 &&
			isDanglingEnd(previousWords[previousWords.length - 1] ?? '') &&
			!isPureRepeat &&
			bareWord(previousWords[0] ?? '') === bareWord(nextWords[0] ?? '');

		if (isRestart) {
			kept[kept.length - 1] = candidate;
			restarted = true;
		} else {
			kept.push(candidate);
		}
	}

	return restarted ? tidy(kept.join(', ')) : text;
}

function firstSentencePiece(text: string): string {
	return (text.split(/(?<=[.!?])\s+/)[0] ?? text).trim();
}

/** Removes "you know" where it is a parenthetical: set off by a comma, and not a verb phrase or a question. */
function removeYouKnow(text: string): string {
	return text.replace(YOU_KNOW_REGEX, (match, comma: string | undefined, offset: number, whole: string) => {
		if (!comma) return match; // "you know what...", "..., you know?"
		if (YOU_KNOW_VERB_REGEX.test(whole.slice(0, offset))) return match;
		if (/^\s*what\b/i.test(whole.slice(offset + match.length))) return match;
		return '';
	});
}

/**
 * Removes "like" only where it is pure filler: a parenthetical ", like," that neither introduces a
 * quote nor follows a hedge ("it's, like,"), or a "Like" that opens a new sentence. A "like" at
 * the start of a cue that continues the previous sentence usually introduces a quote or an example.
 */
function removeFillerLike(text: string, startsUtterance: boolean): string {
	const withoutParenthetical = text.replace(MID_LIKE_REGEX, ', ');
	const withoutSentenceInitial = withoutParenthetical.replace(
		SENTENCE_LIKE_REGEX,
		(match, boundary: string, sentence: string) => {
			const cleaned = removeInitialLike(sentence, true);
			return cleaned === sentence ? match : `${boundary}${capitalize(cleaned)}`;
		},
	);
	return removeInitialLike(withoutSentenceInitial, startsUtterance);
}

/** Drops a cue- or sentence-initial "Like" unless it is a comparison, a quote, or an idiom. */
function removeInitialLike(text: string, startsUtterance: boolean): string {
	return text.replace(LEADING_LIKE_REGEX, (match, rest: string) => {
		if (/^["“‘]/.test(rest) || LIKE_PRONOUN_REGEX.test(rest) || LIKE_AS_IDIOM_REGEX.test(rest) || !startsUtterance) {
			return match;
		}
		if (/^like,\s/i.test(match)) return rest;
		return LIKE_CLAUSE_STARTER_REGEX.test(rest) ? rest : match;
	});
}

/** Removes "I mean" where it is a discourse marker: set off by a comma, or starting a cue. */
function removeIMean(text: string): string {
	return text
		.replace(LEADING_I_MEAN_REGEX, '')
		.replace(MID_I_MEAN_REGEX, ', ')
		.replace(SENTENCE_I_MEAN_REGEX, (_match, boundary: string, first: string) => `${boundary}${first.toUpperCase()}`);
}

/** Lowercase letters and digits only, without a leading connective, so cues compare equal across punctuation and casing. */
function normalizeForComparison(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9' ]/g, '')
		.replace(/^(and so|and|so|but|or|okay|yeah|well)\b/, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function lastWord(text: string): string {
	return text.trim().split(/\s+/).pop() ?? '';
}

/** Words captions capitalize at the start of every cue even mid-sentence; safe to lowercase when joining. */
const JOIN_LOWERCASE_WORDS = new Set(
	'and or but so the a an to of in on at for with if when that this it its is was are were there these those'.split(
		' ',
	),
);

/** Lowercases the first word of a cue joined onto the middle of a sentence when that word is a function word. */
function lowercaseJoiner(text: string): string {
	const first = text.split(/\s+/)[0] ?? '';
	return JOIN_LOWERCASE_WORDS.has(first.toLowerCase()) ? first.charAt(0).toLowerCase() + text.slice(1) : text;
}

function countWords(text: string): number {
	return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** Collapses the whitespace and stray commas that removing words leaves behind. */
function tidy(text: string): string {
	return text
		.replace(/\s+,/g, ',')
		.replace(/,\s*,+/g, ',')
		.replace(/\s{2,}/g, ' ')
		.replace(/^[\s,]+/, '')
		.trim();
}

function capitalize(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

function toSeconds(timestamp: string): number {
	const [hours = 0, minutes = 0, seconds = 0] = timestamp.split(':').map(Number);
	return hours * 3600 + minutes * 60 + seconds;
}
