// 【app.js】アプリの中心。画面の切り替えと、ボタンを押したときの動き
//
// 流れ:
// 1. 一番下の「ここから実行」で、ボタンに動きを登録して、最初の表示をする
// 2. ボタンが押されると、handle〜 という名前の関数が動く
// 3. 記録が変わったら、showSaved で画面を描き直す

// 保存データが壊れているときに出す文章。
// const は「あとから入れ替えない値」、let は「入れ替える値」。
const BROKEN_MESSAGE = '保存データを読み込めません。上書きを防ぐため、記録できないようにしています。';

// 編集している記録の番号。新しく追加するときは null
let editingId = null;

// 画面に表示している月（「2026-12」の形）。最初は今月。
// slice(0, 7) は、文字の先頭から7文字を取り出す。
let viewMonth = toDateString(new Date()).slice(0, 7);

// 入力欄で選ばれている種類。'income'（収入）か 'expense'（支出）。
// 条件 ? A : B は「条件が正しければ A、違えば B」という書き方。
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

// 「home」と「input」の画面を切り替える。
// hidden = true にした部品は、画面に表示されない。
function showScreen(name) {
  for (const screen of ['home', 'input']) {
    $(`screen-${screen}`).hidden = screen !== name;
    if (screen === name) $(`tab-${screen}`).setAttribute('aria-current', 'page');
    else $(`tab-${screen}`).removeAttribute('aria-current');
  }
  $('toolbar').hidden = name !== 'home'; // 月とフィルターは home だけ
  $('top').scrollIntoView();
}

// 下（上）のタブを押して移動したとき
function openScreen(name) {
  $('message').textContent = '';
  $('list-message').textContent = '';
  showScreen(name);
  // グラフは表示中の幅に合わせて描くので、home に戻ったら描き直す
  if (name === 'home') showSaved(loadRecords());
}

// 入力フォームを「追加」と「編集」で切り替える
function setEditing(id) {
  editingId = id;
  $('form-title').textContent = id === null ? '記録を追加' : '記録を編集';
  $('submit').textContent = id === null ? '記録する' : '更新する';
  $('cancel').hidden = id === null;
}

// 支出・収入の選択を合わせて、カテゴリも作り直す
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

// 「編集」ボタン: 記録の内容を入力欄に入れて、入力画面に移る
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

// 記録の一覧の1行分を作る。
// addEventListener は「この部品が押されたら、この関数を動かす」という登録。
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

// 画面の描き直し。表示中の月の合計・グラフ・一覧をすべて作り直す。
// records?.some(...) の ?. は「records があるときだけ実行する」という意味。
function showSaved(records) {
  $('month-label').textContent = formatMonth(viewMonth);
  $('sample-notice').hidden = !records?.some(isSample);
  // 保存データが壊れているときは、記録できないようにして終わる
  if (records === null) {
    $('error').textContent = BROKEN_MESSAGE;
    $('list-error').textContent = BROKEN_MESSAGE; // 最初に開く home 画面にも出す
    $('submit').disabled = true;
    return;
  }
  // 1. 表示中の月の記録と合計
  const monthly = recordsOfMonth(records, viewMonth);
  const totals = totalsOf(monthly);
  $('total-income').textContent = formatYen(totals.income);
  // カテゴリを選んだときは、支出のKPIとグラフをそのカテゴリにする（収入と残高は全体のまま）
  const category = $('filter').value;
  const expense = totalsOf(filterByCategory(monthly, category)).expense;
  $('expense-label').textContent = category ? `${category}の支出` : '支出';
  $('total-expense').textContent = formatYen(expense);
  $('total-balance').textContent = formatYen(totals.balance);
  // 2. 先月の合計と先月比
  const previous = recordsOfMonth(records, shiftMonth(viewMonth, -1));
  const previousTotals = totalsOf(previous);
  const previousExpense = totalsOf(filterByCategory(previous, category)).expense;
  showDiff('expense', expense, previousExpense, previous.length > 0);
  for (const key of ['income', 'balance']) {
    showDiff(key, totals[key], previousTotals[key], previous.length > 0);
  }
  // 3. グラフ
  const byCategory = expenseByCategory(monthly);
  $('pie-title').textContent = category ? `支出全体に占める${category}の割合` : 'カテゴリ別の支出';
  showPie(category ? compareItems(byCategory, category) : pieItems(byCategory));
  const compared = categoryCompare(monthly, previous);
  $('compare-title').textContent = category ? `${category}の先月比` : 'カテゴリ別の先月比';
  showCompare(compared.filter((item) => !category || item.category === category), previous.length > 0);
  const filtered = filterByCategory(records, category);
  $('day-title').textContent = category ? `日ごとの${category}の支出` : '日ごとの支出';
  showDays(dailyExpenses(filtered, viewMonth), dailyExpenses(filtered, shiftMonth(viewMonth, -1)));
  // 4. 記録の一覧
  $('count').textContent = `この月の記録: ${monthly.length}件`;
  $('list').replaceChildren(...sortForList(monthly).map(createRow));
}

// ◀▶ ボタン: 月を前後に動かす
function changeMonth(delta) {
  viewMonth = shiftMonth(viewMonth, delta);
  $('list-message').textContent = '';
  $('list-error').textContent = '';
  showSaved(loadRecords());
}

// 「削除」ボタン: 確認してから、その記録だけを消す。
// filter は「条件に合うものだけを残す」命令。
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

// 今月の記録がなく、サンプルがあるときは、サンプルの一番新しい月を最初に表示する
function chooseFirstMonth(records) {
  if (records === null || recordsOfMonth(records, viewMonth).length > 0) return;
  const dates = records.filter(isSample).map((r) => r.date).sort();
  if (dates.length) viewMonth = dates[dates.length - 1].slice(0, 7);
}

// 「サンプルを消す」ボタン。自分で入力した記録は残す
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

// 「記録する」「更新する」ボタン: 入力を確かめて保存する
function handleSubmit(event) {
  event.preventDefault(); // ページの再読み込みを止める
  $('message').textContent = '';
  $('list-message').textContent = '';

  // 1. 記録の番号を決める（編集のときは変えない）
  // ?? は「左が null なら右を使う」という意味
  const id = editingId ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  // 2. 入力の確認（logic.js の validateInput）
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

  // 3. 別のタブで増えた分を消さないように、保存の直前に読み直す
  const records = loadRecords();
  if (records === null) {
    showSaved(records);
    return;
  }
  // 4. 編集なら置き換え、追加なら末尾に足す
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
  // 5. 保存して、画面を更新する
  // ! は「〜ではない」という意味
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

// ---------- ここから実行（ページを開いたときに動く） ----------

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
// 入力欄の日付は、最初は今日
$('date').value = toDateString(new Date());
// ボタンや入力欄に、動きを登録する（change=選び直した、submit=送信した、click=押した）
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
// 最初の表示: カテゴリ → 初回サンプル → 読み込み → 画面を描く
showCategories();
addSampleOnFirstVisit();
const firstRecords = loadRecords();
chooseFirstMonth(firstRecords);
showSaved(firstRecords);
