<script lang="ts">
  // 导入必要依赖（路径与原组件保持一致）
  import { handleApiError } from '../../../lib/api'
  import ExportCsvUtils, { type StockOutRecord } from '../../../lib/allutils/ExportCsvUtils.svelte'

  // ========== 导出Props类型注解（从父组件InventoryManagement接收） ==========
  export let selectedItems: any[] = []
  export let loading: boolean = false // 导出功能专属loading（建议与批量出库loading区分）
  export let showMessage: (msg: string, type: string) => void = () => {}
  export let getRealTimeStock: ((inventoryId: number | string) => number) | null = null

  // ========== 状态变量类型注解 ==========
  // CSV导出工具组件实例（用于调用其暴露的方法）
  let exportCsvUtils: ExportCsvUtils

  // ========== 响应式变量类型注解 ==========
  // 导出按钮禁用状态（无选中项或正在导出时禁用）
  $: exportButtonDisabled = loading || selectedItems.length === 0
  $: exportButtonTitle = selectedItems.length === 0 ? '请先选择要导出的商品' : `导出选中 ${selectedItems.length} 个商品`

  // ========== 核心函数：获取当前库存（与原组件逻辑一致，用于CSV导出时填充库存数据） ==========
  function getCurrentStock(item: any): number {
    // 1. 优先使用实时库存函数获取后端计算后的最新库存
    if (getRealTimeStock) {
      return getRealTimeStock(item.库存ID)
    }

    // 2. 直接读取原始字段值，不做额外计算
    return item.库存数量 || 0
  }

  // ========== 核心函数：处理选中商品导出CSV（迁移自原组件） ==========
  async function handleExportSelectedCSV() {
    if (selectedItems.length === 0) {
      showMessage('请先选择要导出的商品', 'warning')
      return
    }

    try {
      await exportCsvUtils.exportSelectedCSV(
        selectedItems,
        getCurrentStock,
        loading,
        (newLoading: boolean) => {
          loading = newLoading // 同步更新loading状态到父组件
        }
      )
    } catch (error) {
      console.error('导出选中商品错误:', error)
      showMessage(handleApiError(error, '导出选中商品请求失败'), 'error')
    }
  }
</script>

<!-- ========== 模板：导出选中按钮（与原组件样式布局对齐） ========== -->
<div class="export-selected-container">
  <button
    class="btn-secondary"
    on:click={handleExportSelectedCSV}
    disabled={exportButtonDisabled}
    title={exportButtonTitle}
  >
    {loading ? '导出中...' : `导出选中 (${selectedItems.length})`}
  </button>
</div>

<!-- ========== 隐藏渲染CSV导出工具组件（仅调用方法） ========== -->
<ExportCsvUtils
  bind:this={exportCsvUtils}
  {showMessage}
  handleApiError={handleApiError}
/>

<style>
  /* 复用原组件的按钮样式，保持UI一致性 */
  .export-selected-container {
    display: inline-block;
  }

  .btn-secondary {
    padding: 8px 16px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
    background: #95a5a6;
    color: white;
  }

  .btn-secondary:hover:not(:disabled) {
    background: #7f8c8d;
    transform: translateY(-1px);
  }

  .btn-secondary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }

  .btn-secondary.disabled {
    background: #bdc3c7;
    color: #7f8c8d;
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>