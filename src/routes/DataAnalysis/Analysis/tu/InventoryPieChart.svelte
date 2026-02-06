<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import * as echarts from 'echarts';
  import type { ECharts, EChartsOption } from 'echarts';
  // 【新增】导入API工具（路径需和你的项目一致）
  import { api, handleApiError } from '../../../../lib/api';
  import type { ApiSuccessResponse } from '../../../../lib/api';

  // ========== 接收外部Props（仅保留工具类，移除数据相关） ==========
  export let loading: boolean = false; // 仅用于父组件透传的全局加载状态，内部新增innerLoading
  export let showMessage: (text: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
  export let debounce: <T extends (...args: any[]) => any>(
    func: T,
    wait: number
  ) => (...args: Parameters<T>) => void;

  // ========== 内部状态（新增：独立缓存+数据+加载状态） ==========
  let container: HTMLElement;
  let myChart: ECharts | null = null;
  let innerLoading = false; // 组件内部加载状态（优先级高于父组件loading）
  let analysisData: any[] = []; // 组件内部存储接口数据
  const CACHE_DURATION = 5 * 60 * 1000; // 缓存有效期（和原逻辑一致）
  // 内部缓存对象（不再依赖父组件）
  const dataCache = {
    analysisData: { data: null as any[] | null, timestamp: 0 }
  };

  // ========== ECharts基础配置（保持不变） ==========
  const baseOption: EChartsOption = {
    title: {
      text: '库存结构',
      subtext: '实时数据',
      left: 'center',
      textStyle: { fontSize: 16, fontWeight: 600 }
    },
    tooltip: {
      trigger: 'item',
      formatter: '{a} <br/>{b} : {c} ({d}%)',
      textStyle: { fontSize: 12 }
    },
    legend: {
      type: 'scroll',
      orient: 'vertical',
      right: 10,
      top: 20,
      bottom: 20,
      textStyle: { fontSize: 11 }
    },
    series: [
      {
        name: '库存状态',
        type: 'pie',
        radius: ['30%', '70%'],
        center: ['40%', '50%'],
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowOffsetX: 0,
            shadowColor: 'rgba(0, 0, 0, 0.5)'
          }
        },
        label: {
          show: true,
          fontSize: 11,
          formatter: '{b}: {c} ({d}%)'
        },
        data: []
      }
    ]
  };

  // ========== 【核心新增】组件内部调用后端接口（独立请求） ==========
  const loadAnalysisData = async () => {
    const now = Date.now();
    innerLoading = true;

    try {
      // 1. 优先使用内部缓存（避免重复请求）
      if (
        dataCache.analysisData.data &&
        now - dataCache.analysisData.timestamp < CACHE_DURATION
      ) {
        analysisData = dataCache.analysisData.data;
        showMessage('使用缓存数据渲染图表', 'info');
        innerLoading = false;
        return;
      }

      // 2. 缓存失效，直接调用后端接口
      showMessage('正在加载最新库存数据...', 'info');
      console.log('开始调用getInventoryStat接口（组件内部）...');
      const result = await api.getInventoryStat() as ApiSuccessResponse | any[];
      console.log('接口返回结果:', JSON.stringify(result, null, 2));

      // 3. 兼容原接口返回格式（和父组件逻辑一致）
      let resData: any[] = [];
      if (typeof result === 'object' && result !== null && 'status' in result) {
        if (result.status === 'success') {
          resData = result.data || [];
        } else {
          throw new Error(result.message || '获取分析数据失败');
        }
      } else if (Array.isArray(result)) {
        resData = result;
      } else {
        throw new Error('接口返回格式异常，不是数组或标准响应对象');
      }

      // 4. 更新内部缓存和数据
      if (Array.isArray(resData) && resData.length > 0) {
        dataCache.analysisData = { data: resData, timestamp: now };
        analysisData = resData;
        showMessage('库存数据加载成功', 'success');
      } else {
        console.warn('接口返回数据为空:', resData);
        dataCache.analysisData = { data: [], timestamp: now };
        analysisData = [];
        showMessage('暂无库存统计数据', 'warning');
      }
    } catch (error) {
      // 5. 异常处理
      console.error('加载分析数据失败:', error);
      const errMsg = error instanceof Error ? error.message : '获取分析数据失败';
      showMessage(`图表加载失败：${handleApiError(error, errMsg)}`, 'error');
      analysisData = [];
      dataCache.analysisData = { data: [], timestamp: 0 };
    } finally {
      innerLoading = false;
    }
  };

  // ========== 【调整】更新图表数据（使用内部analysisData） ==========
  const updateChart = () => {
    if (!myChart) return;

    // 无数据时显示提示
    if (!analysisData || analysisData.length === 0) {
      myChart.setOption({
        ...baseOption,
        title: { text: '库存状态统计', subtext: '暂无数据' },
        series: [{ data: [] }]
      });
      return;
    }

    // 有数据时渲染
    const legendData = analysisData.map(item => item.name);
    myChart.setOption({
      ...baseOption,
      legend: { ...baseOption.legend, data: legendData },
      series: [{ ...baseOption.series![0], data: analysisData }]
    });
  };

  // ========== 窗口缩放适配（保持不变） ==========
  const handleResize = debounce(() => {
    myChart?.resize();
  }, 100);

  // ========== 生命周期（调整：调用内部loadAnalysisData） ==========
  onMount(async () => {
    if (!container) return;

    // 初始化ECharts
    myChart = echarts.init(container, null, {
      renderer: 'canvas',
      useDirtyRect: false
    });
    myChart.setOption(baseOption);

    // 组件挂载后，直接调用内部接口请求数据
    await loadAnalysisData();
    // 渲染图表
    updateChart();

    // 监听窗口缩放
    window.addEventListener('resize', handleResize);
  });

  onDestroy(() => {
    myChart?.dispose();
    myChart = null;
    window.removeEventListener('resize', handleResize);
  });

  // ========== 响应式更新（监听内部数据变化） ==========
  // 内部数据变化时自动更新图表
  $: if (analysisData && myChart && !innerLoading) {
    updateChart();
  }

  // 加载状态变化时更新提示
  $: if ((innerLoading || loading) && myChart) {
    myChart.setOption({
      title: { text: '库存状态统计', subtext: '正在加载数据...' },
      series: [{ data: [] }]
    });
  }
</script>

<div bind:this={container} class="pie-chart-container">
  {#if innerLoading || loading}
    <div class="chart-loading">加载图表中...</div>
  {/if}
</div>

<style>
  .pie-chart-container {
    width: 100%;
    height: 100%;
    position: relative;
  }

  .chart-loading {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    font-size: 1.2rem;
    color: #666;
    font-weight: 500;
  }

  @media (max-width: 768px) {
    .chart-loading {
      font-size: 1rem;
    }
    :global(.echarts) {
      font-size: 10px !important;
    }
  }
</style>