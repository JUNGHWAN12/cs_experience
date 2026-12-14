import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ENTRY_BUDGET_BYTES = 150 * 1024;
const CHUNK_BUDGET_BYTES = 60 * 1024;

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');
const assetsDir = path.join(distDir, 'assets');

function formatKb(bytes) {
  return (bytes / 1024).toFixed(2);
}

function checkEntryCurriculum(content) {
  // Sample each subject from the current build so copy edits don't invalidate the check.
  const dataPath = path.join(rootDir, 'src/data/generated/curriculum.json');
  const { subjects } = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const hasConcepts = subjects.some((subject) =>
    content.includes(subject.units[0].groups[0].concepts[0].summary),
  );
  const hasMetadata = content.includes('natureSummary') && content.includes('contentElements');
  if (hasConcepts || hasMetadata) {
    console.error('Bundle budget FAILED: keep curriculum data and metadata out of the entry JS. Check static imports in the app shell.');
    process.exit(1);
  }
}

function findEntryJsFilename(html) {
  const scriptTagRegex = /<script\b[^>]*>/gi;
  for (const match of html.matchAll(scriptTagRegex)) {
    const tag = match[0];
    if (!/\btype\s*=\s*["']?module["']?/i.test(tag)) {
      continue;
    }
    const srcMatch = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (!srcMatch) {
      continue;
    }
    const src = srcMatch[1];
    const cleanSrc = src.split('?')[0].split('#')[0];
    if (/(?:^|\/)assets\/[^/]+\.js$/i.test(cleanSrc)) {
      return path.posix.basename(cleanSrc);
    }
  }
  return null;
}

function main() {
  if (!fs.existsSync(indexHtmlPath)) {
    console.error(`Error: Missing build output at ${indexHtmlPath}. Run "npm run build" first.`);
    process.exit(1);
  }
  if (!fs.existsSync(assetsDir)) {
    console.error(`Error: Missing assets directory at ${assetsDir}. Run "npm run build" first.`);
    process.exit(1);
  }

  const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
  const entryFilename = findEntryJsFilename(indexHtml);
  if (!entryFilename) {
    console.error(
      'Error: Could not find entry <script type="module" src="./assets/..."> in dist/index.html.',
    );
    process.exit(1);
  }

  const jsFiles = fs
    .readdirSync(assetsDir)
    .filter((name) => name.endsWith('.js'))
    .sort((a, b) => {
      if (a === entryFilename) return -1;
      if (b === entryFilename) return 1;
      return a.localeCompare(b);
    });

  if (!jsFiles.includes(entryFilename)) {
    console.error(`Error: Entry JS file "${entryFilename}" was not found in dist/assets/.`);
    process.exit(1);
  }

  const rows = jsFiles.map((filename) => {
    const filePath = path.join(assetsDir, filename);
    const content = fs.readFileSync(filePath);
    const rawBytes = content.length;
    const gzipBytes = zlib.gzipSync(content).length;
    const isEntry = filename === entryFilename;
    if (isEntry) checkEntryCurriculum(content);
    const budgetBytes = isEntry ? ENTRY_BUDGET_BYTES : CHUNK_BUDGET_BYTES;
    const passed = gzipBytes <= budgetBytes;

    return {
      filename,
      role: isEntry ? 'entry' : 'chunk',
      rawKb: `${formatKb(rawBytes)} KB`,
      gzipKb: `${formatKb(gzipBytes)} KB`,
      budgetKb: `${formatKb(budgetBytes)} KB`,
      status: passed ? 'PASS' : 'FAIL',
      passed,
    };
  });

  const headers = {
    filename: 'File',
    role: 'Role',
    rawKb: 'Raw',
    gzipKb: 'Gzip',
    budgetKb: 'Budget',
    status: 'Status',
  };

  const colWidths = {
    filename: Math.max(headers.filename.length, ...rows.map((r) => r.filename.length)),
    role: Math.max(headers.role.length, ...rows.map((r) => r.role.length)),
    rawKb: Math.max(headers.rawKb.length, ...rows.map((r) => r.rawKb.length)),
    gzipKb: Math.max(headers.gzipKb.length, ...rows.map((r) => r.gzipKb.length)),
    budgetKb: Math.max(headers.budgetKb.length, ...rows.map((r) => r.budgetKb.length)),
    status: Math.max(headers.status.length, ...rows.map((r) => r.status.length)),
  };

  const formatRow = (r) =>
    [
      r.filename.padEnd(colWidths.filename),
      r.role.padEnd(colWidths.role),
      r.rawKb.padStart(colWidths.rawKb),
      r.gzipKb.padStart(colWidths.gzipKb),
      r.budgetKb.padStart(colWidths.budgetKb),
      r.status.padEnd(colWidths.status),
    ].join('  ');

  const divider = '-'.repeat(formatRow(headers).length);
  console.log('\nBundle Budget Report (dist/assets/*.js)');
  console.log(divider);
  console.log(formatRow(headers));
  console.log(divider);
  for (const row of rows) {
    console.log(formatRow(row));
  }
  console.log(divider);

  const failures = rows.filter((r) => !r.passed);
  if (failures.length > 0) {
    console.error(
      `\nBundle budget FAILED: ${failures.length} file(s) exceeded gzip limit (${failures.map((f) => `${f.filename}: ${f.gzipKb} > ${f.budgetKb}`).join(', ')}).`,
    );
    process.exit(1);
  }

  console.log(`\nBundle budget PASSED (${rows.length} JS file(s) within gzip limits).`);
}

main();
