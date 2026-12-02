<template>
  <div class="purchase-form">
    <!-- F-643 (#28): период закрыт — предупреждение при редактировании завершённой закупки -->
    <div v-if="periodClosedWarn" class="alert alert-warning mb-4" role="alert">
      <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
      </svg>
      <span class="text-sm">Период закрыт (архив) — сохранить завершённую закупку этой датой в закрытый период нельзя. Измените дату или переоткройте период.</span>
    </div>
    <!-- Generic Form -->
    <GenericForm
      ref="genericFormRef"
      :config="formConfig"
      :initial-data="initialData"
      :on-submit="onSaved"
      :on-cancel="handleCancel"
      :validate-on-change="true"
      :reset-on-submit="false"
      @field-change="onFieldChange"
    >
      <!-- Custom instruction photos field -->
      <template #field-instruction_photos="{ field, disabled }">
        <div class=" rounded-lg">
          <div class="">
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
              <div>
                <h2 class="text-lg font-semibold">{{ field.label }}</h2>
                <p v-if="field.help" class="text-sm text-muted">{{ field.help }}</p>
              </div>
              <input
                type="file"
                ref="instructionPhotosInput"
                multiple
                accept="image/*"
                class="file-input file-input-bordered file-input-sm w-full sm:w-auto"
                @change="onInstructionPhotosChange"
                :disabled="disabled"
              />
            </div>

            <!-- Existing photos -->
            <div v-if="existingInstructionPhotos.length > 0" class="mb-4">
              <h4 class="text-sm font-medium text-muted mb-2">Существующие фотоинструкции:</h4>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div v-for="photo in existingInstructionPhotos" :key="photo.id" class="relative">
                  <img
                    :src="photo.url"
                    :alt="`Фотоинструкция ${photo.id}`"
                    class="w-full h-24 object-cover rounded-lg border"
                  />
                  <div class="absolute top-1 left-1">
                    <span class="badge badge-xs badge-info">Существующее</span>
                  </div>
                  <!-- F-1150: отметить к удалению (удаляется при «Сохранить») -->
                  <button
                    type="button"
                    class="absolute -top-2 -right-2 btn btn-error btn-xs btn-circle"
                    aria-label="Удалить фото"
                    title="Удалить фото"
                    data-testid="existing-photo-remove"
                    @click="markExistingPhotoForRemoval(photo, $event)"
                    :disabled="disabled"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div v-if="removedInstructionPhotos.length > 0" class="mb-4 text-sm text-warning flex flex-wrap items-center gap-2"
                 data-testid="photos-pending-removal">
              <span>Будет удалено при сохранении: {{ removedInstructionPhotos.length }}</span>
              <button type="button" class="btn btn-ghost btn-xs" @click="undoPhotoRemoval('instructions')" :disabled="disabled">Вернуть</button>
            </div>

            <!-- New photo previews -->
            <div v-if="instructionPhotos.length > 0" class="mb-4">
              <h4 class="text-sm font-medium text-muted mb-2">Новые фотоинструкции:</h4>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div v-for="(photo, index) in instructionPhotos" :key="index" class="relative">
                  <img
                    :src="getPhotoPreview(photo)"
                    :alt="`Фотоинструкция ${index + 1}`"
                    class="w-full h-24 object-cover rounded-lg border"
                  />
                  <button
                    type="button"
                    class="absolute -top-2 -right-2 btn btn-error btn-xs btn-circle"
                    aria-label="Удалить фото"
                    title="Удалить фото"
                    @click="removeInstructionPhoto(index)"
                    :disabled="disabled"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div v-if="existingInstructionPhotos.length === 0 && instructionPhotos.length === 0" class="text-center py-8 text-subtle">
              <svg class="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
              </svg>
              <p>Фотоинструкции не загружены</p>
            </div>
          </div>
        </div>
      </template>

      <!-- Custom report photos field -->
      <template #field-report_photos="{ field, disabled }">
        <div class=" rounded-lg">
          <div class="">
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
              <div>
                <h2 class="text-lg font-semibold">{{ field.label }}</h2>
                <p v-if="field.help" class="text-sm text-muted">{{ field.help }}</p>
                <div class="alert alert-info mt-2">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  <span class="text-sm">Фото-отчёт необязателен, но желателен как доказательство закупки — можно догрузить и после завершения</span>
                </div>
              </div>
              <input
                type="file"
                ref="reportPhotosInput"
                multiple
                accept="image/*"
                class="file-input file-input-bordered file-input-sm w-full sm:w-auto"
                @change="onReportPhotosChange"
                :disabled="disabled"
              />
            </div>

            <!-- Existing photos -->
            <div v-if="existingReportPhotos.length > 0" class="mb-4">
              <h4 class="text-sm font-medium text-muted mb-2">Существующие фотоотчеты:</h4>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div v-for="photo in existingReportPhotos" :key="photo.id" class="relative">
                  <img
                    :src="photo.url"
                    :alt="`Фотоотчет ${photo.id}`"
                    class="w-full h-24 object-cover rounded-lg border"
                  />
                  <div class="absolute top-1 left-1">
                    <span class="badge badge-xs badge-success">Существующий</span>
                  </div>
                  <!-- F-1150: отметить к удалению (удаляется при «Сохранить») -->
                  <button
                    type="button"
                    class="absolute -top-2 -right-2 btn btn-error btn-xs btn-circle"
                    aria-label="Удалить фото"
                    title="Удалить фото"
                    data-testid="existing-photo-remove"
                    @click="markExistingPhotoForRemoval(photo, $event)"
                    :disabled="disabled"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div v-if="removedReportPhotos.length > 0" class="mb-4 text-sm text-warning flex flex-wrap items-center gap-2"
                 data-testid="photos-pending-removal">
              <span>Будет удалено при сохранении: {{ removedReportPhotos.length }}</span>
              <button type="button" class="btn btn-ghost btn-xs" @click="undoPhotoRemoval('report')" :disabled="disabled">Вернуть</button>
            </div>

            <!-- New photo previews -->
            <div v-if="reportPhotos.length > 0" class="mb-4">
              <h4 class="text-sm font-medium text-muted mb-2">Новые фотоотчеты:</h4>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div v-for="(photo, index) in reportPhotos" :key="index" class="relative">
                  <img
                    :src="getPhotoPreview(photo)"
                    :alt="`Фотоотчет ${index + 1}`"
                    class="w-full h-24 object-cover rounded-lg border"
                  />
                  <button
                    type="button"
                    class="absolute top-2 right-2 btn btn-error btn-xs btn-circle"
                    aria-label="Удалить фото"
                    title="Удалить фото"
                    @click="removeReportPhoto(index)"
                    :disabled="disabled"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div v-if="existingReportPhotos.length === 0 && reportPhotos.length === 0" class="text-center py-8 text-subtle">
              <svg class="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
              </svg>
              <p>Фотоотчеты не загружены</p>
            </div>
          </div>
        </div>
      </template>

      <!-- Custom items field -->
      <template #field-items="{ field, error, disabled }">
        <div class=" ">
          <div class="">
            <div class="mb-4">
              <h2 class="text-lg font-semibold">{{ field.label }}</h2>
            </div>

            <!-- F-1142: НДС — помощник ввода (в БД хранится цена с НДС, ставка не хранится) -->
            <div class="flex flex-wrap items-center gap-x-6 gap-y-2 mb-3" data-testid="vat-controls">
              <!-- F-1143: позиции по фото документа (предпросмотр → подтверждение → подстановка в эту форму) -->
              <!-- ревью-33 M6: как «Добавить позицию» — не в выполненную закупку и не во время сохранения -->
              <!-- F-1152: выключено владельцем 02.12 (FEATURES.recognizePhoto) -->
              <button v-if="FEATURES.recognizePhoto && canAddItems" type="button" class="btn btn-sm btn-outline" data-testid="fill-by-photo"
                      :disabled="disabled || saving" @click="recognizeOpen = true">
                Заполнить по фото
              </button>
              <!-- ревью-32: select не внутри DaisyUI .label — иначе наследует цвет 60 % (контраст ниже AA) -->
              <div class="flex items-center gap-2">
                <label for="purchase-vat-rate" class="text-sm">НДС</label>
                <select id="purchase-vat-rate" v-model.number="vatRate" class="select select-bordered select-sm"
                        data-testid="vat-rate" @change="onVatRateChange">
                  <option v-for="r in VAT_RATES" :key="r" :value="r">{{ r === 0 ? 'без НДС' : `${r} %` }}</option>
                </select>
              </div>
              <label v-if="vatRate > 0" class="label cursor-pointer gap-2 p-0 touch-target">
                <input v-model="vatNetMode" type="checkbox" class="checkbox checkbox-sm" data-testid="vat-net-mode"
                       @change="onVatNetModeChange" />
                <span class="label-text">Цены без НДС (НДС добавить)</span>
              </label>
            </div>

            <!-- Desktop table view -->
            <div class="hidden md:block overflow-auto">
              <table class="table w-full">
                <thead>
                <tr>
                  <th style="min-width: 240px">Материал</th>
                  <th style="min-width: 120px">Ед.</th>
                  <th style="min-width: 120px">Количество</th>
                  <th v-if="netShown" style="min-width: 120px">Цена без НДС</th>
                  <!-- ревью-32 р2: с галочкой колонка «Цена с НДС» — от 1536 px (2xl), уже — строка под ценой без НДС -->
                  <th :class="{ 'hidden 2xl:table-cell': netShown }" style="min-width: 120px" data-testid="th-gross">{{ netShown ? 'Цена с НДС' : 'Цена' }}</th>
                  <th class="text-right" style="min-width: 120px">Сумма</th>
                  <!-- ревью-32: отдельная колонка — от 1536 px (2xl; живой замер 28.11 с боковым меню 256 px: на xl/1280 таблица
                       прокручивалась и «удалить» уходило за край); уже — НДС строкой под суммой -->
                  <th v-if="vatRate > 0" class="text-right hidden 2xl:table-cell" style="min-width: 110px">НДС {{ vatRate }} %</th>
                  <th class="text-right" style="min-width: 80px">Действия</th>
                </tr>
                </thead>
                <tbody>
                <tr v-for="(it, idx) in items" :key="it._k">
                  <td>
                    <div>
                    <MaterialSearchSelect
                      v-model="it.material"
                      :placeholder="isEdit ? '— выберите материал —' : '— выберите или введите материал —'"
                      size="sm"
                      :class="{ 'border-error': getItemFieldError(idx, 'material') }"
                      :exclude-materials="addedMaterialIds.filter(id => id !== it.material)"
                      :allow-custom="true"
                      @change="onMaterialChange(it, $event)"
                      @custom-material="onCustomMaterial(it, $event)"
                      @input="onMaterialInput(it, $event)"
                    />
                      <div v-if="getItemFieldError(idx, 'material')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'material') }}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <!-- Если материал выбран из списка - показываем единицу (disabled) -->
                      <!-- При редактировании всегда disabled -->
                      <div v-if="it.material && !it.isNewMaterial" class="text-sm text-muted p-2 bg-base-200 rounded border" :class="{ 'border-error bg-error/10': getItemFieldError(idx, 'unit') }">
                        {{ getUnitName(it.unit) || '—' }}
                      </div>
                      <!-- Если новый материал (или материал не выбран) и не редактирование - выпадающий список единиц -->
                      <select
                        v-else
                        v-model.number="it.unit"
                        class="select select-bordered select-sm w-full"
                        :class="[
                          { 'select-error': getItemFieldError(idx, 'unit') },
                        ]"
                        :disabled="!it.isNewMaterial"
                      >
                        <option :value="0">— выберите единицу —</option>
                        <option v-for="unit in units" :key="unit.id" :value="unit.id">
                          {{ unit.code }} ({{ unit.name }})
                        </option>
                      </select>
                      <input v-if="it.material && !it.isNewMaterial" type="hidden" v-model.number="it.unit" />
                      <div v-if="getItemFieldError(idx, 'unit')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'unit') }}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <DecimalInput 
                        v-model="it.quantity" 
                        step="0.001" 
                        min="0" 
                        class="input input-bordered input-sm w-full"
                        :class="{ 'input-error': getItemFieldError(idx, 'quantity') }"
                        @input="recalc(it)"
                      />
                      <div v-if="getItemFieldError(idx, 'quantity')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'quantity') }}
                      </div>
                    </div>
                  </td>
                  <td v-if="netShown">
                    <div>
                      <DecimalInput
                        v-model="it.price_net"
                        step="0.01"
                        min="0"
                        class="input input-bordered input-sm w-full"
                        :class="{ 'input-error': getItemFieldError(idx, 'price') }"
                        aria-label="Цена без НДС"
                        data-testid="price-net"
                        @input="onNetPriceInput(it)"
                      />
                      <div class="2xl:hidden text-xs text-muted mt-1" data-testid="price-gross-inline">С НДС: {{ it.price ? formatMoney(it.price) : '—' }}</div>
                      <div v-if="getItemFieldError(idx, 'price')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'price') }}
                      </div>
                    </div>
                  </td>
                  <td :class="{ 'hidden 2xl:table-cell': netShown }" data-testid="td-gross">
                    <div v-if="netShown" class="text-sm font-mono p-2 bg-base-200 rounded border" data-testid="price-gross">
                      {{ it.price ? formatMoney(it.price) : '—' }}
                    </div>
                    <div v-else>
                      <DecimalInput
                        v-model="it.price"
                        step="0.01"
                        min="0"
                        class="input input-bordered input-sm w-full"
                        :class="{ 'input-error': getItemFieldError(idx, 'price') }"
                        data-testid="price-input"
                        @input="onGrossPriceInput(it)"
                      />
                      <div v-if="getItemFieldError(idx, 'price')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'price') }}
                      </div>
                    </div>
                  </td>
                  <td class="text-right font-mono">
                    {{ formatMoney(it.total) }}
                    <div v-if="vatRate > 0" class="2xl:hidden text-xs text-muted" data-testid="line-vat-inline">НДС {{ formatMoney(lineVat(it)) }}</div>
                  </td>
                  <td v-if="vatRate > 0" class="text-right font-mono text-muted hidden 2xl:table-cell" data-testid="line-vat">{{ formatMoney(lineVat(it)) }}</td>
                  <td class="text-right">
                    <button type="button" class="btn btn-error btn-xs touch-target" aria-label="Удалить позицию" title="Удалить" @click="removeItem(idx)">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                      </svg>
                    </button>
                  </td>
                </tr>
                </tbody>
                <tfoot>
                <tr class="font-bold">
                  <!-- colspan не меняется по ширине экрана: колонку «Цена с НДС» (с 2xl) закрывает своя пустая ячейка -->
                  <td v-if="netShown" class="hidden 2xl:table-cell" data-testid="total-pad"></td>
                  <td colspan="4" class="text-right" data-testid="total-label">Итого:</td>
                  <td class="text-right font-mono">
                    {{ formatMoney(total) }}
                    <div v-if="vatRate > 0" class="2xl:hidden text-xs font-normal text-muted" data-testid="total-vat-inline">НДС {{ formatMoney(totalVat) }}</div>
                  </td>
                  <td v-if="vatRate > 0" class="text-right font-mono hidden 2xl:table-cell" data-testid="total-vat">{{ formatMoney(totalVat) }}</td>
                  <td></td>
                </tr>
                </tfoot>
              </table>
            </div>

            <!-- Mobile card view -->
            <div class="md:hidden space-y-4">
              <div v-for="(it, idx) in items" :key="it._k" class="bg-base-200 rounded-lg">
                <div class="">
                  <div class="flex justify-between items-start mb-3">
                    <h3 class="font-medium text-sm">Позиция {{ idx + 1 }}</h3>
                    <button type="button" class="btn btn-error btn-xs touch-target" aria-label="Удалить позицию" title="Удалить" @click="removeItem(idx)">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                      </svg>
                    </button>
                  </div>
                  
                  <div class="space-y-3">
                    <!-- Материал -->
                    <div>
                      <label class="label">
                        <span class="label-text text-xs">Материал</span>
                      </label>
                      <MaterialSearchSelect
                        v-model="it.material"
                        :placeholder="isEdit ? '— выберите материал —' : '— выберите или введите материал —'"
                        size="sm"
                        :class="{ 'border-error': getItemFieldError(idx, 'material') }"
                        :exclude-materials="addedMaterialIds.filter(id => id !== it.material)"
                        :allow-custom="true"
                        @change="onMaterialChange(it, $event)"
                        @custom-material="onCustomMaterial(it, $event)"
                        @input="onMaterialInput(it, $event)"
                      />
                      <div v-if="getItemFieldError(idx, 'material')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'material') }}
                      </div>
                    </div>
                    
                    <!-- Единица измерения -->
                    <div>
                      <label class="label">
                        <span class="label-text text-xs">Единица измерения</span>
                      </label>
                      <!-- Если материал выбран из списка - показываем единицу (disabled) -->
                      <!-- При редактировании всегда disabled -->
                      <div v-if="it.material && !it.isNewMaterial" class="text-sm text-muted p-2  rounded border bg-base-200" :class="{ 'border-error bg-error/10': getItemFieldError(idx, 'unit') }">
                        {{ getUnitName(it.unit) || '—' }}
                      </div>
                      <!-- Если новый материал (или материал не выбран) и не редактирование - выпадающий список единиц -->
                      <select
                        v-else
                        v-model.number="it.unit"
                        class="select select-bordered select-sm w-full"
                        :class="[
                          { 'select-error': getItemFieldError(idx, 'unit') },
                        ]"
                        :disabled="!it.isNewMaterial"
                      >
                        <option :value="0">— выберите единицу —</option>
                        <option v-for="unit in units" :key="unit.id" :value="unit.id">
                          {{ unit.code }} ({{ unit.name }})
                        </option>
                      </select>
                      <input v-if="it.material && !it.isNewMaterial" type="hidden" v-model.number="it.unit" />
                      <div v-if="getItemFieldError(idx, 'unit')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'unit') }}
                      </div>
                    </div>
                    
                    <!-- Количество -->
                    <div>
                      <label class="label">
                        <span class="label-text text-xs">Количество</span>
                      </label>
                      <DecimalInput 
                        v-model="it.quantity" 
                        step="0.001" 
                        min="0" 
                        class="input input-bordered input-sm w-full"
                        :class="{ 'input-error': getItemFieldError(idx, 'quantity') }"
                        placeholder="0.000"
                        @input="recalc(it)"
                      />
                      <div v-if="getItemFieldError(idx, 'quantity')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'quantity') }}
                      </div>
                    </div>
                    
                    <!-- Цена -->
                    <div v-if="netShown">
                      <label class="label">
                        <span class="label-text text-xs">Цена за единицу без НДС</span>
                      </label>
                      <DecimalInput
                        v-model="it.price_net"
                        step="0.01"
                        min="0"
                        class="input input-bordered input-sm w-full"
                        :class="{ 'input-error': getItemFieldError(idx, 'price') }"
                        placeholder="0.00"
                        aria-label="Цена за единицу без НДС"
                        data-testid="price-net-mobile"
                        @input="onNetPriceInput(it)"
                      />
                      <div class="text-xs text-muted mt-1">С НДС: {{ it.price ? formatMoney(it.price) : '—' }}</div>
                      <div v-if="getItemFieldError(idx, 'price')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'price') }}
                      </div>
                    </div>
                    <div v-else>
                      <label class="label">
                        <span class="label-text text-xs">Цена за единицу</span>
                      </label>
                      <DecimalInput
                        v-model="it.price"
                        step="0.01"
                        min="0"
                        class="input input-bordered input-sm w-full"
                        :class="{ 'input-error': getItemFieldError(idx, 'price') }"
                        placeholder="0.00"
                        data-testid="price-input-mobile"
                        @input="onGrossPriceInput(it)"
                      />
                      <div v-if="getItemFieldError(idx, 'price')" class="text-error text-xs mt-1">
                        {{ getItemFieldError(idx, 'price') }}
                      </div>
                    </div>

                    <!-- Сумма -->
                    <div>
                      <label class="label">
                        <span class="label-text text-xs">Сумма</span>
                      </label>
                      <div class="text-lg font-mono text-primary p-2  rounded border">
                        {{ formatMoney(it.total) }}
                      </div>
                      <div v-if="vatRate > 0" class="text-xs text-muted mt-1">в т. ч. НДС {{ vatRate }} %: {{ formatMoney(lineVat(it)) }}</div>
                    </div>
                  </div>
                </div>
              </div>
              <!-- F-1142: итог на телефоне (в таблице он в подвале) -->
              <div class="flex justify-between font-bold px-1" data-testid="mobile-total">
                <span>Итого:</span>
                <span class="font-mono">{{ formatMoney(total) }}</span>
              </div>
              <div v-if="vatRate > 0" class="flex justify-between text-sm text-muted px-1 -mt-3">
                <span>в т. ч. НДС {{ vatRate }} %:</span>
                <span class="font-mono">{{ formatMoney(totalVat) }}</span>
              </div>
            </div>

            <!-- Add item button -->
            <div class="mt-4">
              <button
                type="button"
                class="btn btn-sm btn-primary w-full"
                @click="addItem"
                :disabled="disabled || !canAddItems"
                :title="!canAddItems ? 'Позиции в выполненную закупку не добавляются — переоткройте её (статус «Новая»)' : ''"
              >
                <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path>
                </svg>
                Добавить позицию
              </button>
              <!-- F-720: подсказка про переоткрытие, когда добавление заблокировано (закупка выполнена) -->
              <p v-if="!canAddItems" class="text-xs text-warning mt-2 flex items-start gap-1">
                <svg class="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>Нельзя добавлять позиции в выполненную закупку. Чтобы добавить — переключите статус
                  на «Новая» (закупка будет переоткрыта) и сохраните, затем снова завершите.</span>
              </p>
            </div>

            <!-- Общие ошибки для позиций -->
            <div v-if="getItemsGeneralError()" class="alert alert-error mb-4">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{{ getItemsGeneralError() }}</span>
            </div>

            <div v-if="error" class="label">
              <span class="label-text-alt text-error">{{ error }}</span>
            </div>
          </div>
        </div>
      </template>
    </GenericForm>

    <RecognizePhotoModal v-model="recognizeOpen" :supplier-id="currentSupplier" :units="units"
                         :existing-material-ids="addedMaterialIds" @apply="onRecognizedApply" />

    <!-- Modal для подтверждения новых материалов -->
    <!-- F-881: @close ОБЯЗАТЕЛЕН — крестик/Escape эмитят 'close', но НЕ вызывают кнопочные
         обработчики; без него newMaterialsConfirmResolve оставался неразрешённым → сабмит висел
         вечно в «Сохранение...». cancelNewMaterials резолвит false и защищён от двойного резолва. -->
    <Modal v-model="confirmNewMaterialsModalOpen" title="Подтверждение создания новых материалов" size="lg" :closable="true" @close="cancelNewMaterials">
      <div class="space-y-4">
        <div class="alert alert-warning">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>Будут созданы следующие новые материалы:</span>
        </div>
        
        <div class="overflow-x-auto">
          <table class="table table-zebra w-full">
            <thead>
              <tr>
                <th>Название</th>
                <th>Единица измерения</th>
                <th>Количество</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(material, idx) in newMaterialsToConfirm" :key="idx">
                <td>{{ material.name }}</td>
                <td>{{ material.unit }}</td>
                <td class="font-mono">{{ material.quantity }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        
        <div class="alert alert-info">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span class="text-sm">Материалы будут созданы автоматически с артикулом вида AU-1A2B3C4D</span>
        </div>
        
        <div class="flex justify-end gap-2">
          <button class="btn btn-ghost" @click="cancelNewMaterials">Отменить</button>
          <button class="btn btn-primary" @click="confirmNewMaterials">Подтвердить и создать</button>
        </div>
      </div>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { isArchivedObject, withCurrentObject } from '@/utils/currentObjectOption'  // F-1109, F-1115
import DecimalInput from '@/components/DecimalInput.vue'  // F-1046 (B6): запятая-дробь при любом языке браузера
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { normalizeDecimalInput, parseDecimalInput } from '@/utils/numberInput'  // F-1015: запятая=дробь, пробелы=разряды (зеркало BE F-768)
import { todayLocal } from '@/utils/formatters'
import { useRouter } from 'vue-router'
import { usePurchasesStore } from '@/stores/purchases'
import { useMaterialsStore } from '@/stores/materials'
import { useUnitsStore } from '@/stores/units'
import { useObjectsStore } from '@/stores/objects'
import { useArchivePeriodsStore } from '@/stores/archivePeriods'
import { useEmployeesStore } from '@/stores/employees'
import { useSuppliersStore } from '@/stores/suppliers'
import { useUiStore } from '@/stores/ui'
import { useNotificationsStore } from '@/stores/notifications'
import { useAuthStore } from '@/stores/auth'
import { usePermissions } from '@/composables/usePermissions'
import MaterialSearchSelect from '@/components/MaterialSearchSelect.vue'
import GenericForm from '@/components/GenericForm.vue'
import Modal from '@/components/Modal.vue'
import type { Purchase, PurchaseRequest, Material, PurchasePhoto } from '@/api/types'
import type { GenericFormConfig } from '@/types/generic'
import { useErrorHandler } from '@/composables/useErrorHandler'
import { useItemsForm } from '@/composables/useItemsForm'
import type { BaseItem } from '@/composables/useItemsForm'
import api from '@/api/client'
import RecognizePhotoModal, { type AppliedRow } from '@/components/RecognizePhotoModal.vue'
import { calculateItemAmount, calculatePurchaseTotal } from '@/utils/calculations'
import { DEFAULT_VAT_RATE, VAT_RATES, grossToNetPrice, isInvalidDecimal, lineVatIncluded, netToGrossPrice, totalVatIncluded } from '@/utils/vat'  // F-1142
import { shouldWarnCompletedWithoutReport } from './completionWarning'
import { deleteMarkedPhotos } from './photoRemoval'
import { FEATURES } from '@/constants/features'
import { endpoints } from '@/api/endpoints'

// Props
const props = defineProps<{
  initial?: Purchase | null
}>()

// Emits
const emit = defineEmits<{
  saved: []
  cancel: []
}>()

const _router = useRouter()

const purchasesStore = usePurchasesStore()
const materialsStore = useMaterialsStore()
const unitsStore = useUnitsStore()
const objectsStore = useObjectsStore()
const archivePeriodsStore = useArchivePeriodsStore()
const employeesStore = useEmployeesStore()
const suppliersStore = useSuppliersStore()
const ui = useUiStore()
const notifications = useNotificationsStore()
const auth = useAuthStore()
const { handleFormError } = useErrorHandler()

const saving = ref(false)
// F-984: ref на GenericForm для программного пред-заполнения поля (автоподстановка «Ответственного»).
const genericFormRef = ref<{ setFieldValue: (k: string, v: any) => void } | null>(null)
const errors = reactive<Record<string, string>>({})

// F-509: ОДИН источник данных — prop `initial`. Маршрут `/purchases/:id/edit` больше не
// монтирует эту форму (F-505: редирект на список с ?edit=:id, модалку открывает useEditQuery),
// поэтому route.params.id здесь всегда пустой. Пока он оставался вторым источником, режим
// редактирования из модалки подставлял Number(undefined) → NaN (см. уведомление об ошибке).
// Роутом остаётся только `/purchases/create` — создание.
const isEdit = computed(() => !!props.initial)
// F-643 (#28): завершённая закупка в закрытом периоде → BE (F-619) вернёт 400. Предупреждаем заранее.
// Только status==='completed': «новая» заявка в закрытую дату журналом не пишется и BE её не блокирует.
const periodClosedWarn = computed(() =>
  (formData.value as any).status === 'completed' &&
  archivePeriodsStore.isPeriodClosed((formData.value as any).object, (formData.value as any).date)
)

// Form data for tracking status changes
const formData = ref({
  status: 'new'
})

// F-720: в ВЫПОЛНЕННУЮ закупку нельзя ДОБАВЛЯТЬ позиции (проведённый документ прихода — как в SAP/
// Odoo/1С). Кнопка «Добавить позицию» блокируется, когда редактируем уже-выполненную закупку и статус
// в форме остаётся 'completed'. Переключение статуса на «Новая» (переоткрытие) снова включает добавление.
// Правка/удаление СУЩЕСТВУЮЩИХ строк остаётся доступной — совпадает с серверным гейтом (add-only).
const canAddItems = computed(() =>
  !(isEdit.value && props.initial?.status === 'completed' && (formData.value as any).status === 'completed')
)

// F-1085 (ответ владельца 5): дату ПРОВЕДЁННОЙ закупки не меняем — сервер отвечает 400; исправление — отмена и
// новая закупка. Снятие проведения (статус → «Новая») снова открывает дату, как и на сервере.
const dateLocked = computed(() =>
  isEdit.value && props.initial?.status === 'completed' && formData.value.status === 'completed'
)

// Function to get item field error
// getItemFieldError теперь из useItemsForm composable

// Function to get general items error (like duplicate materials)
function getItemsGeneralError(): string {
  // F-857: общий текст «Добавьте хотя бы одну позицию» (validatePurchaseItems) пишется в errors.items —
  // ключ без items[N], раньше нигде не рендерился (пользователь видел лишь общий тост). Показываем его.
  if (typeof (errors as Record<string, any>).items === 'string' && (errors as Record<string, any>).items) {
    return (errors as Record<string, any>).items
  }
  // Ищем ошибки дублирования материалов в любой позиции
  for (const [key, value] of Object.entries(errors)) {
    if (key.startsWith('items[') && typeof value === 'string' && value.includes('Нельзя добавлять один материал несколько раз')) {
      return value
    }
  }
  return ''
}

// Function to clear duplicate material errors
// clearItemsDuplicateErrors теперь из useItemsForm composable

// Photo management functions
// L2 (FE-hunt): раньше getPhotoPreview звал URL.createObjectURL прямо в шаблоне → НОВЫЙ blob-URL
// на КАЖДЫЙ рендер (recalc цены/кол-ва дёргает перерендер) → миниатюры мерцали/перезагружались,
// а старые URL не revoke'ались (утечка object URL на каждый ввод). Мемоизируем URL per File.
const _photoPreviewUrls = new Map<File, string>()
function getPhotoPreview(file: File): string {
  let url = _photoPreviewUrls.get(file)
  if (!url) {
    url = URL.createObjectURL(file)
    _photoPreviewUrls.set(file, url)
  }
  return url
}
function _revokePreview(file: File | undefined) {
  if (!file) { return }
  const url = _photoPreviewUrls.get(file)
  if (url) {
    URL.revokeObjectURL(url)
    _photoPreviewUrls.delete(file)
  }
}
onUnmounted(() => {
  _photoPreviewUrls.forEach(url => URL.revokeObjectURL(url))
  _photoPreviewUrls.clear()
})

function onInstructionPhotosChange(event: Event) {
  const target = event.target as HTMLInputElement
  if (target.files) {
    const newPhotos = Array.from(target.files)
    instructionPhotos.value.push(...newPhotos)
  }
  // Очищаем input для возможности повторной загрузки тех же файлов
  target.value = ''
}

function removeInstructionPhoto(index: number) {
  _revokePreview(instructionPhotos.value[index])  // L2: освобождаем blob-URL удаляемого фото
  instructionPhotos.value.splice(index, 1)
}

function onReportPhotosChange(event: Event) {
  const target = event.target as HTMLInputElement
  if (target.files) {
    const newPhotos = Array.from(target.files)
    reportPhotos.value.push(...newPhotos)
  }
  // Очищаем input для возможности повторной загрузки тех же файлов
  target.value = ''
}

function removeReportPhoto(index: number) {
  _revokePreview(reportPhotos.value[index])  // L2: освобождаем blob-URL удаляемого фото
  reportPhotos.value.splice(index, 1)
}

// Upload purchase photo
async function uploadPurchasePhoto(purchaseId: number, file: File, type: 'instructions' | 'report') {
  if (!purchaseId || Number.isNaN(purchaseId)) {
    ui.toast({ type: 'error', text: 'Невозможно загрузить фото: закупка не создана' })
    return
  }
  const formData = new FormData()
  formData.append('file', file)
  formData.append('type', type)
  formData.append('purchase', String(purchaseId))
  
  try {
    // Используем endpoint /purchase-photos/ (PurchasePhotoViewSet.create)
    // который правильно обрабатывает FormData с полями file, type, purchase
    const response = await api.post('/purchase-photos/', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    })
    console.log('Photo uploaded successfully:', response.data)
    return response.data
  } catch (error: any) {
    console.error('Error uploading photo:', error)
    console.error('Error response:', error?.response)
    console.error('Error response data:', error?.response?.data)
    
    // Используем улучшенную обработку ошибок
    const { parseApiError } = await import('@/utils/errorHandler')
    const parsedError = parseApiError(error)
    
    ui.toast({ type: 'error', text: parsedError.detail })
    throw error
  }
}

