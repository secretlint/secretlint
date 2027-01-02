# 単一実行ファイル

[English](requirements.md)

## このドキュメントについて

単一実行ファイルを使うと、Node.jsもパッケージのインストールも必要とせずにSecretlintを実行できます。
Secretlintの組み込みルールとSARIFのフォーマッターが含まれているため、ファイルを1つダウンロードするだけで、推奨ルールを使ってリポジトリをlintできます。
実行ファイルは、Secretlintをそのまま実行するためのものです。カスタムルール、カスタムのフォーマッター、JavaScriptやTypeScriptの設定ファイルで拡張したいときは、`secretlint`のnpmパッケージを使います。
そのため、実行ファイルには、ディスクからコードを読み込む機能がありません。組み込みルールでのlintでは使わない機能だからです。機能が少ないぶん、実行ファイルについて考える場合が減り、小さく速くしやすくなります。実行ファイルは、自分に含まれるコードだけを実行します。読むのは静的な設定ファイルだけで、ディスクにあるルール、フォーマッター、設定ファイルは実行しません。
静的な設定ファイルとは、実行せずにデータとして読める設定ファイルのことです。`.secretlintrc.json`（JSON）や`.secretlintrc.yaml`（YAML）がこれにあたります。JavaScriptやTypeScriptの設定ファイルはプログラムなので、静的ではありません。
親のProductは[Secretlint](../../product.ja.md)です。

### スコープ

- 実行ファイルの対応プラットフォームと公開場所
- 実行ファイルが読む静的な設定ファイルと、実行しないディスク上のコード
- 実行ファイルに含まれるルールとフォーマッター
- 実行ファイルの`--init`と`--version`

### スコープ外

コマンドのそのほかのオプション。これらは`secretlint`のnpmパッケージと同じで、まだ書かれていません。
設定ファイルのルールIDを解決する方法: [設定の読み込み](../config-loading/requirements.ja.md)。

## ユーザーストーリー

### Node.jsなしでlintする

CIやリポジトリの管理者として、ファイルを1つダウンロードするだけで、推奨ルールを使ってリポジトリをlintしたい。Node.jsやnpmパッケージをインストールしなくて済むからだ。

**受け入れ条件:**

Scenario: 実行ファイルで設定ファイルを作ると、組み込みルールが書き込まれる

- Given: 設定ファイルのないディレクトリと、そのプラットフォーム向けの実行ファイルがある。
- When: 管理者が`secretlint --init`を実行する。
- Then: `@secretlint/secretlint-rule-preset-recommend`と`@secretlint/secretlint-rule-pattern`を含む`.secretlintrc.json`が作られ、コマンドはそのファイルのパスを表示する。

Scenario: 設定ファイルがすでにあると、`--init`は上書きしない

- Given: ディレクトリに、名前が`.secretlintrc`で始まるファイルがある。
- When: 管理者が`secretlint --init`を実行する。
- Then: コマンドは設定ファイルがすでにあることを表示してステータス1で終了し、ファイルは変更されない。

Scenario: 設定で組み込みルールを使うと、実行ファイルはそのルールでlintする

- Given: `.secretlintrc.json`に`@secretlint/secretlint-rule-preset-recommend`があり、`node_modules`ディレクトリはない。
- When: 管理者が、秘密情報を含むファイルに対して`secretlint "**/*"`を実行する。
- Then: 実行ファイルは秘密情報を報告し、ステータス1で終了する。

Scenario: 設定で組み込みルールを個別のIDで指定しても、実行ファイルはそのルールを使う

- Given: `.secretlintrc.json`に`@secretlint/secretlint-rule-preset-canary`または`@secretlint/secretlint-rule-aws`があり、`node_modules`ディレクトリはない。
- When: 管理者が、AWSのアクセスキーを含むファイルに対して`secretlint "**/*"`を実行する。
- Then: 実行ファイルは`@secretlint/secretlint-rule-aws`でそのキーを報告する。

Scenario: 設定にリポジトリの正規表現があると、実行ファイルはその正規表現でlintする

- Given: `.secretlintrc.json`に`@secretlint/secretlint-rule-pattern`があり、そのオプションにパターンが書かれている。`node_modules`ディレクトリはない。
- When: 管理者が、そのパターンに一致するファイルに対して実行ファイルを実行する。
- Then: 実行ファイルは、`@secretlint/secretlint-rule-pattern`でその一致を報告する。

