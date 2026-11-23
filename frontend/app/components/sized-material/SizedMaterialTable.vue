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
        :items="data?.getSizedMaterials"
        :search="search"
        :loading="isFetching"
        item-value="id"
        hover
        fixed-header
        :height="`calc(100vh - 215px)`"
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

        <template v-slot:item.pricePerPair="{ item }">
          {{ formatRupiah(item.pricePerPair) }}
        </template>

        <template v-slot:item.sizes="{ item }">
          <div class="d-flex flex-wrap ga-1 py-1">
            <v-chip
              v-for="group in summarizeSizes(item.sizes)"
              :key="group.gender"
              size="small"
            >
              {{ group.ranges }} ({{ $t(renderGender(group.gender)) }})
            </v-chip>
            <span v-if="!item.sizes.length" class="text-medium-emphasis">
              {{ $t('label.no_sizes') }}
            </span>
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
      selectionId
        ? $t('page.sized_material_edit')
        : $t('page.sized_material_create')
    "
    v-model="dialog"
  >
    <SizedMaterialCreateForm
      :sized-material-id="selectionId"
      @form-submit="
        dialog = false;
        execute();
      "
    ></SizedMaterialCreateForm>
  </ActionEditItemDialog>
</template>

<script setup lang="ts">
import { mdiMagnify, mdiPencil } from '@mdi/js';
import { useQuery } from 'villus';
import type { VDataTable } from 'vuetify/components';
import { GetSizedMaterialsDocument } from '~/api/generated/types';
type ReadOnlyHeaders = VDataTable['$props']['headers'];

const { execute, data, isFetching, error } = useQuery({
  query: GetSizedMaterialsDocument,
  tags: [CACHE_SIZED_MATERIALS],
});

const authStore = useAuthStore();
const clearanceLevel = authStore.user?.role.clearanceLevel ?? 99;
const { t } = useI18n();
const headers: ReadOnlyHeaders = [
  ...(clearanceLevel === 0 ? [{ title: t('label.id'), key: 'id' }] : []),
  { title: t('label.code'), key: 'code' },
  { title: t('label.name'), key: 'name' },
  { title: t('label.price_per_pair'), key: 'pricePerPair', align: 'end' },
  { title: t('label.available_sizes'), key: 'sizes', sortable: false },
  { title: '', key: 'actions', sortable: false, align: 'end' },
];
const search = ref('');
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
