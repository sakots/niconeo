# 開発

## ビルドとテスト

[package.json](../package.json) の `packageManager` に指定された pnpm を使います。コマンドはリポジトリのルートで実行します。

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm run build
pnpm run build:loader
```

- `pnpm run build` は `dist/bookmarklet.js` と本体入りの `dist/bookmarklet.url.txt` を生成します。`package.json` の `version` はビルド時に NEO ダイアログの表示へ反映されます。
- `pnpm run build:loader` は `dist/bookmarklet-loader.url.txt` を生成します。配布するローダーは `sakots/niconeo` の `main` にある `dist/bookmarklet.js` を読み込みます。
- Chrome と curl が使える環境では、ビルド後に `node scripts/test-canvas-import.mjs` で取り込み・下書き・反映の回帰テストを実行できます。Chrome の実行ファイルは環境変数 `CHROME` で指定できます。

## OpenSpec

作業ルールは [AGENTS.md](../AGENTS.md) を参照してください。仕様・資料、テスト、実装の順に進めます。

1. `/opsx:propose` で変更を提案し、`openspec/changes/` に要件と作業項目をまとめます。
2. `/opsx:apply` で作業項目に沿って実装します。
3. 検証後、`/opsx:archive` で変更を閉じ、確定した仕様を `openspec/specs/` に反映します。

CLI は開発依存に含まれます。`pnpm exec openspec list` で進行中の変更を確認し、`pnpm exec openspec validate <変更名> --strict` で提案を検証できます。
