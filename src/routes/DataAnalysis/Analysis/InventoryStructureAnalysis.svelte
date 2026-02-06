<script lang="ts">
  import { onMount } from 'svelte';
  import InventoryPieChart from './tu/InventoryPieChart.svelte';

  // ========== 接收Data.svelte传递的Props ==========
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
    analysisData: { data: any[] | null; timestamp: number };
  };
  export let loadAnalysisData: () => Promise<void>;

  // ========== 内部状态 ==========
  let innerLoading = false;
  const CACHE_DURATION = 5 * 60 * 1000;

  // ========== 核心方法：加载库存结构数据 ==========
  const loadInventoryStructureData = debounce(async () => {
    innerLoading = true;
    const now = Date.now();

    try {
      // 1. 检查缓存是否有效
      if (
        dataCache.analysisData.data &&
        dataCache.analysisData.data.length > 0 &&
        now - dataCache.analysisData.timestamp < CACHE_DURATION
      ) {
        showMessage('使用缓存数据渲染库存结构图表', 'info');
        return;
      }

      // 2. 缓存失效则加载新数据
      showMessage('正在加载最新库存结构数据...', 'info');
      await loadAnalysisData();

      // 3. 校验数据
      if (!dataCache.analysisData.data || dataCache.analysisData.data.length === 0) {
        showMessage('暂无库存结构统计数据', 'warning');
        return;
      }

      showMessage('库存结构数据加载成功', 'success');
      console.log('库存结构分析数据：', dataCache.analysisData.data);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : '库存结构数据加载失败';
      console.error('加载库存结构数据失败：', error);
      showMessage(`加载失败：${errMsg}`, 'error');
    } finally {
      innerLoading = false;
    }
  }, 300);

  // ========== 初始化加载 ==========
  onMount(() => {
    loadInventoryStructureData();
  });

  // ========== 监听缓存变化 ==========
  $: if (dataCache.analysisData.data && !innerLoading) {
    console.log('库存结构数据已更新，准备渲染图表');
  }
</script>

<div class="inventory-structure-container">
  <InventoryPieChart
    loading={innerLoading || loading}
    {showMessage}
    {debounce}
  />
</div>

<style>
  .inventory-structure-container {
    width: 100%;
    height: 100%;
    padding: 0;
    margin: 0;
    overflow: hidden;
  }

  @media (max-width: 768px) {
    .inventory-structure-container {
      padding: 0.5rem;
    }
  }
</style>