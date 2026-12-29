import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

// Render the real React components without a browser, a running API or persisted sessions.
const vite = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
  logLevel: 'error',
});
after(() => vite.close());
const load = (path) => vite.ssrLoadModule('/src/app/' + path);
const { DesktopSidebar } = await load('navigation/DesktopSidebar.tsx');
const { MobileTopBar } = await load('navigation/MobileTopBar.tsx');
const { navigationFor } = await load('navigation/navigation.config.ts');
const { FeatureRoute } = await load('routing/FeatureRoute.tsx');
const { FeatureAccess } = await load('users/FeatureAccess.tsx');
const { useAuthStore } = await load('store/auth.store.ts');
const { default: Home } = await load('home/HomePage.tsx');
const { default: More } = await load('navigation/MorePage.tsx');
const { default: Journals } = await load('spending-journals/SpendingJournalsPage.tsx');
const { default: AiAssist } = await load('ai-assist/AiAssistPage.tsx');
const { featureForApi } = await vite.ssrLoadModule('/src/common/features.ts');
const { countFrame, CountUp } = await vite.ssrLoadModule('/src/shared/components/CountUp.tsx');
const { spendingCurve, WeeklyExpenseChart } = await load('home/WeeklyExpenseChart.tsx');

const render = (component, props, children) =>
  renderToStaticMarkup(h(MemoryRouter, null, h(component, props, children)));
const catalog = [
  { key: 'houseConstruction', label: 'House construction', adminDefault: true },
  { key: 'aiAssist', label: 'AI Assist', adminDefault: true },
];
const base = { username: 'fixture', firstName: 'Demo', role: 'user', isRootAdmin: false };

test('desktop, mobile, Home and direct routes follow effective grants independently of roles', () => {
  for (const role of ['user', 'admin'])
    for (const houseConstruction of [false, true])
      for (const aiAssist of [false, true]) {
        const user = { ...base, role, featureAccess: { houseConstruction, aiAssist } };
        // React server rendering uses Zustand's initial snapshot.
        useAuthStore.getInitialState().user = user;
        const desktop = render(DesktopSidebar, { user });
        const mobile = render(MobileTopBar, { user });
        const more = render(More);
        assert(mobile.includes('aria-label="Add expense"'));
        assert(mobile.includes('href="/more"'));
        assert.equal(mobile.includes('href="/reports"'), !houseConstruction);
        assert(more.includes('href="/spending-journals"') && more.includes('href="/reports"'));
        assert.equal(more.includes('href="/ai-assist"'), aiAssist);
        assert.equal(more.includes('href="/users"'), role === 'admin');
        const drawerPaths = navigationFor(user).map((item) => item.path);
        assert.equal(desktop.includes('href="/house"'), houseConstruction);
        assert.equal(desktop.includes('Projects'), houseConstruction);
        assert.equal(mobile.includes('href="/house"'), houseConstruction);
        assert.equal(drawerPaths.includes('/house'), houseConstruction);
        assert.equal(drawerPaths.includes('/ai-assist'), aiAssist);
        assert.equal(desktop.includes('href="/ai-assist"'), aiAssist);
        assert.equal(render(Home).includes('href="/ai-assist"'), aiAssist);
        assert.equal(desktop.includes('href="/users"'), role === 'admin');
        assert(mobile.includes('href="/expenses"') && desktop.includes('href="/expenses"'));
        for (const [feature, enabled] of Object.entries(user.featureAccess)) {
          const page = render(FeatureRoute, { feature }, 'private feature');
          assert.equal(page.includes('private feature'), enabled);
          assert.equal(page.includes('Back to Home'), !enabled);
        }
      }
  assert(!navigationFor(base).some((item) => item.feature));
  assert.equal(featureForApi('/house/receipts/1'), 'houseConstruction');
  assert.equal(featureForApi('/aiassist/expense-draft'), 'aiAssist');
  assert.equal(featureForApi('/expenses'), undefined);
});

test('Journals opens on Open, followed by All and Closed', () => {
  const buttons = render(Journals).matchAll(
    /<button[^>]*aria-pressed="(true|false)"[^>]*>(Open|All|Closed)<\/button>/g,
  );
  assert.deepEqual(
    Array.from(buttons, ([, pressed, label]) => [label, pressed]),
    [
      ['Open', 'true'],
      ['All', 'false'],
      ['Closed', 'false'],
    ],
  );
});

test('switches expose independent states and names, respect role defaults and lock self edits', () => {
  const props = { catalog, role: 'user', changes: {}, locked: false };
  const switches = (options) => render(FeatureAccess, { ...props, ...options });
  assert.equal(switches({}).match(/aria-checked="false"/g)?.length, 2);
  assert.equal(switches({ role: 'admin' }).match(/aria-checked="true"/g)?.length, 2);
  const edited = switches({
    overrides: { houseConstruction: true },
    changes: { aiAssist: true, houseConstruction: false },
  });
  assert.match(edited, /aria-checked="false"[^>]*aria-labelledby="[^"]+houseConstruction"/);
  assert.match(edited, /aria-checked="true"[^>]*aria-labelledby="[^"]+aiAssist"/);
  assert.equal(switches({ locked: true }).match(/disabled=""/g)?.length, 2);
  assert.match(
    switches({ catalog: [...catalog, { key: 'future', label: 'Future option' }] }),
    /Future option/,
  );
  assert.match(render(AiAssist), /OpenRouter.*current draft.*tags and categories/s);
});

test('animated totals keep paise precision and expose a single stable accessible value', () => {
  assert.equal(countFrame(12300, 0, true), 0);
  assert.equal(countFrame(12300, 0.5, true), 6200);
  assert.equal(countFrame(12345, 1, true), 12345);
  assert.equal(countFrame(100, 0.5, false), 50);
  const markup = render(CountUp, { value: 12345 });
  assert.match(markup, /class="sr-only">₹123\.45</);
  assert.match(markup, /aria-hidden="true"/);
});

test('weekly chart has a flat zero state and one labelled control per week', () => {
  assert.equal(spendingCurve([]).path, '');
  assert.equal(render(WeeklyExpenseChart, { data: { weeks: [] } }), '');
  const flat = spendingCurve([0, 0, 0, 0]);
  assert.doesNotMatch(flat.path, /NaN|Infinity/);
  assert.equal(new Set(flat.points.map((point) => point.y)).size, 1);
  for (const length of [4, 5]) {
    const weeks = Array.from({ length }, (_, i) => ({
      weekNumber: i + 1,
      label: 'Week ' + (i + 1),
      startDate: '2020-01-01',
      endDate: '2020-01-07',
      needsTotalPaise: 100,
      wantsTotalPaise: 200,
      extraTotalPaise: i,
    }));
    const markup = render(WeeklyExpenseChart, { data: { weeks } });
    assert.equal(markup.match(/<button/g)?.length, length);
    assert.equal(markup.match(/aria-pressed="true"/g)?.length, 1);
    assert.match(markup, /aria-label="Week 1, ₹3"/);
    assert.match(markup, /aria-label="Week 2, ₹3\.01"/);
  }
});
