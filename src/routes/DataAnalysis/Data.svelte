<script lang="ts">
  import { onMount } from 'svelte';
  // 导入子组件（路径与实际文件结构匹配）
  import Navbar from './Analysis/Navbar.svelte';
  import InventoryStructureAnalysis from './Analysis/InventoryStructureAnalysis.svelte';
  import QuarterlyAnalysis from './Analysis/QuarterlyAnalysis.svelte';

  // ========== 接收App.svelte传递的Props ==========
  export let productTypes: string[];
  export let floors: number[];
  export let loading: boolean;
  export let showMessage: (text: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
  export let debounce: <T extends (...args: any[]) => any>(
    func: T,
    wait: number
  ) => (...args: Parameters<T>) => void;
  export let dataCache: {
    inventory: { data: any | null; timestamp: number };
    stockOut: { data: any | null; timestamp: number };
    productTypes: { data: string[] | null; timestamp: number };
    floors: { data: number[] | null; timestamp: number };
    analysisData: { data: any | null; timestamp: number };
  };
  export let loadAnalysisData: () => Promise<void>;

  // ========== 内部状态：管理子标签切换 ==========
  let activeSubTab: 'inventoryStructure' | 'quarterly' = 'inventoryStructure';
  let innerLoading = false;

  // ========== 子标签切换处理 ==========
  const handleSubTabChange = (tab: 'inventoryStructure' | 'quarterly') => {
    activeSubTab = tab;
    if (tab === 'inventoryStructure') {
      loadInventoryStructureData();
    } else if (tab === 'quarterly') {
      loadQuarterlyData();
    }
  };

  // ========== 库存结构数据加载 ==========
  const loadInventoryStructureData = debounce(async () => {
    innerLoading = true;
    try {
      await loadAnalysisData();
      if (!dataCache.analysisData.data || dataCache.analysisData.data.length === 0) {
        showMessage('暂无库存结构数据', 'warning');
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : '库存结构数据加载失败';
      showMessage(errMsg, 'error');
    } finally {
      innerLoading = false;
    }
  }, 300);

  // ========== 季度分析数据加载（占位） ==========
  const loadQuarterlyData = debounce(async () => {
    innerLoading = true;
    try {
      await new Promise(resolve => setTimeout(resolve, 800));
      showMessage('季度分析数据加载成功', 'success');
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : '季度分析数据加载失败';
      showMessage(errMsg, 'error');
    } finally {
      innerLoading = false;
    }
  }, 300);

  // ========== 初始化加载 ==========
  onMount(() => {
    loadInventoryStructureData();
  });
</script>

<div class="data-analysis-container">
  <!-- 子导航栏：库存结构分析/季度分析 -->
  <Navbar
    activeTab={activeSubTab}
    onTabChange={handleSubTabChange}
  />

  <!-- 子内容区域：动态添加类名适配不同组件高度需求 -->
  <div class="data-analysis-content {activeSubTab === 'inventoryStructure' ? 'full-height' : 'auto-height'}">
    {#if activeSubTab === 'inventoryStructure'}
      <InventoryStructureAnalysis
        {productTypes}
        {floors}
        {loading}
        {showMessage}
        {debounce}
        {dataCache}
        {loadAnalysisData}
      />
    {:else if activeSubTab === 'quarterly'}
      <QuarterlyAnalysis
        {productTypes}
        {floors}
        loading={innerLoading || loading}
        {showMessage}
        {debounce}
      />
    {/if}
  </div>
</div>

<style>
  /* 容器基础样式：保持flex布局，解除全局高度锁死 */
  .data-analysis-container {
    width: 100%;
    height: 100%; /* 保留基础高度，保证库存结构分析能撑满屏幕 */
    display: flex;
    flex-direction: column;
    gap: 1rem;
    box-sizing: border-box;
  }

  /* 通用内容区域样式 */
  .data-analysis-content {
    width: 100%;
    box-sizing: border-box;
  }

  /* 库存结构分析专用：撑满屏幕高度，保持原有渲染逻辑 */
  .data-analysis-content.full-height {
    flex: 1; /* 占满父容器剩余高度 */
    height: calc(100% - 60px); /* 减去导航栏高度 */
    overflow: hidden; /* 保持原有逻辑，避免内部滚动干扰 */
  }

  /* 季度分析专用：自适应高度，允许溢出滚动 */
  .data-analysis-content.auto-height {
    flex: none !important; /* 不强制占满高度，随内容撑开 */
    height: auto !important; /* 解除高度锁死 */
    overflow: visible !important; /* 允许内容溢出，触发页面滚动 */
  }

  /* 移动端适配：分别兼容两个组件的高度需求 */
  @media (max-width: 768px) {
    .data-analysis-container {
      gap: 0.5rem;
    }
    .data-analysis-content.full-height {
      height: calc(100% - 50px); /* 移动端导航栏高度适配 */
    }
    .data-analysis-content.auto-height {
      height: auto !important; /* 移动端仍保持自适应 */
    }
  }
</style>