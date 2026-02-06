<!-- ./Search/ImportFileFilter.svelte -->
<script lang="ts">
  // 正确导入：createEventDispatcher（替换原有的dispatch导入）
  import { createEventDispatcher } from 'svelte';

  // 定义组件Props，接收父组件传递的配置和方法
  export let loading: boolean = false;
  export let showMessage: (msg: string, type: string) => void = () => {};
  export let api: any; // 接收父组件的api实例，用于调用后端接口

  // 关键：在组件顶层创建事件派发器实例（不可放在函数内部）
  const dispatch = createEventDispatcher();

  // 定义文件上传相关状态
  let file: File | null = null;
  let fileName: string = '';
  let importLoading: boolean = false;

  // 处理文件选择（保持不变）
  function handleFileChange(e: Event) {
    const target = e.target as HTMLInputElement;
    if (!target.files || target.files.length === 0) {
      file = null;
      fileName = '';
      return;
    }

    const selectedFile = target.files[0];
    file = selectedFile;
    fileName = selectedFile.name;

    // 优化文件类型判断（兼容部分浏览器file.type为空的情况）
    const allowedExtensions = ['xlsx', 'csv'];
    const fileExtension = fileName.split('.').pop()?.toLowerCase();
    if (!fileExtension || !allowedExtensions.includes(fileExtension)) {
      showMessage('仅支持上传.xlsx/.csv格式文件', 'warning');
      file = null;
      fileName = '';
      target.value = ''; // 清空文件输入框
      return;
    }

    console.log('文件选择成功，文件信息：', file); // 调试日志，确认文件对象有效
  }

  // 处理文件上传（保持不变，dispatch用法无需修改）
  async function handleFileUpload(): Promise<void> {
      if (!file) {
        showMessage('请先选择要上传的文件', 'warning');
        return;
      }
      if (file.size <= 0) {
        showMessage('选择的文件为空，无法上传解析', 'error');
        clearFile();
        return;
      }

      importLoading = true;
      const formData = new FormData();
      formData.append('file', file, file.name);

      try {
        console.log('FormData构造完成，包含文件字段：', formData.get('file'));
        // 明确TS类型，匹配后端返回格式
        const result: {
          code: number;
          message: string;
          data: any[]; // 对应后端的库存列表
          total: number;
          filter_info?: {
            extracted_inventory_ids_count: number;
            extracted_product_codes_count: number;
          };
        } = await api.uploadAndParseInventoryFile(formData);

        // ******** 核心修改1：正确判断后端业务成功（依赖code: 200）********
        const isSuccess = result && result.code === 200 && Array.isArray(result.data);

        if (isSuccess) {
          // ******** 核心修改2：按照后端返回格式提取数据 ********
          // 后端data = 前端需要的filteredInventory
          const filteredInventory = result.data;
          // 后端未返回原始inventory_ids/product_codes，若需要数量，从filter_info中提取
          const inventoryIdsCount = result.filter_info?.extracted_inventory_ids_count || 0;
          const productCodesCount = result.filter_info?.extracted_product_codes_count || 0;

          // ******** 核心修改3：派发事件时，传递正确的字段（适配父组件期望）********
          dispatch('importSuccess', {
            filteredInventory: filteredInventory,
            inventory_ids: [], // 后端未返回原始数组，若父组件非必需，传空数组；必需则需后端修改
            product_codes: []  // 后端未返回原始数组，若父组件非必需，传空数组；必需则需后端修改
          });

          // 展示后端原生成功提示
          showMessage(result.message || '文件解析成功，已加载筛选结果', 'success');
          fileName = '';
          const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
          if (fileInput) fileInput.value = '';
        } else {
          // 仅当业务失败时，抛出错误
          throw new Error(result?.message || '文件解析失败，返回数据格式异常');
        }
      } catch (error) {
        console.error('导入文件筛选失败（调试日志）:', error);
        const errorMessage = error instanceof Error ? error.message : '文件上传/解析失败，请重试';

        if (errorMessage.includes('处理成功') || errorMessage.includes('筛选出有效')) {
          showMessage(errorMessage, 'success');
        } else {
          showMessage(`导入文件筛选失败: ${errorMessage}`, 'error');
        }
      } finally {
        importLoading = false;
      }
  }

  // 清空文件选择（保持不变）
  function clearFile() {
    file = null;
    fileName = '';
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    if (fileInput) fileInput.value = '';
  }
</script>

<!-- 模板和样式部分完全保持不变，无需修改 -->
<div class="import-file-filter">
  <div class="file-upload-group">
    <label class="file-input-label">
      <span>选择文件</span>
      <input
        type="file"
        accept=".xlsx,.csv"
        on:change={handleFileChange}
        disabled={importLoading}
      />
    </label>

    {#if fileName}
      <div class="file-selected">
        <span class="file-name">{fileName}</span>
        <button
          class="clear-file-btn"
          on:click={clearFile}
          disabled={importLoading}
          title="清空文件"
        >
          ×
        </button>
      </div>
    {/if}
  </div>

  <button
    class="btn-primary import-btn"
    on:click={handleFileUpload}
    disabled={importLoading || !fileName}
  >
    {#if importLoading}
      <span class="loading-spinner">⏳</span>
    {/if}
    上传并解析筛选
  </button>

  <p class="tips">支持.xlsx/.csv格式文件，文件内需包含库存ID或货号相关字段</p>
</div>

<style>
  .import-file-filter {
    padding: 16px;
    background: white;
    border-radius: 12px;
    border: 1px solid #e4e7ed;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
    margin-bottom: 15px;
  }

  .file-upload-group {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }

  .file-input-label {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 8px 16px;
    background: #f5f7fa;
    border: 1px solid #e4e7ed;
    border-radius: 8px;
    cursor: pointer;
    font-size: 13px;
    color: #495057;
    transition: all 0.3s ease;
  }

  .file-input-label:hover:not(:disabled) {
    background: #eef2f7;
    border-color: #3498db;
    color: #3498db;
  }

  .file-input-label input {
    display: none;
  }

  .file-selected {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    background: #e7f3ff;
    border-radius: 8px;
    flex: 1;
    max-width: 400px;
  }

  .file-name {
    font-size: 13px;
    color: #0066cc;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: 1;
  }

  .clear-file-btn {
    padding: 2px 6px;
    border: none;
    background: #ff4444;
    color: white;
    border-radius: 50%;
    cursor: pointer;
    font-size: 12px;
    line-height: 1;
    width: 18px;
    height: 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .clear-file-btn:hover {
    background: #cc0000;
  }

  .import-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .tips {
    font-size: 12px;
    color: #7f8c8d;
    margin: 0;
    padding-top: 8px;
  }

  .loading-spinner {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 768px) {
    .file-upload-group {
      flex-direction: column;
      align-items: stretch;
    }

    .file-selected {
      max-width: 100%;
    }

    .import-btn {
      width: 100%;
    }
  }
</style>