<!-- InventoryFilter.svelte -->
<script lang="ts">
  // 声明需要从父组件接收的属性和方法
  export let inventoryFilter: {
    货号: string;
    类型: string;
    楼层: string;
    架号: string;
    框号: string;
    包号: string;
    厂家: string;
    材质: string;
    颜色: string;
  };

  export let productTypes: any[] = [];
  export let floors: any[] = [];

  // 筛选和清空方法（由父组件传递，核心逻辑在父组件）
  export let applyInventoryFilter: () => void = () => {};
  export let clearInventoryFilter: () => void = () => {};
</script>

<!-- 修改：合并所有筛选项和按钮到单个表单容器，取消双行拆分 -->
<div class="filter-section">
  <h3>筛选条件</h3>
  <div class="filter-form">
    <!-- 核心修改：单个弹性表单容器，容纳所有输入框+按钮，实现自动换行调整 -->
    <div class="form-container">
      <!-- 第一组筛选项（原第一行） -->
      <div class="form-group">
        <label for="filter_货号">货号</label>
        <input
          id="filter_货号"
          type="text"
          bind:value={inventoryFilter.货号}
          placeholder="货号"
        />
      </div>
      <div class="form-group">
        <label for="filter_类型">类型</label>
        <select id="filter_类型" bind:value={inventoryFilter.类型}>
          <option value="">全部类型</option>
          {#each productTypes as type}
            <option value={type}>{type}</option>
          {/each}
        </select>
      </div>
      <div class="form-group">
        <label for="filter_厂家">厂家</label>
        <input
          id="filter_厂家"
          type="text"
          bind:value={inventoryFilter.厂家}
          placeholder="厂家名称"
        />
      </div>
      <div class="form-group">
        <label for="filter_材质">材质</label>
        <input
          id="filter_材质"
          type="text"
          bind:value={inventoryFilter.材质}
          placeholder="材质"
        />
      </div>
      <div class="form-group">
        <label for="filter_颜色">颜色</label>
        <input
          id="filter_颜色"
          type="text"
          bind:value={inventoryFilter.颜色}
          placeholder="颜色"
        />
      </div>

      <!-- 第二组筛选项（原第二行） -->
      <div class="form-group">
        <label for="filter_楼层">楼层</label>
        <select id="filter_楼层" bind:value={inventoryFilter.楼层}>
          <option value="">全部楼层</option>
          {#each floors as floor}
            <option value={floor}>{floor}楼</option>
          {/each}
        </select>
      </div>
      <div class="form-group">
        <label for="filter_架号">架号</label>
        <input
          id="filter_架号"
          type="text"
          bind:value={inventoryFilter.架号}
          placeholder="架号"
        />
      </div>
      <div class="form-group">
        <label for="filter_框号">框号</label>
        <input
          id="filter_框号"
          type="text"
          bind:value={inventoryFilter.框号}
          placeholder="框号"
        />
      </div>
      <div class="form-group">
        <label for="filter_包号">包号</label>
        <input
          id="filter_包号"
          type="text"
          bind:value={inventoryFilter.包号}
          placeholder="包号"
        />
      </div>

      <!-- 按钮容器：与所有输入框同级，实现自动同行/换行 -->
      <div class="form-buttons">
        <button type="button" class="btn-outline btn-sm" on:click={clearInventoryFilter}>
          清空条件
        </button>
        <button type="button" class="btn-primary btn-sm" on:click={applyInventoryFilter}>
          搜索
        </button>
      </div>
    </div>
  </div>
</div>

<!-- 优化后的样式：弹性布局实现自动调整位置，大屏同行、小屏换行 -->
<style>
  .filter-section {
    background: white;
    padding: 16px;
    border-radius: 12px;
    margin-bottom: 15px;
    border: 1px solid #e4e7ed;
    flex-shrink: 0;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  }

  .filter-section h3 {
    margin-bottom: 12px;
    color: #495057;
    font-size: 1rem;
    font-weight: 600;
    display: flex;
    align-items: center;
  }

  .filter-section h3::before {
    content: '';
    width: 4px;
    height: 16px;
    background: #3498db;
    margin-right: 8px;
    border-radius: 2px;
  }

  .filter-form {
    width: 100%;
  }

  /* 核心修改1：单个弹性表单容器，实现自动换行调整 */
  .form-container {
    display: flex;
    flex-wrap: wrap; /* 关键：允许自动换行，随页面大小调整位置 */
    gap: 18px; /* 输入框之间的间距，视觉更舒适 */
    align-items: flex-end; /* 底部对齐，保持布局整齐 */
    justify-content: flex-start; /* 从左到右排列，自动填充 */
  }

  /* 核心修改2：输入框宽度缩小1/5（原有值×0.8），弹性适配 */
  .form-group {
    margin-bottom: 0;
    /* 原有150px → 150×0.8=120px（基础宽度缩小1/5） */
    flex: 0 1 120px;
    /* 原有120px → 120×0.8=96px（最小宽度缩小1/5） */
    min-width: 96px;
    /* 原有190px → 190×0.8≈152px（最大宽度缩小1/5，取整） */
    max-width: 152px;
  }

  /* 核心修改3：按钮容器与输入框同级别，跟随自动换行 */
  .form-buttons {
    display: flex;
    gap: 10px;
    flex: 0 0 auto; /* 按钮容器不拉伸、不收缩，保持固定大小 */
    align-items: flex-end;
    padding-bottom: 6px;
    margin-left: 0; /* 取消固定位置，跟随输入框自动排列 */
  }

  /* 小尺寸按钮：保持固定样式 */
  .btn-sm {
    padding: 6px 12px;
    font-size: 12px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  label {
    display: block;
    margin-bottom: 6px;
    font-weight: 500;
    color: #555;
    /* 标签字体同步缩小1/5（原有13px→10px，取整为11px保证可读性） */
    font-size: 11px;
  }

  /* 核心修改4：输入框高度缩小1/5，宽度自适应表单组 */
  input, select {
    width: 100%; /* 填满表单组，跟随表单组自适应 */
    /* 原有38px → 38×0.8≈30px（高度缩小1/5，取整保证视觉整齐） */
    height: 30px;
    /* 内边距同步缩小，配合小巧输入框，避免内容拥挤 */
    padding: 4px 6px;
    border: 2px solid #e0e0e0;
    border-radius: 8px;
    /* 输入字体同步缩小1/5（原有13px→10px，取整为11px保证可读性） */
    font-size: 11px;
    transition: all 0.3s ease;
    background: white;
    color: #333;
    box-sizing: border-box; /* 防止内边距撑大尺寸 */
  }

  input:focus, select:focus {
    outline: none;
    border-color: #3498db;
    box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.1);
  }

  input::placeholder {
    color: #999;
    /* 占位符字体同步缩小，配合输入框尺寸 */
    font-size: 11px;
  }

  .btn-outline, .btn-primary {
    padding: 8px 16px;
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
  }

  .btn-primary {
    background: linear-gradient(135deg, #3498db, #2980b9);
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: linear-gradient(135deg, #2980b9, #1f639b);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(52, 152, 219, 0.2);
  }

  .btn-outline {
    background: transparent;
    border: 2px solid #bdc3c7;
    color: #7f8c8d;
  }

  .btn-outline:hover:not(:disabled) {
    background: #f8f9fa;
    border-color: #3498db;
    color: #3498db;
    transform: translateY(-2px);
  }

  /* 响应式优化：所有屏幕尺寸下的输入框宽度均缩小1/5（×0.8） */
  @media (min-width: 1920px) {
    /* 超大屏：原有200px→160px，240px→192px */
    .form-group {
      flex: 0 1 160px;
      max-width: 192px;
    }
  }

  @media (min-width: 1200px) and (max-width: 1919px) {
    /* 大屏：原有180px→144px */
    .form-group {
      flex: 0 1 144px;
    }
  }

  @media (max-width: 1199px) and (min-width: 768px) {
    /* 中屏：原有160px→128px，130px→104px */
    .form-group {
      flex: 0 1 128px;
      min-width: 104px;
    }
  }

  @media (max-width: 767px) {
    /* 小屏：输入框占满一行，纵向排列 */
    .form-container {
      flex-direction: column;
      gap: 12px;
      align-items: stretch;
    }

    .form-group, .form-buttons {
      flex: 1 1 100%;
      min-width: 100%;
      max-width: 100%;
    }

    .form-buttons {
      justify-content: flex-start;
      padding-bottom: 0;
    }
  }

  @media (max-width: 480px) {
    .filter-section {
      padding: 12px;
    }

    .btn-primary, .btn-outline {
      padding: 6px 12px;
      font-size: 12px;
    }

    /* 小屏输入框高度再缩小1/5（原有36px→29px，取整为28px保证可用性） */
    input, select {
      height: 28px;
    }
  }
</style>