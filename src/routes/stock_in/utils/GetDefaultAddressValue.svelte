<script lang="ts">
  // 导入主组件定义的地址信息类型
  import type { LastAddressInfo } from './BatchStockIn.svelte';

  // 批量表单类型（简化，仅保留地址相关字段）
  interface BatchFormAddress {
    地址类型: number;
    架号: string;
    框号: string;
    包号: string;
  }

  // Props 接收（与主组件通信）
  export let loading: boolean = false;
  export let lastAddressInfo: LastAddressInfo = { 架号: '', 框号: '', 包号: '' };
  export let showMessage: (text: string, type?: 'info' | 'success' | 'error' | 'warning') => void = () => {};
  export let addressType: number = 5;
  export let batchForm: BatchFormAddress;

  // 处理获取默认地址（统一逻辑，点击后自动填充所有对应字段）
  async function handleGetDefaultAddress() {
    if (addressType) {
      // 触发主组件的获取方法（通过事件传递）
      const event = new CustomEvent('fetchDefaultAddress', {
        detail: [addressType, 'batch']
      });
      dispatchEvent(event);

      // 自动填充所有符合当前地址类型的默认地址字段（原逻辑完整保留）
      if ([1, 3, 5].includes(addressType) && lastAddressInfo.架号) {
        batchForm.架号 = lastAddressInfo.架号;
      }
      if ([2, 3, 4, 5].includes(addressType) && lastAddressInfo.框号) {
        batchForm.框号 = lastAddressInfo.框号;
      }
      if ([4, 5, 6].includes(addressType) && lastAddressInfo.包号) {
        batchForm.包号 = lastAddressInfo.包号;
      }

      showMessage('已获取并填充默认地址信息', 'success');
    } else {
      showMessage('请先选择地址类型', 'error');
    }
  }
</script>

<!-- 仅保留统一的「获取默认地址信息」按钮，移除所有单个字段填充按钮 -->
<div class="form-group">
  <button type="button" class="btn-default" on:click={handleGetDefaultAddress} disabled={loading}>
    获取默认地址信息
  </button>
</div>

<style>
  .btn-default {
    padding: 8px 16px;
    background-color: #f5f5f5;
    border: 1px solid #ccc;
    border-radius: 4px;
    cursor: pointer;
  }

  .btn-default:disabled {
    background-color: #eee;
    cursor: not-allowed;
  }

  .default-hint {
    font-size: 12px;
    color: #666;
    margin-top: 4px;
  }
</style>