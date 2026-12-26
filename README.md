# NicoNEO bookmarklet

![alt text](imgs/image-3.png)

## 何

ニコニコ大百科のお絵カキコ編集画面で PaintBBS NEO を開き、描画結果を既存の投稿キャンバスへ戻すブックマークレットです。認証・実際の投稿は大百科の標準フォームを使うため、このコードが資格情報や投稿 API を扱うことはありません。

配布版のバージョンは [package.json](package.json) の `version` で管理します。ここを更新してビルドすると、NEO ダイアログの表示へ反映されます。
CODEX使用。

## つかいかた

まずブックマークレットを作ります。

### GoogleChromeの場合

「ページを追加」を選択します。

![alt text](imgs/image.png)

「ブックマークを編集」で分かりやすい名前にして、URLを`dist/bookmarklet-loader.url.txt`の内容にします。

![alt text](imgs/image-1.png)

コピペ用

```javascript
javascript:(async()=>{const i='nico-neo-loader';if(document.getElementById(i))return;let v='main';try{const r=await fetch('https://api.github.com/repos/sakots/niconeo/commits/main',{cache:'no-store',credentials:'omit',headers:{Accept:'application/vnd.github+json'},referrerPolicy:'no-referrer'});if(r.ok){const j=await r.json();if(typeof j.sha==='string'&&/^[0-9a-f]{40}$/.test(j.sha))v=j.sha}}catch{}const s=document.createElement('script');s.id=i;s.charset='UTF-8';s.src='https://cdn.jsdelivr.net/gh/sakots/niconeo@'+v+'/dist/bookmarklet.js'+(v==='main'?'?v='+Date.now():'');s.onerror=()=>{s.remove();alert('NicoNEOの読み込みに失敗しました。')};(document.head||document.documentElement).appendChild(s)})()
```

ニコニコ大百科のスレッドで、「お絵カキコする」を選択し、絵を描く画面にします。

![alt text](imgs/image-2.png)

先ほどのブックマークを呼び出すと、お絵カキコの絵を引き継いで描けます。NEO の下書きがある場合は「お絵カキコの絵を取り込む」「NEO の下書きを復元する」「キャンセル」から選べます。お絵カキコの絵を選んでも、下書きは消えません。

NEO の「投稿」を押すと、編集結果がお絵カキコの画面に反映されます。「投稿」せずに閉じた場合は元の絵は変わりません。大百科への送信は、元の画面の「投稿」ボタンで行います。

![alt text](imgs/image-4.png)

できた！

## ビルドと導入

`package.json` の `packageManager` で指定したバージョンの pnpm を使用します。

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm run build
```

生成される `dist/bookmarklet.url.txt` の一行全体を、ブックマークの URL に貼り付けてください。お絵カキコ編集画面でそのブックマークを実行し、NEO 側の「投稿」を押すと絵が元のキャンバスへ反映されます。続けて元ページの「投稿」ボタンで送信してください。

キャンバス取り込みの回帰テストは、Chrome と curl がある環境で `pnpm run build` の後に `node scripts/test-canvas-import.mjs` を実行します。Chrome の実行ファイルは環境変数 `CHROME` で指定できます。

### 短いローダー版

`appneo` と同じ GitHub API + jsDelivr 方式のローダーを生成できます。`sakots/niconeo` の `main` に `dist/bookmarklet.js` をコミットして公開してください。

```sh
pnpm run build:loader
```

`dist/bookmarklet-loader.url.txt` が生成されます。ローダーは GitHub API から `main` の最新コミット SHA を取得して `https://cdn.jsdelivr.net/gh/sakots/niconeo@<SHA>/dist/bookmarklet.js` を読み込みます。API に接続できない場合だけ、キャッシュ回避パラメータ付きの `main` を読み込みます。本体（約 4 KB）は起動時に取得するため、ブックマーク URL 自体は約 750 文字です。ローダーの script 要素は実行後も残し、NEO の実行中に読み込み元が消えないようにしています。

NEO 本体と CSS は起動時に公式 `funige/neo` の `master` 最新コミット SHA を GitHub API から取得し、SHA 固定の jsDelivr URL で読み込みます。GitHub API または jsDelivr を利用できない場合は、`https://oekakibbs.moe/apps/neo/` の `neo.js` / `neo.css` をキャッシュ回避パラメータ付きで使います。どちらも大百科側の Content Security Policy により禁止されている環境では起動できません。

## OpenSpec での開発

`pnpm install --frozen-lockfile` で、このリポジトリが使用する OpenSpec CLI もインストールされます。グローバルインストールは不要です。

- `/opsx:propose` で変更を提案し、`openspec/changes/` に要件と作業項目をまとめます。
- `/opsx:apply` で作業項目に沿って実装します。仕様・資料を先に更新し、テストを書いてから実装します。
- 検証が通ったら `/opsx:archive` で変更を閉じ、確定した仕様を `openspec/specs/` に反映します。

CLI では `pnpm exec openspec list` で進行中の変更を確認し、`pnpm exec openspec validate <変更名> --strict` で提案を検証できます。

## 実装上の前提

お絵カキコの投稿用キャンバスは `#OImgBlog` です。NEO の「投稿」は PaintBBS プロトコルで送信せず、このキャンバスに PNG 相当のピクセルを転記して `input` / `change` イベントを発火します。操作用の `#OEditBlog` ではなく投稿用キャンバスを明示的に更新するため、投稿時に空の画像になる問題を防ぎます。投稿ボタンは自動クリックせず、利用者が大百科ページで最終確認して送信します。

## 更新履歴

### [2026/12/26] v0.1.0

- 起動時にお絵カキコの絵を取り込む機能を追加。
- 保存済みの下書きがあるときに、取り込み・復元・キャンセルを選べる機能を追加。

### [2026/09/13] v0.0.0

- リポジトリ生やした
