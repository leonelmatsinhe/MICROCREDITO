<template>
  <div class="q-pa-md credits-page">
    <!-- ============ HEADER ============ -->
    <div class="row items-center q-mb-md no-wrap" data-tour="loans-header">
      <div class="col">
        <div class="text-h5 text-weight-bold">Créditos</div>
        <div class="text-caption text-grey-5">Pendentes, desembolsados, terminados e rejeitados</div>
      </div>
      <div class="col-auto q-gutter-sm">
        <q-btn
          outline
          color="primary"
          icon="picture_as_pdf"
          label="PDF"
          no-caps
          rounded
          size="sm"
          :disable="filteredRows.length === 0"
          @click="exportPDF"
        />
        <q-btn
          outline
          color="teal"
          icon="table_chart"
          label="Excel"
          no-caps
          rounded
          size="sm"
          :disable="filteredRows.length === 0"
          @click="exportExcel"
        />
        <q-btn
          color="primary"
          icon="person_add"
          label="Conceder Crédito"
          unelevated
          rounded
          size="sm"
          no-caps
          @click="router.push('/mutuarios')"
        />
      </div>
    </div>

    <!-- ============ FILTROS ============ -->
    <q-card flat bordered class="q-mb-md filters-card" style="border-radius: 12px" data-tour="loans-filtros">
      <q-card-section class="q-py-sm">
        <div class="row q-col-gutter-sm items-center">
          <div class="col-12 col-md-4">
            <q-input
              v-model="search"
              dense
              outlined
              placeholder="Pesquisar por nome, conta ou telefone..."
              clearable
              @clear="resetPage"
              @keyup.enter="resetPage"
            >
              <template v-slot:prepend>
                <q-icon name="search" size="18px" />
              </template>
            </q-input>
          </div>
          <div class="col-6 col-md-2">
            <q-input v-model="dateFrom" dense outlined label="Data início" type="date" input-style="font-size: 12px" @update:model-value="resetPage" />
          </div>
          <div class="col-6 col-md-2">
            <q-input v-model="dateTo" dense outlined label="Data fim" type="date" input-style="font-size: 12px" @update:model-value="resetPage" />
          </div>
          <div class="col-6 col-md-2">
            <q-select
              v-model="managerFilter"
              dense
              outlined
              label="Gestor de crédito"
              clearable
              emit-value
              map-options
              :options="managerOptions"
              @update:model-value="resetPage"
            />
          </div>
          <div class="col-6 col-md-2 text-right">
            <q-btn flat round dense icon="filter_list_off" color="grey" size="sm" @click="clearFilters">
              <q-tooltip>Limpar filtros</q-tooltip>
            </q-btn>
            <q-btn flat round dense icon="refresh" color="primary" size="sm" :loading="loading" @click="fetchLoans">
              <q-tooltip>Actualizar</q-tooltip>
            </q-btn>
          </div>
        </div>
      </q-card-section>

      <!-- Segmentos -->
      <q-tabs
        v-model="tab"
        data-tour="loans-tabs"
        class="q-px-sm"
        align="left"
        dense
        inline-label
        active-color="primary"
        indicator-color="primary"
        @update:model-value="resetPage"
      >
        <q-tab
          v-for="seg in segments"
          :key="seg.key"
          :name="seg.key"
          :icon="seg.icon"
          no-caps
        >
          {{ seg.label }}
          <q-badge
            :color="seg.key === tab ? 'primary' : 'grey-5'"
            rounded
            class="q-ml-xs"
            :label="counts[seg.key]"
          />
        </q-tab>
      </q-tabs>
    </q-card>

    <!-- ============ RESUMO DO SEGMENTO ============ -->
    <div v-if="!loading && filteredRows.length > 0" class="row q-col-gutter-sm q-mb-md">
      <div v-for="stat in segmentStats" :key="stat.label" class="col-6 col-sm-3">
        <q-card flat bordered class="stat-card" :class="stat.tone || ''">
          <q-card-section class="q-py-sm">
            <div class="text-caption text-grey-6">{{ stat.label }}</div>
            <div class="text-subtitle1 text-weight-bold">{{ stat.money ? moneyRaw(stat.value) : stat.value }}</div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- ============ CARREGAMENTO / VAZIO / TABELA ============ -->
    <div v-if="loading" class="text-center q-pa-xl">
      <q-spinner-dots size="40px" color="primary" />
      <div class="text-caption text-grey-5 q-mt-sm">A carregar créditos...</div>
    </div>

    <q-card v-else flat bordered class="table-card" style="border-radius: 12px; overflow: hidden" data-tour="loans-table">
      <q-card-section v-if="filteredRows.length === 0" class="text-center q-pa-xl">
        <q-icon name="account_balance_wallet" size="64px" color="grey-4" />
        <div class="text-h6 text-grey-6 q-mt-md">Nenhum crédito {{ segment.single.toLowerCase() }}</div>
        <div class="text-caption text-grey-5 q-mb-md">
          {{ isFiltering ? 'Ajuste os filtros para ver mais resultados.' : `Não existem créditos ${segment.label.toLowerCase()} para esta empresa.` }}
        </div>
      </q-card-section>

      <q-table
        v-else
        :rows="filteredRows"
        :columns="columns"
        row-key="id"
        flat
        bordered
        dense
        separator="horizontal"
        :rows-per-page-options="[15, 25, 50, 100]"
        v-model:pagination="pagination"
        class="credits-table"
      >
        <template v-slot:body-cell-customer="props">
          <q-td :props="props">
            <div class="row items-center no-wrap">
              <div class="table-borrower-name" style="font-size: 13px">{{ props.row.customerName }}</div>
              <q-badge
                v-if="Number(props.row.isSelfRegistered) === 1"
                color="teal"
                outline
                rounded
                class="q-ml-xs"
                style="font-size: 9px"
              >
                Auto-cadastro
              </q-badge>
            </div>
          </q-td>
        </template>

        <!-- Valor / moeda -->
        <template v-slot:body-cell-amount="props">
          <q-td :props="props" class="text-right">
            <span class="text-weight-bold" style="font-size: 13px">{{ formatMoney(props.row.amount) }}</span>
          </q-td>
        </template>
        <template v-slot:body-cell-totalPaid="props">
          <q-td :props="props" class="text-right">
            <span class="text-positive text-weight-medium" style="font-size: 13px">{{ formatMoney(props.row.totalPaid) }}</span>
          </q-td>
        </template>
        <template v-slot:body-cell-totalLateInterestPaid="props">
          <q-td :props="props" class="text-right">
            <span :class="props.row.totalLateInterestPaid > 0 ? 'text-orange-9 text-weight-medium' : 'text-grey-6'" style="font-size: 13px">
              {{ formatMoney(props.row.totalLateInterestPaid) }}
            </span>
          </q-td>
        </template>
        <template v-slot:body-cell-totalDiscount="props">
          <q-td :props="props" class="text-right">
            <span v-if="props.row.totalDiscount > 0" class="text-teal text-weight-medium" style="font-size: 13px">
              −{{ formatMoney(props.row.totalDiscount) }}
            </span>
            <span v-else class="text-grey-5">—</span>
          </q-td>
        </template>

        <!-- Taxa -->
        <template v-slot:body-cell-rate="props">
          <q-td :props="props" class="text-center">
            <span v-if="Number(props.row.interestRate) > 0" class="text-weight-medium">{{ formatInterestRate(props.row.interestRate) }}</span>
            <span v-else class="text-grey-5">A definir</span>
          </q-td>
        </template>

        <!-- Período -->
        <template v-slot:body-cell-installments="props">
          <q-td :props="props" class="text-center">
            <span class="text-weight-medium">{{ formatPeriod(props.row.numberOfInstallments) }}</span>
          </q-td>
        </template>

        <!-- Data de solicitação -->
        <template v-slot:body-cell-date="props">
          <q-td :props="props" class="text-center">
            <div style="font-size: 12px">{{ formatDateShort(props.row.dateCreated) || '—' }}</div>
          </q-td>
        </template>

        <!-- Data de desembolso -->
        <template v-slot:body-cell-disbursement="props">
          <q-td :props="props" class="text-center">
            <div style="font-size: 12px">{{ formatDateShort(props.row.disbursementDate) || '—' }}</div>
          </q-td>
        </template>

        <!-- Vencimento: data da última prestação -->
        <template v-slot:body-cell-due="props">
          <q-td :props="props" class="text-center">
            <div>
              <span :class="props.row.hasOverdue ? 'text-weight-bold text-negative' : 'text-weight-medium'" style="font-size: 12px">
                {{ formatDateShort(props.row.finalDueDate) || '—' }}
              </span>
            </div>
            <div v-if="props.row.hasOverdue" class="text-caption" style="font-size: 10px">
              <q-badge color="negative" rounded>{{ props.row.overdueCount }} em atraso</q-badge>
            </div>
          </q-td>
        </template>

        <!-- Estado do ciclo de aprovação (SPRINT 5): Rascunho → … → Desembolsado -->
        <template v-slot:body-cell-state="props">
          <q-td :props="props" class="text-center">
            <q-badge :color="approvalStateColor(props.row)" text-color="white" rounded>
              {{ approvalStateLabel(props.row) }}
            </q-badge>
            <div
              v-if="rowApprovalState(props.row) === 'APROVADO_PARCIALMENTE'"
              class="text-caption text-grey-6"
              style="font-size: 10px"
            >
              Comitê de Crédito — falta a 2.ª aprovação
            </div>
          </q-td>
        </template>

        <!-- Ações: o olho abre sempre o painel do mutuário — é lá que estão os
             pagamentos, recibos e prestações. O antigo atalho (receipt_long) para
             a página /loans/:id foi retirado: duplicava a ficha do mutuário. -->
        <template v-slot:body-cell-actions="props">
          <q-td :props="props" class="text-center">
            <div class="row items-center no-wrap justify-center" style="gap: 2px">
              <!-- GARANTIAS: cadastro antes da aprovação (base inicial de análise).
                   Sem este atalho, o cadastro só existia no detalhe do mutuário. -->
              <q-btn
                flat
                round
                dense
                icon="security"
                color="orange"
                size="xs"
                @click.stop="openGuarantees(props.row)"
              >
                <q-tooltip>Garantias do crédito (obrigatórias antes de aprovar)</q-tooltip>
              </q-btn>

              <!-- Linha do tempo de aprovação — quem aprovou e quando (SPRINT 5) -->
              <q-btn
                flat
                round
                dense
                icon="history"
                color="blue-8"
                size="xs"
                @click.stop="openTimeline(props.row)"
              >
                <q-tooltip>Linha do tempo de aprovação (quem aprovou e quando)</q-tooltip>
              </q-btn>

              <!-- Rejeitados: reabrir (re-submeter) + painel do mutuário + eliminar -->
              <template v-if="segment.key === 'rejected'">
                <q-btn
                  flat round dense icon="restart_alt" color="teal" size="xs"
                  @click.stop="confirmReopen(props.row)"
                >
                  <q-tooltip>Reabrir pedido (editar e re-submeter)</q-tooltip>
                </q-btn>
                <q-btn
                  flat round dense icon="visibility" color="primary" size="xs"
                  @click.stop="goToCustomer(props.row.accountNumber)"
                >
                  <q-tooltip>Abrir painel do mutuário</q-tooltip>
                </q-btn>
                <q-btn
                  flat round dense icon="delete" color="negative" size="xs"
                  @click.stop="confirmDelete(props.row)"
                >
                  <q-tooltip>Eliminar pedido</q-tooltip>
                </q-btn>
              </template>

              <!-- Pendentes: acções do ciclo de aprovação (SPRINT 5) + revisão + eliminar -->
              <template v-else-if="segment.key === 'pending'">
                <!-- Rascunho → o Gestor valida a instrução (submete ao Admin) -->
                <q-btn
                  v-if="rowApprovalState(props.row) === 'RASCUNHO'"
                  flat round dense icon="task_alt" color="indigo" size="xs"
                  @click.stop="submitDraft(props.row)"
                >
                  <q-tooltip>Validar instrução e submeter ao Admin</q-tooltip>
                </q-btn>
                <!-- APROVAR (decisão do Admin — não mexe no caixa) -->
                <q-btn
                  v-if="isAdminUser && ['AGUARDANDO_APROVACAO', 'APROVADO_PARCIALMENTE'].includes(rowApprovalState(props.row))"
                  flat round dense icon="how_to_vote" color="positive" size="xs"
                  @click.stop="openDecision(props.row)"
                >
                  <q-tooltip>Aprovar (exclusivo do Administrador)</q-tooltip>
                </q-btn>
                <!-- Preparar desembolso (Aprovado → Aguardando Desembolso) -->
                <q-btn
                  v-if="isAdminUser && rowApprovalState(props.row) === 'APROVADO'"
                  flat round dense icon="event_available" color="indigo" size="xs"
                  @click.stop="prepareDisbursement(props.row)"
                >
                  <q-tooltip>Marcar como aguardando desembolso</q-tooltip>
                </q-btn>
                <!-- DESEMBOLSAR (mexe no caixa — exclusivo do Admin) -->
                <q-btn
                  v-if="isAdminUser && ['APROVADO', 'AGUARDANDO_DESEMBOLSO'].includes(rowApprovalState(props.row))"
                  flat round dense icon="payments" color="primary" size="xs"
                  @click.stop="openApproval(props.row)"
                >
                  <q-tooltip>Desembolsar (mexe no caixa — exclusivo do Administrador)</q-tooltip>
                </q-btn>
                <q-btn
                  flat round dense icon="fact_check" color="teal" size="xs"
                  @click.stop="openReview(props.row)"
                >
                  <q-tooltip>Revisar documentos</q-tooltip>
                </q-btn>
                <q-btn
                  flat round dense icon="visibility" color="primary" size="xs"
                  @click.stop="goToCustomer(props.row.accountNumber)"
                >
                  <q-tooltip>Abrir painel do mutuário</q-tooltip>
                </q-btn>
                <q-btn
                  flat round dense icon="delete" color="negative" size="xs"
                  @click.stop="confirmDelete(props.row)"
                >
                  <q-tooltip>Eliminar pedido</q-tooltip>
                </q-btn>
              </template>

              <!-- Desembolsados / Terminados: alterar data de concessão (≤7 dias e sem pagamentos) + invalidar + painel + eliminar -->
              <template v-else>
                <q-btn
                  v-if="segment.key === 'active'"
                  flat round dense icon="edit_calendar" size="xs"
                  :color="props.row.canChangeConcessionDate ? 'teal-8' : 'grey-5'"
                  :disable="!props.row.canChangeConcessionDate"
                  @click.stop="openChangeConcessionDate(props.row)"
                >
                  <q-tooltip v-if="!props.row.canChangeConcessionDate">
                    {{ props.row.changeConcessionDateBlockedReason || 'Não é possível alterar a data de concessão' }}
                  </q-tooltip>
                  <q-tooltip v-else>
                    Alterar data de concessão e actualizar documentos legais
                    <span v-if="props.row.daysRemainingForDateChange != null">
                      (restam {{ props.row.daysRemainingForDateChange }} dia{{ props.row.daysRemainingForDateChange === 1 ? '' : 's' }})
                    </span>
                  </q-tooltip>
                </q-btn>
                <q-btn
                  v-if="segment.key === 'active'"
                  flat round dense icon="undo" size="xs"
                  :color="Number(props.row.totalPaid) > 0 ? 'grey-5' : 'orange-8'"
                  :disable="Number(props.row.totalPaid) > 0"
                  @click.stop="confirmInvalidateDisbursement(props.row)"
                >
                  <q-tooltip v-if="Number(props.row.totalPaid) > 0">
                    Não é possível invalidar — existem pagamentos associados a este crédito
                  </q-tooltip>
                  <q-tooltip v-else>Invalidar desembolso e voltar a Pendentes</q-tooltip>
                </q-btn>
                <q-btn
                  flat round dense icon="visibility" color="primary" size="xs"
                  @click.stop="goToCustomer(props.row.accountNumber)"
                >
                  <q-tooltip>Abrir painel do mutuário</q-tooltip>
                </q-btn>
                <q-btn
                  flat round dense icon="delete" size="xs"
                  :color="Number(props.row.totalPaid) > 0 ? 'grey-5' : 'negative'"
                  :disable="Number(props.row.totalPaid) > 0"
                  @click.stop="confirmDelete(props.row)"
                >
                  <q-tooltip v-if="Number(props.row.totalPaid) > 0">
                    Não é possível eliminar — existem pagamentos associados a este crédito
                  </q-tooltip>
                  <q-tooltip v-else>Eliminar crédito</q-tooltip>
                </q-btn>
              </template>
            </div>
          </q-td>
        </template>
      </q-table>
    </q-card>

    <!-- Eliminar pedido -->
    <q-dialog v-model="showDeleteConfirm" persistent>
      <q-card style="border-radius: 12px; min-width: 320px">
        <q-card-section class="row items-center q-pb-none">
          <q-avatar icon="warning" color="negative" text-color="white" size="40px" />
          <div class="q-ml-md">
            <div class="text-h6">Eliminar Crédito</div>
            <div class="text-caption text-grey-6">Eliminação permanente e irreversível.</div>
          </div>
        </q-card-section>
        <q-card-section>
          <div class="text-body2">
            Esta acção elimina permanentemente o crédito da conta <strong>{{ deletingLoan?.accountNumber }}</strong>,
            incluindo prestações, dívidas e garantias associadas.
            <template v-if="Number(deletingLoan?.totalPaid) > 0">
              <div class="text-negative text-weight-medium q-mt-sm">
                <q-icon name="warning" size="16px" class="q-mr-xs" />
                Não é possível eliminar — existem {{ Number(deletingLoan?.totalPaid) > 0 ? 'pagamentos' : '' }} registados neste crédito.
              </div>
            </template>
            <template v-else>
              <div v-if="Number(deletingLoan?.status) === 1" class="text-primary text-weight-medium q-mt-sm">
                <q-icon name="account_balance_wallet" size="16px" class="q-mr-xs" />
                Os valores desembolsados (e a taxa administrativa, se cobrada) serão devolvidos/estornados nas respectivas contas de origem.
              </div>
              <div class="q-mt-xs">Os registos financeiros não poderão ser recuperados. Deseja continuar?</div>
            </template>
          </div>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat label="Cancelar" color="grey" :disable="deleting" v-close-popup />
          <q-btn
            unelevated
            label="Eliminar"
            color="negative"
            :loading="deleting"
            :disable="Number(deletingLoan?.totalPaid) > 0"
            @click="deleteLoanConfirmed"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Invalidar desembolso -->
    <q-dialog v-model="showInvalidateConfirm" persistent>
      <q-card style="border-radius: 12px; min-width: 320px; max-width: 460px">
        <q-card-section class="row items-center q-pb-none">
          <q-avatar icon="undo" color="orange-8" text-color="white" size="40px" />
          <div class="q-ml-md">
            <div class="text-h6">Invalidar Desembolso</div>
            <div class="text-caption text-grey-6">O crédito volta para Pendentes e os valores regressam à origem.</div>
          </div>
        </q-card-section>
        <q-card-section>
          <div class="text-body2">
            Esta acção volta o crédito da conta <strong>{{ invalidatingLoan?.accountNumber }}</strong> para
            <strong>Pendentes</strong>, apaga as prestações associadas e devolve o valor desembolsado (e estorna a taxa administrativa, se cobrada) nas respectivas contas de origem.
            <template v-if="Number(invalidatingLoan?.totalPaid) > 0">
              <div class="text-negative text-weight-medium q-mt-sm">
                <q-icon name="warning" size="16px" class="q-mr-xs" />
                Não é possível invalidar — existem pagamentos registados neste crédito.
              </div>
            </template>
            <template v-else>
              <div class="text-caption text-grey-6 q-mt-sm">
                Esta operação só é permitida porque ainda não há pagamentos associados ao crédito.
              </div>
            </template>
          </div>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat label="Cancelar" color="grey" :disable="invalidating" v-close-popup />
          <q-btn
            unelevated
            label="Invalidar"
            color="orange-8"
            icon="undo"
            :loading="invalidating"
            :disable="Number(invalidatingLoan?.totalPaid) > 0"
            @click="invalidateDisbursementConfirmed"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Alterar data de concessão e actualizar documentos legais -->
    <q-dialog v-model="showChangeDateDialog" persistent>
      <q-card style="border-radius: 12px; min-width: 340px; max-width: 500px; width: 100%">
        <q-card-section class="row items-center q-pb-none">
          <q-avatar icon="edit_calendar" color="teal-8" text-color="white" size="40px" />
          <div class="q-ml-md">
            <div class="text-h6">Alterar Data de Concessão</div>
            <div class="text-caption text-grey-6">
              {{ changingDateLoan?.customerName }} · Conta {{ changingDateLoan?.accountNumber }}
            </div>
          </div>
        </q-card-section>

        <q-card-section class="q-gutter-sm">
          <div class="row q-col-gutter-sm text-caption bg-grey-1 q-pa-sm" style="border-radius: 8px">
            <div class="col-6">
              <div class="text-grey-6">Data actual de concessão</div>
              <div class="text-weight-bold">{{ formatDateShort(changingDateLoan?.disbursementDate) || '—' }}</div>
            </div>
            <div class="col-6">
              <div class="text-grey-6">Aprovado em</div>
              <div class="text-weight-bold">
                {{ formatDateShort(changingDateLoan?.approvedDate) || '—' }}
                <span v-if="changingDateLoan?.daysRemainingForDateChange != null" class="text-teal-8">
                  ({{ changingDateLoan.daysRemainingForDateChange }}d restante{{ changingDateLoan.daysRemainingForDateChange === 1 ? '' : 's' }})
                </span>
              </div>
            </div>
          </div>

          <q-input
            v-model="changeDateForm.disbursementDate"
            outlined
            dense
            type="date"
            label="Nova data de concessão *"
            :disable="changingDate"
          />

          <div
            v-if="changeDatePreview"
            class="row q-col-gutter-sm text-caption bg-teal-1 text-teal-10 q-pa-sm"
            style="border-radius: 8px"
          >
            <div class="col-6">
              <div>Nova 1.ª prestação</div>
              <div class="text-weight-bold">{{ formatDateShort(changeDatePreview.firstDueDate) }}</div>
            </div>
            <div class="col-6">
              <div>Novo vencimento final</div>
              <div class="text-weight-bold">{{ formatDateShort(changeDatePreview.finalDueDate) }}</div>
            </div>
          </div>

          <q-input
            v-model="changeDateForm.reason"
            outlined
            dense
            type="textarea"
            rows="2"
            label="Motivo da alteração (opcional)"
            placeholder="Ex.: Correcção da data efectiva de entrega do valor"
            :disable="changingDate"
          />

          <q-banner dense rounded class="bg-blue-1 text-blue-10 text-caption">
            <template v-slot:avatar><q-icon name="description" size="18px" /></template>
            Ao confirmar, todas as datas de vencimento das prestações serão recalculadas e os 4 documentos legais serão actualizados automaticamente:
            <strong>Contrato de Concessão, Declaração de Garantias, Plano Inicial e Termo de Compromisso</strong>.
          </q-banner>
        </q-card-section>

        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat label="Cancelar" color="grey" :disable="changingDate" v-close-popup />
          <q-btn
            unelevated
            no-caps
            label="Actualizar data e documentos"
            color="teal-8"
            icon="save"
            :loading="changingDate"
            :disable="!changeDateForm.disbursementDate"
            @click="confirmChangeConcessionDate"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Revisão de documentos do auto-cadastro (tab Pendentes) -->
    <q-dialog v-model="showReview" persistent>
      <q-card style="border-radius: 12px; width: 100%; max-width: 480px; min-width: 0">
        <q-card-section class="row items-center bg-primary text-white" style="border-radius: 12px 12px 0 0">
          <q-icon name="fact_check" size="22px" class="q-mr-sm" />
          <div class="col" style="min-width: 0">
            <div class="text-h6">Revisão de Documentos</div>
            <div class="text-caption" style="opacity: 0.85; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
              {{ reviewLoan?.customerName || '—' }} · Conta {{ reviewLoan?.accountNumber || '—' }}
            </div>
          </div>
          <q-btn flat round dense icon="close" @click="showReview = false" />
        </q-card-section>

        <q-card-section class="q-pa-md" style="max-height: 62vh; overflow-y: auto">
          <!-- Fotografia tipo passe -->
          <div class="text-subtitle2 text-grey-7 q-mb-xs">
            <q-icon name="camera_alt" size="16px" class="q-mr-xs" />
            Fotografia tipo passe
          </div>
          <div class="photo-placeholder text-center q-pa-sm" style="border-radius: 8px">
            <img
              v-if="reviewLoan?.customerPassportPhoto"
              :src="reviewLoan.customerPassportPhoto"
              alt="Foto tipo passe"
              style="max-height: 170px; border-radius: 8px; max-width: 100%"
            />
            <div v-else class="text-caption text-grey-6 q-py-md">
              <q-icon name="no_photography" size="30px" class="block q-mx-auto q-mb-xs" />
              Sem fotografia submetida
            </div>
          </div>

          <!-- Documentos -->
          <div class="text-subtitle2 text-grey-7 q-mb-xs q-mt-md">
            <q-icon name="folder_open" size="16px" class="q-mr-xs" />
            Documentos submetidos
          </div>
          <q-banner v-if="!reviewLoan?.customerDocuments?.length" class="bg-orange-1 text-orange-9 q-mb-sm" rounded dense>
            <template v-slot:avatar>
              <q-icon name="warning" color="orange" size="18px" />
            </template>
            O mutuário ainda não submeteu documentos. O crédito pode ser aprovado, mas recomendamos solicitar os documentos antes do desembolso.
          </q-banner>
          <q-list v-if="reviewLoan?.customerDocuments?.length" separator bordered rounded>
            <q-item v-for="(doc, i) in reviewLoan.customerDocuments" :key="i">
              <q-item-section avatar>
                <q-avatar color="primary" text-color="white" icon="description" size="34px" />
              </q-item-section>
              <q-item-section>
                <q-item-label style="font-size: 13px">{{ doc.documentName }}</q-item-label>
                <q-item-label caption style="font-size: 11px">{{ doc.documentFileUrl }}</q-item-label>
              </q-item-section>
              <q-item-section side>
                <q-btn flat round dense icon="open_in_new" color="primary" size="sm" @click="openDoc(doc)">
                  <q-tooltip>Ver documento</q-tooltip>
                </q-btn>
              </q-item-section>
            </q-item>
          </q-list>

          <!-- Resumo do pedido -->
          <div class="text-subtitle2 text-grey-7 q-mb-xs q-mt-md">
            <q-icon name="request_quote" size="16px" class="q-mr-xs" />
            Pedido de crédito
          </div>
          <div class="row q-col-gutter-sm">
            <div class="col-6">
              <div class="text-caption text-grey-5">Montante solicitado</div>
              <div class="text-weight-bold text-primary" style="font-size: 15px">{{ formatMoney(reviewLoan?.amount) }}</div>
            </div>
            <div class="col-6">
              <div class="text-caption text-grey-5">Prazo</div>
              <div class="text-weight-bold" style="font-size: 15px">
                {{ formatPeriod(reviewLoan?.numberOfInstallments) }}
              </div>
            </div>
            <div class="col-12" v-if="reviewLoan?.loanDescription">
              <div class="text-caption text-grey-5">Finalidade</div>
              <div class="text-body2">{{ reviewLoan.loanDescription }}</div>
            </div>
          </div>

          <!-- Capacidade de pagamento (1/3 do rendimento) -->
          <div class="text-subtitle2 text-grey-7 q-mb-xs q-mt-md">
            <q-icon name="speed" size="16px" class="q-mr-xs" />
            Capacidade de pagamento
          </div>
          <div class="row q-col-gutter-sm">
            <div class="col-4">
              <div class="text-caption text-grey-5" style="font-size: 10px">Rendimento mensal</div>
              <div class="text-weight-bold" style="font-size: 13px">{{ formatMoney(reviewCapacity.salary) }}</div>
            </div>
            <div class="col-4">
              <div class="text-caption text-grey-5" style="font-size: 10px">Capacidade (1/3)</div>
              <div class="text-weight-bold text-positive" style="font-size: 13px">{{ formatMoney(reviewCapacity.maxCapacity) }}</div>
            </div>
            <div class="col-4">
              <div class="text-caption text-grey-5" style="font-size: 10px">Prestação estimada</div>
              <div class="text-weight-bold" :class="reviewCapacity.isExceeded ? 'text-negative' : 'text-grey-8'" style="font-size: 13px">
                {{ reviewCapacity.hasRate ? formatMoney(reviewCapacity.estimatedInstallment) : 'A definir' }}
              </div>
            </div>
          </div>
          <div v-if="reviewCapacity.isExceeded" class="text-caption text-negative q-mt-xs">
            <q-icon name="warning" size="13px" class="q-mr-xs" />
            A prestação estimada excede 1/3 do rendimento — registe um parecer na aprovação ou rejeite.
          </div>
          <div v-else-if="reviewCapacity.computable && reviewCapacity.hasRate" class="text-caption text-positive q-mt-xs">
            <q-icon name="check_circle" size="13px" class="q-mr-xs" />
            Dentro da capacidade de pagamento.
          </div>
          <div v-else-if="!reviewCapacity.computable" class="text-caption text-grey-5 q-mt-xs">
            Sem rendimento registado — verifique os dados do mutuário.
          </div>
        </q-card-section>

        <q-card-actions align="right" class="q-pa-md q-gutter-sm">
          <q-btn
            outline
            label="Solicitar documentos"
            color="blue"
            icon="sms"
            no-caps
            rounded
            :disable="!reviewLoan?.customerPhone"
            @click="openDocumentRequestSms"
          >
            <q-tooltip v-if="!reviewLoan?.customerPhone">Mutuário sem telefone registado</q-tooltip>
          </q-btn>
          <q-btn outline label="Rejeitar" color="negative" icon="cancel" no-caps rounded @click="openReject" />
          <q-btn
            unelevated
            :label="reviewNextActionLabel"
            color="positive"
            :icon="reviewNextActionIcon"
            no-caps
            rounded
            @click="openApprovalFromReview"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Rejeição com parecer (tab Pendentes) -->
    <q-dialog v-model="showRejectDialog" persistent>
      <q-card style="border-radius: 12px; min-width: 380px; max-width: 95vw">
        <q-card-section class="row items-center q-pb-none">
          <q-avatar icon="cancel" color="negative" text-color="white" size="40px" />
          <div class="q-ml-md">
            <div class="text-h6">Rejeitar Crédito</div>
            <div class="text-caption text-grey-6">
              {{ reviewLoan?.customerName || '—' }} · {{ formatMoney(reviewLoan?.amount) }}
            </div>
          </div>
        </q-card-section>
        <q-card-section>
          <q-input
            v-model="rejectOpinion"
            label="Parecer / Motivo da rejeição"
            dense
            outlined
            type="textarea"
            rows="3"
            class="q-mb-sm"
            :maxlength="500"
          />
          <div class="text-caption text-grey-6">O parecer fica registado no pedido e no histórico do sistema.</div>
        </q-card-section>
        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat label="Cancelar" color="grey" no-caps v-close-popup />
          <q-btn unelevated label="Rejeitar Crédito" color="negative" icon="cancel" no-caps rounded :loading="rejecting" @click="confirmReject" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Aprovação (reutiliza o modal de aprovação do painel do mutuário) -->
    <LoanApprovalModal v-model="showApproval" :loan="approvalLoan" @approved="onLoanApproved" />

    <!-- Garantias: registadas antes da aprovação (base inicial de análise) -->
    <GuaranteesModal
      v-model="showGuarantees"
      :loan-id="guaranteesLoan?.id"
      @update:model-value="onGuaranteesToggle"
    />

    <!-- Aprovação com alçadas (SPRINT 5) — decisão, não mexe no caixa -->
    <LoanDecisionModal v-model="showDecision" :loan="decisionLoan" @approved="onLoanDecided" />

    <!-- Linha do tempo: quem aprovou e quando -->
    <LoanApprovalTimelineModal v-model="showTimeline" :loan="timelineLoan" />

    <!-- SMS pré-preenchido para solicitar documentos em falta -->
    <SendMessageModal
      v-model="showDocumentRequestSms"
      :phone="reviewLoan?.customerPhone || ''"
      :account-number="reviewLoan?.accountNumber || ''"
      :customer-name="reviewLoan?.customerName || ''"
      channel="sms"
      message-type="document_request"
      :initial-message="documentRequestMessage"
      @sent="onDocumentRequestSent"
    />

    <!-- Reabrir pedido rejeitado (editar valor/taxa/prazo antes de re-submeter) -->
    <q-dialog v-model="showReopenConfirm" persistent>
      <q-card style="border-radius: 12px; min-width: 460px; max-width: 95vw">
        <q-card-section class="row items-center q-pb-none">
          <q-avatar icon="restart_alt" color="teal" text-color="white" size="40px" />
          <div class="q-ml-md">
            <div class="text-h6">Reabrir pedido</div>
            <div class="text-caption text-grey-6">Edite os dados se necessário — o crédito volta para Pendentes</div>
          </div>
        </q-card-section>

        <q-card-section>
          <div class="row items-center no-wrap q-mb-sm">
            <q-avatar size="24px" color="primary" text-color="white" style="font-size: 10px">
              {{ getInitials(reopeningLoan?.customerName) || '?' }}
            </q-avatar>
            <div class="q-ml-sm" style="font-size: 13px">
              <strong>{{ reopeningLoan?.customerName || '—' }}</strong>
              <span v-if="reopeningLoan" class="text-grey-6 text-caption"> · Conta {{ reopeningLoan.accountNumber }}</span>
            </div>
          </div>

          <div class="row q-col-gutter-sm">
            <div class="col-6">
              <q-input
                v-model="reopenForm.amount"
                label="Valor solicitado (MZN) *"
                type="number"
                dense
                outlined
                min="1"
              >
                <template v-slot:prepend>
                  <q-icon name="attach_money" size="18px" />
                </template>
              </q-input>
            </div>
            <div class="col-6">
              <q-input
                v-model="reopenForm.months"
                label="Prazo (meses) *"
                type="number"
                dense
                outlined
                min="1"
                step="1"
              >
                <template v-slot:prepend>
                  <q-icon name="calendar_month" size="18px" />
                </template>
              </q-input>
            </div>
            <div class="col-12">
              <q-select
                v-model="reopenForm.rateId"
                :options="reopenRateOptions"
                label="Plano / taxa de juro *"
                dense
                outlined
                emit-value
                map-options
                options-dense
                :loading="loadingRates"
                :disable="loadingRates"
              >
                <template v-slot:prepend>
                  <q-icon name="percent" size="18px" />
                </template>
                <template v-slot:no-option>
                  <q-item>
                    <q-item-section class="text-grey-5">Sem planos configurados</q-item-section>
                  </q-item>
                </template>
              </q-select>
              <div
                v-if="!loadingRates && reopenRateOptions.length === 0"
                class="text-caption text-warning q-mt-xs"
              >
                Não existem planos de taxa configurados para a empresa — registe em Configurações antes de reabrir.
              </div>
            </div>
          </div>

          <!-- Análise de capacidade de pagamento (1/3 do rendimento mensal) -->
          <div
            v-if="reopenAnalysis.computable"
            class="q-mt-sm capacity-box"
            :class="reopenAnalysis.isExceeded ? 'capacity-box--bad' : 'capacity-box--ok'"
          >
            <div class="row items-center q-col-gutter-sm no-wrap">
              <div class="col-auto">
                <q-icon
                  :name="reopenAnalysis.isExceeded ? 'error' : 'verified_user'"
                  :color="reopenAnalysis.isExceeded ? 'negative' : 'positive'"
                  size="24px"
                />
              </div>
              <div class="col" style="font-size: 12px; line-height: 1.5">
                <div>
                  Rendimento mensal:
                  <strong>{{ reopenAnalysis.salary > 0 ? formatMoney(reopenAnalysis.salary) : 'não registado' }}</strong>
                  <template v-if="reopenAnalysis.salary > 0">
                    · limite 1/3: <strong>{{ formatMoney(reopenAnalysis.maxCapacity) }}</strong>
                  </template>
                </div>
                <div v-if="!reopenAnalysis.isExceeded" class="text-positive">
                  Prestação estimada <strong>{{ formatMoney(reopenAnalysis.estimatedInstallment) }}</strong>
                  — dentro do limite de 1/3 do rendimento.
                </div>
                <div v-else class="text-negative text-weight-medium">
                  Prestação estimada <strong>{{ formatMoney(reopenAnalysis.estimatedInstallment) }}</strong>
                  excede 1/3 do rendimento — registe um parecer para poder reabrir.
                </div>
              </div>
            </div>

            <q-input
              v-if="reopenAnalysis.isExceeded"
              v-model="reopenForm.observation"
              class="q-mt-sm"
              type="textarea"
              dense
              outlined
              autogrow
              label="Parecer / observação *"
              placeholder="Justifique a excepção à regra de 1/3 do rendimento (mín. 10 caracteres)"
              :error="reopenAnalysis.isExceeded && reopenObservationShort"
              error-message="O parecer deve ter pelo menos 10 caracteres."
            />
          </div>

          <div class="text-caption text-grey-5 q-mt-sm" style="line-height: 1.5">
            Ao reabrir, o pedido volta a <strong>Pendentes</strong> com estes valores para nova análise e aprovação.
            <template v-if="reopenAnalysis.computable && reopenAnalysis.isExceeded">
              O parecer fica registado no crédito e é enviado aos administradores e ao gestor.
            </template>
          </div>
        </q-card-section>

        <q-card-actions align="right" class="q-pa-md">
          <q-btn flat label="Cancelar" color="grey" :disable="reopening" v-close-popup />
          <q-btn
            unelevated
            label="Reabrir pedido"
            color="teal"
            icon="restart_alt"
            :loading="reopening"
            :disable="reopening || reopenBlocked"
            @click="reopenConfirmed"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'