// Items management using composable
interface PurchaseItem extends BaseItem {
  material_name?: string
  price?: string
  amount: string
  total?: number
  isNewMaterial?: boolean
  price_net?: string   // F-1142: цена без НДС — только помощник ввода (в БД уходит price = цена с НДС)
  net_touched?: boolean   // F-1142: цену без НДС ввёл человек (а не подставили из цены с НДС)
  doc_name?: string       // F-1143: строка подставлена по фото — название, как в документе (для памяти соответствий)
}

// F-1142 · НДС (владелец 28.11): галочка «Цены без НДС» — вводим цену без НДС, цена с НДС считается; колонка «НДС»
// показывает НДС строки. Ставка и галочка в БД не пишутся (по умолчанию цены — с НДС, как раньше).
const vatNetMode = ref(false)
const vatRate = ref<number>(DEFAULT_VAT_RATE)
// Ревью-32 р2 MED-A: на «без НДС» режим не сбрасывается, а только прячется (цена одна — колонка «без НДС» не нужна).
// Раньше сброс на 0 терял режим: 12 → 0 → 12 оставлял цену 100 (введённую без НДС) как цену С НДС — минус 10,7 %.
const netShown = computed(() => vatNetMode.value && vatRate.value > 0)

function onNetPriceInput(item: PurchaseItem) {
  item.net_touched = true
  item.price = netToGrossPrice(item.price_net, vatRate.value)   // мусор → '' (его ловит validatePurchaseItems)
  recalc(item)
}

