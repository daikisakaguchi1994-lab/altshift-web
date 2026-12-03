import { defineMiddleware } from 'astro:middleware';
import { EXTRA_ALLOWED_ORIGINS } from 'astro:env/server';

// --- CORS設定 ---
const ALLOWED_ORIGINS = [
  'https://altshift.jp',
  'https://www.altshift.jp',
];

// 確認用の URL(例: https://altshift-web.<アカウント名>.workers.dev)を、実行時の値 EXTRA_ALLOWED_ORIGINS で足す(2026-12-03 Codex監査)。
// カンマ区切り・完全一致だけ(ワイルドカードは使わない)。https で始まる値だけを受け付ける。未設定なら本番の2つだけ
function extraOrigins(): string[] {
  return (EXTRA_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((v) => v.trim().replace(/\/+$/, ''))
    .filter((v) => /^https:\/\/[a-z0-9.-]+$/i.test(v));
}

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  if (extraOrigins().includes(origin)) return true;
  // localhost開発用（任意ポート）
  if (/^http:\/\/localhost(:\d+)?$/.test(origin)) return true;
  return false;
}

// --- CSPポリシー ---
// unsafe-inline理由:
//   script-src: Astro 6のReactハイドレーション（client:visible等）がインラインスクリプトを生成
//   style-src: Astroスコープドスタイル + Tailwind CSS
const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self' https://formsubmit.co",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://formsubmit.co",
].join('; ');

// --- セキュリティヘッダー ---
const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': CSP_DIRECTIVES,
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
};

export const onRequest = defineMiddleware(async ({ request, url }, next) => {
  const isApiChat = url.pathname === '/api/chat';

  // --- /api/chat CORS処理 ---
  if (isApiChat) {
    const origin = request.headers.get('origin');

    // OPTIONSプリフライト
    if (request.method === 'OPTIONS') {
      if (!isAllowedOrigin(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin!,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    // POST等: Origin検証（same-originリクエストはoriginヘッダーが無い場合がある）
    if (origin && !isAllowedOrigin(origin)) {
      return new Response(
        JSON.stringify({ error: 'アクセスが許可されていません。' }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      );
    }
  }

  // --- 通常のリクエスト処理 ---
  const response = await next();

  // セキュリティヘッダーを全レスポンスに付与
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }

  // /api/chat のCORSレスポンスヘッダー
  if (isApiChat) {
    const origin = request.headers.get('origin');
    if (origin && isAllowedOrigin(origin)) {
      response.headers.set('Access-Control-Allow-Origin', origin);
    }
  }

  return response;
});