import { api } from '@/boot/axios'
import { formatMoney, formatDateShort, formatInterestRate, formatPeriod, getInitials } from '@/utils/formatters'
import { logReopenLoan, logApproveLoan, logRejectLoan, logSendSms, logInvalidateDisbursement } from '@/utils/logger'
import LoanApprovalModal from '@/components/modals/LoanApprovalModal.vue'
import LoanDecisionModal from '@/components/modals/LoanDecisionModal.vue'
import GuaranteesModal from '@/components/modals/GuaranteesModal.vue'
import LoanApprovalTimelineModal from '@/components/modals/LoanApprovalTimelineModal.vue'
import SendMessageModal from '@/components/modals/SendMessageModal.vue'

const $q = useQuasar()
const router = useRouter()
const authStore = useAuthStore()
const companyStore = useCompanyStore()

const segments = [
  { key: 'pending', statuses: [0], label: 'Pendentes', single: 'Pendente', icon: 'hourglass_top' },
  { key: 'active', statuses: [1], label: 'Desembolsados', single: 'Desembolsado', icon: 'trending_up' },
  { key: 'completed', statuses: [3], label: 'Terminados', single: 'Terminado', icon: 'task_alt' },
  { key: 'rejected', statuses: [2, -1], label: 'Rejeitados', single: 'Rejeitado', icon: 'block' }
]

