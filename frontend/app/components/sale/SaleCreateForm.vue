<template>
  <v-form @submit.prevent="onSubmit" class="h-100 d-flex flex-column">
    <v-card-text>
      <v-row v-if="errorCreate">
        <v-col>
          <v-alert type="error">
            {{ extractGraphQlError(errorCreate) }}
          </v-alert>
        </v-col>
      </v-row>
      <ActionPickDate
        v-model="date.value.value"
        :error-messages="date.errorMessage.value"
        :readonly="isReadonly"
      ></ActionPickDate>

      <v-text-field
        :label="$t('label.sale_no')"
        :error-messages="saleNo.errorMessage.value"
        v-model="saleNo.value.value"
        readonly
        :loading="isFetchingSaleNo"
        :hint="saleId ? undefined : $t('label.assigned_on_save')"
        :persistent-hint="!saleId"
      />

      <v-text-field
        :label="$t('label.inventory')"
        :model-value="inventoryName"
        readonly
      />

      <v-card variant="outlined" class="my-4">
        <v-card-title>{{ $t('label.shopping_cart') }}</v-card-title>
        <v-card-subtitle></v-card-subtitle>
        <v-card-text>
          <v-btn
            v-if="!isReadonly"
            class="mb-4"
            :prepend-icon="mdiCartArrowDown"
            variant="tonal"
            color="primary"
            @click="dialog.isVisible = true"
            >{{ $t('btn.add_product') }}</v-btn
          >
          <v-data-table
            :headers="table.headers"
            :items="displayInvProducts"
            v-model="table.productIds"
            item-value="productId"
            hide-default-footer
            :items-per-page="-1"
          >
            <template v-slot:item.product.productColors="{ item }">
              <div style="display: flex; flex-wrap: wrap; gap: 8px">
                <template v-for="color in item.product.productColors">
                  <v-chip class="d-flex align-center">
                    <div
                      class="color-box"
                      :style="{ backgroundColor: color.color.hexCode }"
                    />
                    <span>{{ color.color.name }}</span>
                  </v-chip>
                </template>
              </div>
            </template>
            <template
              v-slot:item.product.productGroup.productCategory.gender="{ item }"
            >
              {{
                $t(
                  renderGender(
                    item.product.productGroup.productCategory.gender,
                  ),
                )
              }}
            </template>
            <template v-slot:item.price="{ item }">
              {{ formatRupiah(item.price) }}
            </template>
            <template v-slot:item.subtotal="{ item }">
              <!-- Before discounts struck through, like a purchase order line. -->
              <div
                v-if="item.grossSubtotal !== item.subtotal"
                class="text-caption text-decoration-line-through"
              >
                {{ formatRupiah(item.grossSubtotal) }}
              </div>
              <div>{{ formatRupiah(item.subtotal) }}</div>
            </template>

            <template #item.discounts="{ item }">{{
              item.discounts
                ? item.discounts
                    .map((disc) =>
                      formatDiscount(convertDecimalToPercent(disc)),
                    )
                    .join(' + ')
                : null
            }}</template>

            <template v-slot:item.saleItemSizes="{ item }">
              <v-table density="compact">
                <tbody>
                  <tr
                    v-for="itemSize in item.saleItemSizes"
                    :key="itemSize.sizeId"
                  >
                    <td>{{ itemSize.eu }}</td>
                    <td>{{ itemSize.quantity }}</td>
                  </tr>
                </tbody>
              </v-table>
            </template>

            <template #body.append>
              <tr>
                <td></td>
                <td></td>
                <td></td>
                <td></td>
                <td></td>
                <td></td>
                <td>Total</td>
                <td>{{ formatRupiah(netTotal) }}</td>
              </tr>
              <tr v-if="errors['saleItems']" class="text-error">
                {{
                  errors['saleItems']
                }}
              </tr>
            </template>

            <template v-slot:item.actions="{ item }" v-if="!isReadonly">
              <v-btn
                :icon="mdiTrashCan"
                variant="text"
                class="text-error"
                @click="removeCartItem(item.productId)"
              >
              </v-btn>
            </template>
          </v-data-table>
        </v-card-text>
      </v-card>
    </v-card-text>

    <v-card-actions v-if="!isReadonly">
      <v-spacer></v-spacer>
      <ActionConfirm :loading="isCreating">{{ submitBtnTitle }}</ActionConfirm>
    </v-card-actions>
  </v-form>

  <ActionEditItemDialog :dialogTitle="dialog.title" v-model="dialog.isVisible">
    <SaleItemCreateForm
      :inventory-id="inventoryId"
      @form-submit="closeDialog"
    ></SaleItemCreateForm>
  </ActionEditItemDialog>
