// Cloudflare 用ビルドの後片付け(2026-12-03 blastmade-corporate-site と同じ仕組み)。
// @astrojs/cloudflare は、手元の .env / .dev.vars の値を dist/server/.dev.vars に写す(wrangler dev で手元確認するため)。
// dist/ を保存・共有したときに秘密の値が一緒に出ていかないよう、ビルドの最後に消す。
// Cloudflare へのアップロード(wrangler deploy)には含まれないが、手元の成果物にも残さない。
// ビルドが止まっても残らないよう、astro.config.mjs では最初に置き、プロセス終了時・中断(SIGINT/SIGTERM)時にも消す。
// 静的ページの生成用(dist/server/.prerender)にも写るので、下の階層まで探して消す(2026-12-03 Codex監査)。
// 手元で wrangler dev に値を渡すときは、npx wrangler dev --config dist/server/wrangler.json --env-file "$PWD/.dev.vars" のように絶対パスで指定する(相対パスは読み込まれない)。
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const isSecretFile = (name) => name === ".dev.vars" || name.startsWith(".dev.vars.") || name === ".env" || name.startsWith(".env.");

/** dir の中(下の階層も含む。.prerender など)の秘密の値のファイルを消し、消した件数を返す(dir が無ければ 0) */
export function removeSecretFiles(dir) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  let removed = 0;
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) removed += removeSecretFiles(path);
    else if (isSecretFile(entry.name)) {
      rmSync(path, { force: true });
      removed++;
    }
  }
  return removed;
}

export function stripLocalSecrets() {
  let serverDir;
  let stopSignals;
  const detachSignals = () => {
    if (!stopSignals) return;
    process.off("SIGINT", stopSignals);
    process.off("SIGTERM", stopSignals);
    stopSignals = undefined;
  };
  return {
    name: "strip-local-secrets",
    hooks: {
      "astro:config:done": ({ config }) => {
        serverDir = fileURLToPath(config.build.server);
      },
      "astro:build:start": () => {
        // ビルドが途中で失敗して build:done まで来なくても、プロセスの終了時に消す(2026-12-02 Codex監査)
        process.once("exit", () => removeSecretFiles(serverDir));
        // Ctrl+C(SIGINT)や停止の合図(SIGTERM)で中断されたときも消す。消したあとは、同じ合図で終了し直す
        // (合図を受け取る処理を足すと Node は自動で終了しなくなるため)。SIGKILL は受け取れないので対象外
        stopSignals = (signal) => {
          removeSecretFiles(serverDir);
          detachSignals();
          process.kill(process.pid, signal);
        };
        process.on("SIGINT", stopSignals);
        process.on("SIGTERM", stopSignals);
      },
      "astro:build:done": ({ logger }) => {
        detachSignals();
        const removed = removeSecretFiles(serverDir);
        if (removed) logger.info(`ビルド結果から手元の秘密の値のファイルを ${removed} 件消しました(dist/server/.dev.vars など)`);
      },
    },
  };
}
