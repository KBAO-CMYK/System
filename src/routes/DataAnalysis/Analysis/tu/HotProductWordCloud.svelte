<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import * as echarts from 'echarts';
  import 'echarts-wordcloud';

  // 接收父组件传递的Props（与柱状图组件对齐）
  export let loading: boolean;
  export let showMessage: (text: string, type?: 'info' | 'success' | 'error' | 'warning') => void;
  export let debounce: <T extends (...args: any[]) => any>(
    func: T,
    wait: number
  ) => (...args: Parameters<T>) => void;
  export let productTypes: string[] = [];
  export let floors: number[] = [];

  // ========== 核心状态：与柱状图组件对齐的季度选择逻辑 ==========
  // 可选季度列表
  const quarters = [
    { label: '第一季度', value: 'Q1' },
    { label: '第二季度', value: 'Q2' },
    { label: '第三季度', value: 'Q3' },
    { label: '第四季度', value: 'Q4' }
  ];
  // 选中的季度（默认选中前两个季度）
  let selectedQuarters: string[] = ['Q1', 'Q2'];
  // 词云图实例列表（每个季度对应一个实例，方便销毁）
  let wordCloudInstances: Record<string, echarts.ECharts> = {};
  // 调整大小监听函数（用于自适应）
  let resizeHandler: () => void;

  // ========== 测试数据：按季度划分的热销商品词云数据 ==========
  const mockWordCloudData = {
    Q1: [
      { name: '短袖T恤', value: 95 },
      { name: '休闲裤', value: 88 },
      { name: '帆布鞋', value: 76 },
      { name: '棒球帽', value: 70 },
      { name: '运动袜', value: 65 },
      { name: '防晒衣', value: 60 },
      { name: '冰丝袖套', value: 55 },
      { name: '速干短裤', value: 50 }
    ],
    Q2: [
      { name: '连衣裙', value: 98 },
      { name: '凉鞋', value: 90 },
      { name: '遮阳伞', value: 85 },
      { name: '防晒霜', value: 80 },
      { name: '半身裙', value: 75 },
      { name: '草帽', value: 70 },
      { name: '冰丝连衣裙', value: 68 },
      { name: '凉拖', value: 62 }
    ],
    Q3: [
      { name: '卫衣', value: 92 },
      { name: '牛仔裤', value: 86 },
      { name: '板鞋', value: 80 },
      { name: '针织衫', value: 78 },
      { name: '风衣', value: 72 },
      { name: '围巾', value: 68 },
      { name: '工装裤', value: 65 },
      { name: '马丁靴', value: 60 }
    ],
    Q4: [
      { name: '羽绒服', value: 99 },
      { name: '雪地靴', value: 95 },
      { name: '保暖内衣', value: 90 },
      { name: '毛线帽', value: 88 },
      { name: '手套', value: 85 },
      { name: '加绒裤', value: 80 },
      { name: '棉服', value: 78 },
      { name: '暖宝宝', value: 75 }
    ]
  };

  // ========== 季度选择变更处理 ==========
  const handleQuarterChange = debounce((newSelected: string[]) => {
    selectedQuarters = newSelected;
    // 重新渲染词云图
    renderWordClouds();
    showMessage(`已选择${newSelected.length}个季度，词云图已更新`, 'info');
  }, 300);

  // ========== 词云图初始化/更新逻辑 ==========
  const renderWordClouds = () => {
    // 先销毁已存在的词云图实例（避免内存泄漏）
    Object.keys(wordCloudInstances).forEach(quarter => {
      if (wordCloudInstances[quarter]) {
        wordCloudInstances[quarter].dispose();
        delete wordCloudInstances[quarter];
      }
    });

    // 为每个选中的季度渲染词云图
    selectedQuarters.forEach(quarter => {
      const container = document.getElementById(`wordcloud-${quarter}`);
      if (!container) return;

      // 初始化ECharts实例
      const chart = echarts.init(container);
      wordCloudInstances[quarter] = chart;

      // 词云图配置（按季度适配样式）
      const quarterColorMaps = {
        Q1: ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de'],
        Q2: ['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7'],
        Q3: ['#dDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'],
        Q4: ['#8B4513', '#A0522D', '#CD853F', '#D2691E', '#DEB887']
      };

      const option = {
        title: {
          text: `${quarters.find(q => q.value === quarter)?.label} 热销商品`,
          left: 'center',
          textStyle: {
            fontSize: 16,
            fontWeight: 'bold',
            color: '#333'
          }
        },
        tooltip: {
          trigger: 'item',
          formatter: '{b}：热度 {c}'
        },
        series: [
          {
            type: 'wordCloud',
            gridSize: 15,
            sizeRange: [14, 60],
            rotationRange: [-45, 45],
            shape: 'circle',
            width: '100%',
            height: '100%',
            textStyle: {
              fontFamily: 'Microsoft YaHei',
              fontWeight: 'bold',
              color: () => {
                const colors = quarterColorMaps[quarter as keyof typeof quarterColorMaps];
                return colors[Math.floor(Math.random() * colors.length)];
              }
            },
            emphasis: {
              textStyle: {
                shadowBlur: 10,
                shadowColor: '#333'
              }
            },
            data: mockWordCloudData[quarter as keyof typeof mockWordCloudData]
          }
        ]
      };

      // 设置配置项
      chart.setOption(option);
      // 监听窗口大小变化
      chart.resize();
    });
  };

  // ========== 生命周期：初始化/销毁 ==========
  onMount(() => {
    // 初始化词云图
    if (!loading) renderWordClouds();

    // 窗口resize自适应
    resizeHandler = () => {
      Object.values(wordCloudInstances).forEach(chart => chart.resize());
    };
    window.addEventListener('resize', resizeHandler);
  });

  onDestroy(() => {
    // 清理resize监听
    window.removeEventListener('resize', resizeHandler);
    // 销毁所有词云图实例
    Object.values(wordCloudInstances).forEach(chart => chart.dispose());
    wordCloudInstances = {};
  });

  // 监听loading状态变化（加载完成后渲染）
  $: if (!loading && selectedQuarters.length > 0) {
    renderWordClouds();
  }
