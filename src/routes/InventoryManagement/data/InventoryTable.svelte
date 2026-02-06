<!-- InventoryTable.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import InventoryCheckbox from '../../../lib/allutils/Checkbox.svelte';
  import InventoryImage from '../Image/InventoryImage.svelte';
  import InventoryPagination from '../../../lib/allutils/PaginationComponent.svelte';
  import InventoryMoreImages from '../Image/InventoryMoreImages.svelte';
  // 1. 创建事件派发器，用于向父组件传递操作事件
  const dispatch = createEventDispatcher();

  // 2. 定义接收自父组件的 Props（核心：新增 selectedInventory 接收父组件选中项）
  export let paginatedInventoryList: any[] = [];
  export let loading: boolean = false;
  export let detailLoading: boolean = false;
  export let selectedIds: Set<number | string> = new Set();
  export let isAllSelected: boolean = false;
  export let currentPage: number = 1;
  export let totalPages: number = 1;
  export let itemsPerPage: number = 10;
  export let hidePaginationItemsPerPage: boolean = true;
  export let IMAGE_STATIC_BASE: string = '';
  export let showMessage: (msg: string, type: string) => void = () => {};
  export let updateInventoryApi: (id: any, data: any) => Promise<any> = async () => ({});
  export let onInventoryRefresh: () => Promise<void> = async () => {};
  // 新增：接收父组件的当前选中库存项（解决无法访问父组件状态的问题）
  export let selectedInventory: any | null = null;

  // ===== 新增：货号排序相关状态与逻辑 =====
  // 排序方向：'none'（无排序）、'asc'（升序）、'desc'（降序）
  let sortDirection: 'none' | 'asc' | 'desc' = 'none';

  // 反应式派生：排序后的库存列表（基于 paginatedInventoryList，不修改原 props 数据）
  $: sortedInventoryList = sortItemNo(paginatedInventoryList, sortDirection);

  // 货号排序核心方法：处理空值、字符串比较，返回排序后的新数组
  function sortItemNo(list: any[], direction: 'none' | 'asc' | 'desc'): any[] {
    // 无排序时直接返回原列表副本
    if (direction === 'none') return [...list];

    // 深拷贝原列表，避免修改原 props 数据
    const copyList = [...list];

    // 按货号排序（处理商品信息为空、货号为空的边界情况）
    copyList.sort((a, b) => {
      // 获取货号，无货号统一转为空字符串便于比较
      const itemNoA = a.商品信息?.货号 || '';
      const itemNoB = b.商品信息?.货号 || '';

      // 字符串本地化比较（兼容中英文、数字混合货号）
      const compareResult = itemNoA.localeCompare(itemNoB, undefined, {
        numeric: true, // 支持数字排序（如 "ITEM10" > "ITEM2"）
        sensitivity: 'base' // 忽略大小写、重音差异
      });

      // 升序/降序切换
      return direction === 'asc' ? compareResult : -compareResult;
    });

    return copyList;
  }

  // 切换货号排序方向（none → asc → desc → none 循环切换）
  function handleToggleItemNoSort() {
    if (sortDirection === 'none') {
      sortDirection = 'asc';
    } else if (sortDirection === 'asc') {
      sortDirection = 'desc';
    } else {
      sortDirection = 'none';
    }
  }
  // ==========================================

  // 3. 迁移原父组件的纯数据辅助方法（无状态修改，仅格式化数据）
  function getAddressString(item: any): string {
    const parts: string[] = [];
    if (item.位置信息?.楼层) parts.push(`${item.位置信息.楼层}楼`);
    if (item.位置信息?.架号) parts.push(`架${item.位置信息.架号}`);
    if (item.位置信息?.框号) parts.push(`框${item.位置信息.框号}`);
    if (item.位置信息?.包号) parts.push(`包${item.位置信息.包号}`);
    return parts.join(' - ') || '-';
  }

  function getCurrentStock(item: any): number {
    return item.库存数量 || 0;
  }

  function getTotalInQuantity(item: any): number {
    return item.累计入库数量 || 0;
  }

  // 注：累计出库相关方法保留（防止父组件调用），若确定无需使用可删除
  function getTotalOutQuantity(item: any): number {
    return item.累计出库数量 || 0;
  }

  // 4. 定义子组件内部事件处理（仅派发事件，不处理业务逻辑，交给父组件）
  /** 查看详情 - 派发事件给父组件 */
  function handleViewDetail(item: any) {
    dispatch('viewDetail', { item });
  }

  /** 打开编辑 - 派发事件给父组件 */
  function handleOpenEdit(item: any) {
    dispatch('openEdit', { item });
  }

  /** 打开删除 - 派发事件给父组件 */
  function handleOpenDelete(item: any) {
    dispatch('openDelete', { item });
  }

  /** 切换单条选择 - 派发事件给父组件 */
  function handleToggleSelectItem(item: any) {
    dispatch('toggleSelectItem', { item });
  }

  /** 切换全选 - 派发事件给父组件 */
  function handleToggleSelectAll() {
    dispatch('toggleSelectAll');
  }

  /** 分页切换 - 派发事件给父组件 */
  function handleGoToPage(page: number) {
    dispatch('goToPage', { page });
  }

  /** 切换每页显示数量 - 派发事件给父组件 */
  function handleChangeItemsPerPage(value: string) {
    dispatch('changeItemsPerPage', { value });
  }
