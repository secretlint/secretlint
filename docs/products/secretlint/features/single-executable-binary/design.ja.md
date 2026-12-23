# 単一実行ファイルの設計

[English](design.md)

## このドキュメントについて

このドキュメントでは、[単一実行ファイル](requirements.ja.md)のビルド方法と、組み込みのルールとフォーマッターを提供する仕組みを説明します。
親のProductは[Secretlint](../../product.ja.md)です。

### 対象読者

実行ファイル、組み込みのルールとフォーマッター、実行ファイルのリリースを変更する人とエージェント。

### 前提知識

`bun build --compile --aot`（[BunのAOT](https://bun.com/docs/compiler/aot)）と、[設定の読み込み](../config-loading/requirements.ja.md)で説明している`@secretlint/resolver`のフック。

### このドキュメントで扱わないこと

実行ファイルが実行するCLIそのもの（`secretlint/cli`）。

## 実装方針

実行ファイルは、`secretlint`のCLIをBunで1つにまとめた実行ファイルです。LinuxとWindows向けはあらかじめ機械語にコンパイルし（AOT）、macOS向けはJITコンパイラーを使います。SARIFのフォーマッターを`node_modules`ではなく実行ファイルから提供するために、resolverのフックを使います。組み込みルールは`@secretlint/core`に含まれており、BunはCLIの一部として`@secretlint/core`をバンドルします。
ソースは`publish/binary-compiler/`にあります。

### エントリーポイント

`src/entry.ts`は、最初に`src/secretlint-resolver-hooks.ts`をimportします。そのうえで`--init`と`--version`は自身で処理し、それ以外は`secretlint/cli`の`run()`を実行します。

`--init`は、recommendプリセットとpatternルールを含む固定の`.secretlintrc.json`を書き込みます。Node.jsの`--init`は`package.json`に書かれたルールのパッケージを読みますが、実行ファイルの利用者は`package.json`を持っていないためです。
`--cwd`の扱いと既存の設定ファイルの確認はNode.jsのCLIと同じです。同時に作られたファイルを上書きしないように、`wx`フラグで書き込みます。
`--version`は、`build-binary.sh`がコンパイル時に埋め込んだ`SECRETLINT_VERSION`を表示します。

### 組み込みのルールとフォーマッター

組み込みルールにはフックは必要ありません。設定の読み込みは、パッケージを解決する前に`@secretlint/core`の組み込みの対応表からルールを見つけます。また、Bunは`@secretlint/core`をCLIと一緒にバンドルします。
そのため、すべての組み込みのルールとプリセット、およびその短い形のIDは、npmパッケージと同じように実行ファイルでも使えます。

`src/secretlint-resolver-hooks.ts`は`@secretlint/secretlint-formatter-sarif`を静的にimportするため、Bunはこのフォーマッターを実行ファイルにバンドルします。
このパッケージ名に対して、パッケージ名そのものをURLとして返すresolveフックと、importしたモジュールを返すimportフックを登録します。
フォーマッターの読み込みは`@secretlint/resolver`を通してパッケージ名を解決・importするため、このパッケージ名でファイルシステムを探すことはありません。ほかのパッケージ名は通常どおり解決されます。

### コンパイラーに渡すTypeScriptのソース

Bunは、ビルド済みのJavaScriptを読むよりも、TypeScriptのソースから型を読むほうが速い機械語を作れます。
そこで、workspaceの各パッケージは、`exports`の最初の条件に`"aot"`を持ち、`"aot": "./src/index.ts"`のようにソースを指します。この条件を使うのは`bun compile`と`bun build --aot`だけです（[Bun: libraries](https://bun.com/docs/compiler/libraries)）。Node.js、TypeScript、バンドラーはこの条件を知らないので次の条件を使い、これまでどおりビルド済みのJavaScriptを読み込みます。
各パッケージはもともと`src/`を公開しているため、公開するファイルは増えません。公開したパッケージを使ってコンパイルするプログラムでも、同じ機械語になります。
`exports`に入口を増やすときは、この条件も必要です。なくてもビルドはできますが、その入口はJavaScriptからコンパイルされます。

### ディスクから読み込むコード

AOTの実行ファイルには、次のフラグを付けます。

`--aot-allow-code-from-disk`を付けると、実行ファイルはJavaScriptやTypeScriptの設定ファイル、カスタムルール、カスタムのフォーマッターを読み込めます。AOTの実行ファイルにはJITコンパイラーがないため、Bunはこれらのコードをインタープリターで実行します。
`--root ../..`は、リポジトリのルートを指定します。指定しないと、バンドルしたパッケージがルートの外になり、`node_modules`のパッケージを解決する起点のパスが正しくなりません。

macOS向けのJITの実行ファイルには、`--compile-autoload-package-json`、`--no-compile-autoload-dotenv`、`--no-compile-autoload-bunfig`を付けます。これで、実行時に読むファイルがAOTの実行ファイルと同じになります。`node_modules`のパッケージを見つけるために`package.json`は読みますが、`.env`と`bunfig.toml`は読みません。`--root`は付けません。付けると、JITの実行ファイルがワーカースレッドを見つけられないためです。

### ビルドとリリース

BunはAOTでほかのプラットフォーム向けにコンパイルできないため、`build-binary.sh`は、実行した環境のプラットフォーム向けの実行ファイルをビルドします。`--no-aot`を付けると、JITの実行ファイルを、ほかのプラットフォーム向けにもビルドします。
リリースワークフローの`publish-binary`ジョブは、npmパッケージの公開後に、実行ファイルをビルドしてテストします。`linux-x64`、`linux-arm64`、`windows-x64`は、それぞれのマシンで動きます。`darwin-x64`と`darwin-arm64`は、もう1台のLinuxのマシンで`--no-aot`を付けてクロスコンパイルします。そのため、リリースもプルリクエストもmacOSのランナーを待ちません。
macOS向けの実行ファイルは、Linuxでは動きません。そこで`test:binary:darwin`は、先に同じフラグでLinux向けの実行ファイルをビルドして`test.sh`で確認し、そのあとでmacOS向けの実行ファイルをビルドします。macOS向けの実行ファイルそのものを動かすワークフローはありません。
`create-release`ジョブは、実行ファイルを集め、5つすべてがあることを確かめ、`secretlint-<version>-sha256sum.txt`を書き出して、GitHubのリリースにアップロードします。
テストワークフローの`binary-test`ジョブは、プルリクエストごとに、同じ構成のマシンで実行ファイルをビルドしてテストします。
`test.sh`は、`--init`、設定ファイルがすでにある場合と`--cwd`を付けた場合の`--init`、`--version`、`--help`、`**/*`のlint、ワーカースレッド、`node_modules`にあるルールとJSON・JavaScript・TypeScriptの設定の組み合わせ、SARIFのフォーマッター、および`mask-result`フォーマッターの大きな出力が最後まで書き出されることを確認します。

## アーキテクチャ・シーケンス図

```mermaid
sequenceDiagram
    participant Entry as entry.ts
    participant Hooks as resolver hooks
    participant CLI as secretlint/cli
    participant Loader as config-loader
    Entry->>Hooks: register (sarif)
    Entry->>CLI: run()
    CLI->>Loader: loadConfig()
    Loader->>Loader: getBuiltinRule("@secretlint/secretlint-rule-preset-recommend")
    CLI->>Hooks: resolve "@secretlint/secretlint-formatter-sarif"
    Hooks-->>CLI: bundled module
```

## データモデル・ER 図

なし。フックは、`@secretlint/secretlint-formatter-sarif`という1つのパッケージ名をそのモジュールに対応させます。

## API・インターフェース

インターフェースは`secretlint`のコマンドラインと、上で説明した`--init`と`--version`です。

## 外部サービスとの連携方式

リリースワークフローを通じてGitHub Releasesに公開します。

## データの取り扱い設計

CLIと同じです。`--init`は作業ディレクトリにファイルを1つ書き込みます。

## 認証認可に関する特記事項

なし。

## セキュリティ上の留意事項

実行ファイルはコード署名されていません。利用者は、チェックサムファイルを使ってダウンロードしたファイルを確認できます。

## デプロイに関する特記事項

`@secretlint/core`とフォーマッターのバージョンはビルド時のworkspaceのバージョンになるため、同じリリースの実行ファイルとnpmパッケージには同じルールが含まれます。

## 検討した代替手段

### `--aot`を付けない`bun build --compile`

以前はすべてのプラットフォームでこの設計を使っていました。macOS向けには今も使っています。1台のマシンですべてのプラットフォーム向けにビルドでき、JITコンパイラーがカスタムルールのコードを速くします。LinuxとWindowsでAOTを選んだのは、実行ファイルの大きさが約半分になり、起動が約5倍速くなり、大きなリポジトリのlintも速くなるためです。
以前のJITの実行ファイルは、`--compile-autoload-package-json`を付けないと実行時に`package.json`を読まないため、`node_modules`のカスタムルールを読み込めませんでした。また、現在のディレクトリの`.env`と`bunfig.toml`を読み込んでいました。`bunfig.toml`はスクリプトを実行できます。

### macOSのランナーでのAOT

macOSでもほかのプラットフォームと同じ大きさと速さになり、macOS向けの実行ファイルをmacOSでテストできます。GitHub ActionsのmacOSのランナーは空いていないことが多いため、選びませんでした。ジョブが始まる前にキャンセルされることがあり、そのたびにプルリクエストとGitHubのリリースが止まります。

### `--trim`

ビルドで使われていないランタイムの部分を取り除き、実行ファイルを小さくします。カスタムルールがその部分を使う可能性があるため、選びませんでした。`node:vm`と`Intl`のロケールがなくなることを確認しています。

### 組み込みルールのフック

組み込みルールを`@secretlint/core`に移す前は、recommendプリセットとpatternルールもresolverのフックで提供していました。この方法ではフックに登録したパッケージしか使えないため、canaryプリセットや、ルールを個別のIDで指定する設定は使えませんでした。`@secretlint/core`からルールを見つける方法にしたことで、npmパッケージとの違いがなくなりました。

## 未決事項

なし。