</script>

<!-- 词云图组件主体：与柱状图组件对齐的布局 -->
<div class="wordcloud-container">
  <!-- 季度选择区域（与柱状图组件样式对齐） -->
  <div class="quarter-selector">
    <label class="selector-label">选择季度：</label>
    {#each quarters as quarter}
      <label class="quarter-checkbox">
        <input
          type="checkbox"
          value={quarter.value}
          checked={selectedQuarters.includes(quarter.value)}
          on:change={(e) => {
            const isChecked = e.target.checked;
            const newSelected = isChecked
              ? [...selectedQuarters, quarter.value]
              : selectedQuarters.filter(q => q !== quarter.value);
            handleQuarterChange(newSelected);
          }}
          disabled={loading}
        />
        {quarter.label}
      </label>
    {/each}
  </div>

  <!-- 加载状态提示 -->
  {#if loading}
    <div class="loading">加载词云图数据中...</div>
  {:else if selectedQuarters.length === 0}
    <div class="empty-tip">请至少选择一个季度查看热销商品词云图</div>
  {:else}
    <!-- 多季度词云图展示：每个季度一张 -->
    <div class="wordcloud-grid">
      {#each selectedQuarters as quarter}
        <div
          id={`wordcloud-${quarter}`}
          class="wordcloud-item"
          key={quarter}
        ></div>
      {/each}
    </div>
  {/if}
</div>

<style>
  /* 容器基础样式：与柱状图组件对齐 */
  .wordcloud-container {
    width: 100%;
    height: auto !important;
    padding: 16px;
    box-sizing: border-box;
  }

  /* 季度选择器样式 */
  .quarter-selector {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 16px;
    margin-bottom: 20px;
    padding: 12px;
    background: #f8f9fa;
    border-radius: 6px;
  }

  .selector-label {
    font-size: 14px;
    color: #333;
    font-weight: 500;
  }

  .quarter-checkbox {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    color: #666;
    cursor: pointer;
  }

  .quarter-checkbox input {
    width: 16px;
    height: 16px;
    cursor: pointer;
  }

  /* 加载/空状态提示 */
  .loading, .empty-tip {
    font-size: 14px;
    color: #666;
    text-align: center;
    padding: 40px 0;
  }

  /* 多词云图网格布局 */
  .wordcloud-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
    gap: 20px;
    width: 100%;
  }

  /* 单个词云图容器：固定高度，保证渲染 */
  .wordcloud-item {
    width: 100%;
    height: 500px;
    border-radius: 8px;
    background: #f8f8f8;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  }

  /* 响应式适配：移动端调整布局和高度 */
  @media (max-width: 768px) {
    .wordcloud-grid {
      grid-template-columns: 1fr;
    }
    .wordcloud-item {
      height: 400px;
    }
    .quarter-selector {
      gap: 12px;
      padding: 8px;
    }
  }

  /* 禁用状态样式 */
  .quarter-checkbox input:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>