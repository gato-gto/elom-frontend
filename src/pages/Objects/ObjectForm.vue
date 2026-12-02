<!-- src/pages/Objects/ObjectForm.vue -->
<template>
  <div>
    <!-- Generic Form -->
    <GenericForm
      :config="formConfig"
      :initial-data="initialFormData"
      :on-submit="handleSubmit"
      :on-cancel="handleCancel"
      :validate-on-change="true"
      :reset-on-submit="false"
    />
  </div>
</template>

<script setup lang="ts">
import { stageSelectOptions } from '@/constants/stages'
import { DEFAULT_WORK_STATUS, workStatusOptions } from '@/constants/workStatus'
import { computed, onMounted } from 'vue'
import { useObjectsStore } from '@/stores/objects'
import { useEmployeesStore, getResponsibleEmployees } from '@/stores/employees'
import { useAuthStore } from '@/stores/auth'
import { usePermissions } from '@/composables/usePermissions'
import type { SiteObject, ObjectRequest } from '@/api/types'
import type { GenericFormConfig } from '@/types/generic'
import GenericForm from '@/components/GenericForm.vue'
import { useErrorHandler } from '@/composables/useErrorHandler'

const props = defineProps<{
  initial?: SiteObject | null
}>()

const emit = defineEmits<{
  saved: []
  cancel: []
}>()

const objectsStore = useObjectsStore()
const employeesStore = useEmployeesStore()
const auth = useAuthStore()
const { handleFormError } = useErrorHandler()
const { canCreateRequests } = usePermissions()
// F-1094 (ревью; ответ владельца 11): архив объекта (активность) — решение руководства, у кого есть право удалять
// объекты; сервер остальным отвечает 403. Бригадир флажок не видит.
// F-1151 (заказчик 02.12): «в архив может только мастер аккаунт отправить» — и вернуть оттуда (сервер так же)
const canArchiveObject = computed(() => !!auth.me?.is_superuser)

// Проверка: ограниченный доступ (как requester - может только себе назначать)
const isLimitedAccess = computed(() => canCreateRequests.value)

