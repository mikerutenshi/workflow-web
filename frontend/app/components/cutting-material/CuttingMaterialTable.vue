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
        :items="data?.getCuttingMaterials"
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

        <template v-slot:item.pricePerUnit="{ item }">
          {{ formatRupiah(item.pricePerUnit) }} /
          {{ $t(`area_unit.${item.areaUnit}`) }}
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
        ? $t('page.cutting_material_edit')
        : $t('page.cutting_material_create')
    "
    v-model="dialog"
  >
    <CuttingMaterialCreateForm
      :cutting-material-id="selectionId"
      @form-submit="
        dialog = false;
        execute();
      "
    ></CuttingMaterialCreateForm>
  </ActionEditItemDialog>
</template>

<script setup lang="ts">
import { mdiMagnify, mdiPencil } from '@mdi/js';
import { useQuery } from 'villus';
import type { VDataTable } from 'vuetify/components';
import { GetCuttingMaterialsDocument } from '~/api/generated/types';
type ReadOnlyHeaders = VDataTable['$props']['headers'];

const { execute, data, isFetching, error } = useQuery({
  query: GetCuttingMaterialsDocument,
  tags: [CACHE_CUTTING_MATERIALS],
});

const authStore = useAuthStore();
const clearanceLevel = authStore.user?.role.clearanceLevel ?? 99;
const { t } = useI18n();
const headers: ReadOnlyHeaders = [
  ...(clearanceLevel === 0 ? [{ title: t('label.id'), key: 'id' }] : []),
  { title: t('label.code'), key: 'code' },
  { title: t('label.name'), key: 'name' },
  { title: t('label.price_per_unit'), key: 'pricePerUnit', align: 'end' },
  { title: '', key: 'actions', sortable: false, align: 'end' },
];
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
