<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { API_BASE } from '../../../lib/api';
  import { inventoryApi } from '../../../lib/api';
  import type { MoreImageParams, MoreImageResponse, ImageAddResponse } from '../../../lib/api';

  // ===================== 1. 核心类型定义 =====================
  interface CacheItem {
    value: string;
    timestamp: number;
  }

  type ImageErrorEvent = ErrorEvent<HTMLImageElement>;

  interface SelectedFileItem {
    file: File;
    uploadStatus: 'pending' | 'uploading' | 'success' | 'failed';
    errorMsg?: string;
  }

  // ===================== 2. 核心配置 =====================
  export let featureId: number | string | undefined;
  export let productCode: string = '';
  export let inventoryId: number | string | undefined = '';
  export let showMessage: (msg: string, type: string) => void = () => {};
  export let onRefresh: () => Promise<void> = async () => {};

  const ERROR_PLACEHOLDER: string = 'https://picsum.photos/40/40?grayscale&text=无图';
  const BACKUP_PLACEHOLDER: string = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48Y2lyY2xlIGN4PSIyMCIgY3k9IjIwIiByPSIxOCIgZmlsbD0iI2Y1ZjdmYSIvPjxwYXRoIGQ9Ik0yMCAxNUEyIDIgMCAwIDEgMjIgMTdWMjNBMiAyIDAgMCAxIDIwIDI1QTIgMiAwIDAgMSAxOCAyM1YxN0EyIDIgMCAwIDEgMjAgMTUiIHN0cm9rZT0iIzc2NzY3NiIgc3Ryb2tlLXdpZHRoPSIxIi8+PHRleHQgeD0iMjAiIHk9IjI4IiBmb250LWZhbWlseT0iQXJpYWwsIHNhbnMtc2VyaWYiIGZvbnQtc2lnZT0iMTIiIGZpbGw9IiM3Njc2NzYiIHg9IjIwIiB5PSIyOCIgdGV4dC1hbmNob3I9Im1pZGRsZSI+5peg5ZuPCjx0ZXh0Lz48L3N2Zz4=';

  // ===================== 3. 缓存配置 =====================
  const CACHE_PREFIX: string = 'product_image_folder_';
  const CACHE_EXPIRE_SECONDS: number = 3600;
  const MAX_CACHE_ITEMS: number = 200;
  const memoryCache: Map<string, CacheItem> = new Map();

  let isLocalStorageAvailable: boolean = false;
  try {
    const testKey = '__inventory_image_folder_test__';
    localStorage.setItem(testKey, '');
    localStorage.removeItem(testKey);
    isLocalStorageAvailable = true;
  } catch (e) {
    console.warn('当前环境不支持localStorage，将仅使用内存缓存', e);
    isLocalStorageAvailable = false;
  }

  const devicePixelRatio = window.devicePixelRatio || 1;
  function getHighDefinitionImageUrl(baseUrl: string): string {
    if (devicePixelRatio > 1.5) {
      return `${baseUrl}&dpi=${devicePixelRatio}`;
    }
    return baseUrl;
  }

  // ===================== 状态 =====================
  let isOpen = false;
  let imageList: Array<{ id?: number; image_path: string; full_image_url: string }> = [];
  let loading = false;
  let uploadLoading = false;
  let selectedFiles: SelectedFileItem[] = [];
  let imageCount = 0;
  const imageErrorState = new Map<string, boolean>();
  let isDragging = false; // 拖拽状态
  // 🔴 新增：大图预览状态
  let isPreviewOpen = false; // 大图预览是否打开
  let previewImageUrl = ''; // 当前预览的大图URL
  let currentPreviewIndex = 0; // 当前预览的图片索引

  // ===================== 缓存操作函数 =====================
  function getCache(key: string): string | null {
    const memoryItem = memoryCache.get(key);
    if (memoryItem) {
      const now = Date.now();
      if (now - memoryItem.timestamp < CACHE_EXPIRE_SECONDS * 1000) {
        return memoryItem.value;
      }
      if (memoryItem.value.startsWith('blob:')) {
        URL.revokeObjectURL(memoryItem.value);
      }
      memoryCache.delete(key);
    }

    if (!isLocalStorageAvailable) return null;

    try {
      const storageStr = localStorage.getItem(CACHE_PREFIX + key);
      if (!storageStr) return null;

      const storageItem = JSON.parse(storageStr) as CacheItem;
      if (!storageItem || typeof storageItem.value !== 'string' || typeof storageItem.timestamp !== 'number') {
        localStorage.removeItem(CACHE_PREFIX + key);
        return null;
      }

      const now = Date.now();
      if (now - storageItem.timestamp < CACHE_EXPIRE_SECONDS * 1000) {
        memoryCache.set(key, storageItem);
        return storageItem.value;
      }
      localStorage.removeItem(CACHE_PREFIX + key);
    } catch (e) {
      console.warn('读取缓存失败', e);
    }
    return null;
  }

  function setCache(key: string, value: string): void {
    if (!key || !value) return;

    const cacheItem: CacheItem = { value, timestamp: Date.now() };
    memoryCache.set(key, cacheItem);
    if (memoryCache.size > MAX_CACHE_ITEMS) {
      const oldestEntry = Array.from(memoryCache.entries())
        .sort((a, b) => a[1].timestamp - b[1].timestamp)[0];
      if (oldestEntry) {
        if (oldestEntry[1].value.startsWith('blob:')) {
          URL.revokeObjectURL(oldestEntry[1].value);
        }
        memoryCache.delete(oldestEntry[0]);
      }
    }

    if (!isLocalStorageAvailable) return;

    try {
      localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(cacheItem));

      const cacheKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const fullKey = localStorage.key(i);
        if (fullKey?.startsWith(CACHE_PREFIX)) cacheKeys.push(fullKey);
      }

      if (cacheKeys.length > MAX_CACHE_ITEMS) {
        const cacheItems = cacheKeys.map(k => ({
          key: k,
          item: JSON.parse(localStorage.getItem(k) || '{}') as CacheItem
        })).filter(item => item.item.timestamp)
          .sort((a, b) => a.item.timestamp - b.item.timestamp);

        if (cacheItems.length > 0) {
          localStorage.removeItem(cacheItems[0].key);
        }
      }
    } catch (e) {
      console.warn('写入本地缓存失败', e);
    }
  }

  function clearFeatureCache(featureId: number | string | undefined): void {
    if (!featureId) return;
    const featureIdStr = String(featureId);

    for (const [key] of memoryCache.entries()) {
      if (key.startsWith(`${featureIdStr}_folder_`)) {
        const cacheItem = memoryCache.get(key);
        if (cacheItem?.value.startsWith('blob:')) {
          URL.revokeObjectURL(cacheItem.value);
        }
        memoryCache.delete(key);
      }
    }

    if (!isLocalStorageAvailable) return;

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const fullKey = localStorage.key(i);
        if (fullKey?.startsWith(CACHE_PREFIX + featureIdStr + '_folder_')) {
          localStorage.removeItem(fullKey);
          i--;
        }
      }
    } catch (e) {
      console.warn('清理特征ID缓存失败', e);
    }
  }

  function clearExpiredCache(): void {
    const now = Date.now();
    for (const [key, item] of memoryCache.entries()) {
      if (now - item.timestamp > CACHE_EXPIRE_SECONDS * 1000) {
        if (item.value.startsWith('blob:')) {
          URL.revokeObjectURL(item.value);
        }
        memoryCache.delete(key);
      }
    }

    if (!isLocalStorageAvailable) return;

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const fullKey = localStorage.key(i);
        if (fullKey?.startsWith(CACHE_PREFIX)) {
          const storageStr = localStorage.getItem(fullKey);
          if (!storageStr) continue;

          const storageItem = JSON.parse(storageStr) as CacheItem;
          if (now - storageItem.timestamp > CACHE_EXPIRE_SECONDS * 1000) {
            localStorage.removeItem(fullKey);
            i--;
          }
        }
      }
    } catch (e) {
      console.warn('清理过期缓存失败', e);
    }
  }

  // ===================== 图片URL生成逻辑 =====================
  function getImageUrl(imagePath: string): string {
      if (!imagePath || imagePath.trim() === '' || imagePath === 'undefined') {
        console.log(`[调试] 无效图片路径：${imagePath}，使用占位图`);
        return ERROR_PLACEHOLDER;
      }

      if (imagePath.startsWith('http://') || imagePath.startsWith('https://') || imagePath.startsWith('data:')) {
        const cacheKey = `${String(featureId)}_folder_${imagePath}_preview`;
        const cachedUrl = getCache(cacheKey);

        if (cachedUrl) {
          console.log(`[图片库] 预览URL命中缓存：${cachedUrl}`);
          return cachedUrl;
        }

        const timestamp = Date.now();
        const url = imagePath.includes('?') ? `${imagePath}&t=${timestamp}` : `${imagePath}?t=${timestamp}`;
        const hdUrl = getHighDefinitionImageUrl(url);
        setCache(cacheKey, hdUrl);
        return hdUrl;
      }

      if (!API_BASE || API_BASE.trim() === '') {
        console.warn('[getImageUrl] API_BASE为空，使用占位图');
        return ERROR_PLACEHOLDER;
      }

      const cacheKey = `${String(featureId)}_folder_${imagePath}_preview`;
      const cachedUrl = getCache(cacheKey);

      if (cachedUrl) {
        console.log(`[图片库] 预览URL命中缓存：${cachedUrl}`);
        return cachedUrl;
      }

      let baseUrl = API_BASE.trim();
      if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
        baseUrl = `http://${baseUrl}`;
      }

      const apiPath = 'get_image';
      let safePath = imagePath;
      if (safePath.startsWith('image/')) safePath = safePath.slice(6);
      safePath = `image/${safePath}`;
      const encodedPath = encodeURIComponent(safePath).replace(/%2F/g, '/');

      const timestamp = Date.now();
      let finalUrl = `${baseUrl}/${apiPath}`;
      finalUrl = finalUrl.replace(/([^:]\/)\/+/g, '$1');
      finalUrl = `${finalUrl}?path=${encodedPath}&t=${timestamp}`;
      finalUrl = getHighDefinitionImageUrl(finalUrl);

      setCache(cacheKey, finalUrl);
      console.log(`[图片库] 生成预览URL：${finalUrl}`);
      return finalUrl;
  }

  // ===================== 图片加载错误处理 =====================
  function handleImageError(e: ImageErrorEvent): void {
    const img = e.target as HTMLImageElement;
    const failedUrl = img.src;
    const imagePath = img.alt.replace(/商品图片/, '') || failedUrl;

    if (imageErrorState.get(imagePath) === true) {
      return;
    }

    if (failedUrl === BACKUP_PLACEHOLDER) {
      console.warn(`[图片库] 最终备份占位符加载失败：${failedUrl}`);
      return;
    }

    console.error(`[图片库] 图片加载失败：${failedUrl}，特征ID：${featureId}`);

    if (failedUrl !== ERROR_PLACEHOLDER) {
      img.src = ERROR_PLACEHOLDER;

      const errorHandler = () => {
        imageErrorState.set(imagePath, true);
        img.src = BACKUP_PLACEHOLDER;
        img.removeEventListener('error', errorHandler);
      };

      img.removeEventListener('error', errorHandler);
      img.addEventListener('error', errorHandler, { once: true });
    } else if (failedUrl === ERROR_PLACEHOLDER && !imageErrorState.get(imagePath)) {
      imageErrorState.set(imagePath, true);
      img.src = BACKUP_PLACEHOLDER;
    }
  }

  // ===================== 初始化逻辑 =====================
  onMount(async () => {
    console.log('[初始化] 传入的featureId值：', featureId, '类型：', typeof featureId);
    clearExpiredCache();
    if (featureId && !isNaN(Number(featureId))) {
      await fetchImageList();
    } else {
      console.warn('[初始化] featureId无效：', featureId);
    }

    // 🔴 新增：监听ESC键关闭大图预览
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isPreviewOpen) {
        closePreview();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
    };
  });

  $: if (featureId && !isNaN(Number(featureId))) {
    console.log('[监听] featureId变化：', featureId);
    clearFeatureCache(featureId);
    fetchImageList();
  }

  // ===================== 获取图片列表 =====================
  async function fetchImageList() {
    if (!featureId || isNaN(Number(featureId))) {
      console.warn('[fetchImageList] featureId无效，跳过查询：', featureId);
      return;
    }
    const featureIdNum = Number(featureId);
    loading = true;
    try {
      console.log(`[调试] 开始获取特征ID ${featureIdNum} 的图片列表`);
      const response = await inventoryApi.getImagesByFeatureId(featureIdNum);
      console.log(`[调试] getImagesByFeatureId响应：`, response);
      if (response.success) {
        const rawList = (response.data || []).filter(item => item.image_path && item.image_path.trim() !== '');
        const uniqueMap = new Map();
        rawList.forEach(item => {
          const key = item.image_path;
          if (!uniqueMap.has(key) || (item.id && uniqueMap.get(key).id < item.id)) {
            uniqueMap.set(key, item);
          }
        });
        imageList = Array.from(uniqueMap.values());
        imageCount = imageList.length;
        console.log(`[调试] 去重后图片列表：`, imageList);
      } else {
        showMessage('获取图片列表失败', 'error');
      }
    } catch (error) {
      console.error('获取图片列表异常：', error);
      showMessage(`获取图片失败：${(error as Error).message}`, 'error');
      imageList = [];
      imageCount = 0;
    } finally {
      loading = false;
    }
  }

  function openImageFolder() {
    if (!featureId || isNaN(Number(featureId))) {
      showMessage('无效的商品特征ID，无法查看图片', 'warning');
      return;
    }
    fetchImageList().then(() => {
      isOpen = true;
    });
  }

  function closeImageFolder() {
    isOpen = false;
    selectedFiles = [];
    imageErrorState.clear();
    isDragging = false;
    // 🔴 新增：关闭大图预览，恢复页面滚动
    isPreviewOpen = false;
    document.body.style.overflow = 'auto';
  }

  // ===================== 文件验证通用函数 =====================
  function validateFile(file: File): { valid: boolean; errorMsg?: string } {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp'];
    const allowedExts = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'];
    const maxSize = 16 * 1024 * 1024; // 16MB

    const fileExt = file.name.toLowerCase().split('.').pop() || '';
    const isTypeAllowed = allowedTypes.includes(file.type) || allowedExts.includes(fileExt);
    if (!isTypeAllowed) {
      return {
        valid: false,
        errorMsg: `文件${file.name}格式不支持，仅支持JPG/PNG/GIF/WEBP/BMP`
      };
    }

    if (file.size > maxSize) {
      return {
        valid: false,
        errorMsg: `文件${file.name}大小超过16MB（当前：${(file.size / 1024 / 1024).toFixed(2)}MB）`
      };
    }

    return { valid: true };
  }

  // ===================== 文件选择逻辑 =====================
  function handleFileSelect(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) {
      selectedFiles = [];
      showMessage('未选择任何图片文件', 'warning');
      return;
    }

    processFiles(Array.from(input.files));
    input.value = '';
  }

  // ===================== 拖拽事件处理 =====================
  function handleDragOver(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    isDragging = true;
    e.dataTransfer!.dropEffect = 'copy';
  }

  function handleDragLeave(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const target = e.target as HTMLElement;
    if (!target.closest('.upload-area')) {
      isDragging = false;
    }
  }

  async function handleDrop(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    isDragging = false;

    if (!e.dataTransfer || !e.dataTransfer.files || e.dataTransfer.files.length === 0) {
      showMessage('未拖入任何文件', 'warning');
      return;
    }

    processFiles(Array.from(e.dataTransfer.files));
  }

  // ===================== 通用文件处理函数 =====================
  function processFiles(files: File[]) {
    const newSelectedFiles: SelectedFileItem[] = [];
    let errorCount = 0;

    files.forEach(file => {
      const validation = validateFile(file);
      if (!validation.valid) {
        showMessage(validation.errorMsg!, 'error');
        errorCount++;
        return;
      }

      newSelectedFiles.push({
        file,
        uploadStatus: 'pending'
      });
    });

    const existingPendingFiles = selectedFiles.filter(item => item.uploadStatus === 'pending');
    selectedFiles = [...existingPendingFiles, ...newSelectedFiles];

    if (newSelectedFiles.length === 0) {
      showMessage('没有符合条件的图片文件', 'warning');
    } else {
      const msg = errorCount > 0
        ? `已选择${newSelectedFiles.length}个有效图片文件（${errorCount}个文件验证失败）`
        : `已选择${newSelectedFiles.length}个有效图片文件`;
      showMessage(msg, 'success');
      console.log('选中的文件列表：', selectedFiles.map(item => item.file.name));
    }
  }

  // ===================== 批量上传逻辑 =====================
  async function uploadImages() {
    if (!featureId || isNaN(Number(featureId))) {
      showMessage('商品特征ID无效（空/非数字），无法上传', 'error');
      console.error('[uploadImages] featureId无效：', featureId);
      return;
    }
    const featureIdNum = Number(featureId);
    const trimmedProductCode = productCode?.trim() || '';
    if (!trimmedProductCode) {
      showMessage('商品货号不能为空（不能为空格）', 'warning');
      console.log('[uploadImages] 货号为空：', productCode);
      return;
    }
    if (selectedFiles.length === 0) {
      showMessage('请选择要上传的图片文件', 'warning');
      return;
    }

    const resetFiles = [...selectedFiles].map(file => ({
      ...file,
      uploadStatus: file.uploadStatus === 'uploading' ? 'pending' : file.uploadStatus,
      errorMsg: undefined
    }));
    selectedFiles = resetFiles;
    await tick();

    uploadLoading = true;
    let successCount = 0;
    let failCount = 0;

    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        const fileItem = { ...selectedFiles[i] };
        const file = fileItem.file;

        if (fileItem.uploadStatus !== 'pending') continue;

        const updatingFiles = [...selectedFiles];
        updatingFiles[i] = { ...fileItem, uploadStatus: 'uploading' };
        selectedFiles = updatingFiles;
        await tick();

        try {
          const moreImageParams: MoreImageParams = {
            feature_id: featureIdNum,
            product_code: trimmedProductCode,
            file: file,
            host: window.location.host
          };
          console.log(`[uploadImages] 上传文件${i+1}/${selectedFiles.length}：${file.name}`, moreImageParams);

          const moreImageResponse: MoreImageResponse = await inventoryApi.moreImage(moreImageParams);
          console.log(`[uploadImages] 文件${file.name}上传响应：`, moreImageResponse);

          const isSuccess =
            moreImageResponse.success === true ||
            moreImageResponse.status === 'success' ||
            moreImageResponse.status === 'ok' ||
            (moreImageResponse.message && moreImageResponse.message.includes('成功')) ||
            (moreImageResponse.code && moreImageResponse.code === 200);

          if (!isSuccess) {
            throw new Error(moreImageResponse.message || '图片保存+CSV更新失败');
          }

          const successFiles = [...selectedFiles];
          successFiles[i] = { ...fileItem, uploadStatus: 'success' };
          selectedFiles = successFiles;
          successCount++;
          await tick();
          console.log(`[uploadImages] 文件${file.name}上传成功`);

        } catch (error) {
          const errorMsg = (error as Error).message;
          const failedFiles = [...selectedFiles];
          failedFiles[i] = {
            ...fileItem,
            uploadStatus: 'failed',
            errorMsg: errorMsg
          };
          selectedFiles = failedFiles;
          failCount++;
          await tick();
          console.error(`[uploadImages] 文件${file.name}上传失败：`, errorMsg);
        }
      }

      clearFeatureCache(featureId);
      setTimeout(async () => {
        await fetchImageList();
        if (onRefresh) await onRefresh();
      }, 800);

    } catch (error) {
      const errorMsg = (error as Error).message;
      console.error('[uploadImages] 批量上传全局异常：', errorMsg);

      const errorFiles = selectedFiles.map(file => ({
        ...file,
        uploadStatus: file.uploadStatus === 'uploading' ? 'failed' : file.uploadStatus,
        errorMsg: file.errorMsg || errorMsg
      }));
      selectedFiles = errorFiles;
      await tick();
    } finally {
      uploadLoading = false;
      await tick();
    }
  }

  // ===================== 重试上传 =====================
  async function retryUpload(fileItem: SelectedFileItem) {
    if (fileItem.uploadStatus !== 'failed') return;

    const featureIdNum = Number(featureId);
    const trimmedProductCode = productCode?.trim() || '';

    const index = selectedFiles.findIndex(item =>
      item.file.name === fileItem.file.name &&
      item.file.size === fileItem.file.size
    );

    if (index === -1) return;

    const updatingFiles = [...selectedFiles];
    updatingFiles[index] = { ...fileItem, uploadStatus: 'uploading' };
    selectedFiles = updatingFiles;
    await tick();

    try {
      const moreImageParams: MoreImageParams = {
        feature_id: featureIdNum,
        product_code: trimmedProductCode,
        file: fileItem.file,
        host: window.location.host
      };

      const moreImageResponse: MoreImageResponse = await inventoryApi.moreImage(moreImageParams);
      const isSuccess =
        moreImageResponse.success === true ||
        moreImageResponse.status === 'success' ||
        moreImageResponse.status === 'ok' ||
        (moreImageResponse.message && moreImageResponse.message.includes('成功')) ||
        (moreImageResponse.code && moreImageResponse.code === 200);

      if (!isSuccess) {
        throw new Error(moreImageResponse.message || '重试上传失败');
      }

      const successFiles = [...selectedFiles];
      successFiles[index] = { ...fileItem, uploadStatus: 'success', errorMsg: undefined };
      selectedFiles = successFiles;
      await tick();

      clearFeatureCache(featureId);
      await fetchImageList();
      if (onRefresh) await onRefresh();

    } catch (error) {
      const errorMsg = (error as Error).message;
      const failedFiles = [...selectedFiles];
      failedFiles[index] = {
        ...fileItem,
        uploadStatus: 'failed',
        errorMsg: errorMsg
      };
      selectedFiles = failedFiles;
      await tick();
    }
  }

  // ===================== 删除图片逻辑 =====================
  async function deleteSelectedImages(ids: number[]) {
    if (ids.length === 0) {
      showMessage('未选择任何要删除的图片', 'warning');
      return;
    }

    const originalMessage = showMessage('正在删除图片...', 'loading');
    try {
      const deleteParams = {
        imageIds: ids,
      };

      console.log('[删除图片] 调用新删除接口参数：', deleteParams);

      if (!API_BASE) {
        throw new Error('API_BASE未配置，无法调用删除接口');
      }
      let deleteApiUrl = `${API_BASE}/delete-more-image`;
      deleteApiUrl = deleteApiUrl.replace(/([^:]\/)\/+/g, '$1');

      const response = await fetch(deleteApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(deleteParams)
      });

      if (!response.ok) {
        throw new Error(`接口请求失败，状态码：${response.status}`);
      }

      const deleteResult = await response.json();
      console.log('[删除图片] 新接口响应：', deleteResult);

      if (deleteResult.status === 'success' || deleteResult.status === 'partial_success') {
        const successMsg = deleteResult.status === 'success'
          ? '图片删除成功'
          : `部分图片删除成功（成功${deleteResult.success_count}个，失败${deleteResult.fail_count}个）`;
        showMessage(successMsg, 'success');

        if (deleteResult.fail_count > 0 && deleteResult.details) {
          const failDetails = deleteResult.details
            .filter((item: any) => item.status === 'fail')
            .map((item: any) => `图片ID${item.id}：${item.message}`)
            .join('；');
          console.warn('[删除图片] 部分失败详情：', failDetails);
          showMessage(`失败详情：${failDetails}`, 'warning');
        }

        clearFeatureCache(featureId);
        await fetchImageList();
        if (onRefresh) await onRefresh();
      } else {
        throw new Error(deleteResult.message || '图片删除失败');
      }

    } catch (error) {
      const errorMsg = (error as Error).message;
      console.error('[删除图片] 调用新接口失败：', errorMsg);
      showMessage(`删除失败：${errorMsg}`, 'error');
    }
  }

  // 🔴 新增：大图预览相关函数
  // 打开大图预览
  function handlePreviewImage(image: { id?: number; image_path: string; full_image_url: string }, index: number) {
    currentPreviewIndex = index;
    // 优先使用full_image_url（大图），没有则用getImageUrl生成的高清URL
    previewImageUrl = image.full_image_url && image.full_image_url.trim() !== ''
      ? image.full_image_url
      : getImageUrl(image.image_path);
    isPreviewOpen = true;
    // 禁止页面滚动，防止背景滚动
    document.body.style.overflow = 'hidden';
  }

  // 关闭大图预览
  function closePreview() {
    isPreviewOpen = false;
    // 恢复页面滚动
    document.body.style.overflow = 'auto';
  }

  // 上一张图片
  function prevImage() {
    if (currentPreviewIndex > 0) {
      currentPreviewIndex--;
      const prevImg = imageList[currentPreviewIndex];
      previewImageUrl = prevImg.full_image_url && prevImg.full_image_url.trim() !== ''
        ? prevImg.full_image_url
        : getImageUrl(prevImg.image_path);
    }
  }

  // 下一张图片
  function nextImage() {
    if (currentPreviewIndex < imageList.length - 1) {
      currentPreviewIndex++;
      const nextImg = imageList[currentPreviewIndex];
      previewImageUrl = nextImg.full_image_url && nextImg.full_image_url.trim() !== ''
        ? nextImg.full_image_url
        : getImageUrl(nextImg.image_path);
    }
  }