// Form configuration
const formConfig = computed<GenericFormConfig<ObjectRequest>>(() => ({
  title: props.initial ? 'Редактировать объект' : 'Новый объект',
  subtitle: 'Заполните информацию об объекте',
  sections: [

  ],
  fields: [
    {
      key: 'name',
      type: 'input',
      label: 'Название объекта',
      placeholder: 'Введите название объекта',
      required: true,
      order: 1,
      width: 'half',
      validation: {
        minLength: 2,
        maxLength: 128  // F-221: match BE Object.name max_length=128
      }
    },
    {
      key: 'responsible',
      type: 'select',
      label: 'Ответственный',
      placeholder: '— выберите ответственного —',
      options: employeeOptions.value,
      order: 2,
      width: 'half',
      // Аудит A1 / инвариант: у объекта ОБЯЗАН быть ответственный (нельзя сохранить без него).
      // F-1119 (ревью-14): у бригадира при правке поле заблокировано и не отправляется (сервер его не меняет) —
      // обязательность там не проверяем, иначе объект без ответственного было не сохранить вовсе.
      required: !(isLimitedAccess.value && props.initial),
      // Для бригадиров поле заблокировано - они всегда ответственные за свои объекты
      disabled: isLimitedAccess.value,
      // F-1118 (ревью-13): подсказка — только при создании; при правке сервер ответственного не меняет (F-1113)
      help: isLimitedAccess.value && !props.initial ? 'Вы автоматически назначены ответственным за этот объект' : undefined
    },
    {
      key: 'address',
      type: 'textarea',
      label: 'Адрес',
      placeholder: 'Введите адрес объекта',
      order: 3,
      width: 'full',
      rows: 2,
      validation: {
        maxLength: 256  // F-221: match BE Object.address max_length=256
      },
      customClass: 'min-h-0'
    },
    {
      key: 'key_person_name',
      type: 'input',
      label: 'Ключевое лицо',
      placeholder: 'Введите имя ключевого лица (прораба)',
      order: 4,
      width: 'half',
      validation: {
        maxLength: 128
      },
      help: 'Имя прораба или другого ключевого лица на объекте'
    },
    {
      key: 'current_stage',
      type: 'select',
      label: 'Текущий этап работ',
      placeholder: '— выберите этап —',
      options: stageOptions,
      required: true,
      order: 5,
      width: 'half',
      help: 'Этап строительства самого объекта — он идёт независимо от нас; выберите фактический'
    },
    {
      // F-1151: статус работ — отдельно от этапа и архива. «Сдача», «Выполнен», «Временно остановлен» сервер
      // не даст поставить, пока на объекте не возвращён инструмент (ответ — списком «что и у кого»)
      key: 'work_status',
      type: 'select',
      label: 'Статус работ',
      options: workStatusOptions(),
      required: true,
      order: 5.5,
      width: 'half',
      help: '«Выполнен» и «Временно остановлен» — только когда весь инструмент с объекта возвращён'
    },
    {
      key: 'key_person_contacts',
      type: 'textarea',
      label: 'Контакты',
      placeholder: 'Введите контакты ключевого лица (телефон, email и т.д.)',
      order: 6,
      width: 'full',
      required: true,
      validation: {
        minLength: 1,
        maxLength: 500
      },
    },
    {
      key: 'location_url',
      type: 'input',
      label: 'Ссылка на карту',
      placeholder: 'https://yandex.ru/maps/... или https://maps.google.com/...',
      order: 7,
      width: 'full',
      help: 'Укажите ссылку на Яндекс.Карты или Google Maps для точного местоположения объекта',
      validation: {
        pattern: /^https?:\/\/.+/,
        maxLength: 256  // F-221: match BE Object.location_url max_length=256
      }
    },
    {
      key: 'date_start',
      type: 'date',
      label: 'Начало работ (сроки застройщика)',
      order: 8,
      width: 'half'
    },
    {
      key: 'date_end',
      type: 'date',
      label: 'Окончание работ (сроки застройщика)',
      order: 9,
      width: 'half'
    },
    {
      key: 'is_active',
      type: 'checkbox',
      label: 'Активный объект',
      order: 10,
      width: 'full',
      condition: () => canArchiveObject.value
    }
  ],
  submitText: props.initial ? 'Обновить' : 'Создать',
  cancelText: 'Отмена',
  showCancel: true
}))

// Stage options — F-1033: из единого источника
const stageOptions = stageSelectOptions()

// Initial form data
const initialFormData = computed<ObjectRequest>(() => {
  const currentUserProfileId = auth.me?.profile_id // ✅ профиль, не user id

  if (props.initial) {
    return {
      name: props.initial.name,
      address: props.initial.address || '',
      is_active: props.initial.is_active,
      location_url: props.initial.location_url,
      // F-1118 (ревью-13): при правке — настоящий ответственный объекта (сервер его бригадиру не меняет, F-1113)
      responsible: props.initial.responsible,
      current_stage: props.initial.current_stage || undefined,
      work_status: props.initial.work_status || DEFAULT_WORK_STATUS,
      key_person_name: props.initial.key_person_name || '',
      key_person_contacts: props.initial.key_person_contacts || '',
      date_start: props.initial.date_start,
      date_end: props.initial.date_end
    }
  }

  // Для новых объектов: если текущий пользователь - бригадир, автоматически назначаем его ответственным
  return {
    name: '',
    address: '',
    is_active: true,
    location_url: undefined,
    responsible: isLimitedAccess.value ? currentUserProfileId : undefined,
    current_stage: undefined, // F-1034: объект берём на любом этапе — предзаполнять нечем, выбор обязателен
    work_status: DEFAULT_WORK_STATUS,
    key_person_name: '',
    key_person_contacts: '',
    date_start: undefined,
    date_end: undefined
  }
})

