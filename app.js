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

// 読めないときは null
function loadRecords() {
  try {
    return parseRecords(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function showSaved(records) {
  if (records === null) {
    $('error').textContent = BROKEN_MESSAGE;
    $('submit').disabled = true;
    return;
  }
  $('count').textContent = `保存されている記録: ${records.length}件`;
  $('latest').textContent = records.length ? `最後に記録: ${describeRecord(records[records.length - 1])}` : '';
}

function handleSubmit(event) {
  event.preventDefault(); // ページの再読み込みを止める
  $('message').textContent = '';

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
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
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
