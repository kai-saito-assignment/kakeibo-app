const test = require('node:test');
const assert = require('node:assert');
const { validateInput, parseRecords, parseAmount } = require('../logic.js');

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

test('保存データがなければ空の一覧、壊れていれば null', () => {
  assert.deepStrictEqual(parseRecords(null), []);
  for (const text of ['{', '{}', '[null]', '[{"id":"a"}]']) {
    assert.strictEqual(parseRecords(text), null, text);
  }
});
