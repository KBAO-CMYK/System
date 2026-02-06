// 通用工具模块：请求函数、错误处理、通用格式化、基础类型
import { API_BASE } from '../../api';

// ===================== 基础类型定义 =====================
/** 通用请求选项类型（扩展fetch的RequestInit） */
export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: Record<string, any>;
  headers?: Record<string, string>;
}

/** 通用API成功响应类型 */
export interface ApiSuccessResponse<T = any> {
  status: 'success';
  message?: string;
  data?: T;
  [key: string]: any;
}

/** 表单验证规则类型 */
export interface ValidationRule {
  required?: boolean;
  label?: string;
  type?: 'number' | 'image' | 'string' | 'enum' | 'boolean';
  min?: number;
  enum?: string[];
}

// ===================== 通用工具函数 =====================
/**
 * 通用请求函数（核心增强：支持图片Blob返回 + 兼容null/undefined序列化）
 * @param endpoint 接口路径
 * @param options 请求选项
 */
export async function request<T = ApiSuccessResponse>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  try {
    const fetchOptions: RequestInit = {
      headers: { ...options.headers },
      ...options,
    } as RequestInit;

    // 区分请求格式：multipart/form-data（图片上传）不处理JSON序列化
    if (
      (fetchOptions.headers as Record<string, string>)['Content-Type'] !== 'multipart/form-data' &&
      options.body
    ) {
      fetchOptions.body = JSON.stringify(options.body, (key, value) => {
        if (value === null || value === undefined) return '';
        return value;
      });
      if (!(fetchOptions.headers as Record<string, string>)['Content-Type']) {
        (fetchOptions.headers as Record<string, string>)['Content-Type'] = 'application/json';
      }
    }

    const response = await fetch(`${API_BASE}${endpoint}`, fetchOptions);

    // 检查响应状态
    if (!response.ok) {
      let errorMessage = '请求失败';
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
      } catch (e) {
        errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      }
      throw new Error(errorMessage);
    }

    if (response.status === 204) {
      return { status: 'success', message: '操作成功' } as T;
    }

    const data = await response.json();
    return normalizeData(data) as T;

    // 标准化空值（前端展示友好）
    function normalizeData(obj: any): any {
      if (typeof obj !== 'object' || obj === null) return obj;
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          if (obj[key] === null || obj[key] === undefined) {
            obj[key] = '';
          } else if (typeof obj[key] === 'object') {
            normalizeData(obj[key]);
          }
        }
      }
      return obj;
    }
  } catch (error) {
    console.error('API请求错误:', error);
    throw error instanceof Error ? error : new Error(String(error));
  }
}

/**
 * 图片请求专用函数（返回Blob数据）
 */
export async function imageRequest(endpoint: string, options: RequestOptions = {}): Promise<Blob> {
  try {
    const fetchOptions: RequestInit = {
      headers: { ...options.headers },
      ...options,
    } as RequestInit;

    // 区分请求格式：multipart/form-data（图片上传）不处理JSON序列化
    if (
      (fetchOptions.headers as Record<string, string>)['Content-Type'] !== 'multipart/form-data' &&
      options.body
    ) {
      fetchOptions.body = JSON.stringify(options.body, (key, value) => {
        if (value === null || value === undefined) return '';
        return value;
      });
      if (!(fetchOptions.headers as Record<string, string>)['Content-Type']) {
        (fetchOptions.headers as Record<string, string>)['Content-Type'] = 'application/json';
      }
    }

    const response = await fetch(`${API_BASE}${endpoint}`, fetchOptions);

    // 检查响应状态
    if (!response.ok) {
      let errorMessage = '请求失败';
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
      } catch (e) {
        errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      }
      throw new Error(errorMessage);
    }

    return response.blob();
  } catch (error) {
    console.error('API请求错误:', error);
    throw error instanceof Error ? error : new Error(String(error));
  }
}

/**
 * 构建URL查询参数（增强：过滤空值）
 * @param params 查询参数对象
 */
export function buildQueryParams(params: Record<string, any>): string {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== '') {
      queryParams.append(key, String(value));
    }
  });
  return queryParams.toString();
}

/**
 * 图片上传专用函数（处理form-data）
 * @param endpoint 接口路径
 * @param formData 表单数据
 */
