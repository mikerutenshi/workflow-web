<template>
  <v-form @submit.prevent="onSubmit">
    <v-card-text>
      <v-alert v-if="anyError" type="error" class="mb-4">
        {{ extractGraphQlError(anyError) }}
      </v-alert>
      <v-alert
        v-if="po && po.status !== PoStatus.Open"
        type="info"
        variant="tonal"
        class="mb-4"
      >
        {{ $t('label.po_locked', { status: $t(renderPoStatus(po.status)) }) }}
        <div v-if="po.status === PoStatus.Closed && po.closeReason">
          {{ $t('label.closed_short_reason', { reason: po.closeReason }) }}
        </div>
      </v-alert>

      <v-row>
        <v-col cols="12" md="4">
          <v-text-field
            :label="$t('label.po_no')"
            :model-value="po?.poNo ?? nextPoNo ?? ''"
            :loading="!po && isFetchingPoNo"
            :hint="po ? undefined : $t('label.assigned_on_save')"
            :persistent-hint="!po"
            readonly
            variant="plain"
          ></v-text-field>
        </v-col>
        <v-col cols="12" md="4">
          <ActionPickDate
            :label="$t('label.date')"
            v-model="date.value.value"
            :readonly="isLocked"
            :error-messages="date.errorMessage.value"
          ></ActionPickDate>
        </v-col>
        <v-col cols="12" md="4" class="d-flex align-start">
          <ActionPickDate
            :label="$t('label.due_date')"
            v-model="dueDateText"
            :readonly="isLocked"
            :error-messages="dueDate.errorMessage.value"
            class="flex-grow-1"
          ></ActionPickDate>
          <v-btn
            v-if="dueDateText && !isLocked"
            :icon="mdiClose"
            variant="text"
            size="small"
            class="mt-2"
            :aria-label="$t('btn.clear')"
            @click="dueDateText = ''"
          ></v-btn>
        </v-col>
      </v-row>

      <v-row>
        <v-col cols="12" md="8">
          <v-autocomplete
            :label="$t('label.customer')"
            auto-select-first
            item-value="id"
            item-title="name"
            :items="customerItems"
            :loading="isFetchingCustomers"
            :readonly="isLocked"
            v-model="customerId.value.value"
            :error-messages="customerId.errorMessage.value"
          >
            <template #item="{ props: itemProps, item }">
              <v-list-item
                v-bind="itemProps"
                :subtitle="[item.town, item.city].filter(Boolean).join(', ')"
              ></v-list-item>
            </template>
          </v-autocomplete>
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            :label="$t('label.customer_ref')"
            v-model="customerRef.value.value"
            :readonly="isLocked"
            :error-messages="customerRef.errorMessage.value"
            clearable
          ></v-text-field>
        </v-col>
      </v-row>

      <v-card
        v-for="(line, index) in lines"
        :key="line.key"
        variant="outlined"
        class="mb-4"
      >
        <v-card-text>
          <v-row>
            <v-col cols="12" md="6">
              <v-autocomplete
                :label="$t('label.product')"
                auto-select-first
                item-value="id"
                item-title="sku"
                :items="productItems(line)"
                :loading="isFetchingProducts"
                :readonly="isLocked || line.hasWorks"
                :hint="line.hasWorks ? $t('label.po_line_has_works') : ''"
                :persistent-hint="line.hasWorks"
                v-model="line.productId"
                :error-messages="lineError(index, 'productId')"
                @update:model-value="onProductChange(line)"
              >
                <template #item="{ props: itemProps, item }">
                  <v-list-item
                    v-bind="itemProps"
                    :subtitle="
                      [
                        item.productGroup.productCategory.name,
                        $t(
                          renderGender(
                            item.productGroup.productCategory.gender,
                          ),
                        ),
                        item.productGroup.name,
                      ]
                        .filter(Boolean)
                        .join(' | ')
                    "
                  ></v-list-item>
                </template>
              </v-autocomplete>
            </v-col>
            <v-col cols="12" md="3">
              <v-text-field
                :label="$t('label.discounts_chain')"
                :hint="$t('label.discounts_chain_hint')"
                v-model="line.discountText"
                :readonly="isLocked"
                suffix="%"
                :error-messages="lineError(index, 'discounts')"
              ></v-text-field>
            </v-col>
            <v-col cols="12" md="3" class="d-flex align-start">
              <div class="flex-grow-1 text-right pt-2">
                <div class="text-caption text-medium-emphasis">
                  {{ $t('label.price_per_pair') }}
                </div>
                <template v-if="line.price != null">
                  <div
                    v-if="netPrice(line) !== line.price"
                    class="text-caption text-decoration-line-through"
                  >
                    {{ formatRupiah(line.price) }}
                  </div>
                  <div class="text-body-1 font-weight-medium">
                    {{ formatRupiah(netPrice(line)) }}
                  </div>
                </template>
                <div v-else class="text-caption">
                  {{
                    line.priceKnown
                      ? $t('label.no_msrp')
                      : $t('label.priced_on_save')
                  }}
                </div>
              </div>
              <v-btn
                v-if="!isLocked && !line.hasWorks"
                :icon="mdiDelete"
                variant="text"
                color="secondary"
                :aria-label="$t('btn.delete')"
                @click="lines.splice(index, 1)"
              ></v-btn>
            </v-col>
          </v-row>

          <div v-if="line.productId" class="d-flex flex-wrap ga-2">
            <div
              v-for="cell in line.sizes"
              :key="cell.sizeId"
              class="size-cell"
            >
              <v-text-field
                :label="cell.eu"
                v-model.number="cell.quantity"
                type="number"
                min="0"
                density="compact"
                hide-details
                :readonly="isLocked"
              ></v-text-field>
              <div
                v-if="cell.planned || cell.produced"
                class="text-caption text-medium-emphasis text-center"
                :title="$t('label.produced_of_planned')"
              >
                {{ cell.produced }}/{{ cell.planned }}
              </div>
            </div>
            <div
              v-if="lineQty(line)"
              class="align-self-center text-body-2 ml-2"
            >
              = {{ $t('label.pairs', lineQty(line)) }}
            </div>
            <v-spacer></v-spacer>
            <v-btn
              v-if="line.id && line.toPlan && po?.status === PoStatus.Open"
              class="align-self-center"
              variant="tonal"
              color="primary"
              size="small"
              :prepend-icon="mdiFactory"
              @click="openWorkDialog(line.id)"
              >{{ $t('btn.make_work_order') }} ({{ line.toPlan }})</v-btn
            >
          </div>
          <div
            v-if="lineError(index, 'itemSizes')"
            class="text-caption text-error mt-1"
          >
            {{ $t('label.po_line_needs_quantity') }}
          </div>
        </v-card-text>
      </v-card>

      <div class="d-flex align-center mb-4">
        <v-btn
          v-if="!isLocked"
          :prepend-icon="mdiPlus"
          color="primary"
          variant="tonal"
          :disabled="!customerId.value.value"
          @click="addLine()"
          >{{ $t('btn.add_product') }}</v-btn
        >
        <span
          v-if="errors['items'] && !lines.length"
          class="text-caption text-error ml-4"
          >{{ $t('label.po_needs_line') }}</span
        >
        <v-spacer></v-spacer>
        <div class="text-right">
          <div class="text-body-2">
            {{ $t('label.total') }}: {{ $t('label.pairs', totalQty) }}
          </div>
          <div v-if="totalAmount" class="text-body-1 font-weight-medium">
            {{ formatRupiah(totalAmount) }}
          </div>
        </div>
      </div>

      <v-textarea
        :label="$t('label.note')"
        v-model="note.value.value"
        :readonly="isLocked"
        :error-messages="note.errorMessage.value"
        rows="2"
        counter="255"
        clearable
      ></v-textarea>
    </v-card-text>

    <v-card-actions class="flex-wrap ga-2">
      <template v-if="po">
        <ActionDelete
          :loading="isDeleting"
          :item-title="po.poNo"
          @click="executeDelete({ id: po.id })"
        ></ActionDelete>
        <template v-if="po.status === PoStatus.Open">
          <v-tooltip
            :text="cancelBlock ?? undefined"
            :disabled="!cancelBlock"
            location="top"
          >
            <template v-slot:activator="{ props: tip }">
              <span v-bind="tip">
                <v-btn
                  variant="tonal"
                  color="secondary"
                  :disabled="!!cancelBlock"
                  :loading="isSettingStatus"
                  @click="setStatus(PoStatus.Canceled)"
                  >{{ $t('btn.cancel_order') }}</v-btn
                >
              </span>
            </template>
          </v-tooltip>
          <v-tooltip
            :text="closeBlock ?? undefined"
            :disabled="!closeBlock"
            location="top"
          >
            <template v-slot:activator="{ props: tip }">
              <span v-bind="tip">
                <v-btn
                  variant="tonal"
                  :disabled="!!closeBlock"
                  :loading="isSettingStatus"
                  @click="onClose"
                  >{{
                    progress.isFullyProduced
                      ? $t('btn.close_order')
                      : $t('btn.close_short')
                  }}</v-btn
                >
              </span>
            </template>
          </v-tooltip>
        </template>
        <v-btn
          v-else
          variant="tonal"
          :loading="isSettingStatus"
          @click="setStatus(PoStatus.Open)"
          >{{ $t('btn.reopen_order') }}</v-btn
        >
      </template>
      <v-spacer></v-spacer>
      <ActionConfirm
        v-if="!isLocked"
        :loading="isCreating || isUpdating || isPreviewing"
        >{{ po ? $t('btn.update') : $t('btn.create') }}</ActionConfirm
      >
    </v-card-actions>
  </v-form>

  <v-dialog v-model="closeDialog.isVisible" max-width="520">
    <v-card :title="$t('btn.close_short')">
      <v-card-text>
        <v-alert v-if="statusError" type="error" class="mb-4">
          {{ extractGraphQlError(statusError) }}
        </v-alert>
        <p class="text-body-2 mb-4">{{ $t('label.close_short_explain') }}</p>
        <v-textarea
          v-model="closeDialog.reason"
          :label="$t('label.close_reason')"
          :counter="255"
          :maxlength="255"
          rows="2"
          auto-grow
          autofocus
        ></v-textarea>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn @click="closeDialog.isVisible = false">{{
          $t('btn.cancel')
        }}</v-btn>
        <v-btn
          color="primary"
          :disabled="!closeDialog.reason.trim()"
          :loading="isSettingStatus"
          @click="confirmCloseShort"
          >{{ $t('btn.close_short') }}</v-btn
        >
      </v-card-actions>
    </v-card>
  </v-dialog>

  <ActionEditItemDialog
    :dialog-title="$t('page.work_create')"
    v-model="workDialog.isVisible"
  >
    <WorkCreateForm
      :key="workDialog.key"
      :purchase-order-item-id="workDialog.lineId ?? undefined"
      @form-submit="workDialog.isVisible = false"
    ></WorkCreateForm>
  </ActionEditItemDialog>
