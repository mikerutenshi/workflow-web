<template>
  <v-row v-if="error" class="flex-grow-0">
    <v-col>
      <v-alert type="error">
        {{ extractGraphQlError(error) }}
      </v-alert>
    </v-col>
  </v-row>

  <v-row>
    <v-col class="d-flex flex-column">
      <v-data-table
        :headers="headers"
        :items="items"
        :search="search"
        :loading="isFetching"
        item-value="id"
        hover
        fixed-header
        :height="`calc(100vh - 215px)`"
        :page="pageNo"
        :items-per-page="itemsPerPage"
      >
        <template #top>
          <v-text-field
            v-model="search"
            :label="$t('label.search')"
            :prepend-inner-icon="mdiMagnify"
            hide-details
            single-line
            density="compact"
            class="mx-4 my-2"
          ></v-text-field>
        </template>
        <template #loading>
          <v-skeleton-loader type="table-row@10"></v-skeleton-loader>
        </template>

        <template v-slot:item.gender="{ item }">
          {{ $t(renderGender(item.gender)) }}
        </template>

        <template v-slot:item.msrp="{ item }">
          {{ item.msrp != null ? formatRupiah(item.msrp) : '–' }}
        </template>

        <template v-slot:item.bomLineCount="{ item }">
          <v-chip v-if="item.bomLineCount" size="small" variant="tonal">
            {{ item.bomLineCount }}
          </v-chip>
          <v-chip v-else size="small" variant="tonal" color="warning">
            {{ $t('label.no_bom') }}
          </v-chip>
        </template>

        <template v-slot:item.actions="{ item }">
          <v-btn
            color="primary"
            :icon="mdiPencil"
            variant="text"
            @click="edit(item.id)"
          ></v-btn>
        </template>
      </v-data-table>
    </v-col>
  </v-row>

  <ActionEditItemDialog
    :dialogTitle="
      selectionId
        ? $t('page.product_group_edit')
        : $t('page.product_group_create')
    "
    v-model="dialog"
  >
    <ProductGroupCreateForm
      :key="selectionId ?? 'new'"
      :product-group-id="selectionId ?? undefined"
      @form-submit="
        dialog = false;
        execute();
      "
    ></ProductGroupCreateForm>
  </ActionEditItemDialog>
</template>

<script setup lang="ts">
import { mdiMagnify, mdiPencil } from '@mdi/js';
import { useQuery } from 'villus';
import type { VDataTable } from 'vuetify/components';
import { GetProductGroupsDocument } from '~/api/generated/types';
type ReadOnlyHeaders = VDataTable['$props']['headers'];

const { execute, data, isFetching, error } = useQuery({
  query: GetProductGroupsDocument,
  tags: [CACHE_PRODUCT_GROUPS],
});

const authStore = useAuthStore();
const clearanceLevel = authStore.user?.role.clearanceLevel ?? 99;
const { t } = useI18n();
const headers: ReadOnlyHeaders = [
  ...(clearanceLevel === 0 ? [{ title: t('label.id'), key: 'id' }] : []),
  { title: t('label.sku_numeric'), key: 'skuNumeric' },
  { title: t('label.product_name'), key: 'name' },
  { title: t('label.product_category'), key: 'category' },
  { title: t('label.gender'), key: 'gender' },
  { title: t('label.msrp'), key: 'msrp', align: 'end' },
  { title: t('label.bom_lines'), key: 'bomLineCount', align: 'end' },
  { title: '', key: 'actions', sortable: false, align: 'end' },
];
// Flattened so search and sorting work on the category columns too.
const items = computed(() =>
  (data.value?.getProductGroups ?? []).map((g) => ({
    id: g.id,
    skuNumeric: g.skuNumeric,
    name: g.name ?? '',
    category: g.productCategory.name,
    gender: g.productCategory.gender,
    msrp: g.msrp,
    bomLineCount: g.bomLines.length,
  })),
);
const search = ref('');
const pageNo = ref(1);
const itemsPerPage = ref(25);
const dialog = ref(false);
const selectionId = ref<string | null>(null);

function edit(id: string) {
  dialog.value = true;
  selectionId.value = id;
}

watch(dialog, (isOpen) => {
  if (!isOpen) {
    selectionId.value = null;
  }
});
</script>
