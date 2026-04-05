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
const MIN_WIDTH  = 160; // px，水平拖曳下限

// 模組級高度快取：避免串流→完成切換時 iframe 高度從 0 重新撐開導致跳動
const heightCache = new Map<string, number>();

interface Props {
  widgetCode: string;
}

function buildSrcdoc(widgetCode: string): string {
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
  svg { display: block; } /* 移除 max-width 限制，保持原始大小 */
</style>
</head>
<body>
${widgetCode}
<script>
(function () {
  function report() {
    var h = Math.ceil(document.body.scrollHeight);
    if (h > 0) parent.postMessage({ type: 'widget:resize', height: h }, '*');
  }
  // 立即回報一次
  report();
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
  const [height, setHeight]   = useState<number>(heightCache.get(cacheKey) ?? 0);
  const [widthPx, setWidthPx] = useState<number>(0); // 0 = 100%（填滿容器）
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const handler = (ev: MessageEvent) => {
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

  function startWidthDrag(e: React.MouseEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = widthPx > 0
      ? widthPx
      : (containerRef.current?.offsetWidth ?? 200);
    const onMove = (ev: MouseEvent) => {
      setWidthPx(Math.max(MIN_WIDTH, startW + (ev.clientX - startX)));
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  return (
    <div
      ref={containerRef}
      className="my-1 rounded-lg bg-gray-800 border border-gray-600 relative"
      style={{ width: widthPx > 0 ? `${widthPx}px` : '100%' }}
    >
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
      {/* 右側水平拖曳把手 */}
      <div
        onMouseDown={startWidthDrag}
        title="拖曳調整寬度"
        className="absolute top-0 right-0 w-2 h-full cursor-col-resize hover:bg-purple-500/40 active:bg-purple-500/60 transition-colors rounded-r-lg"
      />
    </div>
  );
}
