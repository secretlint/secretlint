# 変更の比較の設計

[English](design.md)

## このドキュメントについて

この文書は、[Secretlint](../../product.ja.md)の[変更の比較](requirements.ja.md)を設計する。1つのスクリプトがbaseとheadをビルドし、ファイルのセットを用意し、両方のビルドを実行し、違いを書き出す方法と、プルリクエストのコードにシークレットも書き込み権限も渡さずにCIがスクリプトを実行する方法を扱う。

### 対象読者

比較スクリプト、そのCIのワークフロー、ファイルのセットを実装または変更する人とエージェント。

### 前提知識

- [性能プロファイル](../performance-profile/requirements.ja.md): `--profile --format json`のJSONの要約
- [結果の出力](../result-output/requirements.ja.md): `--format json`と`--output`
- GitHub Actions: `pull_request`イベント、`permissions`、ジョブサマリー（`GITHUB_STEP_SUMMARY`）、artifact

### このドキュメントで扱わないこと

- プロファイルの数値の意味。性能プロファイルが扱う。
- `benchmark.yml`の`master`のベンチマーク。変更しない。
- 結果の履歴。Requirementsでスコープ外である。

## 実装方針

成果物は次のとおりである。

- `examples/benchmark/compare.mjs`: 比較スクリプト。privateなベンチマークのパッケージの中で、smallのセット（`targets/`）と検査の設定（`.secretlintrc.json`、canaryプリセット）の隣に置く。ルートの`package.json`は`"compare": "node examples/benchmark/compare.mjs"`を持つ。
- `examples/benchmark/compare-sets.json`: 1つのリポジトリのセット（medium、large、huge）。セットごとにリポジトリのURLとコミットを持つ。
- `examples/benchmark/repositories.json`: repositoriesのセットのリポジトリ。`<owner>/<name>`からコミットへのオブジェクトである。他の項目は持たないので、リポジトリを選んだ理由は分からない。
- `examples/benchmark/comment-findings.mjs`: プルリクエストにコメントするスクリプト。比較のJSONの出力を読む。
- `examples/benchmark/findings-markdown.mjs`: 検出結果の表。両方のスクリプトが使う。
- `.github/workflows/profile-benchmark.yml`: CIのワークフロー。
- `AGENTS.md`の1行。エージェントに`pnpm run compare`を実行させ、Markdownの出力をプルリクエストの説明に貼らせる。

スクリプトはNode.jsの組み込みモジュールだけを使う。そのため、パッケージをインストールしなくても新しくチェックアウトしたリポジトリで動き、同じファイルで任意の2つのコミットを比べられる。

スクリプトの主な流れは次のとおりである。

1. **ビルド。** headは作業ツリーである。スクリプトは、`--no-build`がなければ作業ツリーで`pnpm run build`を実行する。baseはコミットである。スクリプトは`--base`（既定は`origin/main`、リモートのブランチがなければ`main`）をコミットに解決し、キャッシュディレクトリに`git worktree add`でそのコミットのdetachedなworktreeを作る。そこで`pnpm install --frozen-lockfile`と`pnpm run build`を実行する。ビルド済みの同じコミットのworktreeは再利用する。
   `--target binary`の場合、スクリプトは各ビルドの`publish/binary-compiler`で`bun run build-binary`も実行し、以降の手順では`node`とCLIの代わりに、そのプラットフォームの実行ファイルを実行する。baseの実行ファイルはworktreeと一緒に残す。
2. **セット。** tinyのセットはheadの`examples/benchmark/targets`にある1つの`README.md`である。smallのセットはheadの`examples/benchmark/targets`である。他のセットでは、スクリプトはキャッシュディレクトリにディレクトリを作り、`git init`、`git fetch --depth 1 <url> <commit>`、`git checkout FETCH_HEAD`を実行し、チェックアウトが終わったら目印のファイルを書く。目印のあるディレクトリは再利用するので、セットのダウンロードは1回で済む。`--set`はカンマ区切りでセットを選ぶ。既定はrepositories以外のすべてのセットである。
   repositoriesのセットでは、スクリプトは`https://codeload.github.com/<owner>/<name>/tar.gz/<commit>`を`fetch`で12リポジトリずつ並列にダウンロードし、それぞれを`tar`で1つのディレクトリの`<owner>/<name>`に展開する。アーカイブは1回のリクエストで済み、Gitのデータを含まないので、多数のリポジトリではGitより短い時間で済む。リポジトリは別のディレクトリに展開してから名前を変える。そのため、完全に展開できたリポジトリのディレクトリだけが存在し、次の実行は足りないものだけをダウンロードする。セットのディレクトリの名前は一覧のハッシュを含むので、一覧を変えると古い一覧のファイルは使わない。接続のエラー、60秒のタイムアウト、HTTP 429、HTTP 5xxは3回まで試す。404などの他のステータスは再び試さない。失敗したリポジトリは理由とともに記録し、飛ばす。両方のビルドが同じディレクトリを1回ずつ検査するので、飛ばしたリポジトリは両方になく、違いにならない。
