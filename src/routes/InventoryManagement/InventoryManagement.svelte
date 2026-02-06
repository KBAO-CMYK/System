<script lang="ts">
  // 新增：导入批量上传图片组件（路径可根据实际项目结构微调）
  import InventoryBatchUpload from './Image/InventoryBatchUpload.svelte';
  // 新增：导入拆分后的筛选组件
  import InventoryFilter from './Search/InventoryFilter.svelte';
  // 新增：导入文件筛选子组件（删除重复导入，保留一份即可）
  import ImportFileFilter from './Search/ImportFileFilter.svelte';
  import BatchEditModal from './BatchOperations/BatchEditModal.svelte';
  // 原有导入保持不变
  import { api } from '../../lib/api'
  import { onMount } from 'svelte'
  import BatchOperations from './BatchOperations/BatchOperations.svelte'
  import EditModal from './SingleOperations/EditModal.svelte'
  import DeleteModal from './SingleOperations/DeleteModal.svelte'
  import InventoryDetailModal from './SingleOperations/InventoryDetailModal.svelte'
  import BatchLendModal from './BatchOperations/LendModal.svelte'
  import BatchReturnModal from './BatchOperations/ReturnModal.svelte'
  import BatchModifyQuantityModal from './BatchOperations/BatchModify.svelte';
  import InventoryImage from './Image/InventoryImage.svelte'
  import RefreshDataButton from './../../lib/allutils/RefreshData.svelte'
  import ClearAllSelectedButton from './../../lib/allutils/ClearSelection.svelte'
  import InventoryTable from '../InventoryManagement/data/InventoryTable.svelte'
  import InventoryCard from './data/InventoryCard.svelte'
  // 新增：导入「导出选中」子组件
  import ExportSelectedInventory from './BatchOperations/ExportSelectedInventory.svelte';

  // 新增：1. 定义选项卡类型（约束两种筛选模式）
  type FilterTabType = 'condition' | 'import';
  // 新增：2. 定义当前激活的选项卡（默认使用条件筛选）
  let activeFilterTab: FilterTabType = 'condition';
  // 新增：3. 保存条件筛选的原始结果（用于切换选项卡时恢复）
  let conditionFilteredList: any[] = [];
  let showBatchEditModal: boolean = false;
  let showBatchModifyModal: boolean = false;

  const BACKEND_IP = '192.168.110.40'
  const BACKEND_PORT = '5000'
  const IMAGE_STATIC_BASE = `http://${BACKEND_IP}:${BACKEND_PORT}/`
  // 新增：批量更新图片接口地址（与后端配套）
  const BATCH_UPDATE_IMAGE_API = `http://${BACKEND_IP}:${BACKEND_PORT}/api/inventory/batch-update-image`

  export let productTypes: any[] = []
  export let floors: any[] = []
  export let loading: boolean = false // 全局数据加载状态
  export let batchLoading: boolean = false // 批量出库专属加载状态（隔离）
  export let exportLoading: boolean = false // 导出选中专属加载状态（隔离，新增）
  export let detailLoading: boolean = false
  export let showMessage: (msg: string, type: string) => void = () => {}
  export let debounce: (func: Function, wait: number) => Function = (func, wait) => func
  export let loadProductTypes: () => void = () => {}
  export let loadFloors: () => void = () => {}

  // 新增：批量请求相关类型定义（优化类型安全）
  interface BatchUpdateImageRequest {
    imagePath: string;
    inventoryIds: (string | number)[];
  }

  interface BatchApiResponse {
    status: "success" | "error";
    message: string;
    data?: any;
  }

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
  // 【核心修复】顶层声明并初始化 defaultInventoryList（解决未定义错误）
  // 关联全局库存数据，确保本地视图更新时有有效数据
  let defaultInventoryList: any[] = []

  let currentPage: number = 1
  let itemsPerPage: number = 10
  let totalPages: number = 1
  const pageSizeOptions = [10, 20, 50, 100]

  let showInventoryDetailModal: boolean = false
  let showEditModal: boolean = false
  let showDeleteModal: boolean = false
  let showLendModal: boolean = false
  let showReturnModal: boolean = false
  let lendLoading: boolean = false
  let returnLoading: boolean = false

  let selectedInventory: any | null = null
  let inventoryOperations: any[] = []
  let editingInventory: any | null = null

  let importSearchLoading: boolean = false;
  let importSearchData: {
      inventory_ids: (string | number)[];
      product_codes: string[];
  } = {
      inventory_ids: [],
      product_codes: []
  };
  let isImportSearchActive: boolean = false;

  interface EditForm {
    货号: string;
    类型: string;
    单价: string;
    重量: string;
    厂家: string;
    厂家地址: string;
    电话: string;
    用途: string;
    规格: string;
    备注: string;
    材质: string;
    颜色: string;
    形状: string;
    风格: string;
    图片路径: string;
    地址类型: number;
    楼层: number;
    架号: string;
    框号: string;
    包号: string;
    批次: number;
  }
  let editForm: EditForm = {
    货号: '',
    类型: '',
    单价: '',
    重量: '',
    厂家: '',
    厂家地址: '',
    电话: '',
    用途: '',
    规格: '',
    备注: '',
    材质: '',
    颜色: '',
    形状: '',
    风格: '',
    图片路径: '',
    地址类型: 1,
    楼层: 1,
    架号: '',
    框号: '',
    包号: '',
    批次: 1
  }

  let selectedIds: Set<number | string> = new Set();

  type ViewMode = 'list' | 'card';
  let viewMode: ViewMode = 'list';

  // 响应式派生：选中项列表（两个子组件共享）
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

  // 新增：4. 选项卡切换逻辑（恢复对应筛选结果）
  $: if (activeFilterTab === 'condition') {
    // 切换回条件筛选，恢复原有筛选结果
    filteredInventoryList = conditionFilteredList;
    updatePagination();
  }

  // 保留：单个库存更新方法（兼容其他非批量场景）
  const batchUploadUpdateInventory = async (
    inventoryId: string | number,
    formData: Record<string, any>
  ) => {
    try {
      const result = await api.updateInventory(inventoryId, formData);
      return {
        status: result.status || 'success',
        message: result.message || '库存图片路径更新成功',
        data: result.data
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error('库存更新失败');
      return {
        status: 'error',
        message: err.message,
        data: null
      };
    }
  };

  // ============= 核心修改：批量提交后端（替换原有循环逻辑） =============
  export const batchUpdateSelectedItemsWithSameImage = async (imagePath: string, featureIds: string[] | number[]): Promise<boolean> => {
        // 前置校验：图片路径和特征ID数组非空
        if (!imagePath || !featureIds || featureIds.length === 0) {
          showMessage('图片路径或特征ID数组为空，无法执行批量更新', 'error');
          return false;
        }

        // 兜底防护：确保 defaultInventoryList 不为 undefined 或空数组
        if (!defaultInventoryList || !Array.isArray(defaultInventoryList)) {
          defaultInventoryList = [...inventoryList];
        }

        try {
          // 提取库存ID数组（兼容后续扩展，保留原有逻辑）
          const inventoryIds = selectedItems.map(item => {
            return item['库存ID'] || item.inventoryId || item.id || '';
          }).filter(id => id);

          // 打印最终传递参数，验证数组格式（关键调试）
          console.log("【父组件传递】图片路径：", imagePath);
          console.log("【父组件传递】特征ID数组：", featureIds);
          console.log("【父组件传递】库存ID数组：", inventoryIds);

          // 构建批量更新请求体（确保 featureIds 是数组格式）
          const requestData = {
            imagePath: imagePath,
            inventoryIds: inventoryIds,
            featureIds: featureIds // 直接传递数组，JSON.stringify 会保留数组格式
          };

          // 拼接后端批量更新接口地址
          const batchApi = `http://${BACKEND_IP}:${BACKEND_PORT}/api/inventory/batch-update-image`;

          // 发送批量更新请求（确保 Content-Type: application/json）
          const response = await fetch(batchApi, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json' // 必须指定，确保后端正确解析JSON数组
            },
            credentials: 'include',
            body: JSON.stringify(requestData) // 序列化后，featureIds 仍保持数组格式
          });

          const responseResult = await response.json();

          // 后端返回结果校验
          if (!response.ok || responseResult.status !== "success") {
            throw new Error(responseResult.message || '批量关联失败（后端返回非成功状态）');
          }

          // ========== 本地视图实时更新（无需刷新页面） ==========
          selectedItems.forEach(item => {
            // 更新当前选中项的图片路径
            item['图片路径'] = imagePath;
            // 更新嵌套特征信息中的图片路径
            if (item.特征信息) {
              item.特征信息.图片 = imagePath;
              item.特征信息.图片路径 = imagePath;
            }
          });

          // 更新全局库存列表中的对应项（确保未选中的视图也同步）
          defaultInventoryList.forEach(item => {
            const itemFid = item['关联商品特征ID'] || item.特征信息?.['商品特征ID'];
            if (featureIds.includes(itemFid)) {
              item['图片路径'] = imagePath;
              if (item.特征信息) {
                item.特征信息.图片 = imagePath;
                item.特征信息.图片路径 = imagePath;
              }
            }
          });

          // 同步更新 inventoryList（确保分页/筛选数据也同步）
          inventoryList = [...defaultInventoryList];
          applyInventoryFilter();

          // 成功提示
          showMessage(`批量关联成功，共更新 ${featureIds.length} 个库存项`, 'success');

          // ========== 核心新增：上传成功后自动清除选中状态 ==========
          handleClearAllSelected();

          return true;
        } catch (error) {
          const errMsg = error instanceof Error ? error.message : '批量关联未知异常';
          showMessage(errMsg, 'error');
          console.error("【批量更新错误详情】", errMsg);
          return false;
        }
  };

  const debouncedApplyInventoryFilter: Function = debounce(applyInventoryFilter, 300)

  function toggleViewMode() {
      viewMode = viewMode === 'list' ? 'card' : 'list';
      // 移除 currentPage = 1; 不重置页码
      updatePagination(); // 重新计算分页（保持当前页码，生成对应视图的分页数据）

      // 额外容错：若当前页码超过切换视图后的总页数，自动调整到最后一页（避免页码无效）
      if (currentPage > totalPages) {
        currentPage = totalPages;
        updatePagination(); // 重新更新分页数据，确保展示有效页码
      }

      showMessage(`已切换为${viewMode === 'list' ? '列表' : '卡片'}展示模式`, 'success');
  }

  async function loadInventoryList(): Promise<void> {
    loading = true
    try {
      const result = await api.getAllInventory()
      if (result && result.data) {
        inventoryList = deduplicateInventoryList(result.data);
        // 【核心修复】同步赋值 defaultInventoryList，确保其拥有最新库存数据
        defaultInventoryList = [...inventoryList];
        applyInventoryFilter()
        showMessage('库存数据加载成功', 'success')
      } else {
        throw new Error('返回数据格式不正确')
      }
    } catch (error) {
      console.error('加载库存列表失败:', error)
      showMessage('加载库存列表失败: ' + (error as Error).message, 'error')
      inventoryList = []
      defaultInventoryList = []; // 异常时兜底为空数组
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

  // 改造：5. 优化导入成功处理逻辑，适配选项卡
  function handleImportSuccess(parsedData: {
    inventory_ids: (string | number)[];
    product_codes: string[];
    filteredInventory: any[];
  }) {
    importSearchData = {
      inventory_ids: parsedData.inventory_ids,
      product_codes: parsedData.product_codes
    };
    // 替换筛选结果列表
    filteredInventoryList = deduplicateInventoryList(parsedData.filteredInventory);
    // 切换到导入筛选选项卡（可选，提升用户体验）
    activeFilterTab = 'import';
    // 重置分页和选中状态
    currentPage = 1;
    handleClearAllSelected();
    updatePagination();
    showMessage('文件解析筛选成功，共获取' + filteredInventoryList.length + '条数据', 'success');
  }

  // 改造：6. 优化条件筛选方法，保存筛选结果到conditionFilteredList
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

  function openEditModal(item: any): void {
    editingInventory = item
    editForm = {
      货号: item.商品信息?.货号 || '',
      类型: item.商品信息?.类型 || '',
      单价: item.特征信息?.单价 || '',
      重量: item.特征信息?.重量 || '',
      厂家: item.厂家信息?.厂家 || '',
      厂家地址: item.厂家信息?.厂家地址 || '',
      电话: item.厂家信息?.电话 || '',
      用途: item.商品信息?.用途 || '',
      规格: item.特征信息?.规格 || '',
      备注: item.商品信息?.备注 || '',
      材质: item.特征信息?.材质 || '',
      颜色: item.特征信息?.颜色 || '',
      形状: item.特征信息?.形状 || '',
      风格: item.特征信息?.风格 || '',
      图片路径: item.特征信息?.图片路径 || '',
      地址类型: item.位置信息?.地址类型 || 1,
      楼层: item.位置信息?.楼层 || 1,
      架号: item.位置信息?.架号 || '',
      框号: item.位置信息?.框号 || '',
      包号: item.位置信息?.包号 || '',
      批次: item.批次 || 1
    }
    showEditModal = true
  }

  function closeEditModal(): void {
    showEditModal = false
    editingInventory = null
    editForm = {
      货号: '',
      类型: '',
      单价: '',
      重量: '',
      厂家: '',
      厂家地址: '',
      电话: '',
      用途: '',
      规格: '',
      备注: '',
      材质: '',
      颜色: '',
      形状: '',
      风格: '',
      图片路径: '',
      地址类型: 1,
      楼层: 1,
      架号: '',
      框号: '',
      包号: '',
      批次: 1
    }
  }

  async function saveEdit(): Promise<void> {
    if (!editForm.货号 || !editForm.类型) {
      showMessage('请填写货号和类型', 'error')
      return
    }

    loading = true
    try {
      const result = await api.updateInventory(editingInventory.库存ID, editForm)
      showMessage(result.message || '编辑成功', 'success')
      closeEditModal()
      await loadInventoryList()
    } catch (error) {
      console.error('编辑失败:', error)
      showMessage('编辑失败: ' + (error as Error).message, 'error')
    } finally {
      loading = false
    }
  }

  function openDeleteModal(item: any): void {
    selectedInventory = item
    showDeleteModal = true
  }

  function closeDeleteModal(): void {
    showDeleteModal = false
    selectedInventory = null
  }

  async function confirmDelete(): Promise<void> {
    loading = true
    try {
      const result = await api.deleteInventory(selectedInventory.库存ID)
      showMessage(result.message || '删除成功', 'success')
      closeDeleteModal()
      await loadInventoryList()
    } catch (error) {
      console.error('删除失败:', error)
      showMessage('删除失败: ' + (error as Error).message, 'error')
    } finally {
      loading = false
    }
  }

  function toggleSelectItem(item: any): void {
    const itemId = item.库存ID;
    if (selectedIds.has(itemId)) {
      selectedIds.delete(itemId);
    } else {
      selectedIds.add(itemId);
    }
    selectedIds = new Set(selectedIds); // 触发响应式更新
  }

  function toggleSelectAll(): void {
    if (isAllSelected) {
      const currentPageIds = new Set(paginatedInventoryList.map(item => item.库存ID));
      currentPageIds.forEach(id => selectedIds.delete(id));
    } else {
      const currentPageIds = new Set(paginatedInventoryList.map(item => item.库存ID));
      currentPageIds.forEach(id => selectedIds.add(id));
    }
    selectedIds = new Set(selectedIds); // 触发响应式更新
  }

  function handleClearAllSelected(): void {
    selectedIds.clear();
    selectedIds = new Set(selectedIds); // 触发响应式更新
    showMessage('已清空所有选中项', 'success');
  }

  function openLendModal(): void {
    if (selectedIds.size === 0) {
      showMessage('请先选择需要借出的库存项', 'warning');
      return;
    }
    const hasOutItem = selectedItems.some(item => item.状态 === '已出库');
    if (hasOutItem) {
      showMessage('选中项包含已出库的库存，无法借出', 'error');
      return;
    }
    showLendModal = true;
  }

  function closeLendModal(): void {
    showLendModal = false;
    lendLoading = false;
  }

  async function confirmLend(requestData: any): Promise<void> {
    lendLoading = true;
    try {
      const finalParams = {
        lend_items: requestData.lend_items.map((item: any) => ({
          inventory_id: item.inventory_id,
          quantity: item.quantity
        })),
        operator: requestData.operator,
        remark: requestData.remark,
        out_time: requestData.out_time
      };

      const result = await api.batchLendInventory(finalParams);
      showMessage(result.message || '批量借出成功', 'success');
      closeLendModal();
      handleClearAllSelected();
      await loadInventoryList();
    } catch (error) {
      console.error('批量借出失败:', error);
      showMessage('批量借出失败: ' + (error as Error).message, 'error');
    } finally {
      lendLoading = false;
    }
  }

  function openReturnModal(): void {
    if (selectedIds.size === 0) {
      showMessage('请先选择需要归还的库存项', 'warning');
      return;
    }
    const hasNormalItem = selectedItems.some(item => item.状态 === '正常');
    if (hasNormalItem) {
      showMessage('选中项包含未出库的库存，无法归还', 'error');
      return;
    }
    showReturnModal = true;
  }

  function closeReturnModal(): void {
    showReturnModal = false;
    returnLoading = false;
  }

  async function confirmReturn(requestData: any): Promise<void> {
    returnLoading = true;
    try {
      const finalParams = {
        return_items: requestData.return_items?.map((item: any) => ({
          inventory_id: item.inventory_id,
          quantity: item.quantity || 1
        })) || [],
        operator: requestData.operator,
        remark: requestData.remark,
        return_time: requestData.return_time || requestData.out_time
      };

      const result = await api.batchReturnInventory(finalParams);
      showMessage(result.message || '批量归还成功', 'success');
      closeReturnModal();
      handleClearAllSelected();
      await loadInventoryList();
    } catch (error) {
      console.error('批量归还失败:', error);
      showMessage('批量归还失败: ' + (error as Error).message, 'error');
    } finally {
      returnLoading = false;
    }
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

  // 实时库存获取方法（两个子组件都需要，传递给子组件）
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

  <!-- 根据选项卡显示对应筛选组件 -->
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

  <!-- 头部信息 + 操作栏 -->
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

    <!-- 操作控件区域（修正标签嵌套，无多余闭合标签） -->
    <div class="section-controls">
      <div class="items-per-page-selector">
        <label for="itemsPerPage" class="items-per-page-label">每页显示:</label>
        <select
          id="itemsPerPage"
          value={itemsPerPage}
          on:change={(e) => handleChangeItemsPerPage((e.target as HTMLSelectElement).value)}
          disabled={loading}
        >
          {#each pageSizeOptions as size}
            <option value={size}>{size}</option>
          {/each}
        </select>
      </div>

      <button
        class="btn-info"
        on:click={() => {
          if (selectedIds.size === 0) {
            showMessage('请先选择需要编辑的库存项', 'warning');
            return;
          }
          showBatchEditModal = true;
        }}
        disabled={loading || selectedIds.size === 0}
      >
        批量编辑
      </button>

      <button
        class="btn-info"
        on:click={() => {
          if (selectedIds.size === 0) {
            showMessage('请先选择需要修改数量的库存项', 'warning');
            return;
          }
          showBatchModifyModal = true;
        }}
        disabled={loading || selectedIds.size === 0}
      >
        批量修改数量
      </button>

      <!-- 批量上传图片组件（标签嵌套正确，无多余闭合） -->
      <InventoryBatchUpload
        {BACKEND_IP}
        {BACKEND_PORT}
        updateInventory={batchUploadUpdateInventory}
        {showMessage}
        onRefresh={loadInventoryList}
        defaultInventoryList={selectedItems}
        selectedItems={selectedItems}
        batchUpdateSelectedItemsWithSameImage={batchUpdateSelectedItemsWithSameImage}
        isSingleImageMode={true}
        disabled={loading || batchLoading || exportLoading || selectedIds.size === 0}
      />

      <!-- 批量修改数量模态框 -->
      <BatchModifyQuantityModal
        bind:show={showBatchModifyModal}
        {selectedItems}
        {loading}
        {showMessage}
        {api}
        on:close={() => (showBatchModifyModal = false)}
        on:success={async () => {
          await loadInventoryList();
          handleClearAllSelected();
        }}
      />

      <!-- 批量编辑模态框 -->
      <BatchEditModal
        bind:show={showBatchEditModal}
        {selectedItems}
        {loading}
        {productTypes}
        {floors}
        {showMessage}
        {api}
        on:close={() => (showBatchEditModal = false)}
        on:success={async () => {
          await loadInventoryList();
          handleClearAllSelected();
        }}
      />

      <!-- 清空选中按钮 -->
      <ClearAllSelectedButton
        selectedCount={totalSelected}
        onClear={handleClearAllSelected}
      />

      <!-- 导出选中组件 -->
      <ExportSelectedInventory
        {selectedItems}
        {exportLoading}
        {showMessage}
        {api}
        {getRealTimeStock}
        {handleClearAllSelected}
        on:updateLoading={(e) => { exportLoading = e.detail; }}
      />

      <!-- 批量借出/归还按钮 -->
      <button
        class="btn-primary"
        on:click={openLendModal}
        disabled={loading || selectedIds.size === 0 || batchLoading || exportLoading}
      >
        批量借出
      </button>

      <button
        class="btn-secondary"
        on:click={openReturnModal}
        disabled={loading || selectedIds.size === 0 || batchLoading || exportLoading}
      >
        批量归还
      </button>

      <!-- 刷新数据按钮 -->
      <RefreshDataButton
        {loading}
        onRefresh={loadInventoryList}
      />

      <!-- 视图切换按钮 -->
      <button
        class="btn-outline view-mode-toggle"
        on:click={toggleViewMode}
        disabled={loading}
        title={viewMode === 'list' ? '切换为卡片模式' : '切换为列表模式'}
      >
        {viewMode === 'list' ? '📷' : '📋'}
      </button>

      <!-- 批量出库组件 -->
      <BatchOperations
        {selectedItems}
        {batchLoading}
        {loading}
        {showMessage}
        refreshInventory={loadInventoryList}
        clearAllSelected={handleClearAllSelected}
        {getRealTimeStock}
        on:updateBatchLoading={(e) => { batchLoading = e.detail; }}
      />
    </div>
  </div>

  <!-- 库存列表/卡片展示 -->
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
      updateInventoryApi={api.updateInventory}
      onInventoryRefresh={loadInventoryList}
      {selectedInventory}
      on:viewDetail={({ detail }) => viewInventoryDetail(detail.item)}
      on:openEdit={({ detail }) => openEditModal(detail.item)}
      on:openDelete={({ detail }) => openDeleteModal(detail.item)}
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
      on:openEdit={({ detail }) => openEditModal(detail.item)}
      on:openDelete={({ detail }) => openDeleteModal(detail.item)}
      on:toggleSelectItem={({ detail }) => toggleSelectItem(detail.item)}
      on:toggleSelectAll={toggleSelectAll}
      on:goToPage={({ detail }) => handleGoToPage(detail.page)}
      on:changeItemsPerPage={({ detail }) => handleChangeItemsPerPage(detail.value)}
    />
  {/if}

  <!-- 无数据提示 -->
  {#if !loading && inventoryList.length === 0 && paginatedInventoryList.length === 0}
    <div class="no-data">
      暂无库存数据
    </div>
  {/if}
</section>

<!-- 各类模态框（标签嵌套均正确） -->
<EditModal
  {showEditModal}
  {editingInventory}
  {editForm}
  {loading}
  {productTypes}
  {floors}
  {showMessage}
  onClose={closeEditModal}
  onSave={saveEdit}
/>

<DeleteModal
  {showDeleteModal}
  {selectedInventory}
  {loading}
  {showMessage}
  onClose={closeDeleteModal}
  onConfirm={confirmDelete}
/>

<InventoryDetailModal
  {showInventoryDetailModal}
  {selectedInventory}
  {detailLoading}
  {inventoryOperations}
  {showMessage}
  onClose={closeInventoryDetailModal}
/>

<BatchLendModal
  bind:show={showLendModal}
  bind:selectedItems={selectedItems}
  loading={lendLoading}
  {showMessage}
  {getRealTimeStock}
  onClose={closeLendModal}
  onConfirm={confirmLend}
/>

<BatchReturnModal
  show={showReturnModal}
  loading={returnLoading}
  {selectedItems}
  {showMessage}
  onClose={closeReturnModal}
  onConfirm={confirmReturn}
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

  /* 批量上传按钮样式（与父组件现有按钮视觉统一） */
  .batch-upload-btn {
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
    background: linear-gradient(135deg, #2ecc71, #27ae60);
    color: white;
  }

  .batch-upload-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
    background: linear-gradient(135deg, #a5d6a7, #81c784);
  }

  .batch-upload-btn:hover:not(:disabled) {
    background: linear-gradient(135deg, #27ae60, #219653);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(46, 204, 113, 0.2);
  }

  /* 原有样式保留不变 */
  .inventory-section {
    height: 100vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 16px;
    box-sizing: border-box;
    background: #f5f7fa;
  }

  .btn-primary, .btn-danger, .btn-secondary, .btn-outline, .btn-info, .btn-edit, .btn-delete {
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
  }

  .btn-primary {
    background: linear-gradient(135deg, #3498db, #2980b9);
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: linear-gradient(135deg, #2980b9, #1f639b);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(52, 152, 219, 0.2);
  }

  .btn-secondary {
    background: linear-gradient(135deg, #95a5a6, #7f8c8d);
    color: white;
  }

  .btn-secondary:hover:not(:disabled) {
    background: linear-gradient(135deg, #7f8c8d, #6c7b7d);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(149, 165, 166, 0.2);
  }

  .btn-outline {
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

  .btn-info {
    background: linear-gradient(135deg, #3498db, #2980b9);
    color: white;
  }

  .btn-info:hover:not(:disabled) {
    background: linear-gradient(135deg, #2980b9, #1f639b);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(52, 152, 219, 0.2);
  }

  .btn-edit {
    background: linear-gradient(135deg, #f39c12, #e67e22);
    color: white;
  }

  .btn-edit:hover:not(:disabled) {
    background: linear-gradient(135deg, #e67e22, #d35400);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(243, 156, 18, 0.2);
  }

  .btn-delete {
    background: linear-gradient(135deg, #e74c3c, #c0392b);
    color: white;
  }

  .btn-delete:hover:not(:disabled) {
    background: linear-gradient(135deg, #c0392b, #a93226);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(231, 76, 60, 0.2);
  }

  .btn-primary:disabled, .btn-danger:disabled, .btn-secondary:disabled, .btn-outline:disabled, .btn-info:disabled, .btn-edit:disabled, .btn-delete:disabled {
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

  .batch-operations-group {
    display: flex;
    gap: 8px;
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

    .actions {
      flex-direction: column;
      align-items: stretch;
    }

    .actions button {
      width: 100%;
      margin-bottom: 4px;
    }

    .data-table {
      font-size: 11px;
    }

    .data-table th,
    .data-table td {
      padding: 6px 4px;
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
    .btn-primary, .btn-danger, .btn-secondary, .btn-outline, .btn-info, .btn-edit, .btn-delete {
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