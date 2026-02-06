<script lang="ts">
  // 导入必要类型
  type ModalClickEvent = MouseEvent & {
    target: HTMLElement;
    currentTarget: HTMLElement;
  };

  // 子组件Props（接收父组件传递的数据和回调）
  export let featureId: string | number = '';
  export let relatedProductId: string = '';
  export let previewImageUrl: string = '';
  export let downloadFileName: string = '';
  export let isModalOpen: boolean = false;
  export let isDownloading: boolean = false;
  export let isDeleting: boolean = false;
  export let isEmptyPath: boolean = false;
  export let isReplaceMode: boolean = false;
  export let uploadBtnTitle: string = '';
  export let isUploading: boolean = false;
  export let isInvalidProductCode: boolean = false;

  // 父组件传递的回调函数（子组件触发对应操作）
  export let closePreviewModal: () => void = () => {};
  export let downloadOriginalImage: () => Promise<void> = async () => {};
  export let deleteImage: () => Promise<void> = () => Promise.resolve();
  export let openUploadModal: () => void = () => {};

  // 弹窗遮罩点击事件（仅点击遮罩关闭）
  function handleModalOverlayClick(e: ModalClickEvent): void {
    if (e.target === e.currentTarget) closePreviewModal();
  }
</script>

<!-- 图片预览弹窗模板 -->
{#if isModalOpen}
  <div class="image-preview-modal" on:click={handleModalOverlayClick}>
    <div class="preview-content">
      <div class="feature-id-label">特征ID：{featureId}</div>
      {#if relatedProductId}
        <div class="product-id-label">商品货号：{relatedProductId}</div>
      {/if}

      <button class="close-btn" on:click={closePreviewModal} disabled={isDownloading || isDeleting}>
        &times;
      </button>

      <div class="preview-image-container">
        <img
          src={previewImageUrl}
          alt={`特征ID${featureId}商品图片预览`}
          class="blur-preview-image"
          on:error={(e) => e.target.src = 'https://picsum.photos/40/40?grayscale&text=无图'}
        />
      </div>

      <div class="preview-actions">
        <button
          class="download-btn"
          on:click={downloadOriginalImage}
          disabled={isDownloading || isDeleting || isEmptyPath}
        >
          {#if isDownloading}📥 下载中...{:else if isEmptyPath}📥 无有效图片{:else}📥 下载高清原图{/if}
        </button>
        <button
          class="delete-btn"
          on:click={(e) => { e.stopPropagation(); deleteImage(); }}
          disabled={isDeleting || isEmptyPath}
          title="删除图片（仅清空当前特征ID的路径，有引用则保留文件）"
        >
          {#if isDeleting}🗑️ 删除中...{:else}🗑️ 删除图片{/if}
        </button>
        <button
          class="upload-btn"
          on:click={(e) => { e.stopPropagation(); openUploadModal(); }}
          disabled={isUploading || isDeleting || isInvalidProductCode}
          title={uploadBtnTitle}
        >
          {#if isReplaceMode}🔄 替换图片{:else}📤 上传图片{/if}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- 预览弹窗专属样式 -->
<style>
  /* 适配高清屏（Retina/2K/4K），消除图片模糊 */
  @media screen and (min-device-pixel-ratio: 2),
         screen and (min-resolution: 192dpi),
         screen and (min-resolution: 2dppx) {
    .blur-preview-image {
      image-rendering: optimizeQuality;
    }
  }

  /* 预览弹窗样式 */
  .image-preview-modal {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background-color: rgba(0, 0, 0, 0.85);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 9999;
    padding: 1.25rem;
  }

  .preview-content {
    position: relative;
    max-width: 90%;
    max-height: 90%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.25rem;
  }

  .feature-id-label, .product-id-label {
    position: absolute;
    top: -0.625rem;
    color: #fff;
    font-size: 0.75rem;
    background-color: rgba(0, 0, 0, 0.5);
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    z-index: 10;
  }

  .feature-id-label {
    left: 0;
  }

  .product-id-label {
    left: 7.5rem;
  }

  .close-btn {
    position: absolute;
    top: -0.625rem;
    right: -0.625rem;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
    background-color: #ff4444;
    color: white;
    border: none;
    font-size: 1.5rem;
    cursor: pointer;
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 10;
    transition: background-color 0.2s;
  }

  .close-btn:disabled {
    background-color: #999;
    cursor: not-allowed;
  }

  .close-btn:hover:not(:disabled) {
    background-color: #cc0000;
  }

  .preview-image-container {
    max-width: 90vw;
    max-height: 70vh;
    overflow: hidden;
    border-radius: 0.5rem;
  }

  .blur-preview-image {
    width: 100%;
    height: 100%;
    object-fit: contain;
    filter: blur(0.0625rem);
    transition: filter 0.3s ease;
    max-width: calc(100vw - 2.5rem);
    max-height: calc(70vh - 1.25rem);
  }

  .preview-image-container:hover .blur-preview-image {
    filter: blur(0.03125rem);
  }

  .preview-actions {
    display: flex;
    gap: 1rem;
    align-items: center;
  }

  .download-btn, .delete-btn, .upload-btn {
    padding: 0.75rem 1.875rem;
    border-radius: 0.5rem;
    color: white;
    border: none;
    font-size: 1rem;
    cursor: pointer;
    transition: background-color 0.2s;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .download-btn {
    background-color: #2196F3;
  }

  .delete-btn {
    background-color: #f44336;
  }

  .upload-btn {
    background-color: #409eff;
  }

  .download-btn:disabled, .delete-btn:disabled, .upload-btn:disabled {
    background-color: #999;
    cursor: not-allowed;
    opacity: 0.8;
  }

  .download-btn:hover:not(:disabled) {
    background-color: #1976D2;
  }

  .delete-btn:hover:not(:disabled) {
    background-color: #d32f2f;
  }

  .upload-btn:hover:not(:disabled) {
    background-color: #1989fa;
  }
</style>