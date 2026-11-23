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

      <v-text-field
        :label="$t('label.price_per_pair')"
        v-maska="priceMask"
        @update:model-value="
          (value) => pricePerPair.setValue(cleanRupiahToNumber(value))
        "
        :model-value="pricePerPair.value.value"
        inputmode="numeric"
        :error-messages="pricePerPair.errorMessage.value"
      />

      <v-card variant="outlined" class="mt-2">
        <v-card-title class="text-subtitle-1">
          {{ $t('label.available_sizes') }}
        </v-card-title>
        <v-card-text>
          <v-progress-linear v-if="isFetchingSizes" indeterminate />
          <div v-for="group in sizesByGender" :key="group.gender" class="mb-3">
            <div class="d-flex align-center ga-2">
              <span class="text-body-2 font-weight-medium">
                {{ $t(renderGender(group.gender)) }}
              </span>
              <v-btn
                size="x-small"
                variant="text"
                color="primary"
                @click="setGender(group.sizes, true)"
                >{{ $t('btn.select_all') }}</v-btn
              >
              <v-btn
                size="x-small"
                variant="text"
                @click="setGender(group.sizes, false)"
                >{{ $t('btn.clear') }}</v-btn
              >
            </div>
            <v-chip-group
              v-model="selectedSizeIds"
              multiple
              column
              selected-class="text-primary"
            >
              <v-chip
                v-for="size in group.sizes"
                :key="size.id"
                :value="size.id"
                filter
                variant="outlined"
                size="small"
                >{{ size.eu }}</v-chip
              >
            </v-chip-group>
          </div>
        </v-card-text>
      </v-card>
    </v-card-text>

    <v-card-actions>
      <v-spacer></v-spacer>
      <ActionDelete
        v-if="sizedMaterialId"
        :loading="isDeleting"
        @click="executeDelete({ id: sizedMaterialId })"
      ></ActionDelete>
      <ActionConfirm v-if="sizedMaterialId" :loading="isUpdating">{{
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
  CreateSizedMaterialDocument,
  DeleteSizedMaterialDocument,
  GetSizedMaterialDocument,
  GetSizesDocument,
  UpdateSizedMaterialDocument,
  type Gender,
  type SizeFragment,
} from '~/api/generated/types';
import { SizedMaterialSchema } from '~/validation/schema';

const { t } = useI18n();
const route = useRoute();
const emit = defineEmits(['form-submit']);
const props = defineProps<{
  sizedMaterialId?: string | null;
}>();
const sizedMaterialId =
  props.sizedMaterialId || (route.params.id as string | undefined);

const validationSchema = toTypedSchema(SizedMaterialSchema);
const { handleSubmit, setValues, setFieldValue } = useForm({
  validationSchema,
  initialValues: { sizeIds: [] },
});
const code = useField<string>('code');
const name = useField<string>('name');
const pricePerPair = useField<number | null>('pricePerPair');

const selectedSizeIds = ref<string[]>([]);
watch(
  selectedSizeIds,
  (ids) => setFieldValue('sizeIds', [...ids]),
  { deep: true },
);

const { data: sizesData, isFetching: isFetchingSizes } = useQuery({
  query: GetSizesDocument,
  tags: [CACHE_SIZES],
});
const sizesByGender = computed(() => {
  const groups = new Map<Gender, SizeFragment[]>();
  for (const size of sizesData.value?.getSizes ?? []) {
    groups.set(size.gender, [...(groups.get(size.gender) ?? []), size]);
  }
  return [...groups.entries()].map(([gender, sizes]) => ({
    gender,
    sizes: sizes.sort((a, b) => Number(a.eu) - Number(b.eu)),
  }));
});

function setGender(sizes: SizeFragment[], selected: boolean) {
  const ids = new Set(selectedSizeIds.value);
  for (const size of sizes) {
    if (selected) ids.add(size.id);
    else ids.delete(size.id);
  }
  selectedSizeIds.value = [...ids];
}

const snack = useSnackbarStore();
const {
  execute: executeCreate,
  error: createError,
  isFetching: isCreating,
} = useMutation(CreateSizedMaterialDocument, {
  onData() {
    emit('form-submit');
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags: [CACHE_SIZED_MATERIALS],
});
const {
  execute: executeUpdate,
  error: updateError,
  isFetching: isUpdating,
} = useMutation(UpdateSizedMaterialDocument, {
  onData() {
    emit('form-submit');
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags: [CACHE_SIZED_MATERIALS, CACHE_SIZED_MATERIAL, CACHE_PRODUCT],
});
const {
  execute: executeDelete,
  isFetching: isDeleting,
  error: deleteError,
} = useMutation(DeleteSizedMaterialDocument, {
  refetchTags: [CACHE_SIZED_MATERIALS],
  onData(data) {
    if (data.deleteSizedMaterial) {
      emit('form-submit');
      snack.show(t('status.deleted'), SnackColor.Success);
    }
  },
});

if (sizedMaterialId) {
  useQuery({
    query: GetSizedMaterialDocument,
    variables: { id: sizedMaterialId },
    tags: [CACHE_SIZED_MATERIAL],
    onData(data) {
      const material = data.getSizedMaterial;
      setValues({
        code: material.code,
        name: material.name,
        pricePerPair: material.pricePerPair,
      });
      selectedSizeIds.value = material.sizes.map((size) => size.id);
    },
  });
}

const onSubmit = handleSubmit((data) => {
  if (sizedMaterialId) {
    executeUpdate({ id: sizedMaterialId, data });
  } else {
    executeCreate({ data });
  }
});
</script>