</template>

<script setup lang="ts">
import { mdiCart, mdiCartArrowDown, mdiPlus, mdiTrashCan } from '@mdi/js';
import dayjs from 'dayjs';
import { useMutation, useQuery } from 'villus';
import {
  CreateSaleDocument,
  GenerateSaleNoDocument,
  GetInvProductsDocument,
  GetSaleDocument,
  type GetInvProductsQuery,
} from '~/api/generated/types';
import type { SaleItem } from '~/models/sale.model';
import type { ItemSize } from '~/models/size.model';
import { useSaleStore } from '~/stores/sale';
import { SaleSchema } from '~/validation/schema';

const props = defineProps({
  inventoryId: {
    type: [String, null] as PropType<string | null>,
    required: true,
  },
  saleId: {
    type: [String, null] as PropType<string | null>,
    required: true,
  },
  isReadonly: {
    type: Boolean,
    default: false,
  },
});
const emit = defineEmits(['form-submit']);
const submitBtnTitle = computed(() => t('btn.create'));

const authStore = useAuthStore();
const inventoryName = computed(
  () =>
    authStore.user?.userInventories.find((inv) => inv.id === props.inventoryId)
      ?.name ?? '',
);

const { t } = useI18n();
const validationSchema = toTypedSchema(SaleSchema);
const { handleSubmit, setValues, setFieldValue, values, errors } = useForm({
  validationSchema,
  initialValues: {
    date: dayjs().toISOString(),
  },
});

const date = useField<string>('date');
const saleNo = useField('saleNo');
const saleItems = useFieldArray('saleItems');

const saleStore = useSaleStore();

if (!saleStore.sale && props.inventoryId) {
  saleStore.sale = {
    invId: props.inventoryId,
    saleNo: saleNo.value.value as string,
    date: date.value.value as string,
    saleItems: [],
  };
}

const sizeHeaders = ref([
  { title: t('label.size'), key: 'size.eu', sortable: false },
  { title: t('label.quantity'), key: 'sellingQuantity', sortable: false },
  { title: t('label.quantity'), key: 'quantity', sortable: false },
]);
const table = reactive({
  headers: [
    { title: t('label.sku'), key: 'product.sku' },
    {
      title: t('label.colorway'),
      key: 'product.productColors',
      minWidth: '140',
    },
    {
      title: t('label.product_category'),
      key: 'product.productGroup.productCategory.name',
    },
    {
      title: t('label.gender'),
      key: 'product.productGroup.productCategory.gender',
    },
    { title: t('label.price'), key: 'price' },
    { title: t('label.discount'), key: 'discounts' },
    {
      title: t('label.sizes'),
      key: 'saleItemSizes',
      minWidth: '220',
    },
    {
      title: 'Subtotal',
      key: 'subtotal',
    },
    { title: '', key: 'actions', sortable: false, align: 'end' },
  ] as const,
  productIds: [],
});

enum DialogContent {
  None = 'NONE',
  Create = 'CREATE',
  Edit = 'EDIT',
}
const dialog = reactive({
  isVisible: false,
  content: DialogContent.None,
  title: t('page.add_to_cart'),
});

type InvProductsData = GetInvProductsQuery['getInvProducts'][number];

interface InvProductAndSaleItems extends InvProductsData {
  saleItemSizes: ItemSize[];
  totalQty: number;
  // Before discounts, and after.
  grossSubtotal: number;
  subtotal: number;
}
const displayInvProducts = ref<InvProductAndSaleItems[]>([]);
const displayItemSizesMap = ref<Map<string, SaleItem>>(new Map());
const {
  execute: fetchInvProducts,
  data: dataInvProducts,
  isFetching: isFetchingInvProducts,
  error: errorInvProducts,
} = useQuery({
  query: GetInvProductsDocument,
  variables: { invId: props.inventoryId ?? '' },
  paused: ({ invId }) => !invId,
  tags: [CACHE_INV_PRODUCTS],
  onData(data) {
    displayInvProducts.value = data.getInvProducts
      .filter((product) => displayItemSizesMap.value.has(product.productId))
      .map((product) => ({
        ...product,
        // A saved sale shows the price frozen on it, not today's.
        ...savedPrices.value.get(product.productId),
        saleItemSizes:
          displayItemSizesMap.value.get(product.productId)?.saleItemSizes || [],
        totalQty:
          displayItemSizesMap.value.get(product.productId)?.totalQty || 0,
      }))
      .map((product) => ({
        ...product,
        grossSubtotal: product.price ? product.totalQty * product.price : 0,
        subtotal: product.price
          ? product.totalQty *
            computeDiscounted(product.price, product.discounts)
          : 0,
      }));

    if (saleStore.sale) {
      displayInvProducts.value.forEach((product) => {
        saleStore.sale?.saleItems.push({
          productId: product.productId,
          totalQty: product.totalQty,
          saleItemSizes: product.saleItemSizes,
        });
      });
    }
  },
});

