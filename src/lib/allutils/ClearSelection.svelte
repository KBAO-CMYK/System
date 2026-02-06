<script lang="ts">
  // 定义组件Props
  export let selectedCount: number = 0;
  export let onClear: () => void = () => {};
  export let buttonText: string = "清空所有选中";
  export let btnClass: string = "btn-outline clear-all-selected-btn";
</script>

<button
  class={btnClass}
  on:click={onClear}
  disabled={selectedCount === 0}
>
  {buttonText}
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

  .clear-all-selected-btn {
    padding: 6px 12px !important;
    font-size: 12px !important;
  }

  button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }
</style>