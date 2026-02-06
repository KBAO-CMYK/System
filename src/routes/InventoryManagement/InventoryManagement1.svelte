<script lang="ts">
  // 导入拆分后的筛选组件
  import InventoryFilter from './Search/InventoryFilter.svelte';
  // 导入文件筛选子组件
  import ImportFileFilter from './Search/ImportFileFilter.svelte';
  // 原有导入（仅保留非操作类组件）
  import { api } from '../../lib/api'
  import { onMount } from 'svelte'
  import InventoryDetailModal from './SingleOperations/InventoryDetailModal.svelte';
  import InventoryImage from './Image/InventoryImage.svelte'
  import RefreshDataButton from './../../lib/allutils/RefreshData.svelte'
  import ClearAllSelectedButton from './../../lib/allutils/ClearSelection.svelte'
  import InventoryTable from '../InventoryManagement/data/CheckTable.svelte'
  import InventoryCard from './data/InventoryCard.svelte'
  // 导入「导出选中」子组件
  import ExportSelectedInventory from './BatchOperations/ExportSelectedInventory.svelte';

  // 定义选项卡类型
  type FilterTabType = 'condition' | 'import';
  // 定义当前激活的选项卡
  let activeFilterTab: FilterTabType = 'condition';
  // 保存条件筛选的原始结果
  let conditionFilteredList: any[] = [];

  const BACKEND_IP = '192.168.110.40'
  const BACKEND_PORT = '5000'
  const IMAGE_STATIC_BASE = `http://${BACKEND_IP}:${BACKEND_PORT}/`

  export let productTypes: any[] = []
  export let floors: any[] = []
  export let loading: boolean = false
  export let exportLoading: boolean = false
  export let detailLoading: boolean = false
  export let showMessage: (msg: string, type: string) => void = () => {}
  export let debounce: (func: Function, wait: number) => Function = (func, wait) => func
  export let loadProductTypes: () => void = () => {}
  export let loadFloors: () => void = () => {}

  interface InventoryFilter {
    货号: string;
    类型: string;
    楼层: string;
    架号: string;
    框号: string;
    包号: string;
    厂家: string;
    材质: string;
    颜色: string;
  }
  let inventoryFilter: InventoryFilter = {
    货号: '',
    类型: '',
    楼层: '',
    架号: '',
    框号: '',
    包号: '',
    厂家: '',
    材质: '',
    颜色: ''
  }

  let inventoryList: any[] = []
  let filteredInventoryList: any[] = []
  let paginatedInventoryList: any[] = []

  let currentPage: number = 1
  let itemsPerPage: number = 10
  let totalPages: number = 1
  const pageSizeOptions = [10, 20, 50, 100]

  let showInventoryDetailModal: boolean = false
  let selectedInventory: any | null = null
  let inventoryOperations: any[] = [] // 补充定义，避免未定义错误
  let importSearchLoading: boolean = false;
  let importSearchData: {
      inventory_ids: (string | number)[];
      product_codes: string[];
  } = {
      inventory_ids: [],
      product_codes: []
  };
  let isImportSearchActive: boolean = false;

  type ViewMode = 'list' | 'card';
  let viewMode: ViewMode = 'list';

  // 响应式派生：选中项列表
  $: selectedItems = ((): any[] => {
    const filtered = inventoryList.filter(item => selectedIds.has(item.库存ID));
    const uniqueMap = new Map();
    filtered.forEach(item => {
      if (!uniqueMap.has(item.库存ID)) {
        uniqueMap.set(item.库存ID, item);
      }
    });
    return Array.from(uniqueMap.values());
  })();

  $: isAllSelected =
    paginatedInventoryList.length > 0 &&
    selectedIds.size > 0 &&
    paginatedInventoryList.every(item => selectedIds.has(item.库存ID));

  $: filteredCount = filteredInventoryList.length;
  $: totalSelected = selectedIds.size;
  $: currentPageSelected = ((): number => {
    const currentPageIds = new Set(paginatedInventoryList.map(item => item.库存ID));
    return Array.from(selectedIds).filter(id => currentPageIds.has(id)).length;
  })();

  // 选项卡切换逻辑
  $: if (activeFilterTab === 'condition') {
    filteredInventoryList = conditionFilteredList;
    updatePagination();
  }

  const debouncedApplyInventoryFilter: Function = debounce(applyInventoryFilter, 300)

  function toggleViewMode() {
    viewMode = viewMode === 'list' ? 'card' : 'list';
    currentPage = 1;
    updatePagination();
    showMessage(`已切换为${viewMode === 'list' ? '列表' : '卡片'}展示模式`, 'success');
  }

  async function loadInventoryList(): Promise<void> {
    loading = true
    try {
      const result = await api.getAllInventory()
      if (result && result.data) {
        inventoryList = deduplicateInventoryList(result.data);
        applyInventoryFilter()
        showMessage('库存数据加载成功', 'success')
      } else {
        throw new Error('返回数据格式不正确')
      }
    } catch (error) {
      console.error('加载库存列表失败:', error)
      showMessage('加载库存列表失败: ' + (error as Error).message, 'error')
      inventoryList = []
      applyInventoryFilter()
    } finally {
      loading = false
    }
  }

  function deduplicateInventoryList(list: any[]): any[] {
    const uniqueMap = new Map();
    list.forEach(item => {
      if (!uniqueMap.has(item.库存ID)) {
        uniqueMap.set(item.库存ID, item);
      }
    });
    return Array.from(uniqueMap.values());
  }

  // 导入成功处理逻辑
  function handleImportSuccess(parsedData: {
    inventory_ids: (string | number)[];
    product_codes: string[];
    filteredInventory: any[];
  }) {
    importSearchData = {
      inventory_ids: parsedData.inventory_ids,
      product_codes: parsedData.product_codes
    };
    filteredInventoryList = deduplicateInventoryList(parsedData.filteredInventory);
    activeFilterTab = 'import';
    currentPage = 1;
    handleClearAllSelected();
    updatePagination();
    showMessage('文件解析筛选成功，共获取' + filteredInventoryList.length + '条数据', 'success');
  }

  // 条件筛选方法
  function applyInventoryFilter(): void {
    const filter = inventoryFilter
    const list = inventoryList

    const hasActiveFilter = Object.values(filter).some(value => value !== '')
    let tempFilteredList = [];

    if (!hasActiveFilter) {
      tempFilteredList = list
    } else {
      tempFilteredList = list.filter(item => {
        if (filter.货号 &&
            !item.商品信息?.货号?.toLowerCase().includes(filter.货号.toLowerCase())) {
          return false
        }
        if (filter.类型 && item.商品信息?.类型 !== filter.类型) {
          return false
        }
        if (filter.楼层 && item.位置信息?.楼层 !== parseInt(filter.楼层)) {
          return false
        }
        if (filter.架号 && item.位置信息?.架号 !== filter.架号) {
          return false
        }
        if (filter.框号 && item.位置信息?.框号 !== filter.框号) {
          return false
        }
        if (filter.包号 && item.位置信息?.包号 !== filter.包号) {
          return false
        }
        if (filter.厂家 &&
            !item.厂家信息?.厂家?.toLowerCase().includes(filter.厂家.toLowerCase())) {
          return false
        }
        if (filter.材质 &&
            !item.特征信息?.材质?.toLowerCase().includes(filter.材质.toLowerCase())) {
          return false
        }
        if (filter.颜色 &&
            !item.特征信息?.颜色?.toLowerCase().includes(filter.颜色.toLowerCase())) {
          return false
        }
        return true
      })
    }

    // 去重并保存到条件筛选结果缓存
    tempFilteredList = deduplicateInventoryList(tempFilteredList);
    conditionFilteredList = tempFilteredList;
    // 同步到当前筛选结果（仅当当前选项卡是条件筛选时）
    if (activeFilterTab === 'condition') {
      filteredInventoryList = tempFilteredList;
    }
    updatePagination()
  }

  function updatePagination(): void {
    totalPages = Math.ceil(filteredInventoryList.length / itemsPerPage) || 1
    currentPage = Math.min(currentPage, totalPages)
    currentPage = Math.max(1, currentPage)

    const startIndex = (currentPage - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    paginatedInventoryList = filteredInventoryList.slice(startIndex, endIndex)
  }

  function handleGoToPage(page: number): void {
    currentPage = page
    updatePagination()
  }

  function handleChangeItemsPerPage(value: string): void {
    itemsPerPage = parseInt(value)
    currentPage = 1
    updatePagination()
  }

  function clearInventoryFilter(): void {
    inventoryFilter = {
      货号: '',
      类型: '',
      楼层: '',
      架号: '',
      框号: '',
      包号: '',
      厂家: '',
      材质: '',
      颜色: ''
    }
    applyInventoryFilter()
  }

  async function exportInventoryCSV(): Promise<void> {
    if (filteredInventoryList.length === 0) {
      showMessage('没有数据可导出', 'warning')
      return
    }

    loading = true
    try {
      await api.exportInventoryCSV()
      showMessage('导出成功', 'success')
    } catch (error) {
      console.error('导出CSV失败:', error)
      showMessage('导出失败: ' + (error as Error).message, 'error')
    } finally {
      loading = false
    }
  }

  async function viewInventoryDetail(item: any): Promise<void> {
    if (detailLoading) return

    detailLoading = true
    selectedInventory = item
    try {
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('加载超时')), 10000)
      )

      const result = await Promise.race([
        api.getInventoryDetail(item.库存ID),
        timeoutPromise
      ])

      if (result.status === 'success' && result.data && result.data.operations) {
        inventoryOperations = result.data.operations || []
        showInventoryDetailModal = true
      } else {
        throw new Error('数据格式错误')
      }
    } catch (error) {
      console.error('加载操作记录失败:', error)
      inventoryOperations = []
      showInventoryDetailModal = true
      if ((error as Error).message === '加载超时') {
        showMessage('详情加载超时，请重试', 'warning')
      } else {
        showMessage('加载操作记录失败', 'error')
      }
    } finally {
      detailLoading = false
    }
  }

  function closeInventoryDetailModal(): void {
    showInventoryDetailModal = false
    selectedInventory = null
    inventoryOperations = []
  }

  let selectedIds: Set<number | string> = new Set();

  function toggleSelectItem(item: any): void {
    const itemId = item.库存ID;
    if (selectedIds.has(itemId)) {
      selectedIds.delete(itemId);
    } else {
      selectedIds.add(itemId);
    }
    selectedIds = new Set(selectedIds);
  }

  function toggleSelectAll(): void {
    if (isAllSelected) {
      const currentPageIds = new Set(paginatedInventoryList.map(item => item.库存ID));
      currentPageIds.forEach(id => selectedIds.delete(id));
    } else {
      const currentPageIds = new Set(paginatedInventoryList.map(item => item.库存ID));
      currentPageIds.forEach(id => selectedIds.add(id));
    }
    selectedIds = new Set(selectedIds);
  }

  function handleClearAllSelected(): void {
    selectedIds.clear();
    selectedIds = new Set(selectedIds);
    showMessage('已清空所有选中项', 'success');
  }

  function getAddressString(item: any): string {
    const parts: string[] = []
    if (item.位置信息?.楼层) parts.push(`${item.位置信息.楼层}楼`)
    if (item.位置信息?.架号) parts.push(`架${item.位置信息.架号}`)
    if (item.位置信息?.框号) parts.push(`框${item.位置信息.框号}`)
    if (item.位置信息?.包号) parts.push(`包${item.位置信息.包号}`)
    return parts.join(' - ') || '-'
  }

  function getCurrentStock(item: any): number {
    return item.库存数量 || 0
  }

  function getTotalInQuantity(item: any): number {
    return item.累计入库数量 || 0
  }

  function getTotalOutQuantity(item: any): number {
    return item.累计出库数量 || 0
  }

  // 实时库存获取方法
  function getRealTimeStock(inventoryId: number | string): number {
    const item = inventoryList.find(item => item.库存ID === inventoryId)
    return item ? (item.库存数量 || 0) : 0
  }

  $: debouncedApplyInventoryFilter()

  onMount(() => {
    loadInventoryList()
  })
