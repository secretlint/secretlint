# 設定の読み込みの設計

[English](design.md)

## このドキュメントについて

このドキュメントでは、`@secretlint/config-loader`と`@secretlint/node`が[設定の読み込み](requirements.ja.md)の設定を探す方法、設定がないときに既定の設定を使う方法、読み込みがルールIDをルールに解決する方法を説明します。
親のProductは[Secretlint](../../product.ja.md)です。

### 対象読者

設定とルールを探して読み込む処理を変更する人とエージェント。

### 前提知識

Node.jsのモジュール解決と、[ルールとルールプリセット](../rules-and-presets/requirements.ja.md)で説明しているルールのパッケージのexport。

### このドキュメントで扱わないこと

設定ファイルの検証と、読み込んだルールを`@secretlint/core`で実行すること。

## 実装方針

### 設定ファイルの探索

`@secretlint/node`の`createEngine()`は、設定の取得方法を次のように選びます。

- `configFileJSON`があるとき（CLIは`--secretlintrcJSON`をパースして渡します）は、そのオブジェクトで`loadPackagesFromConfigDescriptor()`を呼び、`configFilePath`を設定しません。そのため、設定についての結果は報告されません。
- それ以外のときは`loadConfig({ cwd, configFilePath })`を呼びます。CLIは`--secretlintrc`を`configFilePath`として渡します。

`loadConfigDescriptor()`は、`rc-config-loader` v5の`rcFile("secretlint", { cwd, extensions: [".json", ".jsonc", ".yaml", ".yml", ".js", ".cjs", ".ts"], packageJSON: { fieldName: "secretlint" } })`を呼びます。
`rcFile()`は`cwd`をディレクトリに分け、最も深いディレクトリから、`<configFileName>`に`extensions`の拡張子を順に付けて試し、次に`<configFileName>`を`.json`（`.jsonc`と同じ）、`.yaml`、`.yml`、`.js`の読み込み方で`extensions`の順に試し、最後に`package.json`の`secretlint`フィールドを試します。これを親ディレクトリでルートまで繰り返します。
rc-config-loader v5は、`.js`、`.cjs`、`.ts`をNode.jsの`require()`で読み込みます。`require()`はES Modulesを読み込み（`require(esm)`）、TypeScriptの型を取り除きます。どちらもNode.js 22.18.0以降が必要なので、`engines.node`は`>=22.18.0`です。
v5の`rcFile()`は既定の`extensions`に`.jsonc`と`.cjs`を含まないため、Secretlintは`extensions`を渡します。渡さないと`.secretlintrc.jsonc`や`.secretlintrc.cjs`が読み飛ばされ、既定の設定が黙って使われます。
`.jsonc`は`.json`のすぐ後に置くので、すでに`.secretlintrc.json`があるディレクトリでは、これまでどおりそれを使います。`.jsonc`にはrc-config-loader 5.1.0以降が必要です。
`configFileName`は`.secretlintrc`です。

`configFilePath`が指定されたとき（`--secretlintrc`）は、`loadConfigDescriptor()`は探索しません。この変更のためにrc-config-loaderへ依頼した、ちょうど1つのファイルを読むAPIで、`path.resolve(cwd, configFilePath)`だけを読みます。このAPIは拡張子で読み込み方を選ぶので（`.json`、`.jsonc`、`.yaml`、`.yml`、`.js`、`.cjs`、`.mjs`、`.ts`、`.cts`、`.mts`。これらの拡張子がない名前は、`.secretlintrc`と同じくJSON、YAML、JavaScriptの順に読みます）、Secretlintは自前の読み込み方を持ちません。
この変更の前は、`configFilePath`を`configFileName`として`rcFile()`に渡していたため、各ディレクトリと結合され、相対パスは親ディレクトリでも、拡張子を付けた名前でも探されていました。
ファイルが見つからないと、`loadConfigDescriptor()`は`configFilePath`によって次のように決めます。

