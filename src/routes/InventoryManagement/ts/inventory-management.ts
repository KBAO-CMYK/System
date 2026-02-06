// 库存管理模块：核心库存操作、图片操作、库存数据格式化
import { API_BASE } from '../../../lib/api';
// 第一步：先通过 import type 导入纯类型（接口/type）
import type { ApiSuccessResponse, RequestOptions } from '../../../lib/allutils/ts/utils';

// 第二步：再通过普通 import 导入值（函数/变量）
import { request, uploadFileRequest, imageRequest, buildQueryParams } from '../../../lib/allutils/ts/utils';

// ===================== 库存相关类型定义 =====================
/** 原始库存数据类型 */
export interface InventoryRawData {
  inventory?: {
    库存ID?: number | string;
    次品数量?: number;
    库存数量?: number;
    单位?: string;
    批次?: number;
    状态?: string;
    厂家货号?: string;
    [key: string]: any;
  };
  product?: {
    商品ID?: number | string;
    货号?: string;
    类型?: string;
    用途?: string;
    备注?: string;
    图片路径?: string;
    [key: string]: any;
  };
  feature?: {
    商品特征ID?: number | string;
    单价?: string;
    重量?: string;
    规格?: string;
    材质?: string;
    颜色?: string;
    形状?: string;
    风格?: string;
    [key: string]: any;
  };
  manufacturer?: {
    厂家ID?: number | string | null;
    厂家?: string;
    厂家地址?: string;
    电话?: string;
    [key: string]: any;
  };
  location?: {
    地址ID?: number | string;
    地址类型?: number | string;
    楼层?: number | string;
    架号?: string;
    框号?: string;
    包号?: string;
    [key: string]: any;
  };
  operation_stats?: {
    current_stock?: number;
    total_in_quantity?: number;
    total_out_quantity?: number;
    total_lend_quantity?: number;
    total_return_quantity?: number;
    last_operation_time?: string;
    [key: string]: any;
  };
  [key: string]: any;
}

/** 格式化后的库存显示数据类型 */
export interface InventoryDisplayData {
  id: number | string | undefined;
  productId: number | string | undefined;
  featureId: number | string | '';
  productCode: string;
  manufacturerProductCode: string;
  productType: string;
  status: string;
  batch: number;
  defectiveQuantity: number;
  stockQuantity: number;
  totalInQuantity: number;
  totalOutQuantity: number;
  totalLendQuantity: number;
  totalReturnQuantity: number;
  addressId: number | string | undefined;
  addressType: number | string;
  floor: string;
  shelfNo: string;
  boxNo: string;
  packageNo: string;
  unit: string;
  manufacturerId: number | string | '';
  manufacturerName: string;
  manufacturerAddress: string;
  manufacturerPhone: string;
  unitPrice: string;
  weight: string;
  specification: string;
  material: string;
  color: string;
  shape: string;
  style: string;
  usage: string;
  remark: string;
  imagePath: string;
  fullImageUrl: string;
  lastOperationTime: string;
  operator?: string;
}

/** 编辑库存格式化数据类型 */
export interface FormattedEditInventoryData {
  货号: string;
  类型: string;
  单价: string;
  重量: string;
  厂家: string;
  厂家地址: string;
  电话: string;
  地址类型: number | string;
  楼层: string;
  架号: string;
  框号: string;
  包号: string;
  批次: number;
  状态: string;
  次品数量: number;
  用途: string;
  规格: string;
  备注: string;
  厂家货号: string;
  材质: string;
  颜色: string;
  形状: string;
  风格: string;
  图片路径: string;
  操作人: string;
}

/** 批量编辑库存请求参数类型（支持两种模式：统一编辑/一对一编辑） */
export interface BatchEditInventoryParams {
  /** 待编辑的库存ID列表 */
  inventoryIds: (number | string)[];
  /** 批量编辑数据：字典（统一编辑所有库存）| 列表（一对一编辑对应库存） */
  batchEditData: FormattedEditInventoryData | FormattedEditInventoryData[];
}

/** 批量编辑库存响应详情类型 */
export interface BatchEditInventoryDetail {
  inventory_id?: number;
  updated_fields?: string[];
  edit_time?: string;
  operator?: string;
  inventory?: Record<string, any>;
  error_message?: string;
}

