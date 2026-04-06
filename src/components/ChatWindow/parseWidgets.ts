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
      // JSON parse 失敗：嘗試 regex 搶救（應對 AI 截斷輸出）
      const rescued = tryRescueWidget(match[1].trim());
      segments.push(rescued ?? { type: 'widget-error' });
    }

    lastIndex = match.index + match[0].length;
  }

  // 圍欄後的剩餘文字
  if (lastIndex < content.length) {
    const remaining = content.slice(lastIndex);

    // 偵測未閉合的 show-widget 圍欄（AI token 用盡時圍欄 ``` 未輸出）
    const openIdx = remaining.lastIndexOf(FENCE_OPEN);
    if (openIdx !== -1) {
      // 圍欄前的純文字
      const before = remaining.slice(0, openIdx).trimEnd();
      if (before) segments.push({ type: 'text', text: before });

      // 嘗試從圍欄後的殘餘內容搶救 widget_code
      const rawAfterFence = remaining.slice(openIdx + FENCE_OPEN.length).trim();
      const rescued = tryRescueWidget(rawAfterFence);
      segments.push(rescued ?? { type: 'widget-error' });
    } else {
      if (remaining) segments.push({ type: 'text', text: remaining });
    }
  }

  return segments.length > 0 ? segments : [{ type: 'text', text: content }];
}

/**
 * 從截斷的 JSON 字串嘗試搶救 widget。
 * 支援兩種截斷情況：
 *   A. JSON 完整但 widget_code 被截在中間（無閉合 `"`）
 *   B. JSON 完整但 widget_code 被截在 `</svg>` 前
 */
function tryRescueWidget(raw: string): Extract<Segment, { type: 'widget' }> | null {
  // 先試 JSON.parse（JSON 完整的情況）
  try {
    const parsed = JSON.parse(raw) as { title?: unknown; widget_code?: unknown };
    if (typeof parsed.widget_code === 'string' && parsed.widget_code) {
      return {
        type: 'widget',
        title: typeof parsed.title === 'string' ? parsed.title : '',
        code: parsed.widget_code,
      };
    }
  } catch { /* 截斷，繼續 */ }

  // regex 搶救：找 widget_code 開頭，取到最後一個字元（不要求閉合 "）
  const titleMatch = /"title"\s*:\s*"([^"]*)"/.exec(raw);
  const codeStart = raw.indexOf('"widget_code"');
  if (codeStart === -1) return null;

  // 找 widget_code 值的開頭引號
  const valueStart = raw.indexOf('"', raw.indexOf(':', codeStart) + 1);
  if (valueStart === -1) return null;

  // 取值直到字串結尾（截斷），處理反轉義
  let rawCode = raw.slice(valueStart + 1);
  // 若有閉合 " 則截到那裡
  const closeMatch = /(?<!\\)"/.exec(rawCode);
  if (closeMatch) rawCode = rawCode.slice(0, closeMatch.index);

  const code = rawCode
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t');

  if (!code.trim()) return null;
  return {
    type: 'widget',
    title: titleMatch?.[1] ?? '',
    code,
  };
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
