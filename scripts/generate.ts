import { writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanProject } from './scanner.js';
import { renderPageObject, renderTestsForPage, renderIntentReport } from './templates.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const PAGES_OUT = path.join(REPO_ROOT, 'pages', 'generated');
const TESTS_OUT = path.join(REPO_ROOT, 'tests', 'generated');
const REPORT_OUT = path.join(REPO_ROOT, 'pages', 'generated', 'INTENTS.md');

function clean(dir: string): void {
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
}

function main(): void {
  console.log('🔍 Scanning React source for page intents…');
  const intents = scanProject(REPO_ROOT);
  console.log(`   Found ${intents.length} page component(s):`);
  for (const i of intents) console.log(`   - ${i.componentName} (${i.sourceFile})`);

  clean(PAGES_OUT);
  clean(TESTS_OUT);

  console.log('🧱 Generating Page Objects…');
  for (const intent of intents) {
    const out = renderPageObject(intent);
    const file = path.join(PAGES_OUT, `${intent.componentName}.page.ts`);
    writeFileSync(file, out, 'utf8');
    console.log(`   + ${path.relative(REPO_ROOT, file)}`);
  }

  console.log('🧪 Generating tests…');
  for (const intent of intents) {
    const tests = renderTestsForPage(intent, intents);
    if (!tests) continue;
    const file = path.join(TESTS_OUT, tests.filename);
    writeFileSync(file, tests.content, 'utf8');
    console.log(`   + ${path.relative(REPO_ROOT, file)}`);
  }

  writeFileSync(REPORT_OUT, renderIntentReport(intents), 'utf8');
  console.log(`📝 Wrote intent report: ${path.relative(REPO_ROOT, REPORT_OUT)}`);
  console.log('✅ Generation complete.');
}

main();
