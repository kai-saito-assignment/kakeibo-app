// 画面の表示、ボタンの動き、保存。
// 入力された文字は textContent だけで表示します（タグとして解釈させないため）。

const STORAGE_KEY = 'kakeibo.records.v1';
const BROKEN_MESSAGE = '保存データを読み込めません。上書きを防ぐため、記録できないようにしています。';

const $ = (id) => document.getElementById(id);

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

// 一覧の1行分を作る
function createRow(record) {
  const button = createText('button', 'delete', '削除');
  button.type = 'button';
  button.addEventListener('click', () => handleDelete(record));

  const row = document.createElement('li');
  row.append(
    createText('span', 'date', record.date),
    createText('span', 'category', record.category),
    createText('span', `amount ${record.type}`, formatAmount(record)),
    createText('span', 'memo', record.memo),
    button,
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
  $('list-message').textContent = '削除しました。';
  showSaved(rest);
}

function handleSubmit(event) {
  event.preventDefault(); // ページの再読み込みを止める
  $('message').textContent = '';
  $('list-message').textContent = '';

  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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
  records.push(record);
  if (!saveRecords(records)) {
    $('error').textContent = '保存できませんでした。ブラウザの空き容量や設定を確認してください。';
    return;
  }
  $('message').textContent = '記録しました。';
  $('amount').value = '';
  $('memo').value = '';
  showSaved(records);
}

$('date').value = toDateString(new Date());
$('type-expense').addEventListener('change', showCategories);
$('type-income').addEventListener('change', showCategories);
$('form').addEventListener('submit', handleSubmit);
showCategories();
showSaved(loadRecords());