</script>

<button
  class="more-images-btn"
  on:click={openImageFolder}
  disabled={!featureId || loading}
  title="查看该商品的所有图片"
>
  {#if loading}
    <span class="loading-spinner">●</span>
  {:else}
    📁 {imageCount}
  {/if}
</button>

{#if isOpen}
  <div class="image-folder-overlay" on:click={closeImageFolder}>
    <div class="image-folder-modal" on:click|stopPropagation>
      <div class="modal-header">
        <h3>
          商品图片库
          <span class="feature-id-tag">特征ID：{featureId}</span>
          <span class="product-code-tag">货号：{productCode || '未设置'}</span>
        </h3>
        <button class="close-btn" on:click={closeImageFolder}>×</button>
      </div>

      <!-- 拖拽上传区域 -->
      <div
        class="upload-area {isDragging ? 'drag-over' : ''}"
        on:dragover={handleDragOver}
        on:dragleave={handleDragLeave}
        on:drop={handleDrop}
      >
        <div class="upload-input-wrapper">
          <input
            type="file"
            accept="image/*"
            on:change={handleFileSelect}
            id="image-upload-{inventoryId}"
            class="file-input"
            multiple
          />
          <label for="image-upload-{inventoryId}" class="upload-btn">
            <span class="plus-icon">+</span>
            上传新图片
          </label>
        </div>
        {#if isDragging}
          <div class="drag-hint">释放鼠标上传图片</div>
        {/if}

        {#if selectedFiles.length > 0}
          <div class="selected-files-container">
            <div class="selected-files-header">
              已选择 {selectedFiles.length} 个文件：
              <button
                class="confirm-upload-btn"
                on:click={uploadImages}
                disabled={uploadLoading || selectedFiles.every(item => item.uploadStatus !== 'pending')}
              >
                {uploadLoading ? '批量上传中...' : '确认批量上传'}
              </button>
            </div>
            <div class="selected-files-list">
              {#each selectedFiles as fileItem, index}
                <div class="selected-file-item">
                  <span class="file-name">{fileItem.file.name}</span>
                  {#if fileItem.uploadStatus === 'pending'}
                    <span class="status pending">待上传</span>
                  {:else if fileItem.uploadStatus === 'uploading'}
                    <span class="status uploading">上传中...</span>
                  {:else if fileItem.uploadStatus === 'success'}
                    <span class="status success">✅ 上传成功</span>
                  {:else if fileItem.uploadStatus === 'failed'}
                    <span class="status failed">❌ 上传失败</span>
                    <button
                      class="retry-btn"
                      on:click={() => retryUpload(fileItem)}
                      title="重试上传该文件"
                    >
                      重试
                    </button>
                    <span class="error-msg">{fileItem.errorMsg || '未知错误'}</span>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>

      <div class="image-grid-container">
        {#if loading}
          <div class="grid-loading">加载图片中...</div>
        {:else if imageList.length === 0}
          <div class="no-images">暂无图片，点击"+"添加或拖拽图片到上传区域</div>
        {:else}
          <div class="image-grid">
            {#each imageList as image, index (image.id ?? `${image.image_path}_${index}`)}
              <div class="image-card">
                <!-- 🔴 新增：点击缩略图打开大图预览 -->
                <img
                  src={getImageUrl(image.image_path)}
                  alt={`商品图片${image.id || ''}`}
                  class="image-thumbnail"
                  loading="lazy"
                  on:error={handleImageError}
                  on:click={() => handlePreviewImage(image, index)}
                  title="点击查看大图"
                />
                <div class="image-path">
                  {image.image_path.substring(image.image_path.lastIndexOf('/') + 1)}
                </div>
                <button
                  class="delete-img-btn"
                  on:click={() => deleteSelectedImages([image.id as number])}
                >
                  删除
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <!-- 🔴 新增：大图预览模态框 -->
      {#if isPreviewOpen}
        <div class="preview-overlay" on:click={closePreview}>
          <div class="preview-modal" on:click|stopPropagation>
            <button class="preview-close-btn" on:click={closePreview}>×</button>
            <button
              class="preview-prev-btn"
              on:click={prevImage}
              disabled={currentPreviewIndex === 0}
            >
              ←
            </button>
            <div class="preview-image-container">
              <img
                src={previewImageUrl}
                alt="商品大图预览"
                class="preview-large-img"
                on:error={handleImageError}
                loading="eager"
              />
            </div>
            <button
              class="preview-next-btn"
              on:click={nextImage}
              disabled={currentPreviewIndex === imageList.length - 1}
            >
              →
            </button>
          </div>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .product-code-tag {
    font-size: 12px;
    color: #409eff;
    font-weight: normal;
    margin-left: 8px;
  }
  .delete-img-btn {
    margin: 4px;
    padding: 2px 6px;
    font-size: 10px;
    background: #e74c3c;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
  }
  .delete-img-btn:hover {
    background: #c0392b;
  }
  .more-images-btn {
    padding: 2px 6px;
    border: 1px solid #dcdfe6;
    border-radius: 4px;
    background: #f8f9fa;
    color: #409eff;
    font-size: 11px;
    cursor: pointer;
    margin-left: 4px;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    transition: all 0.2s ease;
  }
  .more-images-btn:hover {
    background: #ecf5ff;
    border-color: #409eff;
  }
  .more-images-btn:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
  .loading-spinner {
    animation: spin 1s linear infinite;
    font-size: 8px;
  }
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  .image-folder-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  }
  .image-folder-modal {
    width: 90%;
    max-width: 800px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
    overflow: hidden;
    position: relative;
    animation: modalFadeIn 0.3s ease;
  }
  @keyframes modalFadeIn {
    from { opacity: 0; transform: translateY(-20px); }
    to { opacity: 1; transform: translateY(0px); }
  }
  .modal-header {
    padding: 16px 20px;
    background: linear-gradient(135deg, #f5f7fa, #e4e7ed);
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid #e4e7ed;
  }
  .modal-header h3 {
    margin: 0;
    font-size: 16px;
    color: #303133;
  }
  .feature-id-tag {
    font-size: 12px;
    color: #909399;
    font-weight: normal;
    margin-left: 8px;
  }
  .close-btn {
    background: transparent;
    border: none;
    font-size: 20px;
    color: #909399;
    cursor: pointer;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    transition: background 0.2s ease;
  }
  .close-btn:hover {
    background: #e4e7ed;
    color: #606266;
  }
  .upload-area {
    padding: 16px 20px;
    border-bottom: 1px solid #e4e7ed;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
    min-height: 80px;
    transition: all 0.2s ease;
    position: relative;
  }
  .upload-area.drag-over {
    background: #f0f8ff;
    border: 2px dashed #409eff;
    border-radius: 8px;
  }
  .drag-hint {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    font-size: 14px;
    color: #409eff;
    font-weight: 500;
    pointer-events: none;
  }
  .file-input {
    display: none;
  }
  .upload-btn {
    padding: 8px 16px;
    border: 1px dashed #409eff;
    border-radius: 6px;
    background: #ecf5ff;
    color: #409eff;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    transition: all 0.2s ease;
  }
  .upload-btn:hover {
    background: #409eff;
    color: white;
  }
  .plus-icon {
    font-size: 16px;
    font-weight: bold;
  }
  .selected-files-container {
    width: 100%;
    margin-top: 10px;
  }
  .selected-files-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
    font-size: 14px;
    color: #606266;
  }
  .selected-files-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 200px;
    overflow-y: auto;
    padding: 8px;
    border: 1px solid #e4e7ed;
    border-radius: 6px;
    background: #f8f9fa;
  }
  .selected-file-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px;
    border-radius: 4px;
    background: white;
    font-size: 13px;
  }
  .file-name {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .status {
    font-size: 12px;
    padding: 2px 6px;
    border-radius: 4px;
  }
  .status.pending {
    color: #909399;
    background: #f5f5f5;
  }
  .status.uploading {
    color: #409eff;
    background: #ecf5ff;
  }
  .status.success {
    color: #67c23a;
    background: #f0f9eb;
  }
  .status.failed {
    color: #f56c6c;
    background: #fef0f0;
  }
  .retry-btn {
    padding: 1px 4px;
    font-size: 11px;
    background: #409eff;
    color: white;
    border: none;
    border-radius: 3px;
    cursor: pointer;
  }
  .error-msg {
    font-size: 11px;
    color: #f56c6c;
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .confirm-upload-btn {
    padding: 4px 12px;
    border: none;
    border-radius: 4px;
    background: #409eff;
    color: white;
    cursor: pointer;
    font-size: 12px;
  }
  .confirm-upload-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
  .image-grid-container {
    padding: 20px;
    max-height: 60vh;
    overflow-y: auto;
  }
  .grid-loading, .no-images {
    text-align: center;
    padding: 40px 0;
    color: #909399;
    font-size: 14px;
  }
  .image-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 16px;
  }
  .image-card {
    border: 1px solid #e4e7ed;
    border-radius: 8px;
    overflow: hidden;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
    display: flex;
    flex-direction: column;
    cursor: pointer; /* 提示可点击 */
  }
  .image-card:hover {
    transform: translateY(-4px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
  .image-thumbnail {
    width: 100%;
    height: 100px;
    object-fit: cover;
    border-bottom: 1px solid #e4e7ed;
    image-rendering: crisp-edges;
  }
  .image-path {
    padding: 8px;
    font-size: 11px;
    color: #606266;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    background: #f8f9fa;
    flex: 1;
  }

  /* 🔴 新增：大图预览样式 */
  .preview-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.85);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2000; /* 层级高于图片库模态框 */
    padding: 20px;
    box-sizing: border-box;
    animation: previewFadeIn 0.3s ease;
  }
  @keyframes previewFadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  .preview-modal {
    position: relative;
    max-width: 95%;
    max-height: 95%;
    display: flex;
    align-items: center;
    gap: 24px;
  }

  .preview-close-btn {
    position: absolute;
    top: -20px;
    right: -20px;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: #fff;
    color: #333;
    font-size: 22px;
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 10px rgba(0,0,0,0.3);
    transition: all 0.2s ease;
    z-index: 1;
  }
  .preview-close-btn:hover {
    background: #f5f5f5;
    transform: scale(1.1);
  }

  .preview-prev-btn, .preview-next-btn {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: rgba(255,255,255,0.2);
    color: #fff;
    font-size: 24px;
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
  }
  .preview-prev-btn:hover:not(:disabled), .preview-next-btn:hover:not(:disabled) {
    background: rgba(255,255,255,0.4);
    transform: scale(1.1);
  }
  .preview-prev-btn:disabled, .preview-next-btn:disabled {
    opacity: 0.2;
    cursor: not-allowed;
  }

  .preview-image-container {
    max-width: calc(100% - 140px);
    max-height: 85vh;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .preview-large-img {
    max-width: 100%;
    max-height: 85vh;
    object-fit: contain;
    border-radius: 8px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    image-rendering: crisp-edges;
  }

  @media screen and (min-device-pixel-ratio: 2),
         screen and (min-resolution: 192dpi),
         screen and (min-resolution: 2dppx) {
    .image-thumbnail, .preview-large-img {
      image-rendering: crisp-edges;
    }
  }
</style>