</template>

<style scoped lang="sass">
.size-cell
  width: 72px
</style>

<script setup lang="ts">
import { mdiClose, mdiDelete, mdiFactory, mdiPlus } from '@mdi/js';
import dayjs from 'dayjs';
import { useMutation, useQuery } from 'villus';
import {
  CreatePurchaseOrderDocument,
  DeletePurchaseOrderDocument,
  Gender,
  GetCustomersDocument,
  GetProductsDocument,
  GetPurchaseOrderDocument,
  GeneratePoNoDocument,
  GetSizesDocument,
  PoStatus,
  PreviewPurchaseOrderPricesDocument,
  SetPurchaseOrderStatusDocument,
  UpdatePurchaseOrderDocument,
  type PurchaseOrderFragmentFragment,
} from '~/api/generated/types';
import { PurchaseOrderSchema } from '~/validation/schema';

const props = defineProps<{ purchaseOrderId?: string | null }>();
const emit = defineEmits(['form-submit']);
const { t } = useI18n();
const snack = useSnackbarStore();

type SizeCell = {
  sizeId: string;
  eu: string;
  quantity: number | '';
  planned: number;
  produced: number;
};
type Line = {
  key: number;
  id: string | null; // saved line
  productId: string | null;
  discountText: string; // "10 + 5"
  price: number | null;
  // The price is known: saved, or previewed for the current shoe, customer
  // and discounts. Unknown shows "Priced on save".
  priceKnown: boolean;
  // The product the line was saved with (null for a new line). The server
  // matches lines by product, so a changed product is priced as new.
  savedProductId: string | null;
  hasWorks: boolean;
  // Saved pairs not yet in any work order.
  toPlan: number;
  sizes: SizeCell[];
};

