import { describe, it, expect } from 'vitest';
import {
	COMPACTION_RULES,
	compactTranscript,
	compactTranscriptWithReport,
	cleanPastedTimestamps,
	formatSecondsAsTimestamp,
} from '#lib/utils/transcript.js';

const lines = (input: string[]) => input.join('\n');

describe('compactTranscript', () => {
	it('returns empty string for empty or whitespace-only input', () => {
		expect(compactTranscript('')).toBe('');
		expect(compactTranscript('   ')).toBe('');
		expect(compactTranscript('\t')).toBe('');
		expect(compactTranscript('\n\n')).toBe('');
	});

	it('drops hesitation sounds wherever they sit in a cue', () => {
		expect(compactTranscript('00:00:01 Hello um there')).toBe('00:00:01 Hello there');
		expect(compactTranscript('00:00:01 uh hello there')).toBe('00:00:01 Hello there');
		expect(compactTranscript('00:00:01 hello there um')).toBe('00:00:01 Hello there');
		expect(compactTranscript('00:00:01 um, so uh, yeah right')).toBe('00:00:01 Yeah right');
		expect(compactTranscript('00:00:01 Um.')).toBe('');
		expect(compactTranscript('00:00:01 And, uh...')).toBe('');
	});

	it('keeps sounds that answer or react rather than hesitate', () => {
		expect(compactTranscript('00:00:01 uh-huh, I agree')).toBe('00:00:01 Uh-huh, I agree');
		expect(compactTranscript('00:00:01 mm-hmm. Sure.')).toBe('00:00:01 Mm-hmm. Sure.');
		expect(compactTranscript('00:00:01 oh, hey there')).toBe('00:00:01 Oh, hey there');
	});

	it('collapses stuttered repetitions of closed-class words', () => {
		expect(compactTranscript('00:00:01 the the Steam Machine')).toBe('00:00:01 The Steam Machine');
		expect(compactTranscript('00:00:01 I I want to go')).toBe('00:00:01 I want to go');
		expect(compactTranscript('00:00:01 the the the the the end')).toBe('00:00:01 The end');
		expect(compactTranscript('00:00:01 The the Steam Machine')).toBe('00:00:01 The Steam Machine');
		expect(compactTranscript('00:00:01 the, the end')).toBe('00:00:01 The end');
		expect(compactTranscript("00:00:01 It's been, it's been like that.")).toBe("00:00:01 It's been like that.");
		expect(compactTranscript("00:00:01 I don't, I don't know what to say.")).toBe("00:00:01 I don't know what to say.");
		expect(compactTranscript('00:00:01 in a in a in a very brutal way.')).toBe('00:00:01 In a very brutal way.');
	});

	it('leaves repetitions of other words alone, since they tend to be deliberate', () => {
		expect(compactTranscript('00:00:01 Cool. Cool. Cool. All right.')).toBe('00:00:01 Cool. Cool. Cool. All right.');
		expect(compactTranscript('00:00:01 it gets bigger, bigger, bigger until it bursts.')).toBe(
			'00:00:01 It gets bigger, bigger, bigger until it bursts.',
		);
		expect(compactTranscript('00:00:01 that is very very good')).toBe('00:00:01 That is very very good');
		expect(compactTranscript('00:00:01 some Hunter, Hunter characters')).toBe(
			'00:00:01 Some Hunter, Hunter characters',
		);
		expect(compactTranscript('00:00:01 no no, not at all')).toBe('00:00:01 No no, not at all');
		// A complete phrase that is rephrased rather than stuttered is left for a reader to judge.
		expect(compactTranscript("00:00:01 I don't think, I don't know what to say.")).toBe(
			"00:00:01 I don't think, I don't know what to say.",
		);
	});

	it('collapses "a, like a" false starts', () => {
		expect(compactTranscript('00:00:01 this one I think was a, like a walkathon')).toBe(
			'00:00:01 This one I think was a walkathon',
		);
	});

	it('drops a fragment that is restarted by the next one with the same first word', () => {
		expect(compactTranscript("00:00:13 It's like, they do like a, they do a bunch of them.")).toBe(
			"00:00:13 It's like, they do a bunch of them.",
		);
		expect(compactTranscript("00:00:01 I didn't, I haven't opened it yet.")).toBe("00:00:01 I haven't opened it yet.");
		expect(compactTranscript("00:00:01 I just don't think that the, I don't think that it's worth it.")).toBe(
			"00:00:01 I don't think that it's worth it.",
		);
	});

	it('keeps fragments that are complete phrases, such as lists', () => {
		const input = '00:00:01 driven by the economics of it, by the component shortages, by the cost of goods.';
		expect(compactTranscript(input)).toBe(
			'00:00:01 Driven by the economics of it, by the component shortages, by the cost of goods.',
		);
	});

	it('removes "you know" when it is a parenthetical', () => {
		expect(compactTranscript('00:00:01 it was, you know, pretty good')).toBe('00:00:01 It was, pretty good');
		expect(compactTranscript('00:00:01 You know, cause the tracking is not great.')).toBe(
			'00:00:01 Cause the tracking is not great.',
		);
		expect(compactTranscript('00:00:01 You know, if the house floods again, we redo the walls.')).toBe(
			'00:00:01 If the house floods again, we redo the walls.',
		);
	});

	it('keeps "you know" when it is a verb phrase or a question', () => {
		expect(compactTranscript('00:00:01 You know what is cool though?')).toBe('00:00:01 You know what is cool though?');
		expect(compactTranscript('00:00:01 Did you know, that works on a Mac?')).toBe(
			'00:00:01 Did you know, that works on a Mac?',
		);
		expect(compactTranscript('00:00:01 You know how it was selling so well.')).toBe(
			'00:00:01 You know how it was selling so well.',
		);
		expect(compactTranscript("00:00:01 It's a valid product, you know?")).toBe(
			"00:00:01 It's a valid product, you know?",
		);
	});

	it('removes "like" only where it is a parenthetical or opens a sentence', () => {
		expect(compactTranscript('00:00:01 you push it and then, like, the credit card is like a master key')).toBe(
			'00:00:01 You push it and then, the credit card is like a master key',
		);
		expect(compactTranscript('00:00:01 it is not the first, like, rise of nonsense')).toBe(
			'00:00:01 It is not the first, rise of nonsense',
		);
		expect(compactTranscript('00:00:01 He was like a kid again. Like, they do a bunch of them.')).toBe(
			'00:00:01 He was like a kid again. They do a bunch of them.',
		);
		expect(compactTranscript('00:00:01 He lost again. Like they do every year.')).toBe(
			'00:00:01 He lost again. They do every year.',
		);
	});

	it('keeps "like" that introduces a quote or example, or follows a hedge', () => {
		expect(compactTranscript('00:00:01 stable and beta, like, "Oh, okay."')).toBe(
			'00:00:01 Stable and beta, like, "Oh, okay."',
		);
		expect(compactTranscript("00:00:01 I was, like, I don't know")).toBe("00:00:01 I was, like, I don't know");
		expect(compactTranscript("00:00:01 it's, like, a storm gem for your sword")).toBe(
			"00:00:01 It's, like, a storm gem for your sword",
		);
		expect(compactTranscript('00:00:01 not as high-end as like, hey, whatever')).toBe(
			'00:00:01 Not as high-end as like, hey, whatever',
		);
		expect(compactTranscript('00:00:01 I kind of like slot machines')).toBe('00:00:01 I kind of like slot machines');
		expect(compactTranscript('00:00:01 Like Mario, it is bright.')).toBe('00:00:01 Like Mario, it is bright.');
		expect(compactTranscript('00:00:01 We have seen this before. Like I said, it runs on a Mac.')).toBe(
			'00:00:01 We have seen this before. Like I said, it runs on a Mac.',
		);
		expect(
			compactTranscript(
				lines(['00:00:01 You may run into some situations', '00:00:03 like that, depending on how you play']),
			),
		).toBe('00:00:01 You may run into some situations like that, depending on how you play');
		expect(
			compactTranscript(
				lines(['00:00:01 people hacking trophies to be', '00:00:03 like, you know, I am going to finish it']),
			),
		).toBe('00:00:01 People hacking trophies to be like, I am going to finish it');
	});

	it('removes "I mean" where it is a discourse marker', () => {
		expect(compactTranscript('00:00:01 I mean, really I think so')).toBe('00:00:01 Really I think so');
		expect(compactTranscript('00:00:01 well, I mean, you know, I have three kids')).toBe(
			'00:00:01 Well, I have three kids',
		);
		expect(compactTranscript('00:00:01 It was nice. I mean, the resolution is what it is')).toBe(
			'00:00:01 It was nice. The resolution is what it is',
		);
		expect(compactTranscript('00:00:01 I mean it this time')).toBe('00:00:01 I mean it this time');
	});

	it('collapses stacked hedges but keeps the hedge itself', () => {
		expect(compactTranscript("00:00:01 So yeah, I don't know.")).toBe("00:00:01 I don't know.");
		expect(compactTranscript("00:00:01 Yeah, I don't know, man.")).toBe("00:00:01 I don't know, man.");
		expect(compactTranscript("00:00:01 Yeah. I don't know.")).toBe("00:00:01 Yeah. I don't know.");
	});

	it("keeps hedges: they carry the speaker's level of certainty", () => {
		expect(compactTranscript('00:00:01 it is kind of a big deal')).toBe('00:00:01 It is kind of a big deal');
		expect(compactTranscript('00:00:01 this is sort of weird or whatever')).toBe(
			'00:00:01 This is sort of weird or whatever',
		);
		expect(compactTranscript("00:00:01 I don't know what that game sold.")).toBe(
			"00:00:01 I don't know what that game sold.",
		);
	});

	it('drops a cue that the next cue restarts word for word', () => {
		const input = lines([
			'00:00:31 You, uh, you made it, I guess.',
			'00:00:35 You made it.',
			'00:00:36 You made it this far.',
		]);
		expect(compactTranscript(input)).toBe(lines(['00:00:31 You made it, I guess.', '00:00:36 You made it this far.']));
	});

	it('keeps a word-for-word repetition when the cues are far enough apart to be deliberate', () => {
		const input = lines(['00:08:33 Advanced Warfare was good.', "00:08:42 Advanced Warfare was good. I don't know."]);
		expect(compactTranscript(input)).toBe(input);
	});

	it('joins a cue that breaks off mid-sentence with the cue that continues it', () => {
		const input = lines([
			"00:03:52 That's",
			'00:03:54 the, the other part of this.',
			'00:03:56 And so, um,',
			'00:03:58 they came out and threw down some tarps',
		]);
		expect(compactTranscript(input)).toBe(
			lines(["00:03:52 That's the other part of this.", '00:03:58 They came out and threw down some tarps']),
		);
	});

	it('stamps a joined line where its first content word is spoken', () => {
		expect(compactTranscript(lines(['00:01:55 Um, and', "00:01:59 that's been fun."]))).toBe(
			"00:01:59 That's been fun.",
		);
		expect(compactTranscript(lines(["00:00:46 Uh, it's been a", '00:00:49 pretty slow week, honestly']))).toBe(
			"00:00:46 It's been a pretty slow week, honestly",
		);
	});

	it('lets a short sentence keep its own timestamp', () => {
		const input = lines([
			'00:00:01 This is a long enough sentence to stand on its own.',
			"00:00:02 It's just disgusting.",
		]);
		expect(compactTranscript(input)).toBe(input);
	});

	it('continues a dangling "and" or "but" across a long pause, and drops it only at the very end', () => {
		expect(
			compactTranscript(
				lines(["00:05:24 It'll be mind-blowingly inconvenient, but", "00:05:40 it's all got to be redone."]),
			),
		).toBe("00:05:24 It'll be mind-blowingly inconvenient, but it's all got to be redone.");
		expect(compactTranscript('00:00:01 I looked everywhere and')).toBe('00:00:01 I looked everywhere');
		expect(compactTranscript('00:00:01 And so.')).toBe('');
		expect(compactTranscript('00:00:01 I fucking hope so.')).toBe('00:00:01 I fucking hope so.');
	});

	it('drops "And"/"So" that open a sentence, but not when they connect or contrast', () => {
		expect(compactTranscript(lines(['00:00:01 We tried everything.', '00:00:03 And so, we gave up.']))).toBe(
			lines(['00:00:01 We tried everything.', '00:00:03 We gave up.']),
		);
		expect(
			compactTranscript(
				lines(['00:00:01 The tarps were distributed haphazard', '00:00:03 and not understanding a thing']),
			),
		).toBe('00:00:01 The tarps were distributed haphazard and not understanding a thing');
		expect(
			compactTranscript(lines(['00:00:01 They put foam in it.', '00:00:03 So that it does not make a noise.'])),
		).toBe(lines(['00:00:01 They put foam in it.', '00:00:03 So that it does not make a noise.']));
		expect(compactTranscript(lines(['00:00:01 It was big.', '00:00:03 But the price was high.']))).toBe(
			lines(['00:00:01 It was big.', '00:00:03 But the price was high.']),
		);
	});

	it('merges cues without any punctuation around when they follow closely, and beyond that only when they break off', () => {
		expect(compactTranscript(lines(['00:00:01 we need to', '00:00:02 we need to go deeper']))).toBe(
			'00:00:02 We need to go deeper',
		);
		expect(
			compactTranscript(lines(['00:00:01 it is a cool game it is a', '00:00:02 well it is easily top three'])),
		).toBe('00:00:01 It is a cool game it is a well it is easily top three');
		expect(
			compactTranscript(lines(['00:00:01 we need to go deeper or whatever', '00:00:08 it is easily top three'])),
		).toBe(lines(['00:00:01 We need to go deeper or whatever', '00:00:08 It is easily top three']));
		expect(compactTranscript(lines(['00:00:01 and the thing is', '00:00:08 it is easily top three']))).toBe(
			'00:00:01 The thing is it is easily top three',
		);
	});

	it('drops standalone filler cues without leaving a timestamp behind', () => {
		expect(compactTranscript(lines(['00:00:01 um', '00:00:02 uh']))).toBe('');
		expect(compactTranscript(lines(['00:00:01 uh', '00:00:02 Hello there.']))).toBe('00:00:02 Hello there.');
	});

	it('preserves non-timestamp lines and ends a run of cues at them', () => {
		const input = lines(['Some intro text', '00:00:01 Hello', 'Some middle text', '00:00:02 World']);
		const result = compactTranscript(input);
		expect(result).toContain('Some intro text');
		expect(result).toContain('Some middle text');
		expect(result).toContain('00:00:01 Hello');
		expect(result).toContain('00:00:02 World');
	});

	it('skips timestamp lines with empty text', () => {
		expect(compactTranscript(lines(['00:00:01 ', '00:00:02 Hello']))).toBe('00:00:02 Hello');
	});

	it('handles Windows-style line endings', () => {
		const input = '00:00:01 Hello there.\r\n00:00:02 um\r\n00:00:03 World';
		expect(compactTranscript(input)).toBe('00:00:01 Hello there.\r\n00:00:03 World');
	});

	it('normalizes bracketed profanity censors to a bare __', () => {
		expect(compactTranscript('00:00:01 this is [ __ ] up')).toBe('00:00:01 This is __ up');
		expect(compactTranscript('00:00:01 what the [ ___ ] man')).toBe('00:00:01 What the __ man');
		expect(compactTranscript('00:00:01 piece of [__] video game')).toBe('00:00:01 Piece of __ video game');
	});
});

