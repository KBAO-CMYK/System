<script lang="ts">
  // 接收父组件传递的Props（移除多图相关的 isSingleImageMode）
  export let BACKEND_IP: string = '';
  export let BACKEND_PORT: string = '';
  export let updateInventory: (inventoryId: string | number, formData: Record<string, any>) => Promise<any>;
  export let showMessage: (msg: string, type: string) => void;
  export let onRefresh: () => Promise<void> | void;
  export let defaultInventoryList: any[] = [];
  export let selectedItems: any[] = [];
  // 【修改】更新方法签名，支持接收 图片路径 + 特征ID数组
  export let batchUpdateSelectedItemsWithSameImage: (imagePath: string, featureIds: string[] | number[]) => Promise<boolean>;
  export let disabled: boolean = false;

  // 单文件上传核心状态（移除多文件相关冗余）
  let file: File | null = null; // 仅存储单个文件
  let uploading: boolean = false; // 整体上传中状态
  let errorMsg: string = ''; // 全局错误提示
  let showModal: boolean = false; // 上传弹窗显示状态
  // 【新增】拖放相关状态：标记是否正在拖放文件到上传区域
  let isDragging: boolean = false;

  // ========== 图片路径处理工具函数（提取 image/ 开头的路径） ==========
  const extractImagePath = (originalPath: string): string => {
    if (!originalPath || typeof originalPath !== 'string') return '';

    // 步骤1：剔除URL中的域名、端口前缀（处理完整URL场景）
    const urlRegex = /^(http|https):\/\/[^/]+/;
    const pathWithoutDomain = originalPath.replace(urlRegex, '');

    // 步骤2：查找 image/ 首次出现位置，提取后续部分（含 image/ 本身，保留原始大小写）
    const imagePrefix = 'image/';
    const imageIndex = pathWithoutDomain.toLowerCase().indexOf(imagePrefix);

    if (imageIndex !== -1) {
      return pathWithoutDomain.slice(imageIndex);
    } else {
      // 无 image/ 前缀，补充前缀确保格式统一
      return `${imagePrefix}${pathWithoutDomain.trim().replace(/^\//, '')}`;
    }
  };

  // 文件校验工具函数（仅校验单个文件）
  const validateFile = (file: File): { valid: boolean; msg: string } => {
    // 图片格式校验
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    const allowedExts = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
    const fileExt = file.name.toLowerCase().split('.').pop() || '';

    if (!allowedTypes.includes(file.type) && !allowedExts.includes(fileExt)) {
      return { valid: false, msg: '仅支持JPG、PNG、GIF、WebP格式图片' };
    }

    // 文件大小限制（5MB以内）
    const maxSize = 10 * 1024 * 1024; // 5MB
    if (file.size > maxSize) {
      return { valid: false, msg: `图片大小不能超过10MB（当前${(file.size / 1024 / 1024).toFixed(2)}MB）` };
    }

    return { valid: true, msg: '' };
  };

  // 单文件选择处理（移除多文件相关逻辑）
  const handleFileChange = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (!target.files || target.files.length === 0) {
      file = null;
      errorMsg = '';
      return;
    }

    // 仅处理第一个文件（单图模式）
    const singleFile = target.files[0];
    handleFileSelection(singleFile);
  };

  // 【新增】通用文件选择处理函数（复用手动选择和拖放的文件校验逻辑）
  const handleFileSelection = (singleFile: File) => {
    const validateResult = validateFile(singleFile);

    if (!validateResult.valid) {
      errorMsg = validateResult.msg;
      showMessage(errorMsg, 'error');
      file = null;
      return;
    }

    file = singleFile;
    errorMsg = '';
  };

  // 【新增】拖放事件：处理文件拖入上传区域（阻止默认行为 + 标记拖放状态）
  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || uploading) return; // 禁用/上传中时不响应拖放
    isDragging = true;
  };

  // 【新增】拖放事件：处理文件拖离上传区域（重置拖放状态）
  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // 仅当鼠标完全离开上传区域时重置（避免子元素触发误判）
    if (e.currentTarget === e.target) {
      isDragging = false;
    }
  };

  // 【新增】拖放事件：处理文件放下（获取文件 + 复用校验逻辑）
  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isDragging = false; // 重置拖放状态
    if (disabled || uploading) return; // 禁用/上传中时不响应

    // 获取拖放的文件（仅取第一个，保持单文件逻辑）
    const droppedFiles = e.dataTransfer?.files;
    if (!droppedFiles || droppedFiles.length === 0) {
      errorMsg = '未检测到拖放的图片文件';
      showMessage(errorMsg, 'warning');
      return;
    }

    // 仅处理第一个文件（和手动选择逻辑一致）
    const singleFile = droppedFiles[0];
    handleFileSelection(singleFile);
  };

  // 核心：单文件上传 + 批量关联（【完整修改】支持批量提取特征ID数组）
  const handleSingleUpload = async () => {
    // 前置校验：文件非空
    if (!file) {
      errorMsg = '请先选择有效图片文件！';
      showMessage(errorMsg, 'warning');
      return;
    }
    if (disabled) {
      errorMsg = '当前操作不可用，请稍后再试！';
      showMessage(errorMsg, 'error');
      return;
    }

    // 前置校验：选中项非空
    if (selectedItems.length === 0) {
      errorMsg = '未选中任何库存项，无法执行批量上传！';
      showMessage(errorMsg, 'error');
      return;
    }

    // 前置校验：选中项是否有有效货号（提取 商品信息.货号）
    const validProductCode = selectedItems[0]?.商品信息?.货号 || selectedItems[0]?.relatedProductId || selectedItems[0]?.product_code || '';
    if (!validProductCode) {
      errorMsg = '选中的库存项无有效商品货号，无法上传！';
      showMessage(errorMsg, 'error');
      return;
    }

    // ========== 【核心修改】批量提取所有选中项的特征ID，生成有效数组 ==========
    const featureIds = selectedItems.map(item => {
      // 精准匹配数据字段名「关联商品特征ID」，提取每个选中项的特征ID
      const fid = item['关联商品特征ID'] || item.特征信息?.['商品特征ID'] || '';
      console.log(`【单图上传】提取选中项特征ID：${fid}`);
      return fid;
    })
    // 过滤空值（排除 undefined、null、''），确保数组有效
    .filter(fid => fid !== undefined && fid !== null && fid !== '');

    // 校验：特征ID数组非空
    if (featureIds.length === 0) {
      errorMsg = '未从选中项中提取到有效特征ID，无法执行上传！';
      showMessage(errorMsg, 'error');
      return;
    }

    // 打印数组结果，验证是否为非空数组（关键调试）
    console.log("【单图上传】批量提取的特征ID数组：", featureIds);

    // 拼接后端上传接口地址
    const uploadApi = `http://${BACKEND_IP}:${BACKEND_PORT}/api/upload-image`;
    uploading = true;
    errorMsg = '';

    try {
      // ========== 【核心修改】构建FormData，传递批量特征ID数组（转JSON字符串） ==========
      const formData = new FormData();
      formData.append('file', file); // 图片文件
      formData.append('product_code', validProductCode); // 商品货号
      formData.append('featureIds', JSON.stringify(featureIds)); // 批量特征ID数组（转JSON字符串传递）

      // 发送上传请求
      const response = await fetch(uploadApi, {
        method: 'POST',
        body: formData,
        credentials: 'include'
      });

      const result = await response.json();

      // 后端返回格式校验
      if (!response.ok || result.status !== "success") {
        throw new Error(result.message || '图片上传失败');
      }

      // 提取并处理 image/ 开头的有效路径
      const originalRelativePath = result.data?.relative_path || '';
      const imageRelativePath = extractImagePath(originalRelativePath);

      // 校验处理后的路径
      if (!imageRelativePath) {
        throw new Error('提取有效图片路径失败');
      }

      // 打印处理结果日志
      console.log(`【路径处理】原始路径：${originalRelativePath} → 处理后：${imageRelativePath}`);

      // ========== 【核心修改】调用父组件方法，传递 图片路径 + 特征ID数组 ==========
      const batchResult = await batchUpdateSelectedItemsWithSameImage(imageRelativePath, featureIds);
      if (!batchResult) {
        throw new Error('图片关联库存失败');
      }

      // 上传成功提示
      showMessage('图片上传并关联库存成功！', 'success');

      // 刷新父组件库存列表
      await onRefresh();

      // 关闭弹窗并重置状态
      closeUploadModal();
    } catch (error) {
      const err = error instanceof Error ? error : new Error('图片上传整体异常');
      errorMsg = err.message;
      showMessage(errorMsg, 'error');
    } finally {
      uploading = false;
    }
  };

  // 打开上传弹窗（重置内部状态）
  const openUploadModal = () => {
    if (disabled) return;
    // 日志打印，方便排查货号
    console.log('【单图上传】选中的库存项数据：', selectedItems);
    console.log('【单图上传】第一个选中项的中文货号：', selectedItems[0]?.商品信息?.货号);

    // 重置状态
    file = null;
    errorMsg = '';
    isDragging = false; // 【新增】重置拖放状态
    showModal = true;
  };

  // 关闭上传弹窗（重置内部状态）
  const closeUploadModal = () => {
    showModal = false;
    file = null;
    errorMsg = '';
    uploading = false;
    isDragging = false; // 【新增】重置拖放状态
  };
