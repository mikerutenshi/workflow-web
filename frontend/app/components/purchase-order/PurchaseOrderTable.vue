<template>
  <v-alert v-if="error" type="error" class="mb-4 flex-grow-0">
    {{ extractGraphQlError(error) }}
  </v-alert>

  <v-data-table
    :headers="headers"
    :items="rows"
    :search="search"
    :custom-filter="filterRow"
    :loading="isFetching"
    item-value="id"
    hover
    fixed-header
    :height="`calc(100vh - 215px)`"
    :items-per-page="50"
    :sort-by="[{ key: 'date', order: 'desc' }]"
    @click:row="(_: unknown, { item }: { item: Row }) => edit(item.id)"
  >
    <template #top>
      <v-row class="mx-2 my-1" dense>
        <v-col cols="12" md="4">
          <v-text-field
            v-model="search"
            :label="$t('label.search')"
            :prepend-inner-icon="mdiMagnify"
            hide-details
            density="compact"
            clearable
          ></v-text-field>
        </v-col>
        <v-col cols="12" md="4">
          <v-autocomplete
            v-model="customerId"
            :label="$t('label.customer')"
            :items="customersData?.getCustomers"
            item-value="id"
            item-title="name"
            hide-details
            density="compact"
            clearable
            auto-select-first
          ></v-autocomplete>
        </v-col>
        <v-col cols="12" md="4">
          <v-select
            v-model="status"
            :label="$t('label.status')"
            :items="statusItems"
            hide-details
            density="compact"
          ></v-select>
        </v-col>
      </v-row>
    </template>
    <template #loading>
      <v-skeleton-loader type="table-row@10"></v-skeleton-loader>
    </template>

    <template #item.date="{ item }">
      {{ adapter.format(item.date, 'keyboardDate') }}
    </template>

    <template #item.customer="{ item }">
      {{ item.customer.name }}
      <div class="text-caption text-medium-emphasis">
        {{
          [item.customer.town, item.customer.city].filter(Boolean).join(', ')
        }}
      </div>
    </template>

    <template #item.dueDate="{ item }">
      <span :class="{ 'text-error': item.isLate }">
        {{ item.dueDate ? adapter.format(item.dueDate, 'keyboardDate') : '' }}
      </span>
    </template>

    <template #item.produced="{ item }">
      <div class="d-flex align-center ga-2">
        <v-progress-linear
          :model-value="item.ordered ? (100 * item.produced) / item.ordered : 0"
          :buffer-value="item.ordered ? (100 * item.planned) / item.ordered : 0"
          color="success"
          height="6"
          rounded
          style="min-width: 60px"
        ></v-progress-linear>
        <span class="text-no-wrap">{{ item.produced }}/{{ item.ordered }}</span>
      </div>
    </template>

    <template #item.amount="{ item }">
      {{ formatRupiah(item.amount) }}
    </template>

    <template #item.status="{ item }">
      <v-chip
        size="small"
        variant="tonal"
        :color="PO_STATUS_COLOR[item.status]"
      >
        {{ $t(renderPoStatus(item.status)) }}
      </v-chip>
    </template>
  </v-data-table>

  <ActionEditItemDialog :dialog-title="dialogTitle" v-model="dialog">
    <PurchaseOrderForm
      :key="selectedId ?? ''"
      :purchase-order-id="selectedId"
      @form-submit="dialog = false"
    ></PurchaseOrderForm>
  </ActionEditItemDialog>
</template>

<script setup lang="ts">
import { mdiMagnify } from '@mdi/js';
import dayjs from 'dayjs';
import { useQuery } from 'villus';
import { useDate } from 'vuetify';
import type { VDataTable } from 'vuetify/components';
import {
  GetCustomersDocument,
  GetPurchaseOrdersDocument,
  PoStatus,
} from '~/api/generated/types';
type ReadOnlyHeaders = VDataTable['$props']['headers'];

const { t } = useI18n();
const adapter = useDate();

const ALL = 'ALL';
const status = ref<PoStatus | typeof ALL>(PoStatus.Open);
const statusItems = computed(() => [
  { title: t('label.all'), value: ALL },
  ...Object.values(PoStatus).map((s) => ({
    title: t(renderPoStatus(s)),
    value: s,
  })),
]);
const customerId = ref<string | null>(null);

const { data, isFetching, error } = useQuery({
  query: GetPurchaseOrdersDocument,
  variables: computed(() => ({
    customerId: customerId.value,
    status: status.value === ALL ? null : status.value,
  })),
  tags: [CACHE_PURCHASE_ORDERS],
  cachePolicy: 'network-only',
});
const { data: customersData } = useQuery({
  query: GetCustomersDocument,
  variables: { includeArchived: true },
  tags: [CACHE_CUSTOMERS],
});

const today = dayjs().startOf('day');
const rows = computed(() =>
  (data.value?.getPurchaseOrders ?? []).map((po) => {
    let ordered = 0;
    let planned = 0;
    let produced = 0;
    // Null until a line has a price (its shoe group has an MSRP).
    let amount: number | null = null;
    for (const item of po.items) {
      const qty = item.itemSizes.reduce((n, s) => n + s.quantity, 0);
      ordered += qty;
      planned += item.itemSizes.reduce(
        (n, s) => n + Math.min(s.planned, s.quantity),
        0,
      );
      produced += item.itemSizes.reduce(
        (n, s) => n + Math.min(s.produced, s.quantity),
        0,
      );
      if (item.price != null) {
        amount =
          (amount ?? 0) +
          Math.round(computeDiscounted(item.price, item.discounts)) * qty;
      }
    }
    return {
      ...po,
      ordered,
      planned,
      produced,
      amount,
      isLate:
        po.status === PoStatus.Open &&
        !!po.dueDate &&
        dayjs(po.dueDate).isBefore(today),
    };
  }),
);
type Row = (typeof rows.value)[number];

const headers: ReadOnlyHeaders = [
  { title: t('label.po_no'), key: 'poNo' },
  { title: t('label.date'), key: 'date' },
  { title: t('label.customer'), key: 'customer', sortable: false },
  { title: t('label.customer_ref'), key: 'customerRef' },
  { title: t('label.due_date'), key: 'dueDate' },
  { title: t('label.produced'), key: 'produced', sortable: false },
  { title: t('label.amount'), key: 'amount', align: 'end' },
  { title: t('label.status'), key: 'status' },
];

const search = ref('');
function filterRow(_value: string, query: string, item?: { raw: Row }) {
  const po = item?.raw;
  if (!po) return false;
  const q = query.toLowerCase();
  return [
    po.poNo,
    po.customerRef,
    po.customer.name,
    po.customer.town,
    po.customer.city,
    ...po.items.map((i) => i.product.sku),
  ].some((v) => v?.toLowerCase().includes(q));
}

const dialog = ref(false);
const selectedId = ref<string | null>(null);
const dialogTitle = computed(() =>
  selectedId.value
    ? t('page.purchase_order_edit')
    : t('page.purchase_order_create'),
);
function edit(id: string) {
  selectedId.value = id;
  dialog.value = true;
}
</script>