describe('compactTranscriptWithReport', () => {
	it('logs every edit with its rule and counts words and lines', () => {
		const input = lines([
			'00:00:31 You, uh, you made it, I guess.',
			'00:00:35 You made it.',
			'00:00:36 You made it this far.',
		]);
		const report = compactTranscriptWithReport(input);

		expect(report.transcript).toBe(compactTranscript(input));
		expect(report.words).toEqual({ before: 15, after: 10 });
		expect(report.lines).toEqual({ before: 3, after: 2 });
		expect(report.edits.map((edit) => edit.rule)).toEqual(['filler-token', 'repeat', 'prefix-restart']);
		expect(report.edits[0]).toMatchObject({ timestamp: '00:00:31', before: 'You, uh, you made it, I guess.' });
		expect(report.edits[2]).toMatchObject({ rule: 'prefix-restart', timestamp: '00:00:35', before: 'You made it.' });
	});

	it('uses every rule name it can emit', () => {
		expect(COMPACTION_RULES).toContain('leading-connector');
		expect(new Set(COMPACTION_RULES).size).toBe(COMPACTION_RULES.length);
	});
});

describe('cleanPastedTimestamps', () => {
	it('removes square brackets from timestamps', () => {
		const input = '[00:00:01] Hello [01:23:45] World';
		expect(cleanPastedTimestamps(input)).toBe('00:00:01 Hello 01:23:45 World');
	});

	it('handles single-digit hours in brackets', () => {
		const input = '[0:00:01] Hello';
		expect(cleanPastedTimestamps(input)).toBe('0:00:01 Hello');
	});

	it('handles missing hours', () => {
		const input = '[00:01] Hello, folks!';
		expect(cleanPastedTimestamps(input)).toBe('00:01 Hello, folks!');
	});

	it('returns text unchanged when there are no bracket timestamps', () => {
		const input = '00:00:01 Hello world';
		expect(cleanPastedTimestamps(input)).toBe(input);
	});

	it('handles empty string', () => {
		expect(cleanPastedTimestamps('')).toBe('');
	});

	it('handles text with no timestamps at all', () => {
		const input = 'Just some plain text';
		expect(cleanPastedTimestamps(input)).toBe(input);
	});

	it('handles multiple bracket timestamps on the same line', () => {
		const input = '[00:00:01] Hello [00:01:30] and [00:02:00] Goodbye';
		expect(cleanPastedTimestamps(input)).toBe('00:00:01 Hello 00:01:30 and 00:02:00 Goodbye');
	});
});

describe('formatSecondsAsTimestamp', () => {
	it('formats zero', () => {
		expect(formatSecondsAsTimestamp(0)).toBe('00:00:00');
	});

	it('floors fractional seconds', () => {
		expect(formatSecondsAsTimestamp(1.99)).toBe('00:00:01');
	});

	it('formats minutes and seconds', () => {
		expect(formatSecondsAsTimestamp(65)).toBe('00:01:05');
	});

	it('formats hours, minutes, and seconds', () => {
		expect(formatSecondsAsTimestamp(3661)).toBe('01:01:01');
	});

	it('formats multi-hour values with zero-padded hours', () => {
		expect(formatSecondsAsTimestamp(7384)).toBe('02:03:04');
		expect(formatSecondsAsTimestamp(36000)).toBe('10:00:00');
	});

	it('clamps negative values to zero', () => {
		expect(formatSecondsAsTimestamp(-5)).toBe('00:00:00');
	});

	it('clamps non-finite values to zero', () => {
		expect(formatSecondsAsTimestamp(Number.NaN)).toBe('00:00:00');
		expect(formatSecondsAsTimestamp(Number.POSITIVE_INFINITY)).toBe('00:00:00');
	});
});