const { handleSubmit, setValues, setFieldValue, errors, submitCount } = useForm(
  {
    validationSchema: toTypedSchema(PurchaseOrderSchema),
    initialValues: {
      date: dayjs().startOf('day').toISOString(),
      dueDate: null,
      // Lines live in `lines` below and are copied in as they change.
      items: [] as never,
    },
  },
);
const date = useField<string>('date');
const dueDate = useField<string | null>('dueDate');
const customerId = useField<string>('customerId');
const customerRef = useField<string | null>('customerRef');
const note = useField<string | null>('note');

const dueDateText = computed({
  get: () => dueDate.value.value ?? '',
  set: (v: string) => dueDate.setValue(v || null),
});

const po = ref<PurchaseOrderFragmentFragment | null>(null);
const isLocked = computed(
  () => !!po.value && po.value.status !== PoStatus.Open,
);
const lines = ref<Line[]>([]);
let nextKey = 0;

// --- Reference data -------------------------------------------------------

const { data: customersData, isFetching: isFetchingCustomers } = useQuery({
  query: GetCustomersDocument,
  variables: { includeArchived: false },
  tags: [CACHE_CUSTOMERS],
});
const { data: productsData, isFetching: isFetchingProducts } = useQuery({
  query: GetProductsDocument,
  tags: [CACHE_PRODUCTS],
});
const { data: sizesData } = useQuery({
  query: GetSizesDocument,
  tags: [CACHE_SIZES],
});

