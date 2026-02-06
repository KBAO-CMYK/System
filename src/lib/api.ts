// 主入口文件：统一导出所有模块，保持原有调用兼容性
export const API_BASE = 'http://192.168.110.40:5000/api' as const;

// 导入通用工具模块
export * from './allutils/ts/utils';
export { request, uploadFileRequest, imageRequest, buildQueryParams } from './allutils/ts/utils';

// 导入库存管理模块
export * from '../routes/InventoryManagement/ts/inventory-management';
export { inventoryApi } from '../routes/InventoryManagement/ts/inventory-management';

// 导入入库管理模块
export * from '../routes/stock_in/ts/stock-in';
export { stockInApi } from '../routes/stock_in/ts/stock-in';

// 导入记录管理模块
export * from '../routes/Records/ts/records';
export { recordsApi } from '../routes/Records/ts/records';

// ========== 新增：导入数据分析模块 ==========
export * from '../routes/DataAnalysis/data'; // 导出所有类型和方法
export { dataApi } from '../routes/DataAnalysis/data'; // 导出dataApi对象

// 构建统一的api对象（保持与原有代码的调用一致性，无需修改前端业务代码）
import { inventoryApi } from '../routes/InventoryManagement/ts/inventory-management';
import { stockInApi } from '../routes/stock_in/ts/stock-in';
import { recordsApi } from '../routes/Records/ts/records';
// ========== 新增：导入dataApi ==========
import { dataApi } from '../routes/DataAnalysis/data';

export const api = {
  // 库存管理相关（核心）
  ...inventoryApi,
  // 入库相关
  ...stockInApi,
  // 记录相关
  ...recordsApi,
  // ========== 新增：整合数据分析API ==========
  ...dataApi
};