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
          {{ $t('label.bill_of_materials') }}
        </v-card-title>
        <v-card-subtitle>{{ $t('label.bill_of_materials_hint') }}</v-card-subtitle>
        <v-card-text>
          <v-row
            v-for="(row, index) in bomRows"
            :key="row.key"
            dense
            align="start"
          >
            <v-col cols="12" sm="5">
              <v-select
                :model-value="row.partId"
                @update:model-value="(id) => setRowPart(index, id)"
                :items="partItemsFor(index)"
                item-value="id"
                item-title="name"
                :label="$t('label.part')"
                :loading="isFetchingParts"
                :suffix="rowSuffix(row)"
                :error-messages="rowError(index, 'partId')"
                hide-details="auto"
              />
            </v-col>
            <v-col cols="6" sm="3">
              <v-text-field
                v-model="row.quantity"
                inputmode="decimal"
                :label="$t('label.quantity_per_pair')"
                :error-messages="rowError(index, 'quantity')"
                hide-details="auto"
              />
            </v-col>
            <v-col cols="4" sm="3">
              <v-select
                v-model="row.unit"
                :items="unitItems"
                :label="$t('label.material_unit')"
                hide-details="auto"
              />
            </v-col>
            <v-col cols="2" sm="1" class="d-flex justify-end">
              <v-btn
                :icon="mdiClose"
                :aria-label="$t('btn.delete')"
                variant="text"
                color="error"
                @click="bomRows.splice(index, 1)"
              ></v-btn>
            </v-col>
          </v-row>
          <v-btn
            :prepend-icon="mdiPlus"
            color="primary"
            variant="tonal"
            class="mt-2"
            @click="addRow"
            >{{ $t('btn.add_bom_line') }}</v-btn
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
  CreateProductGroupDocument,
  DeleteProductGroupDocument,
  GetMaterialsDocument,
  GetPartsDocument,
  MaterialUnit,
  GetProductCategoriesDocument,
  GetProductGroupDocument,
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
  quantity: string;
  unit: MaterialUnit;
}
let nextRowKey = 0;
const bomRows = ref<BomRow[]>([]);

const { data: partsData, isFetching: isFetchingParts } = useQuery({
  query: GetPartsDocument,
  tags: [CACHE_PARTS],
});
const partItems = computed(() => partsData.value?.getParts ?? []);
// A part that isn't repeatable is offered only to the row that has it (or to
// any row while no row has it): one Outsole line per group.
function partItemsFor(index: number) {
  const usedElsewhere = new Set(
    bomRows.value.filter((_, i) => i !== index).map((row) => row.partId),
  );
  return partItems.value.filter(
    (part) => part.isRepeatable || !usedElsewhere.has(part.id),
  );
}

const unitItems = computed(() =>
  MATERIAL_UNIT_ORDER.map((value) => ({
    value,
    title: t(`material_unit.${value}`),
  })),
);

// Picking a part suggests the unit most of its materials are sold in
// (Outsole → pair, Velcro → cm, Eyelets → pcs); a pair line starts at 1.
const { data: materialsData } = useQuery({
  query: GetMaterialsDocument,
  tags: [CACHE_MATERIALS],
});
function usualUnit(partId: string): MaterialUnit | undefined {
  const counts = new Map<MaterialUnit, number>();
  for (const m of materialsData.value?.getMaterials ?? []) {
    if (m.parts.some((part) => part.id === partId)) {
      counts.set(m.unit, (counts.get(m.unit) ?? 0) + 1);
    }
  }
  let best: MaterialUnit | undefined;
  for (const [unit, n] of counts) {
    if (!best || n > (counts.get(best) ?? 0)) best = unit;
  }
  return best;
}
function applyPartDefaults(row: BomRow) {
  const unit = row.partId ? usualUnit(row.partId) : undefined;
  if (!unit) return;
  row.unit = unit;
  if (unit === MaterialUnit.Pair && !row.quantity) row.quantity = '1';
}

// A new row starts with the area unit used last (most lines are cut).
function lastAreaUnit(): MaterialUnit {
  const row = [...bomRows.value]
    .reverse()
    .find((r) => unitDimension(r.unit) === 'area');
  return row?.unit ?? MaterialUnit.Sqft;
}

function addRow() {
  bomRows.value.push({
    key: nextRowKey++,
    partId: null,
    order: 1,
    quantity: '',
    unit: lastAreaUnit(),
  });
}

function setRowPart(index: number, partId: string | null) {
  const row = bomRows.value[index];
  if (!row || row.partId === partId) return;
  row.partId = partId;
  row.order = partId
    ? nextBomLineOrder(
        partId,
        bomRows.value.filter((_, i) => i !== index),
      )
    : 1;
  applyPartDefaults(row);
}

function rowSuffix(row: BomRow): string | undefined {
  if (!row.partId) return undefined;
  const label = bomLineLabel('', row, bomRows.value);
  return label ? label.trim() : undefined;
}

function rowError(index: number, field: string): string | undefined {
  const all = errors.value as Record<string, string | undefined>;
  return all[`bomLines[${index}].${field}`] ?? all[`bomLines.${index}.${field}`];
}

watch(
  bomRows,
  (rows) => {
    setFieldValue(
      'bomLines',
      rows.map((row) => ({
        partId: row.partId ?? '',
        order: row.order,
        quantity: row.quantity,
        unit: row.unit,
      })),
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
      bomRows.value = pg.bomLines.map((line) => ({
        key: nextRowKey++,
        partId: line.partId,
        order: line.order,
        quantity: line.quantity,
        unit: line.unit,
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
