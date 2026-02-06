<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import * as echarts from 'echarts';
  import type { ECharts, EChartsOption } from 'echarts';
  import { dataApi, handleApiError } from '../../../../lib/api';
  import type { ApiSuccessResponse, OperationQuarterlyResponse } from '../../../../lib/api';

  // ========== 接收外部Props ==========
  export let loading: boolean = false;
  export let showMessage: (text: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
  export let debounce: <T extends (...args: any[]) => any>(
    func: T,
    wait: number
  ) => (...args: Parameters<T>) => void;

  // ========== 测试数据开关 + 模拟数据 ==========
  // 关键修改1：默认开启测试数据，方便直接看到3个图表
  let useTestData = true;
  const testDataByQuarter: Record<string, Array<{
    货号英文部分: string;
    消耗率: number;
    流转率: number;
    损耗率: number;
  }>> = {
    '2025Q1': [
      { 货号英文部分: 'BB', 消耗率: 15.2, 流转率: 80.5, 损耗率: 4.3 },
      { 货号英文部分: 'HB', 消耗率: 8.7, 流转率: 88.9, 损耗率: 2.4 },
      { 货号英文部分: 'WJ', 消耗率: 22.1, 流转率: 75.8, 损耗率: 2.1 },
      { 货号英文部分: 'FW', 消耗率: 10.5, 流转率: 85.3, 损耗率: 4.2 },
      { 货号英文部分: 'ML', 消耗率: 18.9, 流转率: 79.8, 损耗率: 1.3 },
      { 货号英文部分: 'XZ', 消耗率: 9.8, 流转率: 82.1, 损耗率: 8.1 },
      { 货号英文部分: 'YB', 消耗率: 12.3, 流转率: 78.5, 损耗率: 9.2 },
    ],
    '2025Q4': [
      { 货号英文部分: 'BB', 消耗率: 16.8, 流转率: 78.9, 损耗率: 4.3 },
      { 货号英文部分: 'HB', 消耗率: 9.2, 流转率: 87.6, 损耗率: 3.2 },
      { 货号英文部分: 'WJ', 消耗率: 20.5, 流转率: 77.2, 损耗率: 2.3 },
    ],
    '2026Q1': [
      { 货号英文部分: 'BB', 消耗率: 14.5, 流转率: 81.3, 损耗率: 4.2 },
      { 货号英文部分: 'HB', 消耗率: 8.9, 流转率: 89.2, 损耗率: 1.9 },
    ]
  };

  // ========== 动态季度配置 ==========
  let allQuarterOptions: Array<{ label: string; value: string }> = [];
  // 关键修改2：默认选中所有测试季度，加载后直接显示3个图表
  let selectedQuarterItems: string[] = useTestData ? Object.keys(testDataByQuarter) : [];
  $: isQueryDisabled = selectedQuarterItems.length === 0 || selectedQuarterItems.length > 10;
  $: quarterLimitTip = selectedQuarterItems.length > 10 ? '最多只能选择10个季度' : '';
  // 关键修改3：监听季度选择变化，自动渲染图表（无需手动点按钮）
  $: if (isDataLoaded && selectedQuarterItems.length > 0) {
    renderSelectedCharts();
  }

  // ========== 容器数组 ==========
  let chartContainers: Record<string, HTMLElement | null> = {};

  // ========== 图表实例管理 ==========
  interface ChartInstanceItem {
    instance: ECharts;
    resizeHandler: () => void;
    container: HTMLElement;
  }
  let chartInstances: Record<string, ChartInstanceItem> = {};
  let resizeObserver: ResizeObserver | null = null;
  let innerLoading = false;
  let isDataLoaded = false;
  let rawDataByQuarter: Record<string, Array<{
    货号英文部分: string;
    消耗率: number;
    流转率: number;
    损耗率: number;
  }>> = {};

  const CACHE_DURATION = 5 * 60 * 1000;
  const dataCache = {
    allData: { data: null as any, timestamp: 0 }
  };

  // ========== 加载数据 ==========
  const loadAllData = async () => {
    if (useTestData) {
      rawDataByQuarter = { ...testDataByQuarter };
      const validQuarterKeys = Object.keys(rawDataByQuarter).sort((a, b) => {
        const [yearA, qA] = a.split('Q').map(Number);
        const [yearB, qB] = b.split('Q').map(Number);
        return yearA !== yearB ? yearA - yearB : qA - qB;
      });
      allQuarterOptions = validQuarterKeys.map(key => ({ label: key, value: key }));
      isDataLoaded = true;
      showMessage('已加载测试数据，共3个测试季度', 'success');
      // 关键修改4：加载测试数据后自动渲染图表
      renderSelectedCharts();
      return;
    }

    innerLoading = true;
    isDataLoaded = false;
    try {
      showMessage('正在加载所有年份季度货号数据...', 'info');
      const result = await dataApi.getOperationQuarterlyStat() as OperationQuarterlyResponse;

      if (result.code !== 200) throw new Error(`接口错误：${result.msg || '未知错误'}`);
      const resData = result.data || [];

      rawDataByQuarter = {};
      resData.forEach((item, idx) => {
        if (!item.年份 || !item.季度 || !item.货号英文部分) {
          console.warn(`第${idx+1}条数据格式错误，跳过：`, item);
          return;
        }
        const key = `${item.年份}Q${item.季度}`;
        if (!rawDataByQuarter[key]) rawDataByQuarter[key] = [];
        rawDataByQuarter[key].push({
          货号英文部分: item.货号英文部分.trim() || `未知货号${idx+1}`,
          消耗率: isNaN(Number(item.消耗率)) ? 0 : Number((item.消耗率 * 100).toFixed(2)),
          流转率: isNaN(Number(item.使用率)) ? 0 : Number((item.使用率 * 100).toFixed(2)),
          损耗率: isNaN(Number(item.损耗率)) ? 0 : Number((item.损耗率 * 100).toFixed(2))
        });
      });

      const validQuarterKeys = Object.keys(rawDataByQuarter).sort((a, b) => {
        const [yearA, qA] = a.split('Q').map(Number);
        const [yearB, qB] = b.split('Q').map(Number);
        return yearA !== yearB ? yearA - yearB : qA - qB;
      });
      allQuarterOptions = validQuarterKeys.map(key => ({ label: key, value: key }));

      dataCache.allData = { data: { ...rawDataByQuarter }, timestamp: Date.now() };
      isDataLoaded = true;
      showMessage(`数据加载完成，共${validQuarterKeys.length}个有效季度数据`, 'success');
    } catch (error) {
      console.error('数据加载失败：', error);
      const errMsg = error instanceof Error ? error.message : '数据请求失败';
      showMessage(`加载失败：${errMsg}`, 'error');
      rawDataByQuarter = {};
      allQuarterOptions = [];
    } finally {
      innerLoading = false;
    }
  };

  // ========== 销毁图表 ==========
  const disposeAllCharts = () => {
    Object.values(chartInstances).forEach(({ instance, resizeHandler, container }) => {
      try {
        // 解绑resize事件
        window.removeEventListener('resize', resizeHandler);
        // 解绑brushSelected事件
        instance.off('brushSelected');
        // 销毁图表实例
        if (instance && !instance.isDisposed()) {
          instance.dispose();
        }
        // 停止监听容器尺寸变化
        if (resizeObserver && container) {
          resizeObserver.unobserve(container);
        }
      } catch (err) {
        console.warn('销毁图表失败：', err);
      }
    });
    chartInstances = {};
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
  };

  // ========== 渲染图表 ==========
  const renderSelectedCharts = async () => {
    // 避免重复渲染
    if (innerLoading) return;
    disposeAllCharts();

    if (!isDataLoaded || selectedQuarterItems.length === 0) {
      showMessage(!isDataLoaded ? '请先等待数据加载完成' : '请选择至少1个季度', 'warning');
      return;
    }

    showMessage(`正在渲染选中的季度图表：${selectedQuarterItems.join('、')}`, 'info');

    await tick();
    await new Promise(resolve => setTimeout(resolve, 300));

    // 统一图表高度（宽度100%自适应）
    const CHART_HEIGHT = 450;

    for (const quarterKey of selectedQuarterItems) {
      const container = chartContainers[quarterKey];
      if (!container) {
        console.warn(`季度【${quarterKey}】的图表容器未找到，跳过渲染`);
        showMessage(`季度【${quarterKey}】的图表容器创建失败，已跳过`, 'warning');
        continue;
      }

      const quarterData = rawDataByQuarter[quarterKey] || [];
      if (quarterData.length === 0) {
        container.innerHTML = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#999;font-size:14px;">${quarterKey} 暂无货号数据</div>`;
        continue;
      }

      console.log(`【${quarterKey}】渲染数据：`, quarterData);

      container.innerHTML = '';
      container.style.width = `100%`;
      container.style.height = `${CHART_HEIGHT}px`;
      container.style.overflow = 'hidden';

      const chart = echarts.init(container, 'light', {
        renderer: 'canvas',
        useDirtyRect: false // 禁用脏矩形，避免resize异常
      });

      // resize时保持高度，宽度自适应（增加异常防护）
      const resizeHandler = debounce(() => {
        try {
          if (!chart.isDisposed()) {
            chart.resize({ height: CHART_HEIGHT });
          }
        } catch (err) {
          console.warn(`【${quarterKey}】图表resize失败：`, err);
        }
      }, 200); // 延长防抖时间，减少触发频率

      window.addEventListener('resize', resizeHandler);
      chartInstances[quarterKey] = { instance: chart, resizeHandler, container };

      const xAxisData = quarterData.map(item => item.货号英文部分);
      const consumeRate = quarterData.map(item => item.消耗率);
      const turnoverRate = quarterData.map(item => item.流转率);
      const lossRate = quarterData.map(item => item.损耗率);

      // 根据货号数量动态调整柱子宽度
      const barWidth = xAxisData.length > 6 ? '12%' : '20%';

      // ECharts配置（保留滚轮缩放+工具栏）
      const option: EChartsOption = {
        title: {
          text: `${quarterKey} 货号率值分布${useTestData ? '（测试数据）' : ''}`,
          left: 'center',
          top: 10,
          textStyle: { fontSize: 14, fontWeight: 700, color: '#333' }
        },
        // 工具栏：缩放、还原、保存图片
        toolbox: {
          show: true,
          top: 10,
          right: 10,
          feature: {
            dataZoom: {
              yAxisIndex: false,
              title: { zoom: '缩放', back: '还原' }
            },
            restore: { show: true, title: '还原视图' },
            saveAsImage: { show: true, title: '保存图片', pixelRatio: 2 }
          },
          iconStyle: { fontSize: 12 }
        },
        // 单图表滚轮缩放（X轴）
        dataZoom: [
          {
            type: 'inside',
            xAxisIndex: 0,
            zoomOnMouseWheel: true,
            moveOnMouseMove: true,
            minSpan: 5,
            maxSpan: 100
          },
          {
            type: 'slider',
            xAxisIndex: 0,
            show: true,
            height: 15,
            bottom: 5,
            left: '5%',
            right: '5%'
          }
        ],
        legend: {
          data: ['使用率', '消耗率', '损耗率'],
          top: '15%',
          left: 'center',
          textStyle: { fontSize: 12, color: '#333' },
          itemWidth: 12,
          itemHeight: 12,
          itemGap: 15
        },
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          padding: 8,
          textStyle: { fontSize: 12 },
          formatter: (params: any) => {
            let html = `<div style="font-weight:bold;margin-bottom:3px;">${params[0].axisValue}</div>`;
            params.forEach((item: any) => {
              html += `<div style="margin:1px 0;">
                <span style="display:inline-block;width:8px;height:8px;background:${item.color};margin-right:3px;"></span>
                ${item.seriesName}：${item.value}%
              </div>`;
            });
            return html;
          }
        },
        xAxis: {
          type: 'category',
          data: xAxisData,
          name: '货号',
          nameTextStyle: { fontSize: 12, padding: [10, 0, 0, 0], color: '#333' },
          axisLabel: {
            fontSize: 10,
            rotate: 45,
            interval: 'auto',
            margin: 12,
            align: 'right',
            overflow: 'break',
            color: '#333'
          },
          axisTick: { alignWithLabel: true, length: 4, lineStyle: { color: '#666' } },
          axisLine: { lineStyle: { width: 1, color: '#666' } },
          boundaryGap: [0.01, 0.01]
        },
        yAxis: {
          type: 'value',
          name: '率值(%)',
          min: 0,
          max: 100,
          interval: 20,
          nameTextStyle: { fontSize: 12, padding: [0, 0, 8, 0], color: '#333' },
          axisLabel: { formatter: '{value}%', fontSize: 10, color: '#333' },
          axisLine: { lineStyle: { width: 1, color: '#666' } },
          splitLine: { lineStyle: { type: 'dashed', color: '#ccc' } }
        },
        grid: {
          left: '5%',
          right: '5%',
          top: '22%',
          bottom: '22%',
          containLabel: true
        },
        series: [
          {
            name: '使用率',
            type: 'bar',
            barWidth: barWidth,
            barGap: '25%',
            data: turnoverRate,
            itemStyle: { color: '#5470c6', borderRadius: [3, 3, 0, 0] },
            label: { show: true, position: 'top', formatter: '{c}%', fontSize: 9, color: '#333' }
          },
          {
            name: '消耗率',
            type: 'bar',
            stack: 'consume_loss',
            barWidth: barWidth,
            data: consumeRate,
            itemStyle: { color: '#91cc75', borderRadius: [3, 3, 0, 0] },
            label: { show: true, position: 'top', formatter: '{c}%', fontSize: 9, color: '#333' }
          },
          {
            name: '损耗率',
            type: 'bar',
            stack: 'consume_loss',
            barWidth: barWidth,
            data: lossRate,
            itemStyle: { color: '#fac858', borderRadius: [3, 3, 0, 0] },
            label: { show: true, position: 'top', formatter: '{c}%', fontSize: 9, color: '#333' }
          }
        ],
        animation: true,
        animationDuration: 600,
        calculable: true
      };

      // 修复：刷选事件添加极致的空值判断和异常捕获
      const handleBrushSelected = (params: any) => {
        try {
          // 1. 逐层校验参数是否存在
          if (!params || !Array.isArray(params.batch) || params.batch.length === 0) return;
          const brushComponent = params.batch[0];
          if (!brushComponent || !Array.isArray(brushComponent.selected)) return;

          var brushed = [];
          // 2. 遍历选中数据时校验每一项
          brushComponent.selected.forEach((selectedItem: any, sIdx: number) => {
            if (!selectedItem || !Array.isArray(selectedItem.dataIndex)) return;
            const rawIndices = selectedItem.dataIndex;
            brushed.push(`[系列 ${sIdx}] ${rawIndices.join(', ')}`);
          });

          // 3. 只有有有效数据时才更新标题
          if (brushed.length > 0) {
            chart.setOption({
              title: {
                backgroundColor: '#333',
                text: '选中的数据索引: \n' + brushed.join('\n'),
                bottom: 0,
                right: '5%',
                width: 150,
                textStyle: { fontSize: 10, color: '#fff' }
              }
            });
          }
        } catch (err) {
          console.warn(`【${quarterKey}】刷选事件处理失败：`, err);
        }
      };

      // 绑定刷选事件（命名函数方便销毁时解绑）
      chart.on('brushSelected', handleBrushSelected);

      chart.setOption(option);
      // 优化：延迟resize并增加异常捕获
      setTimeout(() => {
        try {
          if (!chart.isDisposed()) chart.resize({ height: CHART_HEIGHT });
        } catch (err) {
          console.warn(`【${quarterKey}】初始化resize失败：`, err);
        }
      }, 200);
    }

    // 优化ResizeObserver：添加防抖，减少触发频率
    if (resizeObserver) {
      resizeObserver.disconnect();
    }
    resizeObserver = new ResizeObserver(debounce((entries) => {
      entries.forEach(entry => {
        try {
          const chartItem = Object.values(chartInstances).find(item => item.container === entry.target);
          if (chartItem && !chartItem.instance.isDisposed()) {
            chartItem.instance.resize({ height: 450 });
          }
        } catch (err) {
          console.warn('ResizeObserver处理失败：', err);
        }
      });
    }, 300));

    // 监听所有图表容器
    Object.values(chartContainers).forEach(container => {
      if (container) resizeObserver!.observe(container);
    });

    showMessage(`图表渲染完成，所有图表均可完整查看`, 'success');
  };

  // ========== 事件处理 ==========
  const handleQuarterItemCheck = (quarterKey: string, checked: boolean) => {
    const newSelections = [...selectedQuarterItems];
    if (checked) {
      if (newSelections.length >= 10) {
        showMessage('最多只能选择10个季度', 'error');
        return;
      }
      newSelections.push(quarterKey);
    } else {
      const idx = newSelections.indexOf(quarterKey);
      if (idx > -1) newSelections.splice(idx, 1);
    }
    selectedQuarterItems = newSelections;
    // 移除手动调用render，改为响应式监听自动渲染
  };

  const handleTestDataToggle = (checked: boolean) => {
    useTestData = checked;
    selectedQuarterItems = [];
    disposeAllCharts();
    loadAllData();
    showMessage(checked ? '已切换到测试数据模式' : '已切换到真实接口数据模式', 'info');
  };

  // ========== 初始化 ==========
  const init = async () => {
    await loadAllData();
    selectedQuarterItems = useTestData ? Object.keys(testDataByQuarter) : [];
    await tick();
  };

  onMount(() => init());
  onDestroy(() => disposeAllCharts());

  // 关键修改5：移除手动渲染按钮的依赖，保留函数即可
  const handleFilter = () => renderSelectedCharts();
