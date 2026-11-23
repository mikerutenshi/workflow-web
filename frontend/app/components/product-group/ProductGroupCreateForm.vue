<template>
  <v-form class="h-100 d-flex flex-column" @submit.prevent="onSubmit">
    <v-card-text>
      <v-row v-if="createError || updateError || deleteError">
        <v-col>
          <v-alert type="error">
            {{ extractGraphQlError(createError || updateError || deleteError) }}
          </v-alert>
        </v-col>
      </v-row>
      <v-row>
        <v-col>
          <v-select
            v-model="productCategoryId.value.value"
            :error-messages="productCategoryId.errorMessage.value"
            :label="$t('label.product_category')"
            item-value="id"
            item-title="name"
            :items="data?.getProductCategories"
            :loading="isFetchingQuery"
          >
            <template v-slot:item="{ props, item }">
              <v-list-item
                v-bind="props"
                :title="item.name"
                :subtitle="$t(renderGender(item.gender))"
              >
                <template #append>
                  <v-btn
                    color="primary"
                    :icon="mdiPencil"
                    size="small"
                    variant="text"
                    @click.stop="showDialogWithId(item.id)"
                  ></v-btn>
                </template>
              </v-list-item>
            </template>
          </v-select>
        </v-col>

        <v-col
          cols="12"
          lg="3"
          xl="2"
          class="d-flex align-center justify-end ga-2"
        >
          <v-btn
            :aria-label="$t('btn.edit_product_category')"
            :disabled="!productCategoryId.value.value"
            :icon="mdiPencil"
            color="primary"
            variant="tonal"
            @click="showDialogWithId(String(productCategoryId.value.value))"
          ></v-btn>
          <v-btn
            :prepend-icon="mdiPlus"
            color="primary"
            variant="tonal"
            @click="dialogForm = true"
            >{{ $t('btn.product_category') }}</v-btn
          >
        </v-col>
      </v-row>

      <v-text-field
        v-model="skuNumeric.value.value"
        :error-messages="skuNumeric.errorMessage.value"
        :label="$t('label.sku_numeric')"
      />

      <v-text-field
        v-model="name.value.value"
        :error-messages="name.errorMessage.value"
        :label="$t('label.product_name')"
      />

      <v-text-field
        :label="$t('label.msrp')"
        v-maska="priceMask"
        @update:model-value="
          (value) => msrp.setValue(cleanRupiahToNumber(value))
        "
        :model-value="msrp.value.value"
        inputmode="number"
        clearable
        :error-messages="msrp.errorMessage.value"
      />

      <v-card variant="outlined" class="mt-2">
        <v-card-title class="text-subtitle-1">
          {{ $t('label.cutting_parts') }}
        </v-card-title>
        <v-card-subtitle>{{ $t('label.cutting_parts_hint') }}</v-card-subtitle>
        <v-card-text>
          <v-row
            v-for="(row, index) in cuttingRows"
            :key="row.key"
            dense
            align="start"
          >
            <v-col cols="12" sm="5">
              <v-select
                :model-value="row.partId"
                @update:model-value="(id) => setRowPart(cuttingRows, index, id)"
                :items="cuttingPartItems"
                item-value="id"
                item-title="name"
                :label="$t('label.part')"
                :loading="isFetchingParts"
                :suffix="rowSuffix(row, cuttingRows)"
                :error-messages="rowError('cuttingParts', index, 'partId')"
                hide-details="auto"
              />
            </v-col>
            <v-col cols="6" sm="3">
              <v-text-field
                v-model="row.usage"
                inputmode="decimal"
                :label="$t('label.usage_per_pair')"
                :error-messages="rowError('cuttingParts', index, 'usage')"
                hide-details="auto"
              />
            </v-col>
            <v-col cols="4" sm="3">
              <v-select
                v-model="row.usageUnit"
                :items="areaUnitItems"
                :label="$t('label.area_unit')"
                hide-details="auto"
              />
            </v-col>
            <v-col cols="2" sm="1" class="d-flex justify-end">
              <v-btn
                :icon="mdiClose"
                :aria-label="$t('btn.delete')"
                variant="text"
                color="error"
                @click="cuttingRows.splice(index, 1)"
              ></v-btn>
            </v-col>
          </v-row>
          <v-btn
            :prepend-icon="mdiPlus"
            color="primary"
            variant="tonal"
            class="mt-2"
            @click="addCuttingRow"
            >{{ $t('btn.add_cutting_part') }}</v-btn
          >
        </v-card-text>
      </v-card>

      <v-card variant="outlined" class="mt-4">
        <v-card-title class="text-subtitle-1">
          {{ $t('label.sized_parts') }}
        </v-card-title>
        <v-card-subtitle>{{ $t('label.sized_parts_hint') }}</v-card-subtitle>
        <v-card-text>
          <v-row
            v-for="(row, index) in sizedRows"
            :key="row.key"
            dense
            align="start"
          >
            <v-col cols="10" sm="11">
              <v-select
                :model-value="row.partId"
                @update:model-value="(id) => setRowPart(sizedRows, index, id)"
                :items="sizedPartItems"
                item-value="id"
                item-title="name"
                :label="$t('label.part')"
                :loading="isFetchingParts"
                :suffix="rowSuffix(row, sizedRows)"
                :error-messages="rowError('sizedParts', index, 'partId')"
                hide-details="auto"
              />
            </v-col>
            <v-col cols="2" sm="1" class="d-flex justify-end">
              <v-btn
                :icon="mdiClose"
                :aria-label="$t('btn.delete')"
                variant="text"
                color="error"
                @click="sizedRows.splice(index, 1)"
              ></v-btn>
            </v-col>
          </v-row>
          <v-alert
            v-if="partInBoth"
            type="warning"
            variant="tonal"
            density="compact"
            class="mt-2"
          >
            {{ $t('error.part_in_both_bom', { part: partInBoth }) }}
          </v-alert>
          <v-btn
            :prepend-icon="mdiPlus"
            color="primary"
            variant="tonal"
            class="mt-2"
            @click="addSizedRow"
            >{{ $t('btn.add_sized_part') }}</v-btn
          >
        </v-card-text>
      </v-card>
    </v-card-text>

    <v-card-actions>
      <v-spacer></v-spacer>
      <ActionDelete
        :loading="isDeleting"
        v-if="productGroupId"
        @click="executeDelete({ id: productGroupId })"
      ></ActionDelete>
      <ActionConfirm v-if="productGroupId" :loading="isUpdating">{{
        $t('btn.update')
      }}</ActionConfirm>
      <ActionConfirm v-else :loading="isCreating">{{
        $t('btn.create')
      }}</ActionConfirm>
    </v-card-actions>
  </v-form>

  <ActionEditItemDialog
    :dialogTitle="
      selectionId
        ? $t('page.product_category_edit')
        : $t('page.product_category_create')
    "
    v-model="dialogForm"
  >
    <ProductCategoryCreateForm
      @form-submit="handleDialogClose"
      :product-category-id="selectionId"
    ></ProductCategoryCreateForm>
  </ActionEditItemDialog>