const tab = ref('active')
const segment = computed(() => segments.find(s => s.key === tab.value) || segments[0])

// ─── Dados ───
const loading = ref(false)
const allLoans = ref([])

// ─── Filtros ───
const search = ref('')
const dateFrom = ref('')
const dateTo = ref('')
const managerFilter = ref(null)
const managers = ref([])

// ─── Paginação / exportação ───
// Client-side: NÃO definir rowsNumber — com rowsNumber o QTable entra em modo
// "server-side" e deixa de fatiar/ordenar as linhas (mostra todas as 20 com
// rodapé "1-15 of 20" e as setas de página não fazem nada).
const pagination = ref({ sortBy: 'dateCreated', descending: true, page: 1, rowsPerPage: 15 })

// ─── Eliminar ───
const showDeleteConfirm = ref(false)
const deletingLoan = ref(null)
const deleting = ref(false)
const showInvalidateConfirm = ref(false)
const invalidatingLoan = ref(null)
const invalidating = ref(false)
const showChangeDateDialog = ref(false)
const changingDateLoan = ref(null)
const changingDate = ref(false)
const changeDateForm = ref({ disbursementDate: '', reason: '' })

// ─── Revisão de documentos / aprovação (tab Pendentes) ───
const showReview = ref(false)
const reviewLoan = ref(null)
const showApproval = ref(false)
const approvalLoan = ref(null)
const showGuarantees = ref(false)
const guaranteesLoan = ref(null)
const showDocumentRequestSms = ref(false)
const showRejectDialog = ref(false)
const rejectOpinion = ref('')
const rejecting = ref(false)