### 実行ファイルにあるものだけでlintする

CIやリポジトリの管理者として、実行ファイルには、組み込みルールでのlintで使う機能だけがあってほしい。実行ファイルの動作が、実行ファイルと静的な設定ファイルだけで決まるからだ。

**受け入れ条件:**

Scenario: 設定に組み込みでないルールがあると、実行ファイルは停止する

- Given: `.secretlintrc.json`に、`@secretlint/secretlint-rule-no-dotenv`またはサードパーティのルールがある。
- When: 管理者が実行ファイルを実行する。
- Then: 実行ファイルは、そのルール名を示し、実行ファイルには組み込みルールしかないことを伝え、`secretlint`のnpmパッケージを案内するエラーで停止する。ファイルはlintされず、終了ステータスは2になる。

Scenario: 組み込みでないルールが`node_modules`にインストールされていても、実行ファイルはそのルールを実行しない

- Given: `.secretlintrc.json`にサードパーティのルールがあり、現在のディレクトリの`node_modules`にそのルールのパッケージがある。
- When: 管理者が実行ファイルを実行する。
- Then: 実行ファイルは、`node_modules`がないときと同じエラーで停止し、そのパッケージのコードは実行されない。

Scenario: 設定ファイルがJavaScriptやTypeScriptだと、実行ファイルは停止する

- Given: ディレクトリに`.secretlintrc.js`、`.secretlintrc.cjs`、または`.secretlintrc.ts`があり、ほかの設定ファイルはない。
- When: 管理者が実行ファイルを実行する。
- Then: 実行ファイルは、そのファイル名を示し、実行ファイルは静的な設定ファイル（JSONとYAML）だけを読むことを伝え、`secretlint`のnpmパッケージを案内するエラーで停止する。そのファイルは実行されず、ファイルはlintされず、終了ステータスは2になる。既定の設定は使われない。

Scenario: `--secretlintrc`でJavaScriptやTypeScriptのファイルを指定すると、実行ファイルは停止する

- Given: `config/secretlint.js`に設定がある。
- When: 管理者が`--secretlintrc config/secretlint.js`を付けて実行ファイルを実行する。
- Then: 実行ファイルは同じエラーで停止し、そのファイルは実行されない。

Scenario: `.secretlintrc`がJSONでもYAMLでもないと、実行ファイルは停止する

- Given: `.secretlintrc`にJavaScriptのコードが書かれている。
- When: 管理者が実行ファイルを実行する。
- Then: 実行ファイルは`.secretlintrc`を示すエラーで停止し、そのコードは実行されず、終了ステータスは2になる。

Scenario: `--format`で組み込みでないフォーマッターを指定すると、実行ファイルは停止する

- Given: 組み込みルールを使う設定と、`node_modules`またはリポジトリのファイルにあるフォーマッターがある。
- When: 管理者が、`--format`にそのフォーマッターのパッケージ名またはパスを付けて実行ファイルを実行する。
- Then: 実行ファイルは、そのフォーマッター名を示し、組み込みのフォーマッターの一覧を表示するエラーで停止する。そのフォーマッターは実行されず、終了ステータスは2になる。

Scenario: 組み込みでないルールが無効にされていても、実行ファイルは停止する

- Given: `.secretlintrc.json`に、`"disabled": true`を付けたサードパーティのルールがある。
- When: 管理者が実行ファイルを実行する。
- Then: 実行ファイルは、無効にしていないルールのときと同じエラーで停止する。

Scenario: lint対象のディレクトリのファイルがスクリプトの読み込みを指定していても、そのスクリプトは実行されない

- Given: ディレクトリにスクリプトのファイルがあり、そのディレクトリの`bunfig.toml`、`.env`、または`package.json`が、先に読み込むスクリプトとしてそれを指定している。
- When: 管理者が、そのディレクトリをlintするために実行ファイルを実行する。
- Then: そのスクリプトは実行されない。

### SARIFを出力する

CIやリポジトリの管理者として、実行ファイルからSARIFを出力したい。code scanningのツールで結果を読めるからだ。

**受け入れ条件:**