</template>

<script setup lang="ts">
import { useAuthStore } from '@/stores/auth';
import { mdiClose, mdiPencil, mdiPlus } from '@mdi/js';
import { useMutation, useQuery } from 'villus';
import { useRoute } from 'vue-router';
import {
  AreaUnit,
  CreateProductGroupDocument,
  DeleteProductGroupDocument,
  GetPartsDocument,
  GetProductCategoriesDocument,
  GetProductGroupDocument,
  PartKind,
  UpdateProductGroupDocument,
} from '~/api/generated/types';
import { ProductGroupSchema } from '~/validation/schema';

const { t } = useI18n();
const route = useRoute();
const props = defineProps({
  productGroupId: {
    type: String,
  },
});
const productGroupId = (route.params.id as string) || props.productGroupId;
const emit = defineEmits(['form-submit']);
const dialogForm = ref(false);
const selectionId = ref('');

const authStore = useAuthStore();

const validationSchema = toTypedSchema(ProductGroupSchema);
const { handleSubmit, setValues, setFieldValue, errors } = useForm({
  validationSchema,
});
const skuNumeric = useField('skuNumeric');
const name = useField('name');
const productCategoryId = useField('productCategoryId');
const msrp = useField('msrp');

// Bill of materials rows. `order` tells repeated parts apart and stays stable
// while editing, because products' material choices are attached to it.
interface BomRow {
  key: number;
  partId: string | null;
  order: number;
}
interface CuttingRow extends BomRow {
  usage: string;
  usageUnit: AreaUnit;
}
let nextRowKey = 0;
const cuttingRows = ref<CuttingRow[]>([]);
const sizedRows = ref<BomRow[]>([]);

const { data: partsData, isFetching: isFetchingParts } = useQuery({
  query: GetPartsDocument,
  tags: [CACHE_PARTS],
});
// Each section offers parts defaulting to its kind (or to either kind).
const cuttingPartItems = computed(() =>
  partsForKind(
    partsData.value?.getParts,
    PartKind.Cutting,
    cuttingRows.value.map((row) => row.partId),
  ),
);
const sizedPartItems = computed(() =>
  partsForKind(
    partsData.value?.getParts,
    PartKind.Sized,
    sizedRows.value.map((row) => row.partId),
  ),
);

// A part can't be both cut and bought per size in one model (the server
// rejects it too); warn early with the part's name.
const partInBoth = computed(() => {
  const cutIds = new Set(cuttingRows.value.map((row) => row.partId));
  const clash = sizedRows.value.find(
    (row) => row.partId && cutIds.has(row.partId),
  );
  return clash
    ? partsData.value?.getParts.find((p) => p.id === clash.partId)?.name
    : undefined;
});

const areaUnitItems = computed(() =>
  Object.values(AreaUnit).map((unit) => ({
    value: unit,
    title: t(`area_unit.${unit}`),
  })),
);