</script>

<!-- 模板结构不变，仅确保无高度限制 -->
<div class="chart-page">
  <!-- 筛选栏：固定顶部 -->
  <div class="filter-bar">
    <div class="filter-item">
      <label class="test-data-checkbox">
        <input
          type="checkbox"
          bind:checked={useTestData}
          on:change={(e) => handleTestDataToggle(e.target.checked)}
          disabled={innerLoading}
        >
        使用测试数据（2025Q1/2025Q4/2026Q1）
      </label>

      <label>选择季度（{useTestData ? '测试数据' : '仅显示有数据'}，最多10个）：</label>

      {#if allQuarterOptions.length > 0}
        {#each allQuarterOptions as option}
          <label class="quarter-checkbox">
            <input
              type="checkbox"
              value={option.value}
              checked={selectedQuarterItems.includes(option.value)}
              on:change={(e) => handleQuarterItemCheck(option.value, e.target.checked)}
              disabled={innerLoading || (selectedQuarterItems.length >=10 && !selectedQuarterItems.includes(option.value))}
            >
            {option.label}
          </label>
        {/each}
      {:else}
        <span class="no-data-tip">{useTestData ? '测试数据加载中...' : '暂无有效季度数据'}</span>
      {/if}

      {#if quarterLimitTip}
        <span class="tip-error">{quarterLimitTip}</span>
      {/if}
    </div>

    <!-- 保留按钮（可选，即使点击也不影响自动渲染） -->
    <button class="btn-primary" on:click={handleFilter} disabled={isQueryDisabled || innerLoading}>
      {innerLoading ? '渲染中...' : '渲染图表'}
    </button>
  </div>

  <!-- 图表容器：彻底移除高度限制，仅做包裹 -->
  <div class="charts-container">
    <div class="charts-grid">
      {#each selectedQuarterItems as quarterKey (quarterKey)}
        <div
          class="chart-card"
          bind:this={chartContainers[quarterKey]}
          aria-label={`${quarterKey}货号图表`}
        >
          {#if innerLoading}
            <div class="loading-text">加载{quarterKey}数据...</div>
          {/if}
        </div>
      {/each}

      {#if selectedQuarterItems.length === 0 && !innerLoading && allQuarterOptions.length > 0}
        <div class="empty-tip">请选择至少一个季度</div>
      {/if}

      {#if allQuarterOptions.length === 0 && !innerLoading}
        <div class="empty-tip">{useTestData ? '测试数据已加载，但暂无可选季度' : '暂无任何季度数据可渲染'}</div>
      {/if}
    </div>
  </div>
</div>

<!-- 子组件：QuarterlyBarChart.svelte 仅替换 <style> 部分（脚本和模板不变） -->
<style>
  /* ========== 核心优化：彻底防压缩，强制容器撑开 ========== */
  .chart-page {
    width: 100%;
    min-height: 1px !important;
    height: auto !important;
    padding: 16px;
    box-sizing: border-box;
    overflow: visible !important;
    display: block !important;
    background: #fff;
    /* 关键：如果父容器是 flex，强制不被压缩 */
    flex-shrink: 0 !important;
  }

  /* 筛选栏：固定顶部，不影响容器高度 */
  .filter-bar {
    position: sticky;
    top: 0;
    z-index: 10;
    padding: 12px 16px;
    background: #f5f5f5;
    border-radius: 8px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.05);
    margin-bottom: 16px;
  }

  .filter-item {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    width: 100%;
  }

  .test-data-checkbox {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 14px;
    color: #1890ff;
    font-weight: 500;
    cursor: pointer;
    margin: 2px 4px;
  }

  .quarter-checkbox {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 14px;
    color: #666;
    cursor: pointer;
    margin: 2px 4px;
  }

  .no-data-tip {
    font-size: 14px;
    color: #999;
    margin-left: 8px;
  }

  .tip-error {
    font-size: 12px;
    color: #f5222d;
    margin-left: 8px;
    width: 100%;
  }

  .btn-primary {
    padding: 6px 16px;
    background: #1890ff;
    color: #fff;
    border: none;
    border-radius: 4px;
    font-size: 14px;
    cursor: pointer;
    transition: background 0.2s;
    margin-top: 8px;
  }

  .btn-primary:hover {
    background: #40a9ff;
  }

  .btn-primary:disabled {
    background: #ccc;
    cursor: not-allowed;
  }

  /* 图表容器：完全无高度限制，强制可见 */
  .charts-container {
    width: 100%;
    height: auto !important;
    overflow: visible !important;
    border: 1px solid #eee;
    border-radius: 8px;
    padding: 8px;
    box-sizing: border-box;
    flex-shrink: 0 !important; /* 防压缩 */
  }

  /* 图表网格：垂直排列，强制不压缩，高度自适应 */
  .charts-grid {
    display: flex;
    flex-direction: column;
    gap: 20px;
    width: 100%;
    height: auto !important;
    flex-shrink: 0 !important; /* 核心：防止被父 flex 容器压缩高度 */
  }

  /* 图表卡片：双重强制高度，确保每个图表占满空间 */
  .chart-card {
    width: 100%;
    /* 关键：min-height + height 双重强制，避免被压缩 */
    min-height: 450px !important;
    height: 450px !important;
    background: #fafafa;
    border-radius: 8px;
    box-shadow: 0 2px 12px rgba(0,0,0,0.08);
    padding: 10px;
    box-sizing: border-box;
    overflow: hidden;
    flex-shrink: 0 !important; /* 防压缩 */
  }

  :global(.echarts) {
    width: 100% !important;
    height: 100% !important;
  }

  .loading-text {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    color: #999;
  }

  .empty-tip {
    width: 100%;
    min-height: 450px !important;
    height: 450px !important;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    color: #999;
    flex-shrink: 0 !important;
  }

  /* 全局滚动条：保持页面滚动 */
  :global(html, body) {
    overflow-y: auto !important;
    margin: 0;
    padding: 0;
    height: auto !important;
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

  /* 响应式适配 */
  @media (max-width: 768px) {
    .chart-page {
      padding: 8px;
    }
    .chart-card {
      min-height: 400px !important;
      height: 400px !important;
    }
    .empty-tip {
      min-height: 400px !important;
      height: 400px !important;
    }
  }
</style>