<script lang="ts">
  import { api, formatStockInData, validateFormData, handleApiError } from '../../../lib/api';
  import type { ApiSuccessResponse } from '../../../lib/api';
  import ImageUpload from '../utils/ImageUpload.svelte';
  import GenerateTempCodeButton from './../utils/GenerateTempCodeButton.svelte';
  import AutoInTimeSetter from './../../../lib/allutils/AutoGenerateTime.svelte';
  import DefaultAddressFetcher from './../utils/GetDefaultAddressValue.svelte';

  // ========== 新增：图片上传组件引用定义 ==========
  let commonImageUploadRef: InstanceType<typeof ImageUpload> | null = null;
  let variationImageUploadRefs: (InstanceType<typeof ImageUpload> | null)[] = [];

  // ========== 原有类型定义（不变） ==========
  interface TemplateVariableField {
    id: string;
    label: string;
    type: 'number' | 'text';
    enabled: boolean;
  }

  interface TemplateAddressValidationRule {
    types: number[];
    field: '架号' | '框号' | '包号';
    message: string;
  }

  interface TemplateAddressTypeOption {
    value: number;
    label: string;
  }

  interface TemplateBatchFormDefaults {
    start_code: string;
    end_code: string;
    类型: string;
    地址类型: number;
    楼层: number;
    入库数量: number;
    单位: string;
    架号: string;
    框号: string;
    包号: string;
    use_auto_in_time: boolean;
    入库时间: string;
    厂家货号?: string;
    [key: string]: string | number | boolean | undefined;
  }

  interface BatchStockInTemplate {
    templateVersion: string;
    variableFields: TemplateVariableField[];
    addressValidationRules: TemplateAddressValidationRule[];
    batchFormDefaults: TemplateBatchFormDefaults;
    addressTypeOptions: TemplateAddressTypeOption[];
    uiConfig: {
      maxBatchCount: number;
      formTitle: string;
      helpText: string;
    };
  }

  interface BatchVariation {
    product_code: string;
    [key: string]: string | number | undefined;
  }

  interface ProductStockInData {
    货号: string;
    厂家货号?: string;
    类型: string;
    入库数量: number;
    单位?: string;
    入库时间?: string;
    地址类型: number;
    楼层: number;
    架号: string;
    框号: string;
    包号: string;
    单价?: string;
    重量?: string;
    规格?: string;
    材质?: string;
    颜色?: string;
    形状?: string;
    风格?: string;
    厂家?: string;
    厂家地址?: string;
    电话?: string;
    用途?: string;
    备注?: string;
    图片路径?: string;
    批次?: number;
    操作人?: string;
    [key: string]: string | number | undefined;
  }

  export interface LastAddressInfo {
    架号: string;
    框号: string;
    包号: string;
  }

  // ========== 原有Props（不变） ==========
  export let productTypes: string[] = [];
  export let floors: number[] = [];
  export let loading: boolean = false;
  export let showMessage: (text: string, type?: 'info' | 'success' | 'error' | 'warning') => void = () => {};
  export let debounce: <T extends (...args: any[]) => any>(func: T, wait: number) => T = (func) => func as any;
  export let lastAddressInfo: LastAddressInfo = { 架号: '', 框号: '', 包号: '' };
  export let hasInitialized: boolean = false;
  export let fetchLastAddressInfo: (addressType: number, formType?: 'single' | 'batch') => Promise<void>;
  export let updateLoading: (status: boolean) => void;

  // ========== 原有状态变量（不变） ==========
  let template: BatchStockInTemplate | null = null;
  let batchForm: TemplateBatchFormDefaults;
  let variableFields: TemplateVariableField[] = [];
  let batchVariations: BatchVariation[] = [];
  let templateLoadError: string = '';

  // ========== 唯一批量输入框绑定值 ==========
  let batchInputValues: Record<string, string> = {};

  // ========== 修复：优化响应式同步引用数组长度逻辑 ==========
  $: if (batchVariations && variationImageUploadRefs.length !== batchVariations.length) {
    const newRefs = [...variationImageUploadRefs];
    while (newRefs.length < batchVariations.length) {
      newRefs.push(null);
    }
    variationImageUploadRefs = newRefs.slice(0, batchVariations.length);
  }

  // ========== 原有响应式过滤 ==========
  $: enabledVariableFields = variableFields.filter(field => field.enabled);
  $: batchInputAbleFields = enabledVariableFields.filter(field => field.id !== '图片路径');

  import rawTemplate from '../../../templates/batch-stock-in-template.json';
  const loadTemplateStatic = (): BatchStockInTemplate => {
    return rawTemplate as BatchStockInTemplate;
  };

  const loadTemplateDynamic = async (templateUrl: string): Promise<BatchStockInTemplate> => {
    try {
      const response = await fetch(templateUrl);
      if (!response.ok) throw new Error(`模板加载失败：${response.status} ${response.statusText}`);
      const templateData = await response.json();
      return templateData as BatchStockInTemplate;
    } catch (error) {
      const err = error instanceof Error ? error : new Error('未知错误导致模板加载失败');
      templateLoadError = err.message;
      throw err;
    }
  };

  const parseTemplate = (rawTemplate: BatchStockInTemplate): void => {
    try {
      if (!rawTemplate.templateVersion || !rawTemplate.variableFields) {
        throw new Error('模板格式非法：缺少核心配置字段');
      }

      template = rawTemplate;
      variableFields = JSON.parse(JSON.stringify(rawTemplate.variableFields));
      batchForm = JSON.parse(JSON.stringify(rawTemplate.batchFormDefaults));

      const weightFieldIndex = variableFields.findIndex(field => field.id === '重量');
      if (weightFieldIndex !== -1) {
        variableFields[weightFieldIndex].type = 'text';
      }

      if (!rawTemplate.uiConfig.maxBatchCount) {
        template.uiConfig.maxBatchCount = 100;
        showMessage('模板缺少最大批量配置，已使用默认值100', 'warning');
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error('模板解析失败');
      templateLoadError = err.message;
      showMessage(err.message, 'error');
    }
  };

  const initTemplate = async (): Promise<void> => {
    try {
      const loadedTemplate = loadTemplateStatic();
      parseTemplate(loadedTemplate);
      showMessage('模板加载并解析成功', 'success');
    } catch (error) {
      const err = error instanceof Error ? error : new Error('模板初始化失败');
      showMessage(err.message, 'error');
    }
  };

  import { onMount } from 'svelte';
  onMount(async () => {
    await initTemplate();
  });

  // ========== 商品编号生成响应式（移除公共值赋值，仅初始化货号） ==========
  $: if (template && batchForm.start_code) {
    const codes = generateBatchCodes(batchForm.start_code, batchForm.end_code);
    const existingVariationsMap = new Map<string, BatchVariation>(
      batchVariations.map(variation => [variation.product_code, { ...variation }])
    );

    batchVariations = codes.map(code => {
      const existingVariation = existingVariationsMap.get(code);
      if (existingVariation) return existingVariation;
      // 仅初始化商品编码，差异化字段留空，统一由批量输入框赋值
      return { product_code: code };
    });
    // 初始化批量输入框
    batchInputAbleFields.forEach(field => {
      if (!batchInputValues[field.id]) batchInputValues[field.id] = '';
    });
  }

  // ========== 原有业务逻辑（不变） ==========
  function handleTempCodeGenerated(code: string) {
    if (!batchForm) return;
    batchForm.start_code = code;
    batchForm.end_code = '';
    showMessage(`已生成临时货号：${code}`, 'info');
  }

  function handleBatchImageChange(path: string): void {
    if (!batchForm) return;
    batchForm.图片路径 = path;
  }

  function handleVariationImageChange(variation: BatchVariation, path: string): void {
    variation.图片路径 = path;
  }

  let previousBatch地址类型: number = batchForm?.地址类型 || 5;
  $: if (template && batchForm && batchForm.地址类型 !== previousBatch地址类型) {
    const clearAddressField = (prevTypes: number[], currTypes: number[], field: keyof LastAddressInfo) => {
      if (prevTypes.includes(previousBatch地址类型) && !currTypes.includes(batchForm.地址类型)) {
        batchForm[field] = '';
      }
    };

    template.addressValidationRules.forEach(rule => {
      if (rule.field === '架号') clearAddressField([1, 3, 5], [1, 3, 5], '架号');
      if (rule.field === '框号') clearAddressField([2, 3, 4, 5], [2, 3, 4, 5], '框号');
      if (rule.field === '包号') clearAddressField([4, 5, 6], [4, 5, 6], '包号');
    });

    previousBatch地址类型 = batchForm.地址类型;
    fetchLastAddressInfo(batchForm.地址类型, 'batch');
  }

  function generateBatchCodes(start: string, end: string): string[] {
    if (!start) return [];
    if (!end || end.trim() === '') return [start];

    const startNumMatch = start.match(/\d+/);
    const endNumMatch = end.match(/\d+/);
    if (!startNumMatch || !endNumMatch) return [start];

    const startNum = parseInt(startNumMatch[0]);
    const endNum = parseInt(endNumMatch[0]);
    const prefix = start.replace(/\d+$/, '');

    if (isNaN(startNum) || isNaN(endNum) || startNum > endNum) return [start];

    const numLength = startNumMatch[0].length;
    return Array.from({ length: endNum - startNum + 1 }, (_, i) =>
      prefix + (startNum + i).toString().padStart(numLength, '0')
    );
  }

  // ========== 唯一合并方法：单值填充/多值赋值 ==========
  function batchFillOrAssign(fieldId: string) {
    if (loading || batchVariations.length === 0) return;
    const field = enabledVariableFields.find(f => f.id === fieldId);
    if (!field) return;

    const inputText = batchInputValues[fieldId]?.trim() || '';
    if (!inputText) {
      showMessage(`请为【${field.label}】输入值（单个值填充所有/多个值空格分隔按序赋值）`, 'warning');
      return;
    }

    const valueArray = inputText.split(/\s+/);
    batchVariations = batchVariations.map((variation, index) => {
      let assignValue: string | number = '';
      // 单值填充所有，多值按序赋值
      assignValue = valueArray.length === 1 ? valueArray[0] : (valueArray[index] || '');

      // 数字类型转换
      if (assignValue && field.type === 'number' && field.id !== '重量') {
        const numValue = parseFloat(assignValue as string);
        assignValue = isNaN(numValue) ? '' : numValue;
      }
      return { ...variation, [fieldId]: assignValue };
    });

    const operateType = valueArray.length === 1 ? '批量填充' : '批量赋值';
    const handleCount = valueArray.length === 1 ? batchVariations.length : Math.min(valueArray.length, batchVariations.length);
    showMessage(`【${field.label}】${operateType}完成！共处理${handleCount}个商品`, 'success');
    batchInputValues[fieldId] = '';
  }

  function getProductCountText(): string {
    if (!template || !batchForm?.start_code) return '请填写起始编号';
    const count = generateBatchCodes(batchForm.start_code, batchForm.end_code).length;
    return count === 1 ? '1 个商品（单号入库）' : `${count} 个商品（连号入库）`;
  }

  function validateBatchForm(): boolean {
    try {
      if (!template || !batchForm) throw new Error('模板未初始化，无法验证表单');
      if (!batchForm.start_code) throw new Error('请填写起始编号');

      const codes = generateBatchCodes(batchForm.start_code, batchForm.end_code);
      const maxBatchCount = template.uiConfig.maxBatchCount;
      if (codes.length === 0) throw new Error('起始编号不能大于结束编号');
      if (codes.length > maxBatchCount) throw new Error(`单次连号入库不能超过${maxBatchCount}个商品`);

      const requiredFields = {
        类型: { label: '类型', required: true, type: 'string' },
        楼层: { label: '楼层', required: true, type: 'string' }
      };
      validateFormData(batchForm, requiredFields);

      const nonVariableRequiredFields = ['入库数量'];
      for (const field of nonVariableRequiredFields) {
        const fieldConfig = variableFields.find(f => f.id === field);
        if ((!fieldConfig || !fieldConfig.enabled) && !batchForm[field]) {
          throw new Error(`请填写${fieldConfig?.label || field}`);
        }
      }

      for (const validation of template.addressValidationRules) {
        if (validation.types.includes(batchForm.地址类型) && !batchForm[validation.field]) {
          throw new Error(validation.message);
        }
      }

      if (!batchForm.use_auto_in_time && !batchForm.入库时间) {
        throw new Error('请选择入库时间');
      }
      return true;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      showMessage(err.message, 'error');
      return false;
    }
  }

  function prepareProductData(formData: TemplateBatchFormDefaults, productCode: string): ProductStockInData {
    const parseNumber = (value: any): number | undefined => {
      const num = parseFloat(value);
      return isNaN(num) ? undefined : num;
    };

    const data: ProductStockInData = {
      货号: productCode,
      厂家货号: formData.厂家货号 || undefined,
      类型: formData.类型,
      入库数量: parseNumber(formData.入库数量) || 0,
      单位: formData.单位 || undefined,
      地址类型: formData.地址类型,
      楼层: formData.楼层,
      架号: formData.架号,
      框号: formData.框号,
      包号: formData.包号,
      单价: formData.单价 || undefined,
      重量: formData.重量 || undefined,
      规格: formData.规格 || undefined,
      材质: formData.材质 || undefined,
      颜色: formData.颜色 || undefined,
      形状: formData.形状 || undefined,
      风格: formData.风格 || undefined,
      厂家: formData.厂家 || undefined,
      厂家地址: formData.厂家地址 || undefined,
      电话: formData.电话 || undefined,
      用途: formData.用途 || undefined,
      备注: formData.备注 || undefined,
      图片路径: formData.图片路径 || undefined,
      批次: formData.批次 ? parseNumber(formData.批次) : undefined,
      操作人: formData.操作人 || undefined
    };

    if (!formData.use_auto_in_time && formData.入库时间) {
      data.入库时间 = formData.入库时间;
    }

    Object.keys(data).forEach(key => {
      const value = data[key as keyof ProductStockInData];
      if (value === undefined || value === '' || value === null) {
        delete data[key as keyof ProductStockInData];
      }
    });
    return data;
  }

  // ========== 批量入库逻辑（不变） ==========
  async function handleBatchStockIn(): Promise<void> {
      if (!validateBatchForm()) return;
      updateLoading(true);
      try {
        if (!template || !batchForm) throw new Error('模板未初始化，无法执行入库操作');
        const codes = generateBatchCodes(batchForm.start_code, batchForm.end_code);
        if (codes.length === 0) {
          showMessage('❌ 未生成有效商品编号，请检查起始/结束编号', 'error');
          updateLoading(false);
          return;
        }

        const stockInItems = codes.map((code, index) => {
          const variation = batchVariations[index] || {};
          const productData = prepareProductData(batchForm, code);
          enabledVariableFields.forEach(field => {
            if (variation[field.id] !== undefined && variation[field.id] !== '') {
              productData[field.id] = field.id === '重量'
                ? variation[field.id] as string
                : field.type === 'number' ? parseFloat(variation[field.id]!.toString()) : variation[field.id];
            }
          });
          return productData;
        });

        if (stockInItems.length === 0) {
          showMessage('❌ 未生成有效入库数据，请检查表单填写', 'error');
          updateLoading(false);
          return;
        }

        const response = await api.batchStockIn({ stock_in_items: stockInItems }) as ApiSuccessResponse<{
          duplicate_details?: string[];
        }>;

        if (response.status === 'success') {
          let mainMsg = response.message || '批量入库完成！成功: 0 个，重复跳过: 0 个，失败: 0 个';
          const duplicate_details = response.data?.duplicate_details || [];
          if (duplicate_details.length > 0) {
            const skipMsg = duplicate_details.slice(0, 5).join('; ');
            showMessage(`重复跳过详情: ${skipMsg}${duplicate_details.length > 5 ? '...' : ''}`, 'info');
          }
          showMessage(mainMsg, mainMsg.includes('成功: 0 个') ? 'warning' : 'success');
          resetBatchForm();
        } else {
          showMessage(response.message || '批量入库失败', 'error');
        }
      } catch (error) {
        console.error('批量入库错误:', error);
        const errMsg = handleApiError(error, '批量入库请求失败');
        showMessage(errMsg, 'error');
      } finally {
        updateLoading(false);
      }
  }

  function resetBatchForm(): void {
    if (!template) return;
    batchForm = JSON.parse(JSON.stringify(template.batchFormDefaults));
    batchVariations = [];
    variableFields = JSON.parse(JSON.stringify(template.variableFields));
    batchInputValues = {};
    const weightFieldIndex = variableFields.findIndex(field => field.id === '重量');
    if (weightFieldIndex !== -1) variableFields[weightFieldIndex].type = 'text';
    commonImageUploadRef = null;
    variationImageUploadRefs = [];
  }

  function getBatchButtonText(): string {
    if (!batchForm) return '入库';
    const count = batchForm.start_code ? generateBatchCodes(batchForm.start_code, batchForm.end_code).length : 0;
    return loading ? '入库中...' : (count === 1 ? '单号入库' : `批量入库 (${count}个)`);
  }

  // ========== 图片批量上传（不变） ==========
  async function handleBatchConfirmUpload() {
    if (loading) {
      showMessage('当前正在执行入库操作，暂无法上传图片', 'warning');
      return;
    }
    let successCount = 0, failCount = 0;
    const failMessages: string[] = [];

    if (commonImageUploadRef) {
      try { await commonImageUploadRef.confirmUpload(); successCount++; }
      catch (e) { failCount++; failMessages.push(`公共图片：${(e as Error).message}`); }
    }

    for (let i = 0; i < variationImageUploadRefs.length; i++) {
      const ref = variationImageUploadRefs[i];
      const code = batchVariations[i]?.product_code || `商品${i+1}`;
      if (ref) {
        try { await ref.confirmUpload(); successCount++; }
        catch (e) { failCount++; failMessages.push(`${code}：${(e as Error).message}`); }
      }
    }

    if (successCount > 0 && failCount === 0) showMessage(`✅ 所有图片上传成功！共${successCount}张`, 'success');
    else if (successCount > 0 && failCount > 0) showMessage(`⚠️ 成功${successCount}张，失败${failCount}张：${failMessages.slice(0,5).join('; ')}`, 'warning');
    else if (failCount > 0) showMessage(`❌ 上传失败：${failMessages.slice(0,5).join('; ')}`, 'error');
    else showMessage('ℹ️ 暂无待上传图片', 'info');
  }
</script>

{#if templateLoadError}
  <div class="template-error">
    <p style="color: red; font-weight: bold;">{templateLoadError}</p>
  </div>
{:else if !template}
  <div class="template-loading"><p>模板加载中...</p></div>
{:else}
  <div class="compact-form">
    <h2>{template.uiConfig.formTitle}</h2>
    <p class="help-text">{template.uiConfig.helpText}</p>

    <form on:submit|preventDefault={handleBatchStockIn}>
      <!-- 基础信息行 -->
      <div class="form-section">
        <div class="form-row compact-row">
          <div class="form-group">
            <label for="start_code">起始编号 *</label>
            <div class="input-with-button">
              <input id="start_code" type="text" bind:value={batchForm.start_code} placeholder="如：PROD001" required disabled={loading} />
              <GenerateTempCodeButton disabled={loading} prefix="TEMP-" on:generate={e => handleTempCodeGenerated(e.detail)} />
            </div>
          </div>
          <div class="form-group">
            <label for="end_code">结束编号</label>
            <input id="end_code" type="text" bind:value={batchForm.end_code} placeholder="如：PROD010" disabled={loading} />
          </div>
          <div class="form-group">
            <label for="batch_类型">类型 *</label>
            <select id="batch_类型" bind:value={batchForm.类型} required disabled={loading}>
              <option value="">请选择类型</option>
              {#each productTypes as type}<option value={type}>{type}</option>{/each}
            </select>
          </div>
          <div class="form-group">
            <label for="batch_操作人">操作人</label>
            <input id="batch_操作人" type="text" bind:value={batchForm.操作人} placeholder="请输入操作人" disabled={loading} />
          </div>
          <div class="form-group">
            <label for="batch_批次">批次</label>
            <input id="batch_批次" type="number" bind:value={batchForm.批次} placeholder="批次号" min="1" disabled={loading} />
          </div>
        </div>
        <div class="form-group"><span class="help-text">{getProductCountText()}</span></div>
      </div>

      <!-- 地址与数量行 -->
      <div class="form-section">
        <div class="form-row compact-row">
          <div class="form-group">
            <label for="batch_地址类型">地址类型 *</label>
            <select id="batch_地址类型" bind:value={batchForm.地址类型} disabled={loading}>
              {#each template.addressTypeOptions as option}<option value={option.value}>{option.label}</option>{/each}
            </select>
          </div>
          <div class="form-group">
            <label for="batch_楼层">楼层 *</label>
            <select id="batch_楼层" bind:value={batchForm.楼层} required disabled={loading}>
              <option value="" disabled>请选择楼层</option>
              {#each floors as floor}<option value={floor}>{floor}楼</option>{/each}
            </select>
          </div>

          {#if !variableFields.find(f => f.id === '入库数量')?.enabled || !variableFields.find(f => f.id === '单位')?.enabled}
            <div class="form-group quantity-unit-group">
              <label>数量 & 单位 {!variableFields.find(f => f.id === '入库数量')?.enabled ? '*' : ''}</label>
              <div class="quantity-unit-inputs">
                {#if !variableFields.find(f => f.id === '入库数量')?.enabled}
                  <input id="batch_入库数量" type="number" bind:value={batchForm.入库数量} placeholder="数量" min="1" step="1" required disabled={loading} class="quantity-input" />
                {/if}
                {#if !variableFields.find(f => f.id === '单位')?.enabled}
                  <input id="batch_单位" type="text" bind:value={batchForm.单位} placeholder="单位" disabled={loading} class="unit-input" />
                {/if}
              </div>
            </div>
          {/if}

          {#each template.addressValidationRules as validation}
            {#if validation.types.includes(batchForm.地址类型)}
              <div class="form-group">
                <label for="batch_{validation.field}">{validation.field} *</label>
                <input id="batch_{validation.field}" type="text" bind:value={batchForm[validation.field]} placeholder={`请输入${validation.field}`} required disabled={loading} />
              </div>
            {/if}
          {/each}
        </div>
        <DefaultAddressFetcher {loading} {lastAddressInfo} {showMessage} addressType={batchForm.地址类型} bind:batchForm on:fetchDefaultAddress={fetchLastAddressInfo} />
      </div>

      <!-- 基础非差异化字段 -->
      <div class="form-section">
        <div class="form-row compact-row">
          {#each variableFields as field}
            {#if !field.enabled && field.id !== '入库数量' && field.id !== '图片路径' && field.id !== '单位'}
              <div class="form-group">
                <label for="batch_{field.id}">{field.label}</label>
                {#if field.id === '重量'}
                  <input id="batch_{field.id}" type="text" bind:value={batchForm[field.id]} placeholder={`请输入${field.label}（支持字符串）`} disabled={loading} />
                {:else if field.type === 'number'}
                  <input id="batch_{field.id}" type="number" step="0.01" bind:value={batchForm[field.id]} placeholder={`请输入${field.label}`} disabled={loading} />
                {:else}
                  <input id="batch_{field.id}" type="text" bind:value={batchForm[field.id]} placeholder={`请输入${field.label}`} disabled={loading} />
                {/if}
              </div>
            {/if}
          {/each}
          <div class="form-group">
            <label for="batch_厂家货号">厂家货号</label>
            <input id="batch_厂家货号" type="text" bind:value={batchForm.厂家货号} placeholder="请输入厂家货号" disabled={loading} />
          </div>

          {#if !variableFields.find(f => f.id === '图片路径')?.enabled}
            <div class="form-group">
              <label>公共图片</label>
              <ImageUpload bind:this={commonImageUploadRef} bind:value={batchForm.图片路径} productCode={batchForm.start_code} on:change={handleBatchImageChange} disabled={loading} />
            </div>
          {/if}
        </div>
      </div>

      <!-- 差异化字段配置 -->
      <div class="form-section">
        <h3>差异化字段配置</h3>
        <p class="help-text">选择需要单独设置的字段，通过下方批量输入框统一赋值</p>
        <div class="variable-fields-grid">
          {#each variableFields as field}
            <label class="checkbox-label compact">
              <input type="checkbox" bind:checked={field.enabled} disabled={loading} />
              <span>{field.label}</span>
            </label>
          {/each}
        </div>
      </div>

      <!-- 商品差异编辑：仅保留【唯一批量输入框】 -->
      {#if batchVariations.length > 0 && enabledVariableFields.length > 0 && batchForm.end_code}
        <div class="form-section">
          <h3>商品差异信息编辑</h3>
          <p class="help-text">单个值=批量填充所有商品，空格分隔多值=按序赋值</p>

          <!-- 唯一批量输入区域 -->
          {#if batchInputAbleFields.length > 0}
            <div class="form-section batch-input-section">
              <h4>批量填值（唯一入口）</h4>
              <div class="form-row compact-row">
                {#each batchInputAbleFields as field}
                  <div class="form-group" style="min-width: 220px;">
                    <label for="batch-input-{field.id}">{field.label}</label>
                    <div class="input-with-button">
                      <input id="batch-input-{field.id}" type="text" bind:value={batchInputValues[field.id]}
                        placeholder="例：5（全填）| 1 2 3（按序）" disabled={loading} />
                      <button type="button" class="btn-quick-fill" on:click={() => batchFillOrAssign(field.id)} disabled={loading}>
                        批量填值
                      </button>
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          {/if}

          <!-- 商品编辑表格 -->
          <div class="batch-variations-table">
            <div class="table-header">
              <div class="row">
                <div class="cell product-code">商品编号</div>
                {#each enabledVariableFields as field}
                  <div class="cell variable-field">
                    <span>{field.label}</span>
                    {#if field.id === '图片路径'}
                      <button type="button" class="btn-upload-confirm" on:click={handleBatchConfirmUpload} disabled={loading}>
                        确认上传
                      </button>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
            <div class="table-body">
              {#each batchVariations as variation, index (variation.product_code)}
                <div class="row">
                  <div class="cell product-code"><strong>{variation.product_code}</strong></div>
                  {#each enabledVariableFields as field}
                    <div class="cell variable-field">
                      {#if field.id === '图片路径'}
                        <ImageUpload bind:this={variationImageUploadRefs[index]} bind:value={variation[field.id]}
                          productCode={variation.product_code} on:change={(path) => handleVariationImageChange(variation, path)} disabled={loading} />
                      {:else if field.id === '重量'}
                        <input type="text" bind:value={variation[field.id]} placeholder="请输入" disabled={loading} />
                      {:else if field.type === 'number'}
                        <input type="number" step="0.01" bind:value={variation[field.id]} placeholder="请输入" disabled={loading} />
                      {:else}
                        <input type="text" bind:value={variation[field.id]} placeholder="请输入" disabled={loading} />
                      {/if}
                    </div>
                  {/each}
                </div>
              {/each}
            </div>
          </div>
        </div>
      {/if}

      <AutoInTimeSetter {loading} bind:use_auto_in_time={batchForm.use_auto_in_time} bind:inTime={batchForm.入库时间} />
      <div style="margin-top: 16px;">
        <button type="submit" class="btn-primary" disabled={loading}>{getBatchButtonText()}</button>
      </div>
    </form>
  </div>
{/if}

<style>
  /* 原有样式保留，新增批量输入区样式 */
  .input-with-button { display: flex; align-items: center; gap: 8px; width: 100%; }
  .input-with-button input { flex: 1; }
  .quantity-unit-group { flex: 1; min-width: 180px; }
  .quantity-unit-inputs { display: flex; gap: 8px; width: 100%; }
  .quantity-input { flex: 2; min-width: 80px; }
  .unit-input { flex: 1; min-width: 60px; }
  .compact-form { padding: 16px; max-width: 1200px; margin: 0 auto; }
  .form-section { margin: 24px 0; padding: 16px; border: 1px solid #eee; border-radius: 8px; }
  .batch-input-section { background: #f8f9fa; border-color: #e9ecef; }
  .form-row.compact-row { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
  .form-group { flex: 1; min-width: 120px; }
  label { display: block; margin-bottom: 4px; font-weight: 500; }
  input, select { width: 100%; padding: 8px; border: 1px solid #ccc; border-radius: 4px; font-size: 14px; }
  .btn-primary { padding: 10px 24px; background-color: #1890ff; color: white; border: none; border-radius: 4px; cursor: pointer; }
  .btn-primary:disabled { background-color: #8cc5ff; cursor: not-allowed; }
  .template-loading, .template-error { padding: 24px; text-align: center; }
  .btn-quick-fill { padding: 4px 8px; background: #f0f0f0; border: 1px solid #ccc; border-radius: 4px; cursor: pointer; font-size: 12px; }
  .btn-quick-fill:hover { background: #e9e9e9; }
  .btn-upload-confirm { padding: 1px 4px; font-size: 10px; background: #4CAF50; color: #fff; border: 1px solid #45a049; border-radius: 2px; cursor: pointer; }
  .variable-field { display: flex; align-items: center; gap: 4px; }
  .batch-variations-table { border: 1px solid #eee; border-radius: 8px; overflow: hidden; }
  .batch-variations-table .row { display: flex; align-items: center; }
  .batch-variations-table .cell { padding: 12px; border-right: 1px solid #eee; flex: 1; }
  .batch-variations-table .cell:last-child { border-right: none; }
  .batch-variations-table .product-code { flex: 0 0 120px; font-weight: 500; }
  .batch-variations-table .table-header { background: #f8f9fa; font-weight: 500; }
  .batch-variations-table .table-body .row:hover { background: #fafafa; }
</style>