// ─── Alçadas / ciclo de aprovação ───
// Modelo actual: aprovação e desembolso EXCLUSIVOS DO ADMIN (papéis 0/1);
// o Gestor de Crédito (3) apenas lança e valida a instrução do processo.
const isAdminUser = computed(() => [0, 1].includes(Number(authStore.userRole)))
const showDecision = ref(false)
const decisionLoan = ref(null)
const showTimeline = ref(false)
const timelineLoan = ref(null)

const APPROVAL_STATE_LABELS = {
  RASCUNHO: 'Rascunho',
  AGUARDANDO_APROVACAO: 'Aguardando Aprovação',
  APROVADO_PARCIALMENTE: 'Aprovado Parcialmente',
  APROVADO: 'Aprovado',
  REPROVADO: 'Reprovado',
  AGUARDANDO_DESEMBOLSO: 'Aguardando Desembolso',
  DESEMBOLSADO: 'Desembolsado'
}
const APPROVAL_STATE_COLORS = {
  RASCUNHO: 'grey-7',
  AGUARDANDO_APROVACAO: 'orange-8',
  APROVADO_PARCIALMENTE: 'amber-9',
  APROVADO: 'green-8',
  REPROVADO: 'red-8',
  AGUARDANDO_DESEMBOLSO: 'indigo-6',
  DESEMBOLSADO: 'teal-7'
}