// Цену с НДС правят руками (галочка снята или «без НДС») — она главная: смена ставки её больше не пересчитывает.
function onGrossPriceInput(item: PurchaseItem) {
  item.net_touched = false
  recalc(item)
}

function onVatNetModeChange() {
  if (!vatNetMode.value) { return }   // выключили — цена с НДС остаётся как есть
  // включили — показываем цену без НДС из текущей цены с НДС; саму цену с НДС не трогаем, пока не изменят ввод
  for (const it of items.value) {
    it.price_net = it.price ? grossToNetPrice(it.price, vatRate.value) : ''
    it.net_touched = false
  }
}

function onVatRateChange() {
  if (vatNetMode.value) {
    for (const it of items.value) {
      if (it.net_touched && it.price_net) {
        // цену без НДС ввёл человек — цена с НДС считается по новой ставке («без НДС»: цена = введённой)
        it.price = netToGrossPrice(it.price_net, vatRate.value)
        recalc(it)
      } else {
        // цена без НДС лишь подставлена — цену с НДС не трогаем (ревью-32: строки, которых не касались, не
        // переписываются), показываем цену без НДС по новой ставке
        it.price_net = it.price ? grossToNetPrice(it.price, vatRate.value) : ''
      }
    }
  }
  // «без НДС»: галочка и колонка «без НДС» спрятаны (netShown), но режим помнится — 0 → 12 снова даст цену × 1,12
}

