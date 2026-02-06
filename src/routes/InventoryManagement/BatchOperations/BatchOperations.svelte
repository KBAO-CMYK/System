<script lang="ts">
  // 导入必要依赖（移除仅用于导出的无关依赖，保留批量出库核心）
  import { api, formatStockOutData, validateFormData, handleApiError } from '../../../lib/api'
  import ExportCsvUtils, { type StockOutRecord } from '../../../lib/allutils/ExportCsvUtils.svelte'

  // ========== 导出Props类型注解（保持不变，仍从父组件接收） ==========
  export let selectedItems: any[] = []
  export let batchLoading: boolean = false
  export let loading: boolean = false
  export let showMessage: (msg: string, type: string) => void = () => {}
  export let refreshInventory: () => Promise<void> | void = () => {}
  export let getRealTimeStock: ((inventoryId: number | string) => number) | null = null
  export let clearAllSelected: () => void = () => {}

  // ========== 接口定义（保持不变，仅批量出库相关） ==========
  /** 批量出库表单数据接口 */
  interface BatchStockOutForm {
    operator: string;
    remark: string;
    use_auto_out_time: boolean;
    out_time: string;
  }

  /** 验证状态接口 */
  interface ValidationState {
    isValid: boolean;
    message: string;
  }

  /** 性能监控接口 */
  interface PerformanceMetrics {
    batchProcessingTime: number;
    requestCount: number;
    successCount: number;
    errorCount: number;
    startTime: number;
  }

  /** 出库请求项接口 */
  interface StockOutItem {
    inventory_id: number | string;
    out_quantity: number;
  }

  /** 批量出库请求数据接口 */
  interface StockOutRequestData {
    stock_out_items: StockOutItem[];
    operator: string;
    remark: string;
    out_time?: string;
  }

  // ========== 状态变量类型注解（保持不变，仅批量出库相关） ==========
  let showBatchStockOutModal: boolean = false
  let showExportConfirmModal: boolean = false
  let batchStockOutForm: BatchStockOutForm = {
    operator: '',
    remark: '',
    use_auto_out_time: true,
    out_time: ''
  }
  let batchStockOutQuantities: Map<number | string, number | string> = new Map()
  let validationStates: Map<number | string, ValidationState> = new Map()
  let successfulStockOutRecords: StockOutRecord[] = []
  let performanceMetrics: PerformanceMetrics = {
    batchProcessingTime: 0,
    requestCount: 1,
    successCount: 0,
    errorCount: 0,
    startTime: 0
  }
  let currentStockCache: Map<number | string, number> = new Map()
  let debounceTimer: NodeJS.Timeout | undefined
  let exportCsvUtils: ExportCsvUtils

  // ========== 响应式变量类型注解（保持不变，仅批量出库相关） ==========
  $: batchButtonDisabled = batchLoading || loading || selectedItems.length === 0
  $: batchButtonTitle = selectedItems.length === 0 ? '请先选择要出库的商品' : `批量出库 ${selectedItems.length} 个商品`

  // ========== 核心函数（保持不变，仅批量出库相关，删除handleExportSelectedCSV） ==========
  function getCurrentStock(item: any): number {
    if (getRealTimeStock) {
      const realTimeStock = getRealTimeStock(item.库存ID)
      currentStockCache.set(item.库存ID, realTimeStock)
      return realTimeStock
    }
    if (currentStockCache.has(item.库存ID)) {
      return currentStockCache.get(item.库存ID)!
    }
    let stock = item.库存数量 || 0
    currentStockCache.set(item.库存ID, stock)
    return stock
  }

  function updateStockCacheAfterStockOut(inventoryId: number | string): void {
    currentStockCache.delete(inventoryId)
  }

  function getInventoryStatus(item: any): string {
    return item.状态 || '未知'
  }

  function openBatchStockOutModal(): void {
    if (selectedItems.length === 0) {
      showMessage('请先选择要出库的商品', 'warning')
      return
    }
    currentStockCache.clear()
    batchStockOutQuantities = new Map()
    validationStates = new Map()

    const invalidItemsSet = new Set(
      selectedItems
        .filter(item => getInventoryStatus(item) === '已出库')
        .map(item => item.库存ID)
    )

    if (invalidItemsSet.size > 0) {
      showMessage(`选中的 ${invalidItemsSet.size} 个商品已出库，无法再次出库`, 'error')
      selectedItems = selectedItems.filter(item => !invalidItemsSet.has(item.库存ID))
      return
    }

    selectedItems.forEach(item => {
      batchStockOutQuantities.set(item.库存ID, '')
      validationStates.set(item.库存ID, { isValid: true, message: '' })
    })

    batchStockOutForm = {
      operator: '',
      remark: '',
      use_auto_out_time: true,
      out_time: ''
    }
    showBatchStockOutModal = true
  }

  function closeBatchStockOutModal(): void {
    showBatchStockOutModal = false
    batchStockOutForm = {
      operator: '',
      remark: '',
      use_auto_out_time: true,
      out_time: ''
    }
    batchStockOutQuantities.clear()
    validationStates.clear()
    currentStockCache.clear()
  }

  function quickFillAllQuantities(value: string | number): void {
    const numValue = Number(value)
    if (!numValue || numValue <= 0 || !Number.isInteger(numValue)) {
      return
    }

    const newQuantities = new Map(batchStockOutQuantities)
    selectedItems.forEach(item => {
      newQuantities.set(item.库存ID, numValue)
      updateValidationState(item.库存ID, numValue)
    })

    batchStockOutQuantities = newQuantities
  }

  function validateQuantityInput(value: string | number | null | undefined, item: any): ValidationState {
    if (value === '' || value == null) {
      return { isValid: false, message: '出库数量不能为空' }
    }

    const numValue = Number(value)
    if (isNaN(numValue)) {
      return { isValid: false, message: '出库数量必须是数字' }
    }

    if (!Number.isInteger(numValue)) {
      return { isValid: false, message: '出库数量必须是整数' }
    }

    if (numValue <= 0) {
      return { isValid: false, message: '出库数量必须大于0' }
    }

    const currentStock = getCurrentStock(item)
    if (currentStock >= 0 && numValue > currentStock) {
      return {
        isValid: false,
        message: `出库数量不能超过当前库存 (${currentStock})`
      }
    }

    if (currentStock < 0) {
      return {
        isValid: true,
        message: `当前库存为负数 (${currentStock})，允许出库数量大于库存`
      }
    }

    return { isValid: true, message: '' }
  }

  function updateValidationState(itemId: number | string, value: string | number | null | undefined): void {
    const item = selectedItems.find(item => item.库存ID === itemId)
    if (!item) return

    validationStates.set(itemId, validateQuantityInput(value, item))
  }

  function handleQuantityChange(itemId: number | string, value: string | number): void {
    batchStockOutQuantities.set(itemId, value)

    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      updateValidationState(itemId, value)
    }, 300)
  }

  function validateBatchStockOut(): boolean {
    try {
      validateFormData(batchStockOutForm, ['operator'])

      let hasError = false
      const errorMessages: string[] = []

      selectedItems.forEach(item => {
        const quantity = batchStockOutQuantities.get(item.库存ID)
        const validation = validateQuantityInput(quantity, item)

        if (!validation.isValid) {
          errorMessages.push(`商品 ${item.商品信息?.货号 || item.库存ID}: ${validation.message}`)
          hasError = true
        }
      })

      if (hasError) {
        throw new Error(errorMessages.slice(0, 3).join('；') + (errorMessages.length > 3 ? '...' : ''))
      }

      return true
    } catch (error) {
      showMessage((error as Error).message, 'error')
      return false
    }
  }

  function prepareBatchStockOutData(): StockOutRequestData {
    const stockOutItems = selectedItems.map(item => ({
      inventory_id: item.库存ID,
      out_quantity: parseInt(batchStockOutQuantities.get(item.库存ID) as string)
    }))

    const requestData: StockOutRequestData = {
      stock_out_items: stockOutItems,
      operator: batchStockOutForm.operator,
      remark: batchStockOutForm.remark
    }

    if (!batchStockOutForm.use_auto_out_time && batchStockOutForm.out_time) {
      const date = new Date(batchStockOutForm.out_time)
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      const hours = String(date.getHours()).padStart(2, '0')
      const minutes = String(date.getMinutes()).padStart(2, '0')
      requestData.out_time = `${year}-${month}-${day} ${hours}:${minutes}`
    }

    return requestData
  }

  function createStockOutRecord(item: any, quantity: number): StockOutRecord {
    const productInfo = item.商品信息 || {}
    const locationInfo = item.位置信息 || {}
    const featureInfo = item.特征信息 || {}

    return {
      商品编号: productInfo.货号 || productInfo.商品编号 || '',
      出库数量: quantity,
      楼层: locationInfo.楼层 || '',
      架号: locationInfo.架号 || '',
      框号: locationInfo.框号 || '',
      包号: locationInfo.包号 || '',
      颜色: featureInfo.颜色 || '',
      规格: featureInfo.规格 || '',
      类型: productInfo.类型 || '',
      操作时间: new Date().toLocaleString('zh-CN')
    }
  }

  function showBatchResult(successCount: number, errorCount: number, resultData: any): void {
    const total = successCount + errorCount
    let message = `批量出库完成，成功 ${successCount}/${total} 个商品`

    if (errorCount > 0) {
      message += `，失败 ${errorCount} 个`
    }

    if (performanceMetrics.batchProcessingTime > 0) {
      message += `，耗时 ${performanceMetrics.batchProcessingTime.toFixed(0)}ms`
    }

    showMessage(message, errorCount > 0 ? 'warning' : 'success')

    if (resultData?.error_details) {
      console.warn('批量出库错误详情:', resultData.error_details)
    }
  }

  function handleDownloadStockOutCSV() {
    exportCsvUtils.downloadStockOutCSV(successfulStockOutRecords, loading, (newLoading: boolean) => {
      loading = newLoading
    })
  }

  async function handleBatchStockOut(): Promise<void> {
    if (!validateBatchStockOut()) return

    performanceMetrics.startTime = performance.now()
    batchLoading = true
    successfulStockOutRecords = []
    performanceMetrics = {
      ...performanceMetrics,
      requestCount: 1,
      successCount: 0,
      errorCount: 0
    }

    try {
      const requestData = prepareBatchStockOutData()
      console.log('批量出库请求数据:', requestData)

      const result = await api.batchStockOut(requestData)

      if (result.status === 'success' || result.status === 'partial_success') {
        const successCount = result.data.success_count
        const errorCount = result.data.error_count

        if (result.data.success_details) {
          result.data.success_details.forEach((detail: any) => {
            updateStockCacheAfterStockOut(detail.inventory_id)
            const item = selectedItems.find(item => item.库存ID === detail.inventory_id)
            if (item) {
              successfulStockOutRecords.push(
                createStockOutRecord(item, detail.out_quantity)
              )
            }
          })
        } else {
          selectedItems.forEach(item => {
            const quantity = batchStockOutQuantities.get(item.库存ID)
            if (quantity && Number(quantity) > 0) {
              successfulStockOutRecords.push(createStockOutRecord(item, Number(quantity)))
              updateStockCacheAfterStockOut(item.库存ID)
            }
          })
        }

        performanceMetrics.successCount = successCount
        performanceMetrics.errorCount = errorCount
        performanceMetrics.batchProcessingTime = performance.now() - performanceMetrics.startTime
        showBatchResult(successCount, errorCount, result.data)

        if (successfulStockOutRecords.length > 0) {
          showExportConfirmModal = true
        } else {
          clearAllSelected()
        }

        closeBatchStockOutModal()
        await refreshInventory()
      } else {
        showMessage(result.message || '批量出库失败', 'error')
      }
    } catch (error) {
      console.error('批量出库错误:', error)
      showMessage(handleApiError(error, '批量出库请求失败'), 'error')
    } finally {
      batchLoading = false
    }
  }