</script>

<!-- 5. 修正详情按钮判断逻辑（移除 $ 前缀，使用 Props 传递的 selectedInventory） -->
{#if loading && paginatedInventoryList.length === 0}
  <div class="loading-state">加载中...</div>
{:else if paginatedInventoryList.length > 0}
  <div class="table-container">
    <table class="data-table">
      <thead>
        <tr>
          <th>
            <InventoryCheckbox
              checked={isAllSelected}
              disabled={paginatedInventoryList.length === 0}
              onChange={handleToggleSelectAll}
              isHeader={true}
            />
          </th>
          <th>库存ID</th>
          <!-- 新增：货号表头添加点击事件和排序指示 -->
          <th class="sortable-header" on:click={handleToggleItemNoSort}>
            货号
            <!-- 排序状态指示图标 -->
            {#if sortDirection === 'asc'}
              <span class="sort-indicator">↑</span>
            {:else if sortDirection === 'desc'}
              <span class="sort-indicator">↓</span>
            {:else}
              <span class="sort-indicator">↕</span>
            {/if}
          </th>
          <th class="image-header">图片</th>
          <th>备注</th>
          <!-- 【修改1】新增：规格表头（放在备注列右侧） -->
          <th>规格</th>
          <th>类型</th>
          <th>累计入库</th>
          <!-- 【修改2】删除：累计出库表头 -->
          <!-- <th>累计出库</th> -->
          <th>当前库存</th>
          <th>状态</th>
          <th>单价</th>
          <th>重量</th>
          <th>厂家</th>
          <th>材质</th>
          <th>颜色</th>
          <th>位置信息</th>
          <th class="actions-header">操作</th>
        </tr>
      </thead>
      <tbody>
        <!-- 修改：遍历排序后的列表 sortedInventoryList 而非原 paginatedInventoryList -->
        {#each sortedInventoryList as item (item.库存ID)}
          <tr>
            <td>
              <InventoryCheckbox
                checked={selectedIds.has(item.库存ID)}
                disabled={item.状态 === '已出库'}
                onChange={() => handleToggleSelectItem(item)}
                isHeader={false}
              />
            </td>
            <td>{item.库存ID}</td>
            <td>{item.商品信息?.货号 || '-'}</td>
            <td class="image-cell">
              <InventoryImage
                imagePath={item.特征信息?.图片路径}
                featureId={item.特征信息?.商品特征ID}
                relatedProductId={item.商品信息?.货号 || ''}
                inventoryId={item.库存ID}
                updateInventory={updateInventoryApi}
                showMessage={showMessage}
                onRefresh={onInventoryRefresh}
              />
              <InventoryMoreImages
                featureId={item.特征信息?.商品特征ID}
                productCode={item.商品信息?.货号 || ''}
                inventoryId={item.库存ID}
                {showMessage}
                onRefresh={onInventoryRefresh}
              />
            </td>
            <td class="remark-cell">{item.商品信息?.备注 || '-'}</td>
            <!-- 【修改3】新增：规格列数据（取自特征信息.规格） -->
            <td>{item.特征信息?.规格 || '-'}</td>
            <td>{item.商品信息?.类型 || '-'}</td>
            <td>{getTotalInQuantity(item)}</td>
            <!-- 【修改4】删除：累计出库列数据 -->
            <!-- <td>{getTotalOutQuantity(item)}</td> -->
            <td>{getCurrentStock(item)}</td>
            <td>
              <span class:status-normal={item.状态 === '正常'}
                    class:status-out={item.状态 === '已出库'}
                    class:status-error={item.状态 === '异常'}>
                {item.状态}
              </span>
            </td>
            <td>{item.特征信息?.单价 || '-'}</td>
            <td>{item.特征信息?.重量 || '-'}</td>
            <td>{item.厂家信息?.厂家 || '-'}</td>
            <td>{item.特征信息?.材质 || '-'}</td>
            <td>{item.特征信息?.颜色 || '-'}</td>
            <td>{getAddressString(item)}</td>
            <td class="actions">
              <button class="btn-info" on:click={() => handleViewDetail(item)}
                      disabled={detailLoading} title="查看详情">
                <!-- 核心修正：1. 移除 $ 前缀 2. 使用 Props 传递的 selectedInventory 3. 逻辑保持不变 -->
                {detailLoading && item.库存ID === selectedInventory?.库存ID ? '加载中...' : '详情'}
              </button>
              <button class="btn-edit" on:click={() => handleOpenEdit(item)} title="编辑">
                编辑
              </button>
              <button class="btn-delete" on:click={() => handleOpenDelete(item)} title="删除">
                删除
              </button>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <!-- 分页组件：保持原样，不做任何修改 -->
  <InventoryPagination
    {currentPage}
    {totalPages}
    {itemsPerPage}
    onGoToPage={handleGoToPage}
    onChangeItemsPerPage={handleChangeItemsPerPage}
    hideItemsPerPage={hidePaginationItemsPerPage}
  />
{:else}
  <div class="no-data">
    没有找到匹配的库存记录，请调整筛选条件
  </div>
{/if}

<style>
  .table-container {
    overflow-x: auto;
    border-radius: 12px;
    border: 1px solid #e4e7ed;
    min-height: 0;
    width: 100%;
    background: white;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
    margin-top: 8px;
    margin-bottom: 8px;
    padding-top: 4px;
    padding-bottom: 4px;
  }

  .data-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 12px;
    min-width: 1400px;
  }

  /* 数据大小相关样式：完全未改动，确保数据显示不变 */
  .data-table th {
    background: #f8f9fa;
    padding: 6px 6px;
    text-align: left;
    font-weight: 600;
    color: #2c3e50;
    border-bottom: 2px solid #e4e7ed;
    position: sticky;
    top: 0;
    z-index: 10;
    white-space: nowrap;
    font-size: 12px;
  }

  .data-table td {
    padding: 4px 6px;
    border-bottom: 1px solid #e4e7ed;
    color: #495057;
    font-size: 12px;
  }

  .data-table tr.last-row td {
    border-bottom: none;
  }

  .data-table tr:hover {
    background: #f8f9fa;
  }

  .image-header {
    width: 60px;
    text-align: center;
    padding: 6px 4px;
  }

  .image-cell {
    width: 60px;
    text-align: center;
    vertical-align: middle;
    padding: 4px 4px;
  }

  .remark-cell {
    max-width: 100px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: help;
  }

  .status-normal {
    color: #27ae60;
    font-weight: 500;
    padding: 2px 6px;
    background: rgba(39, 174, 96, 0.1);
    border-radius: 4px;
    font-size: 11px;
  }

  .status-out {
    color: #e74c3c;
    font-weight: 500;
    padding: 2px 6px;
    background: rgba(231, 76, 60, 0.1);
    border-radius: 4px;
    font-size: 11px;
  }

  .status-error {
    color: #f39c12;
    font-weight: 500;
    padding: 2px 6px;
    background: rgba(243, 156, 18, 0.1);
    border-radius: 4px;
    font-size: 11px;
  }

  .actions-header {
    width: 160px;
    text-align: center;
  }

  .actions {
    display: flex;
    gap: 6px;
    justify-content: center;
    flex-wrap: wrap;
  }

  .actions button {
    padding: 2px 8px;
    font-size: 12px;
    margin: 0;
    min-width: 50px;
  }

  .no-data {
    text-align: center;
    padding: 60px 20px;
    color: #7f8c8d;
    font-style: italic;
    font-size: 14px;
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    background: white;
    border-radius: 12px;
    border: 1px solid #e4e7ed;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  }

  .loading-state {
    text-align: center;
    padding: 60px 20px;
    color: #3498db;
    font-size: 14px;
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    background: white;
    border-radius: 12px;
    border: 1px solid #e4e7ed;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  }

  .btn-info, .btn-edit, .btn-delete {
    padding: 8px 16px;
    border: none;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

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

  /* 可选：调整表格与分页的间距 */
  .inventory-pagination {
    margin-top: 8px !important;
  }

  /* ===== 新增：排序相关样式 ===== */
  .sortable-header {
    cursor: pointer;
    user-select: none; /* 禁止选中文字 */
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .sort-indicator {
    font-size: 10px;
    color: #6c757d;
    transition: color 0.2s ease;
  }

  .sortable-header:hover .sort-indicator {
    color: #3498db;
  }
  /* ================================= */
</style>