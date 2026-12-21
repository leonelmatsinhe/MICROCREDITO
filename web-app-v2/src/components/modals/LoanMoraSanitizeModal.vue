<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    persistent
  >
    <q-card style="width: 620px; max-width: 96vw; border-radius: 16px">
      <!-- Header -->
      <q-card-section class="row items-center bg-primary text-white q-py-md">
        <q-icon name="gavel" size="24px" class="q-mr-sm" />
        <div class="col">
          <div class="text-subtitle1 text-weight-bold">
            Parar Contagem de Mora / Sanear Dívida
          </div>
          <div class="text-caption" style="opacity: 0.85">
            Crédito #{{ loan?.id }} · Registo auditável com nota de esclarecimento obrigatória
          </div>
        </div>
        <q-btn flat round dense icon="close" color="white" v-close-popup />
      </q-card-section>

      <q-card-section class="q-pa-md q-gutter-md" style="max-height: 75vh; overflow-y: auto">
        <!-- Resumo financeiro actual -->
        <div class="row q-col-gutter-sm">
          <div class="col-4">
            <q-card flat bordered class="q-pa-sm text-center" style="border-radius: 10px">
              <div class="text-caption text-grey-6">Capital + Juros</div>
              <div class="text-subtitle2 text-weight-bold text-grey-9">
                {{ formatMoney(currentPrincipal) }}
              </div>
            </q-card>
          </div>
          <div class="col-4">
            <q-card flat bordered class="q-pa-sm text-center" style="border-radius: 10px">
              <div class="text-caption text-grey-6">Mora Actual</div>
              <div class="text-subtitle2 text-weight-bold text-negative">
                {{ formatMoney(currentMora) }}
              </div>
            </q-card>
          </div>
          <div class="col-4">
            <q-card flat bordered class="q-pa-sm text-center" style="border-radius: 10px">
              <div class="text-caption text-grey-6">Total em Dívida</div>
              <div class="text-subtitle2 text-weight-bold text-primary">
                {{ formatMoney(currentPrincipal + currentMora) }}
              </div>
            </q-card>
          </div>
        </div>

        <!-- Aviso caso a mora já esteja parada -->
        <q-banner
          v-if="loan?.moraFrozen"
          rounded
          class="bg-amber-1 text-amber-10"
          style="border: 1px solid #ffe082"
        >
          <template v-slot:avatar>
            <q-icon name="pause_circle" color="amber-9" size="24px" />
          </template>
          <div class="text-weight-bold">
            Contagem de mora actualmente parada ({{ modeLabel(loan.moraFrozenMode) }})
            <span v-if="loan.moraFrozenAt"> desde {{ formatDate(loan.moraFrozenAt) }}</span>
          </div>
          <div v-if="loan.moraFrozenNote" class="text-caption q-mt-xs">
            Nota actual: "{{ loan.moraFrozenNote }}"
          </div>
        </q-banner>

        <!-- Escolha da acção -->
        <div>
          <div class="text-caption text-weight-bold text-grey-8 q-mb-xs">
            1. Seleccione a medida a aplicar *
          </div>
          <div class="q-gutter-sm">
            <q-card
              v-for="opt in actionOptions"
              :key="opt.value"
              flat
              bordered
              class="cursor-pointer q-pa-sm transition-all"
              :class="selectedAction === opt.value ? opt.activeClass : ''"
              style="border-radius: 12px"
              @click="selectedAction = opt.value"
            >
              <div class="row items-start no-wrap">
                <q-radio
                  v-model="selectedAction"
                  :val="opt.value"
                  :color="opt.color"
                  dense
                  class="q-mr-sm q-mt-xs"
                />
                <div class="col">
                  <div class="row items-center q-gutter-xs">
                    <q-icon :name="opt.icon" :color="opt.color" size="18px" />
                    <span class="text-weight-bold text-body2">{{ opt.title }}</span>
                    <q-badge v-if="opt.badge" :color="opt.color" outline rounded style="font-size: 10px">
                      {{ opt.badge }}
                    </q-badge>
                  </div>
                  <div class="text-caption text-grey-7 q-mt-xs">{{ opt.desc }}</div>
                </div>
              </div>
            </q-card>
          </div>
        </div>

        <!-- Data de corte (para congelamento) -->
        <div v-if="selectedAction === 'FREEZE_MORA'">
          <q-input
            v-model="effectiveDate"
            type="date"
            outlined
            dense
            label="Data de corte da paragem de mora"
            hint="A contagem diária pára nesta data; a mora já acumulada até este dia fica congelada."
            :max="todayIso"
          />
        </div>

        <!-- Categoria do motivo -->
        <q-select
          v-model="reasonCode"
          :options="reasonOptions"
          outlined
          dense
          emit-value
          map-options
          label="2. Motivo principal *"
        />

        <!-- Nota de esclarecimento obrigatória -->
        <q-input
          v-model="note"
          type="textarea"
          outlined
          autogrow
          :rows="3"
          label="3. Nota de esclarecimento (obrigatória) *"
          placeholder="Descreva de forma clara os motivos da paragem da contagem de mora ou da impossibilidade de cobrança (ex.: situação extrema verificada em visita, incapacidade económica, falecimento, acordo de saneamento...)"
          counter
          :rules="[
            val => (val && val.trim().length >= 10) || 'Escreva pelo menos 10 caracteres de esclarecimento'
          ]"
        />

        <!-- Confirmação explícita para saneamento definitivo (Write-off) -->
        <q-banner
          v-if="selectedAction === 'WRITE_OFF'"
          rounded
          class="bg-red-1 text-red-10"
          style="border: 1px solid #ef9a9a"
        >
          <template v-slot:avatar>
            <q-icon name="warning" color="negative" size="26px" />
          </template>
          <div class="text-weight-bold">Atenção — Saneamento / Abate Definitivo</div>
          <div class="text-caption q-mt-xs">
            Esta operação encerra o crédito #{{ loan?.id }} como <strong>Saneado / Incobrável</strong>,
            pára toda a contagem de mora, retira o saldo da carteira activa em atraso e cancela alertas automáticos de cobrança.
            O histórico e a nota de esclarecimento permanecem registados para auditoria e extracto PDF.
          </div>
          <q-checkbox
            v-model="confirmWriteOff"
            color="negative"
            dense
            class="q-mt-sm text-weight-bold"
            label="Confirmo o saneamento/abate definitivo desta dívida."
          />
        </q-banner>
      </q-card-section>

      <q-separator />

      <q-card-actions align="right" class="q-pa-md">
        <q-btn flat no-caps label="Cancelar" color="grey-7" v-close-popup :disable="submitting" />
        <q-btn
          unelevated
          no-caps
          rounded
          :color="submitColor"
          :icon="submitIcon"
          :label="submitLabel"
          :loading="submitting"
          :disable="!canSubmit"
          @click="submit"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useQuasar } from 'quasar'
