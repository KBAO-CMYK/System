<script lang="ts">
  // 定义组件Props
  export let checked: boolean = false;
  export let disabled: boolean = false;
  export let isHeader: boolean = false; // 标记是否是表头全选复选框
  export let onChange: () => void = () => {}; // 点击事件回调
</script>

<td class:checkbox-header={isHeader} class:checkbox-cell={!isHeader}>
  <input
    type="checkbox"
    {checked}
    {disabled}
    on:change={onChange}
    class:header-checkbox={isHeader}
    class:cell-checkbox={!isHeader}
  />
</td>

<style>
  .checkbox-header, .checkbox-cell {
    width: 40px;
    text-align: center;
    vertical-align: middle;
  }

  input {
    width: 16px;
    height: 16px;
    cursor: pointer;
    border-radius: 4px;
    border: 2px solid #bdc3c7;
    transition: all 0.3s ease;
  }

  input:checked {
    background-color: #3498db;
    border-color: #3498db;
  }

  input:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    background: #f8f9fa;
  }
</style>