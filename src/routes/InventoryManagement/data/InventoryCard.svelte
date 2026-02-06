<script lang="ts">
  // 定义Props，与列表组件完全对齐
  export let paginatedInventoryList: any[] = []
  export let loading: boolean = false
  export let detailLoading: boolean = false
  export let selectedIds: Set<number | string> = new Set()
  export let isAllSelected: boolean = false
  export let showMessage: (msg: string, type: string) => void = () => {}
  export let IMAGE_STATIC_BASE: string = ''
  export let selectedInventory: any | null = null
  // 分页相关Props
  export let currentPage: number = 1
  export let totalPages: number = 1
  export let itemsPerPage: number = 10
  export let hidePaginationItemsPerPage: boolean = true

  // 图片预览状态变量
  let isImagePreviewOpen = false
  let previewImageSrc = ''

  // 定义事件，与列表组件事件格式完全对齐
  import { createEventDispatcher } from 'svelte'
  import InventoryPagination from '../../../lib/allutils/PaginationComponent.svelte'

  const dispatch = createEventDispatcher<{
    toggleSelectItem: { item: any }
    toggleSelectAll: void
    viewDetail: { item: any }
    openEdit: { item: any }
    openDelete: { item: any }
    goToPage: { page: number }
    changeItemsPerPage: { value: string }
  }>()

  // ===== 新增：货号排序相关状态与逻辑 =====
  // 排序方向：'none'（无排序）、'asc'（升序）、'desc'（降序）
  let sortDirection: 'none' | 'asc' | 'desc' = 'none'

  // 反应式派生：排序后的库存列表（基于 paginatedInventoryList，不修改原 props 数据）
  $: sortedInventoryList = sortItemNo(paginatedInventoryList, sortDirection)

  // 货号排序核心方法：处理空值、字符串比较，返回排序后的新数组
  function sortItemNo(list: any[], direction: 'none' | 'asc' | 'desc'): any[] {
    // 无排序时直接返回原列表副本
    if (direction === 'none') return [...list]

    // 深拷贝原列表，避免修改原 props 数据
    const copyList = [...list]

    // 按货号排序（处理商品信息为空、货号为空的边界情况）
    copyList.sort((a, b) => {
      // 获取货号，无货号统一转为空字符串便于比较
      const itemNoA = a.商品信息?.货号 || ''
      const itemNoB = b.商品信息?.货号 || ''

      // 字符串本地化比较（兼容中英文、数字混合货号）
      const compareResult = itemNoA.localeCompare(itemNoB, undefined, {
        numeric: true, // 支持数字排序（如 "ITEM10" > "ITEM2"）
        sensitivity: 'base' // 忽略大小写、重音差异
      })

      // 升序/降序切换
      return direction === 'asc' ? compareResult : -compareResult
    })

    return copyList
  }

  // 切换货号排序方向（none → asc → desc → none 循环切换）
  function handleToggleItemNoSort() {
    if (sortDirection === 'none') {
      sortDirection = 'asc'
    } else if (sortDirection === 'asc') {
      sortDirection = 'desc'
    } else {
      sortDirection = 'none'
    }
  }
  // ==========================================

  // 事件处理函数（保持原有逻辑）
  function handleToggleSelectItem(item: any) {
    dispatch('toggleSelectItem', { item })
  }
  function handleToggleAll() {
    dispatch('toggleSelectAll')
  }
  function handleViewDetail(item: any) {
    dispatch('viewDetail', { item })
  }
  function handleOpenEdit(item: any) {
    dispatch('openEdit', { item })
  }
  function handleOpenDelete(item: any) {
    dispatch('openDelete', { item })
  }
  function handleGoToPage(page: number) {
    dispatch('goToPage', { page })
  }
  function handleChangeItemsPerPage(value: string) {
    dispatch('changeItemsPerPage', { value })
  }

  // 拼接商品图片完整路径
  function getProductImageUrl(imagePath: string | undefined): string {
    if (!imagePath || imagePath.trim() === '' || imagePath.startsWith('data:image/svg+xml')) {
      return 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" fill="%23cccccc" viewBox="0 0 16 16"><path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5z"/><path d="M2.5 12a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5z"/><path d="M10.586 5.672a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708l-3 3a.5.5 0 0 1-.708-.708L13.293 9l-2.707-2.708a.5.5 0 0 1 0-.708z"/><path d="M6.586 5.672a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708l-3 3a.5.5 0 0 1-.708-.708L9.293 9l-2.707-2.708a.5.5 0 0 1 0-.708z"/></svg>'
    }
    return `${IMAGE_STATIC_BASE}/${imagePath.replace(/^\/+/, '')}`
  }

  // 图片预览相关函数
  /** 打开图片预览 */
  function openImagePreview(imageSrc: string) {
    previewImageSrc = imageSrc
    isImagePreviewOpen = true
    // 禁止页面滚动
    document.body.style.overflow = 'hidden'
  }

  /** 关闭图片预览 */
  function closeImagePreview() {
    isImagePreviewOpen = false
    previewImageSrc = ''
    // 恢复页面滚动
    document.body.style.overflow = 'auto'
  }

  // 监听ESC键关闭预览
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isImagePreviewOpen) {
      closeImagePreview()
    }
  })
