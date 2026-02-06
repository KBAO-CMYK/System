<script lang="ts">
  import { onMount, onDestroy } from 'svelte'

  // ========== 接口定义 ==========
  /** 数量验证状态接口 */
  interface ValidationState {
    isValid: boolean;
    message: string;
    isOverLimit?: boolean; // 新增：标记是否超过可归还数量（仅提示，不影响有效性）
  }

  /** 归还商品项接口 */
  interface ReturnItem {
    inventory_id: number | string;
    quantity: number;
  }

  /** 提交请求数据接口 - 调整：lendTime改为可选（自动生成时不传） */
  interface ReturnRequestData {
    return_items: ReturnItem[];
    operator: string;
    remark: string;
    lendTime?: string; // 可选：手动输入时传递，自动生成时不传递
    inventoryIds: (number | string)[];
  }

  // ========== 导出Props类型注解 ==========
  export let show: boolean = false          // 控制模态框显隐
  export let loading: boolean = false       // 加载状态（禁用操作）
  export let selectedItems: any[] = []      // 选中的待归还商品列表
  export let showMessage: (message: string, type: string) => void // 全局提示函数
  export let onClose: () => void            // 关闭回调
  export let onConfirm: (data: ReturnRequestData) => void | Promise<void> // 确认归还回调

  // ========== 变量类型注解 ==========
  // 差异化数量存储（核心：每个商品独立设置归还数量）
  let batchLendQuantities: Map<number | string, string> = new Map() // key: 库存ID, value: 归还数量
  let validationStates: Map<number | string, ValidationState> = new Map()    // 验证状态Map

  // 表单公共数据
  let operator: string = ''                // 操作人
  let remark: string = ''                  // 归还备注
  let lendTime: string = ''                // 归还时间
  let useAutoLendTime: boolean = true      // 【新增】是否自动生成归还时间（默认勾选）

  // 响应式变量先声明再赋值（Svelte TS兼容写法）
  let inventoryIds: (number | string)[] = []
  let confirmDisabled: boolean = false

  // 防抖计时器
  let timeFormatTimer: NodeJS.Timeout | null = null
  let quantityDebounceTimer: NodeJS.Timeout | null = null
  const DEBOUNCE_DELAY: number = 300

  // ========== 响应式逻辑 ==========
  // 实时提取选中商品的库存ID
  $: inventoryIds = selectedItems.map(item => item.库存ID)
  // 响应式判断确认按钮禁用状态 - 【修改】自动生成时不验证lendTime（不再包含归还数量上限校验）
  $: confirmDisabled = loading
    || !operator.trim()
    || (!useAutoLendTime && !validateTimeFormat(lendTime))
    || !validateAllQuantities()
    || selectedItems.length === 0

  // 初始化：模态框显示时重置数据
  $: if (show) {
    initModalData()
  }

  // ========== 核心函数类型注解 ==========
  // 计算商品可归还数量（保留：用于显示和提示，不再用于限制操作）
  function getAvailableLendQty(item: any): number {
    const totalStock = item.累计借出数量 || 0
    const borrowedQty = item.累计归还数量 || 0
    return Math.max(0, totalStock - borrowedQty) // 确保非负
  }

  // 初始化模态框数据 - 【修改】移除前端默认填充时间的逻辑
  function initModalData(): void {
    // 重置数量和验证状态
    batchLendQuantities = new Map()
    validationStates = new Map()

    // 为每个选中商品初始化默认归还数量为1（不再限制不超过可归还数量）
    selectedItems.forEach(item => {
      const defaultQty = '1' // 直接默认1，不再根据可归还数量调整为0
      batchLendQuantities.set(item.库存ID, defaultQty)
      validationStates.set(item.库存ID, validateQuantityInput(defaultQty, item))
    })

    // 【修改】自动生成时清空时间，不再默认填充
    if (useAutoLendTime) {
      lendTime = ''
    }
  }

  // 时间格式校验（复用原有逻辑，仅适配变量名）
  function validateTimeFormat(time: string): boolean {
    // 自动生成时直接返回true（无需验证）
    if (useAutoLendTime) return true

    if (!time.trim()) return false
    const timeRegex1 = /^\d{4}-\d{2}-\d{2} \d{2}$/          // YYYY-MM-DD HH
    const timeRegex2 = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/ // YYYY-MM-DD HH:MM:SS
    return timeRegex1.test(time) || timeRegex2.test(time)
  }

  // 校验单个商品的归还数量（核心修改：移除超过可归还数量的限制，仅保留明显提示，不影响有效性）
  function validateQuantityInput(value: string | null | undefined, item: any): ValidationState {
    // 1. 空值校验
    if (value === '' || value == null) {
      return { isValid: false, message: '归还数量不能为空', isOverLimit: false }
    }

    const numValue = Number(value)
    const availableQty = getAvailableLendQty(item) // 保留可归还数量计算，用于提示

    // 2. 非数字校验
    if (isNaN(numValue)) {
      return { isValid: false, message: '归还数量必须是数字', isOverLimit: false }
    }

    // 3. 非整数校验
    if (!Number.isInteger(numValue)) {
      return { isValid: false, message: '归还数量必须是整数', isOverLimit: false }
    }

    // 4. 非正数校验
    if (numValue <= 0) {
      return { isValid: false, message: '归还数量必须大于0', isOverLimit: false }
    }

    // 5. 核心修改：移除超过可归还数量的禁用逻辑，仅做明显提示，不影响isValid
    if (numValue > availableQty) {
      return {
        isValid: true, // 标记为有效，不影响提交操作
        message: `⚠️ 归还数量已超过可归还数量(${availableQty})，请注意核对！`,
        isOverLimit: true // 标记为超过限制，用于渲染醒目样式
      }
    }

    // 正常状态
    return { isValid: true, message: '', isOverLimit: false }
  }

  // 更新单个商品的数量验证状态
  function updateValidationState(itemId: number | string, value: string | null | undefined): void {
    const item = selectedItems.find(item => item.库存ID === itemId)
    if (!item) return
    validationStates.set(itemId, validateQuantityInput(value, item))
  }

  // 处理数量输入变化（防抖：移除自动修正超过最大值的逻辑，保留输入原样）
  function handleQuantityChange(itemId: number | string, value: string): void {
    const item = selectedItems.find(item => item.库存ID === itemId)
    if (!item) return

    // 移除：自动修正超过可归还数量的逻辑，保留用户输入的原始值
    batchLendQuantities.set(itemId, value)

    clearTimeout(quantityDebounceTimer)
    quantityDebounceTimer = setTimeout(() => {
      updateValidationState(itemId, value)
    }, DEBOUNCE_DELAY)
  }

  // 校验所有商品的数量是否合法（仅校验非空、数字、正整数等基础规则，超过可归还数量不算非法）
  function validateAllQuantities(): boolean {
    let allValid = true
    selectedItems.forEach(item => {
      const quantity = batchLendQuantities.get(item.库存ID)
      const validation = validateQuantityInput(quantity, item)
      if (!validation.isValid) {
        allValid = false
      }
      validationStates.set(item.库存ID, validation) // 同步最新验证状态（包含超过限制的提示）
    })
    return allValid
  }

  // 快速填充所有商品的归还数量（修改：移除自动调整为可归还数量的逻辑，超过仅提示）
  function quickFillAllQuantities(value: string | number): void {
    const numValue = Number(value)
    // 基础校验：有效正整数
    if (!numValue || numValue <= 0 || !Number.isInteger(numValue)) {
      showMessage('请输入有效的正整数', 'error')
      return
    }

    const newQuantities = new Map(batchLendQuantities)
    let hasOverLimit = false
    let overLimitMsg = ''

    selectedItems.forEach(item => {
      const availableQty = getAvailableLendQty(item)
      const fillValue = numValue // 直接使用用户输入值，不再自动调整为可归还数量

      // 记录超过可归还数量的商品，用于提示
      if (fillValue > availableQty && !hasOverLimit) {
        overLimitMsg = `商品 ${item.商品信息?.货号 || item.库存ID} 归还数量已超过可归还数量(${availableQty})，请注意核对！`
        hasOverLimit = true
      }

      newQuantities.set(item.库存ID, fillValue.toString())
      updateValidationState(item.库存ID, fillValue.toString())
    })

    batchLendQuantities = newQuantities

    // 明显提示：超过可归还数量的信息（警告级别，不影响操作）
    if (hasOverLimit) {
      showMessage(overLimitMsg, 'warning') // 使用warning级别，提示更醒目
    }
  }

  // 确认归还逻辑 - 【修改】适配自动生成时间的验证（超过可归还数量不阻止提交）
  function handleConfirm(): void {
    // 【新增防御性校验】确保 onConfirm 是函数，避免报错
    if (typeof onConfirm !== 'function') {
      showMessage('未配置确认归还的处理逻辑，请联系开发人员', 'error');
      console.error('onConfirm 必须是一个函数');
      return;
    }

    // 1. 操作人校验
    if (!operator.trim()) {
      showMessage('请填写操作人姓名', 'error')
      return
    }

    // 2. 归还时间校验 - 【修改】仅当不自动生成时验证
    if (!useAutoLendTime) {
      if (!lendTime.trim()) {
        showMessage('请填写归还时间', 'error')
        return
      }
      if (!validateTimeFormat(lendTime)) {
        showMessage('时间格式错误，请使用：YYYY-MM-DD HH（例：2025-12-11 14）或 YYYY-MM-DD HH:MM:SS（例：2025-12-11 14:30:00）', 'error')
        return
      }
    }

    // 3. 数量校验（仅校验基础规则，超过可归还数量不阻止）
    if (!validateAllQuantities()) {
      const errorMessages: string[] = []
      selectedItems.forEach(item => {
        const validation = validationStates.get(item.库存ID)
        if (validation && !validation.isValid) {
          errorMessages.push(`商品 ${item.商品信息?.货号 || item.库存ID}: ${validation.message}`)
        }
      })
      showMessage(errorMessages.slice(0, 3).join('；') + (errorMessages.length > 3 ? '...' : ''), 'error')
      return
    }

    // 4. 额外提示：汇总所有超过可归还数量的商品（醒目提示，不影响提交）
    const overLimitItems: string[] = []
    selectedItems.forEach(item => {
      const validation = validationStates.get(item.库存ID)
      if (validation && validation.isOverLimit) {
        overLimitItems.push(`商品 ${item.商品信息?.货号 || item.库存ID}（可归还：${getAvailableLendQty(item)}）`)
      }
    })
    if (overLimitItems.length > 0) {
      showMessage(`以下商品归还数量超过可归还数量：${overLimitItems.slice(0, 3).join('；')}${overLimitItems.length > 3 ? '...' : ''}，确认继续提交？`, 'warning')
    }

    // 5. 组装提交数据 - 【修改】自动生成时不传递lendTime
    const lendItems: ReturnItem[] = selectedItems.map(item => ({
      inventory_id: item.库存ID,
      quantity: parseInt(batchLendQuantities.get(item.库存ID) || '0')
    }))

    const requestData: ReturnRequestData = {
      return_items: lendItems,
      operator: operator.trim(),
      remark: remark.trim(),
      inventoryIds: inventoryIds
    }

    // 仅当不自动生成且有值时，添加lendTime字段
    if (!useAutoLendTime && lendTime.trim()) {
      requestData.lendTime = lendTime.trim()
    }

    // 执行父组件确认逻辑（即使有超过数量的商品，也正常提交）
    onConfirm(requestData)
  }

  // 关闭模态框（重置所有数据）- 【修改】重置自动生成开关
  function handleClose(): void {
    // 重置表单
    operator = ''
    remark = ''
    lendTime = ''
    useAutoLendTime = true       // 重置自动生成开关为默认值
    batchLendQuantities.clear()
    validationStates.clear()
    // 执行父组件关闭逻辑
    onClose()
  }

  // 组件销毁时清除防抖计时器
  onDestroy(() => {
    clearTimeout(timeFormatTimer)
    clearTimeout(quantityDebounceTimer)
  })

  // 【修复正则错误】formatTimeInput 函数
  function formatTimeInput(e: Event): void {
    // 自动生成时不执行格式化
    if (useAutoLendTime) return

    const target = e.target as HTMLInputElement
    clearTimeout(timeFormatTimer)
    timeFormatTimer = setTimeout(() => {
      let value = target.value.trim()
      // 核心修复：将 - 移到字符类末尾，避免非法范围
      value = value.replace(/[^\d: -]/g, '')
      if (value.length === 4) value += '-'
      if (value.length === 7) value += '-'
      if (value.length === 10) value += ' '
      if (value.length === 13) value += ':'
      if (value.length === 16) value += ':'
      if (value.length > 19) value = value.slice(0, 19)
      lendTime = value
    }, DEBOUNCE_DELAY)
  }
