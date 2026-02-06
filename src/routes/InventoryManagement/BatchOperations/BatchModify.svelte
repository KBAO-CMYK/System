<script lang="ts">
  import { onMount, createEventDispatcher } from 'svelte';
  const dispatch = createEventDispatcher();

  // 类型定义 - 核心更新：适配嵌套位置信息结构
  interface ApiSuccessResponse {
    status: 'success' | 'partial_success' | 'fail';
    message: string;
    data?: any;
    code?: number;
  }

  interface BatchModifyInventoryRequest {
    modify_items: {
      inventory_id: number | string;
      modify_quantity: number;
    }[];
    operator: string;
    remark: string;
    modify_time: string;
  }

  interface ProductInfo {
    货号: string;
    productName: string;
  }

  // 新增：位置信息嵌套接口，子字段均为可选
  interface LocationInfo {
    楼层?: string | number;
    架号?: string | number;
    框号?: string | number;
    包号?: string | number;
  }

  // 核心更新：SelectedInventoryItem 替换为嵌套的「位置信息」字段，兼容无数据场景
  interface SelectedInventoryItem {
    库存ID: string | number;
    库存数量: number | string | null | undefined;
    商品信息?: ProductInfo;
    status: string;
    位置信息?: LocationInfo; // 嵌套位置信息，替代原单个位置字段
  }

  interface InventoryApi {
    batchModifyInventory: (data: BatchModifyInventoryRequest) => Promise<ApiSuccessResponse>;
  }

  // Props - 无修改
  export let show: boolean = false;
  export let selectedItems: SelectedInventoryItem[] = [];
  export let loading: boolean = false;
  export let showMessage: (msg: string, type: string) => void = () => {};
  export let api: InventoryApi;

  // 内部状态 - 无修改
  let modifyLoading: boolean = false;
  let operator: string = '';
  let remark: string = '';
  let targetQuantityList: string[] = [];
  let quickFillValue: string = '';
  let inputErrors: string[] = [];

  // 工具函数：安全转换为数字 - 无修改
  const safeToNumber = (val: any) => {
    const num = Number(String(val).replace(/[^0-9.]/g, ''));
    return isNaN(num) ? 0 : num;
  };

  // 新增核心工具函数：拼接位置信息（按你的规则实现）
  // 存在的子字段拼接，空值忽略，无有效信息返回空字符串
  const formatLocationInfo = (locationInfo?: LocationInfo): string => {
    if (!locationInfo) return '';
    const parts: string[] = [];
    if (locationInfo.楼层) parts.push(`${locationInfo.楼层}楼`);
    if (locationInfo.架号) parts.push(`架${locationInfo.架号}`);
    if (locationInfo.框号) parts.push(`框${locationInfo.框号}`);
    if (locationInfo.包号) parts.push(`包${locationInfo.包号}`);
    return parts.join(' ');
  };

  // 验证函数 - 无修改
  const validateItem = (index: number, value: string) => {
    const trimmed = value.trim();
    let error = '';
    if (trimmed) {
      if (isNaN(Number(trimmed))) {
        error = '请输入有效数字';
      } else if (Number(trimmed) < 0) {
        error = '目标数量不能为负数';
      }
    }
    if (index >= inputErrors.length) {
      inputErrors = [...inputErrors, ...new Array(index - inputErrors.length + 1).fill('')];
    }
    inputErrors[index] = error;
    targetQuantityList = [...targetQuantityList];
    inputErrors = [...inputErrors];
  };

  // 快速填充 - 无修改
  const quickFillAll = () => {
    const trimmed = quickFillValue.trim();
    let error = '';
    let numVal = 0;

    if (!trimmed) {
      error = '请填写填充值';
    } else if (isNaN(Number(trimmed))) {
      error = '请输入有效数字';
    } else if (Number(trimmed) < 0) {
      error = '目标数量不能为负数';
    } else {
      numVal = Number(trimmed);
    }

    if (error) {
      showMessage(error, 'error');
      return;
    }

    targetQuantityList = selectedItems.map(() => String(numVal));
    inputErrors = selectedItems.map(() => '');
    quickFillValue = '';
    showMessage(`已填充所有商品目标数量为 ${numVal}`, 'success');
  };

  // 核心响应式关联 - 无修改
  $: modifyQtyList = targetQuantityList.map((targetVal, index) => {
    const originalStockVal = selectedItems[index]?.库存数量 || 0;
    const targetNum = safeToNumber(targetVal);
    const originalNum = safeToNumber(originalStockVal);
    return targetNum - originalNum;
  });

  // 响应式同步 - 无修改
  $: {
    if (selectedItems.length > 0) {
      const newTargetLength = selectedItems.length;
      const newTargets = new Array(newTargetLength).fill('');
      const newErrors = new Array(newTargetLength).fill('');

      targetQuantityList.forEach((val, index) => {
        if (index < newTargetLength && val.trim()) {
          newTargets[index] = val;
        }
      });

      targetQuantityList = newTargets;
      inputErrors = newErrors;
    } else {
      targetQuantityList = [];
      inputErrors = [];
      quickFillValue = '';
    }
  }

  // 表单验证 - 无修改
  const validateForm = (): boolean => {
    if (!operator.trim()) {
      showMessage('请填写操作人', 'error');
      return false;
    }
    if (selectedItems.length === 0) {
      showMessage('没有可修改的库存项', 'error');
      return false;
    }

    let hasError = false;
    const errors: string[] = [];
    for (let i = 0; i < selectedItems.length; i++) {
      const val = targetQuantityList[i].trim();
      const err = inputErrors[i];
      const item = selectedItems[i];
      const name = item.商品信息?.货号 || `库存ID: ${item.库存ID}`;

      if (!val) {
        hasError = true;
        errors.push(`【${name}】请填写目标数量`);
      } else if (err) {
        hasError = true;
        errors.push(`【${name}】${err}`);
      }
    }

    if (hasError) {
      showMessage(errors.slice(0, 3).join('；') + (errors.length > 3 ? '...' : ''), 'error');
      return false;
    }
    return true;
  };

  // 提交逻辑 - 无修改
  const handleConfirm = async () => {
    if (!validateForm() || modifyLoading || loading) return;

    modifyLoading = true;
    try {
      const modifyItems = selectedItems.map((item, index) => {
        const targetNum = safeToNumber(targetQuantityList[index]);
        const originalNum = safeToNumber(item.库存数量);
        return {
          inventory_id: item.库存ID,
          modify_quantity: targetNum - originalNum
        };
      });

      const requestData: BatchModifyInventoryRequest = {
        modify_items: modifyItems,
        operator: operator.trim(),
        remark: remark.trim(),
        modify_time: new Date().toLocaleString('zh-CN', {
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        }).replace(/\//g, '-')
      };

      const result = await api.batchModifyInventory(requestData);
      const msg = result?.message || '批量修改成功';
      if (result.status === 'success' || result.status === 'partial_success') {
        showMessage(msg, 'success');
        resetModalState();
        dispatch('success');
        handleClose();
      } else {
        throw new Error(msg || '修改失败');
      }
    } catch (err) {
      console.error('修改异常:', err);
      showMessage(`修改失败：${(err as Error).message || '未知错误'}`, 'error');
    } finally {
      modifyLoading = false;
    }
  };

  // 重置状态/关闭弹窗/键盘事件/挂载销毁 - 均无修改
  const resetModalState = () => {
    operator = '';
    remark = '';
    modifyLoading = false;
    quickFillValue = '';
    targetQuantityList = [];
    inputErrors = [];
  };

  const handleClose = () => {
    resetModalState();
    dispatch('close');
  };

  const handleKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && show) handleClose();
  };

  onMount(() => {
    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  });
