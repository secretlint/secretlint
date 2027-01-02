# 単一実行ファイルの設計

[English](design.md)

## このドキュメントについて

このドキュメントでは、[単一実行ファイル](requirements.ja.md)のビルド方法、組み込みのルールとフォーマッターを提供する仕組み、およびディスクからコードを読み込まないようにする仕組みを説明します。
親のProductは[Secretlint](../../product.ja.md)です。

### 対象読者

実行ファイル、組み込みのルールとフォーマッター、実行ファイルのリリースを変更する人とエージェント。

### 前提知識

`bun build --compile --aot`（[BunのAOT](https://bun.com/docs/compiler/aot)）と、[設定の読み込み](../config-loading/requirements.ja.md)で説明している`@secretlint/resolver`のフック。

### このドキュメントで扱わないこと

実行ファイルが実行するCLIそのもの（`secretlint/cli`）。

## 実装方針

実行ファイルは、`secretlint`のCLIをBunで1つにまとめた実行ファイルです。LinuxとWindows向けはあらかじめ機械語にコンパイルし（AOT）、macOS向けはJITコンパイラーを使います。SARIFのフォーマッターを`node_modules`ではなく実行ファイルから提供するために、resolverのフックを使います。組み込みルールは`@secretlint/core`に含まれており、BunはCLIの一部として`@secretlint/core`をバンドルします。
実行ファイルは、ディスクからコードを読み込みません。これを2つの仕組みで実現します。2つ目は、1つ目に頼らずに働きます。

1. **組み込み限定モード:** Secretlintのモードで、実行ファイルのエントリーポイントが有効にします。このモードのSecretlintは、静的な設定ファイルだけを読み、組み込みのルールとフォーマッターだけを解決します。それ以外は、どうすればよいかを伝えるエラーで停止します。
2. **ビルド:** コードを読み込む機能を、実行ファイルに入れません。Secretlintの中に見落とした経路があっても、ランタイムがファイルの読み込みを断ります。

ソースは`publish/binary-compiler/`にあります。

### エントリーポイント

`src/entry.ts`は、最初に`src/secretlint-resolver-hooks.ts`をimportします。このファイルは、フックを登録し、組み込み限定モードを有効にします。そのあと`--init`と`--version`を自分で処理し、それ以外は`secretlint/cli`の`run()`を実行します。
`run()`が例外を投げたとき、エントリーポイントはエラーを書き出し、ステータス2で終了します。これは、npmパッケージの`secretlint`コマンドが致命的なエラーで返すステータスと同じです。

`--init`は、recommendプリセットとpatternルールを含む固定の`.secretlintrc.json`を書き込みます。Node.jsの`--init`は`package.json`に書かれたルールのパッケージを読みますが、実行ファイルの利用者は`package.json`を持っていないためです。
`--cwd`の扱いと既存の設定ファイルの確認はNode.jsのCLIと同じです。同時に作られたファイルを上書きしないように、`wx`フラグで書き込みます。
`--version`は、`build-binary.sh`がコンパイル時に埋め込んだ`SECRETLINT_VERSION`を表示します。

### 組み込みのルールとフォーマッター

組み込みルールにはフックは必要ありません。設定の読み込みは、パッケージを解決する前に`@secretlint/core`の組み込みの対応表からルールを見つけます。また、Bunは`@secretlint/core`をCLIと一緒にバンドルします。
そのため、すべての組み込みのルールとプリセット、およびその短い形のIDは、npmパッケージと同じように実行ファイルでも使えます。

`src/secretlint-resolver-hooks.ts`は`@secretlint/secretlint-formatter-sarif`を静的にimportするため、Bunはこのフォーマッターを実行ファイルにバンドルします。
このパッケージ名に対して、パッケージ名そのものをURLとして返すresolveフックと、importしたモジュールを返すimportフックを登録します。
フォーマッターの読み込みは`@secretlint/resolver`を通してパッケージ名を解決・importするため、このパッケージ名でファイルシステムを探すことはありません。組み込み限定モードが有効なので、ほかの名前は解決されません。

### コンパイラーに渡すTypeScriptのソース

Bunは、ビルド済みのJavaScriptを読むよりも、TypeScriptのソースから型を読むほうが速い機械語を作れます。
そこで、workspaceの各パッケージは、`exports`の最初の条件に`"aot"`を持ち、`"aot": "./src/index.ts"`のようにソースを指します。この条件を使うのは`bun compile`と`bun build --aot`だけです（[Bun: libraries](https://bun.com/docs/compiler/libraries)）。Node.js、TypeScript、バンドラーはこの条件を知らないので次の条件を使い、これまでどおりビルド済みのJavaScriptを読み込みます。
各パッケージはもともと`src/`を公開しているため、公開するファイルは増えません。公開したパッケージを使ってコンパイルするプログラムでも、同じ機械語になります。
`exports`に入口を増やすときは、この条件も必要です。なくてもビルドはできますが、その入口はJavaScriptからコンパイルされます。

### 組み込み限定モード

組み込み限定モードは、`@secretlint/resolver`にある1つのスイッチです。設定の読み込みとフォーマッターの読み込みは、すでにすべてのパッケージをこのパッケージを通して解決しています。実行ファイルも、フックをここに登録しています。そのため、1つのスイッチで、コードを読み込む3つの場所（ルール、フォーマッター、設定ファイル）すべてに届きます。
このスイッチは有効にできますが、無効には戻せません。有効にするのは、実行ファイルのエントリーポイントだけです。npmパッケージの`secretlint`コマンドは有効にしません。オプションや環境変数とも、つながっていません。

モードが有効なときの動作は、次のとおりです。

- **resolver:** どのフックも提供しない名前は、解決しません。その名前をimportすると、例外を投げます。`node_modules`は探しません。
- **ルール:** 設定の読み込みは、これまでどおり、ルールIDを`@secretlint/core`の組み込みの対応表から探します。対応表にないIDについては、パッケージを解決せず、エラーを記録します。無効にしたルールでも同じです。対応表を探すのは、`disabled`を読む前だからです。すべてのIDを確認したあと、該当するIDをすべて示す1つのエラーを投げます。
- **設定ファイル:** 設定の読み込みは、`.secretlintrc.json`、`.secretlintrc.jsonc`、`.secretlintrc.yaml`、`.secretlintrc.yml`、`.secretlintrc`、`package.json`の`secretlint`フィールドを探します。知っている拡張子のないファイルは、JSONまたはYAMLとしてだけ読みます。`--secretlintrc`で指定したファイルも、名前にかかわらず同じように読みます。ただし、名前が`.js`、`.cjs`、`.mjs`、`.ts`、`.cts`、`.mts`で終わるときは、ファイルを読む前にエラーにします。
- **JavaScriptやTypeScriptのファイルが先に見つかる場合:** 静的なファイルだけを探すと、`.secretlintrc.js`、`.secretlintrc.cjs`、`.secretlintrc.ts`は読み飛ばされます。そこで設定の読み込みは、現在のディレクトリから、見つけた設定のあるディレクトリまで、これらの名前のファイルがあるかも調べます。ファイルの中身は読みません。通常のモードならそのファイルが使われる場合は、ファイルを示すエラーを投げます。順番は通常のモードと同じです。同じディレクトリでは、`.secretlintrc.json`、`.jsonc`、`.yaml`、`.yml`がこれらより先で、`.secretlintrc`と`package.json`はこれらより後です。
- **フォーマッター:** 組み込みでない名前やパスは、エラーにします。エラーは、組み込みのフォーマッターと`@secretlint/secretlint-formatter-sarif`の一覧を示します。

### ビルド

ビルドでは、組み込み限定モードによって使われなくなる部分を、実行ファイルに入れません。

LinuxとWindows向けのAOTの実行ファイルは、`--aot-allow-code-from-disk`を付けずにビルドします。このフラグがないと、実行ファイルはコンパイルして入れたコードだけを実行します。ディスクにあるファイルの`import()`、`require()`、先に読み込むスクリプトは、ランタイムが断ります。
`--root ../..`は、これまでどおり付けます。リポジトリのルートを指定し、バンドルしたパッケージがルートの中になるようにします。

macOS向けのJITの実行ファイルには、これにあたるフラグがありません。JITの実行ファイルは、いつでもコードをコンパイルできるからです。そこで`--disallow-code-generation-from-strings=strict`を付けます。これで、実行ファイルに入っていないコードのコンパイルを、ランタイムが断ります。対象は、JavaScriptの設定ファイル、`node_modules`のパッケージ、フォーマッターのファイルです。`--no-compile-autoload-dotenv`と`--no-compile-autoload-bunfig`は、これまでどおり付けます。`--compile-autoload-package-json`は外します。これは`node_modules`のパッケージを見つけるためのものでした。`--root`は付けません。付けると、JITの実行ファイルがワーカースレッドを見つけられないためです。

どちらの実行ファイルにも`--trim`を付けます。`--trim`は、プログラムが使わないランタイムの部分を取り除きます。JITの実行ファイルでは、`bun`のコマンドラインも取り除きます。これまで使わなかったのは、カスタムルールが取り除かれた部分を必要とする可能性があったためです。実行ファイルには、もうカスタムルールがありません。
AOTの実行ファイルにも`--disallow-code-generation-from-strings=strict`を付けます。これで、`eval`と`new Function`は、どのプラットフォームでも同じように断られます。Secretlintはこれらを必要としません。バンドルの中でこれらを持つのは、SARIFのフォーマッターの依存パッケージ1つだけで、フォーマッターはこれらがなくても動きます。

### ビルドとリリース

BunはAOTでほかのプラットフォーム向けにコンパイルできないため、`build-binary.sh`は、実行した環境のプラットフォーム向けの実行ファイルをビルドします。`--no-aot`を付けると、JITの実行ファイルを、ほかのプラットフォーム向けにもビルドします。
リリースワークフローの`publish-binary`ジョブは、npmパッケージの公開後に、実行ファイルをビルドしてテストします。`linux-x64`、`linux-arm64`、`windows-x64`は、それぞれのマシンで動きます。`darwin-x64`と`darwin-arm64`は、もう1台のLinuxのマシンで`--no-aot`を付けてクロスコンパイルします。そのため、リリースもプルリクエストもmacOSのランナーを待ちません。
macOS向けの実行ファイルは、Linuxでは動きません。そこで`test:binary:darwin`は、先に同じフラグでLinux向けの実行ファイルをビルドして`test.sh`で確認し、そのあとでmacOS向けの実行ファイルをビルドします。macOS向けの実行ファイルそのものを動かすワークフローはありません。
`create-release`ジョブは、実行ファイルを集め、5つすべてがあることを確かめ、`secretlint-<version>-sha256sum.txt`を書き出して、GitHubのリリースにアップロードします。
テストワークフローの`binary-test`ジョブは、プルリクエストごとに、同じ構成のマシンで実行ファイルをビルドしてテストします。
`test.sh`は、`--init`、設定ファイルがすでにある場合と`--cwd`を付けた場合の`--init`、`--version`、`--help`、`**/*`のlint、ワーカースレッド、IDで指定した組み込みルール、patternルール、すべての組み込みのフォーマッターとSARIFのフォーマッター、および`mask-result`フォーマッターの大きな出力が最後まで書き出されることを確認します。

`test.sh`は、ディスクにあるコードが実行されないことも確認します。lint対象のディレクトリに次のものを置きます。どれも、実行されると目印のファイルを書き出します。`node_modules`のルールのパッケージ、無効にしたルールのパッケージ、フォーマッターのファイル、JavaScriptとTypeScriptの設定ファイル、JavaScriptのコードを書いた`.secretlintrc`、そして`bunfig.toml`、`.env`、`package.json`が指定するスクリプトです。それぞれについて実行ファイルを実行し、エラーメッセージ、終了ステータス2、目印のファイルがないことを確認します。

## アーキテクチャ・シーケンス図

```mermaid
sequenceDiagram
    participant User as 利用者
    participant Entry as entry.ts
    participant Resolver as @secretlint/resolver
    participant CLI as secretlint/cli
    participant Loader as config-loader
    participant Formatter as formatter
    User->>Entry: secretlint "**/*"
    Entry->>Resolver: フックを登録する（sarif）
    Entry->>Resolver: 組み込み限定モードを有効にする
    Entry->>CLI: run()
    CLI->>Loader: loadConfig()
    Loader->>Resolver: 組み込み限定モードが有効か
    Loader->>Loader: 静的な設定ファイルを探す
    alt JavaScriptやTypeScriptのファイルが先に見つかる
        Loader-->>Entry: ファイルのパスを示すエラー
    else 組み込みでないルールIDがある
        Loader-->>Entry: 該当するルールIDをすべて示すエラー
    else すべてのルールIDが組み込み
        Loader-->>CLI: 組み込みルールの設定
        CLI->>Formatter: 結果を整形する
        Formatter->>Resolver: フォーマッター名を解決する
        alt 名前が組み込みでない
            Formatter-->>Entry: 組み込みの名前を示すエラー
        else 組み込み
            Formatter-->>CLI: 出力
        end
    end
    Entry-->>User: 出力。または、エラーと終了ステータス2
```

## データモデル・ER 図

なし。フックは、`@secretlint/secretlint-formatter-sarif`という1つのパッケージ名をそのモジュールに対応させます。

## API・インターフェース

インターフェースは`secretlint`のコマンドラインと、上で説明した`--init`と`--version`です。

### `@secretlint/resolver`のスイッチ

`@secretlint/resolver`に、関数を2つ追加します。1つは組み込み限定モードを有効にし、もう1つは有効かどうかを返します。無効に戻す関数はありません。`clearHooks()`も、このモードを変えません。
これらの関数は、Secretlintの配布物のためのもので、利用者のためのものではありません。パッケージをライブラリとして使うプログラムも呼び出せます。その場合は、実行ファイルと同じ動作になります。

### エラー

どのエラーも標準エラーに書き出し、終了ステータスは2です。メッセージは同じ3つの部分でできています。見つかったもの、実行ファイルにできること、利用者にできることです。

組み込みでないルール:

```
These rules are not built-in: secretlint-rule-example, @secretlint/secretlint-rule-no-dotenv
The secretlint binary has only the built-in rules and does not load rule packages.
To use these rules, use the secretlint npm package.
```

JavaScriptやTypeScriptの設定ファイル:

```
/path/to/.secretlintrc.js is a JavaScript or TypeScript file, and the secretlint binary does not run it.
The secretlint binary reads static configuration files only: JSON and YAML.
Rewrite it as .secretlintrc.json, or use the secretlint npm package.
```

組み込みでないフォーマッター:

```
./formatter.js is not a built-in formatter, and the secretlint binary does not load formatter packages or files.
Available formatters: stylish, json, ...
```

## 外部サービスとの連携方式

リリースワークフローを通じてGitHub Releasesに公開します。

## データの取り扱い設計

CLIと同じです。`--init`は作業ディレクトリにファイルを1つ書き込みます。

## 認証認可に関する特記事項

なし。

## セキュリティ上の留意事項

実行ファイルはコード署名されていません。利用者は、チェックサムファイルを使ってダウンロードしたファイルを確認できます。

組み込み限定モードとビルドの2つで、実行ファイルが設定ファイルやlint対象のリポジトリのコードを読み込まないようにします。モードはエラーメッセージを出す役目で、ビルドは、Secretlintの中に見落とした経路があったときにも働く役目です。
実行ファイルを実行する人が自分で設定するもの、たとえばランタイムの環境変数は、対象外です。
macOS向けの実行ファイルはLinuxでビルドし、ワークフローでは実行しません。そのため、ディスクにあるコードが実行されないことの確認は、同じフラグでビルドしたLinux向けの実行ファイルで行います。

## デプロイに関する特記事項

`@secretlint/core`とフォーマッターのバージョンはビルド時のworkspaceのバージョンになるため、同じリリースの実行ファイルとnpmパッケージには同じルールが含まれます。

ディスクからコードを読み込まないことは、カスタムルール、カスタムのフォーマッター、JavaScriptやTypeScriptの設定ファイルを使っている実行ファイルの利用者にとって、破壊的変更です。メジャーバージョンであるSecretlint 16でリリースし、移行ガイドに2つの対処を書きます。npmパッケージを使うことと、patternルールを使った静的な設定にすることです。
実行ファイルが致命的なエラーで返す終了ステータスも、同じリリースで1から2に変わります。

## 検討した代替手段

### `--aot`を付けない`bun build --compile`

以前はすべてのプラットフォームでこの設計を使っていました。macOS向けには今も使っています。1台のマシンですべてのプラットフォーム向けにビルドでき、JITコンパイラーがカスタムルールのコードを速くします。LinuxとWindowsでAOTを選んだのは、実行ファイルの大きさが約半分になり、起動が約5倍速くなり、大きなリポジトリのlintも速くなるためです。
以前のJITの実行ファイルは、`--compile-autoload-package-json`を付けないと実行時に`package.json`を読まないため、`node_modules`のカスタムルールを読み込めませんでした。また、現在のディレクトリの`.env`と`bunfig.toml`を読み込んでいました。`bunfig.toml`はスクリプトを実行できます。

### macOSのランナーでのAOT

macOSでもほかのプラットフォームと同じ大きさと速さになり、macOS向けの実行ファイルをmacOSでテストできます。GitHub ActionsのmacOSのランナーは空いていないことが多いため、選びませんでした。ジョブが始まる前にキャンセルされることがあり、そのたびにプルリクエストとGitHubのリリースが止まります。

### 組み込み限定モードを使わず、ビルドだけで実現する

パッケージを変更せずに済みます。選ばなかったのは、エラーがランタイムから出るためです。そのエラーはルール名を示さず、npmパッケージの案内もなく、AOTとJITの実行ファイルで内容が違います。インストールされていないルールと、インストールされているルールでも、エラーが違ってしまいます。

### `run()`の前に、エントリーポイントで確認する

エントリーポイントが設定を読み、ルールIDとフォーマッター名を自分で確認する方法です。選ばなかったのは、エントリーポイントが設定ファイルをもう一度探すことになり、探す順番の写しを持つことになるためです。設定の読み込みに静的なファイルだけを読ませる方法も、結局必要になります。

### `secretlint`コマンドのオプションや環境変数にする

npmパッケージの利用者も、組み込み限定モードを選べるようになります。メンテナーが選びませんでした。利用者が設定できるスイッチは、設定し忘れることもできるスイッチであり、説明とテストの場合分けも増えます。npmパッケージはSecretlintを拡張するためのものなので、このモードを使う理由がありません。

### すべての名前に答えるフック

実行ファイルが、知らない名前すべてに答えるresolveフックと、その名前で例外を投げるimportフックを登録する方法です。`@secretlint/resolver`に関数を追加せずに済みます。選ばなかったのは、ルールとフォーマッターにしか届かず、設定ファイルには届かないためです。また、パッケージがないことは、解決の失敗で伝えるのが通常の方法だからです。

### 組み込みルールのフック

組み込みルールを`@secretlint/core`に移す前は、recommendプリセットとpatternルールもresolverのフックで提供していました。この方法ではフックに登録したパッケージしか使えないため、canaryプリセットや、ルールを個別のIDで指定する設定は使えませんでした。`@secretlint/core`からルールを見つける方法にしたことで、npmパッケージとの違いがなくなりました。

## 未決事項

- `--trim`はBunの実験的なオプションです。ビルドや組み込みルールが壊れる場合は、`--trim`を付けずにビルドします。`--trim`が変えるのはファイルのサイズだけで、動作は変わりません。
- macOSとWindows向けの実行ファイルは、これらのフラグでまだビルドしていません。実装のプルリクエストで`test.sh`を実行して確認します。