/** 批量编辑库存响应类型 */
export interface BatchEditInventoryResponse extends ApiSuccessResponse {
  data: {
    success_count: number;
    fail_count: number;
    success_details: BatchEditInventoryDetail[];
    fail_details: BatchEditInventoryDetail[];
    total_processed: number;
  };
  performance?: {
    total_time: string;
    batch_efficiency?: string;
  };
}

/** 图片添加（上传）请求参数类型（匹配后端 /api/upload-image 接口） */
export interface ImageAddParams {
  featureId: number | string;
  productCode?: string;
  overwrite?: boolean;
  keepOriginalName?: boolean;
  file: File;
}

/** 图片添加（上传）响应类型（匹配后端返回格式） */
export interface ImageAddResponse {
  status: 'success' | 'error';
  message: string;
  featureId: number;
  image_path: string;
  full_image_path?: string;
  csv_updated: boolean;
}

// ========== 新增：more_image 接口参数类型（适配后端封装的more_image函数） ==========
/** more_image接口请求参数（一站式保存图片+更新CSV） */
export interface MoreImageParams {
  /** 关联的特征ID（必选） */
  feature_id: number | string;
  /** 商品货号（必选） */
  product_code: string;
  /** 前端上传的图片文件（必选） */
  file: File;
  /** 服务器地址（可选，默认127.0.0.1:5000） */
  host?: string;
}

/** more_image接口响应类型（匹配后端返回格式） */
export interface MoreImageResponse extends ApiSuccessResponse {
  data: {
    image_id: number;
    feature_id: number;
    image_path: string;
    success: boolean;
    message: string;
  };
}

/** 新增图片记录请求参数（旧版，已废弃，建议使用MoreImageParams） */
export interface AddImageRecordParams {
  /** 关联的特征ID（必选） */
  feature_id: number | string;
  /** 原始图片文件名（必选） */
  original_filename: string;
  /** 商品货号（必选，后端要求） */
  product_code: string;
  /** 主机地址（可选，默认127.0.0.1:5000） */
  host?: string;
}

/** 新增图片记录响应类型（旧版，已废弃） */
export interface AddImageRecordResponse extends ApiSuccessResponse {
  data: {
    image_id: number;
    feature_id: number;
    image_path: string;
  };
}

/** 根据特征ID获取图片列表的响应类型（匹配后端 /api/get_images_by_feature_id 接口） */
export interface GetImagesByFeatureIdResponse extends ApiSuccessResponse {
  data: Array<{
    id?: number;
    image_path: string;
    full_image_url: string;
    feature_id?: number;
  }>;
}

/** 根据特征ID获取单张图片的返回结果类型 */
export interface ImageByFeatureIdResult {
  success: true;
  imageUrl: string;
  blob: Blob;
  revokeUrl: () => void;
}

/** 删除图片请求参数类型 */
export interface DeleteImageParams {
  featureId?: number | string;
  imagePath?: string;
  relatedProductId?: string;
}

/** 批量删除图片请求参数类型（匹配后端 /api/batch_delete_image 接口） */
export interface BatchDeleteImageParams {
  featureIds?: (number | string)[];
  imagePaths?: string[];
  relatedProductIds?: string[];
  cleanCsv?: boolean;
}

/** 批量删除图片响应类型（和后端批量接口返回对齐） */
export interface BatchDeleteImageResponse {
  status: 'success' | 'partial_success' | 'error';
  message: string;
  total: number;
  success_count: number;
  fail_count: number;
  details: Array<{
    type: 'featureId' | 'imagePath';
    id: string;
    status: 'success' | 'fail';
    message: string;
    image_path: string;
    full_image_path?: string;
    image_deleted: boolean;
    csv_cleaned: boolean;
    remaining_references: number;
  }>;
}

// ========== 新增：delete-more-image 接口类型（适配新删除接口） ==========
/** 新删除接口（delete-more-image）请求参数类型（适配more_image上传的图片删除） */
export interface DeleteMoreImageParams {
  /** 图片ID列表（优先推荐） */
  imageIds?: (number | string)[];
  /** 关联特征ID列表 */
  featureIds?: (number | string)[];
  /** 图片路径列表 */
  imagePaths?: string[];
}

