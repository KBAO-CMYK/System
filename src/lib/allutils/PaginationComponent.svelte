<script lang="ts">
  // 定义组件Props
  export let currentPage: number = 1;
  export let totalPages: number = 1;
  export let itemsPerPage: number = 10;
  export let onGoToPage: (page: number) => void = () => {}; // 切换页码回调
  export let onChangeItemsPerPage: (value: string) => void = () => {}; // 改变每页数量回调

  // 可选每页显示数量选项
  const pageSizeOptions = [10, 20, 50, 100];

  // ===== 新增：手动页码跳转相关状态 =====
  // 存储用户输入的跳转页码（string类型，方便处理输入校验和空值）
  let jumpPageInput: string = '';

  // 计算显示的页码范围（最多显示5个页码，保留原有逻辑不变）
  $: displayPages = (() => {
    const pages: number[] = [];
    const maxDisplay = 5;

    if (totalPages <= maxDisplay) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
      return pages;
    }

    // 处理页码截断逻辑
    if (currentPage <= 3) {
      return [1, 2, 3, 4, 5];
    } else if (currentPage >= totalPages - 2) {
      return [
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages
      ];
    } else {
      return [
        currentPage - 2,
        currentPage - 1,
        currentPage,
        currentPage + 1,
        currentPage + 2
      ];
    }
  })().filter(page => page > 0 && page <= totalPages);

  // ===== 新增：手动页码跳转核心逻辑 =====
  /**
   * 处理手动输入页码跳转（完整边界校验，复用原有回调）
   */
  function handleJumpToTargetPage() {
    // 1. 输入值预处理：去除首尾空格
    const inputValue = jumpPageInput.trim();

    // 2. 空值校验
    if (!inputValue) {
      alert('请输入要跳转的页码'); // 若父组件有消息提示，可替换为回调
      return;
    }

    // 3. 数字校验：判断是否为有效正整数
    const targetPage = parseInt(inputValue, 10);
    if (isNaN(targetPage) || targetPage < 1 || !Number.isInteger(targetPage)) {
      alert('请输入有效的正整数页码');
      jumpPageInput = ''; // 清空无效输入
      return;
    }

    // 4. 边界校验：不超过总页数、不小于1
    if (targetPage > totalPages) {
      alert(`页码不能超过总页数${totalPages}`);
      jumpPageInput = ''; // 清空无效输入
      return;
    }
    if (targetPage < 1) {
      alert('页码不能小于1');
      jumpPageInput = ''; // 清空无效输入
      return;
    }

    // 5. 避免重复跳转（当前页已为目标页）
    if (targetPage === currentPage) {
      alert(`当前已在第${targetPage}页`);
      jumpPageInput = ''; // 清空输入
      return;
    }

    // 6. 校验通过：调用原有回调，完成跳转（不影响父组件逻辑）
    onGoToPage(targetPage);

    // 7. 优化体验：跳转成功后清空输入框
    jumpPageInput = '';
  }

  /**
   * 支持回车键快捷跳转（提升交互体验）
   */
  function handleJumpPageKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      handleJumpToTargetPage();
    }
  }
</script>

<div class="pagination-wrapper">
  <!-- 分页按钮组 -->
  {#if totalPages > 1}
    <div class="pagination">
      <button
        class="pagination-btn"
        disabled={currentPage === 1}
        on:click={() => onGoToPage(1)}
      >
        首页
      </button>
      <button
        class="pagination-btn"
        disabled={currentPage === 1}
        on:click={() => onGoToPage(currentPage - 1)}
      >
        上一页
      </button>

      {#each displayPages as page}
        <button
          class="pagination-btn {currentPage === page ? 'active' : ''}"
          on:click={() => onGoToPage(page)}
        >
          {page}
        </button>
      {/each}

      <button
        class="pagination-btn"
        disabled={currentPage === totalPages}
        on:click={() => onGoToPage(currentPage + 1)}
      >
        下一页
      </button>
      <button
        class="pagination-btn"
        disabled={currentPage === totalPages}
        on:click={() => onGoToPage(totalPages)}
      >
        末页
      </button>

      <!-- 新增：手动页码跳转区域 -->
      <div class="page-jump-group">
        <span class="jump-label">跳至：</span>
        <input
          type="text"
          class="jump-input"
          bind:value={jumpPageInput}
          disabled={totalPages <= 1}
          on:keydown={handleJumpPageKeydown}
          maxlength={String(totalPages).length}
          on:focus={(e) => (e.target as HTMLInputElement).select()}
        />
        <button
          class="pagination-btn jump-btn"
          on:click={handleJumpToTargetPage}
          disabled={totalPages <= 1 || !jumpPageInput.trim()}
        >
          跳转
        </button>
      </div>

      <span class="pagination-info">
        第 {currentPage} 页，共 {totalPages} 页
      </span>
    </div>
  {/if}
</div>

<style>
  .pagination-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    margin-top: 15px;
    width: 100%;
  }

  .pagination-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #f8f9fa;
    padding: 6px 10px;
    border-radius: 8px;
    align-self: flex-end;
  }

  .pagination-controls label {
    margin: 0;
    font-weight: 500;
    color: #495057;
    font-size: 13px;
  }

  .pagination-controls select {
    width: auto;
    padding: 4px 8px;
    border-radius: 6px;
    background: white;
    border: 1px solid #ced4da;
    font-size: 12px;
  }

  .pagination {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 6px;
    padding: 12px;
    background: white;
    border-radius: 12px;
    border: 1px solid #e4e7ed;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
    width: 100%;
    max-width: 800px;
  }

  .pagination-btn {
    padding: 6px 10px;
    border: 1px solid #dee2e6;
    background: white;
    color: #495057;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.3s ease;
    font-size: 12px;
    min-width: 36px;
  }

  .pagination-btn:hover:not(:disabled) {
    background: #f8f9fa;
    border-color: #3498db;
    color: #3498db;
    transform: translateY(-2px);
  }

  .pagination-btn.active {
    background: #3498db;
    color: white;
    border-color: #3498db;
    font-weight: 600;
  }

  .pagination-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    background: #f8f9fa;
  }

  .pagination-info {
    margin-left: 15px;
    color: #6c757d;
    font-size: 12px;
    font-weight: 500;
  }

  /* ===== 新增：手动页码跳转区域样式 ===== */
  .page-jump-group {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: 10px;
  }

  .jump-label {
    color: #6c757d;
    font-size: 12px;
    user-select: none;
  }

  .jump-input {
    width: 50px;
    padding: 6px 8px;
    font-size: 12px;
    border: 1px solid #dee2e6;
    border-radius: 6px;
    outline: none;
    text-align: center;
    transition: border-color 0.2s ease;
  }

  .jump-input:focus {
    border-color: #3498db;
    box-shadow: 0 0 0 2px rgba(52, 152, 219, 0.1);
  }

  .jump-input:disabled {
    background: #f8f9fa;
    color: #adb5bd;
    cursor: not-allowed;
  }

  .jump-btn {
    min-width: 50px;
    padding: 6px 8px;
  }

  /* 响应式适配：小屏幕下优化布局 */
  @media (max-width: 768px) {
    .pagination {
      flex-wrap: wrap;
      gap: 4px;
      padding: 10px;
    }

    .page-jump-group {
      margin-left: 0;
      margin-top: 4px;
      width: 100%;
      justify-content: center;
    }

    .pagination-info {
      margin-left: 0;
      margin-top: 8px;
      text-align: center;
      width: 100%;
    }
  }
</style>