</script>

<!-- 上传按钮 + 上传弹窗（仅保留单图相关内容，新增拖放事件绑定） -->
<div class="batch-upload-container">
  <!-- 单图上传按钮（完全还原原始大小） -->
  <button
    class="batch-upload-btn"
    on:click={openUploadModal}
    disabled={disabled}
    title="选择一张图片，批量关联到选中的库存项"
  >
    批量上传图片
  </button>

  <!-- 上传弹窗（遮罩层） -->
  {#if showModal}
    <div class="upload-modal-mask" on:click={closeUploadModal}>
      <div class="upload-modal-content" on:click|stopPropagation>
        <div class="upload-modal-header">
          <h3>单图批量关联库存</h3>
          <button class="close-modal-btn" on:click={closeUploadModal}>×</button>
        </div>

        <div class="upload-modal-body">
          <!-- 全局错误提示 -->
          {#if errorMsg}
            <div class="upload-error-tip">{errorMsg}</div>
          {/if}

          <!-- 单文件选择区域（【新增】绑定拖放事件） -->
          <div class="file-select-area">
            <label
              for="image-upload-input"
              class="file-select-label"
              class:is-dragging={isDragging}
              on:dragover={handleDragOver}
              on:dragleave={handleDragLeave}
              on:drop={handleDrop}
            >
              {!file ? '点击选择一张图片（支持JPG/PNG/WebP，最大5MB）<br/>或直接拖放图片到此处' : `已选择：${file.name}（${(file.size / 1024).toFixed(1)}KB）`}
            </label>
            <input
              type="file"
              id="image-upload-input"
              accept="image/jpeg,image/png,image/gif,image/webp"
              multiple={false}
              on:change={handleFileChange}
              disabled={uploading}
            />
          </div>

          <!-- 确认上传按钮（完全还原原始大小） -->
          <button
            class="confirm-upload-btn"
            on:click={handleSingleUpload}
            disabled={uploading || !file || disabled}
          >
            {uploading ? '上传并关联中...' : '确认上传并关联'}
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style scoped>
  /* 单图上传按钮（完全还原原始大小，移除所有scale相关样式） */
  .batch-upload-btn {
    padding: 6px 8px;
    border: none;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    background: linear-gradient(135deg, #2ecc71, #27ae60);
    color: white;
  }

  .batch-upload-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    box-shadow: none;
    background: linear-gradient(135deg, #a5d6a7, #81c784);
  }

  .batch-upload-btn:hover:not(:disabled) {
    background: linear-gradient(135deg, #27ae60, #219653);
    transform: translateY(-2px); /* 还原原始悬浮效果 */
    box-shadow: 0 4px 12px rgba(46, 204, 113, 0.2);
  }

  /* 弹窗样式（仅保留单图相关） */
  .upload-modal-mask {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
  }

  .upload-modal-content {
    width: 90%;
    max-width: 500px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
    overflow: hidden;
  }

  .upload-modal-header {
    padding: 16px 20px;
    border-bottom: 1px solid #e4e7ed;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .upload-modal-header h3 {
    margin: 0;
    font-size: 16px;
    color: #333;
  }

  .close-modal-btn {
    border: none;
    background: transparent;
    font-size: 20px;
    color: #999;
    cursor: pointer;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
  }

  .close-modal-btn:hover {
    background: #f5f5f5;
    color: #666;
  }

  .upload-modal-body {
    padding: 20px;
  }

  .upload-error-tip {
    color: #e74c3c;
    font-size: 12px;
    margin-bottom: 16px;
    padding: 8px 12px;
    background: #fef5f5;
    border-radius: 6px;
    white-space: pre-line;
  }

  .file-select-area {
    margin-bottom: 20px;
  }

  #image-upload-input {
    display: none;
  }

  .file-select-label {
    display: block;
    padding: 24px 16px;
    border: 2px dashed #bdc3c7;
    border-radius: 8px;
    text-align: center;
    font-size: 13px;
    color: #7f8c8d;
    cursor: pointer;
    transition: all 0.3s ease;
    line-height: 1.5; /* 【新增】适配换行文本 */
  }

  .file-select-label:hover {
    border-color: #2ecc71;
    color: #27ae60;
    background: #f9fdfb;
  }

  /* 【新增】拖放中样式：强化视觉反馈 */
  .file-select-label.is-dragging {
    border-color: #3498db;
    background: #f0f8ff;
    color: #2980b9;
    box-shadow: 0 0 0 4px rgba(52, 152, 219, 0.2);
  }

  /* 确认上传按钮（完全还原原始大小，移除所有scale相关样式） */
  .confirm-upload-btn {
    width: 100%;
    padding: 10px 0; /* 还原原始内边距 */
    border: none;
    border-radius: 8px;
    background: linear-gradient(135deg, #2ecc71, #27ae60);
    color: white;
    font-size: 14px; /* 还原原始字体大小 */
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
  }

  .confirm-upload-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    background: linear-gradient(135deg, #a5d6a7, #81c784);
  }

  .confirm-upload-btn:hover:not(:disabled) {
    background: linear-gradient(135deg, #27ae60, #219653);
    box-shadow: 0 4px 12px rgba(46, 204, 113, 0.2);
  }
</style>