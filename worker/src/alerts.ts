import type { Env } from "./types";

/**
 * Gửi cảnh báo vận hành qua Telegram hoặc Webhook khi:
 * - Một tool lỗi liên tục quá 5 phút (mở circuit breaker 15 phút)
 * - Snapshot cũ hơn 30 phút
 * - Schema của tool thay đổi (tự tắt tool đó)
 */
export async function sendAlert(env: Env, title: string, detail: string): Promise<void> {
  const message = `[HQT-MCP] ${title}\n${detail}`;
  const tasks: Promise<unknown>[] = [];

  if (env.ALERT_TELEGRAM_BOT_TOKEN && env.ALERT_TELEGRAM_CHAT_ID) {
    const tgUrl = `https://api.telegram.org/bot${env.ALERT_TELEGRAM_BOT_TOKEN}/sendMessage`;
    tasks.push(
      fetch(tgUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: env.ALERT_TELEGRAM_CHAT_ID,
          text: message,
        }),
      }).catch(() => {})
    );
  }

  if (env.ALERT_WEBHOOK_URL) {
    tasks.push(
      fetch(env.ALERT_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "hqt-mcp-worker",
          title,
          detail,
          timestamp: new Date().toISOString(),
        }),
      }).catch(() => {})
    );
  }

  if (tasks.length === 0) {
    console.warn(message);
    return;
  }
  await Promise.allSettled(tasks);
}
