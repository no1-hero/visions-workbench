// Run against the local desktop Workbench with Playwright. No saved browser profile or export.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = 'http://127.0.0.1:4200/_offline/wotv-record-workbench';
const click = (scope, name) => scope.getByRole('button', { name, exact: true }).click();

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: false });
    await page.route(/review-zip|download/i, route => route.abort());
    await page.goto(root + '?unit=UN_FF7_P_AERT');
    await page.getByRole('textbox', { name: 'New edit pack name' }).fill('Disposable native effect controls');
    await Promise.all([page.waitForURL(/pack=/), click(page, 'Start edit pack')]);
    const dialog = page.locator('dialog[open]').last();
    const field = name => dialog.getByLabel(name, { exact: true });
    async function open() {
      await page.locator('#kitTab').click();
      await page.getByRole('group', { name: 'Unit dossier categories' })
        .getByRole('button', { name: /^Active Abilities/ }).click();
      await click(page.locator('[data-dossier-skill="SK_LB_FF7_AERT"]').first(), 'Edit ability');
      await click(dialog, 'Effects');
    }
    await open();
    await field('Cleanse statuses').selectOption('$customCleanseStatuses');
    await field('Cleanse debuffs').selectOption('$customCleanseDebuffs');
    for (const name of ['Poison', 'Blind', 'Curse', 'Stat debuffs', 'Magic damage taken up']) {
      await dialog.getByRole('checkbox', { name, exact: true }).check();
    }
    const timing = field('Cleanse statuses timing');
    assert.deepEqual(await timing.locator('option').evaluateAll(opts => opts.map(o => Number(o.value))),
      [0, 1, 2, 3, 4, 5, 10, 20]);
    await timing.selectOption('1');
    await field('Cleanse statuses recipient').selectOption('s_buffs');
    await field('Cleanse debuffs timing').selectOption('0');
    await field('Cleanse debuffs recipient').selectOption('t_buffs');
    await field('Stack limit').fill('13');
    assert.equal(await dialog.locator('select:visible').evaluateAll(xs => xs.filter(x => x.options.length < 2).length), 0);
    await click(dialog, 'Save to TEST');
    await dialog.waitFor({ state: 'hidden' });
    await page.reload();
    await open();
    assert.equal(await field('Cleanse debuffs timing').inputValue(), '0');
    assert.equal(await field('Cleanse statuses recipient').inputValue(), 's_buffs');
    assert.equal(await field('Stack limit').inputValue(), '13');
    const result = await page.evaluate(() => {
      const copy = copies[variants[unit.id].kit['Skill:SK_LB_FF7_AERT']];
      const records = materializeFullFork(unit);
      const skill = records['Skill:' + copy.iname];
      return Object.values(copy.ownedCleanses).map(x => {
        const row = records['Buff:' + x.raw.iname];
        return [x.family, row.timing, skill.s_buffs.includes(row.iname), skill.t_buffs.includes(row.iname)];
      }).sort();
    });
    assert.deepEqual(result, [['debuff', 0, false, true], ['status', 1, true, false]]);
    console.log('PASS independent cleanse timing, recipient, stack and reopened TEST links');
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
