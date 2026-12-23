const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.WORKSHOP_QA_ORIGIN || 'http://127.0.0.1:4200';
const executablePath = process.env.WORKSHOP_QA_CHROME ||
  (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);

async function layout(page) {
  return page.locator('.equipment-reference-table').evaluate((table) => {
    const proposal = table.querySelector('tr[data-equipment-proposal]');
    const gear = table.querySelector('tr[data-equipment-record]:not([data-equipment-proposal])');
    const rect = (node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height, display: getComputedStyle(node).display };
    };
    const row = (element) => ({ ...rect(element), cells: Array.from(element.cells, rect) });
    return { table: rect(table), proposal: row(proposal), gear: row(gear),
      resultWidth: rect(table.closest('.browser-filter-results')).width,
      caption: rect(table.caption), width: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth, header: row(table.tHead.rows[0]),
      compareWhiteSpace: getComputedStyle(table.tHead.rows[0].cells[table.tHead.rows[0].cells.length-1]).whiteSpace };
  });
}
function checkDesktop(s, label) {
  assert.equal(s.table.display, 'table', label);
  assert.ok(s.table.width >= s.resultWidth - 3, label + ' uses the results width');
  for (const row of [s.proposal, s.gear]) {
    assert.equal(row.display, 'table-row', label);
    assert.ok(row.width >= s.table.width - 3, label);
    row.cells.forEach((cell, index) => {
      assert.equal(cell.display, 'table-cell', label);
      assert.ok(Math.abs(cell.y - row.y) <= 1, label + ' stays on a single line of cells');
      assert.ok(Math.abs(cell.x - s.header.cells[index].x) <= 1, label + ' aligns with column header');
      if (index) assert.ok(cell.x > row.cells[index - 1].x, label + ' lays out side by side');
    });
  }
  assert.equal(s.compareWhiteSpace, 'nowrap', label);
  assert.ok(s.proposal.height < 105, label + ' proposal remains compact');
  assert.ok(s.caption.height <= 1, label + ' accessible caption takes no layout space');
  assert.ok(s.scrollWidth <= s.width + 1, label + ' no page overflow');
}
async function checkChips(page, width) {
  const shuriken = page.locator('tr[data-equipment-record]').filter({
    has: page.getByRole('link', { name: /4-Point Shuriken/ })
  }).first();
  if (await shuriken.count()) {
    const effects = shuriken.locator('.equipment-effect-value');
    assert.equal(await effects.count(), 4, 'all four effects are present on the record');
    assert.match(await effects.allTextContents().then(l => l.join(' ')), /Critical Dmg \+15/);
    assert.doesNotMatch(await effects.first().innerText(), /Always-on bestowed/);
    const groups = await shuriken.locator('.equipment-effect-group').evaluateAll(group => group.map(node=>{
      const r=node.getBoundingClientRect();return {x:r.x,y:r.y,group:node.dataset.equipmentEffectGroup};
    }));
    assert.deepEqual(groups.map(v=>v.group),['bestowed','limited']);
    if(width>=1920)assert.ok(groups[0].x<groups[1].x&&Math.abs(groups[0].y-groups[1].y)<1,'wide Effects groups sit side by side');
    if(width===390)assert.ok(groups[1].y>groups[0].y&&groups[0].x===groups[1].x,'phone Effects groups stack');
    const portrait=shuriken.locator('.equipment-eligible-portrait img');
    assert.ok((await portrait.first().boundingBox()).width>=43,'eligible portrait no longer tiny');
  }
  const centered = await page.locator('td.equipment-eligible-cell:has(.equipment-eligible-portrait)').first().evaluate(cell=>{
    const rect=cell.getBoundingClientRect(), group=cell.querySelector('.equipment-eligible-portraits'), bounds=group.getBoundingClientRect();
    const images=Array.from(group.querySelectorAll('a'), link=>link.getBoundingClientRect());
    const desktop=getComputedStyle(cell).display==='table-cell';
    return {dx:Math.abs((Math.min(...images.map(x=>x.left))+Math.max(...images.map(x=>x.right)))/2-(bounds.left+bounds.right)/2),
      dy:Math.abs((bounds.top+bounds.bottom)/2-(rect.top+rect.bottom)/2),desktop};
  });
  assert.ok(centered.dx<2 && (!centered.desktop||centered.dy<2), 'portraits center within their cell');
  assert.equal(await page.locator('.equipment-chip-nav,.equipment-chip-line').count(),0,'no per-row scroller');
  assert.equal(await page.locator('.equipment-reference-table td details').count(), 0, 'no per-row effect or stat dropdowns');
  assert.equal(await page.locator('.equipment-reference-stats').count(),0,'default results do not expose unfiltered stats');
  assert.equal(await page.getByRole('columnheader',{name:/^Recorded stats$/i}).count(),0);
}

(async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    for (const width of [320, 390, 660, 661, 900, 1280, 1920, 2400]) {
      const page = await browser.newPage({ viewport: { width, height: 925 }, hasTouch: width===390 });
      try {
        await page.goto(origin + '/equipment');
        const s = await layout(page);
        await checkChips(page, width);
        if (width > 660) checkDesktop(s, width + 'px');
        else {
          assert.equal(s.gear.display, 'grid');
          assert.ok(s.gear.cells[1].y > s.gear.cells[0].y, 'narrow layout keeps visible field labels');
          assert.ok(s.table.width <= s.width && s.scrollWidth <= s.width + 1, 'phone fits viewport');
          assert.ok(s.caption.height <= 1);
        }
        if (width === 390 || width === 1920) {
          await page.goto(origin + '/equipment?q=White+of+Glory');
          const users=page.locator('tr[data-equipment-record=AF_LW_SPE_020] .equipment-eligible-portraits');
          assert.equal(await users.locator('a:visible').count(),35,'all 35 eligible portraits visibly rendered');
          const cords=await users.locator('a').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().top));
          assert.ok(new Set(cords).size>1,'portrait list wraps instead of hiding users');
          assert.ok(await users.evaluate(n=>n.scrollWidth<=n.clientWidth+1),'no row scrollbar');
        }
        if (width === 1920) {
          await page.goto(origin + '/equipment');
          const compact = page.getByRole('button', { name: 'Compact list' });
          if (await compact.count()) { await compact.click(); checkDesktop(await layout(page), '1920 compact'); }
          const gear = page.locator('tr[data-equipment-record]:not([data-equipment-proposal])').first();
          const pin = gear.locator('button.catalog-pin').first();
          await pin.focus();
          await pin.press('Enter');
          await page.waitForFunction(() => document.querySelector('tr[data-equipment-record]:not([data-equipment-proposal]) button.catalog-pin')?.getAttribute('aria-pressed') === 'true');
          checkDesktop(await layout(page), '1920 pinned');
        }
        console.log('PASS', width);
      } finally { await page.close(); }
    }
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    for (const route of ['/vision-cards', '/espers']) {
      await page.goto(origin + route);
      assert.equal(await page.locator('article.catalog-compare-row').first().evaluate(e => getComputedStyle(e).display), 'grid', route + ' compare cards remain grids');
    }
    await page.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });