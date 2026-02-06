// 入库管理模块：批量入库、入库数据格式化
import {  request } from '../../../lib/allutils/ts/utils';
import type{ ApiSuccessResponse } from '../../../lib/allutils/ts/utils';

// ===================== 入库相关类型定义 =====================
/** 入库项类型 */
export interface StockInItem {
  货号: string;
  厂家货号: string;
  类型: string;
  地址类型: number;
  楼层: number;
  入库数量: number;
  架号: string;
  框号: string;
  包号: string;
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
  批次: number;
}

/** 入库表单数据类型 */
export interface StockInFormData {
  inTime?: string;
  items: Array<{
    productCode: string;
    manufacturerCode: string;
    productType: string;
    addressType: string | number;
    floor: string | number;
    quantity: string | number;
    shelfNo: string;
    boxNo: string;
    packageNo: string;
    unitPrice: string | number;
    weight: string | number;
    manufacturerName: string;
    manufacturerAddress: string;
    manufacturerPhone: string;
    usage: string;
    specification: string;
    remark: string;
    material: string;
    color: string;
    shape: string;
    style: string;
    imagePath?: string;
    fullImageUrl?: string;
    batch: string | number;
  }>;
}

// ===================== 入库核心API方法 =====================
export const stockInApi = {
  // 批量入库
  batchStockIn: (data: any): Promise<ApiSuccessResponse> => request('/batch-stock-in', {
    method: 'POST',
    body: data,
  }),
};

// ===================== 入库数据格式化工具 =====================
/**
 * 格式化入库表单数据
 * @param formData 入库表单数据
 */
export const formatStockInData = (formData: StockInFormData): {
  入库时间: string;
  stock_in_items: StockInItem[];
} => {
  const baseUrl = 'http://192.168.110.40:5000'; // 与API_BASE保持一致（可从index导入）
  return {
    入库时间: formData.inTime || '',
    stock_in_items: formData.items.map(item => ({
      货号: item.productCode.trim(),
      厂家货号:item.manufacturerCode || '',
      类型: item.productType,
      地址类型: Number(item.addressType) || 1,
      楼层: Number(item.floor) || 0,
      入库数量: Number(item.quantity) || 0,
      架号: item.shelfNo.trim() || '',
      框号: item.boxNo.trim() || '',
      包号: item.packageNo.trim() || '',
      单价: item.unitPrice || '',
      重量: item.weight || '',
      厂家: item.manufacturerName.trim() || '',
      厂家地址: item.manufacturerAddress.trim() || '',
      电话: item.manufacturerPhone.trim() || '',
      用途: item.usage.trim() || '',
      规格: item.specification.trim() || '',
      备注: item.remark.trim() || '',
      材质: item.material.trim() || '',
      颜色: item.color.trim() || '',
      形状: item.shape.trim() || '',
      风格: item.style.trim() || '',
      图片路径: item.imagePath || item.fullImageUrl?.replace(`${baseUrl}/`, '') || '',
      批次: Number(item.batch) || 1,
    })),
  };
};