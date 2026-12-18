// Run from any directory with Node.js and Python 3 + Pillow installed.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createAssets, linkAssets} from './publication/assets.mjs';
import {groupCompetencies} from '../competencies.js';
import {gradeName, nextWorkflowStep} from '../workflow-model.js';
import {directoryPage, skillPage, sitemap} from './publication/pages.mjs';
import {checklist, competencyTable, evidenceTable, pilotTemplate} from './publication/downloads.mjs';
import {schema} from './publication/evidence-schema.mjs';
import {adjudicationSentence, agreementSentence, checkTitle, compareGrades, gradeReviewPage, gradeReviewPath} from './publication/grade-review.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const check = process.argv[2] === '--check';
if (process.argv.length > (check ? 3 : 2)) throw new Error('Usage: node scripts/build-atlas.mjs [--check]');
const stage = mkdtempSync(join(tmpdir(), 'atlas-release-'));

function write(path, content) {
  mkdirSync(dirname(join(stage, path)), {recursive: true});
  writeFileSync(join(stage, path), content);
}

function files(base, path = '') {
  if (!existsSync(join(base, path))) return [];
  return readdirSync(join(base, path), {withFileTypes: true}).flatMap(entry => {
    const child = join(path, entry.name);
    return entry.isDirectory() ? files(base, child) : [child];
  });
}

function generate() {
  const compile = createAssets(root, stage);
  const index = readFileSync(join(root, 'index.html'), 'utf8');
  const css = ['fonts/fonts.css', 'scripts/publication/static.css', 'print.css'].map(compile);
  const reviewFile = name => JSON.parse(readFileSync(join(root, gradeReviewPath, name + '.json'), 'utf8'));
  const review = compareGrades(reviewFile('blind-packet'), reviewFile('editorial-grades'), reviewFile('blind-ratings'), reviewFile('decisions'));
  write(gradeReviewPath + 'index.html', gradeReviewPage(review, css));
  const marker = /<!-- grade-review-summary:start -->[\s\S]*?<!-- grade-review-summary:end -->/;
  if (!marker.test(index)) throw new Error('Missing Methods grade review summary marker');
  const summary = '<p><strong>' + checkTitle + ' (Edition 3.1).</strong> ' + agreementSentence(review) +
    '</p><p>' + adjudicationSentence(review) + ' <a href="' + gradeReviewPath + '">See all ratings and decisions →</a></p>';
  write('index.html', linkAssets(index, compile).replace(marker, '<!-- grade-review-summary:start -->' + summary + '<!-- grade-review-summary:end -->'));
  const {areas, competencies} = JSON.parse(readFileSync(join(root, 'evidence.json'), 'utf8'));
  const groups = groupCompetencies(competencies, areas);
  const reviewedSkills = new Set(review.rows.map(row => row.task.id));
  const ids = new Set();
  const cards = [];
  for (const area of areas) {
    for (const skill of area.skills) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.id) || ids.has(skill.id)) {
        throw new Error('Invalid or duplicate task ID: ' + skill.id);
      }
      ids.add(skill.id);
      const reviewPath = reviewedSkills.has(skill.id) ? gradeReviewPath : undefined;
      write('skills/' + skill.id + '/index.html', skillPage(area, skill, css, reviewPath, nextWorkflowStep(areas, area, skill), groups));
      write('downloads/checklists/' + skill.id + '.md', checklist(skill));
      if (skill.pilot) write('downloads/pilots/' + skill.id + '.md', pilotTemplate(skill));
      cards.push({area: area.title, id: skill.id, title: skill.title, grade: skill.grade === 'No direct evidence' ? gradeName(skill.grade) : skill.grade, stance: skill.stance});
    }
  }
  const renderer = spawnSync('python3', [join(root, 'scripts/publication/social-images.py'), stage], {
    input: JSON.stringify(cards), encoding: 'utf8'
  });
  if (renderer.error) throw renderer.error;
  if (renderer.status !== 0) throw new Error('Social image generation failed. Install Python 3 and Pillow.\n' + renderer.stderr);
  write('skills/index.html', directoryPage(areas, css));
  write('sitemap.xml', sitemap(cards, gradeReviewPath));
  write('downloads/evidence.csv', evidenceTable(areas));
  write('downloads/competencies.csv', competencyTable(groups));
  write('downloads/evidence.schema.json', JSON.stringify(schema, null, 2) + '\n');

  const expected = new Set(files(stage));
  // GitHub Pages visitors may still have the previous HTML in their cache.
  // Keep committed immutable assets. Only prune intermediate, unpublished builds.
  const tracked = spawnSync('git', ['ls-files', '-z', '--', 'assets/build'], {cwd: root, encoding: 'utf8'});
  const committedAssets = new Set(tracked.status === 0 ? tracked.stdout.split('\0') : files(root, 'assets/build'));
  const managed = [
    ...files(root, 'assets/build').filter(path => !committedAssets.has(path) && /\.[0-9a-f]{16}\.[\w]+$/.test(path)),
    ...files(root, 'skills').filter(path => /^skills\/[\w-]+\/(index\.html|share\.png)$/.test(path)),
    ...files(root, 'downloads').filter(path => /^downloads\/(pilots|checklists)\/[\w-]+\.md$/.test(path))
  ];
  const stale = managed.filter(path => !expected.has(path));
  const changed = [...expected].filter(path => !existsSync(join(root, path)) ||
    !readFileSync(join(root, path)).equals(readFileSync(join(stage, path))));
  if (check && (changed.length || stale.length)) {
    throw new Error('Rebuild required for ' + [...changed, ...stale].join(', '));
  }
  if (!check) {
    if (readFileSync(join(root, 'index.html'), 'utf8') !== index) throw new Error('index.html changed during build. Rerun with the current source.');
    // Prepare everything first, then replace changed files and update the
    // entry point last. Failed renderers cannot partially update a release.
    for (const path of changed.filter(path => path !== 'index.html').concat(changed.includes('index.html') ? ['index.html'] : [])) {
      const target = join(root, path);
      mkdirSync(dirname(target), {recursive: true});
      const temporary = target + '.tmp-' + process.pid;
      writeFileSync(temporary, readFileSync(join(stage, path)));
      renameSync(temporary, target);
    }
    for (const path of stale) rmSync(join(root, path));
  }
  console.log(`${check ? 'Verified' : 'Built'} ${cards.length} tasks, ${expected.size} publication files.`);
}

try { generate(); } finally { rmSync(stage, {recursive: true, force: true}); }
