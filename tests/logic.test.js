const test = require('node:test');
const assert = require('node:assert');
const { validateInput, parseRecords, parseAmount, sortForList, formatAmount, shiftMonth, totalsOf, expenseByCategory, formatShare, pieItems, pieGradient, dailyExpenses, axisTop } = require('../js/logic.js');

// すべて架空のデータ
const input = { type: 'expense', date: '2026-12-28', amount: '800', category: '食費', memo: '架空のランチ' };

test('正しい入力は記録になる', () => {
  const { errors, record } = validateInput(input, 'a1');
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(record.amount, 800);
});

test('金額は全角やカンマ付きでも読める', () => {
  assert.strictEqual(parseAmount('１，２００'), 1200);
});

test('空欄・0・マイナス・小数・大きすぎる金額は記録しない', () => {
  for (const amount of ['', '0', '-5', '1.5', '1e3', 'abc', '1000000000']) {
    assert.strictEqual(validateInput({ ...input, amount }, 'a1').record, null, amount);
  }
});

test('ない日付、種類に合わないカテゴリ、長すぎるメモは記録しない', () => {
  for (const change of [{ date: '' }, { date: '2026-02-30' }, { category: '給与' }, { memo: 'あ'.repeat(101) }]) {
    assert.strictEqual(validateInput({ ...input, ...change }, 'a1').record, null);
  }
});

test('一覧は新しい日付が上、同じ日付は後の記録が上', () => {
  const records = [
    { id: 'a', date: '2026-12-01' },
    { id: 'b', date: '2026-12-28' },
    { id: 'c', date: '2026-12-01' },
  ];
  assert.deepStrictEqual(sortForList(records).map((r) => r.id), ['b', 'c', 'a']);
});

test('金額は収入に+、支出に-を付ける', () => {
  assert.strictEqual(formatAmount({ type: 'income', amount: 1200 }), '+1,200円');
  assert.strictEqual(formatAmount({ type: 'expense', amount: 800 }), '-800円');
});

test('月の切り替えは年をまたげる', () => {
  assert.strictEqual(shiftMonth('2026-12', 1), '2027-01');
  assert.strictEqual(shiftMonth('2027-01', -1), '2026-12');
});

test('記録がない月の合計は0', () => {
  assert.deepStrictEqual(totalsOf([]), { income: 0, expense: 0, balance: 0 });
});

test('カテゴリ別は支出だけを足して、大きい順にする', () => {
  const r = (type, category, amount) => ({ type, category, amount });
  const result = expenseByCategory([
    r('expense', '娯楽', 100), r('expense', '食費', 200), r('expense', '食費', 100), r('income', '給与', 9999),
  ]);
  assert.deepStrictEqual(result, [
    { category: '食費', amount: 300, share: 75 },
    { category: '娯楽', amount: 100, share: 25 },
  ]);
  assert.strictEqual(formatShare(0.4), '1%未満');
});

test('円グラフは7種類以上なら上位5つと残りにまとめる', () => {
  const items = (n) => Array.from({ length: n }, (_, i) => ({ category: `c${i}`, amount: 10, share: 100 / n }));
  assert.strictEqual(pieItems(items(6)).length, 6);
  const result = pieItems(items(8));
  assert.strictEqual(result.length, 6);
  assert.deepStrictEqual([result[5].category, result[5].amount, result[5].share], ['残り', 30, 37.5]);
});

test('円グラフの色の指定を作る', () => {
  assert.strictEqual(
    pieGradient([{ category: '食費', share: 100 }], { 食費: 'red' }),
    'conic-gradient(red 0% 100%, #fff 100% 100%)',
  );
});

test('日ごとの支出は月の日数分で、収入は含めない', () => {
  const r = (type, date, amount) => ({ type, date, amount });
  const days = dailyExpenses([r('expense', '2027-02-01', 100), r('expense', '2027-02-01', 50), r('income', '2027-02-02', 999)], '2027-02');
  assert.strictEqual(days.length, 28);
  assert.deepStrictEqual(days.slice(0, 2), [150, 0]);
});

test('飛び抜けた日があるときは、目盛りを他の日に合わせる', () => {
  assert.strictEqual(axisTop([65000, ...Array(10).fill(11200)]), 15000);
  assert.strictEqual(axisTop([800, 900]), 1000);
  assert.strictEqual(axisTop([0]), 1000);
});

test('サンプルは60件で、すべて入力ルールに合い、メモに架空と書いてある', () => {
  const samples = require('../js/sample.js').sampleRecords();
  assert.strictEqual(samples.length, 60);
  assert.strictEqual(parseRecords(JSON.stringify(samples)).length, 60);
  assert.strictEqual(new Set(samples.map((r) => r.id)).size, 60);
  assert.ok(samples.every((r) => r.memo.startsWith('架空')));
});

test('保存データがなければ空の一覧、壊れていれば null', () => {
  assert.deepStrictEqual(parseRecords(null), []);
  for (const text of ['{', '{}', '[null]', '[{"id":"a"}]']) {
    assert.strictEqual(parseRecords(text), null, text);
  }
});
