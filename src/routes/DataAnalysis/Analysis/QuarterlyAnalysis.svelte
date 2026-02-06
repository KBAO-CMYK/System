<script lang="ts">
  import QuarterlyBarChart from './tu/QuarterlyBarChart.svelte';
  // 导入词云图组件（后续替换为你实现的实时词云图组件）
  // 先占位：创建 HotProductWordCloud.svelte 后替换路径
  import HotProductWordCloud from './tu/HotProductWordCloud.svelte';

  export let productTypes: string[];
  export let floors: number[];
  export let loading: boolean;
  export let showMessage: (text: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
  export let debounce: <T extends (...args: any[]) => any>(
    func: T,
    wait: number
  ) => (...args: Parameters<T>) => void;

  // ========== 新增选项卡状态管理 ==========
  // 活跃标签：inventoryUsage（库存使用情况）/ hotProductWordCloud（热销商品词云图）
  let activeTab: 'inventoryUsage' | 'hotProductWordCloud' = 'inventoryUsage';

  // 选项卡切换处理
  const handleTabChange = (tab: 'inventoryUsage' | 'hotProductWordCloud') => {
    activeTab = tab;
    // 可选：切换标签时触发对应数据加载
    if (tab === 'hotProductWordCloud') {
      showMessage('已切换到热销商品词云图', 'info');
    } else {
      showMessage('已切换到库存使用情况分析', 'info');
    }
  };
</script>

<!-- 核心修改：新增选项卡UI + 切换逻辑 -->
<div class="quarterly-analysis-container">
  {#if loading}
    <div class="loading">加载季度分析数据中...</div>
  {:else}
    <div class="quarterly-content">
      <h2 class="title">季度库存趋势分析</h2>

      <!-- 新增：选项卡切换按钮 -->
      <div class="tab-switcher">
        <button
          class="tab-btn {activeTab === 'inventoryUsage' ? 'active' : ''}"
          on:click={() => handleTabChange('inventoryUsage')}
          disabled={loading}
        >
          库存使用情况分析
        </button>
        <button
          class="tab-btn {activeTab === 'hotProductWordCloud' ? 'active' : ''}"
          on:click={() => handleTabChange('hotProductWordCloud')}
          disabled={loading}
        >
          热销商品词云图
        </button>
      </div>

      <!-- 子组件容器：根据选项卡显示不同内容 -->
      <div class="chart-adaptive-container">
        {#if activeTab === 'inventoryUsage'}
          <!-- 原有：库存使用情况柱状图 -->
          <QuarterlyBarChart
            {loading}
            {showMessage}
            {debounce}
          />
        {:else}
          <!-- 新增：热销商品词云图 -->
          <HotProductWordCloud
            {loading}
            {showMessage}
            {debounce}
            {productTypes}
            {floors}
          />
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  /* 核心修复：保留原有高度自适应逻辑 */
  .quarterly-analysis-container {
    width: 100%;
    min-height: 1px !important;
    height: auto !important;
    padding: 2rem;
    box-sizing: border-box;
    background: #fff;
    overflow: visible !important;
    overflow-x: hidden !important;
    display: block !important;
  }

  .loading {
    font-size: 1.2rem;
    color: #666;
    font-weight: 500;
    margin: 2rem 0;
    text-align: center;
  }

  .quarterly-content {
    width: 100%;
    height: auto !important;
    margin: 0 auto;
  }

  .title {
    color: #2c3e50;
    font-size: 1.5rem;
    font-weight: 600;
    text-align: center;
    margin: 0 0 1.5rem 0;
  }

  /* 新增：选项卡样式 */
  .tab-switcher {
    display: flex;
    gap: 8px;
    justify-content: center;
    margin-bottom: 1.5rem;
    flex-wrap: wrap;
  }

  .tab-btn {
    padding: 8px 24px;
    background: #f5f5f5;
    border: 1px solid #eee;
    border-radius: 4px;
    font-size: 14px;
    color: #666;
    cursor: pointer;
    transition: all 0.2s;
  }

  .tab-btn.active {
    background: #1890ff;
    color: #fff;
    border-color: #1890ff;
  }

  .tab-btn:hover:not(.active):not(:disabled) {
    background: #e8f4ff;
    border-color: #40a9ff;
    color: #1890ff;
  }

  .tab-btn:disabled {
    background: #f0f0f0;
    color: #999;
    cursor: not-allowed;
    border-color: #ddd;
  }

  .chart-adaptive-container {
    width: 100%;
    min-height: auto !important;
    height: auto !important;
    border: 1px solid #eee;
    border-radius: 8px;
    padding: 8px;
    box-sizing: border-box;
    overflow: visible !important;
  }

  /* 全局滚动条：保留原有逻辑 */
  :global(html, body) {
    margin: 0;
    padding: 0;
    height: auto !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
  }

  :global(body::-webkit-scrollbar) {
    width: 8px !important;
    display: block !important;
  }

  :global(body::-webkit-scrollbar-thumb) {
    background: #ccc !important;
    border-radius: 4px !important;
  }

  :global(body::-webkit-scrollbar-track) {
    background: #f5f5f5 !important;
  }

  /* 响应式适配：选项卡和容器适配移动端 */
  @media (max-width: 768px) {
    .quarterly-analysis-container {
      padding: 1rem;
    }
    .title {
      font-size: 1.2rem;
    }
    .tab-switcher {
      gap: 4px;
    }
    .tab-btn {
      padding: 6px 16px;
      font-size: 13px;
    }
    .chart-adaptive-container {
      min-height: auto !important;
    }
  }
</style>