// F-1143 · «Заполнить по фото»: подтверждённые в предпросмотре строки → позиции формы (цены — с НДС, как в БД).
// Заполненные строки формы остаются, пустые заготовки уходят; фото документа прикладывается фотоинструкцией.
const recognizeOpen = ref(false)
const currentSupplier = ref<number | null>(props.initial?.supplier ?? null)
// подписи распознанных названий (сервер примет в память только их); таблицу снимают частями — подписей несколько
const recognizeTokens = ref<string[]>([])
// фотоинструкция принимает только эти форматы и до 10 МБ (PurchasePhoto) — иное фото документа не прикладываем
const INSTRUCTION_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const INSTRUCTION_PHOTO_MAX = 10 * 1024 * 1024

function onRecognizedApply(rows: AppliedRow[], meta: { vatRate: number | null; file: File | null; token?: string }) {
  const kept = items.value.filter((it) => !isEmptyPurchaseItem(it))
  const added: PurchaseItem[] = rows.map((r) => ({
    _k: Math.random().toString(36).slice(2, 11),
    material: r.material ?? undefined,
    material_name: r.material_name ?? undefined,
    unit: r.unit,
    quantity: r.quantity,
    amount: '0',
    price: r.price,
    total: 0,
    isNewMaterial: r.material === null,
    doc_name: r.doc_name,
  }))
  items.value.splice(0, items.value.length, ...kept, ...added)
  items.value.forEach((it) => recalc(it))
  vatNetMode.value = false   // распознанные цены уже с НДС
  if (meta.vatRate !== null && (VAT_RATES as readonly number[]).includes(meta.vatRate)) { vatRate.value = meta.vatRate }
  if (meta.token) { recognizeTokens.value.push(meta.token) }
  // ревью-33 L8: фото документа — фотоинструкцией, если подходит (иначе после сохранения был бы тост об ошибке)
  const photoOk = !!meta.file && INSTRUCTION_PHOTO_TYPES.includes(meta.file.type) && meta.file.size <= INSTRUCTION_PHOTO_MAX
  if (meta.file && photoOk) { instructionPhotos.value.push(meta.file) }
  ui.toast({
    type: 'success',
    text: `Подставлено позиций: ${rows.length} — проверьте и сохраните закупку`
      + (meta.file && !photoOk ? '. Фото документа не приложено (нужен JPEG/PNG/WebP до 10 МБ)' : ''),
  })
}

/** После сохранения: пары «название в документе → материал» в память соответствий (ошибка — не мешает закупке). */
async function confirmRecognized(purchaseId: number) {
  const pairs = items.value
    .filter((it) => it.doc_name && !isEmptyPurchaseItem(it))
    .map((it) => (it.material
      ? { doc_name: it.doc_name, material: it.material }
      : { doc_name: it.doc_name, material_name: it.material_name }))
  if (!pairs.length || !recognizeTokens.value.length) { return }
  try {
    await api.post(`/purchases/${purchaseId}/recognize-confirm/`, { pairs, tokens: recognizeTokens.value.slice(-20) })
  } catch (e) {
    if (import.meta.env.DEV) { console.warn('F-1143: память соответствий не сохранена', e) }
  }
}

