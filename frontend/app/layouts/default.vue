<template>
  <v-app>
    <v-app-bar ref="appBar" :elevation="2" app>
      <template #prepend>
        <v-app-bar-nav-icon @click.stop="toggleDrawer()"></v-app-bar-nav-icon>
      </template>

      <v-app-bar-title>{{ pageTitle }}</v-app-bar-title>

      <v-btn
        v-if="
          currentRouteName &&
          showCreateBtn(currentRouteName.toString(), clearance) &&
          hasRequiredInventory(currentRouteName.toString())
        "
        variant="flat"
        class="mr-4"
        @click="openCreateDialog()"
      >
        <v-icon left :icon="mdiPlus"></v-icon>
        {{ t(`btn.${String(currentRouteName)}`) }}
      </v-btn>

      <v-btn
        v-if="currentRouteName == 'payroll' && clearance <= Role.Planner"
        variant="flat"
        class="mr-4"
        @click="printPayroll()"
        :prepend-icon="mdiPrinter"
        :loading="isPayrollPrinting"
      >
        {{ $t('btn.print') }}</v-btn
      >

      <v-btn
        v-if="currentRouteName == 'works' && clearance <= Role.Planner"
        variant="flat"
        class="mr-4"
        @click="printWorks()"
        :prepend-icon="mdiPrinter"
        :loading="isWorkPrinting"
      >
        {{ $t('btn.print') }}</v-btn
      >

      <v-menu>
        <template #activator="{ props }">
          <v-btn
            v-if="
              currentRouteName == 'setting-products' &&
              clearance <= Role.Superuser
            "
            v-bind="props"
            variant="flat"
            class="mr-4"
            :prepend-icon="mdiFileCabinet"
          >
            Batch
          </v-btn>
        </template>
        <v-list>
          <v-list-item @click="openUploadDialog()"
            ><v-list-item-title>Upload</v-list-item-title>
          </v-list-item>
          <v-list-item @click="downloadProducts()"
            ><v-list-item-title>Download</v-list-item-title>
          </v-list-item>
        </v-list>
      </v-menu>

      <v-menu>
        <template #activator="{ props }">
          <v-btn
            v-if="
              currentRouteName == 'inv-products' && clearance <= Role.Superuser
            "
            v-bind="props"
            variant="flat"
            class="mr-4"
            :prepend-icon="mdiFileCabinet"
          >
            Batch
          </v-btn>
        </template>
        <v-list>
          <v-list-item @click="openInvUploadDialog()">
            <v-list-item-title>Upload</v-list-item-title>
          </v-list-item>
          <v-list-item @click="downloadProducts()"
            ><v-list-item-title>Download</v-list-item-title>
          </v-list-item>
        </v-list>
      </v-menu>
    </v-app-bar>

    <v-navigation-drawer v-model="drawer" app>
      <v-list>
        <template v-for="(navItem, index) in navItems" :key="index">
          <v-list-group
            v-if="navItem.children"
            :value="true"
            :prepend-icon="navItem.icon"
            :title="navItem.title"
          >
            <template #activator="{ props }">
              <v-list-item
                v-bind="props"
                :title="navItem.title"
                slim
                :prepend-icon="navItem.icon"
              >
                <template #prepend>
                  <v-icon :icon="navItem.icon"></v-icon>
                </template>
              </v-list-item>
            </template>
            <v-list-item
              v-for="(child, childIndex) in navItem.children"
              :key="childIndex"
              :to="child.route"
              router
              slim
              :prepend-icon="child.icon"
            >
              <template #prepend>
                <v-icon :icon="child.icon"></v-icon>
              </template>
              <template #title>
                <span class="list-item-title">{{ child.title }}</span>
              </template>
            </v-list-item>
          </v-list-group>
          <v-list-item
            v-else
            :to="navItem.route"
            router
            :title="navItem.title"
            slim
            :prepend-icon="navItem.icon"
          >
            <template #prepend>
              <v-icon :icon="navItem.icon"></v-icon>
            </template>
          </v-list-item>
        </template>
        <h3 v-if="isDev" class="text-center bg-red">Development</h3>
      </v-list>
      <template #append>
        <p class="text-center">v1.01</p>
        <ActionLogOut></ActionLogOut>
      </template>
    </v-navigation-drawer>

    <v-main>
      <slot />
    </v-main>

    <ActionEditItemDialog
      :dialog-title="dialogTitle"
      v-model="dialog.isVisible"
    >
      <template v-if="dialog.content === DialogContent.CreateWork">
        <WorkCreateForm @form-submit="handleDialogClose"></WorkCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateProduct">
        <ProductCreateForm @form-submit="handleDialogClose"></ProductCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateArtisan">
        <ArtisanCreateForm @form-submit="handleDialogClose"></ArtisanCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateInvTrf">
        <InvTrfForm
          :inv-trf-id="null"
          @form-submit="handleDialogClose"
        ></InvTrfForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateInvAdj">
        <InvAdjForm
          :inv-adj-id="null"
          :inventory-id="invAdjStore.selectedInventoryId"
          @form-submit="handleDialogClose"
        ></InvAdjForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateSale">
        <SaleCreateForm
          :inventory-id="saleStore.selectedInventoryId"
          :sale-id="null"
          @form-submit="handleDialogClose"
        ></SaleCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateInventory">
        <InventoryCreateForm
          :inv-id="null"
          @form-submit="handleDialogClose"
        ></InventoryCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateColor">
        <ColorCreateForm
          :color-id="null"
          @form-submit="handleDialogClose"
        ></ColorCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateProductGroup">
        <ProductGroupCreateForm
          :product-group-id="null"
          @form-submit="handleDialogClose"
        ></ProductGroupCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateMaterial">
        <MaterialCreateForm
          :material-id="null"
          @form-submit="handleDialogClose"
        ></MaterialCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreatePart">
        <PartCreateForm
          :part-id="null"
          @form-submit="handleDialogClose"
        ></PartCreateForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreatePurchaseOrder">
        <PurchaseOrderForm
          :purchase-order-id="null"
          @form-submit="handleDialogClose"
        ></PurchaseOrderForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.CreateCustomer">
        <CustomerForm
          :customer-id="null"
          @form-submit="handleDialogClose"
        ></CustomerForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.UploadProducts">
        <ProductUploadForm @form-submit="handleDialogClose"></ProductUploadForm>
      </template>
      <template v-else-if="dialog.content === DialogContent.UploadInvProducts">
        <InvProductUploadForm
          @form-submit="handleDialogClose"
        ></InvProductUploadForm>
      </template>
    </ActionEditItemDialog>
  </v-app>

  <v-snackbar
    v-model="snackbarStore.isVisible"
    :color="snackbarStore.color"
    :timeout="snackbarStore.timeout"
    :text="snackbarStore.message"
  >
  </v-snackbar>
