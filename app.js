// 画面の表示、ボタンの動き、保存。
// 入力された文字は textContent だけで表示します（タグとして解釈させないため）。

const STORAGE_KEY = 'kakeibo.records.v1';
const BROKEN_MESSAGE = '保存データを読み込めません。上書きを防ぐため、記録できないようにしています。';

const $ = (id) => document.getElementById(id);

// 編集している記録の番号。新しく追加するときは null
let editingId = null;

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
  $('form').scrollIntoView();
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

function showSaved(records) {
  if (records === null) {
    $('error').textContent = BROKEN_MESSAGE;
    $('submit').disabled = true;
    return;
  }
  $('count').textContent = `保存されている記録: ${records.length}件`;
  $('list').replaceChildren(...sortForList(records).map(createRow));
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
      $('error').textContent = '編集していた記録は、すでに削除されています。';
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
    resetForm();
    $('message').textContent = '更新しました。';
  } else {
    $('message').textContent = '記録しました。';
    $('amount').value = '';
    $('memo').value = '';
  }
  showSaved(records);
}

$('date').value = toDateString(new Date());
$('type-expense').addEventListener('change', showCategories);
$('type-income').addEventListener('change', showCategories);
$('form').addEventListener('submit', handleSubmit);
$('cancel').addEventListener('click', resetForm);
showCategories();
showSaved(loadRecords());
