# NicoNEO bookmarklet

![Last commit](https://img.shields.io/github/last-commit/sakots/niconeo)
![version](https://img.shields.io/github/v/release/sakots/niconeo)
![Downloads](https://img.shields.io/github/downloads/sakots/niconeo/total)
![License](https://img.shields.io/github/license/sakots/niconeo)

![お絵カキコ編集画面で開いた PaintBBS NEO](imgs/image-3.png)

NicoNEO は、ニコニコ大百科のお絵カキコ編集画面で PaintBBS NEO を使えるようにするブックマークレットです。描画結果はお絵カキコのキャンバスへ戻し、送信は大百科の標準フォームで行います。

## 資料

| 資料 | 内容 |
| --- | --- |
| [準備](docs/setup.md) | 配布ファイルの選び方と Chrome への登録 |
| [使い方](docs/usage.md) | 描画の開始、下書きの復元、投稿 |
| [困ったときは](docs/troubleshooting.md) | 起動・取り込み・投稿で困ったときの確認事項 |
| [しくみ](docs/architecture.md) | ブックマークレットの読み込みとキャンバスの扱い |
| [開発](docs/development.md) | ビルド、テスト、OpenSpec の進め方 |

## 更新履歴

全バージョンの履歴は [changelog.md](changelog.md) を参照してください。

### [2026/12/28] v0.1.1

- 「窓」で描画領域を広げたときに、タイトルバーがツールバーを隠す問題を修正。

### [2026/12/26] v0.1.0

- 起動時にお絵カキコの絵を取り込む機能を追加。
- 保存済みの下書きがあるときに、取り込み・復元・キャンセルを選べる機能を追加。
