<template>
  <q-dialog v-model="isOpen" persistent transition-show="scale" transition-hide="fade">
    <q-card class="reverse-dialog-card column no-wrap" style="width: 560px; max-width: 95vw; border-radius: 14px; overflow: hidden">
      <!-- ═══════ HEADER ═══════ -->
      <q-card-section
        class="row items-center q-py-sm q-px-md text-white"
        :class="doneResult ? 'bg-teal-8' : 'bg-negative'"
      >
        <q-avatar size="34px" class="bg-white q-mr-sm" :class="doneResult ? 'text-teal-8' : 'text-negative'">
          <q-icon :name="doneResult ? 'check_circle' : 'undo'" size="20px" />
        </q-avatar>
        <div class="col">
          <div class="text-subtitle1 text-weight-bold" style="line-height: 1.2">
            {{ doneResult ? 'Estorno Concluído com Sucesso' : 'Estornar Pagamento' }}
          </div>
          <div class="text-caption" style="font-size: 11px; opacity: 0.9">
            {{ doneResult ? 'A referência foi libertada e os saldos foram ajustados' : `Anulação formal com auditoria · Pagamento #${payment?.id || '—'}` }}
          </div>
        </div>
        <q-btn flat round dense icon="close" class="text-white" :disable="submitting" @click="close" />
      </q-card-section>

      <!-- ═══════ ETAPA 2: SUCESSO DO ESTORNO ═══════ -->
      <q-card-section v-if="doneResult" class="q-pa-md">
        <div class="text-center q-mb-md">
          <q-avatar size="62px" color="teal-1" text-color="teal-9" icon="task_alt" class="q-mb-sm" />
          <div class="text-subtitle1 text-weight-bold text-dark">
            Pagamento #{{ doneResult.tranzactionId }} estornado
          </div>
          <div class="text-h6 text-weight-bold text-negative q-mt-xs">
            {{ formatMoney(doneResult.amountReversed) }}
          </div>
        </div>

        <q-list dense bordered separator class="rounded-borders bg-grey-1 q-mb-md" style="font-size: 12px">
          <q-item>
            <q-item-section avatar><q-icon name="event_repeat" color="primary" size="18px" /></q-item-section>
            <q-item-section>
              Prestação restaurada para <strong>{{ doneResult.newStatus === 0 ? 'Pendente' : 'Parcial' }}</strong>
              <span v-if="doneResult.reversedExtraInstallments?.length">
                (+{{ doneResult.reversedExtraInstallments.length }} prestação(ões) de excedente revertida(s))
              </span>
            </q-item-section>
          </q-item>
          <q-item v-if="doneResult.loanReopened">
            <q-item-section avatar><q-icon name="lock_open" color="orange-9" size="18px" /></q-item-section>
            <q-item-section>Crédito reaberto de <strong>Liquidado</strong> para <strong>Activo</strong></q-item-section>
          </q-item>
          <q-item v-if="doneResult.reciboOriginalNumero">
            <q-item-section avatar><q-icon name="receipt_long" color="negative" size="18px" /></q-item-section>
            <q-item-section>Recibo <strong>{{ doneResult.reciboOriginalNumero }}</strong> marcado como <strong>ANULADO</strong> (AT)</q-item-section>
          </q-item>
          <q-item v-if="doneResult.originalRef">
            <q-item-section avatar><q-icon name="vpn_key" color="positive" size="18px" /></q-item-section>
            <q-item-section>
              Referência <strong class="font-mono">{{ doneResult.originalRef }}</strong> libertada para reutilização
            </q-item-section>
          </q-item>
        </q-list>

        <div class="row q-col-gutter-sm">
          <div v-if="allowReapply" class="col-12 col-sm-7">
            <q-btn
              unelevated
              rounded
              no-caps
              color="positive"
              icon="person_add"
              label="Registar no Cliente Correcto"
              class="full-width text-weight-bold"
              @click="reapplyNow"
            >
              <q-tooltip>Abre o terminal de pagamento já preenchido com este valor, canal e referência</q-tooltip>
            </q-btn>
          </div>
          <div :class="allowReapply ? 'col-12 col-sm-5' : 'col-12'">
            <q-btn
              outline
              rounded
              no-caps
              color="grey-8"
              label="Concluir e Fechar"
              class="full-width"
              @click="close"
            />
          </div>
        </div>
      </q-card-section>

      <!-- ═══════ ETAPA 1: FORMULÁRIO DE CONFIRMAÇÃO ═══════ -->
      <template v-else>
        <q-card-section class="q-pa-md scroll" style="max-height: 75vh">
          <!-- Resumo do Pagamento Alvo -->
          <div class="summary-box q-pa-sm rounded-borders q-mb-md">
            <div class="row q-col-gutter-xs items-center">
              <div class="col-12 col-sm-7">
                <div class="text-caption text-grey-7" style="font-size: 10px; text-transform: uppercase">Mutuário</div>
                <div class="text-weight-bold text-dark" style="font-size: 13.5px">
                  {{ payment?.customerName || `Conta #${payment?.accountNumber || '—'}` }}
                </div>
                <div class="text-caption text-grey-7" style="font-size: 11px">
                  Conta #{{ payment?.accountNumber || '—' }}
                  <span v-if="payment?.installmentOrder"> · {{ payment.installmentOrder }}ª prestação</span>
                </div>
              </div>
              <div class="col-12 col-sm-5 text-sm-right">
                <div class="text-caption text-grey-7" style="font-size: 10px; text-transform: uppercase">Montante a Estornar</div>
                <div class="text-h6 text-weight-bold text-negative" style="line-height: 1.15">
                  {{ formatMoney(payment?.totalAmount ?? payment?.amount) }}
                </div>
                <div class="text-caption text-grey-7 font-mono" style="font-size: 10.5px">
                  Ref: {{ payment?.tranzactionReference || payment?.reference || '—' }}
                </div>
              </div>
            </div>
          </div>

          <!-- Aviso de Impactos -->
          <q-banner dense rounded class="bg-amber-1 text-amber-10 q-mb-md" style="border: 1px solid #fcd34d; font-size: 11.5px">
            <template v-slot:avatar>
              <q-icon name="info" color="amber-9" size="20px" />
            </template>
            <div class="text-weight-bold q-mb-xs">O que acontece ao confirmar este estorno:</div>
            <ul class="q-my-none q-pl-md" style="line-height: 1.45">
              <li>A prestação (e eventual excedente) volta ao estado anterior e o empréstimo reabre se tiver sido liquidado.</li>
              <li>O recibo oficial é marcado como <strong>ANULADO</strong> (nunca apagado — conformidade AT).</li>
              <li>O saldo da conta bancária e do caixa é ajustado com movimento de <strong>SAÍDA (Estorno)</strong>.</li>
              <li>A referência do comprovativo fica <strong>livre</strong> para ser lançada no cliente correcto.</li>
            </ul>
          </q-banner>

          <!-- Atalhos de Motivo Comum -->
          <div class="text-caption text-weight-bold text-grey-8 q-mb-xs" style="font-size: 11px">
            Motivo do estorno *
          </div>
          <div class="row q-gutter-xs q-mb-sm">
            <q-chip
              v-for="preset in reasonPresets"
              :key="preset"
              clickable
              dense
              outline
              :color="selectedPreset === preset ? 'negative' : 'grey-7'"
              :text-color="selectedPreset === preset ? 'negative' : 'grey-8'"
              size="sm"
              @click="selectPreset(preset)"
            >
              {{ preset }}
            </q-chip>
          </div>

          <!-- Justificação Detalhada -->
          <q-input
            v-model="reason"
            type="textarea"
            outlined
            dense
            autogrow
            :rows="2"
            maxlength="240"
            counter
            label="Justificação obrigatória (mín. 10 caracteres) *"
            placeholder="Ex.: Pagamento validado no cliente errado — comprovativo pertence à conta #..."
            :error="reason.trim().length > 0 && reason.trim().length < 10"
            error-message="Introduza pelo menos 10 caracteres para a trilha de auditoria."
            class="q-mb-sm"
          />

          <!-- Opção de Notificação ao Cliente -->
          <q-checkbox
            v-model="notifyCustomer"
            dense
            size="sm"
            color="primary"
            label="Enviar notificação interna no portal do mutuário a informar sobre a anulação"
            class="text-caption text-grey-8 q-mb-sm block"
          />

          <!-- Confirmação Explícita -->
          <q-checkbox
            v-model="confirmed"
            dense
            size="sm"
            color="negative"
            class="text-caption text-weight-medium text-dark block"
          >
            Confirmo que verifiquei os dados e pretendo estornar formalmente este pagamento.
          </q-checkbox>
        </q-card-section>

        <q-separator />

        <q-card-actions align="right" class="q-pa-sm q-px-md bg-grey-1">
          <q-btn flat rounded no-caps color="grey-8" label="Cancelar" :disable="submitting" @click="close" />
          <q-btn
            unelevated
            rounded
            no-caps
            color="negative"
            icon="undo"
            label="Confirmar Estorno"
            class="text-weight-bold q-px-md"
            :loading="submitting"
            :disable="!canSubmit"
            @click="submitReversal"
          />
        </q-card-actions>
      </template>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useQuasar } from 'quasar'
