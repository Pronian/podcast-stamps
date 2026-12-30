/**
 * Compacts a transcript file and reports what the compaction changed, rule by rule.
 *
 *   node scripts/compact-transcript.ts <input> [output.txt] [audit.txt]
 *
 * Without output paths only the summary is printed. The audit file lists every edit grouped by
 * rule, so each rule can be checked for what it removed.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { COMPACTION_RULES, compactTranscriptWithReport, type CompactionEdit } from '../src/lib/utils/transcript.ts';

const [inputPath, outputPath, auditPath] = process.argv.slice(2);

if (!inputPath) {
	console.error('Usage: node scripts/compact-transcript.ts <input> [output.txt] [audit.txt]');
	process.exit(1);
}

const report = compactTranscriptWithReport(await readFile(inputPath, 'utf8'));

const change = (before: number, after: number) =>
	`${before} -> ${after} (${(((before - after) / before) * 100).toFixed(1)}% fewer)`;
console.log(`words: ${change(report.words.before, report.words.after)}`);
console.log(`lines: ${change(report.lines.before, report.lines.after)}`);

const byRule = new Map<string, CompactionEdit[]>();
for (const edit of report.edits) {
	const edits = byRule.get(edit.rule) ?? [];
	edits.push(edit);
	byRule.set(edit.rule, edits);
}

console.log('\nedits by rule:');
for (const rule of COMPACTION_RULES) {
	console.log(`  ${rule.padEnd(20)} ${String(byRule.get(rule)?.length ?? 0).padStart(5)}`);
}

if (outputPath) await writeFile(outputPath, report.transcript);
if (auditPath) {
	const sections = COMPACTION_RULES.filter((rule) => byRule.has(rule)).map(
		(rule) =>
			`## ${rule} (${byRule.get(rule)?.length})\n` +
			(byRule
				.get(rule)
				?.map((edit) => `- ${edit.timestamp} ${edit.before}\n+ ${edit.after}`)
				.join('\n') ?? ''),
	);
	await writeFile(auditPath, sections.join('\n\n'));
}
