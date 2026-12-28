// 【dom.js】画面の部品を扱うための、小さな道具
// DOM（ドム）= JavaScript から見た HTML の部品のこと。
// ほかのファイルもこの道具を使うので、先に読み込みます。

// $('名前') で、HTML の id="名前" の部品を取り出す。
// 何度も使うので、短い名前にしている。
const $ = (id) => document.getElementById(id);

// 新しい部品を作る。例: createText('span', 'memo', 'ランチ')
// → <span class="memo">ランチ</span>
// textContent を使うと、<img> などを入力されても「ただの文字」として表示される（安全対策）。
function createText(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}
