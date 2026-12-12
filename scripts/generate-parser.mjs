import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'src/parser/generated');
const lexerGrammar = join(root, 'src/grammars/SysMLv2Lexer.g4');
const parserGrammar = join(root, 'src/grammars/SysMLv2Parser.g4');
const lexerSource = join(out, 'SysMLv2Lexer.ts');
const parserSource = join(out, 'SysMLv2Parser.ts');
const antlr = join(root, 'node_modules/antlr-ng/dist/cli/runner.js');

function modified(path) {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return 0;
  }
}

function needsGenerate() {
  const lexerTime = modified(lexerGrammar);
  const parserTime = modified(parserGrammar);
  if (modified(lexerSource) < lexerTime || modified(parserSource) < Math.max(lexerTime, parserTime)) {
    return true;
  }
  try {
    return /public class\(\)/.test(readFileSync(parserSource, 'utf8'));
  } catch {
    return true;
  }
}

if (!needsGenerate()) {
  process.exit(0);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

function run(args) {
  const result = spawnSync(process.execPath, [antlr, ...args], { stdio: 'inherit', cwd: root });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log('Generating SysML v2 lexer and parser from src/grammars');
const common = ['--generate-listener', 'false', '--generate-visitor', 'false', '-Dlanguage=TypeScript'];
run(['-o', out, ...common, lexerGrammar]);
run(['-o', out, '--lib', out, ...common, parserGrammar]);

const source = readFileSync(parserSource, 'utf8');
const patched = source.replaceAll(/public (class|function|package)\(\)/g, 'public $1_()');
if (patched === source) {
  console.warn('generate-parser: expected TypeScript keyword methods to rename');
}
writeFileSync(parserSource, patched);

for (const extra of ['SysMLv2Lexer.interp', 'SysMLv2Lexer.tokens', 'SysMLv2Parser.interp', 'SysMLv2Parser.tokens']) {
  rmSync(join(out, extra), { force: true });
}
