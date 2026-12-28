import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the Parliament dataset sync runs every day and remains manually runnable', async () => {
  const workflow = await readFile(new URL('../.github/workflows/daily-sync.yml', import.meta.url), 'utf8');
  assert.match(workflow, /schedule:\s*\n\s*- cron: ['"]\d+ \d+ \* \* \*['"]/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /run: npm run sync/);
  assert.match(workflow, /run: npm run validate-data/);
  assert.match(workflow, /git add data\//);
  for (const step of ['portrait_browser', 'portrait_download']) {
    assert.match(workflow, new RegExp(`id: ${step}\\r?\\n +if: [^\\r\\n]+\\r?\\n +continue-on-error: true\\r?\\n +timeout-minutes:`));
  }
  assert.ok(workflow.indexOf('name: Report portrait refresh failure') > workflow.indexOf('name: Commit changed data'));
});

test('scheduled writers serialize and deployments read the current main branch', async () => {
  const [parliament,civic,pages] = await Promise.all(['daily-sync.yml','daily-civic-sync.yml','pages.yml'].map(file=>readFile(new URL(`../.github/workflows/${file}`,import.meta.url),'utf8')));
  for (const workflow of [parliament,civic]) {
    assert.match(workflow,/group: daily-data-sync/);
    assert.match(workflow,/fetch-depth: 0/);
    assert.match(workflow,/timeout-minutes: 90/);
    assert.match(workflow,/paths: \[[^\n]*'scripts\/http-retry\.mjs'/);
    assert.ok(workflow.indexOf('run: npm ci --ignore-scripts') >= 0 && workflow.indexOf('run: npm ci --ignore-scripts') < workflow.indexOf('run: npm test'), 'Fresh scheduled runners install the test dependencies before running tests');
  }
  assert.match(civic,/paths: \[[^\n]*'civic-utils\.js'/, 'Gift-parser changes trigger the civic refresh');
  assert.match(civic,/--only=budget --all/);
  assert.match(civic,/--only=elections/);
  assert.match(civic,/--only=influence/);
  assert.match(civic,/run: npm run sync:meps/);
  assert.match(civic,/git add [^\n]*data\/meps\.json/);
  assert.equal((civic.match(/continue-on-error: true/g)||[]).length,5);
  assert.match(pages,/ref: main/);
  assert.match(pages,/head_branch == 'main'/);
});

test('AI backfill reserves the daily budget before inference and deploys only changed content',async()=>{
 const ai=await readFile(new URL('../.github/workflows/daily-ai-sync.yml',import.meta.url),'utf8');
 const pages=await readFile(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 assert.match(ai,/group: ai-backfill/);assert.match(ai,/AI_CONCURRENCY: '10'/);
 assert.match(ai,/default: '150'/);assert.match(ai,/4,19,34,49 \* \* \* \*/);
 assert.ok(ai.indexOf('git commit -m "data: reserve daily AI request budget"')<ai.indexOf('name: Generate cached AI insights'));
 assert.match(ai,/AI_BUDGET_RESERVATION:/);assert.match(ai,/steps.turn.outputs.ready == 'true'/);assert.match(ai,/run.id<Number\(process.env.GITHUB_RUN_ID\)/);assert.match(ai,/steps\.budget\.outputs\.requests != '0'/);
 assert.match(ai,/actions: write/);assert.match(ai,/steps\.commit\.outputs\.content_changed == 'true'/);
 assert.match(ai,/actions\/workflows\/pages.yml\/dispatches/);
 assert.doesNotMatch(pages,/"Daily AI briefs and programme tags"/);
});


test('AI batches hand off after persisted results even when publication or generation fails',async()=>{
 const ai=await readFile(new URL('../.github/workflows/daily-ai-sync.yml',import.meta.url),'utf8');
 const sync=await readFile(new URL('../scripts/sync-ai-insights.mjs',import.meta.url),'utf8');
 assert.match(ai,/workflow_run:/);assert.match(ai,/workflows: \["Daily Eduskunta data sync", "Daily budget, election and influence data sync"\]/);
 assert.match(ai,/github.event.workflow_run.head_branch == 'main'/);
 assert.match(ai,/!cancelled\(\) && steps.commit.outcome == 'success' && steps.budget.outputs.reservation != ''/);
 assert.match(ai,/AI_BACKFILL_PENDING: \$\{\{ steps.ai.outputs.pending \}\}/);
 assert.match(ai,/run: node scripts\/continue-ai-backfill.mjs/);
 assert.match(sync,/'pending='\+Boolean\(result.pending\)/);
 assert.ok(ai.indexOf('name: Continue backfill')>ai.indexOf('name: Commit completed insights'));
 assert.ok(ai.indexOf('name: Continue backfill')<ai.indexOf('name: Report generation failure'));
});

test('disclosure snapshots advance only after a successful Pages deployment', async () => {
  const pages = await readFile(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  const stages = ['actions/cache/restore@', 'node scripts/public-site.mjs', 'node scripts/check-disclosures.mjs',
    'actions/deploy-pages@', 'actions/cache/save@'];
  let prior = -1;
  for (const stage of stages) {
    const position = pages.indexOf(stage);
    assert.ok(position > prior, stage);
    prior = position;
  }
  assert.equal(pages.match(/path: etl\/cache\/watchdog\/state\.json/gu)?.length, 2);
  assert.match(pages, /PUBLISHED_WATCHDOG_URL: https:\/\/vahtikissa\.fi\/data\/diffs\/changelog_latest\.json/u);
});