import { api } from '@/boot/axios'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  loan: { type: Object, default: null },
  currentMora: { type: Number, default: 0 },
  currentPrincipal: { type: Number, default: 0 }
})

const emit = defineEmits(['update:modelValue', 'done'])
const $q = useQuasar()

const todayIso = new Date().toISOString().slice(0, 10)
const selectedAction = ref('FREEZE_MORA')
const reasonCode = ref('SITUACAO_EXTREMA')
const effectiveDate = ref(todayIso)
const note = ref('')
const confirmWriteOff = ref(false)
const submitting = ref(false)

watch(() => props.modelValue, (open) => {
  if (open) {
    selectedAction.value = props.loan?.moraFrozen ? 'WAIVE_MORA' : 'FREEZE_MORA'
    reasonCode.value = 'SITUACAO_EXTREMA'
    effectiveDate.value = todayIso
    note.value = ''
    confirmWriteOff.value = false
  }
})

const actionOptions = computed(() => {
  const opts = [
    {
      value: 'FREEZE_MORA',
      title: 'Parar contagem de mora (Congelar no valor actual)',
      desc: 'Os juros de mora diária deixam de contar a partir da data de corte. A mora já acumulada fica fixa e o crédito continua aberto para negociação/pagamento.',
      icon: 'pause_circle',
      color: 'amber-9',
      badge: 'Reversível',
      activeClass: 'bg-amber-1 border-amber'
    },
    {
      value: 'WAIVE_MORA',
      title: 'Parar contagem e perdoar/zerar mora acumulada',
      desc: 'Pára a contagem diária e elimina toda a mora acumulada. O cliente fica apenas com o saldo de capital e juros contratuais.',
      icon: 'money_off',
      color: 'teal-8',
      badge: 'Perdão de mora',
      activeClass: 'bg-teal-1'
    },
    {
      value: 'WRITE_OFF',
      title: 'Sanear / Abater dívida como incobrável (Write-off)',
      desc: 'Encerra definitivamente o crédito quando a cobrança se tornou impossível ou em situação extrema irreversível, retirando-o da carteira activa em atraso.',
      icon: 'gavel',
      color: 'negative',
      badge: 'Definitivo',
      activeClass: 'bg-red-1'
    }
  ]

  if (props.loan?.moraFrozen && Number(props.loan?.status) === 1) {
    opts.push({
      value: 'RESUME_MORA',
      title: 'Retomar contagem de juros de mora',
      desc: 'Reactiva o cálculo diário dos juros de mora sobre o saldo em aberto deste crédito.',
      icon: 'play_circle',
      color: 'primary',
      badge: 'Reverter paragem',
      activeClass: 'bg-blue-1'
    })
  }
  return opts
})

