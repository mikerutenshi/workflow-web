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
        :items="filteredItems"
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
          <div class="d-flex flex-wrap ga-2 mx-4 my-2">
            <v-text-field
              v-model="search"
              :label="$t('label.search')"
              :prepend-inner-icon="mdiMagnify"
              hide-details
              single-line
              density="compact"
              style="min-width: 200px"
            ></v-text-field>
            <v-select
              v-model="partFilter"
              :items="partOptions"
              item-value="id"
              item-title="name"
              :label="$t('label.filter_by_part')"
              hide-details
              clearable
              density="compact"
              style="max-width: 260px; min-width: 180px"
            ></v-select>
          </div>
        </template>
        <template #loading>
          <v-skeleton-loader type="table-row@10"></v-skeleton-loader>
        </template>

        <template v-slot:item.unit="{ item }">
          {{ $t(`material_unit.${item.unit}`) }}
          <v-chip v-if="item.isPerSize" size="x-small" class="ml-1" variant="tonal">
            {{ $t('label.per_shoe_size') }}
          </v-chip>
        </template>

        <template v-slot:item.pricePerUnit="{ item }">
          <span v-if="item.pricePerUnit != null">
            {{ formatRupiah(item.pricePerUnit) }} /
            {{ $t(`material_unit.${item.unit}`) }}
          </span>
          <v-chip v-else size="small" variant="tonal" color="warning">
            {{ $t('label.price_not_set') }}
          </v-chip>
        </template>

        <template v-slot:item.parts="{ item }">
          <div class="d-flex flex-wrap ga-1 py-1">
            <v-chip v-for="part in item.parts" :key="part.id" size="small">
              {{ part.name }}
            </v-chip>
          </div>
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
      selectionId ? $t('page.material_edit') : $t('page.material_create')
    "
    v-model="dialog"
  >
    <MaterialCreateForm
      :material-id="selectionId"
      @form-submit="
        dialog = false;
        execute();
      "
    ></MaterialCreateForm>
  </ActionEditItemDialog>
</template>

<script setup lang="ts">
import { mdiMagnify, mdiPencil } from '@mdi/js';
import { useQuery } from 'villus';
import type { VDataTable } from 'vuetify/components';
import { GetMaterialsDocument } from '~/api/generated/types';
type ReadOnlyHeaders = VDataTable['$props']['headers'];

const { execute, data, isFetching, error } = useQuery({
  query: GetMaterialsDocument,
  tags: [CACHE_MATERIALS],
});

const authStore = useAuthStore();
const clearanceLevel = authStore.user?.role.clearanceLevel ?? 99;
const { t } = useI18n();
const headers: ReadOnlyHeaders = [
  ...(clearanceLevel === 0 ? [{ title: t('label.id'), key: 'id' }] : []),
  { title: t('label.name'), key: 'name' },
  { title: t('label.used_for'), key: 'parts', sortable: false },
  { title: t('label.material_unit'), key: 'unit' },
  { title: t('label.price_per_unit'), key: 'pricePerUnit', align: 'end' },
  { title: '', key: 'actions', sortable: false, align: 'end' },
];
const search = ref('');
// Part filter: only parts some material is used for.
const partFilter = ref<string | null>(null);
const partOptions = computed(() => {
  const seen = new Map<string, { id: string; name: string }>();
  for (const m of data.value?.getMaterials ?? []) {
    for (const part of m.parts) seen.set(part.id, part);
  }
  return [...seen.values()];
});
const filteredItems = computed(() =>
  (data.value?.getMaterials ?? []).filter(
    (m) =>
      !partFilter.value || m.parts.some((part) => part.id === partFilter.value),
  ),
);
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