// An archived customer stays visible on its own old orders.
const customerItems = computed(() => {
  const list = customersData.value?.getCustomers ?? [];
  const own = po.value?.customer;
  return own && !list.some((c) => c.id === own.id) ? [own, ...list] : list;
});
const customer = computed(() =>
  customersData.value?.getCustomers.find(
    (c) => c.id === customerId.value.value,
  ),
);
const defaultDiscountText = () =>
  (customer.value?.priceFormula?.profitMargins ?? [])
    .map((d) => Number(convertDecimalToPercent(d)))
    .join(' + ');

// A product can be on an order once; hide those already on another line.
function productItems(line: Line) {
  const taken = new Set(
    lines.value.filter((l) => l !== line).map((l) => l.productId),
  );
  return (productsData.value?.getProducts ?? []).filter(
    (p) => !taken.has(p.id),
  );
}

function sizesFor(productId: string | null) {
  const product = productsData.value?.getProducts.find(
    (p) => p.id === productId,
  );
  const gender = product?.productGroup.productCategory.gender;
  const all = sizesData.value?.getSizes ?? [];
  return gender === Gender.Men || gender === Gender.Women
    ? all.filter((s) => s.gender === gender)
    : all;
}

// --- Lines ---------------------------------------------------------------

function addLine() {
  lines.value.push({
    key: nextKey++,
    id: null,
    productId: null,
    discountText: defaultDiscountText(),
    price: null,
    priceKnown: false,
    savedProductId: null,
    hasWorks: false,
    toPlan: 0,
    sizes: [],
  });
}

