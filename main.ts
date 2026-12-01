// Token Radar, model radar-3 (Node 22, standard library only).
//
// This program reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>), scores
// every pre-token protocol with the radar-3 model in lib/model.ts, writes the ranked board to
// /output/board.json, and copies this repository's dashboard/ and screenshots/ to /output. Last,
// it writes /output/dossier.json, the summary the judge reads, with the vendored make.fun library.
//
// radar-3 against radar-2: the formula is untouched. The board grows from 183 to 195 rows by
// ranking twelve pre-token protocols above the $50M floor that pass the watchlist's own screen
// (ABOVE_FLOOR_INCLUDE in lib/model.ts, with the seven held back named in
// ABOVE_FLOOR_REJECTED); the farm plans are branched by category, chain family and size, so a
// Bitcoin row is no longer told to hold ETH; and each row now carries how many live comps stand
// behind its multiple, so the dashboard can say where the number comes from. The farm plan is
// seven steps per protocol, each with a cost and a time, and the page renders the plan board.json
// carries, so the screenshots and the board can never drift apart.
//
// The dashboard is a static page, no framework and no network: dashboard/index.html, dashboard/app.css
// and dashboard/app.js read /output/data.js, which this program writes from the same board.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

// Runbook: what this program does, in order, and what it refuses to do.
// - It reads one sealed snapshot: a JSON file with an as-of date, a source,
//   a watchlist floor in dollars, a protocols array and a watchlist of slugs.
// - It scores every protocol with the radar-3 model in lib/model.ts and
//   builds a board of 195 rows on the shipped snapshot: 40 watchlist slugs
//   plus 143 early rows below the floor plus 12 above-floor rows that pass
//   the watchlist's own screen. A listed above-floor slug that is missing
//   from the snapshot, records a token, or fails the rankable screen stops
//   the run with the slug named in the error.
// - It writes five things to the output directory: board.json with the rows,
//   data.js with the same board for the dashboard, a copy of dashboard/,
//   a copy of screenshots/, and dossier.json built by the vendored library.
// - The board's gate runs before anything is written. A board that misses a
//   watchlist slug, breaks the 1-to-195 ranks, rises in implied value, ties
//   every row flat, or carries a farm plan outside 3 to 12 steps is refused
//   on stderr and the program exits 1 with no output written.
// - A missing snapshot stops the program with exit code 2 and the path it
//   looked for; a snapshot that is not JSON is refused the same way.
// - Fewer than three screenshots in screenshots/ stops the program with
//   exit code 1, because the board needs a board view, a detail view and a
//   filtered view to be judged.
// - The dossier is written last and from the output directory itself, so the
//   scorer rebuilds it from the same bytes the judge will read.
// - The caps the dossier enforces are fixed here: text at most 65,536 bytes,
//   at most 4 screenshots of at most 524,288 bytes each, and a dashboard of
//   at most 400 files and 4,194,304 bytes.
// - The output directory defaults to /output in the grader and to the
//   MAKEFUN_OUTPUT_DIR environment variable outside it; --output overrides
//   both, and --input takes a snapshot file or a directory holding one.
// - Nothing here reaches the network, reads the clock or reads the
//   environment for anything but the output directory, so two runs on the
//   same snapshot write identical bytes every time.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot, MODEL_VERSION } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
const dossier = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } });
writeFileSync(join(out, 'dossier.json'), dossier);

process.stdout.write(
  `token radar (${MODEL_VERSION}): ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.above_floor_size} above the floor, ${radar.early_excluded} wrapped/staked set aside, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')} (${dossier.length} bytes)\n`,
);
