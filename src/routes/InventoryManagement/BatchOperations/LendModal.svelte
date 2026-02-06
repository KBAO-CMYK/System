<script lang="ts">
  import { onMount } from 'svelte'

  // ========== 接口定义 ==========
  /** 验证状态接口 */
  interface ValidationState {
    isValid: boolean;
    message: string;
  }

  /** 借出表单数据接口 - 保留时间相关属性 */
  interface LendForm {
    operator: string;
    remark: string;
    use_auto_out_time: boolean;
    out_time: string;
  }

  /** 新增：批量借出CSV记录接口（对应指定导出字段） */
  interface BatchLendCSVRecord {
    商品编号: string;
    类型: string;
    借出数量: number;
    规格: string;
    颜色: string;
    楼层: string | number;
    架号: string;
    框号: string;
    包号: string;
    操作时间: string;
  }

  // ========== 导出Props类型注解 ==========
  export let show: boolean = false
  export let loading: boolean = false
  export let selectedItems: any[] = []
  export let showMessage: (msg: string, type: string) => void
  export let onClose: () => void
  export let onConfirm: (data: any) => void | Promise<void>
  export let getRealTimeStock: ((inventoryId: number | string) => number) | null = null

  // ========== 变量类型注解 ==========
  // 缓存计算结果
  let currentStockCache: Map<number | string, number> = new Map()

  // 替换Map为普通对象存储差异化数量（解决响应式渲染问题）
  let batchLendQuantities: Record<number | string, string | number> = {}
  let validationStates: Map<number | string, ValidationState> = new Map()

  // 表单数据 - 保留时间相关属性
  let lendForm: LendForm = {
    operator: '',
    remark: '',
    use_auto_out_time: true,
    out_time: ''
  }

  // 快速填充输入框绑定值（替代DOM查询）
  let quickFillValue: string = ''

  // ========== 新增：自定义导出确认模态框相关变量 ==========
  let showExportConfirm: boolean = false // 控制导出确认模态框显示/隐藏
  // 缓存批量操作成功后的核心数据（避免模态框确认时数据丢失导致CSV为空）
  let cachedLendData: {
    items: any[];
    quantities: Record<number | string, string | number>;
    operateTime: string;
  } = {
    items: [],
    quantities: {},
    operateTime: ''
  }

  // ========== 响应式变量先声明+类型注解，再赋值 ==========
  let inventoryIds: (number | string)[] = []
  let lendButtonDisabled: boolean = false
  let lendButtonTitle: string = ''

  // 响应式赋值（Svelte正确写法）
  $: inventoryIds = selectedItems.map(item => item.库存ID)
  $: lendButtonDisabled = loading || selectedItems.length === 0
  $: lendButtonTitle = selectedItems.length === 0 ? '请先选择要借出的商品' : `批量借出 ${selectedItems.length} 个商品`

  // ========== 核心函数类型注解 ==========
  // 【核心修复】导出本地库存更新函数（对齐出库逻辑）
  export function updateLocalStock(inventoryId: number | string, lendQuantity: number): void {
    if (getRealTimeStock) {
      // 清空缓存，下次重新获取实时库存
      currentStockCache.delete(inventoryId)
    } else {
      // 1. 更新缓存中的库存数量
      const currentStock = currentStockCache.get(inventoryId)
      if (currentStock !== undefined) {
        currentStockCache.set(inventoryId, currentStock - lendQuantity)
      }

      // 2. 关键：解构生成新对象，触发Svelte响应式
      const index = selectedItems.findIndex(item => item.库存ID === inventoryId)
      if (index > -1) {
        const item = selectedItems[index]
        selectedItems[index] = {
          ...item,
          当前库存数量: (item.当前库存数量 || getCurrentStock(item)) - lendQuantity,
          累计出库数量: (item.累计出库数量 || 0) + lendQuantity,
          状态: '已借出'
        }
      }
    }
  }

  // 获取当前库存数量（优化版）
  function getCurrentStock(item: any): number {
    if (getRealTimeStock) {
      const realTimeStock = getRealTimeStock(item.库存ID)
      currentStockCache.set(item.库存ID, realTimeStock)
      return realTimeStock
    }

    if (currentStockCache.has(item.库存ID)) {
      return currentStockCache.get(item.库存ID)!
    }

    let stock = item.当前库存数量 || item.库存数量 || 0
    if (!item.当前库存数量 && !item.库存数量) {
      const inQty = item.累计入库数量 || 0
      const outQty = item.累计出库数量 || 0
      stock = inQty - outQty
    }

    currentStockCache.set(item.库存ID, stock)
    return stock
  }

  // 智能格式化时间输入 - 保留（用于手动输入格式化）
  function formatTimeInput(e: Event): void {
    const target = e.target as HTMLInputElement
    let value = target.value.trim()
    value = value.replace('T', ' ').replace(/[^\d\-\:\s]/g, '')

    // 处理日期部分
    if (value.length >= 4 && !value.includes('-')) {
      value = `${value.slice(0, 4)}-${value.slice(4)}`
    }
    if (value.length >= 7 && value.slice(5, 7) !== '-') {
      value = `${value.slice(0, 7)}-${value.slice(7)}`
    }
    if (value.length >= 10 && !value.includes(' ')) {
      value = `${value.slice(0, 10)} ${value.slice(10)}`
    }
    if (value.includes(' ') && value.split(' ')[1].length >= 2 && !value.split(' ')[1].includes(':')) {
      const [datePart, timePart] = value.split(' ')
      value = `${datePart} ${timePart.slice(0, 2)}:${timePart.slice(2)}`
    }
    if (value.length > 19) {
      value = value.slice(0, 19)
    }

    // 小时/分钟范围校验
    if (value.includes(' ')) {
      const [datePart, timePart] = value.split(' ')
      if (timePart.includes(':')) {
        const [hh, mm, ss] = timePart.split(':')
        const hour = parseInt(hh)
        const minute = parseInt(mm || 0)
        const second = parseInt(ss || 0)

        if (!isNaN(hour) && hour > 23) value = `${datePart} 23:${mm}:${ss}`
        if (!isNaN(minute) && minute > 59) value = `${datePart} ${hh}:59:${ss}`
        if (!isNaN(second) && second > 59) value = `${datePart} ${hh}:${mm}:59`
      } else {
        const hour = parseInt(timePart)
        if (!isNaN(hour) && hour > 23) value = `${datePart} 23`
      }
    }

    lendForm.out_time = value
  }

  // 快速填充所有商品的借出数量（适配普通对象）
  function quickFillAllQuantities(value: string | number): void {
    const numValue = Number(value)
    if (!numValue || numValue <= 0 || !Number.isInteger(numValue)) {
      showMessage('请输入有效的正整数（如1、5、10）', 'error');
      return
    }

    console.log('选中商品数量：', selectedItems.length);
    console.log('选中商品详情：', selectedItems);

    // 复制原对象（避免直接修改，触发响应式）
    const newQuantities = { ...batchLendQuantities };
    selectedItems.forEach(item => {
      console.log('商品库存ID：', item.库存ID, '要填充的值：', numValue);
      newQuantities[item.库存ID] = numValue; // 对象赋值
      updateValidationState(item.库存ID, numValue);
    })

    console.log('填充后的数量对象：', newQuantities);
    batchLendQuantities = newQuantities; // 重新赋值触发响应式
    console.log('最终的batchLendQuantities：', batchLendQuantities);
  }

  // 【核心修改】验证数量输入 - 库存<0时允许借出数量大于库存
  function validateQuantityInput(value: string | number | null | undefined, item: any): ValidationState {
    // 输入过程中空值/未填写：暂时标记为有效，避免误提示
    if (value === '' || value == null || value === undefined) {
      return { isValid: true, message: '' }
    }

    const numValue = Number(value)
    if (isNaN(numValue)) {
      return { isValid: false, message: '借出数量必须是数字' }
    }

    if (!Number.isInteger(numValue)) {
      return { isValid: false, message: '借出数量必须是整数' }
    }

    if (numValue <= 0) {
      return { isValid: false, message: '借出数量必须大于0' }
    }

    const currentStock = getCurrentStock(item)
    // 核心修改：只有库存≥0时才限制借出数量不超过库存，库存<0时允许超出
    if (currentStock >= 0 && numValue > currentStock) {
      return {
        isValid: false,
        message: `借出数量不能超过当前库存 (${currentStock})`
      }
    }

    // 库存为负数时给出友好提示（不影响验证通过）
    if (currentStock < 0) {
      return {
        isValid: true,
        message: `当前库存为负数 (${currentStock})，允许借出数量大于库存`
      }
    }

    return { isValid: true, message: '' }
  }

  // 更新验证状态
  function updateValidationState(itemId: number | string, value: string | number | null | undefined): void {
    const item = selectedItems.find(item => item.库存ID === itemId)
    if (!item) return

    validationStates.set(itemId, validateQuantityInput(value, item))
  }

  // 处理数量输入变化（优化：去掉防抖，实时验证，解决手动输入空值提示问题）
  function handleQuantityChange(itemId: number | string, value: string | number): void {
    // 空值处理：输入框清空时赋值为空字符串，避免undefined
    const finalValue = value === '' ? '' : value
    // 实时更新数量（双向绑定已同步，这里兜底触发响应式）
    batchLendQuantities = {
      ...batchLendQuantities,
      [itemId]: finalValue
    }
    // 实时验证，不延迟
    updateValidationState(itemId, finalValue)
  }

  // 验证批量借出数据（保留时间验证逻辑）
  function validateBatchLend(): boolean {
    try {
      // 前置判断：是否有选中商品
      if (selectedItems.length === 0) {
        showMessage('无选中的借出商品', 'warning')
        return false
      }

      // 验证操作人
      if (!lendForm.operator.trim()) {
        throw new Error('请填写操作人')
      }

      // 保留时间验证：仅当不勾选自动生成时验证
      if (!lendForm.use_auto_out_time) {
        if (!lendForm.out_time.trim()) {
          throw new Error('请填写借出时间')
        }
        const timeRegex1 = /^\d{4}-\d{2}-\d{2} \d{2}$/
        const timeRegex2 = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
        if (!timeRegex1.test(lendForm.out_time) && !timeRegex2.test(lendForm.out_time)) {
          throw new Error('时间格式错误，请使用：YYYY-MM-DD HH 或 YYYY-MM-DD HH:MM:SS')
        }
      }

      // 批量验证数量
      let hasError = false
      const errorMessages: string[] = []

      selectedItems.forEach(item => {
        const quantity = batchLendQuantities[item.库存ID]
        // 提交时强制验证空值（核心：解决手动输入空值提交问题）
        if (quantity === '' || quantity == null || quantity === undefined) {
          errorMessages.push(`商品 ${item.商品信息?.货号 || item.库存ID}: 借出数量不能为空`)
          hasError = true
          return // 跳过后续验证
        }
        // 原有数值验证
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

  // 准备批量借出请求数据（核心修改：自动生成时不传out_time，由后端处理）
  function prepareBatchLendData(): any {
    const lendItems = selectedItems.map(item => ({
      inventory_id: item.库存ID,
      quantity: parseInt(batchLendQuantities[item.库存ID] as string) // 读取对象属性
    }))

    const requestData = {
      lend_items: lendItems,
      operator: lendForm.operator,
      remark: lendForm.remark
    }

    // 【核心修改】仅当不勾选自动生成且有输入时，才传递out_time给后端
    if (!lendForm.use_auto_out_time && lendForm.out_time) {
      requestData.out_time = lendForm.out_time
    }
    // 勾选自动生成时，不传递out_time，由后端自动生成

    return requestData
  }

  // ========== 修复+优化：CSV相关工具方法（解决空CSV问题） ==========
  /**
   * 通用CSV文件下载（解决中文乱码，兼容主流浏览器）
   */
  function downloadLendCSVFile(csvContent: string, filename: string): void {
    // 先判断CSV内容是否为空，避免下载空文件
    if (!csvContent || csvContent.trim() === '') {
      showMessage('无有效数据可导出为CSV', 'warning')
      return
    }

    // UTF-8 BOM头解决中文乱码
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF])
    const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' })

    // 创建下载链接
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)

    link.href = url
    link.download = filename
    link.style.display = 'none'

    document.body.appendChild(link)
    link.click()

    // 清理资源
    setTimeout(() => {
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }, 100)
  }

  /**
   * 转换批量借出记录为指定格式CSV内容（修复空数据遍历问题）
   */
  function convertBatchLendToCSV(records: BatchLendCSVRecord[]): string {
    // 双重判断：避免传入空数组或undefined
    if (!records || !Array.isArray(records) || records.length === 0) {
      console.warn('CSV转换失败：无有效记录数据', records)
      return ''
    }

    // CSV表头（严格按照要求顺序，固定不变）
    const headers = [
      '商品编号', '类型', '借出数量', '规格', '颜色',
      '楼层', '架号', '框号', '包号', '操作时间'
    ]

    // CSV值转义（处理特殊字符，避免格式错乱，优化兜底逻辑）
    const escapeCSVValue = (value: any) => {
      if (value === undefined || value === null || value === NaN) return ''
      let strValue = String(value).trim()
      // 处理逗号、双引号、换行、回车
      if (strValue.includes(',') || strValue.includes('"') ||
          strValue.includes('\n') || strValue.includes('\r')) {
        return `"${strValue.replace(/"/g, '""')}"`
      }
      return strValue
    }

    // 组装CSV内容（确保遍历有效数据）
    const csvRows = [headers.join(',')]
    records.forEach(record => {
      const row = [
        escapeCSVValue(record.商品编号),
        escapeCSVValue(record.类型),
        escapeCSVValue(record.借出数量),
        escapeCSVValue(record.规格),
        escapeCSVValue(record.颜色),
        escapeCSVValue(record.楼层),
        escapeCSVValue(record.架号),
        escapeCSVValue(record.框号),
        escapeCSVValue(record.包号),
        escapeCSVValue(record.操作时间)
      ]
      csvRows.push(row.join(','))
    })

    const csvContent = csvRows.join('\n')
    console.log('生成的CSV内容：', csvContent)
    return csvContent
  }

  /**
   * 构建批量借出CSV记录（核心修复：使用缓存数据，优化属性提取，避免数据丢失）
   */
  function buildBatchLendCSVRecords(): BatchLendCSVRecord[] {
    // 从缓存中获取数据（避免模态框确认时原数据被清空）
    const { items, quantities, operateTime } = cachedLendData

    // 详细日志：排查缓存数据
    console.log('读取缓存数据：', {
      itemsLength: items?.length,
      quantities: quantities,
      operateTime: operateTime
    })

    // 判断缓存数据是否有效
    if (!items || !Array.isArray(items) || items.length === 0) {
      console.warn('CSV构建失败：无缓存的借出商品数据，缓存items为空或无效')
      return []
    }
    if (!quantities || typeof quantities !== 'object') {
      console.warn('CSV构建失败：缓存的借出数量数据无效')
      return []
    }

    // 组装每条记录（优化属性提取路径，增加多层兜底）
    return items.map(item => {
      // 多层兜底：避免属性不存在导致取值失败
      const productInfo = item.商品信息 || {}
      const featureInfo = productInfo.特征信息 || item.特征信息 || {}
      const locationInfo = item.位置信息 || {}
      const inventoryId = item.库存ID || item.id || ''

      // 确保借出数量有效（转换为数字，兜底为0）
      const lendQuantityRaw = quantities[inventoryId] || '0'
      const lendQuantity = parseInt(String(lendQuantityRaw).trim()) || 0

      return {
        商品编号: productInfo.货号 || productInfo.商品编号 || inventoryId || '未知编号',
        类型: productInfo.类型 || productInfo.商品类型 || '未分类',
        借出数量: lendQuantity,
        规格: featureInfo.规格 || '',
        颜色: featureInfo.颜色 || '',
        楼层: locationInfo.楼层 || '',
        架号: locationInfo.架号 || '',
        框号: locationInfo.框号 || '',
        包号: locationInfo.包号 || '',
        操作时间: operateTime || new Date().toLocaleString()
      } as BatchLendCSVRecord
    })
  }

  /**
   * 导出本次批量借出CSV（整合构建+转换+下载流程）
   */
  function exportBatchLendCSV(): void {
    try {
      const csvRecords = buildBatchLendCSVRecords()
      const csvContent = convertBatchLendToCSV(csvRecords)

      // 构建文件名（保持风格一致，避免空文件名）
      const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
      const timeStr = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
      const recordCount = csvRecords.length || 0
      const filename = `批量借出记录_${timestamp}_${timeStr}_${recordCount}条.csv`

      // 下载CSV
      downloadLendCSVFile(csvContent, filename)

      // 导出成功提示（如果有有效数据）
      if (csvRecords.length > 0) {
        showMessage(`成功导出 ${csvRecords.length} 条批量借出记录`, 'success')
      }
    } catch (error) {
      console.error('导出批量借出CSV失败:', error)
      showMessage('导出批量借出记录失败，请查看控制台日志', 'error')
    } finally {
      // 导出完成后隐藏确认模态框
      showExportConfirm = false
    }
  }

  // ========== 新增：自定义导出确认模态框相关方法 ==========
  /**
   * 关闭导出确认模态框（不执行导出）
   */
  function closeExportConfirm(): void {
    showExportConfirm = false
  }

  /**
   * 确认导出（执行CSV导出并关闭模态框）
   */
  function confirmExportCSV(): void {
    exportBatchLendCSV()
  }

  // ========== 核心修复：handleConfirm（确保缓存数据有效赋值） ==========
  async function handleConfirm(): Promise<void> {
    // 第一步：先验证批量借出数据（含选中商品判断）
    if (!validateBatchLend()) return

    // 第二步：提前备份核心数据（避免onConfirm执行过程中数据被修改）
    const backupSelectedItems = [...selectedItems] // 浅拷贝数组（足够应对当前场景，避免深拷贝失败）
    const backupBatchQuantities = { ...batchLendQuantities } // 浅拷贝数量对象
    let backupOperateTime = lendForm.out_time.trim()

    // 格式化备用操作时间（与表单逻辑对齐）
    if (lendForm.use_auto_out_time || !backupOperateTime) {
      const now = new Date()
      const date = now.toISOString().slice(0, 10)
      const time = now.toTimeString().slice(0, 8)
      backupOperateTime = `${date} ${time}`
    }

    // 第三步：准备请求数据并执行批量借出操作
    const requestData = prepareBatchLendData()

    try {
      // 执行批量借出确认（支持同步/异步函数）
      await Promise.resolve(onConfirm(requestData))

      // 第四步：批量操作成功后，赋值缓存数据（关键：使用备份数据，确保数据有效）
      // 前置判断：备份数据是否有效
      if (backupSelectedItems.length === 0) {
        showMessage('批量操作成功，但无有效商品数据可缓存', 'warning')
        handleClose()
        return
      }

      // 赋值缓存（使用备份数据，避免原数据被清空/修改）
      cachedLendData = {
        items: backupSelectedItems, // 使用提前备份的选中商品（浅拷贝，避免深拷贝问题）
        quantities: backupBatchQuantities, // 使用提前备份的借出数量
        operateTime: backupOperateTime
      }

      // 详细日志：确认缓存赋值结果
      console.log('缓存数据赋值完成：', {
        cachedItemsLength: cachedLendData.items.length,
        cachedQuantities: cachedLendData.quantities,
        cachedOperateTime: cachedLendData.operateTime
      })

      // 第五步：显示自定义导出确认模态框（替代原生window.confirm）
      showExportConfirm = true

    } catch (error) {
      // 操作失败时不弹出CSV导出询问，仅提示错误
      console.error('批量借出操作失败:', error)
      showMessage((error as Error).message || '批量借出操作失败', 'error')
    }
  }

  // 关闭模态框重置表单
  function handleClose(): void {
    // 重置表单数据
    lendForm = {
      operator: '',
      remark: '',
      use_auto_out_time: true,
      out_time: ''
    }
    batchLendQuantities = {} // 清空对象
    validationStates.clear()
    currentStockCache.clear()
    quickFillValue = '' // 清空快速填充输入框

    // 重置导出相关缓存和模态框
    showExportConfirm = false
    cachedLendData = { items: [], quantities: {}, operateTime: '' }

    onClose()
  }

  // 监听show状态，初始化数据
  $: if (show) {
    // 清空缓存，确保获取最新数据
    currentStockCache.clear()
    batchLendQuantities = {} // 清空对象（替代Map.clear）
    validationStates = new Map()

    // 初始化每个商品的借出数量为1（对象赋值）
    selectedItems.forEach(item => {
      batchLendQuantities[item.库存ID] = '1' // 对象属性赋值
      validationStates.set(item.库存ID, { isValid: true, message: '' })
    })

    // 【核心修改】移除前端自动生成时间的逻辑，仅重置时间输入框
    lendForm.out_time = ''
  }
</script>

<!-- 原有批量借出模态框 -->
<div class="modal-overlay" class:show={show}>
  <div class="modal-content large-modal" on:click|stopPropagation>
    <div class="modal-header">
      <h2>批量借出 ({selectedItems.length} 项)</h2>
      <button class="modal-close" on:click={handleClose} disabled={loading}>×</button>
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
                bind:value={lendForm.operator}
                placeholder="请输入操作人姓名"
                required
                disabled={loading}
              />
            </div>
            <div class="form-group">
              <label for="lend_remark">备注</label>
              <input
                id="lend_remark"
                type="text"
                bind:value={lendForm.remark}
                placeholder="请输入备注信息"
                disabled={loading}
              />
            </div>
          </div>

          <!-- 保留手动输入时间的UI -->
          <div class="form-group">
            <label class="checkbox-label">
              <input
                type="checkbox"
                bind:checked={lendForm.use_auto_out_time}
                disabled={loading}
              />
              自动生成借出时间（由后端生成）
            </label>
          </div>

          {#if !lendForm.use_auto_out_time}
            <div class="form-group">
              <label for="lend_out_time">借出时间 *</label>
              <input
                id="lend_out_time"
                type="text"
                bind:value={lendForm.out_time}
                on:input={formatTimeInput}
                placeholder="例：2025-12-11 14 或 2025-12-11 14:30:00"
                maxlength="19"
                disabled={loading}
              />
              <small class="form-hint">格式：YYYY-MM-DD HH（四位年+日期+小时），支持扩展：YYYY-MM-DD HH:MM:SS</small>
            </div>
          {/if}
        </div>

        <div class="form-section">
          <!-- 模块头部：标题 + 快速填充功能区 -->
          <div class="section-header">
            <h3>差异化归还数量设置</h3>
            <!-- 快速填充子容器：标签 + 输入框 + 应用按钮 -->
            <div class="quick-fill-section">
              <label>快速填充:</label>
              <!-- 数字输入框：限定正整数，加载中禁用（双向绑定） -->
              <input
                type="number"
                min="1"
                step="1"
                placeholder="统一数量"
                class="quick-fill-input"
                disabled={loading}
                bind:value={quickFillValue}
              />
              <!-- 应用所有按钮：点击触发批量填充，加载中禁用 -->
              <button
                type="button"
                class="btn-quick-fill"
                on:click={() => {
                  quickFillAllQuantities(quickFillValue);
                  quickFillValue = ''; // 清空绑定值，自动同步到输入框
                }}
                disabled={loading || !quickFillValue}
              >
                应用所有
              </button>
            </div>
          </div>

          <!-- 商品列表：动态key强制重渲染 -->
          <div class="batch-quantities-table">
            <div class="table-header">
              <div class="row">
                <div class="cell product-info">商品信息</div>
                <div class="cell current-stock">当前库存</div>
                <div class="cell status">状态</div>
                <div class="cell lend-quantity">借出数量 *</div>
              </div>
            </div>
            <div class="table-body">
              <!-- 动态key：数量变化时强制重渲染输入框 -->
              {#each selectedItems as item (item.库存ID + '-' + JSON.stringify(batchLendQuantities[item.库存ID]))}
                <div class="row">
                  <div class="cell product-info">
                    <div class="product-code">
                      {item.商品信息?.货号 || item.库存ID}
                    </div>
                    <div class="product-name">
                      {item.商品信息?.商品名称 || ''}
                    </div>
                    <div class="product-type">
                      {item.商品信息?.类型 || '未分类'}
                    </div>
                  </div>
                  <div class="cell current-stock">
                    <!-- 强制重新渲染库存数值 -->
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
                    <span class:status-out={item.状态 === '已出库' || item.状态 === '已借出'}>
                      {item.状态 || '正常'}
                    </span>
                  </div>
                  <div class="cell lend-quantity">
                    <!-- 核心修改：动态max限制 + 占位符提示 -->
                    <input
                      type="number"
                      min="1"
                      step="1"
                      max={getCurrentStock(item) >= 0 ? getCurrentStock(item) : ''}
                      bind:value={batchLendQuantities[item.库存ID]}
                      placeholder={
                        getCurrentStock(item) >= 0
                          ? `最大 ${getCurrentStock(item)}`
                          : `当前库存为负数 (${getCurrentStock(item)})，可输入任意正整数`
                      }
                      class:quantity-error={!validationStates.get(item.库存ID)?.isValid && batchLendQuantities[item.库存ID] !== undefined}
                      on:input={(e) => handleQuantityChange(item.库存ID, e.target.value)}
                      disabled={loading}
                    />
                    <!-- 错误/提示文本：区分错误和友好提示 -->
                    {#if validationStates.get(item.库存ID)?.message}
                      <div
                        class:error-text={!validationStates.get(item.库存ID)?.isValid}
                        class:hint-text={validationStates.get(item.库存ID)?.isValid}
                      >
                        {validationStates.get(item.库存ID).message}
                      </div>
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
          <button type="submit" class="btn-primary" disabled={lendButtonDisabled || loading}>
            {loading ? `处理中...` : `确认批量借出 (${selectedItems.length})`}
          </button>
        </div>
      </form>
    </div>
  </div>
</div>

<!-- 新增：自定义导出确认模态框（与原有UI风格统一） -->
<div class="modal-overlay" class:show={showExportConfirm}>
  <div class="modal-content" style="max-width: 400px;" on:click|stopPropagation>
    <div class="modal-header">
      <h2>导出确认</h2>
      <button class="modal-close" on:click={closeExportConfirm}>×</button>
    </div>
    <div class="modal-body" style="text-align: center; padding: 30px 25px;">
      <p style="font-size: 14px; color: #555; margin-bottom: 25px;">
        批量借出操作成功，是否导出本次操作的CSV记录？
      </p>
      <div class="modal-actions" style="justify-content: center; gap: 15px;">
        <button type="button" class="btn-outline" on:click={closeExportConfirm}>
          取消
        </button>
        <button type="button" class="btn-primary" on:click={confirmExportCSV}>
          确认导出
        </button>
      </div>
    </div>
  </div>
</div>

<style>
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

  .checkbox-label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }

  .checkbox-label input {
    width: auto;
  }

  /* 差异化数量表格样式 */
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

  .product-name {
    font-size: 13px;
    color: #555;
  }

  .product-type {
    font-size: 12px;
    color: #7f8c8d;
  }

  .current-stock {
    justify-content: center;
    font-weight: 500;
  }

  /* 库存样式优化 */
  .stock-low {
    color: #fd7e14;
    font-weight: bold;
  }

  .stock-negative {
    color: #dc3545;
    font-weight: bold;
  }

  .lend-quantity {
    flex-direction: column;
    align-items: stretch;
    gap: 5px;
  }

  .lend-quantity input {
    padding: 6px;
    font-size: 13px;
  }

  .quantity-error {
    border-color: #e74c3c !important;
    background-color: #fdf2f2;
  }

  /* 区分错误文本和提示文本 */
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

  .status-out {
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