</template>

<style scoped lang="sass">
.list-item-title
  white-space: normal
  word-break: break-word
</style>

<script setup lang="ts">
import {
  mdiAccount,
  mdiAccountWrench,
  mdiCartOutline,
  mdiCalculator,
  mdiCashMultiple,
  mdiClipboardListOutline,
  mdiCogs,
  mdiContentCut,
  mdiShoeFormal,
  mdiStorefrontOutline,
  mdiFactory,
  mdiFileCabinet,
  mdiHome,
  mdiPalette,
  mdiPlus,
  mdiPuzzleOutline,
  mdiPrinter,
  mdiPrinterPos,
  mdiShoeSneaker,
  mdiTransfer,
  mdiWarehouse,
} from '@mdi/js';
import { useQuery } from 'villus';
import { useRoute } from 'vue-router';
import { MeDocument } from '~/api/generated/types';
import { Role } from '~/utils/constants';

const isDev = import.meta.dev;

const authStore = useAuthStore();
const snackbarStore = useSnackbarStore();
const { t } = useI18n();
const localePath = useLocalePath();

const { data, error } = await useQuery({
  query: MeDocument,
  tags: [CACHE_ME],
  onData(data) {
    authStore.user = data.me;
  },
  onError(err) {},
});

const clearance = computed(() => authStore.user?.role.clearanceLevel ?? 99);

const { print: printPayroll, isPrinting: isPayrollPrinting } =
  usePayrollPrint();
const { print: printWorks, isPrinting: isWorkPrinting } = useWorkPrint();
const { download: downloadProducts, isDownloading: isDownloadingProducts } =
  useDownloadProducts();
const saleStore = useSaleStore();
const invAdjStore = useInvAdjStore();

enum DialogContent {
  None = 'NONE',
  CreateWork = 'CREATE_WORK',
  CreateProduct = 'CREATE_PRODUCT',
  CreateArtisan = 'CREATE_ARTISAN',
  CreateInvTrf = 'CREATE_INV_TRF',
  CreateInvAdj = 'CREATE_INV_ADJ',
  CreateSale = 'CREATE_SALE',
  CreateInventory = 'CREATE_INVENTORY',
  CreateColor = 'CREATE_COLOR',
  CreateMaterial = 'CREATE_MATERIAL',
  CreateProductGroup = 'CREATE_PRODUCT_GROUP',
  CreatePart = 'CREATE_PART',
  CreatePurchaseOrder = 'CREATE_PURCHASE_ORDER',
  CreateCustomer = 'CREATE_CUSTOMER',
  UploadProducts = 'UPLOAD_PRODUCTS',
  UploadInvProducts = 'UPLOAD_INV_PRODUCTS',
}