function lineVat(item: PurchaseItem): number {
  return lineVatIncluded(item.quantity, item.price || '0', vatRate.value)
}

const totalVat = computed(() => totalVatIncluded(
  items.value.map((it) => ({ quantity: it.quantity, price: it.price || '0' })), vatRate.value))

const {
  items,
  itemErrors,
  addItem: addItemBase,
  removeItem: removeItemBase,
  getItemFieldError,
  clearItemsDuplicateErrors,
  usedMaterialIds: addedMaterialIds
} = useItemsForm<PurchaseItem>({
  createNewItem: () => ({
    _k: Math.random().toString(36).substr(2, 9),
    material: undefined,
    material_name: undefined,
    unit: 0,
    quantity: '',   // F-1016: пусто вместо 0 — нечего стирать (0 не значение)
    amount: '0',
    price: '',
    total: 0,
    isNewMaterial: false
  }),
  recalculate: (item) => recalc(item)
})

// M2: раскладываем ошибки — items[N].field → itemErrors (их читает шаблон через getItemFieldError),
// остальные (шапка/общие) → форменные errors. Раньше ошибки позиций (единица/кол-во/материал)
// уходили только в errors и НЕ подсвечивались вообще — шаблон читает ключи из itemErrors.
function assignItemErrors(all: Record<string, string>) {
  for (const [key, msg] of Object.entries(all)) {
    if (/^items\[\d+\]\./.test(key)) { itemErrors[key] = msg }
    else { (errors as Record<string, any>)[key] = msg }
  }
}

// Photo management
const instructionPhotos = ref<File[]>([])
const reportPhotos = ref<File[]>([])
const instructionPhotosInput = ref<HTMLInputElement>()
const reportPhotosInput = ref<HTMLInputElement>()

// Existing photos from the purchase
const existingInstructionPhotos = ref<PurchasePhoto[]>([])
const existingReportPhotos = ref<PurchasePhoto[]>([])
// F-1150: сохранённые фото, отмеченные к удалению (удаляем при «Сохранить», отмена формы их не трогает)
const removedInstructionPhotos = ref<PurchasePhoto[]>([])
const removedReportPhotos = ref<PurchasePhoto[]>([])

function markExistingPhotoForRemoval(photo: PurchasePhoto, ev?: Event) {
  // ревью-38: пометка — несохранённое изменение; окно закупки ловит ввод по всплывающему change (Modal.markDirty)
  const target = ev?.target as HTMLElement | null
  target?.dispatchEvent(new Event('change', { bubbles: true }))
  const [from, to] = photo.type === 'report'
    ? [existingReportPhotos, removedReportPhotos] : [existingInstructionPhotos, removedInstructionPhotos]
  from.value = from.value.filter(p => p.id !== photo.id)
  if (!to.value.some(p => p.id === photo.id)) { to.value.push(photo) }
}

function undoPhotoRemoval(type: 'instructions' | 'report') {
  const [back, removed] = type === 'report'
    ? [existingReportPhotos, removedReportPhotos] : [existingInstructionPhotos, removedInstructionPhotos]
  back.value = [...back.value, ...removed.value]
  removed.value = []
}

// Modal для подтверждения новых материалов
const confirmNewMaterialsModalOpen = ref(false)
const newMaterialsToConfirm = ref<Array<{name: string, unit: string, quantity: string}>>([])
let newMaterialsConfirmResolve: ((value: boolean) => void) | null = null

// Computed properties for form options
const materials = computed(() => materialsStore.items)
const units = computed(() => unitsStore.items)
const objects = computed(() => objectsStore.items)
const suppliers = computed(() => suppliersStore.items)

// ✅ RBAC: проверяем разрешения вместо роли
const { canCreateRequests, can } = usePermissions()
// isRequester = пользователь который может создавать заявки, но не одобрять
const isRequester = computed(() => canCreateRequests.value)

// Фича «Ответственный» (владелец 2026-08-06): руководство (purchases.assign_responsible) назначает
// ответственного ЗАКУПКИ — ЛЮБОГО активного сотрудника (не только бригадира; объект — отдельно, brigadier-only).
// Пусто → BE берёт ответственного объекта; не-руководство → BE форсит self. Значение = user id (Purchase.responsible = FK User).
const canAssignResponsible = computed(() => can('purchases', 'assign_responsible'))
// F-1087 (ответ владельца 25): у существующей закупки ответственного меняет только admin
// (purchases.change_responsible); остальным поле на правке не показываем и не шлём — сервер его не меняет.
const canChangeResponsible = computed(() => can('purchases', 'change_responsible'))
const showResponsibleField = computed(() => (isEdit.value ? canChangeResponsible.value : canAssignResponsible.value))
const responsibleOptions = computed(() =>
  employeesStore.items
    .filter((e: any) => e.is_active)
    .map((e: any) => ({ value: e.id, label: `${e.first_name || ''} ${e.last_name || ''}`.trim() || e.username })))

const objectOptions = computed(() => {
  // Для requester показываем только назначенные объекты
  // F-1109: закупка архивного объекта при правке — её объект остаётся в списке («(в архиве)»), иначе поле пустое
  const keepCurrent = (opts: Array<{ value: number; label: string }>) =>
    withCurrentObject(opts, props.initial?.object, props.initial?.object_name,
      isArchivedObject(objects.value as Array<{ id: number; is_active?: boolean }>, props.initial?.object))
  if (isRequester.value) {
    const assignedIds = auth.me?.assigned_object_ids || []
    const list = objects.value.filter((obj: any) => assignedIds.includes(obj.id) && obj.is_active)
    return keepCurrent(list.map((obj: any) => ({
      value: obj.id,
      label: obj.name
    })))
  }

  // Для остальных ролей: если у пользователя есть список назначенных объектов, показываем только их
  const assignedIds = auth.me?.assigned_object_ids || []
  const list = assignedIds.length > 0
    ? objects.value.filter((obj: any) => assignedIds.includes(obj.id) && obj.is_active)
    : objects.value.filter((obj: any) => obj.is_active)

  return keepCurrent(list.map((obj: any) => ({
    value: obj.id,
    label: obj.name
  })))
})

const supplierOptions = computed(() => 
  suppliers.value
    .filter((supplier: any) => supplier.is_active)
    .map((supplier: any) => ({ value: supplier.id, label: supplier.name }))
)

const statusOptions = [
  { value: 'new', label: 'Новая' },
  { value: 'completed', label: 'Выполнено' },
  { value: 'cancelled', label: 'Отменена' }  // B20: как в фильтре и списке (было «Отмена»)
]

// GenericForm configuration
const formConfig = computed<GenericFormConfig<PurchaseRequest>>(() => ({
  title: isRequester.value
    ? (isEdit.value ? 'Редактировать заявку' : 'Новая заявка')
    : (isEdit.value ? 'Редактировать закупку' : 'Новая закупка'),

  subtitle: isRequester.value
    ? 'Создание заявки на материалы'
    : 'Управление закупками материалов и поставщиками',

  // ✅ важно: не "[]", иначе будет never[]
  sections: [] as any[],

  fields: [
    {
      key: 'date',
      type: 'date',
      label: 'Дата',
      required: true,
      order: 1,
      width: 'half',
      disabled: dateLocked.value,
      help: dateLocked.value
        ? 'Дату проведённой закупки не меняют: отмените закупку и создайте новую с нужной датой'
        : undefined
    },
    {
      key: 'object',
      type: 'select',
      label: 'Объект',
      placeholder: 'Выберите объект',
      required: true,
      options: objectOptions.value,
      order: 2,
      width: 'half'
    },
    // Фича «Ответственный» (владелец 2026-08-06): показываем ТОЛЬКО руководству (assign_responsible);
    // список ВСЕХ активных сотрудников (любой); пусто → BE берёт ответственного объекта.
    {
      key: 'responsible',
      type: 'select',
      label: 'Ответственный',
      placeholder: '— по умолчанию: ответственный объекта —',
      options: responsibleOptions.value,
      order: 2.5,
      width: 'half',
      condition: () => showResponsibleField.value
    },
    {
      key: 'supplier',
      type: 'select',
      label: 'Поставщик',
      placeholder: '— выберите поставщика —',
      options: supplierOptions.value,
      required: true,
      order: 4,
      width: 'half'
    },
    {
      key: 'invoice_number',
      type: 'input',
      code: true, // A-08 (F-522): iOS не капитализирует/не исправляет код
      label: '№ накладной/чека',
      placeholder: 'A-12345',
      order: 5,
      width: 'half'
    },
    {
      key: 'purchase_no',
      type: 'input',
      label: '№ закупки',
      placeholder: 'P0001',
      order: 6,
      width: 'half',
      // F-264: PurchaseUpdateSerializer не принимает purchase_no — на редактировании поле
      // игнорируется бэкендом. Блокируем ввод при редактировании, чтобы UI не обещал сохранение.
      disabled: isEdit.value
    },

    // ✅ вместо ...(isRequester ? [] : [ ... ])
    {
      key: 'status',
      type: 'select',
      label: 'Статус',
      placeholder: '— выберите статус —',
      options: statusOptions,
      order: 7,
      width: 'half',
      condition: () => !isRequester.value
    },

    {
      key: 'currency',
      type: 'select',
      label: 'Валюта',
      placeholder: '— выберите валюту —',
      options: [{ value: 'UZS', label: 'UZS (Узбекский сум)' }],
      required: true,
      order: 8,
      width: 'half'
    },
    {
      key: 'comment',
      type: 'textarea',
      label: 'Комментарий',
      order: 9,
      width: 'full',
      rows: 1
    },
    {
      key: 'items',
      type: 'custom',
      label: 'Позиции',
      required: true,
      order: 10,
      width: 'full'
    },
    {
      key: 'instruction_photos',
      type: 'custom',
      label: 'Фотоинструкции',
      help: 'Необязательные фото с инструкциями по закупке',
      order: 11,
      width: 'full'
      // поле видно всегда
    },
    {
      key: 'report_photos',
      type: 'custom',
      label: 'Фотоотчеты',
      // D-019/F-271: фото-отчёт НЕОБЯЗАТЕЛЕН. Прежняя подпись «Обязательные…» противоречила
      // этому решению (и янтарному маркеру-напоминанию «нет фото»). F-615.
      help: 'Фото-отчёт (необязательно) — можно догрузить и у завершённой закупки',
      order: 12,
      width: 'full',
      condition: () => isEdit.value && formData.value.status === 'completed'
    }
  ],

  submitText: 'Сохранить',
  cancelText: 'Отмена',
  showCancel: true,
  validateOnChange: true,
  resetOnSubmit: false

  // ✅ важно: mode удалить полностью
  // mode: isEdit.value ? 'edit' : 'create'
}))