function onProductChange(line: Line) {
  const kept = new Map(line.sizes.map((s) => [s.eu, s.quantity]));
  line.sizes = sizesFor(line.productId).map((s) => ({
    sizeId: s.id,
    eu: s.eu,
    quantity: kept.get(s.eu) ?? '',
    planned: 0,
    produced: 0,
  }));
  // The saved price belongs to the saved product; a new one is previewed.
  if (line.id) {
    line.price = null;
    line.priceKnown = false;
  }
}

function parseDiscounts(text: string) {
  return text
    .split('+')
    .map((d) => d.trim().replace(',', '.'))
    .filter(Boolean)
    .map((d) => (isNaN(Number(d)) ? d : convertPercentToDecimal(d)));
}

function netPrice(line: Line) {
  if (line.price == null) return null;
  const valid = parseDiscounts(line.discountText).filter(
    (d) => !isNaN(Number(d)),
  );
  return Math.round(computeDiscounted(line.price, valid));
}

const lineQty = (line: Line) =>
  line.sizes.reduce((n, s) => n + (Number(s.quantity) || 0), 0);
const totalQty = computed(() =>
  lines.value.reduce((n, l) => n + lineQty(l), 0),
);
const totalAmount = computed(() =>
  lines.value.reduce((n, l) => n + (netPrice(l) ?? 0) * lineQty(l), 0),
);

// vee-validate files a line's errors under `items` as a whole (no field is
// registered at items[0].x), so each line is checked here instead, once the
// user has tried to save.
function lineError(
  index: number,
  field: 'productId' | 'discounts' | 'itemSizes',
) {
  const line = lines.value[index];
  if (!line || !submitCount.value) return undefined;
  if (field === 'productId' && !line.productId) {
    return t('zodI18n.errors.required_selection');
  }
  if (
    field === 'discounts' &&
    parseDiscounts(line.discountText).some((d) => !/^\d+(\.\d{1,4})?$/.test(d))
  ) {
    return t('zodI18n.errors.decimal_number');
  }
  if (field === 'itemSizes' && line.productId && !lineQty(line)) {
    return t('label.po_line_needs_quantity');
  }
  return undefined;
}

watch(
  lines,
  (list) => {
    setFieldValue(
      'items',
      list.map((l) => ({
        productId: l.productId ?? '',
        discounts: parseDiscounts(l.discountText),
        // Lines the server prices anew carry the price shown, so a price
        // that changed meanwhile is refused instead of saved unseen.
        ...(isPricedOnSave(l) && l.priceKnown
          ? { expectedPrice: l.price }
          : {}),
        itemSizes: l.sizes
          .filter((s) => Number(s.quantity) > 0)
          .map((s) => ({ sizeId: s.sizeId, quantity: Number(s.quantity) })),
      })) as never,
    );
  },
  { deep: true },
);

// Picking another customer resets each line's discounts to theirs; the
// server reprices every line for the new customer anyway.
watch(
  () => customerId.value.value,
  (id, old) => {
    if (!id || old === undefined || id === po.value?.customerId) return;
    const text = defaultDiscountText();
    for (const line of lines.value) {
      line.discountText = text;
      line.price = null;
      line.priceKnown = false;
    }
  },
);

// --- Preview: number and prices, assigned for real on save ---------------

const {
  data: poNoData,
  isFetching: isFetchingPoNo,
  execute: fetchPoNo,
} = useQuery({
  query: GeneratePoNoDocument,
  variables: computed(() => ({ date: date.value.value })),
  cachePolicy: 'network-only',
  fetchOnMount: false,
  // Refetches by itself when the date changes, for a new order only.
  paused: () => !!po.value || !!props.purchaseOrderId,
});
const nextPoNo = computed(() => poNoData.value?.generatePoNo ?? null);

// Lines the server will price on save: all of a new order, and on a saved
// order the new lines, lines whose shoe changed, or every line once the
// customer changes. Other saved lines keep their frozen price.
function isPricedOnSave(line: Line) {
  if (!po.value) return true;
  if (customerId.value.value !== po.value.customerId) return true;
  return !line.id || line.productId !== line.savedProductId;
}