const createRouteToContent: Record<string, DialogContent> = {
  works: DialogContent.CreateWork,
  'inv-trfs': DialogContent.CreateInvTrf,
  'inv-adjs': DialogContent.CreateInvAdj,
  sales: DialogContent.CreateSale,
  'setting-products': DialogContent.CreateProduct,
  'setting-artisans': DialogContent.CreateArtisan,
  'setting-inventories': DialogContent.CreateInventory,
  'setting-colors': DialogContent.CreateColor,
  'setting-materials': DialogContent.CreateMaterial,
  'setting-product-groups': DialogContent.CreateProductGroup,
  'setting-parts': DialogContent.CreatePart,
  'purchase-orders': DialogContent.CreatePurchaseOrder,
  'setting-customers': DialogContent.CreateCustomer,
};

const dialog = reactive({
  isVisible: false,
  content: DialogContent.None,
});

const dialogTitle = computed(() => {
  switch (dialog.content) {
    case DialogContent.CreateWork:
      return t('page.work_create');
    case DialogContent.CreateProduct:
      return t('page.product_create');
    case DialogContent.CreateArtisan:
      return t('page.artisan_create');
    case DialogContent.CreateInvTrf:
      return t('page.inv_trf_create');
    case DialogContent.CreateInvAdj:
      return t('page.inv_adj_create');
    case DialogContent.CreateSale:
      return t('page.sale_create');
    case DialogContent.CreateInventory:
      return t('page.inventory_create');
    case DialogContent.CreateColor:
      return t('page.color_create');
    case DialogContent.CreateMaterial:
      return t('page.material_create');
    case DialogContent.CreateProductGroup:
      return t('page.product_group_create');
    case DialogContent.CreatePart:
      return t('page.part_create');
    case DialogContent.CreatePurchaseOrder:
      return t('page.purchase_order_create');
    case DialogContent.CreateCustomer:
      return t('page.customer_create');
    case DialogContent.UploadProducts:
      return 'Upload';
    case DialogContent.UploadInvProducts:
      return 'Upload';
    default:
      return '';
  }
});

function openCreateDialog() {
  const content = createRouteToContent[String(currentRouteName.value)];
  if (!content) return;

  if (content === DialogContent.CreateSale) {
    saleStore.sale = null;
  }

  dialog.content = content;
  dialog.isVisible = true;
}

function openUploadDialog() {
  dialog.content = DialogContent.UploadProducts;
  dialog.isVisible = true;
}

function openInvUploadDialog() {
  dialog.content = DialogContent.UploadInvProducts;
  dialog.isVisible = true;
}

function handleDialogClose() {
  dialog.isVisible = false;
  dialog.content = DialogContent.None;
}

watch(
  () => dialog.isVisible,
  (isVisible) => {
    if (!isVisible) {
      dialog.content = DialogContent.None;
    }
  },
);
const drawer = ref(false);

const createBtns = [
  {
    routeName: 'works',
    clearances: [Role.Superuser, Role.Finance, Role.Planner],
  },
  {
    routeName: 'inv-trfs',
    clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Sales],
  },
  {
    // Sales counts their own storefront; Field is excluded despite outranking
    // Sales on clearance, matching @RolesAny on the backend.
    routeName: 'inv-adjs',
    clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Sales],
  },
  {
    routeName: 'sales',
    clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Sales],
  },
  {
    routeName: 'setting-products',
    clearances: [Role.Superuser, Role.Finance, Role.Planner],
  },
  {
    routeName: 'setting-artisans',
    clearances: [Role.Superuser, Role.Finance],
  },
  {
    routeName: 'setting-inventories',
    clearances: [Role.Superuser, Role.Finance],
  },
  {
    routeName: 'setting-colors',
    clearances: [Role.Superuser, Role.Finance, Role.Planner],
  },
  {
    routeName: 'setting-product-groups',
    clearances: [Role.Superuser, Role.Finance, Role.Planner],
  },
  {
    routeName: 'setting-materials',
    clearances: [Role.Superuser, Role.Finance, Role.Planner],
  },
  {
    routeName: 'setting-parts',
    clearances: [Role.Superuser, Role.Finance, Role.Planner],
  },
  {
    routeName: 'purchase-orders',
    clearances: [Role.Superuser, Role.Finance],
  },
  {
    routeName: 'setting-customers',
    clearances: [Role.Superuser, Role.Finance],
  },
];
function showCreateBtn(routeName: string, clearanceLevel: number) {
  return createBtns.some(
    (btn) =>
      routeName === btn.routeName && btn.clearances.includes(clearanceLevel),
  );
}

