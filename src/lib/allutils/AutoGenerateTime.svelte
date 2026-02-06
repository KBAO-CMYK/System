<script lang="ts">
  // Props 接收（与主组件通信）
  export let loading: boolean = false;
  export let useAutoInTime: boolean = true;
  export let inTime: string = '';
</script>

<div class="form-group inline-checkbox">
  <label class="checkbox-label">
    <input
      type="checkbox"
      bind:checked={useAutoInTime}
      disabled={loading}
    />
    自动生成入库时间
  </label>
</div>

{#if !useAutoInTime}
  <div class="form-group">
    <label for="batch_入库时间">入库时间 *</label>
    <input
      id="batch_入库时间"
      type="datetime-local"
      bind:value={inTime}
      required
      disabled={loading}
    />
  </div>
{/if}

<style>
  .inline-checkbox {
    margin: 16px 0;
  }

  .checkbox-label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }

  .form-group {
    margin: 16px 0;
  }

  label {
    display: block;
    margin-bottom: 4px;
    font-weight: 500;
  }

  input {
    width: 100%;
    padding: 8px;
    border: 1px solid #ccc;
    border-radius: 4px;
  }

  input:disabled {
    background-color: #f5f5f5;
    cursor: not-allowed;
  }
</style>