const validDiscounts = (line: Line) => {
  const parsed = parseDiscounts(line.discountText);
  return parsed.every((d) => /^\d+(\.\d{1,4})?$/.test(d)) ? parsed : null;
};
const previewLines = computed(() =>
  lines.value
    .filter((l) => l.productId && isPricedOnSave(l))
    .map((l) => ({
      productId: l.productId!,
      discounts: validDiscounts(l) ?? undefined,
    })),
);

const {
  data: previewData,
  isFetching: isPreviewing,
  execute: fetchPreview,
} = useQuery({
  query: PreviewPurchaseOrderPricesDocument,
  variables: computed(() => ({
    data: {
      customerId: customerId.value.value ?? '',
      lines: previewLines.value,
    },
  })),
  cachePolicy: 'network-only',
  fetchOnMount: false,
  // Run only by schedulePreview (debounced), not on every variable change.
  paused: () => true,
});

// Debounced: typing discounts shouldn't fire a request per key.
let previewTimer: ReturnType<typeof setTimeout> | undefined;
function schedulePreview() {
  clearTimeout(previewTimer);
  for (const line of lines.value) {
    if (line.productId && isPricedOnSave(line)) line.priceKnown = false;
  }
  if (isLocked.value || !customerId.value.value || !previewLines.value.length) {
    return;
  }
  previewTimer = setTimeout(() => fetchPreview(), 300);
}
watch(
  () => [customerId.value.value, JSON.stringify(previewLines.value)],
  (now, before) => {
    if (now[0] === before?.[0] && now[1] === before?.[1]) return;
    schedulePreview();
  },
);
watch(previewData, (result) => {
  for (const priced of result?.previewPurchaseOrderPrices ?? []) {
    const line = lines.value.find(
      (l) => l.productId === priced.productId && isPricedOnSave(l),
    );
    if (!line) continue;
    line.price = priced.price ?? null;
    line.priceKnown = true;
  }
});

if (!props.purchaseOrderId) fetchPoNo();

// --- Load ------------------------------------------------------------------

const currentId = ref(props.purchaseOrderId ?? null);

function load(order: PurchaseOrderFragmentFragment) {
  po.value = order;
  setValues({
    date: order.date,
    dueDate: order.dueDate ?? null,
    customerId: order.customerId,
    customerRef: order.customerRef,
    note: order.note,
  });
  lines.value = order.items.map((item) => {
    const saved = new Map(item.itemSizes.map((s) => [s.sizeId, s]));
    const sizes = sizesFor(item.productId);
    // Keep a saved size even if it's outside the product's usual range.
    for (const s of item.itemSizes) {
      if (!sizes.some((x) => x.id === s.sizeId)) sizes.push(s.size);
    }
    return {
      key: nextKey++,
      id: item.id,
      productId: item.productId,
      discountText: item.discounts
        .map((d) => Number(convertDecimalToPercent(d)))
        .join(' + '),
      price: item.price ?? null,
      priceKnown: true,
      savedProductId: item.productId,
      hasWorks: item.itemSizes.some((s) => s.planned > 0),
      toPlan: item.itemSizes.reduce(
        (n, s) => n + Math.max(0, s.quantity - s.planned),
        0,
      ),
      sizes: sizes.map((s) => ({
        sizeId: s.id,
        eu: s.eu,
        quantity: saved.get(s.id)?.quantity ?? '',
        planned: saved.get(s.id)?.planned ?? 0,
        produced: saved.get(s.id)?.produced ?? 0,
      })),
    };
  });
}

const { execute: fetchPo, data: poData } = useQuery({
  query: GetPurchaseOrderDocument,
  variables: computed(() => ({ id: currentId.value ?? '' })),
  tags: [CACHE_PURCHASE_ORDER],
  cachePolicy: 'network-only',
  fetchOnMount: false,
});
// Lines need the product list and sizes to lay out their size grids.
watchEffect(() => {
  if (poData.value && productsData.value && sizesData.value) {
    load(poData.value.getPurchaseOrder);
  }
});
if (currentId.value) fetchPo();

