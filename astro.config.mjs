// @ts-check
import { defineConfig, envField, sessionDrivers } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

import react from '@astrojs/react';

import vercel from '@astrojs/vercel';
import cloudflare from '@astrojs/cloudflare';
import { stripLocalSecrets } from './scripts/strip-local-secrets.mjs';

// 公開先(2026-12-03 Cloudflare Workers へ移行)。Vercel のビルドでは Vercel が VERCEL=1 を入れるので従来どおり Vercel 用に作り、
// それ以外(Cloudflare Workers Builds・手元)は Cloudflare 用に作る。移行が済むまでは、どちらでも動く。
const onVercel = process.env.VERCEL === '1';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  site: 'https://altshift.jp',
  integrations: [...(onVercel ? [] : [stripLocalSecrets()]), sitemap(), react()],

  vite: {
    plugins: [tailwindcss()]
  },

  // Cloudflare: 画像変換の有料機能は使わない(astro:assets を使っていないため passthrough)
  adapter: onVercel ? vercel() : cloudflare({ imageService: 'passthrough' }),
  // セッション機能は使っていない。Cloudflare のアダプターは、指定が無いと KV の保存領域を自動で作るため、
  // 何も保存しない null ドライバーを指定して作らせない(Astro 6 は session: false に未対応)
  ...(onVercel ? {} : { session: { driver: sessionDrivers.null() } }),

  // 秘密の値は astro:env で実行時に読む(import.meta.env だと、ビルド時に値が成果物へ埋め込まれ、Cloudflare では実行時の値を読めない)。
  // どれも未設定なら従来どおり動く(Redis なし=回数制限なし、APIキーなし=チャットがエラーを返す)ので任意にする
  env: {
    schema: {
      ANTHROPIC_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      UPSTASH_REDIS_REST_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      UPSTASH_REDIS_REST_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
      // AIチャットを許可する追加の接続元(確認用の workers.dev など)。カンマ区切り・完全一致。未設定なら altshift.jp と www だけ
      EXTRA_ALLOWED_ORIGINS: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
});
