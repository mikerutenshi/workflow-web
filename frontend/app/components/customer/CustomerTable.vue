<template>
  <v-alert v-if="error" type="error" class="mb-4 flex-grow-0">
    {{ extractGraphQlError(error) }}
  </v-alert>

  <v-data-table
    :headers="headers"
    :items="data?.getCustomers"
    :search="search"
    :custom-filter="filterCustomer"
    :loading="isFetching"
    item-value="id"
    hover
    fixed-header
    :height="`calc(100vh - 215px)`"
    :items-per-page="50"
  >
    <template #top>
      <div class="d-flex align-center ga-4 mx-4 my-2">
        <v-text-field
          v-model="search"
          :label="$t('label.search')"
          :prepend-inner-icon="mdiMagnify"
          hide-details
          single-line
          density="compact"
          clearable
        ></v-text-field>
        <v-switch
          v-model="includeArchived"
          :label="$t('label.show_archived')"
          color="primary"
          density="compact"
          hide-details
          inset
          class="flex-grow-0"
        ></v-switch>
      </div>
    </template>
    <template #loading>
      <v-skeleton-loader type="table-row@10"></v-skeleton-loader>
    </template>

    <template #item.name="{ item }">
      {{ item.name }}
      <v-chip
        v-if="item.archived"
        size="x-small"
        variant="tonal"
        class="ml-1"
        >{{ $t('label.archived') }}</v-chip
      >
    </template>

    <template #item.city="{ item }">
      {{ [item.town, item.city].filter(Boolean).join(', ') }}
    </template>

    <template #item.phone="{ item }">
      <span class="text-no-wrap">{{ formatPhone(item.phone) }}</span>
    </template>

    <template #item.priceFormula="{ item }">
      {{ renderFormula(item.priceFormula) }}
    </template>

    <template #item.actions="{ item }">
      <v-btn
        v-if="clearanceLevel <= Role.Finance"
        color="primary"
        :icon="mdiPencil"
        variant="text"
        @click="edit(item.id)"
      ></v-btn>
    </template>
  </v-data-table>

  <ActionEditItemDialog
    :dialog-title="$t('page.customer_edit')"
    v-model="dialog"
  >
    <CustomerForm
      :key="selectedId ?? ''"
      :customer-id="selectedId"
      @form-submit="dialog = false"
    ></CustomerForm>
  </ActionEditItemDialog>
</template>

<script setup lang="ts">
import { mdiMagnify, mdiPencil } from '@mdi/js';
import { useQuery } from 'villus';
import type { VDataTable } from 'vuetify/components';
import {
  GetCustomersDocument,
  type CustomerFragmentFragment,
} from '~/api/generated/types';
type ReadOnlyHeaders = VDataTable['$props']['headers'];

const authStore = useAuthStore();
const clearanceLevel = authStore.user?.role.clearanceLevel ?? 99;
const { t } = useI18n();

const includeArchived = ref(false);
const { data, isFetching, error } = useQuery({
  query: GetCustomersDocument,
  variables: computed(() => ({ includeArchived: includeArchived.value })),
  tags: [CACHE_CUSTOMERS],
  cachePolicy: 'network-only',
});

const headers: ReadOnlyHeaders = [
  { title: t('label.name'), key: 'name' },
  { title: t('label.city'), key: 'city' },
  { title: t('label.address'), key: 'address', sortable: false },
  { title: t('label.phone'), key: 'phone', sortable: false },
  { title: t('label.price_formula'), key: 'priceFormula', sortable: false },
  {
    title: t('label.purchase_orders'),
    key: 'purchaseOrderCount',
    align: 'end',
  },
  { title: '', key: 'actions', sortable: false, align: 'end' },
];

const search = ref('');
// Town and city are searched too, so "Gombong" finds its shops.
function filterCustomer(
  _value: string,
  query: string,
  item?: { raw: CustomerFragmentFragment },
) {
  const c = item?.raw;
  if (!c) return false;
  const q = query.toLowerCase();
  // Phones are stored digits-only, so 0812-3456 finds 081234567890.
  const digits = normalizePhone(query);
  return (
    [c.name, c.city, c.town, c.address].some((v) =>
      v?.toLowerCase().includes(q),
    ) ||
    (/^\d{3,}$/.test(digits) && !!c.phone?.includes(digits))
  );
}

function renderFormula(f: CustomerFragmentFragment['priceFormula']) {
  if (!f) return '';
  return [
    f.multiplier ? `x ${Number(f.multiplier)}` : '',
    f.offset
      ? `${f.offset > 0 ? '+' : '-'} ${formatRupiah(Math.abs(f.offset))}`
      : '',
    ...f.profitMargins.map((d) => `-${Number(convertDecimalToPercent(d))}%`),
  ]
    .filter(Boolean)
    .join(' ');
}

const dialog = ref(false);
const selectedId = ref<string | null>(null);
function edit(id: string) {
  selectedId.value = id;
  dialog.value = true;
}
</script>