// --- Save --------------------------------------------------------------------

const refetchTags = [
  CACHE_PURCHASE_ORDERS,
  CACHE_PURCHASE_ORDER,
  CACHE_CUSTOMERS,
  CACHE_WORKS,
];
const {
  execute: executeCreate,
  isFetching: isCreating,
  error: createError,
} = useMutation(CreatePurchaseOrderDocument, {
  refetchTags,
  onData({ createPurchaseOrder }) {
    snack.show(
      `${t('status.saved')}: ${createPurchaseOrder.poNo}`,
      SnackColor.Success,
    );
    emit('form-submit');
  },
});
const {
  execute: executeUpdate,
  isFetching: isUpdating,
  error: updateError,
} = useMutation(UpdatePurchaseOrderDocument, {
  refetchTags,
  onData() {
    snack.show(t('status.saved'), SnackColor.Success);
    emit('form-submit');
  },
});
const {
  execute: executeStatus,
  isFetching: isSettingStatus,
  error: statusError,
} = useMutation(SetPurchaseOrderStatusDocument, {
  refetchTags,
  onData() {
    closeDialog.isVisible = false;
    snack.show(t('status.saved'), SnackColor.Success);
    emit('form-submit');
  },
});
const {
  execute: executeDelete,
  isFetching: isDeleting,
  error: deleteError,
} = useMutation(DeletePurchaseOrderDocument, {
  refetchTags,
  onData() {
    snack.show(t('status.deleted'), SnackColor.Success);
    emit('form-submit');
  },
});
// A refused save may mean prices changed meanwhile: show the current ones.
watch([createError, updateError], ([a, b]) => {
  if (a || b) schedulePreview();
});

const anyError = computed(
  () =>
    createError.value ||
    updateError.value ||
    statusError.value ||
    deleteError.value,
);

// A work order for one line, made from here. Saving it refetches this order
// (CACHE_PURCHASE_ORDER), so the line's planned counts update.
const workDialog = reactive({
  isVisible: false,
  lineId: null as string | null,
  key: 0,
});
function openWorkDialog(lineId: string) {
  workDialog.lineId = lineId;
  workDialog.key++;
  workDialog.isVisible = true;
}

function setStatus(status: PoStatus, reason?: string) {
  if (po.value) executeStatus({ id: po.value.id, status, reason });
}

// Where the saved order stands in production. The server enforces the same
// rules; these only disable the buttons and say why.
const progress = computed(() => {
  const sizes = (po.value?.items ?? []).flatMap((i) => i.itemSizes);
  return {
    hasWorks: sizes.some((s) => s.planned > 0),
    hasFinished: sizes.some((s) => s.produced > 0),
    hasUnfinished: sizes.some((s) => s.planned > s.produced),
    isFullyProduced: sizes.every((s) => s.produced >= s.quantity),
  };
});
const cancelBlock = computed(() =>
  progress.value.hasFinished
    ? t('label.po_cancel_has_finished')
    : progress.value.hasWorks
      ? t('label.po_cancel_has_works')
      : null,
);
const closeBlock = computed(() =>
  progress.value.hasUnfinished ? t('label.po_close_has_unfinished') : null,
);

// Closing before every pair is made needs a reason.
const closeDialog = reactive({ isVisible: false, reason: '' });
function onClose() {
  if (progress.value.isFullyProduced) return setStatus(PoStatus.Closed);
  closeDialog.reason = '';
  closeDialog.isVisible = true;
}
function confirmCloseShort() {
  setStatus(PoStatus.Closed, closeDialog.reason.trim());
}

const onSubmit = handleSubmit((data) => {
  if (po.value) executeUpdate({ id: po.value.id, data });
  else executeCreate({ data });
});
</script>
