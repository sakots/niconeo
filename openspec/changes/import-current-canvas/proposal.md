# Proposal

## Why

現在の NicoNEO は空の描画領域から始まるため、お絵カキコですでに描いた内容を PaintBBS NEO で続けて編集できない。

## What Changes

- ブックマークレットの起動時に、現在のお絵カキコの投稿用キャンバスを NEO の初期画像として自動で取り込む。
- NEO を閉じるだけなら元のキャンバスは変えない。元のキャンバスへ反映する既存の「投稿」操作は維持する。
- 対象外: 操作用キャンバス、画像ファイル、編集履歴の取り込み。大百科の送信手順の変更。

## Capabilities

### New Capabilities

- `oekakiko-canvas-import`: 起動時に投稿用キャンバスの画像を取り込み、NEO で編集を続けられる。

### Modified Capabilities

なし。

## Impact

- `src/bookmarklet.ts` の起動処理、開発・利用手順、および配布用ブックマークレットの生成物。
