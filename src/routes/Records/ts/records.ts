// 记录管理模块：操作记录、导出、借出/归还/出库
import { request, buildQueryParams } from '../../../lib/allutils/ts/utils';
import type{ ApiSuccessResponse } from '../../../lib/allutils/ts/utils';
import { inventoryApi } from '../../InventoryManagement/ts/inventory-management';

// ===================== 记录相关类型定义 =====================
/** 借出/归还/出库项类型 */
export interface LendReturnOutItem {
  库存ID: number;
  [key: string]: number | string;
}

/** 借出/归还/出库表单数据类型 */
export interface LendReturnOutFormData {
  operateTime?: string;
  items: Array<{
    inventoryId: string | number;
    quantity: string | number;
    remark?: string;
  }>;
  operator?: string;
}

// ===================== 记录核心API方法 =====================
export const recordsApi = {
  // 操作记录查询
  getOperationRecords: (params: {
    operationType?: string;
    inventoryId?: number | string;
    startDate?: string;
    endDate?: string;
  } = {}): Promise<ApiSuccessResponse> => {
    // 格式化参数：排除undefined
    const queryString = buildQueryParams({
      operation_type: params.operationType,
      inventory_id: params.inventoryId ? Number(params.inventoryId) : undefined,
      start_date: params.startDate,
      end_date: params.endDate,
    });
    return request(`/get_operation_records${queryString ? `?${queryString}` : ''}`);
  },

  // 操作记录导出
  exportOperationRecordsCSV: (params: {
    operationType?: string;
    inventoryId?: number | string;
    startDate?: string;
    endDate?: string;
  } = {}): Promise<{ success: true; filename: string }> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 格式化参数：排除undefined
        const queryString = buildQueryParams({
          operation_type: params.operationType || '出库',
          inventory_id: params.inventoryId ? Number(params.inventoryId) : undefined,
          start_date: params.startDate,
          end_date: params.endDate,
        });

        const API_BASE = 'http://192.168.110.40:5000/api';
        const url = `${API_BASE}/export_operation_records${queryString ? `?${queryString}` : ''}`;
        const response = await fetch(url);

        if (!response.ok) {
          let errorMessage = '导出失败';
          try {
            const errorData = await response.json();
            errorMessage = errorData.message || errorMessage;
          } catch (e) {
            errorMessage = `HTTP ${response.status}: ${response.statusText}`;
          }
          throw new Error(errorMessage);
        }

        const blob = await response.blob();
        const urlObj = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = urlObj;

        const disposition = response.headers.get('Content-Disposition');
        let filename = `操作记录_${new Date().toISOString().slice(0, 10)}.csv`;
        if (disposition) {
          const filenameMatch = disposition.match(/filename\*=UTF-8''(.*)/);
          if (filenameMatch && filenameMatch[1]) {
            filename = decodeURIComponent(filenameMatch[1]);
          }
        }
        a.download = filename;

        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(urlObj);
        document.body.removeChild(a);
        resolve({ success: true, filename });
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // 库存数据导出（前端本地处理）
  exportInventoryCSV: (): Promise<{ success: true; filename: string }> => {
    return new Promise(async (resolve, reject) => {
      try {
        const inventoryData = await inventoryApi.getAllInventory();

        if (!inventoryData.data || inventoryData.data.length === 0) {
          throw new Error('没有数据可导出');
        }

        const headers = [
          '库存ID', '商品ID', '商品特征ID', '货号', '类型', '单价', '重量',
          '厂家ID', '厂家名称', '厂家地址', '厂家电话',
          '地址ID', '地址类型', '楼层', '架号', '框号', '包号', '单位',
          '库存数量', '次品数量', '批次', '状态', '用途', '规格', '备注',
          '材质', '颜色', '形状', '风格', '图片路径',
        ];

        const csvRows = inventoryData.data.map((item: any) => {
          const inventory = item.inventory || {};
          const product = item.product || {};
          const feature = item.feature || {};
          const manufacturer = item.manufacturer || {};
          const location = item.location || {};

          // 确保厂家ID无undefined（空字符串兜底）
          const manufacturerId = manufacturer.厂家ID === null || manufacturer.厂家ID === undefined ? '' : manufacturer.厂家ID;

          return [
            inventory.库存ID || '',
            product.商品ID || '',
            feature.商品特征ID || '',
            `"${product.货号 || ''}"`,
            `"${product.类型 || ''}"`,
            feature.单价 || '',
            feature.重量 || '',
            manufacturerId,
            `"${manufacturer.厂家 || ''}"`,
            `"${manufacturer.厂家地址 || ''}"`,
            `"${manufacturer.电话 || ''}"`,
            location.地址ID || '',
            location.地址类型 || '',
            location.楼层 || '',
            `"${location.架号 || ''}"`,
            `"${location.框号 || ''}"`,
            `"${location.包号 || ''}"`,
            `"${inventory.单位 || ''}"`,
            inventory.库存数量 || '',
            inventory.次品数量 || '',
            inventory.批次 || '',
            `"${inventory.状态 || ''}"`,
            `"${product.用途 || ''}"`,
            `"${feature.规格 || ''}"`,
            `"${product.备注 || ''}"`,
            `"${feature.材质 || ''}"`,
            `"${feature.颜色 || ''}"`,
            `"${feature.形状 || ''}"`,
            `"${feature.风格 || ''}"`,
            `"${product.图片路径 || ''}"`,
          ].join(',');
        });

        const csvContent = [headers.join(','), ...csvRows].join('\n');
        const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `库存数据_${new Date().toISOString().slice(0, 10)}.csv`;

        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        resolve({ success: true, filename: a.download });
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // 批量出库
  batchStockOut: (data: any): Promise<ApiSuccessResponse> => request('/batch-stock-out', {
    method: 'POST',
    body: data,
  }),

  // 兼容旧方法名
  getStockOutRecords: (params: {
    operationType?: string;
    inventoryId?: number | string;
    startDate?: string;
    endDate?: string;
  } = {}): Promise<ApiSuccessResponse> => {
    return recordsApi.getOperationRecords(params);
  },

  exportStockOutCSV: (params: {
    operationType?: string;
    inventoryId?: number | string;
    startDate?: string;
    endDate?: string;
  } = {}): Promise<{ success: true; filename: string }> => {
    return recordsApi.exportOperationRecordsCSV(params);
  },
};

// ===================== 记录数据格式化工具 =====================
/**
 * 格式化借出表单数据
 * @param formData 借出表单数据
 */
export const formatLendData = (formData: LendReturnOutFormData): {
  操作时间: string;
  lend_items: LendReturnOutItem[];
} => {
  return {
    操作时间: formData.operateTime || '',
    lend_items: formData.items.map(item => ({
      库存ID: Number(item.inventoryId),
      借出数量: Number(item.quantity) || 0,
      操作人: formData.operator || '系统',
      备注: item.remark || '',
    })),
  };
};

/**
 * 格式化归还表单数据
 * @param formData 归还表单数据
 */
export const formatReturnData = (formData: LendReturnOutFormData): {
  操作时间: string;
  return_items: LendReturnOutItem[];
} => {
  return {
    操作时间: formData.operateTime || '',
    return_items: formData.items.map(item => ({
      库存ID: Number(item.inventoryId),
      归还数量: Number(item.quantity) || 0,
      操作人: formData.operator || '系统',
      备注: item.remark || '',
    })),
  };
};

/**
 * 格式化出库表单数据
 * @param formData 出库表单数据
 */
export const formatStockOutData = (formData: LendReturnOutFormData): {
  操作时间: string;
  stock_out_items: LendReturnOutItem[];
} => {
  return {
    操作时间: formData.operateTime || '',
    stock_out_items: formData.items.map(item => ({
      库存ID: Number(item.inventoryId),
      出库数量: Number(item.quantity) || 0,
      操作人: formData.operator || '系统',
      备注: item.remark || '',
    })),
  };
};