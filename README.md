# oishii-bot

## なにこれ

Misskey で動く日本語Botです。

TLから言葉を学び、それをおいしいかまずいか決めて、投稿するBotです。

## 使い方

Docker を使う場合は、[Docker](#docker) を参照してください。

### Misskey で @oishiibot を作る

この ID じゃないと動きません

### Node.js, pnpm, PostgreSQL をインストールする

Node.js は v26.12.1 以降の v26 系を使用してください。Dockerではv26.12.1を使用しています。
pnpmは`package.json`の`packageManager`で指定したバージョンを使用してください。

OS によってインストール方法が異なるので、各自調べてください

pnpmが未導入の場合は、Linux・macOS・WSLでは[公式のスタンドアロンインストーラー](https://pnpm.io/installation#using-a-standalone-script)で導入してください。npmは不要です。

```shell
curl -fsSL https://get.pnpm.io/install.sh | env PNPM_VERSION=12.14.0 sh -
```

導入後は新しいターミナルを開き、`pnpm --version`が`12.14.0`になっていることを確認してください。

### MeCab をインストールする

aptなどのパッケージインストーラーからインストールするか、自分でビルドしてください

### `example.json5` をコピーして `config.json5` を作る

```shell
cp example.json5 config.json5
```

### `config.json5` を[下にある](#config.json)ように編集する

```shell
vi config.json5
# OR
emacs config.json5
# OR
nano config.json5
# ...etc
```

### ビルドする

```shell
pnpm install --frozen-lockfile
pnpm run build
```

### マイグレーション

起動時に自動実行されます。

### 終わり

```shell
pnpm start
```

## リリース

変更をコミットした `develop` ブランチで実行します。

```shell
pnpm release:minor
```

`4.0.3` なら `4.1.0` になります。パッチ更新は `pnpm release:patch`、
メジャー更新は `pnpm release:major`、バージョンを指定する場合は `pnpm release 4.1.0` を使います。

コマンドはリモートを取得し、ブランチの分岐とタグの重複を確認してから、依存関係のインストールとテストを実行します。
続けて `develop` を `master` にマージし、`pnpm version` でバージョン更新のコミットとタグを作成します。
更新を `develop` にも反映し、`master`・`develop`・今回のタグを `origin` に atomic push します。
タグの push により、GitHub Actions が Docker イメージを公開・署名・検証します。
`master` に `develop` 未取り込みの変更がある場合は、先に `develop` に取り込んでください。

途中で失敗すると停止します。ローカルに作成済みのコミットやタグは保持されます。
push のみ失敗した場合は、原因を解消して、ログに表示された `git push --atomic ...` を再実行してください。
バージョンを再度上げないよう、リリースコマンド自体の再実行は避けてください。

## config.json5

```json5
{
    // MisskeyのURL
    url: 'https://misskey.io',
    // 多分アクセストークンでも行ける（未検証）
    // アクセストークンでやる場合は、すべての権限をオンにしたほうが楽かも
    apiKey: '',
    // 大文字のところを書き換える
    databaseUrl: 'postgresql://USER:PASSWORD@HOST:PORT/DATABASE',
    // DBのSSL
    dbSSL: false,
    // オーナーのUsername オーナーのみが使えるコマンドを使う人を配列で指定する
    ownerUsernames: ['kabo'],
    post: {
        // 何分毎に投稿するか
        autoPostInterval: 60,
        // TLに(フォロー / 3)数流れてきたときに食べ物を言う確率
        tlPostProbability: 0.4,
        // レートリミットの解除秒数
        rateLimitSec: 60,
        // レートリミットの最大数
        rateLimitPost: 5,
    },
    mecab: {
        // mecabのインストールパス (`which mecab`)
        binPath: '/usr/bin/mecab',
        // mecabの辞書ファイル
        dicPath: '',
    },
    denyRoleIds: [
        // ここにロールIDを追加すると、そのロールを持っているユーザーの投稿は無視される
        'abcdefghij0123',
    ],
    // (オプション) 追加のNGワードソース
    // ローカルファイルパス（相対/絶対）またはHTTP(S) URLを指定
    // 除外ワード（-プレフィックス）でデフォルトのNGワードを無効化可能
    ngWordSources: [
        './custom-ngwords.txt',
        // 'https://example.com/ngwords.txt',
    ],
}
```

## NG Words

Xeltica さんの Citrine から参考にさせていただきました。

<https://github.com/Xeltica/Citrine/blob/master/Resources/ngwords.txt>

### 外部ソースからのNGワード拡張

`config.json5` の `ngWordSources` に追加のNGワードファイルやURLを指定できます。

- `ngwords.txt` の形式に従ってください（1行に1ワード、`-` プレフィックスで除外ワード）
- ローカルファイルパス（相対パス/絶対パス）または HTTP(S) URL が使用可能
  - URLの場合、プレーンテキストでアクセスできる必要があります
- デフォルトの `ngwords.txt` に追加される形で読み込まれます
- デフォルトのNGワードを上書きすることができます（例: `-ばか` で「ばか」を除外）
- `/ng reload` コマンドで全ソースを再読み込みできます（オーナーのみ）

Docker 環境では、ローカルファイルパスはVolumeでマウントする必要があります。

## Docker

Dockerを使う場合は、以下の手順で起動できます。

1. `example.docker.json5` を `config.json5` にコピーして編集する (上記の [config.json5](#config.json) を参照)
2. `db_password.secret.example` のように `db_password.secret` にDBのパスワードを書く
3. `docker compose up -d` で起動する

デフォルトでは、既にビルドされたイメージを使うようになっています。

ローカルのソースコードを使いたい場合は、`compose.yaml`内の`services.bot.image`をコメントアウトしてください。

ビルドするときは、`docker compose build --build-arg GIT_SHA=$(git rev-parse HEAD)` を実行してください。