</script>

<!-- 图片预览弹窗（全局遮罩） -->
{#if isImagePreviewOpen}
  <div class="image-preview-overlay" on:click={closeImagePreview}>
    <div class="image-preview-content" on:click|stopPropagation>
      <button class="image-preview-close" on:click={closeImagePreview}>×</button>
      <img src={previewImageSrc} alt="图片预览" class="preview-image" />
    </div>
  </div>
{/if}

<div class="inventory-card-container">
  <!-- 新增：全选 + 排序功能栏（保持布局协调） -->
  <div class="card-header-bar">
    <div class="card-select-all">
      <input
        type="checkbox"
        id="cardSelectAll"
        bind:checked={isAllSelected}
        on:change={handleToggleAll}
        disabled={loading || paginatedInventoryList.length === 0}
      />
      <label for="cardSelectAll">全选本页</label>
    </div>

    <!-- 新增：货号排序切换按钮 -->
    <div class="card-sort-control">
      <button
        class="sort-btn"
        on:click={handleToggleItemNoSort}
        disabled={loading || paginatedInventoryList.length === 0}
        title="切换货号排序方式（无排序→升序→降序循环）"
      >
        货号排序
        <span class="sort-status">
          {#if sortDirection === 'asc'}
            （升序 ↑）
          {:else if sortDirection === 'desc'}
            （降序 ↓）
          {:else}
            （默认 ↕）
          {/if}
        </span>
      </button>
    </div>
  </div>

  <!-- 卡片列表 -->
  <div class="inventory-card-grid">
    {#if loading && paginatedInventoryList.length === 0}
      <div class="loading-state">加载中...</div>
    {:else if paginatedInventoryList.length > 0}
      <!-- 修改：遍历排序后的列表 sortedInventoryList 而非原 paginatedInventoryList -->
      {#each sortedInventoryList as item (item.库存ID)}
        <div class="inventory-card" class:card-loading={detailLoading && selectedIds.has(item.库存ID)}>
          <!-- 选中复选框 -->
          <div class="card-select-checkbox">
            <input
              type="checkbox"
              id={`card-${item.库存ID}`}
              checked={selectedIds.has(item.库存ID)}
              on:change={() => handleToggleSelectItem(item)}
              disabled={loading}
            />
            <label for={`card-${item.库存ID}`}></label>
          </div>

          <!-- 商品图片（点击预览 + 完整展示） -->
          <div class="card-image" style:cursor="pointer" on:click={() => openImagePreview(getProductImageUrl(item.特征信息?.图片路径))}>
            <img
              src={getProductImageUrl(item.特征信息?.图片路径)}
              alt={`货号：${item.商品信息?.货号 || '未知商品'} 库存ID：${item.库存ID}`}
              loading="lazy"
            />
          </div>

          <!-- 商品信息（保留库存ID及完整元信息） -->
          <div class="card-content">
            <h3 class="card-title">{item.商品信息?.货号 || '无货号'}</h3>
            <div class="card-meta">
              <div class="meta-item">
                <span class="meta-label">库存ID：</span>
                <span class="meta-value">{item.库存ID || '未知'}</span>
              </div>
              <!-- 【修改1】删除：类型字段 -->
              <!-- <div class="meta-item">
                <span class="meta-label">类型：</span>
                <span class="meta-value">{item.商品信息?.类型 || '未知'}</span>
              </div> -->
              <!-- 【修改2】新增：规格字段（替换原类型字段，数据取自特征信息.规格） -->
              <div class="meta-item">
                <span class="meta-label">规格：</span>
                <span class="meta-value">{item.特征信息?.规格 || '未知'}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">厂家：</span>
                <span class="meta-value">{item.厂家信息?.厂家 || '未知'}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">位置：</span>
                <span class="meta-value">{item.位置信息?.楼层}楼-{item.位置信息?.架号}-{item.位置信息?.框号}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">状态：</span>
                <span class="meta-value" class:status-normal={item.状态 === '正常'} class:status-out={item.状态 === '已出库'}>
                  {item.状态 || '未知'}
                </span>
              </div>
              <div class="meta-item">
                <span class="meta-label">库存数量：</span>
                <span class="meta-value">{item.库存数量 || 0}</span>
              </div>
            </div>
          </div>

          <!-- 操作按钮（保持原有逻辑不变） -->
          <div class="card-actions">
            <button
              class="btn-info card-btn"
              on:click={() => handleViewDetail(item)}
              disabled={detailLoading}
              title="查看详情"
            >
              {detailLoading && item.库存ID === selectedInventory?.库存ID ? '加载中...' : '详情'}
            </button>
            <button
              class="btn-edit card-btn"
              on:click={() => handleOpenEdit(item)}
              disabled={loading}
              title="编辑"
            >
              编辑
            </button>
            <button
              class="btn-delete card-btn"
              on:click={() => handleOpenDelete(item)}
              disabled={loading}
              title="删除"
            >
              删除
            </button>
          </div>
        </div>
      {/each}
    {:else}
      <div class="no-data">
        没有找到匹配的库存记录，请调整筛选条件
      </div>
    {/if}
  </div>

  <!-- 分页组件 -->
  {#if !loading && paginatedInventoryList.length > 0}
    <InventoryPagination
      {currentPage}
      {totalPages}
      {itemsPerPage}
      onGoToPage={handleGoToPage}
      onChangeItemsPerPage={handleChangeItemsPerPage}
      hideItemsPerPage={hidePaginationItemsPerPage}
    />
  {/if}
</div>

<style>
  /* CSS变量：统一管理卡片内部尺寸（无需控制列数，列数固定为5） */
  :root {
    --card-gap: 12px; /* 卡片之间的间距 */
    --card-image-height: 180px; /* 卡片图片高度 */
    --card-content-padding: 8px; /* 卡片内容内边距 */
    --card-title-font-size: 14px; /* 卡片标题字体大小 */
    --card-max-width: none; /* 卡片最大宽度（自适应页面） */
  }

  .inventory-card-container {
    background: #ffffff;
    border-radius: 12px;
    border: 1px solid #e4e7ed;
    padding: 16px;
    flex: 1;
    overflow-y: auto;
    margin-bottom: 15px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
    /* 限制容器最大宽度，避免卡片过宽 */
    max-width: 100vw;
    overflow-x: hidden;
  }

  /* 新增：表头栏（全选 + 排序）布局 */
  .card-header-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #f0f0f0;
  }

  .card-select-all {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: none;
  }

  .card-select-all input {
    width: 16px;
    height: 16px;
    cursor: pointer;
  }

  .card-select-all label {
    font-size: 13px;
    color: #495057;
    cursor: pointer;
    margin: 0;
  }

  /* 新增：排序按钮样式 */
  .card-sort-control {
    display: flex;
    align-items: center;
  }

  .sort-btn {
    padding: 6px 12px;
    font-size: 12px;
    color: #495057;
    background: #f8f9fa;
    border: 1px solid #e4e7ed;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .sort-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    background: #f0f0f0;
  }

  .sort-btn:hover:not(:disabled) {
    background: #e9ecef;
    border-color: #adb5bd;
    color: #2c3e50;
  }

  .sort-status {
    font-size: 11px;
    color: #6c757d;
  }

  /* 核心1：一行固定5个卡片 - 采用repeat(5, 1fr)布局，始终平分5列 */
  .inventory-card-grid {
    display: grid;
    /* 关键修改：repeat(5, 1fr) - 固定5列，每列宽度均等（1fr），随页面缩放自适应 */
    grid-template-columns: repeat(5, 1fr);
    gap: var(--card-gap); /* 卡片间距（可通过CSS变量调整） */
    /* 确保网格占满可用宽度，卡片均匀分布 */
    width: 100%;
  }

  .inventory-card {
    background: #f8f9fa;
    border-radius: 10px;
    border: 1px solid #e0e0e0;
    overflow: hidden;
    position: relative;
    transition: all 0.3s ease;
    /* 卡片自适应列宽，不超出列容器 */
    width: 100%;
    height: 100%;
    min-height: 320px; /* 最小高度，避免卡片过矮 */
  }

  .inventory-card:hover {
    transform: translateY(-4px);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.08);
    border-color: #3498db;
  }

  .card-loading {
    opacity: 0.7;
    pointer-events: none;
  }

  .card-select-checkbox {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 10;
  }

  .card-select-checkbox input {
    width: 14px;
    height: 14px;
    cursor: pointer;
    opacity: 0;
    position: absolute;
  }

  .card-select-checkbox label {
    display: block;
    width: 14px;
    height: 14px;
    background: #ffffff;
    border: 2px solid #bdc3c7;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .card-select-checkbox input:checked + label {
    background: #3498db;
    border-color: #3498db;
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='8' fill='white'><path d='M1.5 4.5l2 2 4-4'/></svg>");
    background-repeat: no-repeat;
    background-position: center;
  }

  /* 核心2：图片容器 - 高度固定，宽度自适应卡片，完整展示图片 */
  .card-image {
    width: 100%;
    height: var(--card-image-height); /* 图片高度（可通过CSS变量调整） */
    background: #f0f0f0;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    transition: all 0.3s ease;
  }

  .card-image:hover {
    opacity: 0.95; /* 点击反馈，提升体验 */
  }

  .card-image img {
    width: 100%;
    height: 100%;
    object-fit: contain; /* 完整展示图片，不裁剪 */
    transition: all 0.3s ease;
  }

  .inventory-card:hover .card-image img {
    transform: scale(1.05); /* 保留hover缩放 */
  }

  /* 核心3：卡片内容 - 自适应卡片宽度，避免溢出 */
  .card-content {
    padding: var(--card-content-padding); /* 内边距（可通过CSS变量调整） */
  }

  .card-title {
    font-size: var(--card-title-font-size); /* 标题字体大小（可通过CSS变量调整） */
    font-weight: 600;
    color: #2c3e50;
    margin-bottom: 8px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    /* 自适应卡片宽度，不超出 */
    width: 100%;
  }

  .card-meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .meta-item {
    display: flex;
    font-size: 12px;
    color: #555;
    /* 自适应卡片宽度，不超出 */
    width: 100%;
  }

  .meta-label {
    font-weight: 500;
    color: #7f8c8d;
    width: 60px;
    flex-shrink: 0;
  }

  .meta-value {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .status-normal {
    color: #27ae60;
  }

  .status-out {
    color: #e74c3c;
  }

  .card-actions {
    display: flex;
    padding: 0 var(--card-content-padding) var(--card-content-padding);
    gap: 8px;
    /* 自适应卡片宽度，按钮平分空间 */
    width: 100%;
  }

  .card-btn {
    flex: 1;
    padding: 6px 0;
    font-size: 12px;
    gap: 0;
    border: none;
    border-radius: 8px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  /* 按钮样式 */
  .btn-info {
    background: linear-gradient(135deg, #3498db, #2980b9);
    color: white;
  }

  .btn-edit {
    background: linear-gradient(135deg, #f39c12, #e67e22);
    color: white;
  }

  .btn-delete {
    background: linear-gradient(135deg, #e74c3c, #c0392b);
    color: white;
  }

  .btn-info:disabled, .btn-edit:disabled, .btn-delete:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  /* 加载/无数据样式 - 占满5列宽度 */
  .loading-state, .no-data {
    grid-column: 1 / -1; /* 跨所有列（5列），居中显示 */
    text-align: center;
    padding: 60px 20px;
    color: #7f8c8d;
    font-style: italic;
    font-size: 14px;
    background: white;
    border-radius: 12px;
    border: 1px solid #e4e7ed;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  }

  .loading-state {
    color: #3498db;
    font-style: normal;
  }

  /* 核心4：图片预览弹窗样式 */
  .image-preview-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.85);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    padding: 20px;
    transition: opacity 0.3s ease;
  }

  .image-preview-content {
    position: relative;
    max-width: 90vw;
    max-height: 90vh;
    border-radius: 10px;
    overflow: hidden;
  }

  .image-preview-close {
    position: absolute;
    top: 15px;
    right: 15px;
    background: rgba(255, 255, 255, 0.2);
    color: white;
    border: none;
    border-radius: 50%;
    width: 36px;
    height: 36px;
    font-size: 20px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.3s ease;
    z-index: 10;
  }

  .image-preview-close:hover {
    background: rgba(255, 255, 255, 0.4);
  }

  .preview-image {
    width: 100%;
    height: 100%;
    object-fit: contain;
    max-height: 90vh;
  }

  /* 响应式适配：小屏幕下调整列数（避免卡片挤在一起），大屏始终保持5列 */
  /* 平板（≤1200px）：调整为3列 */
  @media (max-width: 1200px) {
    .inventory-card-grid {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  /* 手机（≤768px）：调整为2列 */
  @media (max-width: 768px) {
    .inventory-card-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    :root {
      --card-image-height: 140px; /* 减小图片高度，适配小屏幕 */
    }

    /* 响应式：排序按钮换行显示 */
    .card-header-bar {
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
    }
  }

  /* 小手机（≤480px）：调整为1列 */
  @media (max-width: 480px) {
    .inventory-card-grid {
      grid-template-columns: repeat(1, 1fr);
    }

    :root {
      --card-image-height: 120px; /* 进一步减小图片高度 */
      --card-title-font-size: 12px;
    }

    .card-actions {
      flex-direction: column;
    }
  }
</style>