Scenario: SARIFのフォーマッターを指定すると、実行ファイルはSARIFを出力する

- Given: 組み込みルールを使う設定がある。
- When: 管理者が`--format @secretlint/secretlint-formatter-sarif`を付けて実行ファイルを実行する。
- Then: SARIF形式の文書が出力される。

## KPI

なし。実行ファイルについて、指標は決まっていません。

## 機能要件

### 組み込みのルールとフォーマッター

**概要:** 実行ファイルには、すべての組み込みのルールとプリセット、およびSARIFのフォーマッターが含まれ、設定やオプションで指定されたときに使われます。

**入力:** 設定ファイルのルールIDと、`--format`オプション。

**出力:** 同じバージョンのnpmパッケージと同じ結果。

#### 適用する条件

##### 組み込みルール

実行ファイルには、ビルド元のバージョンのSecretlintにあるすべての組み込みのルールとプリセットが含まれます。具体的には、recommendプリセット、canaryプリセット、これらのプリセットのルールを個別のIDで指定したもの、`@secretlint/secretlint-rule-pattern`、`@secretlint/secretlint-rule-azure`です。
`@secretlint/preset-recommend`のような短い形のIDでも、これらを指定できます。

##### 組み込みのフォーマッター

実行ファイルには、実行ファイルと同じバージョンの`@secretlint/secretlint-formatter-sarif`と、`stylish`、`json`、`mask-result`などのSecretlintに付属するフォーマッターが含まれます。

##### 速度

実行ファイルはnpmパッケージより速く起動し、組み込みルールでのlintはnpmパッケージと同じか、それより速く終わります。

##### プラットフォーム

実行ファイルは、Linux（x64、arm64）、Windows（x64）、macOS（x64、arm64）向けに、SHA-256のチェックサムファイルと一緒にGitHub Releasesのページで公開されます。

##### バージョン

`secretlint --version`は、実行ファイルのビルド元になったSecretlintのバージョンを表示します。

### 実行ファイルの外にあるコード

**概要:** ディスクからコードを読み込むことは、実行ファイルの機能ではありません。組み込みルールでのlintでは使わないからです。実行ファイルは、自分に含まれるコードだけを実行します。ディスクにあるルール、フォーマッター、JavaScriptやTypeScriptの設定ファイルは、読み込まず、実行もしません。

**入力:** 設定ファイルと、`--secretlintrc`オプションおよび`--format`オプション。

**出力:** 組み込みルールの結果。または、ファイルをlintする前のエラー。

#### 適用する条件

##### すべてのプラットフォーム

条件は、Linux、Windows、macOS向けの実行ファイルで同じです。
この機能は実行ファイルをビルドするときに外すため、実行ファイルには、ディスクにあるコードの読み込みを有効にするオプションはありません。
Dockerイメージに入っているのは`secretlint`のnpmパッケージで、実行ファイルではありません。そのため、これらの条件はDockerイメージには当てはまりません。

##### 静的な設定ファイル

実行ファイルは、静的な設定ファイルだけを読みます。`.secretlintrc.json`、`.secretlintrc.jsonc`、`.secretlintrc.yaml`、`.secretlintrc.yml`、JSONまたはYAMLとして読む`.secretlintrc`、`package.json`の`secretlint`フィールドです。`--secretlintrc`で指定したファイルは、名前にかかわらずJSONまたはYAMLとして読みます。`--secretlintrcJSON`は設定をJSONの文字列で渡します。
探す順番と既定の設定は、[設定の読み込み](../config-loading/requirements.ja.md)のとおりです。

##### カスタムルールはサポートしない

実行ファイルは、カスタムルールをサポートしません。カスタムルールとは、組み込みでなく、パッケージとして配布されるルールのことです。これは実行ファイルの制限です。組み込みでないプリセットも、カスタムルールです。
この制限は、設定ファイル、`package.json`の`secretlint`フィールド、`--secretlintrcJSON`のどれに書かれたルールでも同じです。`"disabled": true`を付けたルールでも同じです。
正規表現で書けるルールは、`@secretlint/secretlint-rule-pattern`のオプションに、データとして書きます。
独自のコードが必要なルールは、`secretlint`のnpmパッケージで使います。npmパッケージは、一緒にインストールされたルールのパッケージを読み込みます。
Secretlintのルールのうち組み込みでないものも、これにあたります。`@secretlint/secretlint-rule-no-dotenv`、`@secretlint/secretlint-rule-no-homedir`、`@secretlint/secretlint-rule-no-k8s-kind-secret`、`@secretlint/secretlint-rule-secp256k1-privatekey`です。

