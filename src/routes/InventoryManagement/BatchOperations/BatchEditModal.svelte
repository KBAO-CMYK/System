<!-- src/routes/inventory/BatchOperations/BatchEditModal.svelte -->
<script lang="ts">
  // 导入核心类型与格式化工具
  import type {
    InventoryRawData,
    InventoryDisplayData,
    FormattedEditInventoryData,
    BatchEditInventoryParams,
    BatchEditInventoryResponse
  } from '../../../lib/api';
  import {
    formatInventoryForDisplay,
    formatEditInventoryData
  } from '../../../lib/api';
  import { createEventDispatcher } from 'svelte';

  // ========== 内置：地址类型相关配置（可自行修改） ==========
  interface TemplateAddressValidationRule {
    types: number[];
    field: '架号' | '框号' | '包号';
    message: string;
  }

  interface TemplateAddressTypeOption {
    value: number;
    label: string;
  }

  // 内置地址类型选项
  const defaultAddressTypeOptions: TemplateAddressTypeOption[] = [
    { value: 1, label: '架位地址' },
    { value: 2, label: '框位地址' },
    { value: 3, label: '架+框地址' },
    { value: 4, label: '框+包地址' },
    { value: 5, label: '综合地址（架+框+包）' },
    { value: 6, label: '包位地址' }
  ];

  // 内置地址验证规则
  const defaultAddressValidationRules: TemplateAddressValidationRule[] = [
    { types: [1, 3, 5], field: '架号', message: '请填写架号' },
    { types: [2, 3, 4, 5], field: '框号', message: '请填写框号' },
    { types: [4, 5, 6], field: '包号', message: '请填写包号' }
  ];

  // ========== Props 接收（仅保留核心Props） ==========
  export let show: boolean = false;
  export let selectedItems: InventoryRawData[] = [];
  export let loading: boolean = false;
  export let productTypes: string[] = [];
  export let floors: string[] | number[] = [];
  export let showMessage: (msg: string, type: string) => void = () => {};
  export let api: {
    updateInventory: (inventoryId: number, data: Partial<FormattedEditInventoryData>) => Promise<ApiSuccessResponse>;
    batchEditInventory: (params: BatchEditInventoryParams) => Promise<BatchEditInventoryResponse>;
  };

  // 接口响应类型
  type ApiSuccessResponse = {
    code: number;
    message: string;
    data?: any;
  };

  // ========== 核心状态（移除全局地址类型，改为条目独立控制） ==========
  let batchEditLoading: boolean = false;
  let batchEditError: string = '';

  // 批量编辑可配置字段：新增厂家地址、电话
  type BatchEditFieldKey = keyof Pick<FormattedEditInventoryData,
    | '类型' | '单价' | '重量' | '厂家' | '厂家地址' | '电话'
    | '楼层' | '架号' | '框号' | '包号' | '批次' | '备注' | '厂家货号'
  >;

  // 字段配置
  interface VariableField {
    id: BatchEditFieldKey | '位置信息' | '厂家信息';
    label: string;
    type: 'text' | 'number' | 'select' | 'group';
    enabled: boolean;
    required: boolean;
    children?: VariableField[];
  }

  // 位置子字段（仅配置基础信息，验证由条目自身地址类型控制）
  const positionSubFields: VariableField[] = [
    { id: '楼层', label: '楼层', type: 'select', enabled: false, required: false },
    { id: '架号', label: '架号', type: 'text', enabled: false, required: false },
    { id: '框号', label: '框号', type: 'text', enabled: false, required: false },
    { id: '包号', label: '包号', type: 'text', enabled: false, required: false },
  ];

  // 厂家子字段：厂家、厂家地址、电话（均为非必填，支持只填一个）
  const factorySubFields: VariableField[] = [
    { id: '厂家', label: '厂家', type: 'text', enabled: false, required: false },
    { id: '厂家地址', label: '厂家地址', type: 'text', enabled: false, required: false },
    { id: '电话', label: '电话', type: 'text', enabled: false, required: false },
  ];

  // 初始化字段配置：将原单个厂家改为厂家信息分组
  const initialVariableFields: VariableField[] = [
    { id: '类型', label: '商品类型', type: 'select', enabled: false, required: true },
    { id: '单价', label: '单价', type: 'text', enabled: false, required: false },
    { id: '重量', label: '重量', type: 'text', enabled: false, required: false },
    // 厂家改为分组类型，模仿位置信息交互
    {
      id: '厂家信息',
      label: '厂家信息',
      type: 'group',
      enabled: false,
      required: false,
      children: factorySubFields
    },
    {
      id: '位置信息',
      label: '位置信息',
      type: 'group',
      enabled: false,
      required: false,
      children: positionSubFields
    },
    { id: '批次', label: '批次', type: 'number', enabled: false, required: false },
    { id: '备注', label: '备注', type: 'text', enabled: false, required: false },
    { id: '厂家货号', label: '厂家货号', type: 'text', enabled: false, required: false },
  ];

  let variableFields: VariableField[] = JSON.parse(JSON.stringify(initialVariableFields));

  // 批量编辑条目（新增：每个条目独立的地址类型+上一次地址类型）
  interface BatchEditItem {
    itemId: string;
    inventoryId: number;
    rawInventoryId: string | number | undefined;
    formattedData: InventoryDisplayData;
    originalData: InventoryRawData;
    variationData: Partial<FormattedEditInventoryData> & {
      地址类型?: number;
      previous地址类型?: number; // 记录该条目上一次的地址类型
    };
  }

  let variationItems: BatchEditItem[] = [];

  // 公共表单：新增厂家、厂家地址、电话（批量填充用）
  let publicForm: Partial<FormattedEditInventoryData> & { 地址类型?: number } = {
    类型: '',
    单价: '',
    重量: '',
    厂家: '',
    厂家地址: '',
    电话: '',
    地址类型: 5, // 公共默认地址类型
    楼层: '',
    架号: '',
    框号: '',
    包号: '',
    批次: 1,
    厂家货号: '',
    备注: '',
  };

  // 重复执行防护
  let lastShowState: boolean = false;

  // ========== 新增：多值处理工具函数 - 分割空格分隔的输入值 ==========
  /**
   * 分割输入框中的空格分隔值，过滤空值，支持多值分配
   * @param inputValue 输入框原始值
   * @returns 处理后的有效值数组
   */
  const splitSpaceSeparatedValues = (inputValue: string | number | undefined): (string | number)[] => {
    if (inputValue === undefined || inputValue === null || inputValue === '') {
      return [];
    }
    // 转为字符串，按任意空格（多个/单个）分割，过滤空值
    return String(inputValue).split(/\s+/).filter(val => val.trim() !== '');
  };

  // ========== 核心工具函数：单个条目地址类型切换逻辑（独立控制） ==========
  /**
   * 处理单个条目地址类型变化，清空该条目无效的地址字段
   * @param item 目标条目
   */
  const handleItemAddressTypeChange = (item: BatchEditItem) => {
    const currentType = item.variationData.地址类型;
    const prevType = item.variationData.previous地址类型;

    // 地址类型未变化则不处理
    if (currentType === prevType || !currentType) return;

    // 清空该条目不再需要的地址字段
    const clearItemAddressField = (
      item: BatchEditItem,
      prevTypes: number[],
      currTypes: number[],
      field: '架号' | '框号' | '包号'
    ) => {
      if (prevTypes.includes(prevType || 0) && !currTypes.includes(currentType)) {
        item.variationData[field] = '';
      }
    };

    // 根据规则清空当前条目无效字段
    defaultAddressValidationRules.forEach(rule => {
      if (rule.field === '架号') clearItemAddressField(item, [1, 3, 5], [1, 3, 5], '架号');
      if (rule.field === '框号') clearItemAddressField(item, [2, 3, 4, 5], [2, 3, 4, 5], '框号');
      if (rule.field === '包号') clearItemAddressField(item, [4, 5, 6], [4, 5, 6], '包号');
    });

    // 更新该条目上一次的地址类型
    item.variationData.previous地址类型 = currentType;
  };

  // ========== 工具函数：获取单个条目应显示的地址字段 ==========
  const getVisibleAddressFieldsForItem = (addressType: number | undefined) => {
    if (!addressType) return [];
    return defaultAddressValidationRules.filter(rule => rule.types.includes(addressType));
  };

  // ========== 工具函数：校验库存ID ==========
  const validateAndConvertInventoryId = (rawId: any): number | null => {
    if (rawId === undefined || rawId === null || rawId === '' || rawId === 'undefined') {
      return null;
    }

    const numId = Number(rawId);
    if (isNaN(numId) || !isFinite(numId)) {
      return null;
    }

    return numId;
  };

  // ========== 核心：初始化有效条目（每个条目独立初始化地址类型） ==========
  const initEffectiveInventoryItems = () => {
    if (!show) {
      lastShowState = false;
      variationItems = [];
      return;
    }

    if (show !== lastShowState) {
      lastShowState = show;
    }

    if (selectedItems.length === 0) {
      showMessage('未选中任何库存条目，请先选择后再进行批量编辑', 'warning');
      variationItems = [];
      return;
    }

    const effectiveItems: BatchEditItem[] = [];
    const invalidItemCount = {
      noInventoryId: 0,
      invalidId: 0,
    };

    selectedItems.forEach((item) => {
      const rawInventoryId = item?.库存ID;

      if (rawInventoryId === undefined || rawInventoryId === null || rawInventoryId === '') {
        invalidItemCount.noInventoryId++;
        return;
      }

      const validNumId = validateAndConvertInventoryId(rawInventoryId);
      if (!validNumId) {
        invalidItemCount.invalidId++;
        return;
      }

      const formattedData = formatInventoryForDisplay(item) || ({
        productCode: item?.商品信息?.货号 || '',
        id: validNumId,
      } as InventoryDisplayData);

      const formattedEditData = formatEditInventoryData(formattedData);

      // 每个条目独立初始化地址类型和厂家信息
      effectiveItems.push({
        itemId: `INV-${validNumId}`,
        inventoryId: validNumId,
        rawInventoryId,
        formattedData,
        originalData: item,
        variationData: {
          ...formattedEditData,
          厂家: formattedEditData.厂家 || '',
          厂家地址: formattedEditData.厂家地址 || '',
          电话: formattedEditData.电话 || '',
          地址类型: publicForm.地址类型, // 初始值取自公共表单
          previous地址类型: publicForm.地址类型 // 记录初始地址类型
        },
      });
    });

    if (effectiveItems.length === 0) {
      const tipMsg = `选中的${selectedItems.length}条条目均无效！库存ID为空：${invalidItemCount.noInventoryId}条；库存ID无效：${invalidItemCount.invalidId}条。请检查选中数据结构。`;
      showMessage(tipMsg, 'error');
      variationItems = [];
      return;
    }

    variationItems = effectiveItems;
    showMessage(`筛选出${effectiveItems.length}条有效库存条目（共选中${selectedItems.length}条）`, 'success');
  };

  // ========== 响应式块（处理分组字段子项启用状态，复用原有逻辑） ==========
  $: {
    // 重置分组子字段启用状态：父级启用则子级同步启用
    variableFields.forEach(field => {
      if ((field.id === '位置信息' || field.id === '厂家信息') && field.children) {
        field.children.forEach(child => {
          child.enabled = field.enabled;
        });
      }
    });
  }

  // 提取所有启用的有效字段
  $: enabledVariableFields = (() => {
    const enabled: VariableField[] = [];
    variableFields.forEach(field => {
      if (field.enabled) {
        if (field.type === 'group' && field.children) {
          enabled.push(...field.children.filter(child => child.enabled));
        } else if (field.type !== 'group') {
          enabled.push(field);
        }
      }
    });
    return enabled;
  })();

  // 提取启用的分组字段
  $: enabledGroupFields = variableFields.filter(field => field.type === 'group' && field.enabled);

  $: if (show || selectedItems.length) {
    initEffectiveInventoryItems();
  }

  // ========== 事件派发 ==========
  const dispatch = createEventDispatcher<{
    close: void;
    success: void;
  }>();

  // ========== 核心改造：批量填充功能 - 支持空格分隔多值按序分配，单个值则批量填充 ==========
  const handleQuickFill = (fieldId: BatchEditFieldKey | '地址类型') => {
    // 获取公共表单中的原始值
    const publicValue = publicForm[fieldId as keyof typeof publicForm];
    // 分割为多值数组（过滤空值）
    const valueList = splitSpaceSeparatedValues(publicValue);

    // 无有效值则提示
    if (valueList.length === 0) {
      showMessage(`请先在公共表单填写${fieldId === '地址类型' ? '地址类型' : fieldId}值`, 'warning');
      return;
    }

    // 遍历条目分配值：多值则按序分配，单值则批量填充
    variationItems = variationItems.map((item, index) => {
      const newVariationData = { ...item.variationData };
      // 分配规则：index小于值数组长度则取对应值，否则取最后一个值（兼容值数量少于条目数）
      const assignValue = index < valueList.length ? valueList[index] : valueList[valueList.length - 1];
      newVariationData[fieldId] = assignValue;

      // 如果是地址类型，同步更新previous并处理字段清空
      if (fieldId === '地址类型') {
        newVariationData.previous地址类型 = newVariationData.地址类型;
        handleItemAddressTypeChange({ ...item, variationData: newVariationData });
      }

      return { ...item, variationData: newVariationData };
    });

    // 提示信息区分多值/单值
    const tipMsg = valueList.length > 1
      ? `已将【${fieldId === '地址类型' ? '地址类型' : fieldId}】按顺序分配到所有条目（共${valueList.length}个值）`
      : `已将公共表单的【${fieldId === '地址类型' ? '地址类型' : fieldId}】批量填充到所有条目`;
    showMessage(tipMsg, 'success');
  };

  // ========== 增强：表单验证（厂家信息均为非必填，支持只填一个） ==========
  const validateBatchEditForm = (): boolean => {
    // 验证是否启用至少一个字段
    if (enabledVariableFields.length === 0) {
      showMessage('请至少选择一个需要编辑的字段', 'warning');
      return false;
    }

    // 验证位置信息分组启用时的规则
    const positionGroup = variableFields.find(f => f.id === '位置信息' && f.enabled);
    if (positionGroup) {
      // 遍历每个条目验证地址类型
      for (const item of variationItems) {
        const itemAddressType = item.variationData.地址类型;

        // 1. 验证条目地址类型是否选择
        if (!itemAddressType || itemAddressType === 0) {
          showMessage(`库存ID${item.inventoryId}：请选择地址类型`, 'error');
          return false;
        }

        // 2. 验证该条目地址类型对应的必填字段
        const itemVisibleFields = getVisibleAddressFieldsForItem(itemAddressType);
        for (const rule of itemVisibleFields) {
          // 优先使用条目自身值，无值则用公共表单值
          const itemValue = item.variationData[rule.field];
          const publicValue = publicForm[rule.field];

          if (!itemValue && !publicValue) {
            showMessage(`库存ID${item.inventoryId}：${rule.message}`, 'error');
            return false;
          }
        }
      }
    }

    // 验证其他必填字段（厂家信息均为非必填，无需额外验证）
    const requiredFields = enabledVariableFields.filter(field => field.required);
    for (const field of requiredFields) {
      const fieldId = field.id as BatchEditFieldKey;
      // 检查每个条目该字段是否有效
      const allItemsValid = variationItems.every(item => {
        const itemValue = item.variationData[fieldId];
        const publicValue = publicForm[fieldId];

        if (field.type === 'number') {
          return (itemValue !== undefined && itemValue !== '') || (publicValue !== undefined && publicValue !== '');
        }
        return !!itemValue || !!publicValue;
      });

      if (!allItemsValid) {
        showMessage(`请填写${field.label}（公共值或条目单独填写）`, 'error');
        return false;
      }
    }

    return true;
  };

  // ========== 批量提交编辑（适配厂家信息新字段） ==========
  const confirmBatchEdit = async () => {
    if (!validateBatchEditForm() || variationItems.length === 0) {
      showMessage('暂无需要编辑的有效库存条目', 'warning');
      return;
    }

    batchEditLoading = true;
    batchEditError = '';

    try {
      const batchEditParams: BatchEditInventoryParams = {
        inventoryIds: variationItems.map(item => item.inventoryId),
        batchEditData: variationItems.map(item => {
          const submitData: Partial<FormattedEditInventoryData> & { 地址类型?: number } = {};

          // 拼接启用的字段值（条目值 > 公共值，自动包含厂家、厂家地址、电话）
          enabledVariableFields.forEach(field => {
            const fieldId = field.id as BatchEditFieldKey;
            const fieldValue = item.variationData[fieldId] || publicForm[fieldId];
            submitData[fieldId] = field.type === 'number'
              ? Number(fieldValue) || 0
              : String(fieldValue || '');
          });

          // 添加条目独立的地址类型
          submitData.地址类型 = item.variationData.地址类型 || publicForm.地址类型;

          return submitData as FormattedEditInventoryData;
        })
      };

      const batchResult = await api.batchEditInventory(batchEditParams);

      const { success_count, fail_count, fail_details } = batchResult.data;
      const tipType = success_count > 0 ? 'success' : 'error';
      const tipMessage = `批量编辑完成！成功：${success_count} 条，失败：${fail_count} 条`;
      showMessage(tipMessage, tipType);

      if (fail_details && fail_details.length > 0) {
        const failMessages = fail_details.map(detail => {
          const inventoryId = detail.inventory_id || '未知ID';
          const errMsg = detail.error_message || '编辑失败，原因未知';
          return `库存ID${inventoryId}：${errMsg}`;
        });
        batchEditError = `失败详情（前5条）：${failMessages.slice(0, 5).join('；')}${failMessages.length > 5 ? '...' : ''}`;
      }

      dispatch('success');
      closeBatchEditModal();

    } catch (error) {
      batchEditError = (error as Error).message || '批量编辑请求异常';
      showMessage(batchEditError, 'error');
    } finally {
      batchEditLoading = false;
    }
  };

  // ========== 关闭弹窗（重置所有状态，包含厂家信息） ==========
  const closeBatchEditModal = () => {
    dispatch('close');
    batchEditError = '';
    variableFields = JSON.parse(JSON.stringify(initialVariableFields));
    // 重置公共表单（包含厂家、厂家地址、电话）
    publicForm = {
      类型: '',
      单价: '',
      重量: '',
      厂家: '',
      厂家地址: '',
      电话: '',
      地址类型: 5,
      楼层: '',
      架号: '',
      框号: '',
      包号: '',
      批次: 1,
      备注: '',
    };
    lastShowState = false;
    variationItems = [];
  };

  // ========== 辅助方法：字段格式化 ==========
  const getFieldOptionText = (fieldId: BatchEditFieldKey, value: string | number | undefined): string => {
    if (fieldId === '楼层') {
      return value ? `${value}楼` : '';
    }
    return value ? String(value) : '';
  };
