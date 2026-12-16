#!/usr/bin/env node
// Check an AlphaTex tab the way the app's alphaTab (1.8.x) will read it.
//
//   node validate_alphatex.mjs tab.tex [--dump]
//
// Fails (exit 1) on:
//   - any lexer/parser/semantic diagnostic that is not a hint (warnings
//     usually mean alphaTab guessed — e.g. `\ts 4 4` instead of `\ts (4 4)`)
//   - any bar whose beats do not add up to its time signature
// Always prints the playback order, so repeats/endings can be checked
// against the book. --dump also lists every bar's beats as alphaTab
// understood them (fret.string per note, duration, tuplet) for proofreading.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../../..");
const alphaTab = await import(
  resolve(repo, "node_modules/@coderline/alphatab/dist/alphaTab.mjs")
);

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const dump = args.includes("--dump");
if (!file) {
  console.error("usage: node validate_alphatex.mjs <file.tex|-> [--dump]");
  process.exit(2);
}
const tex = readFileSync(file === "-" ? 0 : file, "utf8");

const settings = new alphaTab.Settings();
const importer = new alphaTab.importer.AlphaTexImporter();
importer.initFromString(tex, settings);

let score;
let problems = 0;
const SEVERITY = ["hint", "warning", "error"];

function report(bag, stage) {
  for (const d of bag?.items ?? []) {
    if (d.severity === 0) continue;
    problems++;
    const at = d.start ? `line ${d.start.line}:${d.start.col}` : "?";
    console.log(`${SEVERITY[d.severity].toUpperCase()} (${stage}) ${at}: ${d.message}`);
  }
}

try {
  score = importer.readScore();
} catch (e) {
  // the thrown error wraps an AlphaTexErrorWithDiagnostics in `cause`
  const inner = e.cause ?? e;
  report(inner.lexerDiagnostics, "lexer");
  report(inner.parserDiagnostics, "parser");
  report(inner.semanticDiagnostics, "semantic");
  if (!problems) console.log(`ERROR: ${e.message}`);
  console.log("FAIL: alphaTab could not read the tab.");
  process.exit(1);
}
report(importer.lexerDiagnostics, "lexer");
report(importer.parserDiagnostics, "parser");
report(importer.semanticDiagnostics, "semantic");

// --- bar lengths -----------------------------------------------------------
const QUARTER = 960; // alphaTab midi ticks per quarter note
const fmtTicks = (t) => `${+(t / QUARTER).toFixed(3)} quarters`;

for (const track of score.tracks) {
  for (const staff of track.staves) {
    for (const bar of staff.bars) {
      const mb = score.masterBars[bar.index];
      const expected = mb.calculateDuration();
      for (const voice of bar.voices) {
        if (voice.isEmpty) continue;
        const actual = voice.beats.reduce((s, b) => s + b.playbackDuration, 0);
        const shortPickup = mb.isAnacrusis && actual < expected;
        if (actual !== expected && !shortPickup) {
          problems++;
          const ts = `${mb.timeSignatureNumerator}/${mb.timeSignatureDenominator}`;
          console.log(
            `BAR ${bar.index + 1} (${ts}${voice.index ? `, voice ${voice.index + 1}` : ""}): ` +
              `beats add up to ${fmtTicks(actual)}, bar needs ${fmtTicks(expected)}`
          );
        }
      }
    }
  }
}

// --- playback order --------------------------------------------------------
const midiFile = new alphaTab.midi.MidiFile();
const generator = new alphaTab.midi.MidiFileGenerator(
  score,
  settings,
  new alphaTab.midi.AlphaSynthMidiFileHandler(midiFile)
);
generator.generate();
const order = generator.tickLookup.masterBars.map((l) => l.masterBar.index + 1);
const lastTick = generator.tickLookup.masterBars.at(-1)?.end ?? 0;

// --- summary ---------------------------------------------------------------
const first = score.masterBars[0];
const tuning = score.tracks[0].staves[0].tuning
  .map((m) => alphaTab.model.Tuning.getTextForTuning(m, true))
  .join(" ");
const tsList = [
  ...new Set(score.masterBars.map((m) => `${m.timeSignatureNumerator}/${m.timeSignatureDenominator}`)),
];
console.log(
  `bars: ${score.masterBars.length}  tempo: ${score.tempo}  time: ${tsList.join(", ")}  ` +
    `tuning (1→6): ${tuning}`
);
console.log(`play order: ${order.join(" ")}`);
const beatsPlayed = lastTick / QUARTER;
console.log(
  `length at 100%: ${(beatsPlayed * (60 / score.tempo)).toFixed(1)} s ` +
    `(${+beatsPlayed.toFixed(2)} quarter-note beats as played)`
);

if (dump) {
  // The model numbers strings from the LOWEST (1 = low E); AlphaTex numbers
  // them from the highest. Print them the AlphaTex way so the dump reads
  // like the source, with the effects alphaTab actually attached:
  //   (3).6   tied note (fret 3, carried over)     x.5   dead note
  //   {h}     arc STARTS here (hammer-on/pull-off origin)
  //   {<h}    arc ENDS here -- check every arc runs between the right notes
  const staff = score.tracks[0].staves[0];
  const strings = staff.tuning.length;
  const SLIDE_OUT = ["", "ss", "sl", "sou", "sod", "psd", "psu"];
  const SLIDE_IN = ["", "sib", "sia"];
  const HARMONIC = ["", "nh", "ah", "ph", "th", "sh", "fh"];
  const ACCENT = ["", "ac", "hac", "ten"];
  const VIBRATO = ["", "v", "vw"];
  const noteText = (n) => {
    const fx = [
      n.isHammerPullDestination && "<h",
      n.isHammerPullOrigin && "h",
      SLIDE_IN[n.slideInType],
      SLIDE_OUT[n.slideOutType],
      n.hasBend && `b (${n.bendPoints.map((p) => p.value).join(" ")})`,
      n.isPalmMute && "pm",
      n.isStaccato && "st",
      n.isLetRing && "lr",
      VIBRATO[n.vibrato],
      HARMONIC[n.harmonicType],
      n.isLeftHandTapped && "lht",
      ACCENT[n.accentuated],
    ].filter(Boolean);
    const fret = n.isTieDestination ? `(${n.fret})` : n.isDead ? "x" : n.fret;
    return `${fret}.${strings - n.string + 1}${fx.length ? `{${fx.join(" ")}}` : ""}`;
  };
  const beatFx = (b) =>
    [
      b.pickStroke === 2 && "sd",
      b.pickStroke === 1 && "su",
      b.graceType && "gr",
      b.tap && "tt",
      VIBRATO[b.vibrato],
      b.chord && `ch "${b.chord.name}"`,
      b.text && `txt "${b.text}"`,
    ].filter(Boolean);
  for (const bar of staff.bars) {
    const beats = bar.voices[0].beats.map((b) => {
      const notes = b.isRest
        ? "r"
        : b.notes.length === 1
          ? noteText(b.notes[0])
          : `(${b.notes.map(noteText).join(" ")})`;
      const dots = b.dots ? "d".repeat(b.dots) : "";
      const tup = b.hasTuplet ? `/${b.tupletNumerator}` : "";
      const fx = beatFx(b);
      return `${notes}:${b.duration}${dots}${tup}${fx.length ? `{${fx.join(" ")}}` : ""}`;
    });
    console.log(`  bar ${bar.index + 1}: ${beats.join(" ")}`);
  }
}

if (problems) {
  console.log(`FAIL: ${problems} problem(s).`);
  process.exit(1);
}
console.log("OK");
