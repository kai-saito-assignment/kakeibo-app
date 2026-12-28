// 【storage.js】記録の保存と読み込み
// localStorage（ローカルストレージ）= ブラウザの中にある小さな保存場所。
// ページを閉じても残る。文字しか保存できないので、JSON という文字の形に変えて入れる。

// 保存するときの名前。この名前で出し入れする
const STORAGE_KEY = 'kakeibo.records.v1';

// 記録の一覧を読み込む。読めないときは null（「何もない」を表す値）を返す。
// try { } catch { } は「失敗するかもしれない処理」を書く形。失敗すると catch の中が動く。
function loadRecords() {
  try {
    return parseRecords(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

// 記録の一覧を保存する。成功したら true、失敗したら false を返す。
// JSON.stringify は、一覧を文字に変える命令。
function saveRecords(records) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

// 一度も保存していないブラウザだけに、サンプルを入れる。
// 全部消したあとは「空の一覧」が保存されるので、もう一度入ることはない。
function addSampleOnFirstVisit() {
  try {
    if (localStorage.getItem(STORAGE_KEY) === null) saveRecords(sampleRecords());
  } catch {
    // 保存場所が使えないときは何もしない（このあとエラーを表示する）
  }
}
