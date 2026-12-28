// 画面の表示、ボタンの動き、保存。
// 入力された文字は textContent だけで表示します（タグとして解釈させないため）。

const STORAGE_KEY = 'kakeibo.records.v1';
const BROKEN_MESSAGE = '保存データを読み込めません。上書きを防ぐため、記録できないようにしています。';

const $ = (id) => document.getElementById(id);

// 円グラフの色。カテゴリごとに決めておき、順位が変わっても色は変えない
const COLORS = {
  住居: '#b94e08',
  食費: '#f28c28',
  水道光熱: '#f6c250',
  娯楽: '#d4483b',
  交通費: '#e98ba0',
  日用品: '#8a9a3b',
  通信: '#7a5c9e',
  医療: '#3e8e8a',
  その他: '#8c7b6f',
  残り: '#dccabb',
  ほかの支出: '#dccabb',
};

// 編集している記録の番号。新しく追加するときは null
let editingId = null;
// 画面に表示している月（「2026-12」の形）。最初は今月
let viewMonth = toDateString(new Date()).slice(0, 7);

function selectedType() {
  return $('type-income').checked ? 'income' : 'expense';
}

// 種類に合わせて、カテゴリの選択肢を作り直す
function showCategories() {
  const options = CATEGORIES[selectedType()].map((name) => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    return option;
  });
  $('category').replaceChildren(...options);
  $('category').value = CATEGORIES[selectedType()][0];
}