// Prices frozen on a saved sale, by product.
const savedPrices = ref(
  new Map<string, { price: number | null; discounts: string[] }>(),
);

const { isFetching: isFetchingSaleNo, execute: generateSaleNo } = useQuery({
  query: GenerateSaleNoDocument,
  cachePolicy: 'network-only',
  onData(data) {
    saleNo.setValue(data.generateSaleNo);
  },
  fetchOnMount: false,
});

const snack = useSnackbarStore();
const {
  isFetching: isCreating,
  execute: createSale,
  error: errorCreate,
} = useMutation(CreateSaleDocument, {
  onData(data) {
    emit('form-submit');
    // The number is assigned on save; it may differ from the preview.
    snack.show(
      `${t('status.saved')}: ${data.createSale.saleNo}`,
      SnackColor.Success,
    );
  },
  refetchTags: [CACHE_SALES, CACHE_INV_PRODUCTS],
});

const {
  execute: fetchSale,
  data: dataSale,
  isFetching: isFetchingSale,
  error: errorSale,
} = useQuery({
  variables: { id: props.saleId! },
  query: GetSaleDocument,
  tags: [CACHE_SALE],
  fetchOnMount: false,
  onData(data) {
    const sale = data.getSale;
    date.value.value = sale.date;
    saleNo.value.value = sale.saleNo;
    savedPrices.value = new Map(
      sale.saleItems.map((item) => [
        item.productId,
        { price: item.price ?? null, discounts: item.discounts },
      ]),
    );

    displayItemSizesMap.value = new Map(
      sale.saleItems.map((item) => [
        item.productId,
        {
          productId: item.productId,
          saleItemSizes: item.saleItemSizes.map((itemSize) => ({
            sizeId: itemSize.size.id,
            eu: itemSize.size.eu,
            quantity: itemSize.quantity,
          })),
          totalQty: item.saleItemSizes.reduce(
            (sum, subItem) => sum + subItem.quantity,
            0,
          ),
        },
      ]),
    );
  },
});

if (!props.saleId) {
  generateSaleNo({ variables: { date: date.value.value } });
} else if (props.saleId) {
  fetchSale();
}

const onSubmit = handleSubmit((data) => {
  const saleItems = data.saleItems.map((item) => ({
    productId: item.productId,
    invId: props.inventoryId!,
    // The price shown; the server refuses the save if it has changed since.
    expectedPrice:
      displayInvProducts.value.find((p) => p.productId === item.productId)
        ?.price ?? null,
    saleItemSizes: item.saleItemSizes.map((itemSize) => ({
      sizeId: itemSize.sizeId,
      quantity: itemSize.quantity,
    })),
  }));

  createSale({
    data: {
      date: data.date,
      saleItems,
    },
  });
});

// A refused save may mean prices changed: show the current ones.
watch(errorCreate, (error) => {
  if (error) fetchInvProducts();
});

watch(
  () => date.value.value,
  (newDate) => {
    if (saleStore.sale) {
      saleStore.sale.date = newDate;
    }
  },
);

watch(
  () => saleStore.sale?.saleItems,
  (newItems) => {
    if (newItems) {
      displayItemSizesMap.value = new Map(
        saleStore.sale?.saleItems.map((item) => [item.productId, item]),
      );
    }
  },
  { immediate: true },
);
watchEffect(() => {
  displayItemSizesMap.value.size;
  fetchInvProducts();
});
watchEffect(() => {
  displayItemSizesMap.value.size;
  saleItems.replace(
    displayInvProducts.value.map((product) => ({
      productId: product.productId,
      saleItemSizes: product.saleItemSizes,
      totalQty: product.totalQty,
    })),
  );
});
watch(date.value, (newDate) => {
  if (!props.saleId && newDate) {
    generateSaleNo({ variables: { date: date.value.value } });
  }
});

const netTotal = computed(() =>
  displayInvProducts.value.reduce((sum, p) => sum + p.subtotal, 0),
);

function closeDialog() {
  dialog.isVisible = false;
  fetchInvProducts();
}
function removeCartItem(productId: string) {
  displayItemSizesMap.value.delete(productId);
  saleStore.removeItemByProductId(productId);
}
</script>