</script>

<!-- ========== 组件UI（新增多值输入提示，优化用户体验） ========== -->
{#if show}
  <div class="modal-overlay" on:click={closeBatchEditModal}>
    <div class="modal-content" on:click|stopPropagation>
      <div class="modal-header">
        <h3>批量编辑库存（共{variationItems.length}条有效条目）</h3>
        <button class="modal-close-btn" on:click={closeBatchEditModal}>×</button>
      </div>

      <div class="modal-body">
        {#if batchEditError}
          <div class="error-tip">{batchEditError}</div>
        {/if}

        <!-- 空状态展示 -->
        {#if variationItems.length === 0 && selectedItems.length > 0}
          <div class="empty-state">
            <p>暂无有效库存条目可编辑</p>
            <p class="empty-desc">请检查选中数据的item.库存ID是否有效</p>
          </div>
        {/if}

        <!-- 1. 字段选择（新增厂家信息勾选框） -->
        {#if variationItems.length > 0}
          <div class="variable-fields-config">
            <h4>选择需要编辑的字段</h4>
            <div class="variable-fields-grid">
              {#each variableFields as field}
                <label class="checkbox-label">
                  <input
                    type="checkbox"
                    bind:checked={field.enabled}
                    disabled={batchEditLoading || loading}
                  />
                  <span>{field.label} {field.required ? '*' : ''}</span>
                </label>
              {/each}
            </div>
          </div>

          <!-- 2. 公共默认值填写（新增多值输入提示，与位置信息一致） -->
          {#if enabledVariableFields.length > 0}
            <div class="variable-fields-public">
              <h4>公共默认值（单值批量填充/多值空格分隔按序分配，点击批量填充生效）</h4>
              <div class="form-row">
                {#each variableFields as field}
                  {#if field.enabled && field.type !== 'group'}
                    <!-- 普通字段渲染 -->
                    <div class="form-group">
                      <label>{field.label} {field.required ? '*' : ''}</label>
                      {#if field.type === 'select'}
                        {#if field.id === '类型'}
                          <select bind:value={publicForm[field.id as BatchEditFieldKey]} disabled={batchEditLoading || loading}>
                            <option value="">请选择类型</option>
                            {#each productTypes as type}
                              <option value={type}>{type}</option>
                            {/each}
                          </select>
                        {/if}
                      {:else if field.type === 'number'}
                        <input
                          type="number"
                          step="0.01"
                          bind:value={publicForm[field.id as BatchEditFieldKey]}
                          placeholder={`单值/多值空格分隔（如：1 2 3）`}
                          disabled={batchEditLoading || loading}
                        />
                      {:else}
                        <input
                          type="text"
                          bind:value={publicForm[field.id as BatchEditFieldKey]}
                          placeholder={`单值/多值空格分隔（如：A B C）`}
                          disabled={batchEditLoading || loading}
                        />
                      {/if}
                    </div>
                  {:else if field.enabled && field.type === 'group' && field.children}
                    <!-- 分组字段渲染：位置信息 + 厂家信息 -->
                    <div class="form-group form-group-group">
                      <label>{field.label} {field.required ? '*' : ''}</label>
                      <div class="form-row sub-field-row">
                        {#if field.id === '位置信息'}
                          <!-- 位置信息分组：公共地址类型（仅用于批量填充） -->
                          <div class="form-group sub-form-group address-type-group">
                            <label>地址类型（批量填充用）</label>
                            <select bind:value={publicForm.地址类型} disabled={batchEditLoading || loading}>
                              {#each defaultAddressTypeOptions as option}
                                <option value={option.value}>{option.label}</option>
                              {/each}
                            </select>
                            <!-- 批量填充地址类型按钮 -->
                            <button
                              class="btn-quick-fill mt-2"
                              on:click={() => handleQuickFill('地址类型')}
                              disabled={batchEditLoading || loading}
                              title="将此地址类型批量填充到所有条目"
                            >
                              批量填充到所有条目
                            </button>
                          </div>

                          <!-- 公共楼层字段 -->
                          {#each field.children as subField}
                            {#if subField.id === '楼层'}
                              <div class="form-group sub-form-group">
                                <label>{subField.label}</label>
                                <select bind:value={publicForm[subField.id as BatchEditFieldKey]} disabled={batchEditLoading || loading}>
                                  <option value="">请选择楼层</option>
                                  {#each floors as floor}
                                    <option value={floor}>{floor}楼</option>
                                  {/each}
                                </select>
                              </div>
                            {/if}
                          {/each}

                          <!-- 公共地址字段（支持多值空格分隔，批量填充/按序分配） -->
                          {#each defaultAddressValidationRules as validation}
                            <div class="form-group sub-form-group">
                              <label>{validation.field}</label>
                              <input
                                type="text"
                                bind:value={publicForm[validation.field]}
                                placeholder={`单值/多值空格分隔（如：${validation.field}1 ${validation.field}2）`}
                                disabled={batchEditLoading || loading}
                              />
                            </div>
                          {/each}
                        {:else if field.id === '厂家信息'}
                          <!-- 厂家信息分组：厂家、厂家地址、电话（公共默认值，支持多值） -->
                          {#each field.children as subField}
                            <div class="form-group sub-form-group">
                              <label>{subField.label}</label>
                              <input
                                type="text"
                                bind:value={publicForm[subField.id as BatchEditFieldKey]}
                                placeholder={`单值/多值空格分隔（如：厂家1 厂家2）`}
                                disabled={batchEditLoading || loading}
                              />
                              <!-- 单个字段批量填充按钮 -->
                              <button
                                class="btn-quick-fill mt-2"
                                on:click={() => handleQuickFill(subField.id as BatchEditFieldKey)}
                                disabled={batchEditLoading || loading}
                                title={`单值批量填充/多值按序分配到所有条目`}
                              >
                                批量填充/按序分配
                              </button>
                            </div>
                          {/each}
                        {/if}
                      </div>
                    </div>
                  {/if}
                {/each}
              </div>
            </div>

            <!-- 3. 条目单独编辑（核心：厂家信息分组独立编辑，与位置信息一致） -->
            <div class="variable-fields-items">
              <h4>条目单独编辑（可独立修改，覆盖公共值）</h4>
              <div class="variations-table">
                <div class="table-header">
                  <div class="row">
                    <div class="cell">库存条目（货号/库存ID）</div>
                    {#each variableFields as field}
                      {#if field.enabled && field.type !== 'group'}
                        <div class="cell">
                          <span>{field.label}</span>
                          <button
                            class="btn-quick-fill"
                            on:click={() => handleQuickFill(field.id as BatchEditFieldKey)}
                            disabled={batchEditLoading || loading}
                            title="单值批量填充/多值按序分配公共默认值"
                          >
                            批量填充
                          </button>
                        </div>
                      {:else if field.enabled && field.type === 'group' && field.children}
                        {#if field.id === '位置信息'}
                          <!-- 位置信息分组列：地址类型+楼层+架号+框号+包号 -->
                          <div class="cell">
                            <span>地址类型</span>
                          </div>
                          {#each field.children as subField}
                            {#if subField.id === '楼层'}
                              <div class="cell">
                                <span>{subField.label}</span>
                                <button
                                  class="btn-quick-fill"
                                  on:click={() => handleQuickFill(subField.id as BatchEditFieldKey)}
                                  disabled={batchEditLoading || loading}
                                  title="单值批量填充/多值按序分配公共默认值"
                                >
                                  批量填充
                                </button>
                              </div>
                            {/if}
                          {/each}
                          {#each defaultAddressValidationRules as validation}
                            <div class="cell">
                              <span>{validation.field}</span>
                              <button
                                class="btn-quick-fill"
                                on:click={() => handleQuickFill(validation.field as BatchEditFieldKey)}
                                disabled={batchEditLoading || loading}
                                title="单值批量填充/多值按序分配公共默认值"
                              >
                                批量填充
                              </button>
                            </div>
                          {/each}
                        {:else if field.id === '厂家信息'}
                          <!-- 厂家信息分组列：厂家+厂家地址+电话（支持只填一个） -->
                          {#each field.children as subField}
                            <div class="cell">
                              <span>{subField.label}</span>
                              <button
                                class="btn-quick-fill"
                                on:click={() => handleQuickFill(subField.id as BatchEditFieldKey)}
                                disabled={batchEditLoading || loading}
                                title="单值批量填充/多值按序分配公共默认值"
                              >
                                批量填充
                              </button>
                            </div>
                          {/each}
                        {/if}
                      {/if}
                    {/each}
                  </div>
                </div>
                <div class="table-body">
                  {#each variationItems as item}
                    <div class="row">
                      <div class="cell">
                        <small>
                          {item.originalData?.商品信息?.货号 || '未知货号'}
                          <br />
                          （库存ID：{item.inventoryId}）
                        </small>
                      </div>
                      {#each variableFields as field}
                        {#if field.enabled && field.type !== 'group'}
                          <div class="cell">
                            {#if field.type === 'select'}
                              {#if field.id === '类型'}
                                <select
                                  bind:value={item.variationData[field.id as BatchEditFieldKey]}
                                  disabled={batchEditLoading || loading}
                                  on:change={() => {}}
                                >
                                  <option value="">请选择类型</option>
                                  {#each productTypes as type}
                                    <option value={type}>{type}</option>
                                  {/each}
                                </select>
                              {/if}
                            {:else if field.type === 'number'}
                              <input
                                type="number"
                                step="0.01"
                                bind:value={item.variationData[field.id as BatchEditFieldKey]}
                                placeholder={String(publicForm[field.id as BatchEditFieldKey] ?? '')}
                                disabled={batchEditLoading || loading}
                              />
                            {:else}
                              <input
                                type="text"
                                bind:value={item.variationData[field.id as BatchEditFieldKey]}
                                placeholder={String(publicForm[field.id as BatchEditFieldKey] ?? '')}
                                disabled={batchEditLoading || loading}
                              />
                            {/if}
                          </div>
                        {:else if field.enabled && field.type === 'group' && field.children}
                          {#if field.id === '位置信息'}
                            <!-- 每个条目独立的位置信息：地址类型+楼层+架号+框号+包号 -->
                            <div class="cell">
                              <select
                                bind:value={item.variationData.地址类型}
                                disabled={batchEditLoading || loading}
                                on:change={() => handleItemAddressTypeChange(item)}
                              >
                                {#each defaultAddressTypeOptions as option}
                                  <option value={option.value}>{option.label}</option>
                                {/each}
                              </select>
                            </div>

                            {#each field.children as subField}
                              {#if subField.id === '楼层'}
                                <div class="cell">
                                  <select
                                    bind:value={item.variationData[subField.id as BatchEditFieldKey]}
                                    disabled={batchEditLoading || loading}
                                  >
                                    <option value="">请选择楼层</option>
                                    {#each floors as floor}
                                      <option value={floor}>{floor}楼</option>
                                    {/each}
                                  </select>
                                </div>
                              {/if}
                            {/each}

                            {#each defaultAddressValidationRules as validation}
                              <div class="cell">
                                <input
                                  type="text"
                                  bind:value={item.variationData[validation.field]}
                                  placeholder={String(publicForm[validation.field] ?? '')}
                                  disabled={
                                    batchEditLoading || loading ||
                                    !getVisibleAddressFieldsForItem(item.variationData.地址类型).some(r => r.field === validation.field)
                                  }
                                  class="address-field"
                                  class:address-field-disabled={!getVisibleAddressFieldsForItem(item.variationData.地址类型).some(r => r.field === validation.field)}
                                />
                              </div>
                            {/each}
                          {:else if field.id === '厂家信息'}
                            <!-- 每个条目独立的厂家信息：厂家+厂家地址+电话（支持只填一个） -->
                            {#each field.children as subField}
                              <div class="cell">
                                <input
                                  type="text"
                                  bind:value={item.variationData[subField.id as BatchEditFieldKey]}
                                  placeholder={String(publicForm[subField.id as BatchEditFieldKey] ?? '')}
                                  disabled={batchEditLoading || loading}
                                  class="factory-field"
                                />
                              </div>
                            {/each}
                          {/if}
                        {/if}
                      {/each}
                    </div>
                  {/each}
                </div>
              </div>
            </div>
          {/if}
        {/if}
      </div>

      <div class="modal-footer">
        <button class="btn-secondary" on:click={closeBatchEditModal} disabled={batchEditLoading}>
          取消
        </button>
        <button
          class="btn-primary"
          on:click={confirmBatchEdit}
          disabled={batchEditLoading || enabledVariableFields.length === 0 || variationItems.length === 0}
        >
          {batchEditLoading ? '编辑中...' : '确认批量编辑'}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- ========== 组件样式（新增厂家字段基础样式，与现有样式统一） ========== -->
<style>
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  }

  .modal-content {
    background: white;
    border-radius: 12px;
    width: 100%;
    max-width: 1400px; /* 加宽适配厂家信息新列 */
    max-height: 90vh;
    overflow-y: auto;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
  }

  .modal-header {
    padding: 16px 24px;
    border-bottom: 1px solid #e4e7ed;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .modal-header h3 {
    margin: 0;
    color: #495057;
  }

  .modal-close-btn {
    background: transparent;
    border: none;
    font-size: 20px;
    color: #6c757d;
    cursor: pointer;
    width: 36px;
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
  }

  .modal-close-btn:hover {
    background: #f5f7fa;
    color: #e74c3c;
  }

  .modal-body {
    padding: 24px;
  }

  .modal-footer {
    padding: 16px 24px;
    border-top: 1px solid #e4e7ed;
    display: flex;
    justify-content: flex-end;
    gap: 12px;
  }

  .error-tip {
    padding: 12px;
    background: #fef0f0;
    color: #e74c3c;
    border-radius: 8px;
    margin-bottom: 16px;
    font-size: 14px;
  }

  .empty-state {
    text-align: center;
    padding: 48px 0;
    color: #6c757d;
  }

  .empty-state p {
    margin: 0 0 8px 0;
    font-size: 16px;
  }

  .empty-desc {
    font-size: 14px !important;
    color: #adb5bd !important;
  }

  .variable-fields-config, .variable-fields-public, .variable-fields-items {
    margin-bottom: 24px;
  }

  h4 {
    margin: 0 0 12px 0;
    color: #495057;
    font-size: 15px;
  }

  .variable-fields-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    margin-bottom: 8px;
  }

  .checkbox-label {
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    font-size: 14px;
    color: #6c757d;
  }

  .form-row {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
  }

  .form-group {
    flex: 1;
    min-width: 120px;
  }

  .form-group label {
    display: block;
    margin-bottom: 4px;
    font-size: 13px;
    color: #495057;
    font-weight: 500;
  }

  .form-group input, .form-group select {
    width: 100%;
    padding: 8px;
    border: 1px solid #ced4da;
    border-radius: 6px;
    font-size: 14px;
    color: #495057;
  }

  .form-group input:disabled, .form-group select:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  /* 位置信息分组样式 */
  .form-group-group {
    flex: 1 1 100%;
    min-width: 100%;
  }

  .sub-field-row {
    gap: 12px;
    margin-top: 8px;
  }

  .sub-form-group {
    flex: 1;
    min-width: 120px; /* 加宽子表单组，适配厂家信息 */
  }

  /* 地址类型分组样式 */
  .address-type-group {
    min-width: 180px;
  }

  /* 地址字段样式 + 禁用样式 */
  .address-field {
    width: 100%;
    padding: 8px;
    border: 1px solid #ced4da;
    border-radius: 6px;
    font-size: 14px;
    color: #495057;
  }
  .address-field-disabled {
    background-color: #f5f7fa;
    border-color: #e4e7ed;
    color: #adb5bd;
    cursor: not-allowed;
  }

  /* 厂家字段样式：与地址字段一致 */
  .factory-field {
    width: 100%;
    padding: 8px;
    border: 1px solid #ced4da;
    border-radius: 6px;
    font-size: 14px;
    color: #495057;
  }

  .variations-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    font-size: 14px;
  }

  .table-header .row {
    background-color: #f5f7fa;
    font-weight: 500;
  }

  .row {
    display: flex;
    width: 100%;
    border-bottom: 1px solid #e4e7ed;
  }

  .cell {
    padding: 12px;
    flex: 1;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .cell:first-child {
    flex: 0 0 220px;
    color: #495057;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .btn-quick-fill {
    padding: 4px 8px;
    font-size: 12px;
    background: #f0f2f5;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    color: #6c757d;
  }

  .btn-quick-fill.mt-2 {
    margin-top: 8px;
  }

  .btn-quick-fill:disabled {
    background: #eee;
    cursor: not-allowed;
  }

  .btn-primary, .btn-secondary {
    padding: 8px 16px;
    border: none;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
  }

  .btn-primary {
    background: linear-gradient(135deg, #3498db, #2980b9);
    color: white;
  }

  .btn-primary:disabled {
    background: #8cc5ff;
    cursor: not-allowed;
    opacity: 0.6;
  }

  .btn-secondary {
    background: linear-gradient(135deg, #95a5a6, #7f8c8d);
    color: white;
  }

  .btn-secondary:disabled {
    background: #b0b7b8;
    cursor: not-allowed;
    opacity: 0.6;
  }

  /* 适配小屏幕，横向滚动 */
  @media (max-width: 1200px) {
    .variations-table {
      overflow-x: auto;
      display: block;
    }
    .table-header, .table-body {
      width: 100%;
      min-width: 1000px;
    }
  }
</style>