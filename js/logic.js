// 【logic.js】計算と入力チェック。画面には触らない
// 画面と分けておくと、計算が正しいかを自動テストで確かめられる。
//
// 記録1件の形:
// { id: '番号', type: 'expense', date: '2026-12-28', amount: 800, category: '食費', memo: 'ランチ' }
// （{ } は「オブジェクト」= 名前と値の組、[ ] は「配列」= 順番のある一覧）

// カテゴリの一覧。支出（expense）と収入（income）で分ける
const CATEGORIES = {
  expense: ['食費', '日用品', '交通費', '住居', '水道光熱', '通信', '娯楽', '医療', 'その他'],
  income: ['給与', '副収入', 'お小遣い', 'その他'],
};

// 入力できる金額の上限
const MAX_AMOUNT = 999999999;

// メモの文字数の上限
const MAX_MEMO = 100;

// 日付を「2026-12-28」の形の文字にする。
// getMonth は 0 から始まるので +1 する。padStart(2, '0') は 1 を「01」にする。
function toDateString(date) {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// 実際にある日付かどうか（2月30日などは不可）。
// /^\d{4}-\d{2}-\d{2}$/ は「正規表現」で、「数字4つ-数字2つ-数字2つ」という形を表す。
function isValidDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  return toDateString(new Date(y, m - 1, d)) === text;
}

// 金額の文字を数にする。全角の数字やカンマも読める。数でなければ NaN（数ではない）
function parseAmount(text) {
  const normalized = String(text).normalize('NFKC').replace(/,/g, '').trim();
  return /^\d+$/.test(normalized) ? Number(normalized) : NaN;
}

// 保存されていた1件が、正しい記録の形かを確かめる
function isValidRecord(r) {
  return (
    r !== null &&
    typeof r === 'object' &&
    typeof r.id === 'string' &&
    Object.hasOwn(CATEGORIES, r.type) &&
    CATEGORIES[r.type].includes(r.category) &&
    isValidDate(r.date) &&
    Number.isInteger(r.amount) &&
    r.amount >= 1 &&
    r.amount <= MAX_AMOUNT &&
    typeof r.memo === 'string' &&
    r.memo.length <= MAX_MEMO
  );
}

// 入力欄の文字を確かめて、記録の形にする。
// 問題があれば errors に理由を入れ、record は null にする。
function validateInput(input, id) {
  const record = {
    id,
    type: input.type,
    date: input.date,
    amount: parseAmount(input.amount),
    category: input.category,
    memo: input.memo.trim(),
  };
  const errors = [];
  if (!Object.hasOwn(CATEGORIES, record.type)) errors.push('種類を選んでください。');
  else if (!CATEGORIES[record.type].includes(record.category)) errors.push('カテゴリを選んでください。');
  if (!isValidDate(record.date)) errors.push('日付を入力してください。');
  if (!(record.amount >= 1 && record.amount <= MAX_AMOUNT)) {
    errors.push('金額は1〜999,999,999の整数で入力してください。');
  }
  if (record.memo.length > MAX_MEMO) errors.push('メモは100文字までです。');
  return errors.length ? { errors, record: null } : { errors, record };
}

// 保存されている文字を、記録の一覧に戻す。壊れていたら null
function parseRecords(text) {
  if (text === null) return [];
  try {
    const data = JSON.parse(text);
    return Array.isArray(data) && data.every(isValidRecord) ? data : null;
  } catch {
    return null;
  }
}

// 収入は「+800円」、支出は「-800円」の形にする
function formatAmount(r) {
  const sign = r.type === 'income' ? '+' : '-';
  return `${sign}${r.amount.toLocaleString('ja-JP')}円`;
}

// 一覧の並び順。新しい日付が上。同じ日付なら、後から記録したものが上
function sortForList(records) {
  return [...records].reverse().sort((a, b) => b.date.localeCompare(a.date));
}

// 「2026-12」の形の月を、delta か月ずらす（-1 なら前の月）
function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  return toDateString(new Date(y, m - 1 + delta, 1)).slice(0, 7);
}

// 「2026-12」を「2026年12月」にする
function formatMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return `${y}年${m}月`;
}

// 指定した月の記録だけを取り出す
function recordsOfMonth(records, month) {
  return records.filter((r) => r.date.startsWith(`${month}-`));
}

// 収入・支出・残高（収入−支出）の合計。
// reduce は「一覧を順に足し合わせる」命令。
function totalsOf(records) {
  const sum = (type) => records.filter((r) => r.type === type).reduce((total, r) => total + r.amount, 0);
  const income = sum('income');
  const expense = sum('expense');
  return { income, expense, balance: income - expense };
}

