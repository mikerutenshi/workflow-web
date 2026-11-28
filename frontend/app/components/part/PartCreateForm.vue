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

      <v-number-input
        v-model="order.value.value"
        :error-messages="order.errorMessage.value"
        :label="$t('label.display_order')"
        :hint="$t('label.display_order_hint')"
        persistent-hint
        :min="1"
        control-variant="split"
        clearable
      />

      <v-switch
        id="part-repeatable"
        v-model="isRepeatable.value.value"
        :label="$t('label.repeatable')"
        :hint="$t('label.repeatable_hint')"
        :error-messages="isRepeatable.errorMessage.value"
        persistent-hint
        color="primary"
        class="mt-2"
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
  initialValues: { order: null, isRepeatable: false },
});
const name = useField<string>('name');
const order = useField<number | null>('order');
const isRepeatable = useField<boolean>('isRepeatable');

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
        isRepeatable: part.isRepeatable,
      });
    },
  });
}

const onSubmit = handleSubmit((data) => {
  if (partId) {
    executeUpdate({ id: partId, data });
  } else {
    executeCreate({ data });
  }
});
</script>