export async function uploadFileRequest<T = ApiSuccessResponse>(
  endpoint: string,
  formData: FormData
): Promise<T> {
  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      let errorMessage = '图片上传失败';
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
      } catch (e) {
        errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    const normalizeData = (obj: any): any => {
      if (typeof obj !== 'object' || obj === null) return obj;
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          if (obj[key] === null || obj[key] === undefined) {
            obj[key] = '';
          } else if (typeof obj[key] === 'object') {
            normalizeData(obj[key]);
          }
        }
      }
      return obj;
    };
    return normalizeData(data) as T;
  } catch (error) {
    console.error('图片上传错误:', error);
    throw error instanceof Error ? error : new Error(String(error));
  }
}

// ===================== 通用工具方法 =====================
/**
 * 错误处理工具函数（增强：区分图片上传/加载错误 + 新增图片添加错误场景）
 * @param error 错误对象
 * @param defaultMessage 默认错误信息
 */
export const handleApiError = (
  error: unknown,
  defaultMessage = '操作失败'
): string => {
  console.error('API错误详情:', error);
  const err = error instanceof Error ? error : new Error(String(error));

  if (err.message.includes('Failed to fetch')) {
    return '网络异常，请检查服务器连接';
  }
  if (err.message.includes('Request Entity Too Large')) {
    return '图片大小超过限制（最大16MB），请压缩后重新上传';
  }
  if (err.message.includes('特征ID')) {
    return `图片操作失败：${err.message}`;
  }
  if (err.message.includes('覆盖现有图片')) {
    return `图片上传失败：${err.message}`;
  }
  if (err.message.includes('HTTP')) {
    return err.message.replace('HTTP ', '请求错误：');
  }

  return err.message || defaultMessage;
};

/**
 * 数据验证工具函数（增强：支持图片格式验证 + boolean类型验证）
 * @param data 表单数据
 * @param rules 验证规则
 */
export const validateFormData = (
  data: Record<string, any>,
  rules: Record<string, ValidationRule> = {}
): true => {
  const errors: string[] = [];

  Object.entries(rules).forEach(([field, rule]) => {
    const value = data[field];
    const valStr = String(value).trim();

    if (rule.required && valStr === '') {
      errors.push(`${rule.label || field}为必填项`);
      return;
    }

    if (rule.type === 'number' && valStr !== '' && isNaN(Number(valStr))) {
      errors.push(`${rule.label || field}必须为数字`);
      return;
    }

    if (rule.type === 'boolean' && valStr !== '' && !['true', 'false'].includes(valStr)) {
      errors.push(`${rule.label || field}必须为布尔值（true/false）`);
      return;
    }

    if (rule.min !== undefined && !isNaN(Number(valStr)) && Number(valStr) < rule.min) {
      errors.push(`${rule.label || field}不能小于${rule.min}`);
    }

    if (rule.enum && valStr !== '' && !rule.enum.includes(valStr)) {
      errors.push(`${rule.label || field}必须是：${rule.enum.join('、')}`);
    }

    if (rule.type === 'image' && value) {
      const allowedTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/bmp', 'image/webp'];
      const file = value as File;
      if (!file.type || !allowedTypes.includes(file.type)) {
        errors.push(`${rule.label || field}格式不支持，仅允许：png/jpg/jpeg/gif/bmp/webp`);
      }
      const maxSize = 16 * 1024 * 1024;
      if (file.size > maxSize) {
        errors.push(`${rule.label || field}大小超过16MB，请压缩后上传`);
      }
    }
  });

  if (errors.length > 0) {
    throw new Error(errors.join('；'));
  }

  return true;
};

/**
 * 图片路径处理工具函数（适配特征ID接口 + 新上传接口）
 * @param imageUrl 图片URL/路径
 * @param featureId 商品特征ID
 */
export const processImagePath = (
  imageUrl: string | undefined,
  featureId: number | string | undefined
): string => {
  const baseUrl = API_BASE.replace('/api', '');
  // 核心修复：严格校验featureId，排除undefined
  if (featureId !== undefined && featureId !== null && !isNaN(Number(featureId))) {
    return `${API_BASE}/get_image_by_feature_id/${featureId}`;
  }

  // 完整URL转相对路径（用于存储到后端）
  if (imageUrl && imageUrl.startsWith(baseUrl)) {
    return imageUrl.replace(`${baseUrl}/`, '');
  }

  // 相对路径转完整URL（无特征ID时回退）
  if (imageUrl && !imageUrl.startsWith('http')) {
    return `${baseUrl}/${imageUrl}`;
  }

  return imageUrl || '';
};