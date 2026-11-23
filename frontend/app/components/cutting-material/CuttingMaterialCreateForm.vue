<template>
  <v-form @submit.prevent="onSubmit" class="h-100 d-flex flex-column">
    <v-card-text>
      <v-row v-if="createError || updateError || deleteError">
        <v-col>
          <v-alert type="error">
            {{ extractGraphQlError(createError || updateError || deleteError) }}
          </v-alert>
        </v-col>
      </v-row>

      <v-text-field
        v-model="code.value.value"
        :error-messages="code.errorMessage.value"
        :label="$t('label.code')"
      />

      <v-text-field
        v-model="name.value.value"
        :error-messages="name.errorMessage.value"
        :label="$t('label.name')"
      />

      <v-row>
        <v-col cols="12" sm="7">
          <v-text-field
            :label="$t('label.price_per_unit')"
            v-maska="priceMask"
            @update:model-value="
              (value) => pricePerUnit.setValue(cleanRupiahToNumber(value))
            "
            :model-value="pricePerUnit.value.value"
            inputmode="numeric"
            :error-messages="pricePerUnit.errorMessage.value"
          />
        </v-col>
        <v-col cols="12" sm="5">
          <v-select
            v-model="areaUnit.value.value"
            :items="areaUnitItems"
            :label="$t('label.area_unit')"
            :error-messages="areaUnit.errorMessage.value"
          />
        </v-col>
      </v-row>
    </v-card-text>

    <v-card-actions>
      <v-spacer></v-spacer>
      <ActionDelete
        v-if="cuttingMaterialId"
        :loading="isDeleting"
        @click="executeDelete({ id: cuttingMaterialId })"
      ></ActionDelete>
      <ActionConfirm v-if="cuttingMaterialId" :loading="isUpdating">{{
        $t('btn.update')
      }}</ActionConfirm>
      <ActionConfirm v-else :loading="isCreating">{{
        $t('btn.create')
      }}</ActionConfirm>
    </v-card-actions>
  </v-form>
</template>

<script setup lang="ts">
import { useMutation, useQuery } from 'villus';
import { useRoute } from 'vue-router';
import {
  AreaUnit,
  CreateCuttingMaterialDocument,
  DeleteCuttingMaterialDocument,
  GetCuttingMaterialDocument,
  UpdateCuttingMaterialDocument,
} from '~/api/generated/types';
import { CuttingMaterialSchema } from '~/validation/schema';

const { t } = useI18n();
const route = useRoute();
const emit = defineEmits(['form-submit']);
const props = defineProps<{
  cuttingMaterialId?: string | null;
}>();
const cuttingMaterialId =
  props.cuttingMaterialId || (route.params.id as string | undefined);

const validationSchema = toTypedSchema(CuttingMaterialSchema);
const { handleSubmit, setValues } = useForm({
  validationSchema,
  initialValues: { areaUnit: AreaUnit.Sqft },
});
const code = useField<string>('code');
const name = useField<string>('name');
const pricePerUnit = useField<number | null>('pricePerUnit');
const areaUnit = useField<AreaUnit>('areaUnit');

const areaUnitItems = computed(() =>
  Object.values(AreaUnit).map((unit) => ({
    value: unit,
    title: t(`area_unit.${unit}`),
  })),
);

const snack = useSnackbarStore();
const {
  execute: executeCreate,
  error: createError,
  isFetching: isCreating,
} = useMutation(CreateCuttingMaterialDocument, {
  onData() {
    emit('form-submit');
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags: [CACHE_CUTTING_MATERIALS],
});
const {
  execute: executeUpdate,
  error: updateError,
  isFetching: isUpdating,
} = useMutation(UpdateCuttingMaterialDocument, {
  onData() {
    emit('form-submit');
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags: [CACHE_CUTTING_MATERIALS, CACHE_CUTTING_MATERIAL, CACHE_PRODUCT],
});
const {
  execute: executeDelete,
  isFetching: isDeleting,
  error: deleteError,
} = useMutation(DeleteCuttingMaterialDocument, {
  refetchTags: [CACHE_CUTTING_MATERIALS],
  onData(data) {
    if (data.deleteCuttingMaterial) {
      emit('form-submit');
      snack.show(t('status.deleted'), SnackColor.Success);
    }
  },
});

if (cuttingMaterialId) {
  useQuery({
    query: GetCuttingMaterialDocument,
    variables: { id: cuttingMaterialId },
    tags: [CACHE_CUTTING_MATERIAL],
    onData(data) {
      const material = data.getCuttingMaterial;
      setValues({
        code: material.code,
        name: material.name,
        pricePerUnit: material.pricePerUnit,
        areaUnit: material.areaUnit,
      });
    },
  });
}

const onSubmit = handleSubmit((data) => {
  if (cuttingMaterialId) {
    executeUpdate({ id: cuttingMaterialId, data });
  } else {
    executeCreate({ data });
  }
});
</script>
