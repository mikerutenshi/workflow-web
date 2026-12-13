<template>
  <v-form @submit.prevent="onSubmit">
    <v-card-text>
      <v-alert
        v-if="createError || updateError || deleteError"
        type="error"
        class="mb-4"
      >
        {{ extractGraphQlError(createError || updateError || deleteError) }}
      </v-alert>

      <v-text-field
        :label="$t('label.name')"
        v-model="name.value.value"
        :error-messages="name.errorMessage.value"
        counter="100"
      />

      <v-text-field
        :label="$t('label.address')"
        v-model="address.value.value"
        :error-messages="address.errorMessage.value"
        clearable
      />

      <v-row>
        <v-col cols="12" sm="6">
          <v-autocomplete
            :label="$t('label.select_city')"
            auto-select-first
            clearable
            item-value="title"
            item-title="title"
            :items="Cities"
            v-model="city.value.value"
            :error-messages="city.errorMessage.value"
          />
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field
            :label="$t('label.town')"
            :hint="$t('label.town_hint')"
            v-model="town.value.value"
            :error-messages="town.errorMessage.value"
            clearable
          />
        </v-col>
      </v-row>

      <v-text-field
        :label="$t('label.phone')"
        :hint="$t('label.phone_hint')"
        v-model="phone.value.value"
        :error-messages="phone.errorMessage.value"
        inputmode="tel"
        clearable
      />

      <v-textarea
        :label="$t('label.note')"
        v-model="note.value.value"
        :error-messages="note.errorMessage.value"
        rows="2"
        counter="255"
        clearable
      />

      <v-card class="mb-4" variant="outlined">
        <v-card-title>{{ $t('label.customer_price_formula') }}</v-card-title>
        <v-card-subtitle class="text-wrap">
          {{ $t('label.customer_price_formula_hint') }}
        </v-card-subtitle>
        <v-card-text>
          <v-row>
            <v-col cols="12" sm="6">
              <v-text-field
                :label="$t('label.price_multiplier')"
                v-model="formula.multiplier"
                prefix="x"
                inputmode="decimal"
                placeholder="1.00"
                clearable
                :error-messages="errors['priceFormula.multiplier']"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                :label="$t('label.price_offset')"
                v-model="formula.offset"
                prefix="Rp"
                inputmode="numeric"
                clearable
                :error-messages="errors['priceFormula.offset']"
              />
            </v-col>
          </v-row>
          <v-text-field
            v-for="(_, index) in formula.discounts"
            :key="index"
            :label="`${$t('label.discount')} ${index + 1}`"
            v-model="formula.discounts[index]"
            suffix="%"
            inputmode="decimal"
            clearable
            @click:clear="formula.discounts.splice(index, 1)"
            :error-messages="errors['priceFormula.profitMargins']"
          />
          <v-btn
            :prepend-icon="mdiPlus"
            color="primary"
            variant="tonal"
            @click="formula.discounts.push('')"
            >{{ $t('btn.add_discount') }}</v-btn
          >
        </v-card-text>
      </v-card>

      <v-switch
        v-if="customerId"
        v-model="archived.value.value"
        :label="$t('label.archived')"
        :hint="$t('label.customer_archived_hint')"
        persistent-hint
        color="primary"
        inset
      />
    </v-card-text>

    <v-card-actions>
      <v-spacer></v-spacer>
      <ActionDelete
        v-if="customerId"
        :loading="isDeleting"
        @click="executeDelete({ id: customerId })"
      ></ActionDelete>
      <ActionConfirm :loading="isCreating || isUpdating">{{
        customerId ? $t('btn.update') : $t('btn.create')
      }}</ActionConfirm>
    </v-card-actions>
  </v-form>
</template>

<script setup lang="ts">
import { Cities } from '#imports';
import { mdiPlus } from '@mdi/js';
import { useMutation, useQuery } from 'villus';
import {
  CreateCustomerDocument,
  DeleteCustomerDocument,
  GetCustomerDocument,
  UpdateCustomerDocument,
} from '~/api/generated/types';
import { CustomerSchema } from '~/validation/schema';

const props = defineProps<{ customerId?: string | null }>();
const customerId = props.customerId;
const emit = defineEmits(['form-submit']);
const { t } = useI18n();
const snack = useSnackbarStore();

const { handleSubmit, setValues, setFieldValue, errors } = useForm({
  validationSchema: toTypedSchema(CustomerSchema),
  initialValues: { priceFormula: null, archived: false },
});
const name = useField<string>('name');
const address = useField<string | null>('address');
const city = useField<string | null>('city');
const town = useField<string | null>('town');
const phone = useField<string | null>('phone');
const note = useField<string | null>('note');
const archived = useField<boolean>('archived');

// Typed as shown (0.8, 25000, 10 %); turned into the stored form below.
const formula = reactive({
  multiplier: '' as string | null,
  offset: '' as string | null,
  discounts: [] as string[],
});

watch(
  formula,
  () => {
    const multiplier = formula.multiplier?.trim().replace(',', '.') || null;
    const offset = formula.offset?.replace(/[^\d-]/g, '') || null;
    const discounts = formula.discounts
      .map((d) => d?.trim().replace(',', '.'))
      .filter(Boolean)
      .map((d) => (isNaN(Number(d)) ? d : convertPercentToDecimal(d)));
    setFieldValue(
      'priceFormula',
      multiplier || offset || discounts.length
        ? {
            multiplier,
            offset: offset === null ? null : Number(offset),
            profitMargins: discounts,
          }
        : null,
    );
  },
  { deep: true },
);

if (customerId) {
  useQuery({
    query: GetCustomerDocument,
    variables: { id: customerId },
    tags: [CACHE_CUSTOMER],
    cachePolicy: 'network-only',
    onData({ getCustomer: c }) {
      setValues({
        name: c.name,
        address: c.address,
        city: c.city,
        town: c.town,
        phone: formatPhone(c.phone),
        note: c.note,
        archived: c.archived,
      });
      formula.multiplier = c.priceFormula?.multiplier ?? '';
      formula.offset = c.priceFormula?.offset?.toString() ?? '';
      formula.discounts = (c.priceFormula?.profitMargins ?? []).map((d) =>
        Number(convertDecimalToPercent(d)).toString(),
      );
    },
  });
}

const refetchTags = [CACHE_CUSTOMERS, CACHE_CUSTOMER];
const onSaved = () => {
  emit('form-submit');
  snack.show(t('status.saved'), SnackColor.Success);
};
const {
  execute: executeCreate,
  isFetching: isCreating,
  error: createError,
} = useMutation(CreateCustomerDocument, { refetchTags, onData: onSaved });
const {
  execute: executeUpdate,
  isFetching: isUpdating,
  error: updateError,
} = useMutation(UpdateCustomerDocument, {
  // A rename or new formula shows on the purchase order list too.
  refetchTags: [...refetchTags, CACHE_PURCHASE_ORDERS],
  onData: onSaved,
});
const {
  execute: executeDelete,
  isFetching: isDeleting,
  error: deleteError,
} = useMutation(DeleteCustomerDocument, {
  refetchTags,
  onData() {
    emit('form-submit');
    snack.show(t('status.deleted'), SnackColor.Success);
  },
});

const onSubmit = handleSubmit((data) => {
  if (customerId) {
    executeUpdate({ id: customerId, data });
  } else {
    const { archived: _, ...create } = data;
    executeCreate({ data: create });
  }
});
</script>