##### 実行ファイルが実行しないもの

これは実行ファイルの作り方であり、セキュリティの約束ではありません。実行ファイルを実行しても、Secretlintの一部でないコードは読み込まれず、実行されません。具体的には、設定ファイルに書かれたコードと、lint対象のリポジトリに置かれたコードです。後者には、`node_modules`のパッケージ、フォーマッターのファイル、リポジトリの`bunfig.toml`、`.env`、`package.json`が指定するスクリプトがあります。
実行ファイルが約束するのは、ここまでです。実行ファイルを実行する人が自分で渡すもの、たとえばランタイムの環境変数は、対象外です。
Secretlintを拡張したい利用者は、`secretlint`のnpmパッケージを使います。

##### 確認の方法

実行ファイルのテストは、ルールのパッケージ、フォーマッター、JavaScriptの設定ファイル、そして`bunfig.toml`、`.env`、`package.json`が指定するスクリプトを、lint対象のディレクトリに置きます。これらは、実行されるとファイルを書き出します。テストは、これらを置いた状態で実行ファイルを実行し、そのファイルが書き出されないことを確認します。
このテストは、リリースで公開するすべてのプラットフォームの実行ファイルに対して実行します。

#### 例外ケースでの振る舞い

##### ルールが組み込みでない

実行ファイルは、lintする前に終了ステータス2で停止します。エラーは、設定にある組み込みでないルールIDをすべて示し、実行ファイルには組み込みルールしかないことを伝え、`secretlint`のnpmパッケージを案内します。
実行ファイルは、そのルールを`node_modules`から探しません。また、そのルールを飛ばして続行することもしません。続行すると、設定にあるすべてのルールでlintした結果のように見えてしまうからです。

##### 設定ファイルがJavaScriptまたはTypeScriptである

探索で最初に見つかった設定ファイルが`.secretlintrc.js`、`.secretlintrc.cjs`、`.secretlintrc.ts`のとき、または`--secretlintrc`がこれらのファイルを指定したとき、実行ファイルは終了ステータス2で停止します。エラーは、そのファイル名を示し、実行ファイルは静的な設定ファイル（JSONとYAML）だけを読むことを伝え、`secretlint`のnpmパッケージを案内します。
実行ファイルは、そのファイルを飛ばしません。飛ばすと、既定の設定や親ディレクトリの設定で、何も知らせずにlintしてしまうからです。
JSONでもYAMLでもない`.secretlintrc`も、同じようにエラーになります。

##### フォーマッターが組み込みでない

実行ファイルは終了ステータス2で停止します。エラーは、そのフォーマッター名を示し、組み込みのフォーマッターの一覧を表示します。

## データ要件

### 必要なデータ

設定ファイルとlintするファイル以外には、なし。

### データ間の関係

なし。

### 個人情報

なし。

## 依存する外部サービス

- **GitHub Releases**
    - **関連するユーザーストーリー:** Node.jsなしでlintする
    - **依存する理由:** 実行ファイルは、リポジトリのリリースページからダウンロードします。
    - **契約・利用上の判断:** オープンソースのリポジトリの公開リリースで、無料です。

## セキュリティ上の留意事項

実行ファイルはコード署名されていません。利用者は、ダウンロードしたファイルをチェックサムファイルで確認します。
実行ファイルは、設定ファイルのコードとlint対象のリポジトリのコードを、読み込まず、実行もしません。読むのは静的な設定ファイルだけで、ルールとフォーマッターは組み込みのものだけです。
現在のディレクトリの`.env`と`bunfig.toml`も読みません。
実行ファイルは、どんな方法でもコードが実行されないことまでは保証しません。実行ファイルを実行する人は、たとえば環境変数によって、自分でランタイムの動作を変えられます。
設定にある正規表現はデータですが、遅い正規表現はlintに長い時間をかけさせることがあります。

## 未決事項

なし。