// Estado do ciclo (deriva do status legado em registos antigos sem approvalState)
function rowApprovalState(row) {
  if (row?.approvalState && APPROVAL_STATE_LABELS[row.approvalState]) return row.approvalState
  const status = Number(row?.status)
  if (status === 1 || status === 3) return 'DESEMBOLSADO'
  if (status === 2 || status === -1) return 'REPROVADO'
  return 'AGUARDANDO_APROVACAO'
}
function approvalStateLabel(row) {
  return APPROVAL_STATE_LABELS[rowApprovalState(row)] || '—'
}
function approvalStateColor(row) {
  return APPROVAL_STATE_COLORS[rowApprovalState(row)] || 'grey-7'
}

const reviewNextActionLabel = computed(() => {
  const state = reviewLoan.value ? rowApprovalState(reviewLoan.value) : 'AGUARDANDO_APROVACAO'
  if (state === 'RASCUNHO') return 'Validar Instrução'
  if (!isAdminUser.value) return 'Aprovar (só Admin)'
  return ['APROVADO', 'AGUARDANDO_DESEMBOLSO'].includes(state) ? 'Desembolsar' : 'Aprovar'
})
const reviewNextActionIcon = computed(() => {
  const state = reviewLoan.value ? rowApprovalState(reviewLoan.value) : 'AGUARDANDO_APROVACAO'
  if (state === 'RASCUNHO') return 'task_alt'
  if (!isAdminUser.value) return 'lock'
  return ['APROVADO', 'AGUARDANDO_DESEMBOLSO'].includes(state) ? 'payments' : 'how_to_vote'
})

function openDecision(row) {
  decisionLoan.value = row
  showDecision.value = true
}

function openTimeline(row) {
  timelineLoan.value = row
  showTimeline.value = true
}

function openApproval(row) {
  approvalLoan.value = row
  showApproval.value = true
}

/** Cadastro de garantias do crédito (obrigatório antes de aprovar). */
function openGuarantees(row) {
  guaranteesLoan.value = row
  showGuarantees.value = true
}

function onGuaranteesToggle(open) {
  if (open) return
  // A cobertura mudou: recarrega a lista (e a próxima abertura da aprovação
  // volta a consultar /guarantee-coverage no servidor).
  fetchLoans()
}

// Validação da instrução (Gestor ou Admin) → submete ao Admin para aprovação
async function submitDraft(row) {
  try {
    await api.post(`/api/loan/${row.id}/submit`, {})
    $q.notify({ type: 'positive', message: 'Instrução validada e submetida para aprovação do Administrador', position: 'top' })
    fetchLoans()
  } catch (error) {
    $q.notify({ type: 'negative', message: error.response?.data?.message || 'Erro ao validar a instrução', position: 'top' })
  }
}

async function prepareDisbursement(row) {
  try {
    await api.post(`/api/loan/${row.id}/prepare-disbursement`, {})
    $q.notify({ type: 'positive', message: 'Crédito colocado na fila de desembolso', position: 'top' })
    fetchLoans()
  } catch (error) {
    $q.notify({ type: 'negative', message: error.response?.data?.message || 'Erro ao preparar o desembolso', position: 'top' })
  }
}

function onLoanDecided() {
  showDecision.value = false
  decisionLoan.value = null
  reviewLoan.value = null
  showReview.value = false
  fetchLoans()
}

function openReview(row) {
  reviewLoan.value = row
  showReview.value = true
}

function openDoc(doc) {
  if (doc?.documentFileUrl) window.open(doc.documentFileUrl, '_blank')
}

const documentRequestMessage = computed(() => {
  const name = reviewLoan.value?.customerName || 'Cliente'
  return `Ola ${name}. Para concluir o seu pedido de credito, envie BI/Passaporte, NUIT e Declaracao de Bairro. Pode submete-los depois. Obrigado.`
})

function openDocumentRequestSms() {
  if (!reviewLoan.value?.customerPhone) {
    $q.notify({ type: 'warning', message: 'O mutuário não tem telefone registado.', position: 'top' })
    return
  }
  showDocumentRequestSms.value = true
}

async function onDocumentRequestSent() {
  const loan = reviewLoan.value
  await logSendSms(loan?.customerName || `Conta ${loan?.accountNumber}`, documentRequestMessage.value)
}

// Capacidade de pagamento (1/3 do rendimento) no painel de revisão — usa a
// mesma fórmula do backend (sistema francês / Price) e a taxa já definida no
// pedido (créditos reabertos). Na aprovação, o modal recalcula com a taxa real.
const reviewCapacity = computed(() => {
  const loan = reviewLoan.value
  if (!loan) return { computable: false, salary: 0, maxCapacity: 0, hasRate: false, estimatedInstallment: 0, isExceeded: false }
  const salary = Number(loan.customerMonthlySalary) || 0
  const maxCapacity = salary / 3
  const rate = Number(loan.interestRate) || 0
  const principal = Number(loan.amount) || 0
  const periods = Number(loan.numberOfInstallments) || 0
  let estimatedInstallment = 0
  if (principal > 0 && periods > 0) {
    estimatedInstallment = capacityInstallment(principal, rate, periods)
  }
  return {
    computable: salary > 0,
    salary,
    maxCapacity,
    hasRate: rate > 0,
    estimatedInstallment,
    isExceeded: estimatedInstallment > 0 && estimatedInstallment > maxCapacity
  }
})