import { api } from '@/boot/axios'
import { formatMoney } from '@/utils/formatters'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  payment: { type: Object, default: null },
  allowReapply: { type: Boolean, default: true }
})

const emit = defineEmits(['update:modelValue', 'reversed', 'reapply'])

const $q = useQuasar()

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const reasonPresets = [
  'Pagamento validado no cliente errado',
  'Valor registado incorrectamente',
  'Pagamento lançado em duplicado',
  'Canal ou referência incorrecta'
]

const selectedPreset = ref('')
const reason = ref('')
const notifyCustomer = ref(false)
const confirmed = ref(false)
const submitting = ref(false)
const doneResult = ref(null)

watch(isOpen, (open) => {
  if (open) {
    selectedPreset.value = ''
    reason.value = ''
    notifyCustomer.value = false
    confirmed.value = false
    doneResult.value = null
  }
})

const canSubmit = computed(() => {
  return !!props.payment?.id && reason.value.trim().length >= 10 && confirmed.value && !submitting.value
})

function selectPreset(preset) {
  selectedPreset.value = preset
  if (!reason.value.trim() || reasonPresets.includes(reason.value.trim())) {
    reason.value = preset
  } else if (!reason.value.includes(preset)) {
    reason.value = `${preset} — ${reason.value.trim()}`
  }
}