3. **検査の実行。** スクリプトは、セットとビルドの組ごとに、セットのディレクトリでビルドのCLIを1回実行する。
   `node <build>/packages/secretlint/bin/secretlint.js "**/*" --secretlintrc <head>/examples/benchmark/.secretlintrc.json --profile --format json --output <tmp>/results.json`
   `--profile`を指定すると標準出力はJSONのプロファイルになり、`--output`には検査結果が書かれるので、1回の実行で両方を得られる。プロファイルの行テストの数は比べない。ワーカースレッドがあると、どのスレッドがどのファイルを読むかで変わるからである（vscodeでの計測: 同じビルドの2回の実行で18,993と18,955）。パターンの実行回数とマッチ数は毎回同じである。両方のビルドがheadの設定ファイルを使い、各ビルドはcanaryプリセットを自身のルールに解決する。
4. **実行時間。** repositoriesのセットでは実行時間を測らない。他のセットでは、`hyperfine`が`PATH`にある場合、スクリプトはセットのディレクトリで、`--profile`なしの検査の2つのコマンド（`--format json --output /dev/null`）で`hyperfine --shell none --warmup 1 --runs <n> --export-json <tmp>/time.json`を実行する。先にbaseをすべて実行し、次にheadをすべて実行する。`--output`を付けると、検査がシークレットを見つけても終了ステータスは0になる。そのため、0以外は失敗であり、比較を止める。hyperfineはシェルを使わずにコマンドを実行するので、同じクォートがどのプラットフォームでも動く。コマンドの引数はそれぞれクォートするので、globはそのままSecretlintに渡り、空白を含むパスも動く。既定の実行回数はtinyが30、smallとmediumが10、largeが5、hugeが3で、`--runs`で上書きできる。
5. **違い。** スクリプトは2つのプロファイルと2つの検査結果を比べ（データモデルを参照）、標準出力にMarkdownを、`--json <path>`（既定は現在のディレクトリの`compare-result.json`）にJSONを書く。

ビルドの失敗、セットのダウンロードの失敗（repositoriesのセットでは、そのすべてのリポジトリの失敗）、終了ステータス2で終わる検査の実行があった場合、スクリプトはビルドまたはセットの名前を示すメッセージとともに終了ステータス2で止まる。このとき出力は書かない。`hyperfine`が見つからない場合、実行時間の節は測っていないことを示し、終了ステータスは0である。

## アーキテクチャ・シーケンス図

```mermaid
sequenceDiagram
    participant Dev as 開発者、エージェント、CI
    participant Script as compare.mjs
    participant Git
    participant Base as baseのビルド
    participant Head as headのビルド
    participant HF as hyperfine
    Dev->>Script: pnpm run compare [--base ref] [--set names]
    Script->>Git: baseの解決、worktree add（キャッシュ）
    Script->>Base: pnpm install、pnpm run build
    Script->>Head: pnpm run build
    loop セットごと
        Script->>Git: fetch --depth 1 commit（セットごとに1回）
        Script->>Base: secretlint --profile --format json --output
        Script->>Head: secretlint --profile --format json --output
        Script->>HF: baseを実行し、次にheadを実行
    end
    Script-->>Dev: Markdown（標準出力）、JSON（--json）
```

CIでは、書き込み権限のないジョブがプルリクエストのコードを実行し、別のジョブがコメントを書く。

