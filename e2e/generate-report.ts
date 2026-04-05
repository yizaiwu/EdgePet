/**
 * EdgePet E2E 測試報告生成器
 *
 * 使用 docx 套件輸出 Word 格式測試報告。
 * 由 wdio.conf.ts 的 onComplete hook 呼叫。
 *
 * 輸出：e2e/results/EdgePet_E2E_Report_YYYY-MM-DD.docx
 */
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  HeadingLevel, AlignmentType, BorderStyle, WidthType, ShadingType,
  VerticalAlign, Header, Footer, PageNumber,
} from 'docx';
import fs from 'fs';
import path from 'path';

// ── 型別 ──────────────────────────────────────────────────────────────────
export interface TestCaseResult {
  /** spec 檔案名稱，例如 smoke.spec.ts */
  suite: string;
  /** 測試標題 */
  title: string;
  /** 是否通過 */
  passed: boolean;
  /** 執行毫秒數 */
  duration: number;
  /** 失敗時的錯誤訊息 */
  error?: string;
}

// ── 顏色常數 ──────────────────────────────────────────────────────────────
const COLOR = {
  PASS_BG:   'D5F0DB',   // 淺綠
  FAIL_BG:   'F5D5D5',   // 淺紅
  HEADER_BG: 'D5E8F0',   // 淺藍
  NEUTRAL_BG:'F5F5F5',   // 淺灰
  TEXT_DARK: '1A1A2E',
  TEXT_MID:  '444444',
  TEXT_MUTED:'888888',
  ERROR_RED: 'CC0000',
};

