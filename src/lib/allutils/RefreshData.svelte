<script lang="ts">
  // 定义组件Props
  export let loading: boolean = false;
  export let onRefresh: () => void = () => {};
  export let buttonText: string = "刷新数据";
  export let btnClass: string = "btn-primary"; // 按钮样式类
</script>

<button
  class={btnClass}
  on:click={onRefresh}
  disabled={loading}
>
  {loading ? '刷新中...' : buttonText}
</button>

<style>
  button {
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

  button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }
</style>