```mermaid
sequenceDiagram
    participant Compare as ジョブrepositories（読み取り専用）
    participant Artifact
    participant Comment as ジョブcomment（pull-requests: write）
    participant PR as プルリクエスト
    Compare->>Compare: compare.mjs --set repositories
    Compare->>Artifact: JSON
    Artifact->>Comment: JSON（信頼できないデータ）
    Comment->>Comment: ベースブランチのcomment-findings.mjs
    Comment->>PR: 以前のpushのコメントを探す
    alt コメントがある
        Comment->>PR: 更新する
    else 検出結果に違いがある
        Comment->>PR: コメントを追加する
    end
```

npmパッケージのセットは、それぞれmatrixの1つのジョブになる。tinyのセットはsmallのジョブに入れる。実行ファイルは1つのジョブになる。ジョブ間でビルドを共有するには、パッケージとその`node_modules`をartifactとしてアップロードする必要があり、ソースよりはるかに大きく、すべてのジョブが1つのビルドのジョブを待つことになる。そのため、各ジョブが両方のビルドを作る。

## データモデル・ER 図

JSONの出力は次のとおりである。

```ts
type CompareResult = {
    base: { ref: string; commit: string };
    head: { commit: string; dirty: boolean };
    sets: SetResult[];
    binarySize?: { base: number; head: number }; // バイト数。対象が実行ファイルのときだけ
};
type SetResult = {
    target: "node" | "binary";
    name: "tiny" | "small" | "medium" | "large" | "huge" | "repositories";
    repository: string | null; // tiny、small、repositoriesではnull
    commit: string | null;
    label: string | null; // compare-sets.jsonのラベル。tiny、small、repositoriesではnull
    repositories?: { repository: string; commit: string; skipped: string | null }[]; // repositoriesだけ。skippedは比べなかった理由
    files: { base: number; head: number };
    patterns: PatternDiff[]; // 数値が異なるパターンだけ
    rules: RuleDiff[]; // ルールごとのファイル数。異なる場合だけ
    keywordGuards: GuardDiff[]; // 異なる場合だけ
    findings: { added: Finding[]; removed: Finding[]; base: number; head: number };
    profiles: { base: ProfileReport; head: ProfileReport }; // それぞれのビルドの`--profile --format json`の出力
    time: { base: Stats; head: Stats; ratio: number; mark: "slower" | "faster" | null } | null; // 測っていない場合はnull
};
type PatternDiff = {
    id: string; // "<ruleId>#<index>"
    pattern: string;
    base: { runs: number; matches: number } | null; // null: パターンが仕事をしなかった、または存在しない
    head: { runs: number; matches: number } | null;
};
type Finding = { ruleId: string; messageId: string; file: string; line: number }; // fileはセットからの相対パス
type Stats = { median: number; mean: number; stddev: number; runs: number }; // ミリ秒
type ProfileReport = SecretLintProfileReport; // packages/secretlint/src/profile-report.ts slowestFilesのパスはセットからの相対パス
```

パターンはプロファイルが使うIDである`<ruleId>#<index>`で識別する。比べるのは回数だけである。プロファイルの時間は実行ごとに変わるので比べない。片方のプロファイルにないパターンは、そちらでは仕事をしなかった（プロファイルは実行されたか行をテストしたパターンだけを持つ）ので、`-`として示す。

検出結果は、`ruleId`、`messageId`、ファイル、行の多重集合として比べる。メッセージの文字列はシークレットを含みうるので使わない。

`mark`は、`ratio >= 1.3`なら`slower`、`ratio <= 0.77`なら`faster`、それ以外は`null`である。`ratio`はheadの中央値をbaseの中央値で割った値である。

Markdownの出力は見出し「Profile and benchmark: base vs head」と、リンクにしたbaseとheadのコミットで始まる。セットが2つ以上なら、セットごとに1行の表が続く。各行は結果（`✅ No change`または変わったもの）、実行時間、検出結果の数を持つ。そのあと、セットごとに次の順で持つ。