// Some create dialogs are scoped to a single warehouse and cannot open while the
// screen behind them is showing "All Warehouses".
function hasRequiredInventory(routeName: string) {
  if (routeName === 'sales') return !!saleStore.selectedInventoryId;
  if (routeName === 'inv-adjs') return !!invAdjStore.selectedInventoryId;
  return true;
}

const toggleDrawer = () => {
  drawer.value = !drawer.value;
};
const closeDrawer = () => {
  drawer.value = false;
};

type NavItemDef = {
  title: string;
  route?: string;
  icon: string;
  clearances: number[];
  children?: NavItemDef[];
};

type NavItem = {
  title: string;
  route?: string;
  icon: string;
  children?: NavItem[];
};

function filterNav(items: NavItemDef[], clearance: number): NavItem[] {
  return items
    .filter((item) => item.clearances.includes(clearance))
    .map((item) => {
      const children = item.children
        ? filterNav(item.children, clearance)
        : undefined;
      return {
        title: item.title,
        route: item.route,
        icon: item.icon,
        ...(children?.length ? { children } : {}),
      };
    })
    .filter((item) => item.route || item.children?.length);
}

const navItems = computed(() => {
  const config: NavItemDef[] = [
    {
      title: t('nav.home'),
      route: localePath('/'),
      icon: mdiHome,
      clearances: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    },
    {
      title: t('nav.payroll'),
      route: localePath('/payroll'),
      icon: mdiCashMultiple,
      clearances: [Role.Superuser, Role.Finance, Role.Planner],
    },
    {
      title: t('nav.purchase_orders'),
      route: localePath('/purchase-orders'),
      icon: mdiCartOutline,
      clearances: [Role.Superuser, Role.Finance],
    },
    {
      title: t('nav.production_status'),
      route: localePath('/works'),
      icon: mdiFactory,
      clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Field],
    },
    {
      title: t('nav.inventory'),
      route: localePath('/inv-products'),
      icon: mdiWarehouse,
      clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Sales],
    },
    {
      title: t('nav.sales'),
      route: localePath('/sales'),
      icon: mdiPrinterPos,
      clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Sales],
    },
    {
      title: t('nav.inventory_transfers'),
      route: localePath('/inv-trfs'),
      icon: mdiTransfer,
      clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Sales],
    },
    {
      title: t('nav.inventory_adjustments'),
      route: localePath('/inv-adjs'),
      icon: mdiClipboardListOutline,
      clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Sales],
    },
    {
      title: t('nav.setting'),
      route: localePath('/setting'),
      icon: mdiCogs,
      clearances: [0, 1, 2, 3, 4, 5, 6],
      children: [
        {
          title: t('nav.products'),
          route: localePath('/setting/products'),
          icon: mdiShoeSneaker,
          clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Field],
        },
        {
          title: t('nav.setting_product_groups'),
          route: localePath('/setting/product-groups'),
          icon: mdiShoeFormal,
          clearances: [Role.Superuser, Role.Finance, Role.Planner],
        },
        {
          title: t('nav.setting_materials'),
          route: localePath('/setting/materials'),
          icon: mdiContentCut,
          clearances: [Role.Superuser, Role.Finance, Role.Planner],
        },
        {
          title: t('nav.setting_parts'),
          route: localePath('/setting/parts'),
          icon: mdiPuzzleOutline,
          clearances: [Role.Superuser, Role.Finance, Role.Planner],
        },
        {
          title: t('nav.setting_colors'),
          route: localePath('/setting/colors'),
          icon: mdiPalette,
          clearances: [Role.Superuser, Role.Finance, Role.Planner],
        },
        {
          title: t('nav.labor_costs'),
          route: localePath('/setting/labor-costs'),
          icon: mdiCalculator,
          clearances: [Role.Superuser, Role.Finance],
        },
        {
          title: t('nav.artisans'),
          route: localePath('/setting/artisans'),
          icon: mdiAccountWrench,
          clearances: [Role.Superuser, Role.Finance, Role.Planner, Role.Field],
        },
        {
          title: t('nav.setting_customers'),
          route: localePath('/setting/customers'),
          icon: mdiStorefrontOutline,
          clearances: [Role.Superuser, Role.Finance],
        },
        {
          title: t('nav.setting_inventories'),
          route: localePath('/setting/inventories'),
          icon: mdiWarehouse,
          clearances: [Role.Superuser, Role.Finance, Role.Planner],
        },
        {
          title: t('nav.setting_users'),
          route: localePath('/setting/users'),
          icon: mdiAccount,
          clearances: [Role.Superuser],
        },
      ],
    },
  ];

  return filterNav(config, clearance.value);
});

const route = useRoute();
const routeBaseName = useRouteBaseName();
const currentRouteName = computed(() => {
  return routeBaseName(route.name ?? '');
});
const pageTitle = computed(() => t(route.meta.title as string));

useHead({
  title: pageTitle,
});
</script>