// Initial data for form
const initialData = computed(() => {
  if (props.initial) {
    return {
      date: props.initial.date,
      object: props.initial.object,
      // F-998 (#73): responsible ОБЯЗАН доезжать до формы на edit — легаси-коммент «устанавливается
      // автоматически из объекта» был из эпохи ДО фичи «Ответственный» (F-751): поле есть, а мэппинг
      // его терял → select «Ответственный» на редактировании всегда пуст (баг владельца 2026-08-10).
      responsible: props.initial.responsible ?? '',
      supplier: props.initial.supplier,
      invoice_number: props.initial.invoice_number || '',
      purchase_no: props.initial.purchase_no || '',
      status: isRequester.value ? 'new' : (props.initial.status || 'new'), // Для requester всегда 'new'
      currency: props.initial.currency || 'UZS',
      comment: props.initial.comment || '',
      items: props.initial.items || []
    }
  }
  return {
    date: todayLocal(),
    object: 0,
    responsible: '',   // create: пусто → авто-подстановка из выбранного объекта (F-982..984)
    supplier: 0,
    invoice_number: '',
    purchase_no: '',
    status: 'new', // Для requester всегда 'new'
    currency: 'UZS',
    comment: '',
    items: []
  }
})

// ========== Вспомогательные функции для onSaved ==========

/**
 * Валидация позиций закупки
 * @returns Объект с ошибками валидации (пустой если ошибок нет)
 */
// FE-1/F-563: хвостовая пустая строка-плейсхолдер (без материала и с кол-вом ≤0) — НЕ позиция.
// Раньше и валидация, и отправка её учитывали → ложная «исправьте ошибки» и отправка пустой строки.
function isEmptyPurchaseItem(item: any): boolean {
  const q = parseFloat(normalizeDecimalInput(typeof item.quantity === 'string' ? item.quantity : String(item.quantity ?? 0)))
  return !item.material && !item.material_name && (!item.quantity || isNaN(q) || q <= 0)
}

function validatePurchaseItems(): Record<string, string> {
  const validationErrors: Record<string, string> = {}

  // FE-1: валидируем ТОЛЬКО заполненные позиции; если ни одной — просим добавить.
  if (items.value.every(isEmptyPurchaseItem)) {
    validationErrors['items'] = 'Добавьте хотя бы одну позицию'
    return validationErrors
  }

  items.value.forEach((item, idx) => {
    if (isEmptyPurchaseItem(item)) { return }  // пропускаем пустой плейсхолдер
    // Проверка материала
    if (!item.material && !item.material_name) {
      validationErrors[`items[${idx}].material`] = 'Материал обязателен'
    }
    
    // Если новый материал - проверяем единицу измерения
    if (item.isNewMaterial && item.material_name) {
      if (!item.unit || item.unit === 0) {
        validationErrors[`items[${idx}].unit`] = 'Единица измерения обязательна для нового материала'
      }
    }
    
    // Проверка количества
    // F-1065: строгий разбор — «abc» давал NaN, а NaN <= 0 === false → позиция уходила на сервер
    const qtyNum = parseDecimalInput(typeof item.quantity === 'string' ? item.quantity : String(item.quantity ?? ''))
    if (!item.quantity || isNaN(qtyNum) || qtyNum <= 0) {
      validationErrors[`items[${idx}].quantity`] = 'Количество должно быть больше 0'
    }

    // F-1142 (ревью-32 MED-1): «1,000,50»/«abc» в цене без НДС давали пустую цену → на сервер уходил 0
    if (netShown.value && isInvalidDecimal(item.price_net)) {
      validationErrors[`items[${idx}].price`] = 'Цена без НДС — не число (дробь — запятой, без разделителей тысяч)'
    }
  })

  return validationErrors
}

/**
 * Подготовка данных закупки для отправки на сервер
 */
function preparePurchaseData(data: PurchaseRequest): PurchaseRequest {
  return {
    date: data.date,
    object: data.object,
    supplier: data.supplier,
    invoice_number: data.invoice_number,
    // Если purchase_no не задан или пустой - не передаём его, чтобы бэкенд сгенерировал автоматически
    ...(data.purchase_no?.trim() ? { purchase_no: data.purchase_no.trim() } : {}),
    status: data.status,
    currency: data.currency || 'UZS',
    comment: data.comment,
    // Фича «Ответственный»: шлём responsible (user id) ТОЛЬКО если руководство выбрало его в поле; иначе не
    // шлём → BE форсит self (не-руководство) или берёт ответственного объекта (руководство без выбора).
    ...(showResponsibleField.value && (data as any).responsible ? { responsible: (data as any).responsible } : {}),
    // F-1095 (ответ владельца 16): версия, которую открыли, — если запись успели изменить, сервер ответит 409
    // «изменил другой пользователь, обновите», а не перезапишет чужую правку.
    ...(isEdit.value && props.initial?.updated_at ? { expected_updated_at: props.initial.updated_at } : {}),
    // FE-1: отправляем только заполненные позиции — без пустого хвостового плейсхолдера.
    items: items.value.filter((item) => !isEmptyPurchaseItem(item)).map((item) => {
      const itemData: any = {
        unit: item.unit,
        quantity: item.quantity,
        amount: item.amount,
        price: item.price || '0'
      }
      
      // Если материал новый - передаём material_name, иначе material
      if (item.isNewMaterial && item.material_name) {
        itemData.material_name = item.material_name
      } else if (item.material) {
        itemData.material = item.material
      }
      
      return itemData
    })
  }
}

/**
 * Загрузка фотографий для закупки
 * @returns Количество успешно загруженных и неудачных фото
 */
async function uploadPhotos(
  purchaseId: number, 
  photos: File[], 
  type: 'instructions' | 'report'
): Promise<{ uploaded: number, failed: number }> {
  let uploadedCount = 0
  let failedCount = 0
  
  if (import.meta.env.DEV) {
    console.log(`Uploading ${type} photos:`, photos.length, 'photos for purchase', purchaseId)
  }
  
  for (const photo of photos) {
    try {
      await uploadPurchasePhoto(purchaseId, photo, type)
      uploadedCount++
      if (import.meta.env.DEV) {
        console.log(`Successfully uploaded ${type} photo:`, photo.name)
      }
    } catch (error) {
      failedCount++
      if (import.meta.env.DEV) {
        console.error(`Failed to upload ${type} photo:`, photo.name, error)
      }
    }
  }
  
  return { uploaded: uploadedCount, failed: failedCount }
}

/**
 * Создание или обновление закупки
 * @returns ID созданной или обновленной закупки
 */
async function createOrUpdatePurchase(purchaseData: PurchaseRequest): Promise<number> {
  let purchaseId: number
  
  if (isEdit.value) {
    // Режим редактирования
    purchaseId = props.initial!.id
    await purchasesStore.update(purchaseId, purchaseData)
    
    // Уведомление об изменении закупки
    notifications.notifyPurchaseEdit(purchaseId, auth.me?.username || 'Неизвестный пользователь')
  } else {
    // Режим создания
    const newPurchase = await purchasesStore.create(purchaseData)
    
    if (import.meta.env.DEV) {
      console.log('Created purchase response:', newPurchase)
    }
    
    purchaseId = newPurchase?.id
    
    // Проверяем, что ответ содержит id
    if (!purchaseId || Number.isNaN(purchaseId)) {
      if (import.meta.env.DEV) {
        console.error('Purchase ID not found in response:', newPurchase)
      }
      throw new Error('Failed to get purchase ID from API response')
    }
    
    if (import.meta.env.DEV) {
      console.log('Created purchase with ID:', purchaseId)
    }
  }
  
  return purchaseId
}

// ========== Основной обработчик отправки формы ==========

/**
 * Обработчик сохранения закупки
 */