1. セット、コミット、ファイル数の見出し。
2. 何が変わったかを示す1行。`✅ No change in findings and pattern work`と実行時間の比、または`⚠️ Changed:`と変わったもの（検出結果、パターンの仕事、ルールのファイル数、キーワードのガード、遅くなった実行時間）の一覧。
3. 飛ばしたリポジトリがある場合だけ、その数と、それぞれの名前と理由。
4. base、head、変化の要約の表。比と印（`⚠️ slower`または`faster`）を伴う実行時間、検出結果、ファイル数、パターンの実行回数の合計、パターンのマッチ数の合計、キーワードのガードを満たした場所の数。ガード付きキーワードが見つかった場所の数は、プロファイルでは見積もりなので比較しない。
5. 違いがある場合だけ、異なるパターン、ルール、キーワードのガードの表と、追加と削除の検出結果（それぞれ最大50行）。repositoriesのセットの検出結果は、そのコミットのファイルの行へのリンクになる。
6. baseとheadを並べた1つのプロファイルの節。フェーズごとの時間、headの時間で上位10件のルールと上位10件のパターン（それぞれのビルドの時間、比、ファイル数または実行回数とマッチ数）、headの遅いファイル。比はどちらかの時間が1 ms以上の場合だけ示し、headが1.3倍以上かつ5 ms以上遅い場合に`⚠️`を付ける。

base、head、各セットのコミットは、GitHubのコミットへのリンクである。プロファイルの時間は1回の実行のもので、読むためだけに使う。要約の実行時間が測った値であり、プロファイルの印は冒頭の1行には含めない。JSONはすべての行を持つ。

## API・インターフェース

### コマンド

```
pnpm run compare [--base <ref>] [--target node|binary] [--set tiny,small,medium,large,huge,repositories] [--runs <n>] [--json <path>] [--cache-dir <dir>] [--no-build]
```

- `--base`: Gitのrefまたはコミット。既定は`origin/main`、なければ`main`。
- `--target`: 検査を実行するもの。`node`はnpmパッケージ、`binary`は単一実行ファイルで、後者にはBunが必要である。既定は`node`。
- `--set`: セット。既定はrepositories以外のすべて。
- `--runs`: すべてのセットで、hyperfineがコマンドごとに実行する回数。
- `--json`: JSONの出力のパス。
- `--cache-dir`: baseのworktreeとセットを置く場所。既定は`$XDG_CACHE_HOME/secretlint-compare`、または`~/.cache/secretlint-compare`。リポジトリの外なので、フォーマッター、リポジトリの検査、pnpmのworkspaceはこれを見ない。
- `--no-build`: headをビルドしない（ビルド済みである）。
- `--render <json>`: 以前の実行のJSON出力のMarkdownを1つの比較として出力し、ビルドも検査もしない。JSON出力ごとに繰り返す。出力のbaseとheadのコミットは同じでなければならない。

終了ステータスは、違いにかかわらず比較を書いた場合は0、実行できない場合は2である。

### CIのワークフロー

`.github/workflows/profile-benchmark.yml`:

- `on: pull_request`で、`paths`は`packages/**`、`examples/benchmark/**`、`package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、`.github/workflows/profile-benchmark.yml`、`!**/*.md`。
- ワークフローの`permissions`は`contents: read`。ジョブ`comment`だけが`pull-requests: write`も持つ。`secrets`を使うステップはない。
- 名前、セット、対象のmatrixと`fail-fast: false`のジョブ`compare`。npmパッケージは`small`（tinyとsmall）、`medium`、`large`、`huge`、`repositories`、実行ファイルは`binary`（tiny、medium、large）である。`ubuntu-latest`、`timeout-minutes: 30`。matrixの名前がジョブの名前になるので、プルリクエストのチェックは`Profile and benchmark / medium`のように読める。
- ステップ: `persist-credentials: false`と`fetch-depth: 0`（baseのコミットが必要）でチェックアウトし、`test.yml`と同じようにpnpmとNode.jsを用意し、`sudo apt-get install -y hyperfine`、`pnpm install --frozen-lockfile`を実行する。次にmatrixの対象とセットでスクリプトを実行する（Markdownはログに出る）。最後にJSONをartifact `profile-benchmark-<name>`としてアップロードする。
- ジョブ`summary`（`Profile and benchmark / summary`）は、セットのジョブのあとに、そのどれかが失敗した場合も実行する。JSON出力をダウンロードし、それらすべてを渡した`--render`のMarkdownを`$GITHUB_STEP_SUMMARY`に追記する。そのため、実行のサマリーはすべてのセットを1つの比較として持つ。結果のないセットがあれば、そう書く。
- ジョブ`comment`（`Profile and benchmark / comment`）は、プルリクエストのheadが同じリポジトリのブランチである場合だけ、セットのジョブのあとに実行する。ベースブランチをチェックアウトし、repositoriesのセットのJSONをダウンロードし、`comment-findings.mjs`を実行する。JSONがない場合や、ベースブランチにスクリプトがない場合は何もしない。
- baseのコミットは`github.event.pull_request.base.sha`から環境変数で渡し、シェルのコマンドに直接書かない。

### コメント

`comment-findings.mjs <json>`は、環境変数`GITHUB_REPOSITORY`、`PULL_REQUEST_NUMBER`、`HEAD_SHA`からプルリクエストを読み、`GITHUB_TOKEN`でREST APIを使う。

- 本文はHTMLのコメント`<!-- secretlint-repository-findings -->`で始まる。以前のpushのコメントは、これで始まる`github-actions[bot]`のコメントである。作者も確かめるので、同じ文字列を持つ他の人のコメントは編集しない。
- 検出結果に違いがある場合、本文は、増えた件数と減った件数、コミット（比較ではheadをベースブランチにマージしている）、実行へのリンク、ルールごとの件数、折りたたんだ検出結果の表（それぞれ最大50行）を持つ。本文が60,000文字を超える場合（GitHubの上限は65,536文字）は、検出結果の表を省く。
- 違いがない場合、以前のpushのコメントを、違いがないことを示すように変える。そのコメントがなければ何も書かない。

新しいpushは以前のpushの実行を取り消す（`concurrency`）ので、古い結果が新しい結果を置き換えることはない。

### AGENTS.md

Quick Referenceの1行。ルールや検査のコードに触れる変更では、`pnpm run compare`（手早く確かめるなら`--set small,medium`）を実行し、Markdownの出力をプルリクエストの説明に貼る。

## 外部サービスとの連携方式

- **GitHub Actions**: ワークフローを実行し、リポジトリの保持期間のあいだartifactを残す。既定の`GITHUB_TOKEN`以外のトークンは使わない。プルリクエストのコードを実行するジョブではこのトークンは読み取り専用であり、`compare.mjs`はこのトークンも使わない。
- **GitHub（REST API）**: `comment-findings.mjs`がプルリクエストのコメントを一覧し、追加し、更新する。失敗した場合は、ジョブ`comment`だけが失敗する。
- **GitHub（HTTPSのアーカイブ）**: repositoriesのセット。トークンは使わない。
- **GitHub（HTTPSのgit）**: セットは`git fetch --depth 1`でコミットを指定して取得する。GitHubは公開リポジトリのコミットの取得を許している。取得に失敗した場合、スクリプトは終了ステータス2で止まる。2026-11-14の計測（4 vCPUのクラウドのマシン）では、reactが3秒、vscodeが10秒、linuxが21秒だった。
- **hyperfine**: CIではaptでインストールする。手元では任意である。

## データの取り扱い設計

セットは固定したコミットの公開リポジトリである。

| セット | リポジトリ | コミット | ファイル数（git ls-files） |
| --- | --- | --- | --- |
| tiny | `examples/benchmark/targets/js-primer/README.md` | （head） | 1 |
| small | `examples/benchmark/targets` | （head） | 約600 |
| medium | https://github.com/facebook/react | `61aa00df822d0eb76d0362eb8b6fdd3527693efe`（v19.3.1） | 7,222 |
| large | https://github.com/microsoft/vscode | `69047191fc427f2f92828279aae1d90d8eeda7ab`（1.146.0） | 21,005 |
| huge | https://github.com/torvalds/linux | `c03c1a14507dfaf8b856c2608f9ac216021fc222`（v7.3） | 96,080 |

repositoriesのセットは`repositories.json`である。リポジトリは次の条件で選んだ。入れ替えるリポジトリも、この条件を満たすようにする。

- スターが500以上で、アーカイブされておらず、forkではない
- アーカイブが20 MB未満である。1つのリポジトリが時間の大半を占めないようにするためである
- canaryプリセットでの検出結果は、テスト、例、ドキュメントの中だけにある。シークレットスキャナーのテストデータは例外とする
- 全体で、できるだけ多くの組み込みルールの検出結果がある

コミットはそれだけを変えるプルリクエストでのみ変更する。そのため、プルリクエストの比較で、セットの変化とコードの変化が混ざることはない。キャッシュディレクトリは利用者が削除するまで残る。2つの比較が同じキャッシュディレクトリを使うことがある。スクリプトは、キャッシュの項目（baseのビルドまたはセット）を準備する間、プロセスIDを書いたロックのディレクトリ`<項目>.lock`を持ち、ロックを得たあとに目印をもう一度確かめる。実行中のプロセスがロックを持つ場合、もう一方の比較はその項目に触れずにエラーで終わる。スクリプトは自分が作っていないロックを削除しない。強制終了された比較が残したロックは残り、エラーのメッセージが利用者にその削除を求める。実行の一時ファイル（検査結果と時間）はスクリプトの終了時に削除し、JSONの出力だけが残る。

ビルドの検査結果は、`ruleId`、`messageId`、ファイル、行だけを読む。シークレットを含みうるメッセージは、どの出力にも書かない。

## 認証認可に関する特記事項

プルリクエストのコードを実行するジョブは読み取り専用の`GITHUB_TOKEN`を持ち、シークレットを持たない。`actions/checkout`はGitの設定にトークンを残さない（`persist-credentials: false`）ので、プルリクエストのコードはトークンを使ってpushできない。

## セキュリティ上の留意事項

ワークフローはforkからのものを含むプルリクエストのコードを実行するので、`pull_request_target`ではなく`pull_request`を使う。GitHubは、`pull_request`ではforkからのプルリクエストにシークレットを渡さず、読み取り専用のトークンを渡す。書き込み権限を持つのはジョブ`comment`だけであり、書き込めるのはプルリクエストだけである。このジョブはパッケージをインストールせず、プルリクエストではなくベースブランチのスクリプトを実行する。そのため、プルリクエストが変更した依存やスクリプトは、このトークンを持って動くことがない。
ジョブが読むJSONは、プルリクエストのコードを実行したジョブから来るので、信頼できないデータである。スクリプトは、コミット、リポジトリ名、ルールID、メッセージID、ファイル、行の形を確かめ、想定と違う場合や、検出結果が一覧にないリポジトリのものである場合は止まる。ファイル名はどの文字も含みうるので、JSONの文字列は、GitHubがリンク、メンション、HTMLにしないコードとして書き、リンクは一覧にあるgithub.comのリポジトリにだけ張る。

repositoriesのセットのアーカイブは、展開して検査するだけである。中のファイルは実行しない。

baseのコミットとセットの名前はイベントとmatrixから来て、環境変数で渡す。そのため、ブランチ名やプルリクエストのタイトルがシェルのコマンドの一部になることはない。

## デプロイに関する特記事項

なし。ワークフローは、マージ後に検査のコードを変更する最初のプルリクエストから動く。それより前に作られたプルリクエストは、自身のheadのワークフローを実行する。

## 検討した代替手段

### ラベルで許可する`pull_request_target`

直接コメントできるが、プルリクエストのコードにシークレットと書き込み可能なトークンを渡す。GitHub Security Labは、ラベルによる許可を競合状態のある一時的な対策としている（https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/ ）。採用しない。

### hyperfineではなくプロファイルの時間を使う

プロファイルは1回の実行の合計時間を持つが、共有マシンでは1回の実行が10%以上変わる。実行を繰り返すのはベンチマークツールの仕事である（性能プロファイルのスコープ外）。採用しない。

### 1回だけビルドしてジョブ間で共有する

各ジョブのビルドを省けるが、artifactはパッケージとその`node_modules`を持つことになり、ジョブは1つのビルドのジョブを待つ。ジョブは並列に動くので採用しない。

### CIでセットをキャッシュする

`actions/cache`でセットを残せるが、ダウンロードは1分もかからず、プルリクエストと共有するキャッシュはセットのファイルが変えられる場所を増やす。採用しない。

### CodSpeedなどのサービス

命令数を数える方式はノイズが少ないが、外部サービスが増え、ワーカースレッドを使うCLIをそのシミュレーションモードで測れるかは確かめていない。今は採用しない。プロファイルの回数で、すでにノイズのない比較ができる。

### forkからのプルリクエストに`workflow_run`でコメントする

`workflow_run`で動く2つ目のワークフローを使えばコメントできるが、書き込み可能なトークンを持ってforkのコードの出力を読むワークフローが1つ増える。同じ結果がジョブサマリーにあるので採用しない。

### プルリクエストごとではなく定期的に実行する

より多くのリポジトリを使えるが、違いが分かるのはマージの後になり、どの変更が原因かを探す必要がある。採用しない。

## 未決事項

なし。
