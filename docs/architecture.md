# しくみ

## 読み込み

短いローダー版は GitHub API で NicoNEO の `main` の最新コミット SHA を取得し、jsDelivr からその SHA の `dist/bookmarklet.js` を読み込みます。SHA を取得できなければ、キャッシュ回避パラメーター付きの `main` を使います。本体入りの版はこの段階を省きます。

どちらの版も、PaintBBS NEO のスクリプトと CSS は公式 [`funige/neo`](https://github.com/funige/neo) の `master` の最新コミットを jsDelivr から読み込みます。取得に失敗した場合は `https://oekakibbs.moe/apps/neo/` を代替配信元として使います。

## 絵の取り込みと反映

- 取り込み元と反映先は投稿用キャンバス `#OImgBlog` です。操作用の `#OEditBlog` は使いません。
- 起動時点の画像を NEO の編集レイヤーに読み込みます。保存済みの下書きを選択した場合は、代わりに下書きのレイヤーを復元します。
- NEO 側の「投稿」で合成画像を投稿用キャンバスに描き戻し、`input` と `change` イベントを通知します。PaintBBS プロトコルでの送信は行いません。
- 大百科の標準フォームが認証と実際の投稿を担当します。NicoNEO は資格情報を扱わず、投稿 API も直接呼び出しません。

動作の要件は [OpenSpec の基準仕様](../openspec/specs/oekakiko-canvas-import/spec.md) を参照してください。