// 支出をカテゴリごとに足して、金額の大きい順に並べる。share は全体に占める割合（%）
function expenseByCategory(records) {
  const expenses = records.filter((r) => r.type === 'expense');
  const total = totalsOf(expenses).expense;
  return CATEGORIES.expense
    .map((category) => {
      const amount = totalsOf(expenses.filter((r) => r.category === category)).expense;
      return { category, amount, share: total ? (amount / total) * 100 : 0 };
    })
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

// 割合を「25%」の形にする
function formatShare(share) {
  return share < 1 ? '1%未満' : `${Math.round(share)}%`;
}

// 金額を「1,200円」の形にする
function formatYen(amount) {
  return `${amount.toLocaleString('ja-JP')}円`;
}

// 選んだカテゴリの支出だけにする。空の文字は「すべて」
function filterByCategory(records, category) {
  return category ? records.filter((r) => r.type === 'expense' && r.category === category) : records;
}

// カテゴリを1つ選んだときの円グラフは「選んだカテゴリ」と「ほかの支出」の2つにする
function compareItems(byCategory, category) {
  const total = byCategory.reduce((sum, item) => sum + item.amount, 0);
  if (total === 0) return [];
  const amount = byCategory.find((item) => item.category === category)?.amount ?? 0;
  const toItem = (name, value) => ({ category: name, amount: value, share: (value / total) * 100 });
  return [toItem(category, amount), toItem('ほかの支出', total - amount)];
}

// カテゴリごとの今月と先月の支出。今月の大きい順で、どちらも0円のカテゴリは除く
function categoryCompare(now, previous) {
  const amountOf = (records, category) => totalsOf(records.filter((r) => r.category === category && r.type === 'expense')).expense;
  return CATEGORIES.expense
    .map((category) => ({ category, now: amountOf(now, category), previous: amountOf(previous, category) }))
    .filter((item) => item.now > 0 || item.previous > 0)
    .sort((a, b) => b.now - a.now || b.previous - a.previous);
}

// その月の1日から月末までの、日ごとの支出の合計。
// 一覧の番号は0から始まるので、1日は [0] に入る。
function dailyExpenses(records, month) {
  const [y, m] = month.split('-').map(Number);
  const totals = Array(new Date(y, m, 0).getDate()).fill(0);
  for (const r of recordsOfMonth(records, month)) {
    if (r.type === 'expense') totals[Number(r.date.slice(8)) - 1] += r.amount;
  }
  return totals;
}

// 切りのよい数に切り上げる（目盛りの上限に使う）
function roundUp(value) {
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 3, 5, 7.5, 10].find((step) => step * unit >= value) * unit;
}

// グラフの縦の目盛りの上限。家賃のように飛び抜けた日があるときは、ほかの日が見える高さにする
function axisTop(values) {
  const used = values.filter((v) => v > 0).sort((a, b) => b - a);
  if (used.length === 0) return 1000;
  const typical = used[Math.floor(used.length * 0.1)]; // 上から1割の位置の金額
  return roundUp(used[0] > typical * 2 ? typical : used[0]);
}

// 円グラフの項目を作る。7種類以上あるときは、上位5つと「残り」にまとめる
function pieItems(byCategory) {
  if (byCategory.length <= 6) return byCategory;
  const rest = byCategory.slice(5);
  const sum = (key) => rest.reduce((total, item) => total + item[key], 0);
  return [...byCategory.slice(0, 5), { category: '残り', amount: sum('amount'), share: sum('share') }];
}

// 円グラフを描くための CSS（conic-gradient = 扇形の色分け）の文字を作る。
// 項目の間は白いすき間にする。
function pieGradient(items, colors) {
  let start = 0;
  const parts = items.map((item) => {
    const end = start + item.share;
    const gap = items.length > 1 ? Math.min(0.6, item.share / 2) : 0;
    const part = `${colors[item.category]} ${start}% ${end - gap}%, #fff ${end - gap}% ${end}%`;
    start = end;
    return part;
  });
  return `conic-gradient(${parts.join(', ')})`;
}

// 先月との差を「▲ +1,000円（+5.0%）」の形にする。direction は増減の向き
function formatDiff(now, previous) {
  const diff = now - previous;
  const direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'same';
  const mark = { up: '▲ +', down: '▼ ', same: '± ' }[direction];
  // 先月が0円のときは、割合を計算できないので金額の差だけにする
  const rate = previous === 0 ? '' : `（${diff > 0 ? '+' : ''}${((diff / Math.abs(previous)) * 100).toFixed(1)}%）`;
  return { text: `${mark}${formatYen(diff)}${rate}`, direction };
}

// 自動テスト（Node.js）から使えるようにする。ブラウザでは何もしない
if (typeof module !== 'undefined') {
  module.exports = { CATEGORIES, toDateString, isValidDate, parseAmount, validateInput, parseRecords, sortForList, formatAmount, shiftMonth, formatMonth, recordsOfMonth, totalsOf, formatYen, expenseByCategory, formatShare, formatDiff, pieItems, pieGradient, dailyExpenses, roundUp, axisTop, filterByCategory, compareItems, categoryCompare };
}