async function onSaved(data: PurchaseRequest) {
  saving.value = true
  Object.keys(errors).forEach(key => delete errors[key])
  
  // Для requester автоматически устанавливаем status='new' и responsible
  if (isRequester.value) {
    data.status = 'new'
    // responsible устанавливается автоматически на backend из текущего пользователя
  }

  // F-643 (#28): пред-блок завершённой закупки в закрытом периоде — не гоняем 400 по сети,
  // сразу показываем поле «дата». Зеркалит серверный гард D-012/F-619 (журнал пишет только completed).
  if (data.status === 'completed' && archivePeriodsStore.isPeriodClosed((data as any).object, (data as any).date)) {
    errors.date = 'Период закрыт (архив) — измените дату или переоткройте период'
    saving.value = false
    ui.toast({ type: 'error', text: 'Период закрыт — измените дату' })
    return
  }

  // 1. Валидация позиций
  const validationErrors = validatePurchaseItems()
  if (Object.keys(validationErrors).length > 0) {
    assignItemErrors(validationErrors)
    saving.value = false
    ui.toast({ type: 'error', text: 'Пожалуйста, исправьте ошибки в позициях' })
    return
  }
  
  // 2. Проверка на новые материалы (только при создании, не при редактировании)
  if (!isEdit.value) {
    const newMaterials = items.value.filter(item => 
      item.isNewMaterial && item.material_name && item.material_name.trim()
    )
    
    if (newMaterials.length > 0) {
      // Показываем модальное окно подтверждения
      const confirmed = await showNewMaterialsConfirmModal(newMaterials)
      if (!confirmed) {
        saving.value = false
        return // Пользователь отменил
      }
    }
  }
  
  try {
    // 2. Подготовка данных
    const purchaseData = preparePurchaseData(data)
    
    // 3. Создание или обновление закупки
    const purchaseId = await createOrUpdatePurchase(purchaseData)
    await confirmRecognized(purchaseId)   // F-1143: память соответствий (строки, подставленные по фото)
    
    // 4. Загрузка фотоинструкций
    let uploadFailed = 0   // F-1150: не загрузилось новое — старые (отмеченные) не удаляем
    if (instructionPhotos.value.length > 0) {
      const { uploaded, failed } = await uploadPhotos(purchaseId, instructionPhotos.value, 'instructions')
      uploadFailed += failed
      
      if (uploaded > 0) {
        ui.toast({ 
          type: 'success', 
          text: `Загружено фотоинструкций: ${uploaded}${failed > 0 ? ` (не загружено: ${failed})` : ''}` 
        })
      }
      if (failed > 0 && uploaded === 0) {
        ui.toast({ type: 'error', text: `Не удалось загрузить фотоинструкции (${failed})` })
      }
    }
    
    // 5. Загрузка фотоотчетов (только при редактировании и статусе "completed")
    if (isEdit.value && data.status === 'completed' && reportPhotos.value.length > 0) {
      uploadFailed += (await uploadPhotos(purchaseId, reportPhotos.value, 'report')).failed
    }

    // 5b. F-1150: удаляем отмеченные сохранённые фото ПОСЛЕ загрузки новых (замена ошибочного фото): не загрузилось
    // новое — старое не трогаем (иначе закупка осталась бы без фото). Фотоотчёты — только если их раздел виден
    // (статус «Выполнено»): скрытые пометки не исполняем (ревью-38).
    const marked = [
      ...removedInstructionPhotos.value,
      ...(data.status === 'completed' ? removedReportPhotos.value : []),
    ].map(p => p.id)
    if (isEdit.value && marked.length > 0) {
      if (uploadFailed > 0) {
        ui.toast({ type: 'error', text: 'Новые фото загрузились не все — старые фото не удалены' })
      } else {
        const { failed } = await deleteMarkedPhotos(
          marked, photoId => api.delete(endpoints.purchases.deletePhoto(purchaseId, photoId)))
        if (failed.length > 0) {
          ui.toast({ type: 'error', text: `Не удалось удалить фото: ${failed.length}` })
        }
      }
    }
    
    // 6. Фото-отчёт при завершении — ОПЦИОНАЛЕН (D-019/F-302): НЕ блокируем завершение.
    // F-757: напоминаем ТОЛЬКО при ПЕРЕХОДЕ в «Завершено» без фото-доказательства — раньше тост
    // вылетал на КАЖДОЕ сохранение уже-завершённой закупки (даже с фото на сервере). Логика — в
    // чистом shouldWarnCompletedWithoutReport (юнит-тест). В списке такая закупка несёт янтарный маркер.
    if (shouldWarnCompletedWithoutReport({
      isEdit: isEdit.value,
      wasCompleted: props.initial?.status === 'completed',
      newStatus: data.status ?? '',
      stagedReportPhotos: reportPhotos.value.length,
      hasServerReportPhotos: !!(props.initial as any)?.has_report_photos,
    })) {
      ui.toast({ type: 'info', text: 'Закупка завершена без фото-отчёта' })
    }
    
    // 7. Успешное завершение
    ui.toast({ type: 'success', text: isEdit.value ? 'Закупка обновлена' : 'Закупка создана' })
    emit('saved')
  } catch (error: any) {
    const errorResult = await handleFormError(error, 'закупка')
    
    // Устанавливаем ошибки полей (включая вложенные)
    // M2: backend-ошибки позиций (items[N].field) — в itemErrors (их читает шаблон), прочие — в errors.
    const beErrors: Record<string, string> = {}
    Object.keys(errorResult.fieldErrors).forEach(field => {
      const fieldError = errorResult.fieldErrors[field]
      beErrors[field] = Array.isArray(fieldError) ? fieldError[0] : fieldError
    })
    // F-857: бэкенд шлёт ошибки позиций по индексу ОТПРАВЛЕННОГО (отфильтрованного) массива, а шаблон
    // читает getItemFieldError по display-индексу полного items.value. Ведущая пустая строка → ошибка
    // садилась на неё, реально проблемная позиция оставалась без подсветки. Ремапим backend→display
    // (как WriteOffForm M1/F-634).
    const filledDisplayIndexes = items.value
      .map((_it, i) => i)
      .filter((i) => !isEmptyPurchaseItem(items.value[i]))
    const remapped: Record<string, string> = {}
    Object.keys(beErrors).forEach((key) => {
      const m = key.match(/^items\[(\d+)\]\.(.+)$/)
      if (m && filledDisplayIndexes[Number(m[1])] !== undefined) {
        remapped[`items[${filledDisplayIndexes[Number(m[1])]}].${m[2]}`] = beErrors[key]
      } else {
        remapped[key] = beErrors[key]
      }
    })
    assignItemErrors(remapped)
    
    // Если есть общая ошибка (например, 403), показываем её отдельно
    if (errorResult.detail && Object.keys(errorResult.fieldErrors).length === 0) {
      ui.toast({ type: 'error', text: errorResult.detail })
    }
    
    // Уведомление об ошибке
    notifications.notifyPurchaseError(
      props.initial?.id ?? 0, // F-509: было Number(route.params.id) → NaN в модалке
      errorResult.detail
    )
    
    // Пробрасываем ошибку, чтобы GenericForm мог её обработать и показать в полях
    throw error
  } finally {
    saving.value = false
  }
}

// Items management - обертки над composable
function addItem() {
  addItemBase()
}

function removeItem(index: number) {
  removeItemBase(index)
}

function onMaterialChange(item: PurchaseItem, material: Material | null) {
  if (material) {
    // Материал выбран из списка
    item.material = material.id
    item.material_name = undefined
    item.isNewMaterial = false
    if (material.default_unit) {
      item.unit = material.default_unit
    } else {
      // FE-5/F-563: единица — производное поле (руками не выбирается). Если у материала нет
      // единицы по умолчанию — подставить нечего: сбрасываем и явно предупреждаем, а не молча
      // оставляем unit=0 (это и была «на мобиле единица не подгружается»).
      item.unit = 0
      ui.toast({ type: 'error', text: `У материала «${material.name || ''}» не задана единица измерения — укажите её в карточке материала` })
    }
  } else {
    // Материал сброшен
    item.material = undefined
    item.material_name = undefined
    item.isNewMaterial = false
    item.unit = 0
  }
  // Recalculate total when material changes
  recalc(item)
  
  // Очищаем ошибки дублирования материалов при изменении материала
  clearItemsDuplicateErrors()
}

function normalizeMaterialName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

function onCustomMaterial(item: PurchaseItem, materialName: string) {
  // F-1043 (B4): «Создать» с названием УЖЕ существующего материала раньше давал выбрать любую единицу,
  // а BE переиспользует материал по названию → количество в чужой единице (500 г → 500 000 кг).
  // Совпадение без учёта регистра и лишних пробелов → выбираем существующий материал с его единицей.
  const wanted = normalizeMaterialName(materialName)
  const existing = materials.value.find((m: Material) => normalizeMaterialName(m.name || '') === wanted)
  if (existing) {
    onMaterialChange(item, existing)
    const unitCode = existing.default_unit ? getUnitName(existing.default_unit) : null
    ui.toast({
      type: 'info',
      text: `Материал «${existing.name}» уже есть в справочнике — выбран он${unitCode ? ` (единица «${unitCode}»)` : ''}`,
    })
    return
  }
  // F-594: создание нового материала из позиции доступно И в редактировании (owner). Раньше здесь
  // был ранний выход по isEdit — он и блокировал «Создать» в форме редактирования закупки.
  // Пользователь ввёл новый материал
  item.material = undefined
  item.material_name = materialName.trim()
  item.isNewMaterial = true
  item.unit = 0 // Сбрасываем единицу, пользователь должен выбрать
  
  // Очищаем ошибки
  clearItemsDuplicateErrors()
}

function onMaterialInput(item: PurchaseItem, query: string) {
  // При редактировании не обрабатываем ввод текста для создания новых материалов
  if (isEdit.value) {
    return
  }
  
  // Пользователь вводит текст - проверяем, есть ли точное совпадение
  const trimmedQuery = query.trim()
  
  if (trimmedQuery.length >= 2) {
    // Ищем точное совпадение (case-insensitive)
    const exactMatch = materials.value.find((m: Material) => 
      m.name.toLowerCase() === trimmedQuery.toLowerCase()
    )
    
    if (exactMatch) {
      // Найдено точное совпадение - автоматически выбираем материал
      item.material = exactMatch.id
      item.material_name = undefined
      item.isNewMaterial = false
      if (exactMatch.default_unit) {
        item.unit = exactMatch.default_unit
      } else {
        item.unit = 0
        ui.toast({ type: 'error', text: `У материала «${exactMatch.name || ''}» не задана единица измерения — укажите её в карточке материала` })
      }
      recalc(item)
    } else {
      // Точного совпадения нет - это потенциально новый материал
      // Но только если пользователь не выбрал материал из списка
      if (item.material && !item.isNewMaterial) {
        // Был выбран материал из списка, но теперь введён другой текст - сбрасываем
        item.material = undefined
        item.material_name = trimmedQuery
        item.isNewMaterial = true
        item.unit = 0 // Сбрасываем единицу для нового материала
      } else if (!item.material || item.isNewMaterial) {
        // Материал не был выбран ИЛИ уже был новый материал - обновляем название
        item.material_name = trimmedQuery
        item.isNewMaterial = true
        // Единицу не сбрасываем, если она уже выбрана пользователем
        // Но если единица не выбрана, оставляем 0
      }
    }
  } else if (trimmedQuery.length === 0) {
    // Поле очищено - сбрасываем всё
    item.material = undefined
    item.material_name = undefined
    item.isNewMaterial = false
    item.unit = 0
  }
}