// Da revisão: VALIDAR INSTRUÇÃO (rascunho), APROVAR ou DESEMBOLSAR (só Admin)
function openApprovalFromReview() {
  const loan = reviewLoan.value
  if (!loan) return
  const state = rowApprovalState(loan)
  if (state === 'RASCUNHO') {
    submitDraft(loan)
    showReview.value = false
    return
  }
  if (!isAdminUser.value) {
    $q.notify({
      type: 'warning',
      message: 'A aprovação e o desembolso de créditos são exclusivos do Administrador. O Gestor de Crédito lança e valida a instrução do processo.',
      position: 'top'
    })
    return
  }
  if (state === 'APROVADO' || state === 'AGUARDANDO_DESEMBOLSO') {
    approvalLoan.value = loan
    showApproval.value = true
  } else {
    decisionLoan.value = loan
    showDecision.value = true
  }
  showReview.value = false
}

function onLoanApproved() {
  // Regista no histórico quem aprovou e quando (mesmo log do painel do mutuário)
  logApproveLoan(reviewLoan.value?.customerName || `Conta ${reviewLoan.value?.accountNumber}`, reviewLoan.value?.amount)
  showApproval.value = false
  approvalLoan.value = null
  reviewLoan.value = null
  showReview.value = false
  fetchLoans()
}

// Rejeitar directamente da revisão, com parecer registado no pedido.
// A reprovação é uma DECISÃO — exclusiva do Administrador.
function openReject() {
  if (!isAdminUser.value) {
    $q.notify({
      type: 'warning',
      message: 'A reprovação de créditos é exclusiva do Administrador.',
      position: 'top'
    })
    return
  }
  rejectOpinion.value = ''
  showRejectDialog.value = true
}

async function confirmReject() {
  const loan = reviewLoan.value
  if (!loan) return
  rejecting.value = true
  try {
    const payload = { status: -1 }
    if (rejectOpinion.value && rejectOpinion.value.trim()) {
      payload.capacityExcessObservation = rejectOpinion.value.trim()
    }
    await api.put(`/api/loan/${loan.id}`, payload)
    // Regista no histórico quem rejeitou e quando
    await logRejectLoan(loan.customerName || `Conta ${loan.accountNumber}`, loan.amount)
    $q.notify({ type: 'warning', message: 'Crédito rejeitado', position: 'top' })
    showRejectDialog.value = false
    showReview.value = false
    reviewLoan.value = null
    fetchLoans()
  } catch (error) {
    $q.notify({ type: 'negative', message: error.response?.data?.message || 'Erro ao rejeitar crédito', position: 'top' })
  } finally {
    rejecting.value = false
  }
}

// ─── Reabrir pedido rejeitado ───
const showReopenConfirm = ref(false)
const reopeningLoan = ref(null)
const reopening = ref(false)
const reopenForm = ref({ amount: '', rateId: null, months: '', observation: '' })

// Planos de taxa de juro configurados para a empresa (GET /api/rate/:companyId)
const rateList = ref([])
const loadingRates = ref(false)

function formatTaxPct(tax) {
  const pct = Number(tax) * 100
  return Number(pct.toFixed(3)).toLocaleString('pt-MZ', { maximumFractionDigits: 3 })
}

const reopenRateOptions = computed(() =>
  rateList.value.map(r => ({
    label: `${r.name || 'Plano'} — ${formatTaxPct(Number(r.tax))}% a.m.`,
    value: r.id
  }))
)

function selectedRate() {
  return rateList.value.find(r => Number(r.id) === Number(reopenForm.value.rateId)) || null
}

async function fetchRates(companyId) {
  if (!companyId) return
  loadingRates.value = true
  try {
    const { data } = await api.get(`/api/rate/${companyId}`)
    rateList.value = (data?.success && Array.isArray(data.result)) ? data.result : []
  } catch (error) {
    console.error('Erro ao carregar planos de taxa:', error)
    rateList.value = []
  } finally {
    loadingRates.value = false
  }
}

// ==================== FETCH ====================
async function fetchLoans() {
  const companyId = authStore.companyId
  if (!companyId) return
  loading.value = true
  try {
    const { data } = await api.get(`/api/loans/overview/${companyId}`)
    allLoans.value = (data?.success && Array.isArray(data.result)) ? data.result : []
  } catch (error) {
    console.error('Erro ao carregar créditos:', error)
    $q.notify({ type: 'negative', message: error.response?.data?.message || 'Erro ao carregar créditos', position: 'top' })
    allLoans.value = []
  } finally {
    loading.value = false
  }
}

async function loadManagers() {
  const companyId = authStore.companyId
  if (!companyId) return
  try {
    const { data } = await api.get(`/api/usersAll/${companyId}`)
    if (data?.success) {
      managers.value = (data.result || []).map(u => ({ label: u.name, value: u.id }))
    }
  } catch { /* silencioso — filtro de gestor fica indisponível */ }
}

// ==================== CONTAGENS / FILTRO ====================
const counts = computed(() => {
  const out = {}
  for (const seg of segments) {
    out[seg.key] = allLoans.value.filter(l => seg.statuses.includes(Number(l.status))).length
  }
  return out
})

const managerOptions = computed(() => managers.value)
const isFiltering = computed(() => !!search.value || !!dateFrom.value || !!dateTo.value || managerFilter.value !== null)

function normDate(v) {
  if (!v) return ''
  const s = String(v).trim()
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return m[0]
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  const d = new Date(s)
  return !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : ''
}

function passesFilters(loan) {
  if (search.value) {
    const q = search.value.trim().toLowerCase()
    const haystack = [
      loan.customerName,
      String(loan.accountNumber || ''),
      loan.customerPhone,
      loan.loanDescription
    ].filter(Boolean).join(' ').toLowerCase()
    if (!haystack.includes(q)) return false
  }
  if (dateFrom.value || dateTo.value) {
    const d = normDate(loan.dateCreated)
    if (dateFrom.value && d && d < normDate(dateFrom.value)) return false
    if (dateTo.value && d && d > normDate(dateTo.value)) return false
  }
  if (managerFilter.value !== null && Number(loan.creditManager) !== Number(managerFilter.value)) return false
  return true
}

const filteredRows = computed(() =>
  allLoans.value
    .filter(l => segment.value.statuses.includes(Number(l.status)))
    .filter(passesFilters)
)

// Paginação: sem rowsNumber o QTable calcula o nº de páginas a partir das
// linhas filtradas. Apenas voltar à última página válida se o filtro reduzir.
watch(filteredRows, (rows) => {
  const n = rows.length
  const rpp = pagination.value.rowsPerPage || 15
  const maxPage = Math.max(1, Math.ceil(n / rpp))
  if (pagination.value.page > maxPage) pagination.value.page = maxPage
})

// ==================== RESUMO ====================
const sumRows = (rows, field) => rows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0)

const segmentStats = computed(() => {
  const rows = filteredRows.value
  if (segment.value.key === 'pending' || segment.value.key === 'rejected') {
    const isPending = segment.value.key === 'pending'
    return [
      { label: isPending ? 'Créditos pendentes' : 'Pedidos rejeitados', value: rows.length, money: false },
      { label: isPending ? 'Valor solicitado' : 'Valor não aprovado', value: sumRows(rows, 'amount'), money: true, tone: isPending ? '' : 'tone-red' },
      { label: 'Prestações (média)', value: rows.length ? (sumRows(rows, 'numberOfInstallments') / rows.length).toFixed(0) : '0', money: false },
      { label: 'Com taxa definida', value: rows.filter(r => Number(r.interestRate) > 0).length, money: false }
    ]
  }
  if (segment.value.key === 'completed') {
    return [
      { label: 'Créditos terminados', value: rows.length, money: false },
      { label: 'Total pago', value: sumRows(rows, 'totalPaid'), money: true, tone: 'tone-green' },
      { label: 'Juros de mora pagos', value: sumRows(rows, 'totalLateInterestPaid'), money: true },
      { label: 'Descontos concedidos', value: sumRows(rows, 'totalDiscount'), money: true, tone: 'tone-teal' }
    ]
  }
  // desembolsados
  const withRate = rows.filter(r => Number(r.interestRate) > 0)
  const avgRate = withRate.length
    ? `${((withRate.reduce((acc, r) => acc + Number(r.interestRate), 0) / withRate.length) * 100).toFixed(1).replace('.', ',')}%`
    : '—'
  return [
    { label: 'Créditos em curso', value: rows.length, money: false },
    { label: 'Valor de crédito', value: sumRows(rows, 'amount'), money: true },
    { label: 'Total em dívida', value: sumRows(rows, 'amountInDebt'), money: true, tone: 'tone-red' },
    { label: 'Taxa média', value: avgRate, money: false }
  ]
})

// ==================== COLUNAS ====================
const columns = computed(() => {
  if (segment.value.key === 'pending' || segment.value.key === 'rejected') {
    return [
      { name: 'customer', label: 'Mutuário', field: 'customerName', align: 'left', sortable: true },
      { name: 'date', label: 'Data', field: 'dateCreated', align: 'center', sortable: true },
      { name: 'amount', label: 'Valor solicitado', field: 'amount', align: 'right', sortable: true },
      { name: 'rate', label: 'Taxa de juro', field: 'interestRate', align: 'center', sortable: true },
      { name: 'installments', label: 'Prestações', field: 'numberOfInstallments', align: 'center', sortable: true },
      { name: 'state', label: 'Estado', field: 'approvalState', align: 'center', sortable: true },
      { name: 'actions', label: 'Acções', field: 'actions', align: 'center' }
    ]
  }
  if (segment.value.key === 'completed') {
    return [
      { name: 'customer', label: 'Mutuário', field: 'customerName', align: 'left', sortable: true },
      { name: 'amount', label: 'Valor', field: 'amount', align: 'right', sortable: true },
      { name: 'rate', label: 'Taxa de juro', field: 'interestRate', align: 'center', sortable: true },
      { name: 'totalLateInterestPaid', label: 'Juros de mora', field: 'totalLateInterestPaid', align: 'right', sortable: true },
      { name: 'totalPaid', label: 'Total pago', field: 'totalPaid', align: 'right', sortable: true },
      { name: 'totalDiscount', label: 'Descontos', field: 'totalDiscount', align: 'right', sortable: true },
      { name: 'actions', label: 'Acções', field: 'actions', align: 'center' }
    ]
  }
  // desembolsados: valor de crédito após o mutuário; data de desembolso antes
  // do vencimento (data da última prestação)
  return [
    { name: 'customer', label: 'Mutuário', field: 'customerName', align: 'left', sortable: true },
    { name: 'amount', label: 'Valor de crédito', field: 'amount', align: 'right', sortable: true },
    { name: 'rate', label: 'Taxa aplicada', field: 'interestRate', align: 'center', sortable: true },
    { name: 'installments', label: 'Período', field: 'numberOfInstallments', align: 'center', sortable: true },
    { name: 'disbursement', label: 'Data de desembolso', field: 'disbursementDate', align: 'center', sortable: true },
    { name: 'due', label: 'Vencimento', field: 'finalDueDate', align: 'center', sortable: true },
    { name: 'actions', label: 'Acções', field: 'actions', align: 'center' }
  ]
})

