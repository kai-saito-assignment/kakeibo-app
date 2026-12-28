// ブラウザの代わりになる簡単な「にせものの画面」で app.js を動かすテスト
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

function fakeElement() {
  return {
    value: '', textContent: '', style: {}, checked: false, disabled: false, listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
    scrollIntoView() {},
    hidden: false,
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    children: [],
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    set innerHTML(_) { throw new Error('innerHTML は使わない'); },
  };
}

// ページを開くのと同じことをする
// ふつうのテストは「一度使ったことがあり、記録は空」から始める。firstVisit は初めて開く場合
function openPage(storage, answer = true, firstVisit = false) {
  if (!firstVisit && !storage.has('kakeibo.records.v1')) storage.set('kakeibo.records.v1', '[]');
  // index.html にある id の分だけ用意する
  const elements = {};
  for (const [, id] of read('index.html').matchAll(/ id="([^"]+)"/g)) elements[id] = fakeElement();
  elements['screen-input'].hidden = true;
  const context = vm.createContext({
    confirm: () => answer, // 確認画面で「OK」か「キャンセル」を押したことにする
    document: {
      getElementById: (id) => elements[id],
      createElement: fakeElement,
      createElementNS: (_, tag) => Object.assign(fakeElement(), { tag }),
    },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
  // index.html の <script> と同じ順番で読み込む
  for (const [, src] of read('index.html').matchAll(/<script src="([^"]+)"/g)) vm.runInContext(read(src), context);
  return elements;
}

function submit(page, amount, memo, date) {
  if (date) page.date.value = date;
  page.amount.value = amount;
  page.memo.value = memo;
  page.form.listeners.submit({ preventDefault() {} });
}

const TAG = '<img src=x onerror=alert(1)>';
const rows = (page) => page.list.children;
const textOf = (row) => row.children.map((c) => c.textContent).join(' ');
const clickEdit = (row) => row.children.at(-1).children[0].listeners.click();
const clickDelete = (row) => row.children.at(-1).children[1].listeners.click();
const saved = (storage) => JSON.parse(storage.get('kakeibo.records.v1'));

test('タグを入力しても、ただの文字として表示される', () => {
  const page = openPage(new Map());
  submit(page, '500', TAG);
  assert.ok(textOf(rows(page)[0]).includes(TAG));
});

test('開き直しても記録が残る', () => {
  const storage = new Map();
  submit(openPage(storage), '800', '架空のランチ');
  const reopened = openPage(storage);
  assert.strictEqual(reopened.count.textContent, 'この月の記録: 1件');
  assert.ok(textOf(rows(reopened)[0]).includes('架空のランチ'));
});

test('削除すると、その記録だけが消えて、開き直しても戻らない', () => {
  const storage = new Map();
  const page = openPage(storage);
  submit(page, '100', '残す');
  submit(page, '200', '消す');
  clickDelete(rows(page)[0]); // 後から記録した「消す」が上
  const reopened = openPage(storage);
  assert.strictEqual(rows(reopened).length, 1);
  assert.ok(textOf(rows(reopened)[0]).includes('残す'));
});

test('確認でキャンセルすると削除しない', () => {
  const storage = new Map();
  const page = openPage(storage, false);
  submit(page, '100', '');
  clickDelete(rows(page)[0]);
  assert.strictEqual(openPage(storage).count.textContent, 'この月の記録: 1件');
});

test('編集すると、件数と番号はそのままで内容が変わる', () => {
  const storage = new Map();
  const page = openPage(storage);
  submit(page, '100', '直す前');
  const { id } = saved(storage)[0];
  clickEdit(rows(page)[0]);
  assert.strictEqual(page.amount.value, '100');
  assert.strictEqual(page.submit.textContent, '更新する');
  submit(page, '150', '直した後');
  assert.strictEqual(saved(storage).length, 1);
  assert.deepStrictEqual([saved(storage)[0].id, saved(storage)[0].amount, saved(storage)[0].memo], [id, 150, '直した後']);
  assert.strictEqual(page.submit.textContent, '記録する');
});

test('編集をキャンセルすると何も変わらず、次の入力は新しい記録になる', () => {
  const storage = new Map();
  const page = openPage(storage);
  submit(page, '100', 'そのまま');
  clickEdit(rows(page)[0]);
  page.cancel.listeners.click();
  assert.strictEqual(page.amount.value, '');
  submit(page, '200', '追加');
  assert.deepStrictEqual(saved(storage).map((r) => r.amount), [100, 200]);
});

test('編集中の入力が正しくなければ、元の記録は変わらない', () => {
  const storage = new Map();
  const page = openPage(storage);
  submit(page, '100', '');
  clickEdit(rows(page)[0]);
  submit(page, '0', '');
  assert.strictEqual(saved(storage)[0].amount, 100);
  assert.strictEqual(page.submit.textContent, '更新する');
});

test('編集中の記録を削除すると、追加フォームに戻る', () => {
  const storage = new Map();
  const page = openPage(storage);
  submit(page, '100', '');
  clickEdit(rows(page)[0]);
  clickDelete(rows(page)[0]);
  assert.strictEqual(page.submit.textContent, '記録する');
  assert.strictEqual(saved(storage).length, 0);
});

test('月ごとの合計と一覧が出て、月を切り替えられる', () => {
  const page = openPage(new Map());
  submit(page, '300', '前の月', '2026-11-30');
  page['type-income'].checked = true;
  page['type-income'].listeners.change();
  submit(page, '1000', '', '2026-12-01');
  page['type-income'].checked = false;
  page['type-expense'].listeners.change();
  submit(page, '1500', '', '2026-12-31');

  const totals = () => ['total-income', 'total-expense', 'total-balance'].map((id) => page[id].textContent);
  assert.strictEqual(page['month-label'].textContent, '2026年12月');
  assert.deepStrictEqual(totals(), ['1,000円', '1,500円', '-500円']);
  assert.strictEqual(rows(page).length, 2);

  page['prev-month'].listeners.click();
  assert.strictEqual(page['month-label'].textContent, '2026年11月');
  assert.deepStrictEqual(totals(), ['0円', '300円', '-300円']);
  assert.strictEqual(rows(page).length, 1);
});

test('カテゴリを選ぶと支出のKPIとグラフが切り替わり、収入と残高は変わらない', () => {
  const page = openPage(new Map());
  submit(page, '300', '', '2026-11-05');
  submit(page, '750', '', '2026-12-05');
  page.category.value = '娯楽';
  submit(page, '250', '', '2026-12-06');
  const choose = (name) => {
    page.filter.value = name;
    page.filter.listeners.change();
  };
  const legend = () => page.chart.children.map((li) => li.children[1].textContent);
  const bars = () => page['day-chart'].children[0].children.filter((p) => p.class === 'day-bar').length;

  choose('食費');
  assert.strictEqual(page['expense-label'].textContent, '食費の支出');
  assert.strictEqual(page['total-expense'].textContent, '750円');
  assert.strictEqual(page['diff-expense'].textContent, '▲ +450円（+150.0%）');
  assert.strictEqual(page['total-balance'].textContent, '-1,000円');
  assert.deepStrictEqual(legend(), ['食費', 'ほかの支出']);
  assert.strictEqual(bars(), 1);
  assert.strictEqual(rows(page).length, 2); // 一覧は全部のまま

  choose('');
  assert.strictEqual(page['total-expense'].textContent, '1,000円');
  assert.deepStrictEqual(legend(), ['食費', '娯楽']);
  assert.strictEqual(bars(), 2);
});

test('日ごとのグラフは今月を棒、先月を線にして、押すと金額が出る', () => {
  const page = openPage(new Map());
  submit(page, '65000', '', '2026-11-01');
  submit(page, '800', '', '2026-12-03');
  const parts = () => page['day-chart'].children[0].children;
  const of = (tag) => parts().filter((p) => p.tag === tag);
  assert.strictEqual(of('polyline').length, 1);
  assert.strictEqual(parts().filter((p) => p.class === 'day-bar').length, 1);
  parts().filter((p) => p.class === 'day-hit')[2].listeners.click();
  assert.strictEqual(page['day-detail'].textContent, '3日: 今月 800円 ／ 先月 0円');

  page['prev-month'].listeners.click(); // 11月の前の月は記録がない
  assert.strictEqual(of('polyline').length, 0);
  assert.strictEqual(page['day-note'].textContent, '先月の支出の記録はありません。');
});

test('カテゴリ別の先月比は今月と先月の棒を並べ、フィルターで1つに絞れる', () => {
  const page = openPage(new Map());
  submit(page, '1000', '', '2026-11-05');
  submit(page, '500', '', '2026-12-05');
  page.category.value = '娯楽';
  submit(page, '200', '', '2026-12-06');
  const list = () => page.compare.children.map((li) => [li.children[0].textContent, li.children[2].textContent, li.children[3].textContent]);
  assert.deepStrictEqual(list(), [['食費', '500円', '▼ -500円'], ['娯楽', '200円', '▲ +200円']]);
  assert.deepStrictEqual(page.compare.children[0].children[1].children.map((b) => b.style.width), ['50%', '100%']);
  page.filter.value = '娯楽';
  page.filter.listeners.change();
  assert.strictEqual(page['compare-title'].textContent, '娯楽の先月比');
  assert.strictEqual(page.compare.children.length, 1);
});

test('日ごとのグラフは1日から月末まで全部の日付を出す', () => {
  const page = openPage(new Map());
  submit(page, '100', '', '2026-12-01');
  const labels = () => page['day-chart'].children[0].children.filter((p) => p.class === 'day-label').map((p) => p.textContent);
  assert.deepStrictEqual(labels(), Array.from({ length: 31 }, (_, i) => String(i + 1)));
  page['prev-month'].listeners.click();
  assert.strictEqual(labels().length, 30);
});

test('先月比を表示し、先月の記録がなければそう表示する', () => {
  const page = openPage(new Map());
  submit(page, '1000', '', '2026-11-10');
  assert.strictEqual(page['diff-expense'].textContent, '先月の記録なし');
  submit(page, '1500', '', '2026-12-10');
  assert.strictEqual(page['diff-expense'].textContent, '▲ +500円（+50.0%）');
  assert.strictEqual(page['diff-expense'].className, 'bad');
  assert.strictEqual(page['diff-income'].textContent, '± 0円');
  assert.strictEqual(page['diff-balance'].textContent, '▼ -500円（-50.0%）');
  assert.strictEqual(page['diff-balance'].className, 'bad');
});

test('編集で日付を別の月にすると、表示もその月になる', () => {
  const page = openPage(new Map());
  submit(page, '100', '', '2026-12-10');
  clickEdit(rows(page)[0]);
  submit(page, '100', '', '2027-01-05');
  assert.strictEqual(page['month-label'].textContent, '2027年1月');
  assert.strictEqual(rows(page).length, 1);
});

test('グラフは表示中の月の支出だけで描き、削除すると描き直す', () => {
  const page = openPage(new Map());
  assert.strictEqual(page['chart-empty'].textContent, 'この月の支出はありません。');
  submit(page, '750', '', '2026-12-10');
  page.category.value = '娯楽';
  submit(page, '250', '', '2026-12-11');
  const legend = () => page.chart.children.map((li) => [li.children[1].textContent, li.children[2].textContent]);
  assert.deepStrictEqual(legend(), [['食費', '750円（75%）'], ['娯楽', '250円（25%）']]);
  assert.match(page.pie.style.background, /^conic-gradient\(#f28c28 0% /);
  assert.strictEqual(page.pie['aria-label'], '支出の割合: 食費 75%、娯楽 25%');

  clickDelete(rows(page)[0]); // 娯楽を削除
  assert.deepStrictEqual(legend(), [['食費', '750円（100%）']]);
  page['next-month'].listeners.click();
  assert.strictEqual(page.chart.children.length, 0);
  assert.strictEqual(page.pie.hidden, true);
});

test('タブで画面を切り替え、編集は入力画面に移って更新後に home へ戻る', () => {
  const page = openPage(new Map());
  const shown = () => ['home', 'input'].filter((n) => !page[`screen-${n}`].hidden);
  page['tab-input'].listeners.click();
  assert.deepStrictEqual(shown(), ['input']);
  submit(page, '100', '');
  assert.deepStrictEqual(shown(), ['input']); // 続けて入力できる
  assert.strictEqual(page.message.textContent, '記録しました。');

  page['tab-home'].listeners.click();
  assert.deepStrictEqual(shown(), ['home']);
  clickEdit(rows(page)[0]);
  assert.deepStrictEqual(shown(), ['input']);
  submit(page, '150', '');
  assert.deepStrictEqual(shown(), ['home']);
  assert.strictEqual(page['list-message'].textContent, '更新しました。');

  clickEdit(rows(page)[0]);
  page.cancel.listeners.click();
  assert.deepStrictEqual(shown(), ['home']);
});

test('初めて開くと架空のサンプル60件が入り、開き直しても増えない', () => {
  const storage = new Map();
  const page = openPage(storage, true, true);
  assert.strictEqual(saved(storage).length, 60);
  assert.strictEqual(page['sample-notice'].hidden, false);
  openPage(storage, true, true);
  assert.strictEqual(saved(storage).length, 60);
});

test('サンプルを消すと自分の記録だけが残り、開き直してもサンプルは戻らない', () => {
  const storage = new Map();
  const page = openPage(storage, true, true);
  submit(page, '123', '自分の記録');
  page['clear-sample'].listeners.click();
  assert.deepStrictEqual(saved(storage).map((r) => r.memo), ['自分の記録']);
  assert.strictEqual(page['sample-notice'].hidden, true);
  openPage(storage, true, true);
  assert.strictEqual(saved(storage).length, 1);
});

test('サンプルを全部消しても戻らず、確認でキャンセルすると消えない', () => {
  const storage = new Map();
  openPage(storage, false, true)['clear-sample'].listeners.click();
  assert.strictEqual(saved(storage).length, 60);
  openPage(storage, true, true)['clear-sample'].listeners.click();
  openPage(storage, true, true);
  assert.strictEqual(saved(storage).length, 0);
});

test('壊れた保存データは上書きしない', () => {
  const storage = new Map([['kakeibo.records.v1', '壊れたデータ']]);
  const page = openPage(storage);
  submit(page, '800', '');
  assert.strictEqual(storage.get('kakeibo.records.v1'), '壊れたデータ');
  assert.strictEqual(page.submit.disabled, true);
  assert.notStrictEqual(page['list-error'].textContent, '');
});

test('タグを解釈する書き方を使っていない', () => {
  for (const name of ['js/app.js', 'js/charts.js', 'js/dom.js', 'js/storage.js', 'js/logic.js', 'js/sample.js']) {
    assert.doesNotMatch(read(name), /\.(inner|outer)HTML|insertAdjacentHTML|document\.write|eval\(/);
  }
});