- `configFilePath`が指定されていてファイルがないときは、`Error("secretlint config file is not found: <configFilePath>")`を投げます。CLIの入り口は、ほかの読み込みのエラーと同じくエラーを出力し、終了ステータスを2にします。
- 指定されていないときは、`DEFAULT_CONFIG_DESCRIPTOR`を`configFilePath: undefined`と`isDefault: true`で返します。

`DEFAULT_CONFIG_DESCRIPTOR`は`{ rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }] }`で、`@secretlint/config-loader`がexportします。
`--init`のファイルを書き出す`@secretlint/config-creator`はプリセットのIDを`@secretlint/core/builtin`の`presetRecommend.meta.id`から取り、読み込みのテストで`DEFAULT_CONFIG_DESCRIPTOR`が同じIDを持つことを確かめるので、既定の設定と`--init`のファイルが食い違うことはありません。読み込みをimportしただけで組み込みルールまでimportされないように、読み込み側はIDを文字列で持ちます。
既定の設定も設定ファイルと同じく`loadPackagesFromConfigDescriptor()`を通るので、recommendプリセットは`@secretlint/core`の組み込みの対応表から取得され、パッケージはimportされません。

構文エラーなど、見つかったファイルのエラーはこれまでどおり`rcFile()`が投げるので、壊れた設定が既定の設定に置き換わることはありません。

Dockerイメージは、ルートまでの探索を利用しています。recommendの設定を`/.secretlintrc.json`にコピーしているため、自分の設定がないディレクトリでもそのファイルが見つかります。この変更ではこのファイルを残します（デプロイに関する特記事項を参照）。

`@secretlint/node`の`createEngine()`は、既定の設定を使ったことを`--debug`のログに書くだけで、エンジンとCLIはほかに変わりません。通知は出さないので、CLI、その結果の型、エンジンのAPIは変わりません。

### ルールIDの解決

`loadConfig()`は設定ファイルを読んで設定の記述（descriptor）にし、`loadPackagesFromConfigDescriptor()`は記述の各ルールの項目を、ルールのcreatorを持つ項目に変換します。
変換結果は`@secretlint/core`の設定になります。`@secretlint/core`は、creatorがどこから来たかを知らずに実行します。

読み込みは、各ルールの項目について、次のうち最初に当てはまるものからcreatorを取得します。

1. `testReplaceDefinitions`: 呼び出し側が渡す`{ id, rule }`の一覧で、ルールIDをcreatorに置き換えます。`@secretlint/tester`は、インストール済みのパッケージではなく開発中のルールをテストで動かすためにこれを使います。
2. `@secretlint/core`の組み込みの対応表。`resolveBuiltinRule()`は、最初に`@secretlint/core/builtin/recommend`を`await import()`で読み込み、まずIDのまま、次に`createFullPackageName("secretlint-rule-", id)`で作ったIDで`getRecommendedRule()`を呼びます。どちらも`undefined`なら、すべての組み込みルールを持つ`@secretlint/core/builtin`を読み込み、同じように`getBuiltinRule()`を呼びます。このため、recommendプリセットかそのルールだけの設定では、ほかのルールのファイルを読み込みません。
3. ルールIDに対応するnpmパッケージ。`SecretLintModuleResolver.resolveRulePackageName()`は、IDに対して`isPathLikeRuleId()`が`true`なら、resolverとそのフックを実行する前に例外を投げます。そうでなければ、`createFullPackageName("secretlint-rule-", id)`で完全なパッケージ名を作り、そのパッケージ名とID自体を順に`@secretlint/resolver`の`tryResolve()`で試します。見つかったモジュールを`@secretlint/resolver`の`dynamicImport()`でimportし、`creator`のexportを取得します。

`meta.type: "preset"`のcreatorは、記述の項目の`rules`を持つプリセットの項目になります。それ以外のcreatorは、`options`、`severity`、`disabled`、`allowMessageIds`を持つルールの項目になります。
記述の項目の`id`を結果にそのままコピーするため、メッセージには設定ファイルに書いたIDが残ります。

#### resolverのフック

