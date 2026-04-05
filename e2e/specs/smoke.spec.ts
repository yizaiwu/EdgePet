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

  // ────────────────────────────────────────────────────────────────────
  // 1. 孵蛋 → 主畫面
  // ────────────────────────────────────────────────────────────────────
  it('首次啟動應顯示孵蛋畫面', async () => {
    // EggScreen 根容器有 data-testid="egg-screen"
    const eggScreen = await $('[data-testid="egg-screen"]');
    await expect(eggScreen).toBeDisplayed();
  });

  it('點擊孵化按鈕後應切換到主畫面', async () => {
    const hatchBtn = await $('[data-testid="hatch-btn"]');
    await hatchBtn.click();

    // 等 1 秒動畫完成
    await browser.pause(1200);

    // 主畫面 PetPanel
    const petPanel = await $('[data-testid="pet-panel"]');
    await expect(petPanel).toBeDisplayed();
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
    const journalTab = await $('[data-testid="subtab-journal"]');
    await journalTab.click();

    const journalList = await $('[data-testid="journal-list"]');
    await expect(journalList).toBeDisplayed();
  });

  it('新增日誌後左欄應出現今日條目', async () => {
    // 點 + 觸發日期 input
    const addBtn = await $('[data-testid="journal-add-btn"]');
    await addBtn.click();

    // 用 JS 直接設值並觸發 change（原生 date picker showPicker 在 headless 無效）
    const today = new Date().toLocaleDateString('sv'); // YYYY-MM-DD
    const dateInput = await $('[data-testid="journal-date-input"]');
    await dateInput.setValue(today);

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
    const notesTab = await $('[data-testid="subtab-notes"]');
    await notesTab.click();

    const addNoteBtn = await $('[data-testid="note-add-btn"]');
    await addNoteBtn.click();

    const titleInput = await $('[data-testid="note-title-input"]');
    await titleInput.setValue('E2E 測試筆記');

    const confirmBtn = await $('[data-testid="note-confirm-btn"]');
    await confirmBtn.click();

    await browser.pause(800);

    // 編輯器應顯示新筆記
    const noteEditor = await $('[data-testid="note-editor"]');
    await expect(noteEditor).toBeDisplayed();
  });
});
