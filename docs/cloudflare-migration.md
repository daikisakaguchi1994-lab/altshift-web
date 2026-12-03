# Cloudflare への移行手順（altshift.jp）

作成: 2026-12-03。実行者は Daiki 氏（人の操作）。Claude Code が行う確認は「確認」と明記。
背景: Vercel の無料プランの上限で、アカウントの全プロジェクトが一時停止した（現在は Vercel Pro で復旧中）。今月中に Cloudflare へ移し、Vercel を解約する。
コードは Cloudflare と Vercel の両方に対応済み（Vercel のビルドでは `VERCEL=1` が入り、自動で Vercel 用になる）。

前提:
- 本番ブランチは `main`。移行のコードが main に入ってから、手順1を始める。
- 秘密の値（APIキーなど）は、Cloudflare の画面へ直接入れる。チャット・リポジトリ・メモに貼らない。
- altshift.jp の DNS は、すでに Cloudflare で管理している（ネームサーバーの変更は不要）。

## 1. Worker を作り、GitHub をつなぐ（あなた）
Cloudflare → Workers & Pages → 作成 → 「リポジトリをインポート」（Workers Builds）。

| 項目 | 値 |
|---|---|
| リポジトリ | `daikisakaguchi1994-lab/altshift-web` |
| Worker 名 | `altshift-web`（`wrangler.jsonc` の `name` と同じにする） |
| 本番ブランチ | `main` |
| ビルドコマンド | `npm run build` |
| デプロイコマンド | `npx wrangler deploy`（既定のまま） |
| Node のバージョン | 既定（24.x）で可。変える場合はビルド変数 `NODE_VERSION`（22.12 以上） |

## 2. 実行用の値を入れる（あなた）
Worker → Settings → Variables and Secrets（いずれも secret として登録）:
- `ANTHROPIC_API_KEY`（AIチャット。未設定だとチャットがエラーを返す）
- `UPSTASH_REDIS_REST_URL`・`UPSTASH_REDIS_REST_TOKEN`（チャットの回数制限。未設定だと制限なしで動く）

**Upstash の注意**: Vercel の連携（Marketplace）から作った Upstash の場合、Vercel を解約すると使えなくなるおそれがある（未確認）。Upstash の管理画面で、そのデータベースが Vercel 経由かどうかを確認し、Vercel 経由なら Upstash に直接アカウントを作って新しいデータベースを用意する（保存しているのは回数制限の一時データだけなので、作り直しても困らない）。

## 3. 確認用の URL で動きを見る（Claude Code が確認）
- Cloudflare が `altshift-web.<アカウント名>.workers.dev` で配信を始める。この URL を Claude Code に伝える。
- 確認: 主なページ・ブログ・事例・サービスの各ページ、`/sitemap-index.xml`・`robots.txt`、404、AIチャット（実際に1回話しかける）。

## 4. 本番に出す（あなた）
1. Cloudflare の DNS で、altshift.jp の `@` の A レコード（今は Vercel に向いている）を削除する。
2. Worker `altshift-web` → Settings → Domains & Routes → Custom Domain に `altshift.jp` を追加する（証明書は自動）。
3. `www.altshift.jp` → `altshift.jp` の転送（Redirect Rules、301/308）を作る。www のレコードは Proxied（オレンジの雲）にする（DNS only だと転送が効かない）。
4. Vercel の altshift-web プロジェクトからドメインを外す（Vercel を解約するまで、Vercel 側は残しておいてよい）。

## 5. 切替後の確認（Claude Code）
- [ ] `https://altshift.jp/` → 200、主なページ・サイトマップ
- [ ] `https://www.altshift.jp` → `altshift.jp` へ転送
- [ ] AIチャットが返事をする。短時間に続けて送ると回数制限がかかる（Upstash を設定した場合）

## Vercel に戻すとき
- コードはそのまま使える。Cloudflare の DNS で、altshift.jp の A レコードを Vercel の値に戻し、Worker の Custom Domain を外す。