// ── 工具函式 ──────────────────────────────────────────────────────────────
const BORDER_DEF = { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' };
const CELL_BORDERS = {
  top: BORDER_DEF, bottom: BORDER_DEF,
  left: BORDER_DEF, right: BORDER_DEF,
};

type Alignment = (typeof AlignmentType)[keyof typeof AlignmentType];

function mkCell(
  text: string,
  width: number,
  opts?: {
    fill?: string;
    align?: Alignment;
    bold?: boolean;
    isHeader?: boolean;
    size?: number;
    color?: string;
  },
): TableCell {
  return new TableCell({
    borders: CELL_BORDERS,
    width: { size: width, type: WidthType.DXA },
    shading: { fill: opts?.fill ?? 'FFFFFF', type: ShadingType.CLEAR },
    verticalAlign: VerticalAlign.CENTER,
    children: [new Paragraph({
      alignment: opts?.align ?? (opts?.isHeader ? AlignmentType.CENTER : AlignmentType.LEFT),
      spacing: { before: 60, after: 60 },
      children: [new TextRun({
        text,
        bold: opts?.bold ?? opts?.isHeader ?? false,
        size: opts?.size ?? 20,
        font: 'Arial',
        color: opts?.color,
      })],
    })],
  });
}

// ── 主要輸出函式 ──────────────────────────────────────────────────────────
export async function generateReport(
  results: TestCaseResult[],
  outputDir: string,
): Promise<string> {

  const now = new Date();
  const dateStr = now.toLocaleDateString('sv');                           // YYYY-MM-DD
  const timeStr = now.toLocaleTimeString('zh-TW', { hour12: false });    // HH:MM:SS

  const total   = results.length;
  const passed  = results.filter(r => r.passed).length;
  const failed  = total - passed;
  const passRate = total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0';
  const totalMs = results.reduce((s, r) => s + r.duration, 0);

  // ── 摘要表格（1 資料列） ──────────────────────────────────────────────
  const summaryTable = new Table({
    columnWidths: [1872, 1872, 1872, 1872, 1872],
    margins: { top: 80, bottom: 80, left: 160, right: 160 },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          mkCell('總計案例', 1872, { fill: COLOR.HEADER_BG, isHeader: true }),
          mkCell('通過',     1872, { fill: COLOR.HEADER_BG, isHeader: true }),
          mkCell('失敗',     1872, { fill: COLOR.HEADER_BG, isHeader: true }),
          mkCell('通過率',   1872, { fill: COLOR.HEADER_BG, isHeader: true }),
          mkCell('總耗時',   1872, { fill: COLOR.HEADER_BG, isHeader: true }),
        ],
      }),
      new TableRow({
        children: [
          mkCell(String(total),            1872, { align: AlignmentType.CENTER }),
          mkCell(String(passed),           1872, { align: AlignmentType.CENTER, fill: passed > 0 ? COLOR.PASS_BG : 'FFFFFF' }),
          mkCell(String(failed),           1872, { align: AlignmentType.CENTER, fill: failed  > 0 ? COLOR.FAIL_BG : 'FFFFFF' }),
          mkCell(`${passRate}%`,           1872, { align: AlignmentType.CENTER, bold: true }),
          mkCell(`${(totalMs / 1000).toFixed(1)}s`, 1872, { align: AlignmentType.CENTER }),
        ],
      }),
    ],
  });

  // ── 詳細結果表格（各 testcase） ───────────────────────────────────────
  // 欄位寬：Suite(2200) | 測試名稱(4160) | 結果(1500) | 耗時(1500) = 9360 DXA
  const detailRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        mkCell('Suite',   2200, { fill: COLOR.HEADER_BG, isHeader: true }),
        mkCell('測試名稱', 4160, { fill: COLOR.HEADER_BG, isHeader: true }),
        mkCell('結果',    1500, { fill: COLOR.HEADER_BG, isHeader: true }),
        mkCell('耗時',    1500, { fill: COLOR.HEADER_BG, isHeader: true }),
      ],
    }),
    ...results.map(r => new TableRow({
      children: [
        mkCell(r.suite, 2200, { fill: COLOR.NEUTRAL_BG }),
        mkCell(r.title, 4160),
        mkCell(
          r.passed ? '✔ 通過' : '✘ 失敗',
          1500,
          { align: AlignmentType.CENTER, fill: r.passed ? COLOR.PASS_BG : COLOR.FAIL_BG, bold: true },
        ),
        mkCell(`${(r.duration / 1000).toFixed(2)}s`, 1500, { align: AlignmentType.CENTER }),
      ],
    })),
  ];

  const detailTable = new Table({
    columnWidths: [2200, 4160, 1500, 1500],
    margins: { top: 80, bottom: 80, left: 160, right: 160 },
    rows: detailRows,
  });

  // ── 失敗詳情區塊 ──────────────────────────────────────────────────────
  const failures = results.filter(r => !r.passed && r.error);
  const failureSection: Paragraph[] = [];
  if (failures.length > 0) {
    failureSection.push(
      new Paragraph({ children: [new TextRun('')], spacing: { before: 200, after: 0 } }),
      new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('失敗詳情')] }),
    );
    for (const f of failures) {
      failureSection.push(
        new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(f.title)] }),
        new Paragraph({
          indent: { left: 720 },
          spacing: { before: 80, after: 200 },
          children: [new TextRun({
            text: f.error ?? '（無錯誤訊息）',
            font: 'Courier New',
            size: 18,
            color: COLOR.ERROR_RED,
          })],
        }),
      );
    }
  }

  // ── 組合 Document ─────────────────────────────────────────────────────
  const doc = new Document({
    styles: {
      default: { document: { run: { font: 'Arial', size: 22 } } },
      paragraphStyles: [
        {
          id: 'Title', name: 'Title', basedOn: 'Normal',
          run: { size: 52, bold: true, color: COLOR.TEXT_DARK, font: 'Arial' },
          paragraph: { spacing: { before: 240, after: 120 }, alignment: AlignmentType.CENTER },
        },
        {
          id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 30, bold: true, color: COLOR.TEXT_DARK, font: 'Arial' },
          paragraph: { spacing: { before: 360, after: 160 }, outlineLevel: 0 },
        },
        {
          id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 24, bold: true, color: COLOR.TEXT_MID, font: 'Arial' },
          paragraph: { spacing: { before: 240, after: 100 }, outlineLevel: 1 },
        },
      ],
    },
    sections: [{
      properties: {
        page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [new TextRun({
              text: 'EdgePet E2E 自動化測試報告',
              color: COLOR.TEXT_MUTED, size: 18, font: 'Arial',
            })],
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: '第 ', size: 18, color: COLOR.TEXT_MUTED, font: 'Arial' }),
              new TextRun({ children: [PageNumber.CURRENT], size: 18, color: COLOR.TEXT_MUTED, font: 'Arial' }),
              new TextRun({ text: ' 頁 / 共 ', size: 18, color: COLOR.TEXT_MUTED, font: 'Arial' }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: COLOR.TEXT_MUTED, font: 'Arial' }),
              new TextRun({ text: ' 頁', size: 18, color: COLOR.TEXT_MUTED, font: 'Arial' }),
            ],
          })],
        }),
      },
      children: [
        // ── 封面 ──
        new Paragraph({
          heading: HeadingLevel.TITLE,
          children: [new TextRun('EdgePet E2E')],
        }),
        new Paragraph({
          heading: HeadingLevel.TITLE,
          children: [new TextRun('自動化測試報告')],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 120, after: 480 },
          children: [new TextRun({
            text: `執行日期：${dateStr}　執行時間：${timeStr}`,
            color: COLOR.TEXT_MUTED, size: 20, font: 'Arial',
          })],
        }),

        // ── 測試結果摘要 ──
        new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('測試結果摘要')] }),
        summaryTable,

        // ── 詳細測試案例 ──
        new Paragraph({ spacing: { before: 320, after: 0 }, children: [new TextRun('')] }),
        new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('詳細測試案例')] }),
        detailTable,

        // ── 失敗詳情（有失敗時才存在） ──
        ...failureSection,
      ],
    }],
  });

  // ── 寫出檔案 ──────────────────────────────────────────────────────────
  fs.mkdirSync(outputDir, { recursive: true });
  const buffer = await Packer.toBuffer(doc);
  const filename = `EdgePet_E2E_Report_${dateStr}.docx`;
  const outputPath = path.join(outputDir, filename);
  fs.writeFileSync(outputPath, buffer);
  return outputPath;
}
