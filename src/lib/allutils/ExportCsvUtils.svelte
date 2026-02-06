<script lang="ts">
  // ========== 导出Props（接收外部依赖） ==========
  export let showMessage: (msg: string, type: string) => void = () => {}
  export let clearAllSelected: () => void = () => {}
  export let handleApiError: (error: unknown, defaultMsg: string) => string = () => ''

  // ========== 接口定义（CSV导出相关） ==========
  /** 出库记录接口（与批量出库组件字段完全对齐） */
  export interface StockOutRecord {
    商品编号: string;
    出库数量: number;
    楼层: string | number;
    架号: string;
    框号: string;
    包号: string;
    颜色: string;
    规格: string;
    类型: string;
    操作时间: string;
  }

  // ========== 核心CSV工具方法 ==========
  /** 通用CSV文件下载（解决中文乱码，兼容IE） */
  function downloadCSVFile(csvContent: string, filename: string): void {
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]) // UTF-8 BOM头（解决中文乱码）
    const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' })

    if (navigator.msSaveBlob) {
      // 兼容IE浏览器
      navigator.msSaveBlob(blob, filename)
    } else {
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)

      link.href = url
      link.download = filename
      link.style.display = 'none'

      document.body.appendChild(link)
      link.click()

      setTimeout(() => {
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
      }, 100)
    }
  }

  /** 转换出库记录为CSV格式（保持原代码字段和转义逻辑） */
  function convertStockOutToCSV(records: StockOutRecord[]): string {
    if (!records || records.length === 0) return ''

    // CSV表头（与原代码导出字段完全一致）
    const headers = [
      '商品编号', '类型', '出库数量', '规格', '颜色',
      '楼层', '架号', '框号', '包号', '操作时间'
    ]

    const csvContent = [
      headers.join(','),
      ...records.map(record => {
        const escapeValue = (value: any) => {
          if (value === undefined || value === null) return ''
          const strValue = String(value)
          // 与原代码转义规则一致：处理逗号、双引号、换行、回车
          if (strValue.includes(',') || strValue.includes('"') ||
              strValue.includes('\n') || strValue.includes('\r')) {
            return `"${strValue.replace(/"/g, '""')}"`
          }
          return strValue
        }

        // 行数据组装（与表头字段一一对应）
        return [
          escapeValue(record.商品编号 || ''),
          escapeValue(record.类型 || ''),
          escapeValue(record.出库数量 || 0),
          escapeValue(record.规格 || ''),
          escapeValue(record.颜色 || ''),
          escapeValue(record.楼层 || ''),
          escapeValue(record.架号 || ''),
          escapeValue(record.框号 || ''),
          escapeValue(record.包号 || ''),
          escapeValue(record.操作时间 || '')
        ].join(',')
      })
    ].join('\n')

    return csvContent
  }

  /** 将选中数据转换为CSV格式（保持原代码字段和样式） */
  function convertSelectedToCSV(data: any[], getCurrentStock: (item: any) => number): string {
    if (!data || data.length === 0) return ''

    // 选中项CSV表头（与原代码完全一致）
    const headers = [
      '库存ID', '商品编号', '类型', '库存数量', '状态', '批次', '单位',
      '楼层', '架号', '框号', '包号', '地址类型',
      '单价', '重量', '规格', '材质', '颜色', '形状', '风格',
      '厂家', '厂家地址', '电话'
    ]

    const escapeCSVValue = (value: any) => {
      if (value === undefined || value === null) return ''

      let strValue = String(value)
      strValue = strValue.replace(/"/g, '""')

      if (strValue.includes(',') || strValue.includes('"') ||
          strValue.includes('\n') || strValue.includes('\r') || strValue.includes('\t')) {
        return `"${strValue}"`
      }

      return strValue
    }

    const csvRows = [headers.join(',')]

    data.forEach(item => {
      const productInfo = item.商品信息 || {}
      const locationInfo = item.位置信息 || {}
      const featureInfo = item.特征信息 || {}
      const manufacturerInfo = item.厂家信息 || {}

      // 行数据组装（与原代码字段一一对应）
      const row = [
        escapeCSVValue(item.库存ID),
        escapeCSVValue(productInfo.货号 || ''),
        escapeCSVValue(productInfo.类型 || ''),
        escapeCSVValue(getCurrentStock(item)),
        escapeCSVValue(item.状态 || ''),
        escapeCSVValue(item.批次 || ''),
        escapeCSVValue(item.单位 || ''),
        escapeCSVValue(locationInfo.楼层 || ''),
        escapeCSVValue(locationInfo.架号 || ''),
        escapeCSVValue(locationInfo.框号 || ''),
        escapeCSVValue(locationInfo.包号 || ''),
        escapeCSVValue(locationInfo.地址类型 || ''),
        escapeCSVValue(featureInfo.单价 || ''),
        escapeCSVValue(featureInfo.重量 || ''),
        escapeCSVValue(featureInfo.规格 || ''),
        escapeCSVValue(featureInfo.材质 || ''),
        escapeCSVValue(featureInfo.颜色 || ''),
        escapeCSVValue(featureInfo.形状 || ''),
        escapeCSVValue(featureInfo.风格 || ''),
        escapeCSVValue(manufacturerInfo.厂家 || ''),
        escapeCSVValue(manufacturerInfo.厂家地址 || ''),
        escapeCSVValue(manufacturerInfo.电话 || ''),
      ]
      csvRows.push(row.join(','))
    })

    return csvRows.join('\n')
  }

  // ========== 暴露的公共方法（供批量出库组件调用） ==========
  /** 下载出库记录CSV（保持原代码文件名格式和逻辑） */
  export function downloadStockOutCSV(
    successfulStockOutRecords: StockOutRecord[],
    currentLoading: boolean,
    setLoading: (loading: boolean) => void
  ): void {
    if (successfulStockOutRecords.length === 0) {
      showMessage('没有可导出的出库记录', 'warning')
      return
    }

    setLoading(true)
    try {
      const csvContent = convertStockOutToCSV(successfulStockOutRecords)

      // 文件名格式（与原代码完全一致：年月日_时分秒_条数）
      const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
      const timeStr = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
      const filename = `出库记录_${timestamp}_${timeStr}_${successfulStockOutRecords.length}条.csv`

      downloadCSVFile(csvContent, filename)

      showMessage(`成功导出 ${successfulStockOutRecords.length} 条出库记录`, 'success')
      clearAllSelected() // 导出成功后清除选中项
    } catch (error) {
      console.error('导出出库记录失败:', error)
      showMessage(handleApiError(error, '导出出库记录失败'), 'error')
    } finally {
      setLoading(false)
    }
  }

  /** 导出选中项目的CSV（保持原代码逻辑和样式） */
  export async function exportSelectedCSV(
    selectedItems: any[],
    getCurrentStock: (item: any) => number,
    currentLoading: boolean,
    setLoading: (loading: boolean) => void
  ): Promise<void> {
    if (selectedItems.length === 0) {
      showMessage('请先选择要导出的商品', 'warning')
      return
    }

    setLoading(true)
    try {
      console.log('开始导出选中项，选中数量：', selectedItems.length)

      const exportData = selectedItems.map(item => ({
        ...item,
        商品信息: item.商品信息 || {},
        位置信息: item.位置信息 || {},
        特征信息: item.特征信息 || {},
        厂家信息: item.厂家信息 || {}
      }))

      const csvContent = convertSelectedToCSV(exportData, getCurrentStock)

      if (!csvContent) {
        throw new Error('CSV内容生成失败，内容为空')
      }

      // 文件名格式（与原代码完全一致）
      const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
      const timeStr = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
      const filename = `选中库存数据_${timestamp}_${timeStr}_${selectedItems.length}条.csv`

      downloadCSVFile(csvContent, filename)

      showMessage(`成功导出 ${selectedItems.length} 条记录`, 'success')
      clearAllSelected() // 导出成功后清除选中项
    } catch (error) {
      console.error('导出CSV失败:', error)
      showMessage(handleApiError(error, '导出失败'), 'error')
    } finally {
      setLoading(false)
    }
  }
</script>

<!-- 该组件仅提供工具方法，无可视化DOM渲染 -->
<div style="display: none;"></div>