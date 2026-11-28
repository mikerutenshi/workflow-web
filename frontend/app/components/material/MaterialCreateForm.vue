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
            v-model="unit.value.value"
            :items="unitItems"
            :label="$t('label.material_unit')"
            :error-messages="unit.errorMessage.value"
            :disabled="!!isPerSize.value.value"
            :hint="isPerSize.value.value ? $t('label.per_size_uses_pairs') : undefined"
            persistent-hint
          />
        </v-col>
      </v-row>

      <v-switch
        id="material-per-size"
        v-model="isPerSize.value.value"
        :label="$t('label.per_shoe_size')"
        :hint="$t('label.per_shoe_size_hint')"
        persistent-hint
        color="primary"
        class="mb-2"
      />

      <v-select
        v-model="partIds.value.value"
        :items="partsData?.getParts ?? []"
        item-value="id"
        item-title="name"
        :label="$t('label.used_for')"
        :error-messages="partIds.errorMessage.value"
        :loading="isFetchingParts"
        multiple
        chips
        closable-chips
      />
    </v-card-text>

    <v-card-actions>
      <v-spacer></v-spacer>
      <ActionDelete
        v-if="materialId"
        :loading="isDeleting"
        @click="executeDelete({ id: materialId })"
      ></ActionDelete>
      <ActionConfirm v-if="materialId" :loading="isUpdating">{{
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
  CreateMaterialDocument,
  DeleteMaterialDocument,
  GetMaterialDocument,
  GetPartsDocument,
  MaterialUnit,
  UpdateMaterialDocument,
} from '~/api/generated/types';
import { MaterialSchema } from '~/validation/schema';

const { t } = useI18n();
const route = useRoute();
const emit = defineEmits(['form-submit']);
const props = defineProps<{
  materialId?: string | null;
}>();
const materialId = props.materialId || (route.params.id as string | undefined);

const validationSchema = toTypedSchema(MaterialSchema);
const { handleSubmit, setValues } = useForm({
  validationSchema,
  initialValues: { unit: MaterialUnit.Sqft, isPerSize: false },
});
const name = useField<string>('name');
const pricePerUnit = useField<number | null>('pricePerUnit');
const unit = useField<MaterialUnit>('unit');
const isPerSize = useField<boolean>('isPerSize');
const partIds = useField<string[]>('partIds');

// A per-size material is counted in pairs of a size.
watch(
  () => isPerSize.value.value,
  (on) => {
    if (on) unit.setValue(MaterialUnit.Pair);
  },
);

const { data: partsData, isFetching: isFetchingParts } = useQuery({
  query: GetPartsDocument,
  tags: [CACHE_PARTS],
});

// Area units first, then length, count, weight, volume, package units.
const unitItems = computed(() =>
  MATERIAL_UNIT_ORDER.map((value) => ({
    value,
    title: t(`material_unit.${value}`),
  })),
);

const snack = useSnackbarStore();
const {
  execute: executeCreate,
  error: createError,
  isFetching: isCreating,
} = useMutation(CreateMaterialDocument, {
  onData() {
    emit('form-submit');
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags: [CACHE_MATERIALS],
});
const {
  execute: executeUpdate,
  error: updateError,
  isFetching: isUpdating,
} = useMutation(UpdateMaterialDocument, {
  onData() {
    emit('form-submit');
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags: [CACHE_MATERIALS, CACHE_MATERIAL, CACHE_PRODUCT],
});
const {
  execute: executeDelete,
  isFetching: isDeleting,
  error: deleteError,
} = useMutation(DeleteMaterialDocument, {
  refetchTags: [CACHE_MATERIALS],
  onData(data) {
    if (data.deleteMaterial) {
      emit('form-submit');
      snack.show(t('status.deleted'), SnackColor.Success);
    }
  },
});

if (materialId) {
  useQuery({
    query: GetMaterialDocument,
    variables: { id: materialId },
    tags: [CACHE_MATERIAL],
    onData(data) {
      const material = data.getMaterial;
      setValues({
        name: material.name,
        pricePerUnit: material.pricePerUnit,
        unit: material.unit,
        isPerSize: material.isPerSize,
        partIds: material.parts.map((part) => part.id),
      });
    },
  });
}

const onSubmit = handleSubmit((data) => {
  if (materialId) {
    executeUpdate({ id: materialId, data });
  } else {
    executeCreate({ data });
  }
});
</script>