</script>

{#if show}
  <div class="modal-overlay" on:click={handleClose}>
    <div class="modal-content" on:click|stopPropagation>
      <div class="modal-header">
        <h3 class="modal-title">批量修改库存数量（支持单独输入/快速填充）</h3>
        <button class="modal-close-btn" on:click={handleClose} disabled={modifyLoading}>×</button>
      </div>

      <div class="modal-body">
        <div class="form-row">
          <div class="form-item form-item-operator">
            <label class="form-label" for="operator">操作人 <span class="required">*</span></label>
            <input
              type="text"
              id="operator"
              bind:value={operator}
              class="form-input"
              placeholder="请输入姓名/工号"
              disabled={modifyLoading || loading}
            />
          </div>
          <div class="form-item form-item-remark">
            <label class="form-label" for="remark">备注</label>
            <textarea
              id="remark"
              bind:value={remark}
              class="form-textarea"
              placeholder="可选"
              rows="1"
              disabled={modifyLoading || loading}
            ></textarea>
          </div>
        </div>

        <div class="form-item">
          <label class="form-label">目标库存数量 <span class="required">*</span></label>
          <div class="quick-fill-wrapper">
            <input
              type="text"
              bind:value={quickFillValue}
              class="form-input quick-fill-input"
              placeholder="统一目标数量"
              disabled={modifyLoading || loading}
              on:keydown={(e) => ['0','1','2','3','4','5','6','7','8','9','.','Backspace','Delete'].includes(e.key) || e.preventDefault()}
            />
            <button
              class="btn-quick-fill"
              on:click={quickFillAll}
              disabled={modifyLoading || loading || !quickFillValue.trim() || selectedItems.length === 0}
            >应用到所有商品</button>
          </div>

          {#if selectedItems.length > 0}
            <div class="individual-input-table">
              <div class="table-header">
                <div class="table-col">库存ID</div>
                <div class="table-col">位置</div>
                <div class="table-col">货号</div>
                <div class="table-col">原有库存</div>
                <div class="table-col">目标库存数量</div>
                <div class="table-col">实际修改数量</div>
              </div>
              <div class="table-body">
                {#each selectedItems as item, index (item.库存ID)}
                  {@const originalNum = safeToNumber(item.库存数量)}
                  {@const targetVal = targetQuantityList[index].trim()}
                  {@const modifyQty = modifyQtyList[index] || 0}
                  <!-- 新增：提前计算拼接后的位置信息，模板中直接使用 -->
                  {@const locationText = formatLocationInfo(item.位置信息) || '未知位置'}
                  <div class="table-row">
                    <div class="table-col">{item.库存ID}</div>
                    <!-- 位置列：使用拼接后的位置信息 -->
                    <div class="table-col">{locationText}</div>
                    <div class="table-col">{item.商品信息?.货号 || '未知'}</div>
                    <div class="table-col">{originalNum}</div>
                    <div class="table-col">
                      <input
                        type="text"
                        value={targetQuantityList[index]}
                        class="form-input individual-quantity-input {inputErrors[index] ? 'input-error' : ''}"
                        placeholder="请输入"
                        disabled={modifyLoading || loading}
                        on:input={(e) => {
                          targetQuantityList[index] = e.target.value;
                          validateItem(index, e.target.value);
                        }}
                        on:keydown={(e) => ['0','1','2','3','4','5','6','7','8','9','.','Backspace','Delete','ArrowLeft','ArrowRight','Tab'].includes(e.key) || e.preventDefault()}
                      />
                    </div>
                    <!-- 实际修改数量列：关联展示拼接后的位置信息 -->
                    <div class="table-col modify-qty-col">
                      {#if inputErrors[index]}
                        <p class="error-tip">{inputErrors[index]}</p>
                      {:else if targetVal}
                        <p class={modifyQty > 0 ? 'text-success' : modifyQty < 0 ? 'text-danger' : ''}>
                          {modifyQty > 0 ? `+${modifyQty}` : modifyQty < 0 ? `-${Math.abs(modifyQty)}` : '0'}
                        </p>
                        <!-- 位置提示：使用拼接后的位置信息 -->
                        <p class="location-tip">位置：{locationText}</p>
                      {:else}
                        <p class="text-muted">请输入目标数量</p>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          {/if}

          <p class="form-tip">
            修改逻辑：实际修改数量 = 目标数量 - 原有库存<br/>
            正数=增加库存 | 负数=减少库存 | 0=库存不变
          </p>
        </div>
      </div>

      <div class="modal-footer">
        <button class="btn-secondary" on:click={handleClose} disabled={modifyLoading || loading}>取消</button>
        <button
          class="btn-primary"
          on:click={handleConfirm}
          disabled={
            modifyLoading || loading ||
            !operator.trim() || selectedItems.length === 0 ||
            inputErrors.some(err => !!err)
          }
        >
          {#if modifyLoading}<span class="loading-spinner">●●●</span>{/if}
          确认修改
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* 样式部分完全无修改，复用原有所有样式 */
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
    box-sizing: border-box;
  }

  .modal-content {
    background: #fff;
    border-radius: 12px;
    width: 100%;
    max-width: 1200px;
    max-height: 90vh;
    overflow-y: auto;
    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    box-sizing: border-box;
  }

  .modal-header {
    padding: 16px 20px;
    border-bottom: 1px solid #e4e7ed;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .modal-title {
    font-size: 18px;
    font-weight: 600;
    color: #495057;
    margin: 0;
  }

  .modal-close-btn {
    width: 32px;
    height: 32px;
    border: none;
    background: transparent;
    font-size: 20px;
    color: #6c757d;
    cursor: pointer;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.3s ease;
  }

  .modal-close-btn:hover:not(:disabled) {
    background: #f0f2f5;
    color: #e74c3c;
  }

  .modal-close-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .modal-body {
    padding: 20px;
    box-sizing: border-box;
  }

  .form-row {
    display: flex;
    gap: 16px;
    margin-bottom: 16px;
  }

  .form-item-operator { flex: 1; }
  .form-item-remark { flex: 2; }

  .form-item { margin-bottom: 16px; }

  .form-label {
    display: block;
    font-size: 14px;
    font-weight: 500;
    color: #495057;
    margin-bottom: 8px;
  }

  .required { color: #e74c3c; }

  .form-input, .form-textarea {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid #ced4da;
    border-radius: 8px;
    font-size: 14px;
    color: #495057;
    box-sizing: border-box;
    transition: border-color 0.3s ease;
  }

  .form-input:focus, .form-textarea:focus {
    outline: none;
    border-color: #3498db;
    box-shadow: 0 0 0 2px rgba(52,152,219,0.1);
  }

  .form-textarea { resize: vertical; min-height: 40px; }

  .input-error { border-color: #e74c3c !important; }
  .error-tip { margin: 0; font-size: 12px; color: #e74c3c; }
  .text-muted { margin: 0; font-size: 12px; color: #6c757d; }

  .form-tip {
    margin: 4px 0 0;
    font-size: 12px;
    color: #6c757d;
    line-height: 1.6;
    background: #f8f9fa;
    padding: 8px 12px;
    border-radius: 6px;
  }

  .quick-fill-wrapper {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
  }

  .quick-fill-input { width: 200px !important; }

  .btn-quick-fill {
    padding: 10px 10px;
    border: none;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
    background: linear-gradient(135deg, #2ecc71, #27ae60);
    color: white;
  }

  .btn-quick-fill:hover:not(:disabled) {
    background: linear-gradient(135deg, #27ae60, #219653);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(46,204,113,0.2);
  }

  .btn-quick-fill:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .individual-input-table {
    width: 100%;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #e4e7ed;
    margin-bottom: 8px;
  }

  .table-header {
    display: grid;
    grid-template-columns: 1fr 1.2fr 1.5fr 1fr 1.5fr 1.5fr;
    background: #f8f9fa;
    font-weight: 500;
  }

  .table-row {
    display: grid;
    grid-template-columns: 1fr 1.2fr 1.5fr 1fr 1.5fr 1.5fr;
    border-top: 1px solid #e4e7ed;
  }

  .table-col {
    padding: 10px;
    text-align: center;
    font-size: 13px;
    color: #495057;
    border-right: 1px solid #e4e7ed;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .table-col:last-child { border-right: none; }

  .table-body {
    max-height: 250px;
    overflow-y: auto;
  }

  .table-row:nth-child(even) .table-col { background: #fafbfc; }

  .individual-quantity-input {
    width: 120px !important;
    margin: 0 auto;
  }

  .text-success { color: #2ecc71; font-weight: 500; margin: 0 0 4px 0; }
  .text-danger { color: #e74c3c; font-weight: 500; margin: 0 0 4px 0; }

  .modify-qty-col {
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }

  .location-tip {
    margin: 0;
    font-size: 11px;
    color: #6c757d;
    line-height: 1.4;
  }

  .modal-footer {
    padding: 16px 20px;
    border-top: 1px solid #e4e7ed;
    display: flex;
    justify-content: flex-end;
    gap: 12px;
  }

  .btn-primary, .btn-secondary {
    padding: 10px 20px;
    border: none;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.3s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .btn-primary {
    background: linear-gradient(135deg, #3498db, #2980b9);
    color: white;
  }

  .btn-primary:hover:not(:disabled) {
    background: linear-gradient(135deg, #2980b9, #1f639b);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(52,152,219,0.2);
  }

  .btn-secondary {
    background: linear-gradient(135deg, #95a5a6, #7f8c8d);
    color: white;
  }

  .btn-secondary:hover:not(:disabled) {
    background: linear-gradient(135deg, #7f8c8d, #6c7b7d);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(149,165,166,0.2);
  }

  .btn-primary:disabled, .btn-secondary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .loading-spinner {
    font-size: 12px;
    animation: spin 1s infinite linear;
    letter-spacing: 2px;
  }

  @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }

  @media (max-width: 768px) {
    .form-row { flex-direction: column; gap: 8px; }
    .form-item-operator, .form-item-remark { flex: none; width: 100%; }
    .quick-fill-wrapper { flex-direction: column; align-items: flex-start; gap: 8px; }
    .quick-fill-input { width: 100% !important; }
    .table-header, .table-row { grid-template-columns: repeat(6, 1fr); }
    .table-col { padding: 8px 4px; font-size: 12px; }
    .individual-quantity-input { width: 80px !important; }
    .btn-primary, .btn-secondary, .btn-quick-fill { padding: 8px 16px; font-size: 13px; }
    .location-tip { font-size: 10px; }
  }
</style>