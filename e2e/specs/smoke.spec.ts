/**
 * EdgePet E2E — 孵蛋 & 主畫面煙霧測試
 *
 * 測試項目：
 *   1. 首次啟動出現孵蛋畫面（EggScreen）
 *   2. 點擊孵化後進入主畫面，PetPanel 顯示寵物名稱
 *   3. 頂部 TabBar 四個主 Tab 可見
 *   4. 日誌新增流程：點 + → 日期選擇 → 左欄出現日期條目
 */

describe('EdgePet 煙霧測試', () => {

  before(async () => {
    await browser.maximizeWindow();
    // Tauri debug binary 使用 devUrl:localhost:1420，等 Vite 提供內容後 React hydrate
    await browser.waitUntil(
      async () => {
        const exists = await browser.execute(
          () => !!document.querySelector('[data-testid="egg-screen"], [data-testid="pet-panel"]'),
        );
        return exists === true;
      },
      { timeout: 30000, interval: 500, timeoutMsg: 'App 未在 30s 內渲染（確認 Vite dev server 已啟動）' },
    );
  });

  // ────────────────────────────────────────────────────────────────────
  // 1. 孵蛋 → 主畫面
  // ────────────────────────────────────────────────────────────────────
  it('首次啟動應顯示孵蛋畫面', async () => {
    // 不用 await $()，讓 expect retry 時能重新查詢 selector
    await expect($('[data-testid="egg-screen"]')).toBeDisplayed();
  });

  it('點擊孵化按鈕後應切換到主畫面', async () => {
    // 步驟 1：點擊蛋 → 進入加殼動畫（1200ms）→ 出現物種介紹 + 確認按鈕
    await $('[data-testid="hatch-btn"]').click();

    // 等動畫完成
    await browser.pause(1500);

    // 步驟 2：點擊「開始冒險！」確認鈕 → pet 寫入 DB → 切到主畫面
    await $('[data-testid="hatch-confirm-btn"]').click();

    // 等畫面切換
    await browser.pause(800);

    // 主畫面 PetPanel
    await expect($('[data-testid="pet-panel"]')).toBeDisplayed();
  });

  // ────────────────────────────────────────────────────────────────────
  // 2. TabBar
  // ────────────────────────────────────────────────────────────────────
  it('TopBar 應顯示四個主 Tab', async () => {
    const tabs = await $$('[data-testid^="tab-"]');
    expect(tabs.length).toBeGreaterThanOrEqual(4);
  });

  // ────────────────────────────────────────────────────────────────────
  // 3. 日誌
  // ────────────────────────────────────────────────────────────────────
  it('切換日誌 Sub-Tab 後清單應可見', async () => {
    await $('[data-testid="subtab-journal"]').click();
    await expect($('[data-testid="journal-list"]')).toBeDisplayed();
  });

  it('新增日誌後左欄應出現今日條目', async () => {
    // 點 + 觸發日期 input
    await $('[data-testid="journal-add-btn"]').click();

    // 用 JS 直接設值並觸發 change（原生 date picker showPicker 在 headless 無效）
    const today = new Date().toLocaleDateString('sv'); // YYYY-MM-DD
    await $('[data-testid="journal-date-input"]').setValue(today);

    // 等 debounce + DB 寫入
    await browser.pause(1500);

    // 左欄要有至少一筆條目
    const items = await $$('[data-testid="journal-item"]');
    expect(items.length).toBeGreaterThanOrEqual(1);
  });

  // ────────────────────────────────────────────────────────────────────
  // 4. 筆記
  // ────────────────────────────────────────────────────────────────────
  it('切換筆記 Sub-Tab 後可新增筆記', async () => {
    await $('[data-testid="subtab-notes"]').click();
    await $('[data-testid="note-add-btn"]').click();
    await $('[data-testid="note-title-input"]').setValue('E2E 測試筆記');
    await $('[data-testid="note-confirm-btn"]').click();
    await browser.pause(800);

    // 編輯器應顯示新筆記
    await expect($('[data-testid="note-editor"]')).toBeDisplayed();
  });
});
