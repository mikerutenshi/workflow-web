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

      <v-select
        v-model="kindChoice"
        :items="kindItems"
        :label="$t('label.default_kind')"
        :hint="$t('label.default_kind_hint')"
        persistent-hint
        class="mb-4"
      />

      <v-number-input
        v-model="order.value.value"
        :error-messages="order.errorMessage.value"
        :label="$t('label.display_order')"
        :hint="$t('label.display_order_hint')"
        persistent-hint
        :min="0"
        control-variant="split"
      />
    </v-card-text>

    <v-card-actions>
      <v-spacer></v-spacer>
      <ActionDelete
        v-if="partId"
        :loading="isDeleting"
        @click="executeDelete({ id: partId })"
      ></ActionDelete>
      <ActionConfirm v-if="partId" :loading="isUpdating">{{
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
  CreatePartDocument,
  DeletePartDocument,
  GetPartDocument,
  PartKind,
  UpdatePartDocument,
} from '~/api/generated/types';
import { PartSchema } from '~/validation/schema';

const { t } = useI18n();
const route = useRoute();
const emit = defineEmits(['form-submit']);
const props = defineProps<{
  partId?: string | null;
}>();
const partId = props.partId || (route.params.id as string | undefined);

const validationSchema = toTypedSchema(PartSchema);
const { handleSubmit, setValues } = useForm({
  validationSchema,
  initialValues: { order: 0, defaultKind: null },
});
const name = useField<string>('name');
const order = useField<number>('order');
const defaultKind = useField<PartKind | null>('defaultKind');

// "Both" is stored as null; the select can't hold null as an item value.
const BOTH = 'BOTH';
const kindItems = computed(() => [
  { value: PartKind.Cutting, title: t('part_kind.CUTTING') },
  { value: PartKind.Sized, title: t('part_kind.SIZED') },
  { value: BOTH, title: t('part_kind.BOTH') },
]);
const kindChoice = computed({
  get: () => defaultKind.value.value ?? BOTH,
  set: (value: string) =>
    defaultKind.setValue(value === BOTH ? null : (value as PartKind)),
});

// Part names show up in the product group BOM and product forms.
const refetchTags = [
  CACHE_PARTS,
  CACHE_PART,
  CACHE_PRODUCT_GROUPS,
  CACHE_PRODUCT_GROUP,
];

const snack = useSnackbarStore();
const {
  execute: executeCreate,
  error: createError,
  isFetching: isCreating,
} = useMutation(CreatePartDocument, {
  onData() {
    emit('form-submit');
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags: [CACHE_PARTS],
});
const {
  execute: executeUpdate,
  error: updateError,
  isFetching: isUpdating,
} = useMutation(UpdatePartDocument, {
  onData() {
    emit('form-submit');
    snack.show(t('status.saved'), SnackColor.Success);
  },
  refetchTags,
});
const {
  execute: executeDelete,
  isFetching: isDeleting,
  error: deleteError,
} = useMutation(DeletePartDocument, {
  refetchTags: [CACHE_PARTS],
  onData(data) {
    if (data.deletePart) {
      emit('form-submit');
      snack.show(t('status.deleted'), SnackColor.Success);
    }
  },
});

if (partId) {
  useQuery({
    query: GetPartDocument,
    variables: { id: partId },
    tags: [CACHE_PART],
    onData(data) {
      const part = data.getPart;
      setValues({
        name: part.name,
        order: part.order,
        defaultKind: part.defaultKind ?? null,
      });
    },
  });
}

const onSubmit = handleSubmit((data) => {
  const payload = { ...data, defaultKind: data.defaultKind ?? null };
  if (partId) {
    executeUpdate({ id: partId, data: payload });
  } else {
    executeCreate({ data: payload });
  }
});
</script>