// タグ名・クラス名・文字を指定して、画面の部品を作る
function createText(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// 「home」と「input」の画面を切り替える
function showScreen(name) {
  for (const screen of ['home', 'input']) {
    $(`screen-${screen}`).hidden = screen !== name;
    if (screen === name) $(`tab-${screen}`).setAttribute('aria-current', 'page');
    else $(`tab-${screen}`).removeAttribute('aria-current');
  }
  $('toolbar').hidden = name !== 'home'; // 月とフィルターは home だけ
  $('top').scrollIntoView();
}

// タブを押して移動したときは、前のお知らせを消す
function openScreen(name) {
  $('message').textContent = '';
  $('list-message').textContent = '';
  showScreen(name);
  // グラフは表示中の幅に合わせて描くので、home に戻ったら描き直す
  if (name === 'home') showSaved(loadRecords());
}

// フォームを「追加」と「編集」で切り替える
function setEditing(id) {
  editingId = id;
  $('form-title').textContent = id === null ? '記録を追加' : '記録を編集';
  $('submit').textContent = id === null ? '記録する' : '更新する';
  $('cancel').hidden = id === null;
}

function setType(type) {
  $('type-expense').checked = type === 'expense';
  $('type-income').checked = type === 'income';
  showCategories();
}

// 編集をやめて、空の追加フォームに戻す
function resetForm() {
  setEditing(null);
  setType('expense');
  $('date').value = toDateString(new Date());
  $('amount').value = '';
  $('memo').value = '';
  $('error').textContent = '';
}

// 記録の内容を入力欄に入れる
function handleEdit(record) {
  setEditing(record.id);
  setType(record.type);
  $('date').value = record.date;
  $('amount').value = String(record.amount);
  $('category').value = record.category;
  $('memo').value = record.memo;
  $('error').textContent = '';
  $('message').textContent = '';
  $('list-message').textContent = '';
  showScreen('input');
}

// 一覧の1行分を作る
function createRow(record) {
  const editButton = createText('button', 'edit', '編集');
  editButton.type = 'button';
  editButton.addEventListener('click', () => handleEdit(record));
  const deleteButton = createText('button', 'delete', '削除');
  deleteButton.type = 'button';
  deleteButton.addEventListener('click', () => handleDelete(record));
  const actions = createText('div', 'actions', '');
  actions.append(editButton, deleteButton);

  const row = document.createElement('li');
  row.append(
    createText('span', 'date', record.date),
    createText('span', 'category', record.category),
    createText('span', `amount ${record.type}`, formatAmount(record)),
    createText('span', 'memo', record.memo),
    actions,
  );
  return row;
}

// 凡例（色の見本・カテゴリ名・金額と割合）の1行を作る
function createLegendRow(item) {
  const swatch = createText('span', 'swatch', '');
  swatch.style.background = COLORS[item.category];

  const row = document.createElement('li');
  row.append(
    swatch,
    createText('span', 'legend-name', item.category),
    createText('span', 'legend-value', `${formatYen(item.amount)}（${formatShare(item.share)}）`),
  );
  return row;
}

function showPie(items) {
  $('chart-empty').textContent = items.length ? '' : 'この月の支出はありません。';
  $('pie').hidden = items.length === 0;
  $('pie').style.background = items.length ? pieGradient(items, COLORS) : '';
  const summary = items.map((item) => `${item.category} ${formatShare(item.share)}`).join('、');
  $('pie').setAttribute('aria-label', `支出の割合: ${summary}`);
  $('chart').replaceChildren(...items.map(createLegendRow));
}

// グラフの部品（SVG）を作る
function createSvg(tag, attributes, text) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

// 日ごとの支出。今月は棒、先月は線で描く
function showDays(now, previous) {
  // 画面の幅に合わせて描く。狭い画面では720pxにして、横にスワイプして見る
  const width = Math.max(720, $('day-chart').clientWidth || 0);
  const left = 52;
  // 横に広い画面では低くして、スクロールせずに見えるようにする
  const chartHeight = width >= 900 ? 126 : 162;
  const bottom = chartHeight - 22;
  const height = bottom - 10;
  const days = now.length; // 表示中の月の日数
  const slot = (width - left - 4) / days; // 1日分の横幅
  const before = previous.slice(0, days);
  const top = axisTop([...now, ...previous]);
  const x = (i) => left + slot * i + slot / 2;
  const y = (value) => bottom - (Math.min(value, top) / top) * height;
  const parts = [];

  for (const value of [0, top / 2, top]) {
    parts.push(createSvg('line', { x1: left, x2: width - 4, y1: y(value), y2: y(value), class: 'grid' }));
    parts.push(createSvg('text', { x: left - 4, y: y(value) + 4, 'text-anchor': 'end' }, value.toLocaleString('ja-JP')));
  }
  for (let i = 0; i < days; i += 1) {
    parts.push(createSvg('text', { x: x(i), y: bottom + 16, 'text-anchor': 'middle', class: 'day-label' }, String(i + 1)));
  }

  now.forEach((value, i) => {
    if (value === 0) return;
    parts.push(createSvg('rect', { x: x(i) - slot * 0.35, y: y(value), width: slot * 0.7, height: bottom - y(value), class: 'day-bar' }));
  });
  const hasPrevious = previous.some((v) => v > 0);
  if (hasPrevious) {
    const points = before.map((value, i) => `${x(i)},${y(value)}`).join(' ');
    parts.push(createSvg('polyline', { points, class: 'day-line' }));
  }

  // 日付の列を押すと、その日の金額を下に表示する
  for (let i = 0; i < days; i += 1) {
    const hit = createSvg('rect', { x: left + slot * i, y: 0, width: slot, height: bottom, class: 'day-hit' });
    const show = () => {
      const last = i < previous.length ? formatYen(previous[i]) : 'なし';
      $('day-detail').textContent = `${i + 1}日: 今月 ${formatYen(now[i])} ／ 先月 ${last}`;
    };
    hit.addEventListener('click', show);
    hit.addEventListener('pointerenter', show);
    parts.push(hit);
  }

  const svg = createSvg('svg', { viewBox: `0 0 ${width} ${chartHeight}`, width, height: chartHeight, role: 'img', 'aria-label': '日ごとの支出のグラフ' });
  svg.append(...parts);
  $('day-chart').replaceChildren(svg);

  // 目盛りを超えた日は、金額を文字で示す
  const over = [];
  now.forEach((v, i) => v > top && over.push(`${i + 1}日の今月 ${formatYen(v)}`));
  before.forEach((v, i) => v > top && over.push(`${i + 1}日の先月 ${formatYen(v)}`));
  const notes = over.length ? [`目盛りを超えた分: ${over.join('、')}`] : [];
  // 先月のほうが日数が多いとき、はみ出した日は文字で示す
  previous.slice(days).forEach((v, i) => v > 0 && notes.push(`先月${days + i + 1}日の支出は${formatYen(v)}です。`));
  if (!hasPrevious) {
    const name = $('filter').value;
    notes.push(name ? `先月の${name}の支出はありません。` : '先月の支出の記録はありません。');
  }
  $('day-note').textContent = notes.join(' ');
  $('day-detail').textContent = 'グラフを押すと、その日の金額が出ます。';
}

// カテゴリ別の先月比。今月と先月を横棒で並べる
function showCompare(items, hasPrevious) {
  const max = Math.max(1, ...items.flatMap((item) => [item.now, item.previous]));
  $('compare-note').textContent = !items.length ? '比べる支出がありません。' : hasPrevious ? '' : '先月の記録はありません。';
  $('compare').replaceChildren(
    ...items.map((item) => {
      const bars = createText('div', 'bars', '');
      for (const [className, value] of [['bar now', item.now], ['bar before', item.previous]]) {
        const bar = createText('span', className, '');
        bar.style.width = `${(value / max) * 100}%`;
        bars.append(bar);
      }
      const diff = hasPrevious ? formatDiff(item.now, item.previous) : null;
      const color = !diff || diff.direction === 'same' ? '' : diff.direction === 'down' ? 'good' : 'bad';
      const change = diff ? diff.text.replace(/（.*）/, '') : ''; // 狭いので割合は省く

      const row = document.createElement('li');
      row.title = `${item.category}: 今月 ${formatYen(item.now)} ／ 先月 ${formatYen(item.previous)}`;
      row.append(
        createText('span', 'compare-name', item.category),
        bars,
        createText('span', 'compare-now', formatYen(item.now)),
        createText('span', `compare-diff ${color}`, change),
      );
      return row;
    }),
  );
}

// 先月比を表示する。支出は増えると悪い、収入と残高は増えると良い
function showDiff(key, now, previous, hasPrevious) {
  const element = $(`diff-${key}`);
  if (!hasPrevious) {
    element.textContent = '先月の記録なし';
    element.className = '';
    return;
  }
  const { text, direction } = formatDiff(now, previous);
  const good = key === 'expense' ? 'down' : 'up';
  element.textContent = text;
  element.className = direction === 'same' ? '' : direction === good ? 'good' : 'bad';
}

// 読めないときは null
function loadRecords() {
  try {
    return parseRecords(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

// 保存できたら true
function saveRecords(records) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

// 表示中の月の合計と一覧を描き直す
function showSaved(records) {
  $('month-label').textContent = formatMonth(viewMonth);
  $('sample-notice').hidden = !records?.some(isSample);
  if (records === null) {
    $('error').textContent = BROKEN_MESSAGE;
    $('list-error').textContent = BROKEN_MESSAGE; // 最初に開く home 画面にも出す
    $('submit').disabled = true;
    return;
  }
  const monthly = recordsOfMonth(records, viewMonth);
  const totals = totalsOf(monthly);
  $('total-income').textContent = formatYen(totals.income);
  // カテゴリを選んだときは、支出のKPIとグラフをそのカテゴリにする（収入と残高は全体のまま）
  const category = $('filter').value;
  const expense = totalsOf(filterByCategory(monthly, category)).expense;
  $('expense-label').textContent = category ? `${category}の支出` : '支出';
  $('total-expense').textContent = formatYen(expense);
  $('total-balance').textContent = formatYen(totals.balance);
  const previous = recordsOfMonth(records, shiftMonth(viewMonth, -1));
  const previousTotals = totalsOf(previous);
  const previousExpense = totalsOf(filterByCategory(previous, category)).expense;
  showDiff('expense', expense, previousExpense, previous.length > 0);
  for (const key of ['income', 'balance']) {
    showDiff(key, totals[key], previousTotals[key], previous.length > 0);
  }
  const byCategory = expenseByCategory(monthly);
  $('pie-title').textContent = category ? `支出全体に占める${category}の割合` : 'カテゴリ別の支出';
  showPie(category ? compareItems(byCategory, category) : pieItems(byCategory));
  const compared = categoryCompare(monthly, previous);
  $('compare-title').textContent = category ? `${category}の先月比` : 'カテゴリ別の先月比';
  showCompare(compared.filter((item) => !category || item.category === category), previous.length > 0);
  const filtered = filterByCategory(records, category);
  $('day-title').textContent = category ? `日ごとの${category}の支出` : '日ごとの支出';
  showDays(dailyExpenses(filtered, viewMonth), dailyExpenses(filtered, shiftMonth(viewMonth, -1)));
  $('count').textContent = `この月の記録: ${monthly.length}件`;
  $('list').replaceChildren(...sortForList(monthly).map(createRow));
}

function changeMonth(delta) {
  viewMonth = shiftMonth(viewMonth, delta);
  $('list-message').textContent = '';
  $('list-error').textContent = '';
  showSaved(loadRecords());
}

function handleDelete(record) {
  $('list-error').textContent = '';
  $('list-message').textContent = '';
  if (!confirm(`この記録を削除しますか？\n${record.date} ${record.category} ${formatAmount(record)}`)) return;

  const records = loadRecords();
  if (records === null) {
    showSaved(records);
    return;
  }
  const rest = records.filter((r) => r.id !== record.id);
  if (!saveRecords(rest)) {
    $('list-error').textContent = '削除できませんでした。ブラウザの設定を確認してください。';
    return;
  }
  if (editingId === record.id) resetForm();
  $('list-message').textContent = '削除しました。';
  showSaved(rest);
}

// 一度も保存していないブラウザだけに、サンプルを入れる。
// 全部消したあとは空の一覧が保存されるので、もう一度入ることはない
function addSampleOnFirstVisit() {
  try {
    if (localStorage.getItem(STORAGE_KEY) === null) saveRecords(sampleRecords());
  } catch {
    // 保存場所が使えないときは何もしない（このあとエラーを表示する）
  }
}

// 今月の記録がなく、サンプルがあるときは、サンプルの一番新しい月を最初に表示する
function chooseFirstMonth(records) {
  if (records === null || recordsOfMonth(records, viewMonth).length > 0) return;
  const dates = records.filter(isSample).map((r) => r.date).sort();
  if (dates.length) viewMonth = dates[dates.length - 1].slice(0, 7);
}

// サンプルだけを消す。自分で入力した記録は残す
function handleClearSample() {
  $('list-error').textContent = '';
  if (!confirm('サンプルの記録をすべて削除しますか？（編集したサンプルも消えます）')) return;

  const records = loadRecords();
  if (records === null) {
    showSaved(records);
    return;
  }
  const rest = records.filter((r) => !isSample(r));
  if (!saveRecords(rest)) {
    $('list-error').textContent = '削除できませんでした。ブラウザの設定を確認してください。';
    return;
  }
  if (editingId !== null && !rest.some((r) => r.id === editingId)) resetForm();
  viewMonth = toDateString(new Date()).slice(0, 7);
  $('list-message').textContent = 'サンプルを消しました。';
  showSaved(rest);
}

function handleSubmit(event) {
  event.preventDefault(); // ページの再読み込みを止める
  $('message').textContent = '';
  $('list-message').textContent = '';

  // 編集のときは、番号を変えない
  const id = editingId ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const { errors, record } = validateInput(
    {
      type: selectedType(),
      date: $('date').value,
      amount: $('amount').value,
      category: $('category').value,
      memo: $('memo').value,
    },
    id,
  );
  $('error').textContent = errors.join(' ');
  if (!record) return;

  // 別のタブで増えた分を消さないように、保存の直前に読み直す
  const records = loadRecords();
  if (records === null) {
    showSaved(records);
    return;
  }
  const isEdit = editingId !== null;
  if (isEdit) {
    const index = records.findIndex((r) => r.id === editingId);
    if (index === -1) {
      // 別のタブで削除されていた場合
      resetForm();
      showScreen('home');
      $('list-error').textContent = '編集していた記録は、すでに削除されています。';
      showSaved(records);
      return;
    }
    records[index] = record;
  } else {
    records.push(record);
  }
  if (!saveRecords(records)) {
    $('error').textContent = '保存できませんでした。ブラウザの空き容量や設定を確認してください。';
    return;
  }
  if (isEdit) {
    // 編集は一覧から来るので、home 画面に戻る
    resetForm();
    showScreen('home');
    $('list-message').textContent = '更新しました。';
  } else {
    $('message').textContent = '記録しました。';
    $('amount').value = '';
    $('memo').value = '';
  }
  // 保存した記録が見えるように、その月の表示にする
  viewMonth = record.date.slice(0, 7);
  showSaved(records);
}

// フィルターの選択肢を作る。先頭は「すべて」
$('filter').replaceChildren(
  ...['', ...CATEGORIES.expense].map((name) => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name || 'すべて';
    return option;
  }),
);
$('filter').addEventListener('change', () => showSaved(loadRecords()));

$('date').value = toDateString(new Date());
$('type-expense').addEventListener('change', showCategories);
$('type-income').addEventListener('change', showCategories);
$('form').addEventListener('submit', handleSubmit);
$('cancel').addEventListener('click', () => {
  resetForm();
  showScreen('home');
});
$('tab-home').addEventListener('click', () => openScreen('home'));
$('tab-input').addEventListener('click', () => openScreen('input'));
$('prev-month').addEventListener('click', () => changeMonth(-1));
$('next-month').addEventListener('click', () => changeMonth(1));
$('clear-sample').addEventListener('click', handleClearSample);
// 画面の幅が変わったら、グラフを描き直す
if (typeof window !== 'undefined') window.addEventListener('resize', () => showSaved(loadRecords()));
showCategories();
addSampleOnFirstVisit();
const firstRecords = loadRecords();
chooseFirstMonth(firstRecords);
showSaved(firstRecords);
