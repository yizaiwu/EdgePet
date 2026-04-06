/**
 * src/components/ChatWindow/WidgetRenderer.tsx
 * 在 sandbox iframe 中安全渲染 AI 生成的 SVG/HTML widget。
 *
 * 安全性：
 *   - sandbox="allow-scripts"（無 allow-same-origin，無法呼叫 Tauri invoke）
 *   - srcdoc meta CSP：default-src 'none'（封鎖所有外部網路請求）
 *   - widget 內容限制：純 SVG + 內聯 CSS/JS，禁止外部 CDN
 *
 * 高度同步：
 *   - iframe 內 ResizeObserver 透過 postMessage 回報 body.scrollHeight
 *   - module-level Map 快取高度（以 widgetCode 前 200 字為 key），防串流切換跳動
 */

import { useRef, useEffect, useState } from 'react';

const MAX_HEIGHT = 480; // px

// 模組級高度快取：避免串流→完成切換時 iframe 高度從 0 重新撐開導致跳動
const heightCache = new Map<string, number>();

interface Props {
  widgetCode: string;
}

/**
 * 修正 AI 常見 SVG 錯誤：
 *  - CSS 內的 rx:N / ry:N 無單位數字補上 px（CSS Geometry Properties 要求 <length>）
 *    例：rx:6 → rx: 6px；SVG attribute rx="6" 則不受影響
 *  - JSON 截斷修復：移除尾端殘破標籤，補上 </svg> 使 XML 合法可解析
 */
function fixWidgetCode(code: string): string {
  // 1. CSS rx/ry 補 px
  let fixed = code.replace(/\b(rx|ry)\s*:\s*(\d+(?:\.\d+)?)(?=\s*[;}\s])/g, '$1: $2px');

  // 2. 若 SVG 有 width/height 但無 viewBox，自動注入 viewBox 並移除固定屬性，讓 CSS 改控縮放
  fixed = fixed.replace(/<svg([^>]*)>/i, (match: string, attrs: string) => {
    if (/viewBox/i.test(attrs)) return match;
    const wm = /\bwidth=["']?(\d+(?:\.\d+)?)["']?/i.exec(attrs);
    const hm = /\bheight=["']?(\d+(?:\.\d+)?)["']?/i.exec(attrs);
    if (wm && hm) {
      // 移除固定 width/height 屬性，就不會和 CSS 衝突
      const cleanAttrs = attrs
        .replace(/\s*\bwidth=["']?[\d.]+["']?/gi, '')
        .replace(/\s*\bheight=["']?[\d.]+["']?/gi, '');
      return `<svg${cleanAttrs} viewBox="0 0 ${wm[1]} ${hm[1]}">`;
    }
    return match;
  });

  // 3. SVG 截斷修復：JSON 超長被截斷時補上閉合標籤
  if (fixed.includes('<svg') && !fixed.trimEnd().endsWith('</svg>')) {
    // 移除尾端未閉合的殘破元素標籤（開了 < 但沒有 >）
    fixed = fixed.replace(/<[^>]*$/, '');
    fixed = fixed.trimEnd() + '</svg>';
  }

  return fixed;
}

function buildSrcdoc(widgetCode: string): string {
  const fixedCode = fixWidgetCode(widgetCode);
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline';">
<style>
  html, body {
    margin: 0;
    padding: 8px;
    background: transparent;
    color: #e5e7eb;
    font-family: system-ui, sans-serif;
    font-size: 12px;
    overflow: auto;        /* 內容超出就卷動，不被截斷 */
  }
  * { box-sizing: border-box; }
  svg { display: block; width: 100%; height: auto; } /* viewBox 控制長寬比，移除 max-width 限制避免裁切 */
</style>
</head>
<body>
${fixedCode}
<script>
(function () {
  function report() {
    var h = Math.ceil(document.body.scrollHeight);
    if (h > 0) parent.postMessage({ type: 'widget:resize', height: h }, '*');
  }
  // 立即回報一次，再延遲 150ms 後重新量測（等 SVG layout 完成）
  report();
  setTimeout(report, 150);
  // ResizeObserver 持續監聽內容高度變化
  try {
    new ResizeObserver(report).observe(document.body);
  } catch (e) {
    // fallback：部分舊環境無 ResizeObserver
  }
})();
</script>
</body>
</html>`;
}

export default function WidgetRenderer({ widgetCode }: Props) {
  const cacheKey = widgetCode.slice(0, 200);
  const [height, setHeight] = useState<number>(heightCache.get(cacheKey) ?? 0);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      // 只接受來自本 iframe 的訊息，防止多個 widget 互相干擾高度
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (
        ev.data?.type === 'widget:resize' &&
        typeof ev.data.height === 'number'
      ) {
        const h = Math.min(Math.ceil(ev.data.height), MAX_HEIGHT);
        if (h > 0) {
          heightCache.set(cacheKey, h);
          setHeight(h);
        }
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [cacheKey]);

  return (
    <div className="my-1 rounded-lg bg-gray-800 border border-gray-600 w-full overflow-auto">
      <iframe
        ref={iframeRef}
        sandbox="allow-scripts"
        srcDoc={buildSrcdoc(widgetCode)}
        style={{
          width: '100%',
          height: height > 0 ? `${height}px` : '40px',
          maxHeight: `${MAX_HEIGHT}px`,
          border: 'none',
          display: 'block',
        }}
        title="AI Widget"
      />
    </div>
  );
}