async function submitReversal() {
  if (!canSubmit.value) return
  submitting.value = true
  try {
    const { data } = await api.post(`/api/tranzaction/${props.payment.id}/reverse`, {
      reason: reason.value.trim(),
      notifyCustomer: notifyCustomer.value
    })
    if (!data?.success) {
      $q.notify({
        type: 'negative',
        message: data?.message || 'Não foi possível estornar o pagamento.',
        position: 'top'
      })
      return
    }
    doneResult.value = data.result || {
      tranzactionId: props.payment.id,
      amountReversed: Number(props.payment.totalAmount ?? props.payment.amount) || 0,
      originalRef: props.payment.tranzactionReference || props.payment.reference || '',
      reapplyDraft: {
        amount: Number(props.payment.totalAmount ?? props.payment.amount) || 0,
        paymentMethod: Number(props.payment.paymentMethod) || 1,
        tranzactionReference: props.payment.tranzactionReference || props.payment.reference || '',
        bankAccountId: props.payment.bank_account_id || null
      }
    }
    $q.notify({
      type: 'positive',
      message: data.message || 'Pagamento estornado com sucesso!',
      position: 'top'
    })
    emit('reversed', doneResult.value)
  } catch (error) {
    const msg = error.response?.data?.message || 'Erro ao estornar o pagamento.'
    $q.notify({ type: 'negative', message: msg, position: 'top', timeout: 5000 })
  } finally {
    submitting.value = false
  }
}

function reapplyNow() {
  const draft = doneResult.value?.reapplyDraft || null
  isOpen.value = false
  if (draft) {
    emit('reapply', draft)
  }
}

function close() {
  isOpen.value = false
}
</script>

<style scoped>
.summary-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}
.font-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
</style>
