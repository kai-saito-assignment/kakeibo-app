// ブラウザの代わりになる簡単な「にせものの画面」で app.js を動かすテスト
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

function fakeElement() {
  return {
    value: '', textContent: '', checked: false, disabled: false, listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
    children: [],
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    set innerHTML(_) { throw new Error('innerHTML は使わない'); },
  };
}

// ページを開くのと同じことをする
function openPage(storage, answer = true) {
  // index.html にある id の分だけ用意する
  const elements = {};
  for (const [, id] of read('index.html').matchAll(/ id="([^"]+)"/g)) elements[id] = fakeElement();
  const context = vm.createContext({
    confirm: () => answer, // 確認画面で「OK」か「キャンセル」を押したことにする
    document: {
      getElementById: (id) => elements[id],
      createElement: fakeElement,
    },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
  vm.runInContext(read('logic.js'), context);
  vm.runInContext(read('app.js'), context);
  return elements;
}

function submit(page, amount, memo) {
  page.amount.value = amount;
  page.memo.value = memo;
  page.form.listeners.submit({ preventDefault() {} });
}

const TAG = '<img src=x onerror=alert(1)>';
const rows = (page) => page.list.children;
const textOf = (row) => row.children.map((c) => c.textContent).join(' ');
const clickDelete = (row) => row.children.at(-1).listeners.click();

test('タグを入力しても、ただの文字として表示される', () => {
  const page = openPage(new Map());
  submit(page, '500', TAG);
  assert.ok(textOf(rows(page)[0]).includes(TAG));
});

test('開き直しても記録が残る', () => {
  const storage = new Map();
  submit(openPage(storage), '800', '架空のランチ');
  const reopened = openPage(storage);
  assert.strictEqual(reopened.count.textContent, '保存されている記録: 1件');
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
  assert.strictEqual(openPage(storage).count.textContent, '保存されている記録: 1件');
});

test('壊れた保存データは上書きしない', () => {
  const storage = new Map([['kakeibo.records.v1', '壊れたデータ']]);
  const page = openPage(storage);
  submit(page, '800', '');
  assert.strictEqual(storage.get('kakeibo.records.v1'), '壊れたデータ');
  assert.strictEqual(page.submit.disabled, true);
});

test('タグを解釈する書き方を使っていない', () => {
  for (const name of ['app.js', 'logic.js']) {
    assert.doesNotMatch(read(name), /\.(inner|outer)HTML|insertAdjacentHTML|document\.write|eval\(/);
  }
});