`@secretlint/resolver`は、`require.resolve()`や`import()`を使う前に、プログラムが登録したresolveフックとimportフックを実行します。
resolveフックはパッケージ名に対して決まったURLを返すことができ、importフックは読み込み済みのモジュールのexportを返すことができます。
これにより、単一実行ファイルのようにバンドルされたプログラムでも、`node_modules`にないパッケージを提供できます。組み込みルールはresolverを使う前に見つかるため、フックは必要ありません。

`registerFallbackResolveHook()`は、resolveフックと`require.resolve()`のどちらでもパッケージが見つからないときだけ実行するフックを登録します。
`bin/secretlint.js`は`registerCommandResolver()`を通してこれを使い、`process.argv[1]`からパッケージを解決します。Node.jsは`process.argv[1]`にリンクのパスを残しますが、`@secretlint/resolver`の`require.resolve()`は自分のファイルの実際のパスから探します。
pnpmの`node_modules/.bin`のコマンドは、グローバル仮想ストアにあるファイルを起動するので、`process.argv[1]`にはプロジェクトへのリンクが残りません。一方で、`NODE_PATH`に`<プロジェクト>/node_modules/.pnpm/node_modules`を加えます。Node.jsはパッケージを親のディレクトリへ順に探すので、ここから`<プロジェクト>/node_modules`が見つかります。そのため`registerCommandResolver()`は、`NODE_PATH`の各ディレクトリからも解決します。
`NODE_PATH`には、実行中のSecretlintと関係のないディレクトリが入っていることもあります。使うのは、そのディレクトリから解決した`secretlint/package.json`の実際のパスが、実行中のSecretlintのものと同じ場合だけです。
登録するのはコマンドだけです。APIを使うプログラムでは、`process.argv[1]`はそのプログラム自身のファイルです。

#### 失敗

1つの項目でエラーが起きても、そのエラーを記録してほかの項目の読み込みを続けます。すべての項目を処理したあと、各エラーの先頭に`Failed to load rule module: <id>`を付けた`AggregationError`を投げます。
`allowMessageIds`の検証にはルールのメッセージが必要なため、設定の検証は読み込みのあとにcreatorと合わせて行います。

## アーキテクチャ・シーケンス図

```mermaid
sequenceDiagram
    participant CLI as secretlint (CLI)
    participant Loader as config-loader
    participant Resolver as @secretlint/resolver
    participant Core as @secretlint/core
    CLI->>Loader: loadConfig({ cwd, configFilePath })
    Loader->>Loader: cwdからルートまでrcFile()
    alt 見つからず、configFilePathが指定されている
        Loader-->>CLI: throw "secretlint config file is not found: <path>"
    else 見つからない
        Loader->>Loader: DEFAULT_CONFIG_DESCRIPTOR, isDefault
    end
    loop each rule entry
        Loader->>Loader: testReplaceDefinitions?
        Loader->>Core: getBuiltinRule(id, then full id)
        Loader->>Resolver: tryResolve(full package name, then id)
        Resolver-->>Loader: path or URL (hooks first)
        Loader->>Resolver: dynamicImport()
        Resolver-->>Loader: exports.creator
    end
    Loader-->>CLI: configuration with creators
    CLI->>Core: lintSource(config)
```

## データモデル・ER 図

- **設定の記述:** 読み込んだ設定ファイルの内容。ルールの項目は`id`、`options`、`severity`、`disabled`、`allowMessageIds`を持ち、プリセットの場合は`rules`も持ちます。
- **`@secretlint/core`の設定:** 設定の記述の各項目に、creatorである`rule`を加えたもの。

## API・インターフェース