// ==================== NAVEGAÇÃO / ACÇÕES ====================
function resetPage() {
  pagination.value = { ...pagination.value, page: 1 }
}

function clearFilters() {
  search.value = ''
  dateFrom.value = ''
  dateTo.value = ''
  managerFilter.value = null
  resetPage()
}

function goToCustomer(accountNumber) {
  router.push(`/mutuarios/${accountNumber}`)
}

// Cor do avatar por nome — mesma paleta/grelha da página de Mutuários
function getAvatarColor(name) {
  const colors = ['blue', 'green', 'teal', 'purple', 'orange', 'red', 'pink', 'cyan']
  const hash = (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  return colors[hash % colors.length]
}

function confirmDelete(row) {
  deletingLoan.value = row
  showDeleteConfirm.value = true
}

async function deleteLoanConfirmed() {
  deleting.value = true
  try {
    const { data } = await api.delete(`/api/loan/${deletingLoan.value.id}`)
    $q.notify({
      type: 'positive',
      message: data?.message || 'Crédito eliminado com sucesso',
      position: 'top',
      timeout: 6000
    })
    showDeleteConfirm.value = false
    await fetchLoans()
  } catch (error) {
    const msg = error.response?.data?.message || 'Erro ao eliminar crédito'
    $q.notify({ type: 'negative', message: msg, position: 'top', timeout: 8000 })
  } finally {
    deleting.value = false
  }
}

function confirmInvalidateDisbursement(row) {
  invalidatingLoan.value = row
  showInvalidateConfirm.value = true
}

async function invalidateDisbursementConfirmed() {
  const loan = invalidatingLoan.value
  if (!loan) return

  invalidating.value = true
  try {
    const { data } = await api.put(`/api/loan/${loan.id}/invalidate-disbursement`)
    await logInvalidateDisbursement(loan.customerName || `Conta ${loan.accountNumber}`, loan.amount, loan.accountNumber)
    $q.notify({
      type: 'positive',
      message: data?.message || 'Desembolso invalidado — o crédito voltou a Pendentes.',
      position: 'top'
    })
    showInvalidateConfirm.value = false
    invalidatingLoan.value = null
    await fetchLoans()
    tab.value = 'pending'
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: error.response?.data?.message || 'Erro ao invalidar desembolso',
      position: 'top',
      timeout: 8000
    })
  } finally {
    invalidating.value = false
  }
}