function addCuttingRow() {
  const last = cuttingRows.value[cuttingRows.value.length - 1];
  cuttingRows.value.push({
    key: nextRowKey++,
    partId: null,
    order: 1,
    usage: '',
    usageUnit: last?.usageUnit ?? AreaUnit.Cm2,
  });
}

function addSizedRow() {
  sizedRows.value.push({ key: nextRowKey++, partId: null, order: 1 });
}

function setRowPart(rows: BomRow[], index: number, partId: string | null) {
  const row = rows[index];
  if (!row || row.partId === partId) return;
  row.partId = partId;
  row.order = partId
    ? nextBomLineOrder(
        partId,
        rows.filter((_, i) => i !== index),
      )
    : 1;
}

function rowSuffix(row: BomRow, rows: BomRow[]): string | undefined {
  if (!row.partId) return undefined;
  const label = bomLineLabel('', row, rows);
  return label ? label.trim() : undefined;
}

function rowError(
  list: 'cuttingParts' | 'sizedParts',
  index: number,
  field: string,
): string | undefined {
  const all = errors.value as Record<string, string | undefined>;
  return all[`${list}[${index}].${field}`] ?? all[`${list}.${index}.${field}`];
}

watch(
  cuttingRows,
  (rows) => {
    setFieldValue(
      'cuttingParts',
      rows.map((row) => ({
        partId: row.partId ?? '',
        order: row.order,
        usage: row.usage,
        usageUnit: row.usageUnit,
      })),
    );
  },
  { deep: true, immediate: true },
);
watch(
  sizedRows,
  (rows) => {
    setFieldValue(
      'sizedParts',
      rows.map((row) => ({ partId: row.partId ?? '', order: row.order })),
    );
  },
  { deep: true, immediate: true },
);

const snack = useSnackbarStore();
const {
  execute: executeCreate,
  error: createError,
  isFetching: isCreating,
} = useMutation(CreateProductGroupDocument, {
  onData(data) {
    emit('form-submit', data.createProductGroup.id);
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags: [CACHE_PRODUCT_GROUPS],
});
const {
  execute: executeUpdate,
  error: updateError,
  isFetching: isUpdating,
} = useMutation(UpdateProductGroupDocument, {
  onData(data) {
    emit('form-submit', data.updateProductGroup.id);
    snack.show(t('status.saved'), SnackColor.Success);
  },
  // Removing a BOM line also removes products' material choices for it.
  refetchTags: [
    CACHE_PRODUCT_GROUPS,
    CACHE_PRODUCT_GROUP,
    CACHE_PRODUCTS,
    CACHE_PRODUCT,
  ],
});
const {
  execute: executeFetchProductCategory,
  data,
  error: queryError,
  isFetching: isFetchingQuery,
} = useQuery({
  query: GetProductCategoriesDocument,
  tags: [CACHE_PRODUCT_CATEGORIES],
});
const {
  execute: executeDelete,
  isFetching: isDeleting,
  error: deleteError,
} = useMutation(DeleteProductGroupDocument, {
  refetchTags: [CACHE_PRODUCT_GROUPS, CACHE_PRODUCTS],
  onData(data) {
    if (data.deleteProductGroup) {
      emit('form-submit', null);
      snack.show(t('status.deleted'), SnackColor.Success);
    }
  },
});
const onSubmit = handleSubmit((data) => {
  if (productGroupId) {
    executeUpdate({
      id: productGroupId,
      data,
    });
  } else {
    executeCreate({ data });
  }
});

if (productGroupId) {
  useQuery({
    query: GetProductGroupDocument,
    variables: { id: productGroupId },
    onData(data) {
      const pg = data.getProductGroup;
      setValues({
        skuNumeric: pg.skuNumeric,
        name: pg.name,
        productCategoryId: pg.productCategory.id,
        msrp: pg.msrp,
      });
      cuttingRows.value = pg.cuttingParts.map((line) => ({
        key: nextRowKey++,
        partId: line.partId,
        order: line.order,
        usage: line.usage,
        usageUnit: line.usageUnit,
      }));
      sizedRows.value = pg.sizedParts.map((line) => ({
        key: nextRowKey++,
        partId: line.partId,
        order: line.order,
      }));
    },
    onError(err) {
      alert(`Get Product Group  Error -> ${err}`);
    },
    tags: [CACHE_PRODUCT_GROUP],
  });
}

function showDialogWithId(id: string) {
  dialogForm.value = true;
  selectionId.value = id;
}
function handleDialogClose(categoryId?: string | null) {
  const editedId = selectionId.value;
  dialogForm.value = false;
  selectionId.value = '';
  executeFetchProductCategory();

  if (categoryId) {
    productCategoryId.setValue(categoryId);
  } else if (
    categoryId === null &&
    editedId === String(productCategoryId.value.value ?? '')
  ) {
    productCategoryId.setValue(undefined);
  }
}

// Closing with the X leaves selectionId set otherwise, so the next "+ New"
// click would reopen the form in edit mode. Mirrors ProductCreateForm.
watch(dialogForm, (isOpen) => {
  if (!isOpen) {
    handleDialogClose();
  }
});
</script>