- `loadConfig({ cwd, configFilePath, node_moduleDir, testReplaceDefinitions })`は`{ ok, config, configDescriptor, configFilePath, isDefault, messages }`を返します。`isDefault`が`true`のとき、`configFilePath`は`undefined`です。指定された`configFilePath`が見つからないときは例外を投げます。
- `loadConfigDescriptor({ cwd, configFilePath })`は、ルールを読み込まずに`{ ok, configDescriptor, configFilePath, isDefault }`を返します。同じ場合に例外を投げます。
- `DEFAULT_CONFIG_DESCRIPTOR`は、設定が見つからないときに使う設定です。
- 結果の`configFilePath`の型は`string`から`string | undefined`に変わります。結果を使うプログラムにとってはAPIの破壊的変更なので、メジャーバージョンでリリースします。
- `loadPackagesFromConfigDescriptor({ configDescriptor, node_moduleDir, testReplaceDefinitions })`は、読み込み済みの設定の記述から同じ処理をします。
- `node_moduleDir`は、`SecretLintModuleResolver`がパッケージ名と結合する基準のディレクトリです。

## 外部サービスとの連携方式

なし。

## データの取り扱い設計

設定ファイル、ルートまでの途中にある`package.json`、パッケージのモジュールを読み込むだけで、ファイルには書き込みません。

## 認証認可に関する特記事項

なし。パッケージは、実行しているプロセスの権限でimportされます。

## セキュリティ上の留意事項

パッケージをimportするとそのコードが実行されるため、設定ファイルに書かれたパッケージ名だけをimportします。
`require.resolve()`は絶対パスも受け付けます。また、`name/../../file.js`は、`name`が存在しなくても`node_modules`の外のファイルに解決されます。`isPathLikeRuleId()`は、`require.resolve()`を呼ぶ前にどちらも拒否します。フォーマッターも`tryResolve()`を使い、`--format`はパスを受け付けるため、この確認は`tryResolve()`ではなく読み込みの側に置きます。

## デプロイに関する特記事項

この変更は次のメジャーバージョンv14で、設定がなくても実行が失敗しなくなったというリリースノートと一緒にリリースします。
Dockerイメージは、Node.jsなしで使える配布形態として引き続き必要です。この変更では、既定の設定と同じルールを持つ`/.secretlintrc.json`を残します。
既定の設定があれば`@secretlint/quick-start`の役目はなくなります。v14.0.0のあとにリポジトリから削除し、npmで非推奨にしました。

## 検討した代替手段

- **resolverのフックで組み込みルールを解決する:** 以前の単一実行ファイルがパッケージに対して使っていた方法です。すべてのプログラムがフックを登録する必要があり、npmパッケージでは結局ルールのパッケージのインストールが必要になるため、採用しませんでした。
- **カレントディレクトリや設定ファイルのディレクトリからパッケージを探す:** 採用しませんでした(azu、2026-12-30)。cloneしたリポジトリでSecretlintを実行すると、そのリポジトリのパッケージが実行される可能性があります。パッケージは、利用者がSecretlintをインストールした場所からだけ探します。
- **インストールしたパッケージを組み込みルールより優先する:** ルールのバージョンを常にインストールしたSecretlintと一致させ、古いプリセットのパッケージで新しいルールが隠れないようにするため、採用しませんでした。
- **設定が見つからないときのエラーを残し、メッセージだけを改善する:** 採用しませんでした。recommendプリセットはSecretlintの一部で、誤検知が少なくなるように設計されているので、すべての利用者に先にファイルを作らせる負担のほうが、それで防げるものより大きいからです。
- **オプションを付けたときだけ既定の設定を使う:** オプションを知っている利用者なら`--init`を使えるので、最初の実行の助けにならないため、採用しませんでした。
- **既定の設定を読み込みではなく`@secretlint/node`で決める:** エディターとの連携など、`loadConfig()`を使うすべてのプログラムがCLIと同じ設定を得られるように、採用しませんでした。
- **stderrに通知を出す:** 採用しませんでした（azu、2026-11-14）。既定の設定は`--init`のファイルと同じなので利用者が知る必要は少なく、oxlint、Biome、Ruffも何も出さず、`runSecretLint()`からCLIへ通知を渡すと公開APIが増えるからです。
- **通知を`EMPTY_RULES`のように結果のメッセージとして報告する:** 報告先のファイルがなく、JSON、SARIF、`mask-result`の出力にも現れてしまうため、採用しませんでした。

## 未決事項

なし。