function addMonthsClampedISO(baseYYYYMMDD, monthsToAdd) {
  const m = String(baseYYYYMMDD || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return ''
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const totalMonths = (mo - 1) + monthsToAdd
  const targetYear = y + Math.floor(totalMonths / 12)
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate()
  const day = Math.min(d, lastDay)
  return `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

const changeDatePreview = computed(() => {
  const base = changeDateForm.value.disbursementDate
  const loan = changingDateLoan.value
  if (!base || !loan) return null
  const n = Math.max(1, Number(loan.installmentsCount || loan.numberOfInstallments) || 1)
  return {
    firstDueDate: addMonthsClampedISO(base, 1),
    finalDueDate: addMonthsClampedISO(base, n)
  }
})

function openChangeConcessionDate(row) {
  changingDateLoan.value = row
  changeDateForm.value = {
    disbursementDate: normDate(row.disbursementDate) || normDate(row.dateCreated) || '',
    reason: ''
  }
  showChangeDateDialog.value = true
}

async function confirmChangeConcessionDate() {
  const loan = changingDateLoan.value
  if (!loan || !changeDateForm.value.disbursementDate) return

  changingDate.value = true
  try {
    const { data } = await api.put(`/api/loan/${loan.id}/update-dates`, {
      disbursementDate: changeDateForm.value.disbursementDate,
      reason: changeDateForm.value.reason?.trim() || undefined
    })
    $q.notify({
      type: 'positive',
      message: data?.message || 'Data de concessão e documentos legais actualizados com sucesso.',
      position: 'top',
      timeout: 6000
    })
    showChangeDateDialog.value = false
    changingDateLoan.value = null
    await fetchLoans()
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: error.response?.data?.message || 'Erro ao alterar data de concessão.',
      position: 'top',
      timeout: 8000
    })
  } finally {
    changingDate.value = false
  }
}

function toNum(value) {
  const n = Number(String(value ?? '').trim().replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
}

async function confirmReopen(row) {
  reopeningLoan.value = row
  reopenForm.value = {
    amount: row.amount !== null && row.amount !== undefined ? String(Number(row.amount)) : '',
    rateId: null,
    months: row.numberOfInstallments !== null && row.numberOfInstallments !== undefined ? String(Number(row.numberOfInstallments)) : '',
    observation: row.capacityExcessObservation || ''
  }
  showReopenConfirm.value = true

  // Carregar os planos de taxa da empresa (uma vez) e pré-seleccionar o plano
  // cuja taxa corresponde à do pedido rejeitado, se existir.
  const companyId = row.companyId || authStore.companyId
  if (rateList.value.length === 0 && companyId) {
    await fetchRates(companyId)
  }
  const existing = Number(row.interestRate) || 0
  if (existing > 0) {
    const match = rateList.value.find(r => Math.abs(Number(r.tax) - existing) < 1e-6)
    if (match) reopenForm.value.rateId = match.id
  }
}

// Mesma fórmula do backend (sistema francês / Price) para a prestação estimada
function capacityInstallment(principal, rateFraction, periods) {
  const p = Number(principal) || 0
  const r = Number(rateFraction) || 0
  const n = Math.max(1, parseInt(String(periods), 10) || 1)
  if (p <= 0) return 0
  if (r <= 0) return p / n
  const numerator = r * Math.pow(1 + r, n)
  const denominator = Math.pow(1 + r, n) - 1
  return p * (numerator / denominator)
}

// Análise ao vivo da capacidade de pagamento (1/3 do rendimento mensal), com a
// mesma regra validada no backend ao reabrir (ver validateCapacityRule).
const reopenAnalysis = computed(() => {
  const loan = reopeningLoan.value
  const amount = toNum(reopenForm.value.amount)
  const selected = selectedRate()
  const ratePct = selected ? Number(selected.tax) * 100 : NaN
  const months = parseInt(String(reopenForm.value.months || '').trim(), 10)
  const computable = !!(
    loan &&
    amount > 0 &&
    Number.isFinite(ratePct) &&
    ratePct >= 0 &&
    Number.isInteger(months) &&
    months >= 1
  )
  if (!computable) return { computable: false }
  const salary = Number(loan.customerMonthlySalary) || 0
  const maxCapacity = salary / 3
  const estimatedInstallment = capacityInstallment(amount, ratePct / 100, months)
  return {
    computable: true,
    salary,
    maxCapacity,
    estimatedInstallment,
    isExceeded: estimatedInstallment > maxCapacity
  }
})

const reopenObservationShort = computed(() =>
  String(reopenForm.value.observation || '').trim().length < 10
)

const reopenBlocked = computed(() =>
  reopenForm.value.rateId === null ||
  reopenForm.value.rateId === undefined ||
  (reopenAnalysis.value.computable &&
    reopenAnalysis.value.isExceeded &&
    reopenObservationShort.value)
)

// Re-submeter um pedido rejeitado: edita valor/taxa/prazo e volta a Pendentes (0)
async function reopenConfirmed() {
  const loan = reopeningLoan.value
  if (!loan) return

  const amount = toNum(reopenForm.value.amount)
  const months = parseInt(String(reopenForm.value.months).trim(), 10)

  if (!(amount > 0)) {
    $q.notify({ type: 'warning', message: 'Indique o valor solicitado do crédito', position: 'top' })
    return
  }
  if (!Number.isInteger(months) || months < 1) {
    $q.notify({ type: 'warning', message: 'Indique o prazo em meses', position: 'top' })
    return
  }
  const plan = selectedRate()
  if (!plan) {
    $q.notify({ type: 'warning', message: 'Seleccione o plano / taxa de juro a aplicar', position: 'top' })
    return
  }
  if (reopenAnalysis.value.isExceeded && reopenObservationShort.value) {
    $q.notify({ type: 'warning', message: 'Registe um parecer (mín. 10 caracteres) para reabrir fora da regra de 1/3', position: 'top' })
    return
  }

  const payload = {
    status: 0,
    amount,
    interestRate: Math.round(Number(plan.tax) * 1e6) / 1e6,
    numberOfInstallments: months
  }
  if (reopenAnalysis.value.isExceeded) {
    payload.capacityExcessObservation = reopenForm.value.observation.trim()
  }

  reopening.value = true
  try {
    await api.put(`/api/loan/${loan.id}`, payload)
    // Regista no histórico do sistema quem reabriu e quando
    await logReopenLoan(loan.customerName || `Conta ${loan.accountNumber}`, amount, loan.accountNumber)
    $q.notify({
      type: 'positive',
      message: 'Pedido reaberto — está novamente em Pendentes para nova análise.',
      position: 'top'
    })
    showReopenConfirm.value = false
    await fetchLoans()
  } catch (error) {
    $q.notify({ type: 'negative', message: error.response?.data?.message || 'Erro ao reabrir o pedido', position: 'top' })
  } finally {
    reopening.value = false
  }
}

// ==================== EXPORTAÇÃO ====================
function moneyRaw(value) {
  return new Intl.NumberFormat('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0)
}

function pctLabel(loan) {
  return Number(loan.interestRate) > 0 ? formatInterestRate(loan.interestRate) : '—'
}

function dateLabel(value) {
  return value ? (formatDateShort(value) || '—') : '—'
}

// Conteúdo exportado (uma linha = um crédito), ordenado como a grelha actual
function exportRows() {
  return filteredRows.value.map(loan => {
    const row = {
      customerName: loan.customerName || '—',
      accountNumber: String(loan.accountNumber ?? '—'),
      phone: loan.customerPhone || '—',
      date: dateLabel(loan.dateCreated)
    }
    if (segment.value.key === 'pending' || segment.value.key === 'rejected') {
      row.amount = Number(loan.amount) || 0
      row.rate = pctLabel(loan)
      row.installments = Number(loan.numberOfInstallments) || 0
      row.status = segment.value.key === 'rejected' ? 'Rejeitado' : 'Pendente'
    } else if (segment.value.key === 'completed') {
      row.amount = Number(loan.amount) || 0
      row.rate = pctLabel(loan)
      row.lateInterest = Number(loan.totalLateInterestPaid) || 0
      row.totalPaid = Number(loan.totalPaid) || 0
      row.discount = Number(loan.totalDiscount) || 0
    } else {
      // desembolsados
      row.amount = Number(loan.amount) || 0
      row.rate = pctLabel(loan)
      row.period = Number(loan.numberOfInstallments) || 0
      row.disbursement = dateLabel(loan.disbursementDate)
      row.finalDue = dateLabel(loan.finalDueDate)
    }
    return row
  })
}

function exportConfig() {
  if (segment.value.key === 'pending' || segment.value.key === 'rejected') {
    const rejected = segment.value.key === 'rejected'
    return {
      sheet: rejected ? 'Rejeitados' : 'Pendentes',
      headers: ['Mutuário', 'Conta', 'Telefone', 'Data', 'Valor solicitado (MZN)', 'Taxa de juro', 'Prestações', 'Estado'],
      keys: ['customerName', 'accountNumber', 'phone', 'date', 'amount', 'rate', 'installments', 'status'],
      align: ['left', 'center', 'center', 'center', 'right', 'center', 'center', 'center'],
      money: [false, false, false, false, true, false, false, false],
      widths: [150, 55, 75, 60, 80, 55, 55, 55]
    }
  }
  if (segment.value.key === 'completed') {
    return {
      sheet: 'Terminados',
      headers: ['Mutuário', 'Conta', 'Telefone', 'Valor (MZN)', 'Taxa de juro', 'Juros de mora (MZN)', 'Total pago (MZN)', 'Descontos (MZN)'],
      keys: ['customerName', 'accountNumber', 'phone', 'amount', 'rate', 'lateInterest', 'totalPaid', 'discount'],
      align: ['left', 'center', 'center', 'right', 'center', 'right', 'right', 'right'],
      money: [false, false, false, true, false, true, true, true],
      widths: [150, 55, 75, 70, 55, 75, 75, 75]
    }
  }
  // desembolsados
  return {
    sheet: 'Desembolsados',
    headers: ['Mutuário', 'Conta', 'Telefone', 'Valor de crédito (MZN)', 'Taxa aplicada', 'Período (meses)', 'Data de desembolso', 'Vencimento (última prestação)'],
    keys: ['customerName', 'accountNumber', 'phone', 'amount', 'rate', 'period', 'disbursement', 'finalDue'],
    align: ['left', 'center', 'center', 'right', 'center', 'center', 'center', 'center'],
    money: [false, false, false, true, false, false, false, false],
    widths: [150, 55, 75, 80, 55, 65, 75, 85]
  }
}

async function exportPDF() {
  const rows = exportRows()
  if (rows.length === 0) {
    $q.notify({ type: 'warning', message: 'Não há créditos para exportar', position: 'top' })
    return
  }
  try {
    // PDF GERADO NO BACKEND — POST /api/reports/table-pdf (pdfkit no servidor).
    const { downloadTablePdf, tablePdfError } = await import('@/utils/tablePdf')
    const cfg = exportConfig()
    const title = `Créditos ${segment.value.label}`
    const dateStr = new Date().toISOString().slice(0, 10)

    await downloadTablePdf({
      title,
      meta: [`Emitido em ${dateStr}`, rows.length > 1 ? `${rows.length} créditos` : '1 crédito'],
      orientation: 'landscape',
      filename: `creditos-${segment.value.key}-${dateStr}`,
      columns: cfg.headers.map((h, i) => ({
        label: h,
        width: cfg.widths?.[i] ? Math.round(cfg.widths[i] * 0.85) : undefined,
        align: cfg.money[i] ? 'right' : (cfg.align?.[i] === 'center' ? 'center' : 'left')
      })),
      rows: rows.map(row => cfg.keys.map((k, i) => (cfg.money[i] ? moneyRaw(row[k]) : String(row[k] ?? '—')))),
      totalsRow: cfg.keys.map((k, i) => {
        if (!cfg.money[i]) return i === 0 ? 'TOTAL' : ''
        return moneyRaw(rows.reduce((acc, r) => acc + (Number(r[k]) || 0), 0))
      })
    }, `creditos-${segment.value.key}-${dateStr}.pdf`)
    $q.notify({ type: 'positive', message: 'PDF gerado com sucesso!', position: 'top' })
  } catch (e) {
    console.error('Erro ao gerar PDF:', e)
    $q.notify({ type: 'negative', message: await (await import('@/utils/tablePdf')).tablePdfError(e, 'Erro ao gerar PDF'), position: 'top' })
  }
}

async function exportExcel() {
  const rows = exportRows()
  if (rows.length === 0) {
    $q.notify({ type: 'warning', message: 'Não há créditos para exportar', position: 'top' })
    return
  }
  try {
    $q.loading.show({ message: 'A gerar Excel...' })
    const { downloadExcelFromBackend } = await import('@/utils/excelDownload')
    await downloadExcelFromBackend(
      '/api/export/loans/excel',
      { rows, segmentLabel: segment.value.label },
      `creditos-${segment.value.key}-${new Date().toISOString().slice(0, 10)}.xlsx`
    )
    $q.notify({ type: 'positive', message: 'Excel gerado com sucesso!', position: 'top' })
  } catch (e) {
    console.error('Erro ao gerar Excel:', e)
    $q.notify({ type: 'negative', message: 'Erro ao gerar Excel', position: 'top' })
  } finally {
    $q.loading.hide()
  }
}

// ==================== MOUNT ====================
onMounted(async () => {
  const companyId = authStore.companyId
  if (companyId && !companyStore.hasCompany) {
    await companyStore.fetchCompany(companyId).catch(() => {})
  }
  loadManagers()
  fetchLoans()
})
</script>

<style lang="scss" scoped>
.credits-page {
  background: #f8fafc;
  min-height: calc(100vh - 100px);
}
body.body--dark .credits-page { background: #1a1a2e; }

.filters-card {
  background: #fff;
}
body.body--dark .filters-card {
  background: #252540;
  border-color: rgba(255,255,255,0.06);
}

.stat-card {
  background: #fff;
}
body.body--dark .stat-card {
  background: #252540;
  border-color: rgba(255,255,255,0.06);
}
.stat-card.tone-green { border-left: 3px solid #2e7d32; }
.stat-card.tone-red { border-left: 3px solid #c62828; }
.stat-card.tone-teal { border-left: 3px solid #00695c; }

.capacity-box {
  border-radius: 8px;
  padding: 10px 12px;
}
.capacity-box--ok {
  background: #e8f5e9;
  border: 1px solid #a5d6a7;
}
.capacity-box--bad {
  background: #ffebee;
  border: 1px solid #ef9a9a;
}
body.body--dark .capacity-box--ok {
  background: rgba(46, 125, 50, 0.16);
  border-color: rgba(46, 125, 50, 0.45);
}
body.body--dark .capacity-box--bad {
  background: rgba(198, 40, 40, 0.18);
  border-color: rgba(198, 40, 40, 0.5);
}

.table-card {
  background: #fff;
}
body.body--dark .table-card {
  background: #252540;
  border-color: rgba(255,255,255,0.06);
}

.credits-table {
  :deep(.q-table thead th) {
    font-weight: 600;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: $grey-6;
    background-color: $grey-1;
  }
  :deep(.q-table tbody td) {
    font-size: 13px;
    padding: 6px 8px;
  }
  :deep(.q-table tbody tr:hover) {
    background-color: $grey-2;
  }
}
body.body--dark {
  .credits-table {
    :deep(.q-table thead th) {
      background-color: $dark-page;
      color: $grey-5;
    }
    :deep(.q-table tbody tr:hover) {
      background-color: rgba(255, 255, 255, 0.03);
    }
  }
}

/* Placeholder da fotografia tipo passe no diálogo de revisão (Pendentes) */
.photo-placeholder {
  background-color: #f3f4f6;
  border: 1px dashed rgba(0, 0, 0, 0.15);
}
body.body--dark .photo-placeholder {
  background-color: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.12);
}
</style>
