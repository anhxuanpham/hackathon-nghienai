/**
 * Làm sạch dữ liệu không tin cậy (đặc biệt là payload trả về từ MCP bên ngoài).
 * Quy tắc bảo mật của spec:
 * - Không bao giờ dùng dangerouslySetInnerHTML với dữ liệu thô từ MCP.
 * - Loại bỏ thẻ HTML, ký tự điều khiển và kiểm tra URL an toàn (chỉ http/https/relative).
 */

export function sanitizePlainText(input: unknown, maxLen = 10_000): string {
  if (input === null || input === undefined) return "";
  const raw = typeof input === "string" ? input : JSON.stringify(input);
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSafeUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function stableParamsHash(params: Record<string, unknown>): string {
  const keys = Object.keys(params).sort();
  const normalized = `{${keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify(params[k])}`).join(",")}}`;
  // FNV-1a deterministic hash cho môi trường sync UI lookup (SHA-256 dùng ở Worker & API key)
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
