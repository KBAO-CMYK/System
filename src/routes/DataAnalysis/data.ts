// routes/DataAnalysis/ts/data.ts
import { request, buildQueryParams } from '../../lib/api';
import type { ApiSuccessResponse, RequestOptions } from '../../lib/api';

/**
 * 数据分析相关API封装（完全适配utils.ts的request函数）
 */
export const dataApi = {
    /**
     * 获取库存统计数据（饼图用）
     * 获取库存统计数据（饼图用）
     * @param params 可选查询参数（自动过滤空值）
     * @returns Promise<ApiSuccessResponse>
     */
    getInventoryStat: async (params?: Record<string, any>): Promise<ApiSuccessResponse> => {
        let endpoint = '/inventory-stat';

        if (params) {
            const queryStr = buildQueryParams(params);
            if (queryStr) {
                endpoint += `?${queryStr}`;
            }
        }

        const requestOptions: RequestOptions = {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        return request<ApiSuccessResponse>(endpoint, requestOptions);
    },

    /**
     * 获取操作记录年度滚动统计数据（年度/季度使用率/损耗率/消耗率）
     * @param params 可选查询参数（如货号、年份、季度筛选，自动过滤空值）
     * @returns Promise<ApiSuccessResponse>
     */
    getOperationQuarterlyStat: async (params?: Record<string, any>): Promise<ApiSuccessResponse> => {
        // 接口相对路径（与后端Flask API的endpoint对应）
        let endpoint = '/operation-quarterly-stat';

        // 构建查询参数（复用项目内置方法，自动过滤空值）
        if (params) {
            const queryStr = buildQueryParams(params);
            if (queryStr) {
                endpoint += `?${queryStr}`;
            }
        }

        // 严格遵循项目统一的request入参格式
        const requestOptions: RequestOptions = {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        // 调用项目统一的request函数，保持返回类型一致
        return request<ApiSuccessResponse>(endpoint, requestOptions);
    },
};

// 可选：新增类型定义（如果需要强类型约束返回数据/入参）
/**
 * 操作记录统计项类型（与后端返回格式匹配）
 */
export interface OperationQuarterlyItem {
    货号英文部分: string;
    年份: number;
    季度: number;
    入库: number;
    出库: number;
    借出: number;
    修改_正数: number;
    修改_负数: number;
    真实年度分母: number;
    使用率: number;
    损耗率: number;
    消耗率: number;
}

/**
 * 库存统计项类型（与后端返回格式匹配）
 */
export interface InventoryStatItem {
    name: string;
    value: number;
}

// 扩展ApiSuccessResponse的data类型（可选，增强类型提示）
export type InventoryStatResponse = ApiSuccessResponse & {
    data: InventoryStatItem[];
};

export type OperationQuarterlyResponse = ApiSuccessResponse & {
    data: OperationQuarterlyItem[];
};