// Computed options
const employeeOptions = computed(() => {
  // F-1118 (ревью-13): правка объекта бригадиром — в (заблокированном) поле настоящий ответственный
  if (isLimitedAccess.value && props.initial) {
    const id = Number(props.initial.responsible)
    const me = auth.me
    const label = me && Number(me.profile_id) === id
      ? (`${me.first_name || ''} ${me.last_name || ''}`.trim() || me.username)
      : (props.initial.responsible_name || 'текущий ответственный')
    return id ? [{ value: id, label }] : []
  }
  // Для бригадиров (создание) показываем только их самих
  if (isLimitedAccess.value && auth.me) {
    const currentUserName =
      `${auth.me.first_name || ''} ${auth.me.last_name || ''}`.trim() || auth.me.username

    return [
      // ✅ value должен быть profile_id (число)
      { value: Number(auth.me.profile_id), label: currentUserName }
    ]
  }

  const allEmployees = employeesStore.items

  // Используем централизованную функцию; brigadierOnly=true — ответственный ОБЪЕКТА только бригадир
  // (инвариант F-184; BE validate_responsible иначе даёт 400 на админа — аудит B1).
  const options = getResponsibleEmployees(true)
    .map((emp: any) => ({
      value: Number(emp.profile_id),
      label: `${emp.first_name} ${emp.last_name}`.trim() || emp.username
    }))

  if (props.initial?.responsible) {
    const responsibleProfileId = props.initial.responsible

    const hasAlready = options.some(o => o.value === Number(responsibleProfileId))
    if (!hasAlready) {
      const responsibleEmployee = allEmployees.find((emp: any) => emp.profile_id === responsibleProfileId)
      if (responsibleEmployee) {
        options.push({
          value: Number(responsibleEmployee.profile_id),
          label:
            `${responsibleEmployee.first_name} ${responsibleEmployee.last_name}`.trim() ||
            responsibleEmployee.username
        })
      } else {
        // fallback чтобы select не ломался
        options.push({ value: Number(responsibleProfileId), label: `ID профиля: ${responsibleProfileId}` })
      }
    }
  }

  return options
})


// Methods
async function handleSubmit(formData: ObjectRequest) {
  try {
    // Подготовка данных для отправки
    const submitData: ObjectRequest = {
      ...formData,
      // Конвертируем responsible в число, если это строка
      responsible: formData.responsible 
        ? (typeof formData.responsible === 'string' 
          ? parseInt(formData.responsible, 10) 
          : Number(formData.responsible))
        : undefined,
      // Убеждаемся, что key_person_contacts не пустое (т.к. поле обязательное)
      // Если поле пустое, валидация формы должна была его отклонить
      key_person_contacts: formData.key_person_contacts?.trim() || '',
      // F-874: очищенный location_url шлём как '' (не undefined) — иначе axios вырезает ключ из
      // PATCH и открепление ссылки на карту молча теряется (форма пишет «успех», ссылка остаётся).
      // BE CharField(blank=True, default="") принимает '' (не null).
      location_url: formData.location_url?.trim() || ''
    }

    if (props.initial) {
      // F-1119 (ревью-14, MED): бригадир ответственного не меняет (F-1113) — не шлём поле вовсе: присланный
      // настоящий ответственный, у которого сняли роль «Бригадир», давал 400 на любую правку объекта
      if (isLimitedAccess.value) { delete submitData.responsible }
      await objectsStore.update(props.initial.id, submitData)
    } else {
      await objectsStore.create(submitData)
    }

    emit('saved')
  } catch (error) {
    await handleFormError(error, 'object')
    throw error
  }
}

function handleCancel() {
  emit('cancel')
}

// Load data on mount
onMounted(async () => {
  // F-718: справочник сотрудников — ПОЛНЫМ списком (employees=29 > desktop page_size 20). Без
  // page_size:1000 дропдаун «Ответственный» резался и на десктопе; guard length===0 к тому же не
  // дозагружал уже усечённый (20) стор с чужого экрана → грузим безусловно и целиком.
  await employeesStore.fetchList({ page_size: 1000, ordering: 'username' })
})
</script>