</script>

<div class="modal-overlay" class:show={show}>
  <div class="modal-content large-modal">
    <div class="modal-header">
      <h2>批量归还 ({selectedItems.length} 项)</h2>
      <button
        class="modal-close"
        on:click={handleClose}
        disabled={loading}
        aria-label="关闭批量归还弹窗"
      >
        ×
      </button>
    </div>

    <div class="modal-body">
      <form on:submit|preventDefault={handleConfirm}>
        <!-- 公共信息 -->
        <div class="form-section">
          <h3>公共信息</h3>
          <div class="form-row">
            <div class="form-group">
              <label for="lend_operator">操作人 *</label>
              <input
                id="lend_operator"
                type="text"
                bind:value={operator}
                placeholder="请输入操作人姓名"
                required
                disabled={loading}
                maxlength="20"
              />
            </div>
            <div class="form-group">
              <label for="lend_remark">备注</label>
              <input
                id="lend_remark"
                type="text"
                bind:value={remark}
                placeholder="请输入备注信息"
                disabled={loading}
                maxlength="200"
              />
            </div>
          </div>

          <!-- 【新增】自动生成时间复选框 -->
          <div class="form-group">
            <label class="checkbox-label">
              <input
                type="checkbox"
                bind:checked={useAutoLendTime}
                disabled={loading}
              />
              自动生成归还时间（由后端生成）
            </label>
          </div>

          <!-- 【修改】仅当不自动生成时显示时间输入框 -->
          {#if !useAutoLendTime}
            <div class="form-group">
              <label for="lend_out_time">归还时间 *</label>
              <input
                id="lend_out_time"
                type="text"
                bind:value={lendTime}
                on:input={formatTimeInput}
                placeholder="例：2025-12-11 14 或 2025-12-11 14:30:00"
                maxlength="19"
                disabled={loading}
              />
              <small class="form-hint">格式：YYYY-MM-DD HH（四位年+日期+小时），支持扩展：YYYY-MM-DD HH:MM:SS</small>
            </div>
          {/if}
        </div>

        <!-- 差异化归还数量设置 -->
        <div class="form-section">
          <div class="section-header">
            <h3>差异化归还数量设置</h3>
            <div class="quick-fill-section">
              <label>快速填充:</label>
              <input
                type="number"
                min="1"
                step="1"
                placeholder="统一数量"
                class="quick-fill-input"
                disabled={loading}
              />
              <button
                type="button"
                class="btn-quick-fill"
                on:click={(e) => {
                  const input = e.target.parentElement.querySelector('.quick-fill-input')
                  const value = input.value
                  quickFillAllQuantities(value)
                  input.value = '' // 清空输入框
                }}
                disabled={loading}
              >
                应用所有
              </button>
            </div>
          </div>

          <!-- 商品数量表格 - 核心修改：调整列顺序 -->
          <div class="batch-quantities-table">
            <div class="table-header">
              <div class="row">
                <!-- 调整后列顺序：1.商品信息(货号) 2.可归还数量 3.状态 4.归还数量 -->
                <div class="cell product-info">商品信息</div>
                <div class="cell available-quantity">可归还数量</div>
                <div class="cell status">状态</div>
                <div class="cell return-quantity">归还数量 *</div>
              </div>
            </div>
            <div class="table-body">
              {#each selectedItems as item (item.库存ID)}
                <div class="row" class:over-limit-row={validationStates.get(item.库存ID)?.isOverLimit}>
                  <!-- 同步调整表格主体列顺序，与表头对应 -->
                  <div class="cell product-info">
                    <div class="product-code">{item.商品信息?.货号 || item.库存ID}</div>
                    <div class="product-name">{item.商品信息?.商品名称 || ''}</div>
                    <div class="product-type">{item.商品信息?.类型 || '未分类'}</div>
                  </div>
                  <div class="cell available-quantity">
                    <span>{getAvailableLendQty(item) || 0}</span>
                  </div>
                  <div class="cell status">
                    <span class:status-borrowed={item.状态 === '已归还'}>
                      {item.状态 || '正常'}
                    </span>
                  </div>
                  <div class="cell return-quantity">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={batchLendQuantities.get(item.库存ID) || ''}
                      placeholder="请输入归还数量"
                      class:quantity-error={!validationStates.get(item.库存ID)?.isValid && batchLendQuantities.get(item.库存ID)}
                      class:quantity-over-limit={validationStates.get(item.库存ID)?.isOverLimit && batchLendQuantities.get(item.库存ID)}
                      on:input={(e) => handleQuantityChange(item.库存ID, e.target.value)}
                      disabled={loading}
                    />
                    {#if !validationStates.get(item.库存ID)?.isValid && batchLendQuantities.get(item.库存ID)}
                      <div class="error-text">{validationStates.get(item.库存ID).message}</div>
                    {:else if validationStates.get(item.库存ID)?.isOverLimit && batchLendQuantities.get(item.库存ID)}
                      <!-- 醒目提示：超过可归还数量的信息（红色加粗，带背景） -->
                      <div class="over-limit-text">{validationStates.get(item.库存ID).message}</div>
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn-outline" on:click={handleClose} disabled={loading}>
            取消
          </button>
          <button type="submit" class="btn-primary" disabled={confirmDisabled || loading}>
            {loading ? '处理中...' : `确认批量归还 (${selectedItems.length})`}
          </button>
        </div>
      </form>
    </div>
  </div>
</div>

<style>
  /* 基础模态框样式 */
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
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.3s ease;
  }

  .modal-overlay.show {
    opacity: 1;
    pointer-events: auto;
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
    font-size: 1.3rem;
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
    transition: color 0.3s ease;
  }

  .modal-close:hover:not(:disabled) {
    color: #e74c3c;
  }

  .modal-close:disabled {
    opacity: 0.6;
    cursor: not-allowed;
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

  /* 【新增】复选框标签样式 */
  .checkbox-label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    font-weight: 500;
    color: #555;
  }

  .checkbox-label input {
    width: auto;
    margin: 0;
  }

  .form-hint {
    display: block;
    margin-top: 5px;
    font-size: 12px;
    color: #999;
  }

  input, select, textarea {
    width: 100%;
    padding: 8px 12px;
    border: 2px solid #e0e0e0;
    border-radius: 8px;
    font-size: 14px;
    transition: border-color 0.3s ease;
  }

  input:focus, select:focus, textarea:focus {
    outline: none;
    border-color: #3498db;
  }

  /* 差异化数量表格样式 - 核心修改：调整网格布局比例，适配新列顺序 */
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

  .btn-quick-fill:hover:not(:disabled) {
    background: #218838;
  }

  .btn-quick-fill:disabled {
    opacity: 0.6;
    cursor: not-allowed;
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
    /* 调整网格比例，适配新列顺序：商品信息(2fr) → 可归还数量(1fr) → 状态(1fr) → 归还数量(1.5fr) */
    display: grid;
    grid-template-columns: 2fr 1fr 1fr 1.5fr;
    gap: 1px;
    background: #f8f9fa;
  }

  .row:not(:last-child) {
    border-bottom: 1px solid #e0e0e0;
  }

  /* 【新增】超过可归还数量的行样式（醒目背景） */
  .row.over-limit-row {
    background: #fff8f8;
  }

  .row.over-limit-row .cell {
    background: #fff8f8;
  }

  .table-body .row.over-limit-row:nth-child(even) .cell {
    background: #fff0f0;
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

  .product-name {
    font-size: 13px;
    color: #555;
  }

  .product-type {
    font-size: 12px;
    color: #7f8c8d;
  }

  /* 新增：可归还数量单元格样式，居中对齐 */
  .available-quantity {
    justify-content: center;
    font-weight: 500;
  }

  .borrowed-quantity {
    justify-content: center;
    font-weight: 500;
  }

  .return-quantity {
    flex-direction: column;
    align-items: stretch;
    gap: 5px;
  }

  .return-quantity input {
    padding: 6px;
    font-size: 13px;
  }

  /* 【修改】移除数量禁用样式，不再限制可归还数量为0时的输入 */
  .quantity-error {
    border-color: #e74c3c !important;
    background-color: #fdf2f2;
  }

  /* 【新增】超过可归还数量的输入框样式（醒目橙色边框，区分普通错误） */
  .quantity-over-limit {
    border-color: #ff7849 !important;
    background-color: #fff8f5 !important;
  }

  .error-text {
    color: #e74c3c;
    font-size: 11px;
  }

  /* 【新增】超过可归还数量的提示文本样式（红色加粗，带背景，醒目直观） */
  .over-limit-text {
    color: #d93025;
    font-size: 12px;
    font-weight: bold;
    background: #fef0f0;
    padding: 4px 8px;
    border-radius: 4px;
    border-left: 3px solid #d93025;
    margin-top: 4px;
    width: 100%;
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 25px;
    padding-top: 20px;
    border-top: 1px solid #eee;
  }

  .btn-outline, .btn-primary {
    padding: 8px 16px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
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

  .btn-primary {
    background: #3498db;
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: #2980b9;
    transform: translateY(-1px);
  }

  .btn-outline:disabled, .btn-primary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }

  .status-borrowed {
    color: #e74c3c;
    font-weight: bold;
  }

  /* 响应式调整 */
  @media (max-width: 768px) {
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

    .row {
      grid-template-columns: 1fr;
    }

    .cell {
      min-height: 50px;
    }
  }
</style>