/** 新删除接口（delete-more-image）响应类型（匹配后端返回格式） */
export interface DeleteMoreImageResponse {
  status: 'success' | 'partial_success' | 'error';
  message: string;
  total: number;
  success_count: number;
  fail_count: number;
  details: Array<{
    type: 'imageId' | 'featureId' | 'imagePath';
    id: string | number;
    status: 'success' | 'fail';
    message: string;
    image_path: string;
    file_deleted: boolean;
    csv_record_deleted: boolean;
    feature_id?: number;
  }>;
}

// 新增：上传商品图片的统一参数类型（兼容旧版和新版）
export interface UploadProductImageParams {
  product_code: string;
  featureId: number | string;
  file: File;
  overwrite?: boolean;
  keepOriginalName?: boolean;
}

// ===================== 库存核心API方法 =====================
export const inventoryApi = {
  // 健康检查
  healthCheck: (): Promise<ApiSuccessResponse> => request('/health'),

  // 获取类型
  getProductTypes: (): Promise<ApiSuccessResponse> => request('/product-types'),

  // 获取楼层选项
  getFloors: (): Promise<ApiSuccessResponse> => request('/floors'),

  // 上传并解析库存文件（修复400错误：增加校验、完善请求配置、优化错误处理）
  uploadAndParseInventoryFile: async (formData: FormData): Promise<any> => {
    // 1. 前置校验：确保FormData有效且包含文件（与后端约定字段名「file」保持一致）
    if (!(formData instanceof FormData)) {
      throw new Error('请求参数必须是合法的FormData对象');
    }
    const file = formData.get('file');
    if (!file || (file instanceof File && file.size <= 0)) {
      throw new Error('请求中未包含文件或文件为空');
    }

    try {
      // 2. 发起POST请求：不手动设置Content-Type，浏览器自动处理multipart/form-data（含boundary）
      const response = await fetch(`${API_BASE}/inventory/upload-and-parse`, {
        method: 'POST',
        body: formData, // 直接传递FormData作为请求体，无需序列化
        credentials: 'include', // 携带登录态Cookie（按需保留，若无需登录态可删除）
      });

      // 3. 处理响应状态：非2xx状态码直接抛出错误
      if (!response.ok) {
        // 尝试解析后端返回的错误信息
        let errorMessage = `接口请求失败，状态码：${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorMessage;
        } catch (e) {
          // 若后端未返回JSON格式，保留原始状态码信息
        }
        throw new Error(errorMessage);
      }

      // 4. 解析并返回后端响应结果
      const result = await response.json();
      return result;
    } catch (error) {
      console.error('上传并解析文件接口调用失败：', error);
      // 抛出标准化错误，方便上层组件捕获处理
      throw error instanceof Error ? error : new Error('文件上传/解析失败，请重试');
    }
  },

  // ========== 核心新增：moreImage 方法（一站式保存图片+更新CSV） ==========
  /**
   * 一站式保存前端图片+更新图片表CSV（调用后端 /api/more_image 接口）
   * @param params MoreImageParams 参数对象
   * @returns 包含图片ID、路径的响应结果
   */
  // inventory-management.ts 中的 moreImage 方法
  async moreImage(params: MoreImageParams): Promise<MoreImageResponse> {
      // 1. 初始化 FormData（必须用原生 FormData 构造函数）
      const formData = new FormData();

      // 2. 严格校验参数非空（提前拦截错误）
      if (!params.feature_id || isNaN(Number(params.feature_id))) {
        throw new Error('特征ID不能为空且必须为数字');
      }
      if (!params.product_code) {
        throw new Error('商品货号不能为空');
      }
      if (!params.file) {
        throw new Error('上传文件不能为空');
      }

      // 3. 关键：用 append 方法添加参数到 FormData（名字必须和后端完全一致）
      // ✅ 重点：feature_id 的参数名要和后端接收的名字完全匹配（比如后端要 featureId 就改成 featureId）
      formData.append('feature_id', Number(params.feature_id).toString()); // 转字符串兼容 FormData
      formData.append('product_code', params.product_code.trim());
      formData.append('host', params.host || window.location.host);
      formData.append('file', params.file); // 文件参数必须最后添加（部分后端解析要求）

      // 4. 调试：打印 FormData 实际内容（确认参数已添加）
      console.log('[moreImage] 实际提交的 FormData 内容：');
      for (const [key, value] of formData.entries()) {
        console.log(`${key}: ${value}`); // 能看到 feature_id: 27543 才是正确的
      }

      try {
        // 5. 发送请求：直接传递 FormData 对象，不要 JSON.stringify
        const response = await fetch(`${API_BASE}/more_image`, {
          method: 'POST',
          body: formData, // 直接传 FormData，无需设置 Content-Type（浏览器会自动设为 multipart/form-data）
          // 不要加 Content-Type: application/json，否则后端解析不到 FormData
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(errorText || `HTTP ${response.status}: ${response.statusText}`);
        }

        const result = await response.json();
        return result;
      } catch (error) {
        console.error('[moreImage] 请求失败：', error);
        throw error;
      }
  },

  /**
   * 新增图片记录（旧版接口，已适配为调用moreImage，建议优先使用moreImage方法）
   * @param params 新增图片记录参数
   * @returns 包含图片ID、路径等信息的响应
   */
  addImageRecord: (params: AddImageRecordParams): Promise<AddImageRecordResponse> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 兼容旧版参数，提示迁移到moreImage
        console.warn('addImageRecord为旧版接口，建议迁移到inventoryApi.moreImage方法');

        // 1. 严格参数校验
        if (!params) {
          throw new Error('新增图片记录参数不能为空');
        }
        const featureIdNum = Number(params.feature_id);
        if (isNaN(featureIdNum)) {
          throw new Error('无效的关联特征ID（必须为数字或可转换为数字的字符串）');
        }
        if (!params.original_filename || params.original_filename.trim() === '') {
          throw new Error('原始图片文件名不能为空');
        }
        const trimmedProductCode = params.product_code?.trim() || '';
        if (!trimmedProductCode) {
          throw new Error('商品货号（product_code）不能为空');
        }

        // 2. 旧版接口无file参数，无法完成图片保存，抛出明确错误
        throw new Error('addImageRecord接口仅能更新CSV，无法保存图片，请使用inventoryApi.moreImage方法（需传入file参数）');

      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  /**
   * 根据特征ID获取图片列表（调用后端 /api/get_images_by_feature_id/{feature_id} 接口）
   * @param featureId 商品特征ID
   * @returns 图片列表数据
   */
  getImagesByFeatureId: (featureId: number | string): Promise<GetImagesByFeatureIdResponse> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 参数校验
        const featureIdNum = Number(featureId);
        if (isNaN(featureIdNum)) {
          throw new Error('无效的商品特征ID（必须为数字）');
        }

        // 调用后端接口
        const result = await request<GetImagesByFeatureIdResponse>(`/get_images_by_feature_id/${featureIdNum}`, {
          method: 'GET',
        });

        // 响应校验
        if (!result.success) {
          throw new Error(result.message || '获取图片列表失败');
        }

        resolve(result as GetImagesByFeatureIdResponse);
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // 根据特征ID获取单张图片
  getImageByFeatureId: (featureId: number | string): Promise<ImageByFeatureIdResult> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 严格校验：排除undefined和非数字
        const featureIdNum = Number(featureId);
        if (isNaN(featureIdNum)) {
          throw new Error('无效的商品特征ID（必须为数字）');
        }
        // 请求图片二进制流
        const blob = await imageRequest(`/get_image_by_feature_id/${featureIdNum}`, {
          method: 'GET',
        });

        // 生成临时URL并返回（包含释放方法）
        const imageUrl = URL.createObjectURL(blob);
        resolve({
          success: true,
          imageUrl,
          blob,
          revokeUrl: () => URL.revokeObjectURL(imageUrl),
        });
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  /**
   * 统一的图片上传方法（整合旧版uploadProductImage和新版addProductImage）
   * 支持两种调用方式：
   * 1. 旧版：uploadProductImage(productCode, file)
   * 2. 新版：uploadProductImage({ product_code, featureId, file })
   * @param params 上传参数（对象）| 货号（字符串，旧版）
   * @param file 文件（旧版）
   * @returns 上传响应
   */
  uploadProductImage: async (
    params: UploadProductImageParams | string,
    file?: File
  ): Promise<ImageAddResponse | ApiSuccessResponse> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 1. 兼容旧版调用方式（uploadProductImage(productCode, file)）
        let product_code = '';
        let featureId: number | string = '';
        let uploadFile: File | undefined = file;
        let overwrite = false;
        let keepOriginalName = true;

        if (typeof params === 'string') {
          // 旧版调用：第一个参数是productCode，第二个是file
          product_code = params;
        } else {
          // 新版调用：参数是对象
          product_code = params.product_code;
          featureId = params.featureId;
          uploadFile = params.file;
          overwrite = params.overwrite ?? false;
          keepOriginalName = params.keepOriginalName ?? true;
        }

        // 2. 严格参数校验（精准定位空参数问题）
        console.log('=== uploadProductImage 校验参数 ===', {
          product_code,
          product_code_trim: product_code?.trim(),
          featureId,
          featureId_num: Number(featureId),
          file_name: uploadFile?.name,
          file_size: uploadFile?.size,
          overwrite,
          keepOriginalName
        });

        // 核心校验：货号和文件不能为空
        const trimmedProductCode = product_code?.trim() || '';
        if (!trimmedProductCode) {
          throw new Error('商品货号不能为空（不能为空格）');
        }
        if (!uploadFile) {
          throw new Error('图片文件不能为空');
        }
        // 校验特征ID（新版必填）
        const featureIdNum = Number(featureId);
        if (isNaN(featureIdNum) && typeof params !== 'string') {
          throw new Error('商品特征ID必须为有效数字');
        }

        // 3. 构建FormData（匹配后端接口要求）
        const formData = new FormData();
        formData.append('product_code', trimmedProductCode); // 货号（必填）
        if (!isNaN(featureIdNum)) {
          formData.append('feature_id', featureIdNum.toString()); // 特征ID（新版必填）
        }
        formData.append('overwrite', String(overwrite)); // 是否覆盖原有图片
        formData.append('keepOriginalName', String(keepOriginalName)); // 是否保留原文件名
        formData.append('file', uploadFile); // 图片文件（必填）

        // 4. 调用上传接口
        const result = await uploadFileRequest<ImageAddResponse>('/upload-image', formData);

        // 5. 响应格式校验
        if (result.status === 'error') {
          throw new Error(result.message || '图片上传失败');
        }

        resolve(result as ImageAddResponse);
      } catch (error) {
        console.error('uploadProductImage 执行失败：', error);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // 兼容旧版addProductImage方法（内部调用统一的uploadProductImage）
  addProductImage: (params: ImageAddParams): Promise<ImageAddResponse> => {
    return new Promise(async (resolve, reject) => {
      try {
        const result = await inventoryApi.uploadProductImage({
          product_code: params.productCode?.trim() || '',
          featureId: params.featureId,
          file: params.file,
          overwrite: params.overwrite ?? false,
          keepOriginalName: params.keepOriginalName ?? true,
        });
        resolve(result as ImageAddResponse);
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // 删除图片（支持特征ID/图片路径双维度）
  deleteImage: (params: DeleteImageParams): Promise<ApiSuccessResponse> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 参数校验：至少传特征ID或图片路径其中一个
        if (!params.featureId && !params.imagePath) {
          throw new Error('特征ID和图片路径不能同时为空');
        }

        // 格式化参数：确保featureId是数字或空字符串（无undefined）
        const submitParams = {
          featureId: params.featureId ? Number(params.featureId) : '',
          imagePath: params.imagePath || '',
          relatedProductId: params.relatedProductId || '',
        };

        const result = await request('/delete_image', {
          method: 'POST',
          body: submitParams,
        });
        resolve(result as ApiSuccessResponse);
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // 批量删除图片（新增核心方法，匹配后端 /api/batch_delete_image 接口）
  batchDeleteImage: (params: BatchDeleteImageParams): Promise<BatchDeleteImageResponse> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 参数校验：至少传特征ID列表或图片路径列表其中一个
        if (!params.featureIds?.length && !params.imagePaths?.length) {
          throw new Error('特征ID列表和图片路径列表不能同时为空');
        }

        // 格式化参数：过滤undefined，确保类型正确
        const submitParams = {
          featureIds: (params.featureIds || []).filter(id => id !== undefined).map(id => Number(id)),
          imagePaths: params.imagePaths || [],
          relatedProductIds: params.relatedProductIds || [],
          cleanCsv: params.cleanCsv ?? true,
        };

        // 调用批量删除接口
        const result = await request<BatchDeleteImageResponse>('/batch_delete_image', {
          method: 'POST',
          body: submitParams,
        });
        resolve(result as BatchDeleteImageResponse);
      } catch (error) {
        // 标准化错误处理，与其他方法保持一致
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // ========== 新增：deleteMoreImage 方法（适配新删除接口 /api/delete-more-image） ==========
  /**
   * 删除more_image上传的图片（调用后端 /api/delete-more-image 接口）
   * @param params 删除参数（支持imageIds/featureIds/imagePaths）
   * @returns 删除响应结果
   */
  deleteMoreImage: (params: DeleteMoreImageParams): Promise<DeleteMoreImageResponse> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 1. 严格参数校验：至少传一种删除条件
        if (!params.imageIds?.length && !params.featureIds?.length && !params.imagePaths?.length) {
          throw new Error('必须指定imageIds/featureIds/imagePaths中的至少一种删除条件');
        }

        // 2. 格式化参数：过滤无效值，统一类型
        const submitParams = {
          imageIds: (params.imageIds || []).filter(id => id !== undefined).map(id => Number(id)).filter(id => !isNaN(id)),
          featureIds: (params.featureIds || []).filter(id => id !== undefined).map(id => Number(id)).filter(id => !isNaN(id)),
          imagePaths: (params.imagePaths || []).filter(path => path && path.trim() !== '').map(path => path.trim()),
        };

        // 3. 二次校验：确保格式化后有有效参数
        const hasValidParams =
          submitParams.imageIds.length > 0 ||
          submitParams.featureIds.length > 0 ||
          submitParams.imagePaths.length > 0;
        if (!hasValidParams) {
          throw new Error('删除参数格式化后无有效数据（imageIds需为数字，imagePaths不能为空字符串）');
        }

        // 4. 调用新删除接口（保持和其他POST方法一致的请求风格）
        const result = await request<DeleteMoreImageResponse>('/api/delete-more-image', {
          method: 'POST',
          body: submitParams,
        });

        // 5. 响应格式校验（兼容后端可能的返回格式）
        if (!['success', 'partial_success', 'error'].includes(result.status)) {
          throw new Error(`无效的响应状态：${result.status}，请检查接口返回格式`);
        }

        resolve(result as DeleteMoreImageResponse);
      } catch (error) {
        // 标准化错误处理，与其他API方法保持一致
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // 获取所有库存列表
  getAllInventory: (params: Record<string, any> = {}): Promise<ApiSuccessResponse> => {
    const queryString = buildQueryParams(params);
    return request(`/inventory${queryString ? `?${queryString}` : ''}`);
  },

  // 库存详情
  getInventoryDetail: (
    inventoryId: number | string,
    params: { page?: number; page_size?: number } = { page: 1, page_size: 50 }
  ): Promise<ApiSuccessResponse> => {
    // 确保inventoryId是数字（排除undefined）
    const inventoryIdNum = Number(inventoryId);
    if (isNaN(inventoryIdNum)) {
      return Promise.reject(new Error('无效的库存ID'));
    }
    const queryString = buildQueryParams(params);
    return request(`/inventory/${inventoryIdNum}${queryString ? `?${queryString}` : ''}`);
  },

  // 兼容旧函数名
  updateInventory: (inventoryId: number | string, data: any): Promise<ApiSuccessResponse> =>
    inventoryApi.editInventory(inventoryId, data),

  // 库存编辑（单个）
  editInventory: (inventoryId: number | string, data: any): Promise<ApiSuccessResponse> => {
    // 确保inventoryId是数字（排除undefined）
    const inventoryIdNum = Number(inventoryId);
    if (isNaN(inventoryIdNum)) {
      return Promise.reject(new Error('无效的库存ID'));
    }
    return request(`/inventory/${inventoryIdNum}/edit`, {
      method: 'POST',
      body: data,
    });
  },

  // 库存批量编辑（新增核心方法，保持与单个编辑、其他批量方法风格一致）
  batchEditInventory: (params: BatchEditInventoryParams): Promise<BatchEditInventoryResponse> => {
    return new Promise(async (resolve, reject) => {
      try {
        // 1. 严格参数校验：过滤无效数据，确保格式合法
        if (!params || !Array.isArray(params.inventoryIds) || params.inventoryIds.length === 0) {
          throw new Error('库存ID列表不能为空且必须为数组');
        }
        if (!params.batchEditData || (typeof params.batchEditData !== 'object' && !Array.isArray(params.batchEditData))) {
          throw new Error('批量编辑数据必须为字典（统一编辑）或数组（一对一编辑）');
        }

        // 2. 格式化库存ID列表：过滤无效值，转换为纯数字数组（与后端对齐）
        const validInventoryIds = params.inventoryIds
          .filter(id => id !== undefined && id !== null && String(id).trim() !== '')
          .map(id => Number(id))
          .filter(id => !isNaN(id));

        if (validInventoryIds.length === 0) {
          throw new Error('库存ID列表中无有效数据（必须为数字或可转换为数字的字符串）');
        }

        // 3. 格式化批量编辑数据：确保一对一编辑时数组长度匹配（可选，后端也会校验）
        let formattedBatchEditData = params.batchEditData;
        if (Array.isArray(formattedBatchEditData) && formattedBatchEditData.length > 0) {
          // 过滤一对一编辑中的无效字典数据
          formattedBatchEditData = formattedBatchEditData.filter(item => item && typeof item === 'object');
          if (formattedBatchEditData.length !== validInventoryIds.length) {
            console.warn('批量一对一编辑：有效数据长度与库存ID列表长度不匹配，后端将进一步校验');
          }
        }

        // 4. 构建提交参数（与后端API请求体格式对齐）
        const submitParams = {
          inventory_ids: validInventoryIds, // 与后端字段名对齐（下划线命名）
          batch_edit_data: formattedBatchEditData, // 与后端字段名对齐（下划线命名）
        };

        // 5. 调用批量编辑接口，发起POST请求
        const result = await request<BatchEditInventoryResponse>('/inventory/batch/edit', {
          method: 'POST',
          body: submitParams,
        });

        // 6. 响应格式校验与返回
        resolve(result as BatchEditInventoryResponse);
      } catch (error) {
        // 标准化错误处理，与其他方法保持一致
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  },

  // 删除库存记录
  deleteInventory: (inventoryId: number | string): Promise<ApiSuccessResponse> => {
    // 确保inventoryId是数字（排除undefined）
    const inventoryIdNum = Number(inventoryId);
    if (isNaN(inventoryIdNum)) {
      return Promise.reject(new Error('无效的库存ID'));
    }
    return request(`/inventory/${inventoryIdNum}`, {
      method: 'DELETE',
    });
  },

  // 批量借出库存
  batchLendInventory: (data: any): Promise<ApiSuccessResponse> => request('/inventory/lend', {
    method: 'POST',
    body: data,
  }),

  // 批量修改库存
  batchModifyInventory: (data: any): Promise<ApiSuccessResponse> => request('/inventory/modify', {
    method: 'POST',
    body: data,
  }),

  // 批量归还库存
  batchReturnInventory: (data: any): Promise<ApiSuccessResponse> => request('/inventory/return', {
    method: 'POST',
    body: data,
  }),

  // 批量更新库存状态
  batchUpdateStatus: (data: any): Promise<ApiSuccessResponse> => request('/batch-update-status', {
    method: 'POST',
    body: data,
  }),

  // 获取最后地址信息
  getLastAddressInfo: (params: Record<string, any>): Promise<ApiSuccessResponse> =>
    request('/inventory/last-address-info', {
      method: 'POST',
      body: params,
    }),
};

// ===================== 库存数据格式化工具 =====================
/**
 * 格式化库存数据用于前端显示
 * @param inventoryData 原始库存数据
 */
export const formatInventoryForDisplay = (
  inventoryData: InventoryRawData | null | undefined
): InventoryDisplayData | null => {
  if (!inventoryData) return null;

  const inventory = inventoryData.inventory || {};
  const product = inventoryData.product || {};
  const feature = inventoryData.feature || {};
  const manufacturer = inventoryData.manufacturer || {};
  const location = inventoryData.location || {};
  const operationStats = inventoryData.operation_stats || {};
  const baseUrl = API_BASE.replace('/api', '');

  // 优先使用特征ID图片接口（确保featureId无undefined）
  const featureId = feature.商品特征ID === undefined ? '' : feature.商品特征ID;
  const imagePath = product.图片路径 || '';
  const fullImageUrl = featureId && !isNaN(Number(featureId))
  ? `${API_BASE.replace('/api', '')}/get_image_by_feature_id/${featureId}`
  : (imagePath ? `${API_BASE.replace('/api', '')}/image/${imagePath}` : '');

  // 核心修复：所有字段兜底，确保无undefined
  return {
    id: inventory.库存ID,
    productId: product.商品ID,
    featureId: featureId,
    productCode: product.货号 || '',
    manufacturerProductCode: product.厂家货号 || '',
    productType: product.类型 || '',
    status: inventory.状态 || '正常',
    batch: Number(inventory.批次) || 1,
    defectiveQuantity: Number(inventory.次品数量) || 0,
    stockQuantity: Number(operationStats.current_stock || inventory.库存数量) || 0,
    totalInQuantity: Number(operationStats.total_in_quantity) || 0,
    totalOutQuantity: Number(operationStats.total_out_quantity) || 0,
    totalLendQuantity: Number(operationStats.total_lend_quantity) || 0,
    totalReturnQuantity: Number(operationStats.total_return_quantity) || 0,
    addressId: location.地址ID,
    addressType: location.地址类型 !== undefined ? location.地址类型 : 1,
    floor: String(location.楼层 || ''),
    shelfNo: location.架号 || '',
    boxNo: location.框号 || '',
    packageNo: location.包号 || '',
    unit: inventory.单位 || '',
    manufacturerId: manufacturer.厂家ID === null || manufacturer.厂家ID === undefined ? '' : manufacturer.厂家ID,
    manufacturerName: manufacturer.厂家 || '',
    manufacturerAddress: manufacturer.厂家地址 || '',
    manufacturerPhone: manufacturer.电话 || '',
    unitPrice: feature.单价 || '',
    weight: feature.重量 || '',
    specification: feature.规格 || '',
    material: feature.材质 || '',
    color: feature.颜色 || '',
    shape: feature.形状 || '',
    style: feature.风格 || '',
    usage: product.用途 || '',
    remark: product.备注 || '',
    imagePath: imagePath,
    fullImageUrl: fullImageUrl,
    lastOperationTime: operationStats.last_operation_time || '',
    operator: '',
  };
};

/**
 * 格式化编辑表单数据
 * @param formData 表单数据
 */
export const formatEditInventoryData = (
  formData: Partial<InventoryDisplayData>
): FormattedEditInventoryData => {
  const baseUrl = API_BASE.replace('/api', '');
  // 核心修复：所有字段兜底，确保无undefined
  return {
    货号: formData.productCode || '',
    类型: formData.productType || '',
    单价: formData.unitPrice || '',
    重量: formData.weight || '',
    厂家: formData.manufacturerName || '',
    厂家地址: formData.manufacturerAddress || '',
    电话: formData.manufacturerPhone || '',
    地址类型: formData.addressType !== undefined ? formData.addressType : 1,
    楼层: String(formData.floor || ''),
    架号: formData.shelfNo || '',
    框号: formData.boxNo || '',
    包号: formData.packageNo || '',
    批次: Number(formData.batch) || 1,
    状态: formData.status || '正常',
    次品数量: Number(formData.defectiveQuantity) || 0,
    用途: formData.usage || '',
    规格: formData.specification || '',
    备注: formData.remark || '',
    厂家货号: formData.manufacturerProductCode || '',
    材质: formData.material || '',
    颜色: formData.color || '',
    形状: formData.shape || '',
    风格: formData.style || '',
    图片路径: formData.imagePath || formData.fullImageUrl?.replace(`${baseUrl}/`, '') || '',
    操作人: formData.operator || '系统',
  };
};