<script lang="ts">
  export let activeTab: 'inventoryStructure' | 'quarterly';
  export let onTabChange: (tab: 'inventoryStructure' | 'quarterly') => void;
</script>

<nav class="data-sub-nav">
  <button
    class:active={activeTab === 'inventoryStructure'}
    on:click={() => onTabChange('inventoryStructure')}
  >
    库存结构分析
  </button>
  <button
    class:active={activeTab === 'quarterly'}
    on:click={() => onTabChange('quarterly')}
  >
    季度分析
  </button>
</nav>

<style>
  .data-sub-nav {
    display: flex;
    gap: 0.8rem;
    padding: 0.8rem 1rem;
    background: #f8f9fa;
    border-radius: 6px;
    border: 1px solid #e9ecef;
  }

  .data-sub-nav button {
    padding: 0.6rem 1.2rem;
    border: none;
    border-radius: 4px;
    background: #fff;
    cursor: pointer;
    font-size: 0.95rem;
    color: #333;
    transition: all 0.2s ease;
    font-weight: 500;
  }

  .data-sub-nav button:hover {
    background: #e8f4f8;
    color: #3498db;
  }

  .data-sub-nav button.active {
    background: #3498db;
    color: #fff;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  }

  @media (max-width: 768px) {
    .data-sub-nav {
      justify-content: center;
      gap: 0.5rem;
      padding: 0.6rem 0.8rem;
    }
    .data-sub-nav button {
      padding: 0.5rem 1rem;
      font-size: 0.85rem;
    }
  }
</style>