const reasonOptions = [
  { label: 'Situação financeira extrema do mutuário', value: 'SITUACAO_EXTREMA' },
  { label: 'Cobrança tornou-se impossível', value: 'COBRANCA_IMPOSSIVEL' },
  { label: 'Falecimento do mutuário', value: 'FALECIMENTO' },
  { label: 'Doença grave ou invalidez', value: 'DOENCA_GRAVE' },
  { label: 'Insolvência comprovada / perda de rendimento', value: 'INSOLVENCIA' },
  { label: 'Mutuário incontactável / paradeiro desconhecido', value: 'DESAPARECIMENTO' },
  { label: 'Acordo de saneamento / reestruturação', value: 'ACORDO_SANEAMENTO' },
  { label: 'Retoma de cobrança / incumprimento de acordo', value: 'RETOMA_COBRANCA' },
  { label: 'Outro motivo justificado', value: 'OUTRO' }
]

const submitColor = computed(() => {
  if (selectedAction.value === 'WRITE_OFF') return 'negative'
  if (selectedAction.value === 'WAIVE_MORA') return 'teal-8'
  if (selectedAction.value === 'RESUME_MORA') return 'primary'
  return 'amber-9'
})

const submitIcon = computed(() => {
  if (selectedAction.value === 'WRITE_OFF') return 'gavel'
  if (selectedAction.value === 'WAIVE_MORA') return 'money_off'
  if (selectedAction.value === 'RESUME_MORA') return 'play_circle'
  return 'pause_circle'
})

const submitLabel = computed(() => {
  if (selectedAction.value === 'WRITE_OFF') return 'Confirmar Saneamento / Abate'
  if (selectedAction.value === 'WAIVE_MORA') return 'Parar e Zerar Mora'
  if (selectedAction.value === 'RESUME_MORA') return 'Retomar Contagem de Mora'
  return 'Parar Contagem de Mora'
})

const canSubmit = computed(() => {
  if (!props.loan?.id) return false
  if (note.value.trim().length < 10) return false
  if (selectedAction.value === 'WRITE_OFF' && !confirmWriteOff.value) return false
  return true
})

const formatMoney = (v) =>
  `${Number(v || 0).toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MZN`

const formatDate = (d) => {
  if (!d) return '—'
  const parts = String(d).slice(0, 10).split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : d
}

const modeLabel = (m) => {
  if (m === 'WAIVE') return 'Mora perdoada/zerada'
  if (m === 'WRITE_OFF') return 'Dívida saneada'
  return 'Mora congelada'
}

const submit = async () => {
  if (!canSubmit.value) return
  submitting.value = true
  try {
    const { data } = await api.post(`/api/loan/${props.loan.id}/mora-action`, {
      action: selectedAction.value,
      reasonCode: reasonCode.value,
      effectiveDate: effectiveDate.value,
      note: note.value.trim()
    })
    if (data?.success) {
      $q.notify({
        type: 'positive',
        message: data.message || 'Operação registada com sucesso.',
        timeout: 4500
      })
      emit('update:modelValue', false)
      emit('done', data.result)
    } else {
      $q.notify({ type: 'negative', message: data?.message || 'Não foi possível concluir a operação.' })
    }
  } catch (err) {
    $q.notify({
      type: 'negative',
      message: err?.response?.data?.message || 'Erro ao registar operação de mora/saneamento.'
    })
  } finally {
    submitting.value = false
  }
}
</script>
