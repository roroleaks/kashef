/**
 * Computes Engine A features for every text in a corpus JSONL file using the production feature
 * code (src/lib/detectors/features.ts), so the fitted model matches runtime behaviour exactly.
 *
 * Usage: npx tsx scripts/calibration/dump-features.ts <corpus.jsonl> <features.jsonl>
 */
import fs from 'node:fs';
import { computeFeatures } from '../../src/lib/detectors/features';

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('usage: dump-features.ts <corpus.jsonl> <features.jsonl>');
  process.exit(1);
}

const out = fs.openSync(outPath, 'w');
const lines = fs.readFileSync(inPath, 'utf8').split('\n').filter(Boolean);
for (const line of lines) {
  const row = JSON.parse(line);
  const { text, ...meta } = row;
  fs.writeSync(out, JSON.stringify({ ...meta, words: text.split(/\s+/).length, features: computeFeatures(text) }) + '\n');
}
fs.closeSync(out);
console.error(`wrote ${lines.length} feature rows to ${outPath}`);
