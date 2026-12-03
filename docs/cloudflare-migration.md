# Cloudflare への移行手順（altshift.jp）

作成: 2026-12-03。実行者は Daiki 氏（人の操作）。Claude Code が行う確認は「確認」と明記。
背景: Vercel の無料プランの上限で、アカウントの全プロジェクトが一時停止した（現在は Vercel Pro で復旧中）。今月中に Cloudflare へ移し、Vercel を解約する。
コードは Cloudflare と Vercel の両方に対応済み（Vercel のビルドでは `VERCEL=1` が入り、自動で Vercel 用になる）。

前提:
- 本番ブランチは `main`。移行のコードが main に入ってから、手順1を始める。
- **マージの前に（あなた）**: Vercel の altshift-web → Settings → Environment Variables で「Automatically expose System Environment Variables」がオンになっていることを確認する。オフだとビルドに `VERCEL=1` が入らず、Vercel の本番が Cloudflare 用で作られて動かなくなる（Vercel 公式: System Environment Variables）。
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
- `EXTRA_ALLOWED_ORIGINS`（任意）: 確認用の URL でチャットを試すときだけ、`https://altshift-web.<アカウント名>.workers.dev` を入れる（カンマ区切り・完全一致）。本番に出したあとは消してよい。未設定だと、チャットは altshift.jp と www からだけ受け付ける。

**Upstash の注意**: Vercel の連携（Marketplace）から作った Upstash の場合、Vercel を解約すると使えなくなるおそれがある（未確認）。
1. Upstash の管理画面で、そのデータベースが Vercel 経由かどうかを確認する。
2. Vercel 経由なら、Upstash に直接アカウントを作って新しいデータベースを用意し、その URL・TOKEN を Cloudflare に入れる（保存しているのは回数制限の一時データだけなので、作り直しても困らない）。
3. 手順5で回数制限（短時間に続けて送ると 429 が返る）を確かめるまで、Vercel 側の連携は外さない。

## 3. 確認用の URL で動きを見る（Claude Code が確認）
- Cloudflare が `altshift-web.<アカウント名>.workers.dev` で配信を始める。この URL を Claude Code に伝える。
- 確認: 主なページ・ブログ・事例・サービスの各ページ、`/sitemap-index.xml`・`robots.txt`、404、セキュリティヘッダー、AIチャット（`EXTRA_ALLOWED_ORIGINS` を入れた場合に、実際に1回話しかける）。
- 確認（Vercel 側）: 移行のコードが main に入ったあとの Vercel のビルドログで、アダプターが `@astrojs/vercel` になっていること（`VERCEL=1` で自動切替。Vercel の本番が動き続けることの確認）。

## 4. 本番に出す（あなた）
切替の前に、戻せるように今の状態を残す。
1. **今の DNS を記録する**: Cloudflare の DNS で、`altshift.jp`（`@`）と `www` のレコードの種類・値・プロキシの状態（オレンジ／グレーの雲）をスクリーンショットで残す。メール（MX・TXT）など他のレコードは触らない。
2. Worker `altshift-web` → Settings → Domains & Routes → Custom Domain に `altshift.jp` を追加する（証明書は自動）。
   - 同じ名前のレコードが既にあると追加できないと表示された場合だけ、その `@` のレコード（Vercel 向き）を削除してから、すぐに追加し直す（数分の切替時間が出る）。
3. `www.altshift.jp` を Proxied（オレンジの雲）にし、Rules → Redirect Rules で `www.altshift.jp` → `https://altshift.jp` へ転送する（301。パスとクエリを保つ設定にする。例: `/blog?x=1` → `https://altshift.jp/blog?x=1`）。DNS only のままだと転送が効かない。
4. Vercel の altshift-web プロジェクトのドメイン設定は、**手順5の確認が終わり、戻す必要がないと判断するまで残す**（すぐ戻せるように）。

## 5. 切替後の確認（Claude Code）
- [ ] `https://altshift.jp/` → 200、主なページ・サイトマップ・セキュリティヘッダー
- [ ] `https://www.altshift.jp/blog?x=1` → `https://altshift.jp/blog?x=1` へ転送
- [ ] AIチャットが返事をする。短時間に続けて送ると 429（回数制限）が返る（Upstash を設定した場合）
- [ ] 問題がなければ、`EXTRA_ALLOWED_ORIGINS` を消し、Vercel のドメイン設定を外す（あなた）

## Vercel に戻すとき
コードはそのまま使える（Vercel のビルドでは `VERCEL=1` が入り、自動で Vercel 用になる）。
1. Worker → Settings → Domains & Routes で、`altshift.jp` の Custom Domain を外す。
2. Cloudflare の DNS で、手順4-1で記録した `@` のレコード（種類・値・プロキシの状態）を元どおり作り直す。
3. www の転送ルールは残してよい（Vercel 側でも www → altshift.jp の形は同じ）。記録時に www が別の向きだった場合は、記録どおりに戻す。
4. `https://altshift.jp/` が Vercel から返ることを確認する（Claude Code）。

## 補足: 依存パッケージの警告（2026-12-03 時点）
- 移行で増えた `npm audit` の警告5件は、すべて `ws`（手元の開発・ビルド用のシミュレーター miniflare が使う）の古い版が原因だった。`package.json` の `overrides` で修正版（8.23.0）にそろえ、警告は移行前と同じ件数に戻した。
- `wrangler` は `@cloudflare/vite-plugin` が使う版（4.168.0）にそろえ、1つにまとめた。
- `@astrojs/cloudflare` は 13.3.1 に固定（13.4.0 は Astro 6 と組み合わせるとビルドが失敗する）。