</script>

<!-- 保留CSV导出工具组件（用于批量出库完成后的记录导出） -->
<ExportCsvUtils
  bind:this={exportCsvUtils}
  {showMessage}
  {clearAllSelected}
  handleApiError={handleApiError}
/>

<div class="batch-operations">
  <!-- 批量操作按钮组（仅保留批量出库按钮，移除导出选中按钮） -->
  <div class="batch-buttons">
    {#if selectedItems.length > 0}
      <button
        class="btn-warning"
        on:click={openBatchStockOutModal}
        disabled={batchButtonDisabled}
        title={batchButtonTitle}
      >
        {batchLoading ? `处理中... (${performanceMetrics.successCount}/${selectedItems.length})` : `批量出库 (${selectedItems.length})`}
      </button>

      <!-- 性能指标显示（仅保留批量出库相关） -->
      {#if batchLoading && performanceMetrics.batchProcessingTime > 0}
        <span class="performance-indicator">
          已处理: {performanceMetrics.successCount}/{selectedItems.length} |
          耗时: {performanceMetrics.batchProcessingTime.toFixed(0)}ms
        </span>
      {/if}
    {:else}
      <button class="btn-warning disabled" disabled title={batchButtonTitle}>
        批量出库
      </button>
    {/if}
  </div>

  <!-- 批量出库模态框（保持不变） -->
  {#if showBatchStockOutModal}
  <div class="modal-overlay" on:click={closeBatchStockOutModal}>
    <div class="modal-content large-modal" on:click|stopPropagation>
      <div class="modal-header">
        <h2>批量出库 ({selectedItems.length} 项)</h2>
        <button class="modal-close" on:click={closeBatchStockOutModal}>×</button>
      </div>
      <div class="modal-body">
        <form on:submit|preventDefault={handleBatchStockOut}>
          <div class="form-section">
            <h3>公共信息</h3>
            <div class="form-row">
              <div class="form-group">
                <label for="batch_operator">操作人 *</label>
                <input
                  id="batch_operator"
                  type="text"
                  bind:value={batchStockOutForm.operator}
                  placeholder="请输入操作人姓名"
                  required
                />
              </div>
              <div class="form-group">
                <label for="batch_remark">备注</label>
                <input
                  id="batch_remark"
                  type="text"
                  bind:value={batchStockOutForm.remark}
                  placeholder="请输入备注信息"
                />
              </div>
            </div>

            <div class="form-group">
              <label class="checkbox-label">
                <input
                  type="checkbox"
                  bind:checked={batchStockOutForm.use_auto_out_time}
                />
                自动生成出库时间
              </label>
            </div>

            {#if !batchStockOutForm.use_auto_out_time}
              <div class="form-group">
                <label for="batch_out_time">出库时间 *</label>
                <input
                  id="batch_out_time"
                  type="datetime-local"
                  bind:value={batchStockOutForm.out_time}
                  required
                />
              </div>
            {/if}
          </div>

          <div class="form-section">
            <div class="section-header">
              <h3>差异化出库数量设置</h3>
              <div class="quick-fill-section">
                <label>快速填充:</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="统一数量"
                  class="quick-fill-input"
                  on:change={(e) => {
                    const value = e.target.value
                    if (value && Number(value) > 0 && Number.isInteger(Number(value))) {
                      quickFillAllQuantities(value)
                    }
                  }}
                />
                <button
                  type="button"
                  class="btn-quick-fill"
                  on:click={() => {
                    const input = document.querySelector('.quick-fill-input')
                    const value = (input as HTMLInputElement).value
                    if (value && Number(value) > 0 && Number.isInteger(Number(value))) {
                      quickFillAllQuantities(value)
                    } else {
                      showMessage('请输入有效的正整数', 'error')
                    }
                  }}
                >
                  应用所有
                </button>
              </div>
            </div>

            <div class="batch-quantities-table">
              <div class="table-header">
                <div class="row">
                  <div class="cell product-info">商品信息</div>
                  <div class="cell current-stock">当前库存</div>
                  <div class="cell status">状态</div>
                  <div class="cell out-quantity">出库数量 *</div>
                </div>
              </div>
              <div class="table-body">
                {#each selectedItems as item (item.库存ID)}
                  <div class="row">
                    <div class="cell product-info">
                      <div class="product-code">
                        {item.商品信息?.货号 || item.库存ID}
                      </div>
                      <div class="product-type">
                        {item.商品信息?.类型 || '未分类'}
                      </div>
                    </div>
                    <div class="cell current-stock">
                      {#key getCurrentStock(item) + item.库存ID}
                        <span
                          class:stock-low={getCurrentStock(item) < 10 && getCurrentStock(item) >= 0}
                          class:stock-negative={getCurrentStock(item) < 0}
                        >
                          {getCurrentStock(item)}
                        </span>
                      {/key}
                    </div>
                    <div class="cell status">
                      <span class:status-out={item.状态 === '已出库'}>
                        {item.状态 || '正常'}
                      </span>
                    </div>
                    <div class="cell out-quantity">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        max={getCurrentStock(item) >= 0 ? getCurrentStock(item) : ''}
                        value={batchStockOutQuantities.get(item.库存ID) || ''}
                        placeholder={
                          getCurrentStock(item) >= 0
                            ? `最大 ${getCurrentStock(item)}`
                            : `当前库存为负数 (${getCurrentStock(item)})，可输入任意正整数`
                        }
                        class:quantity-error={!validationStates.get(item.库存ID)?.isValid && batchStockOutQuantities.get(item.库存ID)}
                        on:input={(e) => handleQuantityChange(item.库存ID, (e.target as HTMLInputElement).value)}
                      />
                      {#if validationStates.get(item.库存ID)?.message}
                        <div class:error-text={!validationStates.get(item.库存ID)?.isValid}
                             class:hint-text={validationStates.get(item.库存ID)?.isValid}>
                          {validationStates.get(item.库存ID)?.message}
                        </div>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn-outline" on:click={closeBatchStockOutModal}>取消</button>
            <button type="submit" class="btn-warning" disabled={batchLoading}>
              {batchLoading ? `处理中... (${performanceMetrics.successCount}/${selectedItems.length})` : '确认批量出库'}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
  {/if}

  <!-- 导出确认模态框（保持不变，用于批量出库完成后的记录导出） -->
  {#if showExportConfirmModal}
  <div class="modal-overlay" on:click={() => showExportConfirmModal = false}>
    <div class="modal-content" on:click|stopPropagation>
      <div class="modal-header">
        <h2>导出出库记录</h2>
        <button class="modal-close" on:click={() => showExportConfirmModal = false}>×</button>
      </div>
      <div class="modal-body">
        <div class="export-confirm-content">
          <p>批量出库已完成，共成功处理 <strong>{successfulStockOutRecords.length} 条</strong> 出库记录</p>
          <p>是否需要导出本次出库记录的CSV文件？</p>
          <div class="export-info">
            <h4>CSV文件将包含以下信息：</h4>
            <ul>
              <li>商品编号</li>
              <li>类型</li>
              <li>出库数量</li>
              <li>规格</li>
              <li>颜色</li>
              <li>楼层</li>
              <li>架号</li>
              <li>框号</li>
              <li>包号</li>
              <li>操作时间</li>
            </ul>
          </div>
        </div>
      </div>
      <div class="modal-actions" style="border-top: 1px solid #eee; padding: 15px 25px; margin: 0;">
        <button type="button" class="btn-outline" on:click={() => showExportConfirmModal = false} disabled={loading}>
          取消
        </button>
        <button type="button" class="btn-warning" on:click={handleDownloadStockOutCSV} disabled={loading}>
          {loading ? '导出中...' : `导出 ${successfulStockOutRecords.length} 条记录`}
        </button>
      </div>
    </div>
  </div>
  {/if}
</div>

<style>
  /* 保留批量出库相关样式，移除导出选中按钮的冗余样式（如需复用可保留） */
  .batch-operations {
    margin: 0;
  }

  .batch-buttons {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .selected-count {
    padding: 6px 12px;
    background: #e7f3ff;
    color: #0066cc;
    border-radius: 4px;
    font-size: 14px;
    font-weight: 500;
  }

  .performance-indicator {
    padding: 4px 8px;
    background: #e8f5e8;
    color: #2d5016;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 500;
    border: 1px solid #c8e6c9;
  }

  .btn-warning, .btn-secondary, .btn-outline {
    padding: 8px 16px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
  }

  .btn-warning {
    background: #f39c12;
    color: white;
  }

  .btn-warning:hover:not(:disabled) {
    background: #e67e22;
    transform: translateY(-1px);
  }

  .btn-secondary {
    background: #95a5a6;
    color: white;
  }

  .btn-secondary:hover:not(:disabled) {
    background: #7f8c8d;
    transform: translateY(-1px);
  }

  .btn-outline {
    background: transparent;
    border: 2px solid #bdc3c7;
    color: #7f8c8d;
  }

  .btn-outline:hover:not(:disabled) {
    background: #f8f9fa;
    border-color: #95a5a6;
  }

  .btn-warning:disabled, .btn-secondary:disabled, .btn-outline:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }

  .btn-warning.disabled, .btn-secondary.disabled {
    background: #bdc3c7;
    color: #7f8c8d;
    cursor: not-allowed;
    opacity: 0.6;
  }

  .btn-warning.disabled:hover, .btn-secondary.disabled:hover {
    background: #bdc3c7;
    transform: none;
  }

  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-content {
    background: white;
    border-radius: 10px;
    width: 90%;
    max-width: 500px;
    max-height: 90vh;
    overflow-y: auto;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  }

  .modal-content.large-modal {
    max-width: 800px;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 25px;
    border-bottom: 1px solid #e0e0e0;
  }

  .modal-header h2 {
    margin: 0;
    color: #2c3e50;
  }

  .modal-close {
    background: none;
    border: none;
    font-size: 24px;
    cursor: pointer;
    color: #7f8c8d;
    padding: 0;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .modal-close:hover {
    color: #e74c3c;
  }

  .modal-body {
    padding: 25px;
  }

  .form-section {
    margin-bottom: 30px;
  }

  .form-section h3 {
    margin: 0 0 15px 0;
    color: #34495e;
    font-size: 1.2rem;
    border-bottom: 1px solid #eee;
    padding-bottom: 8px;
  }

  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 15px;
    margin-bottom: 15px;
  }

  .form-group {
    margin-bottom: 20px;
  }

  label {
    display: block;
    margin-bottom: 8px;
    font-weight: 500;
    color: #555;
  }

  input, select {
    width: 100%;
    padding: 8px 12px;
    border: 2px solid #e0e0e0;
    border-radius: 8px;
    font-size: 14px;
    transition: border-color 0.3s ease;
  }

  input:focus, select:focus {
    outline: none;
    border-color: #3498db;
  }

  .checkbox-label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }

  .checkbox-label input {
    width: auto;
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 15px;
  }

  .quick-fill-section {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .quick-fill-input {
    width: 100px !important;
  }

  .btn-quick-fill {
    background: #28a745;
    color: white;
    border: none;
    padding: 6px 12px;
    border-radius: 4px;
    font-size: 12px;
    cursor: pointer;
    transition: background 0.3s ease;
  }

  .btn-quick-fill:hover {
    background: #218838;
  }

  .batch-quantities-table {
    border: 1px solid #e0e0e0;
    border-radius: 8px;
    overflow: hidden;
    max-height: 60vh;
    overflow-y: auto;
  }

  .table-header {
    background: #f8f9fa;
    border-bottom: 1px solid #e0e0e0;
  }

  .row {
    display: grid;
    grid-template-columns: 2fr 1fr 1fr 1.5fr;
    gap: 1px;
    background: #f8f9fa;
  }

  .row:not(:last-child) {
    border-bottom: 1px solid #e0e0e0;
  }

  .cell {
    padding: 12px;
    background: white;
    display: flex;
    align-items: center;
    min-height: 60px;
  }

  .table-body .row:nth-child(even) .cell {
    background: #fafbfc;
  }

  .product-info {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .product-code {
    font-weight: 500;
    color: #2c3e50;
  }

  .product-type {
    font-size: 12px;
    color: #7f8c8d;
  }

  .current-stock {
    justify-content: center;
    font-weight: 500;
  }

  .stock-low {
    color: #fd7e14;
    font-weight: bold;
  }

  .stock-negative {
    color: #dc3545;
    font-weight: bold;
  }

  .out-quantity {
    flex-direction: column;
    align-items: stretch;
    gap: 5px;
  }

  .out-quantity input {
    padding: 6px;
    font-size: 13px;
  }

  .quantity-error {
    border-color: #e74c3c !important;
    background-color: #fdf2f2;
  }

  .error-text {
    color: #e74c3c;
    font-size: 11px;
  }

  .hint-text {
    color: #6c757d;
    font-size: 11px;
    font-style: italic;
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 25px;
  }

  .export-confirm-content {
    line-height: 1.6;
    color: #333;
  }

  .export-confirm-content p {
    margin: 0 0 15px 0;
    font-size: 14px;
  }

  .export-confirm-content strong {
    color: #e67e22;
  }

  .export-info {
    background: #f8f9fa;
    border-radius: 8px;
    padding: 15px;
    margin-top: 20px;
  }

  .export-info h4 {
    margin: 0 0 10px 0;
    color: #2c3e50;
    font-size: 14px;
  }

  .export-info ul {
    margin: 0;
    padding-left: 20px;
    font-size: 13px;
    color: #555;
  }

  .export-info li {
    margin-bottom: 5px;
  }

  .export-info li:last-child {
    margin-bottom: 0;
  }

  .status-out {
    color: #e74c3c;
    font-weight: bold;
  }

  @media (max-width: 768px) {
    .batch-buttons {
      flex-direction: column;
      align-items: stretch;
    }

    .modal-content {
      width: 95%;
      margin: 20px;
    }

    .form-row {
      grid-template-columns: 1fr;
    }

    .section-header {
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
    }

    .batch-quantities-table .row {
      grid-template-columns: 1fr;
    }

    .cell {
      min-height: 50px;
    }
  }
</style>