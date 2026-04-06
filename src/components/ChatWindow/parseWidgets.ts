/**
 * src/components/ChatWindow/parseWidgets.ts
 * 解析聊天訊息中的 show-widget 圍欄，回傳 Segment[]。
 *
 * 圍欄格式：
 * ```show-widget
 * {"title":"圖表名稱","widget_code":"<svg>...</svg>"}
 * ```
 */

export type Segment =
  | { type: 'text'; text: string }
  | { type: 'widget'; title: string; code: string }
  | { type: 'widget-error' };

const FENCE_OPEN = '```show-widget';
const FENCE_CLOSE = '```';

/**
 * 解析完整訊息，回傳 Segment[]。
 * 無 show-widget 時回傳 [{ type:'text', text:content }]。
 */
export function parseMessage(content: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```show-widget\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    // 圍欄前的純文字
    if (match.index > lastIndex) {
      const text = content.slice(lastIndex, match.index).trimEnd();
      if (text) segments.push({ type: 'text', text });
    }

    // 解析 JSON
    try {
      const parsed = JSON.parse(match[1].trim()) as {
        title?: unknown;
        widget_code?: unknown;
      };
      if (typeof parsed.widget_code === 'string' && parsed.widget_code) {
        segments.push({
          type: 'widget',
          title: typeof parsed.title === 'string' ? parsed.title : '',
          code: parsed.widget_code,
        });
      } else {
        // JSON 缺少 widget_code，降級為純文字
        segments.push({ type: 'text', text: match[0] });
      }
    } catch {
      // JSON parse 失敗：先嘗試用 regex 搶救 widget_code（應對 AI 截斷輸出）
      const raw = match[1].trim();
      const codeMatch = /"widget_code"\s*:\s*"((?:[^\\"]|\\.)*)"/.exec(raw);
      const titleMatch = /"title"\s*:\s*"([^"]*)"/.exec(raw);
      if (codeMatch?.[1]) {
        const code = codeMatch[1]
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\')
          .replace(/\\n/g, '\n');
        segments.push({
          type: 'widget',
          title: titleMatch?.[1] ?? '',
          code,
        });
      } else {
        // 完全無法解析，顯示友善錯誤提示
        segments.push({ type: 'widget-error' });
      }
    }

    lastIndex = match.index + match[0].length;
  }

  // 圍欄後的剩餘文字
  if (lastIndex < content.length) {
    const text = content.slice(lastIndex);
    if (text) segments.push({ type: 'text', text });
  }

  return segments.length > 0 ? segments : [{ type: 'text', text: content }];
}

/**
 * 串流中偵測是否有未閉合的 show-widget 圍欄（用於顯示 shimmer）。
 */
export function hasOpenWidget(content: string): boolean {
  const lastOpen = content.lastIndexOf(FENCE_OPEN);
  if (lastOpen === -1) return false;
  const afterFence = content.slice(lastOpen + FENCE_OPEN.length);
  return !afterFence.includes(FENCE_CLOSE);
}

/**
 * 取得未閉合圍欄之前的純文字（串流時用於顯示已生成的文字部分）。
 */
export function textBeforeOpenWidget(content: string): string {
  const lastOpen = content.lastIndexOf(FENCE_OPEN);
  if (lastOpen === -1) return content;
  return content.slice(0, lastOpen).trimEnd();
}