function getUnitName(unitId: number) {
  const unit = units.value.find((u: any) => u.id === unitId)
  return unit ? unit.code : null
}

// Calculate total for an item
function recalc(item: PurchaseItem) {
  const total = calculateItemAmount(item.quantity, item.price || '0')
  
  item.total = total
  item.amount = total.toFixed(2)
}

// Format money for display
function formatMoney(amount: number | string | undefined): string {
  // F-1142: ноль — в том же формате, что и остальные суммы («0,00», а не «0.00»)
  const num = !amount ? 0 : typeof amount === 'string' ? parseFloat(normalizeDecimalInput(amount)) : amount
  return num.toLocaleString('ru-RU', { 
    minimumFractionDigits: 2, 
    maximumFractionDigits: 2 
  })
}

// Calculate total for all items
const total = computed(() => {
  return calculatePurchaseTotal(items.value.map(item => ({
    quantity: item.quantity,
    price: item.price || '0'
  })))
})

function handleCancel() {
  emit('cancel')
}

// Handle status change
function onStatusChange(newStatus: string) {
  formData.value.status = newStatus
}

// Handle field changes
function onFieldChange(key: string, value: any) {
  if (key === 'status') {
    onStatusChange(value)
    // F-1094 (ревью): вернули проведённой закупке статус «Выполнено» — дата снова закрыта, поэтому
    // возвращаем исходную (иначе изменённая дата «застревала» в закрытом поле и сохранение давало 400).
    if (isEdit.value && props.initial?.status === 'completed' && value === 'completed' && props.initial.date) {
      genericFormRef.value?.setFieldValue('date', props.initial.date)
      Object.assign(formData.value, { date: props.initial.date })
    }
  }
  // F-643 (#28): зеркалим object/date в formData → live-предупреждение о закрытом периоде.
  if (key === 'object' || key === 'date') {
    Object.assign(formData.value, { [key]: value })
  }
  if (key === 'supplier') {   // F-1143: поставщик — для памяти соответствий при распознавании фото
    currentSupplier.value = Number(value) || null
  }
  // F-984: автоподстановка «Ответственного» из выбранного объекта (для руководства). Пишем в ВНУТРЕННИЙ
  // form GenericForm через exposed setFieldValue (F-982/983: запись в PurchaseForm.formData поле не меняла —
  // это разные состояния). object.responsible — profile_id (EmployeeProfile); Purchase.responsible — user id
  // → маппим через employeesStore. Пустой объект/нет ответственного → сбрасываем в '' (BE-дефолт сработает).
  // F-1087: только при СОЗДАНИИ — правка ответственного не меняет (ответ владельца 25)
  if (key === 'object' && canAssignResponsible.value && !isEdit.value) {
    const obj = objectsStore.items.find((o: any) => String(o.id) === String(value))
    const profId = obj?.responsible ?? null
    const emp = profId != null ? employeesStore.items.find((e: any) => String(e.profile_id) === String(profId)) : null
    genericFormRef.value?.setFieldValue('responsible', emp?.id ?? '')
  }
}

// Load data on mount
async function loadData() {
  // Load reference data
  // F-718: справочники — ПОЛНЫМ списком (page_size:1000, паттерн F-510). Без него fetchList() брал
  // адаптивный размер getOptimalPageSize → на МОБИЛЕ всего 10 записей. При ordering '-id' у единиц это
  // обрезало 4 младших id (м³, м², «м», «шт») → в новом материале не было метров, а у существующей
  // позиции с единицей «м» getUnitName не находил её и печатал «—». Та же обрезка грозила
  // объектам/поставщикам/сотрудникам/периодам (пропуск закрытого периода).
  await Promise.all([
    materialsStore.fetchList({ page_size: 1000 }),
    unitsStore.fetchList({ page_size: 1000 }),
    objectsStore.fetchList({ page_size: 1000 }),
    employeesStore.fetchList({ page_size: 1000 }),
    suppliersStore.fetchList({ page_size: 1000 }),
    // F-643 (#28): пред-предупреждение о закрытом периоде; F-1111: сбой не мешает загрузить закупку
    archivePeriodsStore.fetchList().catch(() => undefined),
  ])
  
  // Load purchase data if editing
  if (isEdit.value) {
    try {
      let purchase: Purchase | null = null
      
      // F-509: единственный источник — prop. Ветка «догрузить по id из роута» была мертва
      // (на форму ведёт только /purchases/create) и именно её рассинхрон с initialData дал F-505.
      purchase = props.initial ?? null

      // F-615: секция «Фотоотчеты» видна по formData.status. Без сидирования из загруженной
      // закупки статус оставался 'new', и у уже-завершённой закупки секция не появлялась, пока
      // пользователь не дёргал выпадашку статуса — то есть догрузить фото-отчёт было фактически
      // нельзя. Сидируем реальный статус, чтобы секция открывалась сразу при редактировании.
      formData.value.status = purchase?.status || 'new'
      // F-643 (#28): сидируем object/date, чтобы live-предупреждение о закрытом периоде работало
      // сразу при открытии завершённой закупки (не только после ручного изменения поля).
      Object.assign(formData.value, { object: purchase?.object ?? null, date: purchase?.date ?? null })

        if (purchase) {
        // Загружаем материалы из позиций закупки в store (включая неактивные)
        // Это нужно для того, чтобы MaterialSearchSelect мог их отобразить
        if (purchase.items && purchase.items.length > 0) {
          const materialIds = purchase.items
            .map(item => item.material)
            .filter((id): id is number => id !== null && id !== undefined)
          
          // Загружаем каждый материал по отдельности, чтобы получить даже неактивные
          for (const materialId of materialIds) {
            try {
              // Проверяем, есть ли материал уже в store
              const existingMaterial = materialsStore.items.find(m => m.id === materialId)
              if (!existingMaterial) {
                // Загружаем материал по ID (даже если он неактивен)
                const material = await materialsStore.fetchOne(materialId)
                // Убеждаемся, что материал добавлен в список items
                if (material && !materialsStore.items.find(m => m.id === materialId)) {
                  materialsStore.items.push(material)
                }
              }
            } catch (error) {
              console.warn(`Failed to load material ${materialId}:`, error)
              // Продолжаем загрузку других материалов
            }
          }
        }
        
        // Load items
        items.value = purchase.items?.map(item => {
          const newItem = {
          _k: Math.random().toString(36).substr(2, 9),
          material: item.material,
          material_name: undefined,
          unit: item.unit,
          quantity: item.quantity,
          amount: item.amount || '0',
          price: item.price || '0',
          total: 0,
          isNewMaterial: false // При редактировании все материалы уже существуют
          }
          // Calculate total for loaded items
          recalc(newItem)
          return newItem
        }) || []
        
        // Load existing photos
        if (purchase.photos && purchase.photos.length > 0) {
          // Separate photos by type
          const instructionPhotos = purchase.photos.filter(photo => photo.type === 'instructions')
          const reportPhotos = purchase.photos.filter(photo => photo.type === 'report')
          
          // Store existing photos for display
          existingInstructionPhotos.value = instructionPhotos
          existingReportPhotos.value = reportPhotos
        }
      }
    } catch {
      ui.toast({ type: 'error', text: 'Ошибка загрузки закупки' })
      // Error handling is done by ErrorHandlers
    }
  } else {
    // Add initial item for new purchase
    addItem()
  }
}

// Функции для модального окна подтверждения новых материалов
function showNewMaterialsConfirmModal(materials: PurchaseItem[]): Promise<boolean> {
  return new Promise((resolve) => {
    newMaterialsToConfirm.value = materials.map(item => ({
      name: item.material_name || '',
      unit: getUnitName(item.unit) || '—',
      quantity: String(item.quantity)
    }))
    newMaterialsConfirmResolve = resolve
    confirmNewMaterialsModalOpen.value = true
  })
}

function confirmNewMaterials() {
  if (newMaterialsConfirmResolve) {
    newMaterialsConfirmResolve(true)
    newMaterialsConfirmResolve = null
  }
  confirmNewMaterialsModalOpen.value = false
}

function cancelNewMaterials() {
  if (newMaterialsConfirmResolve) {
    newMaterialsConfirmResolve(false)
    newMaterialsConfirmResolve = null
  }
  confirmNewMaterialsModalOpen.value = false
}

onMounted(() => {
  loadData()
})
</script>

<style scoped>
/* Дополнительные стили для мобильной адаптации */
@media (max-width: 640px) {
  .table {
    font-size: 0.875rem;
  }
  
  .btn {
    min-height: 2.5rem;
  }
  
  .input {
    min-height: 2.5rem;
  }
}

/* Улучшения для touch-устройств */
@media (hover: none) and (pointer: coarse) {
  .btn {
    min-height: 3rem;
    padding: 0.75rem 1rem;
  }
  
  .input {
    min-height: 3rem;
    padding: 0.75rem;
  }
  
  /* A-06 (F-520): кнопка удаления позиции (btn-xs btn-circle) была 32px даже на тач —
     нарушение 44pt Apple HIG. Поднимаем до 44px именно на тач-устройствах. */
  .btn-xs {
    min-height: 44px;
    min-width: 44px;
    padding: 0.5rem;
  }
}



textarea.textarea[rows="1"],textarea.textarea[rows="2"] {
    min-height: auto !important;
}
</style>