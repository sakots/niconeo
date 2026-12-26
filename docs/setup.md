# 準備

ニコニコ大百科のお絵カキコと、ブックマークレットを実行できるブラウザーが必要です。以下は Google Chrome での登録手順です。

## URL ファイルを選ぶ

[GitHub Releases](https://github.com/sakots/niconeo/releases/latest) の配布ファイルから選びます。

| ファイル | 動作 |
| --- | --- |
| `bookmarklet-loader.url.txt` | 短いローダー版。起動するたびに NicoNEO の `main` の本体を読み込みます。 |
| `bookmarklet.url.txt` | 本体入り。ダウンロードした版の NicoNEO を使います。PaintBBS NEO 自体は起動時に読み込みます。 |

## Chrome に登録する

1. ブックマークバーを右クリックし、「ページを追加」を選びます。

   ![ブックマークバーのメニュー](../imgs/image.png)

2. 名前を「NicoNEO」などにし、URL 欄に選んだテキストファイルの内容を `javascript:` から末尾まで貼り付けて保存します。ファイルへのリンクではなく、ファイルの中身を貼り付けます。

   ![ブックマークの名前と URL の入力欄](../imgs/image-1.png)

次は [使い方](usage.md) を参照してください。