</script>

<section class="inventory-section">
  <!-- 选项卡切换组件 -->
  <div class="filter-tab-container">
    <div class="filter-tabs">
      <button
        class="filter-tab {activeFilterTab === 'condition' ? 'active' : ''}"
        on:click={() => { activeFilterTab = 'condition' }}
        disabled={loading}
      >
        条件筛选
      </button>
      <button
        class="filter-tab {activeFilterTab === 'import' ? 'active' : ''}"
        on:click={() => { activeFilterTab = 'import' }}
        disabled={loading}
      >
        导入文件筛选
      </button>
    </div>
  </div>

  <!-- 筛选组件（修正：块语法合规，{:else}位置正确） -->
  {#if activeFilterTab === 'condition'}
    <InventoryFilter
      bind:inventoryFilter={inventoryFilter}
      {productTypes}
      {floors}
      {applyInventoryFilter}
      {clearInventoryFilter}
    />
  {:else}
    <ImportFileFilter
      {loading}
      {showMessage}
      {api}
      on:importSuccess={({ detail }) => handleImportSuccess(detail)}
    />
  {/if}

  <!-- 清理后的区域头部 -->
  <div class="section-header">
    <div class="section-info">
      共找到 {filteredInventoryList.length} 条记录
      {#if selectedIds.size > 0}
        <span class="selected-count">
          已选择 {selectedIds.size} 项
          <button
            class="clear-selected-btn"
            on:click={handleClearAllSelected}
            title="清空所有选中项"
          >
            ×
          </button>
        </span>
      {/if}
    </div>
    <div class="section-controls">
      <div class="items-per-page-selector">
        <label for="itemsPerPage" class="items-per-page-label">每页显示:</label>
        <select
          id="itemsPerPage"
          value={itemsPerPage}
          on:change={(e) => handleChangeItemsPerPage(e.target.value)}
          disabled={loading}
        >
          {#each pageSizeOptions as size}
            <option value={size}>{size}</option>
          {/each}
        </select>
      </div>

      <ClearAllSelectedButton
        selectedCount={totalSelected}
        onClear={handleClearAllSelected}
      />

      <ExportSelectedInventory
        {selectedItems}
        {exportLoading}
        {showMessage}
        {api}
        {getRealTimeStock}
        {handleClearAllSelected}
        on:updateLoading={(e) => { exportLoading = e.detail; }}
      />

      <RefreshDataButton
        {loading}
        onRefresh={loadInventoryList}
      />

      <button
        class="btn-outline view-mode-toggle"
        on:click={toggleViewMode}
        disabled={loading}
        title={viewMode === 'list' ? '切换为卡片模式' : '切换为列表模式'}
      >
        {viewMode === 'list' ? '📷' : '📋'}
      </button>
    </div>
  </div>

  <!-- 视图切换（修正：块语法合规，{:else}位置正确） -->
  {#if viewMode === 'list'}
    <InventoryTable
      {paginatedInventoryList}
      {loading}
      {detailLoading}
      {selectedIds}
      {isAllSelected}
      {currentPage}
      {totalPages}
      {itemsPerPage}
      hidePaginationItemsPerPage={true}
      IMAGE_STATIC_BASE={IMAGE_STATIC_BASE}
      {showMessage}
      {selectedInventory}
      on:viewDetail={({ detail }) => viewInventoryDetail(detail.item)}
      on:toggleSelectItem={({ detail }) => toggleSelectItem(detail.item)}
      on:toggleSelectAll={toggleSelectAll}
      on:goToPage={({ detail }) => handleGoToPage(detail.page)}
      on:changeItemsPerPage={({ detail }) => handleChangeItemsPerPage(detail.value)}
    />
  {:else}
    <InventoryCard
      {paginatedInventoryList}
      {loading}
      {detailLoading}
      {selectedIds}
      {isAllSelected}
      {currentPage}
      {totalPages}
      {itemsPerPage}
      IMAGE_STATIC_BASE={IMAGE_STATIC_BASE}
      {showMessage}
      {selectedInventory}
      on:viewDetail={({ detail }) => viewInventoryDetail(detail.item)}
      on:toggleSelectItem={({ detail }) => toggleSelectItem(detail.item)}
      on:toggleSelectAll={toggleSelectAll}
      on:goToPage={({ detail }) => handleGoToPage(detail.page)}
      on:changeItemsPerPage={({ detail }) => handleChangeItemsPerPage(detail.value)}
    />
  {/if}

  {#if !loading && inventoryList.length === 0 && paginatedInventoryList.length === 0}
    <div class="no-data">
      暂无库存数据
    </div>
  {/if}
</section>

<!-- 库存详情模态框 -->
<InventoryDetailModal
  {showInventoryDetailModal}
  {selectedInventory}
  {detailLoading}
  {inventoryOperations}
  {showMessage}
  onClose={closeInventoryDetailModal}
/>

<style>
  /* 选项卡样式 */
  .filter-tab-container {
    margin-bottom: 15px;
    width: 100%;
  }

  .filter-tabs {
    display: flex;
    gap: 0;
    background: #f0f2f5;
    border-radius: 8px 8px 0 0;
    overflow: hidden;
  }

  .filter-tab {
    flex: 1;
    max-width: 200px;
    padding: 12px 16px;
    border: none;
    background: transparent;
    font-size: 14px;
    font-weight: 500;
    color: #6c757d;
    cursor: pointer;
    transition: all 0.3s ease;
    text-align: center;
  }

  .filter-tab.active {
    background: white;
    color: #3498db;
    box-shadow: 0 -2px 0 0 #3498db inset;
  }

  .filter-tab:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .filter-tab:hover:not(.active):not(:disabled) {
    background: #e9ecef;
    color: #2980b9;
  }

  /* 原有样式（清理无效按钮样式） */
  .inventory-section {
    height: 100vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 16px;
    box-sizing: border-box;
    background: #f5f7fa;
  }

  .btn-outline {
    padding: 6px 8px;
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
    background: transparent;
    border: 2px solid #bdc3c7;
    color: #7f8c8d;
  }

  .btn-outline:hover:not(:disabled) {
    background: #f8f9fa;
    border-color: #3498db;
    color: #3498db;
    transform: translateY(-2px);
  }

  .btn-outline:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 15px;
    padding: 12px 16px;
    background: white;
    border-radius: 12px;
    border: 1px solid #e4e7ed;
    flex-shrink: 0;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  }

  .section-info {
    font-weight: 600;
    color: #495057;
    font-size: 14px;
  }

  .selected-count {
    margin-left: 12px;
    padding: 4px 10px;
    background: #e7f3ff;
    color: #0066cc;
    border-radius: 6px;
    font-size: 13px;
    font-weight: normal;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .clear-selected-btn {
    padding: 2px 6px;
    border: none;
    background: #ff4444;
    color: white;
    border-radius: 50%;
    cursor: pointer;
    font-size: 12px;
    line-height: 1;
    width: 18px;
    height: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .clear-selected-btn:hover {
    background: #cc0000;
  }

  .section-controls {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .items-per-page-selector {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .items-per-page-label {
    font-size: 13px;
    color: #495057;
    font-weight: 500;
    white-space: nowrap;
  }

  .items-per-page-selector select {
    padding: 6px 10px;
    border: 1px solid #ced4da;
    border-radius: 6px;
    background: white;
    font-size: 12px;
    color: #495057;
    min-width: 60px;
    width: auto;
    box-sizing: border-box;
  }

  .items-per-page-selector select:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .view-mode-toggle {
    min-width: 120px;
    border: 2px solid #3498db;
    color: #3498db;
    background: rgba(52, 152, 219, 0.05);
  }

  .view-mode-toggle:hover:not(:disabled) {
    background: rgba(52, 152, 219, 0.1);
    border-color: #2980b9;
    color: #2980b9;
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
    margin-top: 15px;
  }

  /* 响应式适配 */
  @media (max-width: 1200px) {
    .section-header {
      flex-direction: column;
      gap: 15px;
      align-items: stretch;
    }

    .section-controls {
      flex-wrap: wrap;
      justify-content: center;
    }

    .filter-tab {
      max-width: 100%;
    }
  }

  @media (max-width: 768px) {
    .inventory-section {
      padding: 10px;
      height: auto;
      min-height: 100vh;
    }

    .filter-tabs {
      flex-direction: column;
    }

    .filter-tab {
      max-width: 100%;
      border-radius: 0;
    }
  }

  @media (max-width: 480px) {
    .btn-outline {
      padding: 6px 12px;
      font-size: 12px;
    }

    .view-mode-toggle {
      min-width: 100px;
      padding: 6px 12px;
      font-size: 12px;
    }
  }
</style>