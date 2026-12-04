<template>
  <div class="clack-website">
    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- BANNER PREVIEW PARA ADMINISTRADOR (QUANDO EM MANUTENÇÃO)       -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <div
      v-if="isMaintenanceMode && previewFullSite"
      class="admin-maintenance-banner bg-negative text-white q-py-sm q-px-md row items-center justify-between shadow-3"
    >
      <div class="row items-center q-gutter-sm">
        <q-icon name="warning" size="20px" color="amber-3" />
        <span class="text-weight-bold text-caption">
          Website em Modo Manutenção (Pré-visualização de Admin Ativa)
        </span>
        <span class="text-caption text-grey-3 gt-sm">
          — O público geral visualiza a tela de indisponibilidade programada.
        </span>
      </div>
      <div class="row items-center q-gutter-xs">
        <q-btn
          flat
          dense
          color="white"
          icon="visibility_off"
          label="Ver Tela de Manutenção"
          no-caps
          size="sm"
          class="q-px-sm"
          @click="previewFullSite = false"
        />
        <q-btn
          outline
          dense
          color="amber-3"
          icon="settings"
          label="Gerir no Painel Admin"
          no-caps
          size="sm"
          to="/admin/website"
          class="q-px-sm"
        />
      </div>
    </div>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- TELA DEDICADA DE INDISPONIBILIDADE / MANUTENÇÃO PROGRAMADA     -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <div
      v-if="isMaintenanceMode && !previewFullSite"
      class="maintenance-screen"
      :class="maintTheme === 'light' ? 'maint-theme-light' : 'maint-theme-dark'"
    >
      <!-- Header da Tela de Manutenção -->
      <header class="maintenance-header">
        <div class="maint-header-inner row items-center justify-between no-wrap q-py-sm q-px-md">
          <div class="brand-link row items-center no-wrap" style="min-width: 0">
            <div class="brand-logo-badge maint-brand-badge">
              <q-icon name="account_balance" size="22px" color="white" />
            </div>
            <div class="brand-info q-ml-sm" style="min-width: 0">
              <span class="brand-title maint-text-primary ellipsis">Clack Microcrédito</span>
              <span class="brand-subtitle maint-text-muted ellipsis">Entidade Individual • Moçambique</span>
            </div>
          </div>

          <div class="row items-center no-wrap q-gutter-xs">
            <q-btn
              flat
              round
              dense
              :icon="maintTheme === 'dark' ? 'light_mode' : 'dark_mode'"
              :color="maintTheme === 'dark' ? 'amber-4' : 'blue-grey-9'"
              class="maint-theme-toggle"
              @click="toggleMaintTheme"
              :aria-label="maintTheme === 'dark' ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'"
            >
              <q-tooltip>{{ maintTheme === 'dark' ? 'Modo Claro' : 'Modo Escuro' }}</q-tooltip>
            </q-btn>
            <q-btn
              outline
              :color="maintTheme === 'dark' ? 'amber-5' : 'primary'"
              :text-color="maintTheme === 'dark' ? 'white' : 'primary'"
              no-caps
              dense
              class="q-px-sm q-px-sm-md system-login-btn maint-login-btn"
              :href="systemUrl"
              icon="lock"
              label="Aceder"
            />
          </div>
        </div>
      </header>

      <!-- Banner Informativo para Administrador logado -->
      <div
        v-if="authStore.isAdmin"
        class="admin-notice-bar bg-amber-10 text-dark q-py-xs q-px-md row items-center justify-between q-gutter-xs"
      >
        <div class="row items-center q-gutter-xs text-caption text-weight-medium">
          <q-icon name="admin_panel_settings" size="18px" />
          <span>Sessão de Administrador ativa: o website público está atualmente indisponível para visitantes.</span>
        </div>
        <div class="row items-center q-gutter-xs">
          <q-btn
            flat
            dense
            size="xs"
            color="dark"
            icon="visibility"
            label="Pré-visualizar Website Completo"
            no-caps
            class="text-weight-bold"
            @click="previewFullSite = true"
          />
          <q-btn
            flat
            dense
            size="xs"
            color="dark"
            icon="tune"
            label="Definições no Painel"
            no-caps
            to="/admin/website"
          />
        </div>
      </div>

      <!-- Corpo da Tela de Manutenção -->
      <main class="maintenance-body q-px-md q-py-lg q-py-md-xl column no-wrap items-center text-center">
        <!-- Ícone Animado / Badge de Estado -->
        <div class="maintenance-icon-wrapper q-mb-md">
          <div class="maintenance-icon-glow"></div>
          <q-icon name="engineering" size="54px" :color="maintTheme === 'dark' ? 'amber-5' : 'amber-8'" />
        </div>

        <div class="maintenance-badge q-mb-md row items-center justify-center q-gutter-xs">
          <q-icon name="build_circle" size="15px" :color="maintTheme === 'dark' ? 'amber-4' : 'amber-9'" />
          <span class="text-caption text-weight-bold text-uppercase maint-accent-text">
            Manutenção &amp; Atualização Programada
          </span>
        </div>

        <!-- Título Principal -->
        <h1 class="maintenance-title maint-text-primary q-mt-none q-mb-sm">
          {{ maintenanceConfig.title || 'Website Temporariamente Indisponível' }}
        </h1>

        <!-- Mensagem de Manutenção -->
        <p class="maintenance-desc maint-text-secondary q-mx-auto q-mb-lg">
          {{ maintenanceConfig.message || 'Estamos a realizar melhorias na nossa plataforma online para melhor lhe servir. Estaremos de volta em breve.' }}
        </p>

        <!-- Contador Decrescente em Tempo Real -->
        <div v-if="hasCountdown" class="countdown-card q-pa-md q-pa-sm-lg rounded-borders q-mb-lg">
          <div class="text-caption text-uppercase maint-accent-text text-weight-bold q-mb-sm row items-center justify-center q-gutter-xs">
            <q-icon name="schedule" size="16px" />
            <span>Previsão de Retorno Online</span>
          </div>
          <div class="countdown-timer">
            <div class="countdown-box">
              <span class="countdown-val">{{ countdown.days }}</span>
              <span class="countdown-lbl">Dias</span>
            </div>
            <span class="countdown-sep">:</span>
            <div class="countdown-box">
              <span class="countdown-val">{{ countdown.hours }}</span>
              <span class="countdown-lbl">Horas</span>
            </div>
            <span class="countdown-sep">:</span>
            <div class="countdown-box">
              <span class="countdown-val">{{ countdown.minutes }}</span>
              <span class="countdown-lbl">Minutos</span>
            </div>
            <span class="countdown-sep">:</span>
            <div class="countdown-box">
              <span class="countdown-val">{{ countdown.seconds }}</span>
              <span class="countdown-lbl">Segundos</span>
            </div>
          </div>
          <div v-if="maintenanceReturnText" class="text-caption maint-text-muted q-mt-md">
            {{ maintenanceReturnText }}
          </div>
        </div>

        <!-- ── SIMULADOR DEMONSTRATIVO DE CRÉDITO (30% a.m. · 1 a 18 meses · Sistema Francês) ── -->
        <section class="maintenance-simulator-card q-pa-md q-pa-sm-lg rounded-borders q-mb-lg full-width text-left">
          <div class="row items-center justify-between q-mb-md q-col-gutter-sm">
            <div class="col-12 col-sm">
              <div class="row items-center q-gutter-xs">
                <q-icon name="calculate" size="22px" :color="maintTheme === 'dark' ? 'amber-4' : 'amber-9'" />
                <span class="text-subtitle1 text-weight-bold maint-text-primary">Simulador de Crédito</span>
              </div>
              <div class="text-caption maint-text-muted">
                Simule o valor das prestações pelo mesmo cálculo da concessão de crédito (Sistema Francês).
              </div>
            </div>
            <div class="col-12 col-sm-auto row q-gutter-xs">
              <q-badge color="amber-9" text-color="white" class="q-px-sm q-py-xs text-weight-bold">
                Taxa: 30% a.m.
              </q-badge>
              <q-badge
                outline
                :color="maintTheme === 'dark' ? 'amber-4' : 'amber-9'"
                class="q-px-sm q-py-xs"
              >
                1 a 18 meses
              </q-badge>
            </div>
          </div>

          <div class="row q-col-gutter-md q-col-gutter-md-lg items-start">
            <!-- Coluna 1: Controles (Montante e Prazo) -->
            <div class="col-12 col-md-6 column q-gutter-md">
              <!-- Montante pretendido -->
              <div>
                <div class="row items-center justify-between q-mb-xs">
                  <label class="text-caption maint-text-secondary text-weight-medium">Montante Pretendido (MZN)</label>
                  <span class="text-subtitle2 maint-accent-text text-weight-bold">{{ formatMoney(maintSimAmount) }}</span>
                </div>
                <q-input
                  v-model.number="maintSimAmount"
                  type="number"
                  min="500"
                  step="500"
                  dense
                  outlined
                  :dark="maintTheme === 'dark'"
                  :color="maintTheme === 'dark' ? 'amber-4' : 'amber-9'"
                  prefix="MZN"
                  class="maint-sim-input"
                  :input-class="maintTheme === 'dark' ? 'text-white text-weight-bold' : 'text-dark text-weight-bold'"
                  placeholder="Ex: 5000"
                />
                <q-slider
                  v-model="maintSimAmount"
                  :min="1000"
                  :max="200000"
                  :step="500"
                  :color="maintTheme === 'dark' ? 'amber-5' : 'amber-8'"
                  :track-color="maintTheme === 'dark' ? 'blue-grey-8' : 'grey-4'"
                  class="q-mt-sm"
                />
                <div class="row justify-between text-caption maint-text-muted" style="font-size: 11px">
                  <span>1 000 MZN</span>
                  <span>200 000 MZN</span>
                </div>
              </div>

              <!-- Prazo em meses (1 a 18) -->
              <div>
                <div class="row items-center justify-between q-mb-xs">
                  <label class="text-caption maint-text-secondary text-weight-medium">Prazo de Pagamento</label>
                  <span class="text-subtitle2 maint-accent-text text-weight-bold">
                    {{ maintSimMonths }} {{ maintSimMonths === 1 ? 'mês' : 'meses' }}
                  </span>
                </div>
                <q-slider
                  v-model="maintSimMonths"
                  :min="1"
                  :max="18"
                  :step="1"
                  markers
                  snap
                  :color="maintTheme === 'dark' ? 'amber-5' : 'amber-8'"
                  :track-color="maintTheme === 'dark' ? 'blue-grey-8' : 'grey-4'"
                />
                <div class="row justify-between text-caption maint-text-muted q-mb-xs" style="font-size: 11px">
                  <span>1 mês</span>
                  <span>18 meses</span>
                </div>
                <div class="row q-gutter-xs q-mt-xs">
                  <q-btn
                    v-for="m in [1, 2, 3, 6, 12, 18]"
                    :key="m"
                    dense
                    no-caps
                    size="sm"
                    :unelevated="maintSimMonths === m"
                    :outline="maintSimMonths !== m"
                    :color="maintSimMonths === m ? 'amber-8' : (maintTheme === 'dark' ? 'grey-5' : 'blue-grey-6')"
                    :text-color="maintSimMonths === m ? 'white' : (maintTheme === 'dark' ? 'grey-3' : 'blue-grey-9')"
                    :label="`${m}x`"
                    class="q-px-sm"
                    @click="maintSimMonths = m"
                  />
                </div>
              </div>
            </div>

            <!-- Coluna 2: Resumo Financeiro da Simulação -->
            <div class="col-12 col-md-6">
              <div class="maint-sim-summary q-pa-md rounded-borders">
                <div class="text-caption text-uppercase maint-text-muted text-weight-bold q-mb-xs">
                  Prestação Mensal Estimada
                </div>
                <div class="maint-sim-installment maint-accent-text text-weight-bolder q-mb-md">
                  {{ formatMoney(maintSimResult.installment) }}
                  <span class="text-caption maint-text-muted text-weight-regular">/ mês</span>
                </div>

                <q-separator :dark="maintTheme === 'dark'" class="q-mb-md" />

                <div class="row q-col-gutter-sm text-caption">
                  <div class="col-6">
                    <div class="maint-text-muted">Capital</div>
                    <div class="maint-text-primary text-weight-bold text-body2">{{ formatMoney(maintSimResult.capital) }}</div>
                  </div>
                  <div class="col-6">
                    <div class="maint-text-muted">Taxa / Sistema</div>
                    <div class="maint-text-primary text-weight-bold text-body2">30% a.m. · Francês</div>
                  </div>
                  <div class="col-6 q-mt-xs">
                    <div class="maint-text-muted">Juros Totais</div>
                    <div class="maint-interest-text text-weight-bold text-body2">{{ formatMoney(maintSimResult.totalInterest) }}</div>
                  </div>
                  <div class="col-6 q-mt-xs">
                    <div class="maint-text-muted">Total a Pagar ({{ maintSimMonths }}x)</div>
                    <div class="maint-total-text text-weight-bold text-body2">{{ formatMoney(maintSimResult.totalToPay) }}</div>
                  </div>
                </div>

                <q-btn
                  flat
                  dense
                  no-caps
                  :color="maintTheme === 'dark' ? 'amber-4' : 'amber-9'"
                  :icon="showMaintSimPlan ? 'expand_less' : 'table_rows'"
                  :label="showMaintSimPlan ? 'Ocultar Plano de Amortização' : `Ver Plano de Amortização (${maintSimMonths} ${maintSimMonths === 1 ? 'prestação' : 'prestações'})`"
                  class="full-width q-mt-md maint-sim-plan-toggle"
                  @click="showMaintSimPlan = !showMaintSimPlan"
                />
              </div>
            </div>
          </div>

          <!-- Tabela Demonstrativa do Plano de Amortização (sem conflito de tema claro/escuro) -->
          <q-slide-transition>
            <div v-if="showMaintSimPlan && maintSimResult.plan.length > 0" class="q-mt-md">
              <div class="maint-sim-table-wrap rounded-borders">
                <table class="maint-sim-native-table">
                  <thead>
                    <tr>
                      <th class="text-left">Prestação</th>
                      <th class="text-right">Capital (MZN)</th>
                      <th class="text-right">Juros (MZN)</th>
                      <th class="text-right">Prestação (MZN)</th>
                      <th class="text-right">Saldo Devedor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in maintSimResult.plan" :key="row.installmentOrder">
                      <td class="text-left maint-col-order">{{ row.installmentOrder }}</td>
                      <td class="text-right maint-col-capital">{{ formatMoney(row.amortization) }}</td>
                      <td class="text-right maint-col-interest">{{ formatMoney(row.rateAmount) }}</td>
                      <td class="text-right maint-col-installment">{{ formatMoney(row.installment) }}</td>
                      <td class="text-right maint-col-balance">{{ formatMoney(row.remainingBalance) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="text-caption maint-text-muted q-mt-xs lt-sm" style="font-size: 10.5px">
                <q-icon name="swipe" size="13px" class="q-mr-xs" />Deslize a tabela para o lado para ver todas as colunas.
              </div>
            </div>
          </q-slide-transition>

          <div class="text-caption maint-text-muted q-mt-md row items-start no-wrap q-gutter-xs" style="font-size: 11px">
            <q-icon name="info_outline" size="14px" class="q-mt-xs" />
            <span>Simulação meramente demonstrativa (Sistema Francês · 30% a.m.). Nenhum dado é guardado ou submetido.</span>
          </div>
        </section>

        <!-- Acesso ao Sistema (apenas para utilizadores com conta / colaboradores) -->
        <div class="maintenance-cards-grid row justify-center q-mb-lg full-width" style="max-width: 480px;">
          <!-- Card Acesso ao Sistema -->
          <div class="col-12 maintenance-card q-pa-md q-pa-sm-lg rounded-borders column items-center justify-between">
            <div class="column items-center q-mb-md">
              <q-avatar size="48px" color="amber-9" text-color="white" icon="lock" class="q-mb-sm shadow-2" />
              <div class="text-subtitle1 text-weight-bold maint-text-primary">Acesso ao Sistema</div>
              <div class="text-caption maint-text-muted text-center q-mt-xs">
                Se é colaborador ou cliente com conta ativa, aceda à plataforma normalmente.
              </div>
            </div>
            <q-btn
              outline
              :color="maintTheme === 'dark' ? 'amber-4' : 'amber-9'"
              icon="login"
              label="Aceder ao Sistema (Login)"
              no-caps
              class="full-width q-py-sm text-weight-bold"
              :href="systemUrl"
            />
          </div>
        </div>

        <!-- Rodapé Institucional sem contactos -->
        <div class="maintenance-footer-copyright text-caption maint-text-muted q-mt-sm">
          <span>Clack Microcrédito, EI • Todos os direitos reservados</span>
        </div>
      </main>
    </div>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- WEBSITE COMPLETO QUANDO ONLINE OU EM PREVIEW                   -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <div v-else class="website-live-wrapper">
      <!-- 1. TOP BAR ÚNICA                                               -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <header class="site-header" :class="{ 'scrolled': isScrolled }">
      <div class="top-bar">
        <div class="container row items-center justify-between text-caption text-grey-4">
          <div class="row items-center q-gutter-md">
            <span class="row items-center q-gutter-xs">
              <q-icon name="chat" size="14px" color="positive" />
              <span>WhatsApp Oficial:</span>
              <a :href="whatsappUrl" target="_blank" class="text-white hover-amber font-weight-medium">
                {{ officialContact.phone || officialContact.whatsappDisplay }}
              </a>
            </span>
            <span class="row items-center q-gutter-xs gt-xs">
              <q-icon name="email" size="14px" color="amber-5" />
              <a :href="`mailto:${officialContact.email}`" class="text-white hover-amber">
                {{ officialContact.email }}
              </a>
            </span>
          </div>
          <div class="row items-center q-gutter-sm">
            <span class="text-amber-4 text-weight-medium row items-center q-gutter-xs">
              <q-icon name="verified" size="15px" />
              <span>Instituição de Microcrédito Autorizada</span>
            </span>
          </div>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- 2. NAVBAR ÚNICA                                                -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <nav class="main-nav">
        <div class="container row items-center justify-between">
          <!-- Logo & Nome Institucional -->
          <a href="#inicio" class="brand-link row items-center no-wrap text-decoration-none">
            <div class="brand-logo-badge">
              <q-icon name="account_balance" size="26px" color="white" />
            </div>
            <div class="brand-info q-ml-sm">
              <span class="brand-title">Clack Microcrédito</span>
              <span class="brand-subtitle">Entidade Individual • Moçambique</span>
            </div>
          </a>

          <!-- Desktop Links de Navegação -->
          <div class="desktop-links gt-md row items-center q-gutter-md">
            <a href="#inicio" class="nav-item">Início</a>
            <a href="#simulador" class="nav-item highlight-link">Simulador</a>
            <a href="#produtos" class="nav-item">Produtos</a>
            <a href="#sobre" class="nav-item">Sobre Nós</a>
            <a href="#porque-clack" class="nav-item">Porquê a Clack?</a>
            <a href="#como-funciona" class="nav-item">Como Funciona</a>
            <a href="#faq" class="nav-item">FAQ</a>
            <a href="#contacto" class="nav-item">Contacto</a>
          </div>

          <!-- Botão Aceder ao Sistema -->
          <div class="row items-center q-gutter-sm">
            <q-btn
              outline
              color="amber-5"
              text-color="white"
              no-caps
              dense
              class="q-px-md system-login-btn gt-xs"
              :href="systemUrl"
              icon="lock"
              label="Aceder ao Sistema"
            />

            <!-- Mobile Drawer Toggle -->
            <q-btn
              flat
              dense
              round
              color="white"
              icon="menu"
              class="lt-lg"
              @click="mobileDrawer = !mobileDrawer"
            />
          </div>
        </div>
      </nav>
    </header>

    <!-- Menu Lateral Mobile (Dialog Lateral sem exigir QLayout) -->
    <q-dialog
      v-model="mobileDrawer"
      position="right"
      full-height
      transition-show="slide-left"
      transition-hide="slide-right"
    >
      <q-card class="mobile-menu-drawer bg-navy-dark text-white full-height" style="min-width: 290px; max-width: 85vw">
        <div class="q-pa-md column full-height justify-between">
          <div>
            <div class="row items-center justify-between q-mb-lg">
              <div class="row items-center">
                <q-icon name="account_balance" size="22px" color="amber-5" class="q-mr-xs" />
                <span class="text-subtitle1 text-weight-bold">Clack Microcrédito</span>
              </div>
              <q-btn flat round dense icon="close" color="white" v-close-popup />
            </div>

            <q-list dark separator class="mobile-nav-list">
              <q-item clickable v-ripple @click="navigateTo('#inicio')">
                <q-item-section avatar><q-icon name="home" color="amber-5" /></q-item-section>
                <q-item-section>Início</q-item-section>
              </q-item>
              <q-item clickable v-ripple @click="navigateTo('#simulador')">
                <q-item-section avatar><q-icon name="calculate" color="amber-5" /></q-item-section>
                <q-item-section class="text-amber-4 text-weight-bold">Simulador de Crédito</q-item-section>
              </q-item>
              <q-item clickable v-ripple @click="navigateTo('#produtos')">
                <q-item-section avatar><q-icon name="paid" color="amber-5" /></q-item-section>
                <q-item-section>Produtos de Crédito</q-item-section>
              </q-item>
              <q-item clickable v-ripple @click="navigateTo('#sobre')">
                <q-item-section avatar><q-icon name="corporate_fare" color="amber-5" /></q-item-section>
                <q-item-section>Sobre Nós</q-item-section>
              </q-item>
              <q-item clickable v-ripple @click="navigateTo('#porque-clack')">
                <q-item-section avatar><q-icon name="verified" color="amber-5" /></q-item-section>
                <q-item-section>Porquê a Clack?</q-item-section>
              </q-item>
              <q-item clickable v-ripple @click="navigateTo('#como-funciona')">
                <q-item-section avatar><q-icon name="checklist_rtl" color="amber-5" /></q-item-section>
                <q-item-section>Como Funciona</q-item-section>
              </q-item>
              <q-item clickable v-ripple @click="navigateTo('#faq')">
                <q-item-section avatar><q-icon name="help_outline" color="amber-5" /></q-item-section>
                <q-item-section>Perguntas Frequentes</q-item-section>
              </q-item>
              <q-item clickable v-ripple @click="navigateTo('#contacto')">
                <q-item-section avatar><q-icon name="contact_phone" color="amber-5" /></q-item-section>
                <q-item-section>Contacto</q-item-section>
              </q-item>
            </q-list>
          </div>

          <div class="q-pt-lg column q-gutter-sm">
            <q-btn
              outline
              color="amber-5"
              text-color="white"
              icon="lock"
              label="Aceder ao Sistema"
              class="full-width q-py-sm"
              :href="systemUrl"
            />
          </div>
        </div>
      </q-card>
    </q-dialog>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 3. HERO SECTION (FOCO CORPORATIVO, SEM REPETIÇÕES)             -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <section id="inicio" class="hero-section text-center">
      <div class="hero-bg-overlay"></div>
      <div class="container hero-container">
        <div class="hero-content-wrapper">
          <h1 class="hero-title text-white">
            Crédito Rápido, Justo e Sem Burocracia em Moçambique
          </h1>

          <p class="hero-subtitle text-grey-3">
            Impulsione o seu negócio ou resolva imprevistos familiares com aprovação em até 24 horas.
            Desembolso imediato na sua conta bancária ou via M-Pesa com as melhores taxas do mercado.
          </p>

          <div class="hero-actions row justify-center items-center q-gutter-md q-mt-md">
            <q-btn
              unelevated
              color="amber-6"
              text-color="dark"
              icon="calculate"
              size="lg"
              class="hero-btn-primary text-weight-bold"
              @click="scrollTo('#simulador')"
              label="Simular o Meu Crédito"
            />
            <q-btn
              outline
              color="white"
              icon="payments"
              size="lg"
              class="hero-btn-secondary"
              @click="scrollTo('#produtos')"
              label="Ver Produtos"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 4. SIMULADOR ÚNICO - CRÉDITO CLACK                             -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <section id="simulador" class="section-padding bg-navy-dark text-white">
      <div class="container">
        <div class="text-center section-heading">
          <span class="section-tag tag-amber">Calculadora Oficial</span>
          <h2 class="section-title text-white">Simulador de Crédito Clack</h2>
          <p class="section-description text-grey-3">
            Ajuste os valores e veja em tempo real o valor da prestação mensal e o total a reembolsar.
          </p>
        </div>

        <div class="simulator-main-box">
          <div class="row q-col-gutter-xl items-center">
            <!-- Coluna de Controles do Simulador -->
            <div class="col-12 col-lg-7">
              <!-- 1. Modalidade de Crédito -->
              <div class="sim-ctrl-group q-mb-lg">
                <label class="sim-ctrl-label">1. Modalidade de Crédito</label>
                <div class="row q-gutter-sm q-mt-xs">
                  <q-btn
                    v-for="p in availableProducts"
                    :key="p.slug"
                    :outline="selectedProduct?.slug !== p.slug"
                    :unelevated="selectedProduct?.slug === p.slug"
                    :color="selectedProduct?.slug === p.slug ? 'amber-6' : 'white'"
                    :text-color="selectedProduct?.slug === p.slug ? 'dark' : 'white'"
                    size="sm"
                    no-caps
                    class="q-px-md text-weight-medium rounded-borders"
                    @click="selectProductForSimulation(p)"
                  >
                    {{ p.title }}
                  </q-btn>
                </div>
              </div>

              <!-- 2. Montante Pretendido -->
              <div class="sim-ctrl-group q-mb-xl">
                <div class="row items-center justify-between q-mb-sm">
                  <label class="sim-ctrl-label">2. Montante Pretendido (MZN)</label>
                  <div class="amount-input-box">
                    <span class="currency-tag">MZN</span>
                    <input
                      type="number"
                      v-model.number="simAmount"
                      :min="selectedProduct?.minAmount || 1000"
                      :max="selectedProduct?.maxAmount || 300000"
                      step="1000"
                      class="custom-number-input"
                    />
                  </div>
                </div>

                <q-slider
                  v-model="simAmount"
                  :min="Number(selectedProduct?.minAmount || 1000)"
                  :max="Number(selectedProduct?.maxAmount || 300000)"
                  :step="1000"
                  color="amber-5"
                  track-color="blue-grey-8"
                  thumb-size="24px"
                />
                <div class="row justify-between text-caption text-grey-4">
                  <span>Mínimo: {{ formatMoney(selectedProduct?.minAmount || 1000) }}</span>
                  <span>Máximo: {{ formatMoney(selectedProduct?.maxAmount || 300000) }}</span>
                </div>
              </div>

              <!-- 3. Prazo de Reembolso -->
              <div class="sim-ctrl-group q-mb-lg">
                <div class="row items-center justify-between q-mb-sm">
                  <label class="sim-ctrl-label">3. Prazo de Reembolso</label>
                  <span class="text-h6 text-amber-4 text-weight-bold">
                    {{ simTerm }} {{ simTerm === 1 ? 'Mês' : 'Meses' }}
                  </span>
                </div>

                <q-slider
                  v-model="simTerm"
                  :min="Number(selectedProduct?.minTerm || 1)"
                  :max="Number(selectedProduct?.maxTerm || 6)"
                  :step="1"
                  color="amber-5"
                  track-color="blue-grey-8"
                  thumb-size="24px"
                />
                <div class="row justify-between text-caption text-grey-4">
                  <span>{{ selectedProduct?.minTerm || 1 }} mês</span>
                  <span>{{ selectedProduct?.maxTerm || 6 }} meses</span>
                </div>
              </div>
            </div>

            <!-- Coluna de Resumo da Simulação (O Card que o usuário pediu para manter) -->
            <div class="col-12 col-lg-5">
              <div class="sim-result-card">
                <div class="sim-result-header">
                  <span class="text-caption text-grey-4 uppercase letter-spacing-1">Resumo da Simulação</span>
                  <h4 class="text-h5 text-weight-bold text-white q-mt-xs q-mb-none">
                    Crédito Clack
                  </h4>
                  <div class="text-caption text-amber-4 q-mt-xs">{{ selectedProduct?.title }}</div>
                </div>

                <div class="sim-result-body">
                  <div class="result-highlight-box q-pa-md q-mb-md text-center">
                    <div class="text-caption text-grey-3">Prestação Mensal Estimada</div>
                    <div class="text-h4 text-weight-bolder text-amber-4 q-mt-xs font-mono">
                      {{ formatMoney(simMonthlyPayment) }}
                    </div>
                    <div class="text-caption text-grey-4 q-mt-xs">
                      por mês durante {{ simTerm }} {{ simTerm === 1 ? 'mês' : 'meses' }}
                    </div>
                  </div>

                  <div class="sim-specs-list q-mb-lg">
                    <div class="spec-item row justify-between q-py-xs">
                      <span class="text-grey-4">Capital Financiado:</span>
                      <span class="text-white text-weight-medium">{{ formatMoney(simAmount) }}</span>
                    </div>
                    <div class="spec-item row justify-between q-py-xs">
                      <span class="text-grey-4">Taxa de Juros Mensal:</span>
                      <span class="text-amber-4 text-weight-medium">{{ simInterestRate }}% a.m.</span>
                    </div>
                    <div class="spec-item row justify-between q-py-xs">
                      <span class="text-grey-4">Total de Juros:</span>
                      <span class="text-white text-weight-medium">{{ formatMoney(simTotalInterest) }}</span>
                    </div>
                    <q-separator dark class="q-my-sm" />
                    <div class="spec-item row justify-between q-py-xs text-subtitle1">
                      <span class="text-grey-3 font-weight-bold">Total a Reembolsar:</span>
                      <span class="text-white font-weight-bold">{{ formatMoney(simTotalPayment) }}</span>
                    </div>
                  </div>

                  <!-- Os 2 Botões Oficiais do Simulador -->
                  <div class="column q-gutter-sm">
                    <q-btn
                      unelevated
                      color="positive"
                      text-color="white"
                      icon="chat"
                      size="md"
                      label="Solicitar via WhatsApp"
                      class="full-width q-py-sm text-weight-bold rounded-borders"
                      @click="sendWhatsAppSimulation"
                    />

                    <q-btn
                      unelevated
                      color="amber-6"
                      text-color="dark"
                      icon="assignment"
                      size="md"
                      label="Pedir Proposta Online"
                      class="full-width q-py-sm text-weight-bold rounded-borders"
                      @click="openLeadModal"
                    />
                  </div>

                  <p class="text-caption text-grey-4 text-center q-mt-md q-mb-none font-italic">
                    * Simulação indicativa sem compromisso. Sujeito à análise documental.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 5. PRODUTOS DE CRÉDITO (3 CARDS)                               -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <section id="produtos" class="section-padding bg-white">
      <div class="container">
        <div class="text-center section-heading">
          <span class="section-tag">Soluções Financeiras</span>
          <h2 class="section-title">Produtos de Crédito</h2>
          <p class="section-description">
            Modalidades transparentes com taxas competitivas e condições pensadas para o mercado moçambicano.
          </p>
        </div>

        <div class="row q-col-gutter-lg justify-center">
          <div
            v-for="prod in availableProducts"
            :key="prod.slug"
            class="col-12 col-md-4"
          >
            <div class="product-card" :class="{ 'featured-product': prod.featured }">
              <div v-if="prod.badge" class="product-badge">{{ prod.badge }}</div>

              <div class="product-header">
                <div class="product-icon-wrap">
                  <q-icon :name="prod.icon || 'payments'" size="30px" color="amber-8" />
                </div>
                <h3 class="product-title">{{ prod.title }}</h3>
                <p class="product-summary">{{ prod.summary }}</p>
              </div>

              <div class="product-specs q-mb-md">
                <div class="spec-row">
                  <span class="spec-label">Montante:</span>
                  <span class="spec-value text-primary font-weight-bold">
                    {{ formatMoney(prod.minAmount) }} a {{ formatMoney(prod.maxAmount) }}
                  </span>
                </div>
                <div class="spec-row">
                  <span class="spec-label">Prazo:</span>
                  <span class="spec-value">{{ prod.minTerm }} a {{ prod.maxTerm }} meses</span>
                </div>
                <div class="spec-row">
                  <span class="spec-label">Taxa mensal:</span>
                  <span class="spec-value text-amber-9 font-weight-bold">{{ prod.interestRate }}% a.m.</span>
                </div>
              </div>

              <div class="product-details-box q-mb-md">
                <div class="text-caption text-weight-bold text-dark q-mb-xs">Requisitos principais:</div>
                <ul class="product-bullets q-pl-md q-my-none text-caption text-grey-8">
                  <li v-for="(req, ri) in splitLines(prod.requirements)" :key="ri">{{ req }}</li>
                </ul>
              </div>

              <div class="product-footer">
                <q-btn
                  outline
                  color="primary"
                  class="full-width select-prod-btn"
                  label="Selecionar no Simulador"
                  icon="calculate"
                  no-caps
                  @click="selectProductForSimulation(prod)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 6. SOBRE A CLACK MICROCRÉDITO                                  -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <section id="sobre" class="section-padding bg-light">
      <div class="container">
        <div class="text-center section-heading">
          <span class="section-tag">Institucional</span>
          <h2 class="section-title">Sobre a Clack Microcrédito, EI</h2>
          <p class="section-description">
            Crédito Responsável, Transparente e Acessível para impulsionar negócios e apoiar famílias em Moçambique.
          </p>
        </div>

        <div class="row q-col-gutter-xl items-center q-mb-lg">
          <div class="col-12 col-md-6">
            <div class="about-text-content">
              <h3 class="about-title">Compromisso com o Desenvolvimento Económico</h3>
              <p class="text-body1 text-grey-8 line-height-relaxed q-mb-md">
                A Clack Microcrédito, EI é uma instituição financeira moçambicana orientada para apoiar micro-empreendedores,
                comerciantes e profissionais com linhas de crédito transparentes, prazos adequados e decisão célere.
              </p>
              <p class="text-body1 text-grey-8 line-height-relaxed q-mb-lg">
                Atuamos em conformidade rigorosa com as boas práticas financeiras e com a legislação moçambicana,
                eliminando entraves burocráticos desnecessários e garantindo apoio financeiro ético e personalizado.
              </p>

              <div class="row q-gutter-sm">
                <div class="about-pill">
                  <q-icon name="check_circle" color="positive" size="18px" />
                  <span>Conformidade Legal</span>
                </div>
                <div class="about-pill">
                  <q-icon name="check_circle" color="positive" size="18px" />
                  <span>Sem Custos Ocultos</span>
                </div>
                <div class="about-pill">
                  <q-icon name="check_circle" color="positive" size="18px" />
                  <span>Atendimento Humanizado</span>
                </div>
              </div>
            </div>
          </div>

          <div class="col-12 col-md-6">
            <div class="about-pillars-grid">
              <div class="pillar-box shadow-1">
                <div class="pillar-icon-box bg-blue-1 text-primary">
                  <q-icon name="flag" size="24px" />
                </div>
                <h4 class="pillar-title">Missão</h4>
                <p class="pillar-text">Prover soluções de crédito rápido, ético e sustentável que alavanquem o crescimento de negócios e o bem-estar das famílias moçambicanas.</p>
              </div>

              <div class="pillar-box shadow-1">
                <div class="pillar-icon-box bg-amber-1 text-amber-9">
                  <q-icon name="visibility" size="24px" />
                </div>
                <h4 class="pillar-title">Visão</h4>
                <p class="pillar-text">Ser a instituição de microfinanças de referência em Moçambique pela confiança, agilidade de resposta e proximidade com o cliente.</p>
              </div>

              <div class="pillar-box shadow-1">
                <div class="pillar-icon-box bg-teal-1 text-teal-8">
                  <q-icon name="handshake" size="24px" />
                </div>
                <h4 class="pillar-title">Valores</h4>
                <p class="pillar-text">Transparência total, rapidez de resposta, rigor financeiro, simplicidade processual e respeito mútuo.</p>
              </div>

              <div class="pillar-box shadow-1">
                <div class="pillar-icon-box bg-indigo-1 text-indigo-8">
                  <q-icon name="security" size="24px" />
                </div>
                <h4 class="pillar-title">Segurança</h4>
                <p class="pillar-text">Garantia absoluta de integridade de dados e celebração de contratos transparentes com total clareza de deveres e direitos.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 7. PORQUÊ A CLACK? (SUBSTITUI A FAIXA DE ESTATÍSTICAS)         -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <section id="porque-clack" class="section-padding bg-navy-dark text-white">
      <div class="container">
        <div class="text-center section-heading">
          <span class="section-tag tag-amber">Vantagens Corporativas</span>
          <h2 class="section-title text-white">Porquê Escolher a Clack Microcrédito?</h2>
          <p class="section-description text-grey-3">
            Pilares sólidos e benefícios reais para quem necessita de liquidez sem burocracias.
          </p>
        </div>

        <div class="row q-col-gutter-lg justify-center">
          <div class="col-12 col-sm-6 col-md-3">
            <div class="why-card">
              <div class="why-icon-box">
                <q-icon name="bolt" size="30px" color="amber-4" />
              </div>
              <h3 class="why-title">Aprovação em até 24h</h3>
              <p class="why-desc">
                Análise documental célere e processo simplificado para que tenha resposta e decisão no menor tempo possível.
              </p>
            </div>
          </div>

          <div class="col-12 col-sm-6 col-md-3">
            <div class="why-card">
              <div class="why-icon-box">
                <q-icon name="smartphone" size="30px" color="green-4" />
              </div>
              <h3 class="why-title">Desembolso M-Pesa / Banco</h3>
              <p class="why-desc">
                Recebimento flexível e imediato do montante aprovado diretamente na sua carteira móvel M-Pesa ou conta bancária.
              </p>
            </div>
          </div>

          <div class="col-12 col-sm-6 col-md-3">
            <div class="why-card">
              <div class="why-icon-box">
                <q-icon name="lock_open" size="30px" color="amber-4" />
              </div>
              <h3 class="why-title">Sem Hipoteca Pesada</h3>
              <p class="why-desc">
                Sem exigência de garantias patrimoniais desproporcionais ou hipotecas de imóveis para o acesso ao financiamento.
              </p>
            </div>
          </div>

          <div class="col-12 col-sm-6 col-md-3">
            <div class="why-card">
              <div class="why-icon-box">
                <q-icon name="payments" size="30px" color="amber-4" />
              </div>
              <h3 class="why-title">Valores em Meticais (MZN)</h3>
              <p class="why-desc">
                Total clareza e previsibilidade na moeda nacional, com taxa acordada e prestações fixas sem comissões ocultas.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 8. COMO FUNCIONA (3 PASSOS)                                    -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <section id="como-funciona" class="section-padding bg-light">
      <div class="container">
        <div class="text-center section-heading">
          <span class="section-tag">Processo Simplificado</span>
          <h2 class="section-title">Como Obter o Seu Crédito em 3 Passos</h2>
          <p class="section-description">
            Criamos uma jornada 100% prática e desprovida de burocracias desnecessárias.
          </p>
        </div>

        <div class="row q-col-gutter-xl text-center">
          <div class="col-12 col-md-4">
            <div class="step-card shadow-1">
              <div class="step-number-bubble">1</div>
              <div class="step-icon-box bg-blue-1 text-primary">
                <q-icon name="calculate" size="36px" />
              </div>
              <h3 class="step-title">Simula e Solicita</h3>
              <p class="step-text">
                Defina o montante e prazo no nosso simulador oficial ou envie os seus dados diretamente pelo WhatsApp.
              </p>
            </div>
          </div>

          <div class="col-12 col-md-4">
            <div class="step-card shadow-1">
              <div class="step-number-bubble">2</div>
              <div class="step-icon-box bg-amber-1 text-amber-9">
                <q-icon name="assignment_turned_in" size="36px" />
              </div>
              <h3 class="step-title">Envia Documentos</h3>
              <p class="step-text">
                Apresente o seu BI/DIRE, NUIT e comprovativo de renda ou atividade comercial para análise em até 24 horas.
              </p>
            </div>
          </div>

          <div class="col-12 col-md-4">
            <div class="step-card shadow-1">
              <div class="step-number-bubble">3</div>
              <div class="step-icon-box bg-green-1 text-positive">
                <q-icon name="account_balance_wallet" size="36px" />
              </div>
              <h3 class="step-title">Recebe o Dinheiro</h3>
              <p class="step-text">
                Após aprovação e formalização do contrato, o capital é creditado de imediato via M-Pesa ou transferência bancária.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 9. FAQ / TRANSPARÊNCIA                                         -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <section id="faq" class="section-padding bg-white">
      <div class="container max-w-800">
        <div class="text-center section-heading">
          <span class="section-tag">Esclarecimentos</span>
          <h2 class="section-title">Perguntas Frequentes</h2>
          <p class="section-description">
            Tire todas as suas dúvidas sobre prazos, modalidades, taxas e formas de reembolso.
          </p>
        </div>

        <q-list separator class="faq-accordion-list shadow-1">
          <q-expansion-item
            v-for="(faq, fIdx) in faqsList"
            :key="fIdx"
            group="faqGroup"
            :label="faq.question"
            header-class="faq-header text-weight-bold text-dark"
            expand-icon-class="text-amber-8"
          >
            <q-card class="bg-grey-1">
              <q-card-section class="text-body2 text-grey-8 line-height-relaxed">
                {{ faq.answer }}
              </q-card-section>
            </q-card>
          </q-expansion-item>
        </q-list>

        <p class="text-caption text-grey-6 text-center q-mt-lg q-mb-none font-italic">
          * Simulação indicativa sem compromisso. Sujeito à análise documental.
        </p>
      </div>
    </section>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 10. CONTACTO ÚNICO + FORMULÁRIO (CONSOLIDAÇÃO TOTAL)           -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <section id="contacto" class="section-padding bg-navy-dark text-white">
      <div class="container">
        <div class="text-center section-heading">
          <span class="section-tag tag-amber">Canais Oficiais</span>
          <h2 class="section-title text-white">Contacto & Envie a sua Proposta</h2>
          <p class="section-description text-grey-3">
            Entre em contacto com a nossa equipa através dos canais oficiais ou submeta a sua proposta pelo formulário.
          </p>
        </div>

        <div class="row q-col-gutter-xl items-start">
          <!-- Coluna de Informações Consolidadas Oficiais -->
          <div class="col-12 col-lg-5">
            <div class="official-contact-box">
              <h3 class="text-h6 text-weight-bold text-amber-4 q-mb-md">Informações da Entidade</h3>

              <div class="contact-entry q-mb-md">
                <div class="row items-center q-gutter-xs text-grey-4 text-caption uppercase">
                  <q-icon name="email" color="amber-5" size="16px" />
                  <span>Email</span>
                </div>
                <a :href="`mailto:${officialContact.email}`" class="contact-val text-white hover-amber">
                  {{ officialContact.email }}
                </a>
              </div>

              <div class="contact-entry q-mb-md">
                <div class="row items-center q-gutter-xs text-grey-4 text-caption uppercase">
                  <q-icon name="phone" color="amber-5" size="16px" />
                  <span>Telefone</span>
                </div>
                <a :href="`tel:${cleanPhone(officialContact.phone)}`" class="contact-val text-white hover-amber">
                  {{ officialContact.phone }}
                </a>
              </div>

              <div class="contact-entry q-mb-md">
                <div class="row items-center q-gutter-xs text-grey-4 text-caption uppercase">
                  <q-icon name="location_on" color="amber-5" size="16px" />
                  <span>Endereço</span>
                </div>
                <div class="contact-val text-grey-2">
                  {{ officialContact.address }}
                </div>
              </div>

              <div class="contact-entry q-mb-lg">
                <div class="row items-center q-gutter-xs text-grey-4 text-caption uppercase">
                  <q-icon name="schedule" color="amber-5" size="16px" />
                  <span>Horário de Atendimento</span>
                </div>
                <div class="contact-val text-grey-2">
                  {{ officialContact.horario }}
                </div>
              </div>

              <q-btn
                unelevated
                color="positive"
                text-color="white"
                icon="chat"
                label="Falar no WhatsApp Oficial"
                class="full-width q-py-sm text-weight-bold rounded-borders"
                :href="whatsappUrl"
                target="_blank"
              />
            </div>
          </div>

          <!-- Coluna do Formulário Único -->
          <div class="col-12 col-lg-7">
            <div class="lead-form-box">
              <h3 class="form-title text-white q-mb-xs">Envie a sua Proposta ou Dúvida</h3>
              <p class="text-caption text-grey-3 q-mb-lg">
                Preencha os seus dados e a nossa equipa entrará em contacto com uma resposta formal.
              </p>

              <q-form @submit.prevent="submitContactLead" class="column q-gutter-md">
                <div class="row q-col-gutter-md">
                  <div class="col-12 col-sm-6">
                    <q-input
                      v-model="contactForm.name"
                      label="Nome Completo *"
                      dark
                      outlined
                      dense
                      :rules="[val => !!val || 'Informe o seu nome']"
                    />
                  </div>
                  <div class="col-12 col-sm-6">
                    <q-input
                      v-model="contactForm.email"
                      label="Endereço de Email"
                      dark
                      outlined
                      dense
                      type="email"
                    />
                  </div>
                </div>

                <div class="row q-col-gutter-md">
                  <div class="col-12 col-sm-6">
                    <q-input
                      v-model="contactForm.phone"
                      label="Telefone / WhatsApp *"
                      dark
                      outlined
                      dense
                      placeholder="84 272 4906"
                      :rules="[val => !!val || 'Informe o seu número']"
                    />
                  </div>
                  <div class="col-12 col-sm-6">
                    <q-input
                      v-model.number="contactForm.amount"
                      label="Valor Pretendido (MZN)"
                      dark
                      outlined
                      dense
                      type="number"
                    />
                  </div>
                </div>

                <q-input
                  v-model="contactForm.message"
                  label="Mensagem / Observações *"
                  dark
                  outlined
                  dense
                  type="textarea"
                  rows="4"
                  :rules="[val => !!val || 'Escreva a sua mensagem']"
                />

                <q-btn
                  type="submit"
                  unelevated
                  color="amber-6"
                  text-color="dark"
                  icon="send"
                  label="Enviar Proposta"
                  size="md"
                  class="full-width q-py-sm text-weight-bold rounded-borders"
                  :loading="submittingLead"
                />
              </q-form>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- 11. FOOTER ÚNICO                                               -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <footer class="site-footer">
      <div class="container footer-container">
        <div class="row q-col-gutter-xl q-pb-lg">
          <!-- Coluna 1: Marca & Síntese Legal -->
          <div class="col-12 col-md-5">
            <div class="row items-center q-mb-sm">
              <div class="brand-logo-badge q-mr-sm">
                <q-icon name="account_balance" size="22px" color="white" />
              </div>
              <span class="text-h6 text-weight-bold text-white">Clack Microcrédito, EI</span>
            </div>
            <p class="text-caption text-grey-4 line-height-relaxed q-mb-sm">
              Instituição moçambicana de microcrédito voltada ao fomento do empreendedorismo local,
              liquidez para pequenos negócios e soluções financeiras familiares transparentes.
            </p>
            <div class="text-caption text-grey-4">
              <q-icon name="gavel" size="14px" class="q-mr-xs text-amber-5" />
              Entidade licenciada em conformidade com o regime financeiro de Moçambique.
            </div>
          </div>

          <!-- Coluna 2: Links Rápidos -->
          <div class="col-12 col-sm-6 col-md-3">
            <h4 class="footer-col-title text-white">Links Rápidos</h4>
            <ul class="footer-links-list">
              <li><a href="#inicio">Início</a></li>
              <li><a href="#simulador">Simulador de Crédito</a></li>
              <li><a href="#produtos">Produtos & Modalidades</a></li>
              <li><a href="#sobre">Sobre a Clack</a></li>
              <li><a href="#porque-clack">Porquê a Clack?</a></li>
              <li><a href="#como-funciona">Como Funciona</a></li>
              <li><a href="#faq">Perguntas Frequentes</a></li>
              <li><a href="#contacto">Contacto</a></li>
            </ul>
          </div>

          <!-- Coluna 3: Contactos Sucintos e Área Reservada -->
          <div class="col-12 col-sm-6 col-md-4">
            <h4 class="footer-col-title text-white">Contactos Oficiais</h4>
            <div class="text-caption text-grey-4 column q-gutter-xs q-mb-md">
              <div><strong>Email:</strong> {{ officialContact.email }}</div>
              <div><strong>Telefone:</strong> {{ officialContact.phone }}</div>
              <div><strong>Endereço:</strong> {{ officialContact.address }}</div>
              <div><strong>Horário:</strong> {{ officialContact.horario }}</div>
            </div>

            <q-btn
              outline
              color="amber-5"
              text-color="white"
              icon="lock"
              label="Aceder ao Sistema"
              class="full-width q-py-xs rounded-borders"
              :href="systemUrl"
              no-caps
            />
          </div>
        </div>

        <q-separator dark class="q-mb-md" />

        <div class="row justify-between items-center text-caption text-grey-4 q-py-sm">
          <div>
            © {{ currentYear }} <strong>Clack Microcrédito, EI</strong>. Todos os direitos reservados.
          </div>
          <div class="row q-gutter-md">
            <span>Maputo, Moçambique</span>
            <span>Valores em Meticais (MZN)</span>
          </div>
        </div>
      </div>
    </footer>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- MODAL DE PROPOSTA ONLINE                                       -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <q-dialog v-model="leadModalOpen">
      <q-card class="lead-modal-card bg-navy-dark text-white">
        <q-card-section class="row items-center justify-between border-bottom">
          <div class="row items-center">
            <q-icon name="assignment" size="24px" color="amber-5" class="q-mr-sm" />
            <div class="text-h6 text-weight-bold">Submeter Proposta de Crédito</div>
          </div>
          <q-btn flat round dense icon="close" color="white" v-close-popup />
        </q-card-section>

        <q-card-section class="q-pt-md">
          <div class="modal-sim-summary q-pa-sm q-mb-md bg-navy-light text-caption rounded-borders">
            <div class="row justify-between q-py-xs">
              <span>Modalidade:</span>
              <strong class="text-amber-4">{{ selectedProduct?.title }}</strong>
            </div>
            <div class="row justify-between q-py-xs">
              <span>Capital Financiado:</span>
              <strong class="text-white">{{ formatMoney(simAmount) }}</strong>
            </div>
            <div class="row justify-between q-py-xs">
              <span>Prazo de Reembolso:</span>
              <strong class="text-white">{{ simTerm }} Meses</strong>
            </div>
            <div class="row justify-between q-py-xs">
              <span>Prestação Estimada:</span>
              <strong class="text-amber-4">{{ formatMoney(simMonthlyPayment) }} / mês</strong>
            </div>
          </div>

          <q-form @submit.prevent="submitModalLead" class="column q-gutter-sm">
            <q-input
              v-model="modalForm.name"
              label="Nome Completo *"
              dark
              outlined
              dense
              :rules="[val => !!val || 'Informe o seu nome']"
            />
            <q-input
              v-model="modalForm.phone"
              label="Contacto Móvel (M-Pesa / Vodacom) *"
              dark
              outlined
              dense
              placeholder="Ex: 84 272 4906"
              :rules="[val => !!val || 'Informe o seu número']"
            />
            <q-input
              v-model="modalForm.email"
              label="Email (Opcional)"
              dark
              outlined
              dense
              type="email"
            />
            <q-input
              v-model="modalForm.message"
              label="Observações / Finalidade do Crédito"
              dark
              outlined
              dense
              type="textarea"
              rows="2"
            />

            <div class="row justify-end q-gutter-sm q-mt-md">
              <q-btn flat label="Cancelar" color="grey-4" v-close-popup />
              <q-btn
                type="submit"
                unelevated
                color="amber-6"
                text-color="dark"
                icon="send"
                label="Enviar Proposta"
                :loading="submittingLead"
                class="rounded-borders font-weight-bold"
              />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- ══════════════════════════════════════════════════════════════ -->
    <!-- APENAS 1 BOTÃO FLUTUANTE DE WHATSAPP (CANTO INFERIOR DIREITO)  -->
    <!-- ══════════════════════════════════════════════════════════════ -->
    <a :href="whatsappUrl" target="_blank" class="floating-whatsapp-btn" title="Falar no WhatsApp Oficial">
        <q-icon name="chat" size="30px" color="white" />
      </a>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useQuasar } from 'quasar'
import { useAuthStore } from '@/stores/auth'
import { calculateInstallment } from '@/utils/amortization'
import axios from 'axios'

const authStore = useAuthStore()

// SIMULADOR DEMONSTRATIVO DA TELA DE MANUTENÇÃO (sem persistência · 30% a.m. · 1 a 18 meses · Sistema Francês)
const maintTheme = ref(
  (typeof window !== 'undefined' && window.localStorage.getItem('clack_maint_theme') === 'light')
    ? 'light'
    : 'dark'
)
const toggleMaintTheme = () => {
  maintTheme.value = maintTheme.value === 'dark' ? 'light' : 'dark'
  try {
    window.localStorage.setItem('clack_maint_theme', maintTheme.value)
  } catch { /* modo privado */ }
}

const MAINT_SIM_RATE = 0.30
const maintSimAmount = ref(10000)
const maintSimMonths = ref(3)
const showMaintSimPlan = ref(false)

const round2Sim = (v) => {
  const r = Math.round((Number(v) + Number.EPSILON) * 100) / 100
  return Object.is(r, -0) ? 0 : r
}

const maintSimResult = computed(() => {
  const capital = Math.max(0, Number(maintSimAmount.value) || 0)
  const months = Math.min(18, Math.max(1, Math.trunc(Number(maintSimMonths.value) || 1)))
  if (capital <= 0) {
    return { capital: 0, installment: 0, totalToPay: 0, totalInterest: 0, plan: [] }
  }
  const installmentTeorica = calculateInstallment(capital, MAINT_SIM_RATE, months)
  const installment = round2Sim(installmentTeorica)

  // Mesma regra de arredondamento ao cêntimo da concessão (src/utils/loanAmortization.ts)
  let saldoTeorico = capital
  const amortTeorica = []
  const saldosTeoricos = []
  for (let i = 0; i < months; i++) {
    const jurosTeoricos = saldoTeorico * MAINT_SIM_RATE
    const amort = installmentTeorica - jurosTeoricos
    amortTeorica.push(amort)
    saldoTeorico -= amort
    saldosTeoricos.push(saldoTeorico)
  }

  const amortizacoes = amortTeorica.map(round2Sim)
  const somaAmort = round2Sim(amortizacoes.reduce((s, a) => s + a, 0))
  const diffCapital = round2Sim(capital - somaAmort)
  if (diffCapital !== 0 && amortizacoes.length > 0) {
    amortizacoes[amortizacoes.length - 1] = round2Sim(amortizacoes[amortizacoes.length - 1] + diffCapital)
  }

  const plan = amortizacoes.map((amortization, idx) => {
    const isLast = idx === months - 1
    return {
      installmentOrder: `${idx + 1}ª`,
      amortization,
      rateAmount: round2Sim(installment - amortization),
      installment,
      remainingBalance: isLast ? 0 : Math.max(0, round2Sim(saldosTeoricos[idx]))
    }
  })

  const totalToPay = round2Sim(installment * months)
  const totalInterest = round2Sim(Math.max(0, totalToPay - capital))
  return { capital, installment, totalToPay, totalInterest, plan }
})

// ESTADO DE DISPONIBILIDADE E MODO DE MANUTENÇÃO PROGRAMADA
const isMaintenanceMode = ref(false)
const previewFullSite = ref(false)
const maintenanceConfig = ref({
  title: 'Website Temporariamente Indisponível',
  message: 'Estamos a realizar melhorias na nossa plataforma online para melhor lhe servir. Estaremos de volta em breve.',
  until: null
})
const countdown = ref({
  days: '00',
  hours: '00',
  minutes: '00',
  seconds: '00'
})
let countdownInterval = null

const hasCountdown = computed(() => {
  return !!maintenanceConfig.value.until && new Date(maintenanceConfig.value.until).getTime() > Date.now()
})

const maintenanceReturnText = computed(() => {
  if (!maintenanceConfig.value.until) return null
  const d = new Date(maintenanceConfig.value.until)
  if (isNaN(d.getTime())) return null
  return 'Previsão de conclusão: ' + d.toLocaleString('pt-MZ', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
})

const updateCountdown = () => {
  if (!maintenanceConfig.value.until) return
  const diff = new Date(maintenanceConfig.value.until).getTime() - Date.now()
  if (diff <= 0) {
    countdown.value = { days: '00', hours: '00', minutes: '00', seconds: '00' }
    if (countdownInterval) clearInterval(countdownInterval)
    loadSiteData()
    return
  }
  const d = Math.floor(diff / (1000 * 60 * 60 * 24))
  const h = Math.floor((diff / (1000 * 60 * 60)) % 24)
  const m = Math.floor((diff / (1000 * 60)) % 60)
  const s = Math.floor((diff / 1000) % 60)
  countdown.value = {
    days: String(d).padStart(2, '0'),
    hours: String(h).padStart(2, '0'),
    minutes: String(m).padStart(2, '0'),
    seconds: String(s).padStart(2, '0')
  }
}

const startCountdown = () => {
  if (countdownInterval) clearInterval(countdownInterval)
  updateCountdown()
  countdownInterval = setInterval(updateCountdown, 1000)
}

const $q = useQuasar()
const isScrolled = ref(false)
const mobileDrawer = ref(false)
const submittingLead = ref(false)
const leadModalOpen = ref(false)
const currentYear = new Date().getFullYear()

// DADOS OFICIAIS REATIVOS (DINÂMICOS DA BASE DE DADOS)
const officialContact = ref({
  email: 'zualofrancisco202@gmail.com',
  phone: '258842724906',
  whatsappRaw: '258842724906',
  whatsappDisplay: '+258 84 272 4906',
  address: 'Bairro de Incassane, Q. 3, Casa 4, Distrito Municipal Katembe - Cidade de Maputo - Moçambique',
  horario: 'Segunda a Sexta: 08:00 - 17:00 | Sábado: 08:00 - 12:30'
})

const cleanPhone = (val) => {
  if (!val) return ''
  return String(val).replace(/[^\d+]/g, '')
}

// PRODUTOS DE CRÉDITO (EXATAMENTE 3 CARDS CONFORME ESPECIFICAÇÃO)
const availableProducts = ref([
  {
    slug: 'credito-negocio',
    title: 'Crédito Negócio & PME',
    badge: 'Mais Procurado',
    summary: 'Capital de giro para reforço de estoque, mercadorias, insumos ou expansão do comércio.',
    minAmount: 5000,
    maxAmount: 300000,
    minTerm: 1,
    maxTerm: 6,
    interestRate: 15.0,
    requirements: 'BI ou DIRE válido\nComprovativo de atividade comercial\nExtrato bancário ou M-Pesa dos últimos 3 meses',
    icon: 'storefront',
    featured: true
  },
  {
    slug: 'credito-pessoal',
    title: 'Crédito Pessoal & Família',
    badge: 'Rápido & Prático',
    summary: 'Financiamento direto para despesas familiares, propinas escolares, pequenas reformas ou imprevistos.',
    minAmount: 2000,
    maxAmount: 100000,
    minTerm: 1,
    maxTerm: 4,
    interestRate: 15.0,
    requirements: 'BI ou DIRE válido\nNUIT pessoal\nComprovativo de residência atualizado',
    icon: 'account_balance_wallet',
    featured: false
  },
  {
    slug: 'credito-funcionario',
    title: 'Crédito Funcionário / Salário',
    badge: 'Taxa Preferencial',
    summary: 'Crédito com taxa reduzida para funcionários públicos e do setor privado com rendimento comprovado.',
    minAmount: 3000,
    maxAmount: 150000,
    minTerm: 1,
    maxTerm: 6,
    interestRate: 12.0,
    requirements: 'BI e NUIT\nDeclaração de serviço / Vínculo laboral recente\nÚltimos 3 recibos de vencimento\nExtrato bancário de 3 meses',
    icon: 'badge',
    featured: false
  }
])

// FAQS OFICIAIS
const faqsList = ref([
  {
    question: 'Quem pode solicitar crédito na Clack Microcrédito?',
    answer: 'Cidadãos moçambicanos ou residentes legais com idade igual ou superior a 21 anos, com documento válido (BI ou DIRE) e que comprovem atividade produtiva, comercial ou vínculo laboral.'
  },
  {
    question: 'Quanto tempo demora a aprovação e o desembolso?',
    answer: 'A análise da documentação é feita em até 24 horas úteis. Uma vez aprovada e assinada a proposta, o desembolso é efetuado de imediato na sua conta bancária ou via M-Pesa.'
  },
  {
    question: 'Como faço para pagar as prestações mensais?',
    answer: 'Pode pagar comodamente através de M-Pesa, e-Mola ou transferência bancária (BCI, Millennium BIM, Standard Bank, Moza Banco).'
  },
  {
    question: 'Qual é a taxa de juro aplicada?',
    answer: 'As taxas são transparentes, variando a partir de 12% a.m. para funcionários e 15% a.m. para negócios e consumo pessoal, sem taxas ocultas.'
  },
  {
    question: 'É necessária hipoteca de imóvel?',
    answer: 'Não. Não exigimos hipotecas de bens imóveis para as nossas linhas padrão de microcrédito.'
  }
])

// ESTADO DO SIMULADOR ÚNICO (CRÉDITO CLACK)
const selectedProduct = ref(availableProducts.value[0])
const simAmount = ref(20000)
const simTerm = ref(3)

// Formulário de Contacto Principal
const contactForm = ref({
  name: '',
  email: '',
  phone: '',
  amount: 20000,
  message: ''
})

// Formulário do Modal de Proposta
const modalForm = ref({
  name: '',
  phone: '',
  email: '',
  message: ''
})

// URL do Sistema de Gestão
const systemUrl = computed(() => {
  const host = window.location.hostname
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    return '/login'
  }
  return 'https://web.clackmicrocredito.com/login'
})

// Link WhatsApp Oficial Único
const whatsappUrl = computed(() => {
  const num = officialContact.value.whatsappRaw
  const text = encodeURIComponent(
    'Olá! Gostaria de informações sobre solicitação de crédito na Clack Microcrédito, EI.'
  )
  return `https://wa.me/${num}?text=${text}`
})

// Cálculos do Simulador Único
const simInterestRate = computed(() => {
  return Number(selectedProduct.value?.interestRate || 15)
})

const simMonthlyPayment = computed(() => {
  const rate = simInterestRate.value / 100
  const capital = Number(simAmount.value || 0)
  const term = Number(simTerm.value || 1)
  const monthlyPrincipal = capital / term
  const monthlyInterest = capital * rate
  return Math.round(monthlyPrincipal + monthlyInterest)
})

const simTotalInterest = computed(() => {
  const rate = simInterestRate.value / 100
  const capital = Number(simAmount.value || 0)
  const term = Number(simTerm.value || 1)
  return Math.round(capital * rate * term)
})

const simTotalPayment = computed(() => {
  return Number(simAmount.value || 0) + simTotalInterest.value
})

// Formatação Monetária em Meticais (MZN)
const formatMoney = (val) => {
  if (val === undefined || val === null || isNaN(val)) return '0,00 MZN'
  return Number(val).toLocaleString('pt-MZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' MZN'
}

// Separador de Linhas
const splitLines = (text) => {
  if (!text) return []
  return text.split(/\r?\n/).filter(line => line.trim().length > 0)
}

// Seleção de Produto no Simulador
const selectProductForSimulation = (prod) => {
  selectedProduct.value = prod
  if (prod.minAmount && simAmount.value < prod.minAmount) {
    simAmount.value = Number(prod.minAmount)
  }
  if (prod.maxAmount && simAmount.value > prod.maxAmount) {
    simAmount.value = Number(prod.maxAmount)
  }
  if (prod.maxTerm && simTerm.value > prod.maxTerm) {
    simTerm.value = Number(prod.maxTerm)
  }
  scrollTo('#simulador')
}

// Scroll Suave para Secções
const scrollTo = (target) => {
  mobileDrawer.value = false
  const el = document.querySelector(target)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' })
  }
}

const navigateTo = (target) => {
  scrollTo(target)
}

// Enviar Simulação via WhatsApp (Botão Verde do Simulador Único)
const sendWhatsAppSimulation = () => {
  const num = officialContact.value.whatsappRaw
  const prodTitle = selectedProduct.value?.title || 'Crédito Clack'
  const msg =
    `Olá Clack Microcrédito! Fiz uma simulação no website e gostaria de solicitar este crédito:\n\n` +
    `• Linha: ${prodTitle}\n` +
    `• Capital Financiado: ${formatMoney(simAmount.value)}\n` +
    `• Prazo: ${simTerm.value} ${simTerm.value === 1 ? 'mês' : 'meses'}\n` +
    `• Taxa Aplicada: ${simInterestRate.value}% a.m.\n` +
    `• Prestação Mensal Estimada: ${formatMoney(simMonthlyPayment.value)}/mês\n` +
    `• Total a Reembolsar: ${formatMoney(simTotalPayment.value)}\n\n` +
    `Como posso proceder com o envio da documentação?`
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, '_blank')
}

// Abrir Modal de Candidatura Online (Botão Amarelo/Dourado do Simulador Único)
const openLeadModal = () => {
  modalForm.value.name = contactForm.value.name || ''
  modalForm.value.phone = contactForm.value.phone || ''
  modalForm.value.email = contactForm.value.email || ''
  leadModalOpen.value = true
}

// Submeter Pedido pelo Formulário de Contacto Único
const submitContactLead = async () => {
  submittingLead.value = true
  try {
    const payload = {
      name: contactForm.value.name,
      phone: contactForm.value.phone,
      email: contactForm.value.email || null,
      amount: contactForm.value.amount || simAmount.value,
      term: simTerm.value,
      productSlug: selectedProduct.value?.slug || 'credito-negocio',
      message: contactForm.value.message,
      source: 'WEBSITE_CONTACT_FORM'
    }

    const res = await axios.post('/api/public/site/lead', payload)
    if (res.data?.success) {
      $q.notify({
        type: 'positive',
        message: 'Proposta submetida com sucesso! A nossa equipa entrará em contacto brevemente.',
        position: 'top',
        timeout: 5000
      })
      contactForm.value.name = ''
      contactForm.value.email = ''
      contactForm.value.phone = ''
      contactForm.value.message = ''
    }
  } catch (err) {
    $q.notify({
      type: 'negative',
      message: 'Não foi possível enviar a proposta no momento. Por favor use o WhatsApp oficial.',
      position: 'top'
    })
  } finally {
    submittingLead.value = false
  }
}

// Submeter Pedido pelo Modal do Simulador
const submitModalLead = async () => {
  submittingLead.value = true
  try {
    const payload = {
      name: modalForm.value.name,
      phone: modalForm.value.phone,
      email: modalForm.value.email || null,
      amount: simAmount.value,
      term: simTerm.value,
      productSlug: selectedProduct.value?.slug || 'credito-clack',
      message: modalForm.value.message || 'Pedido gerado através do simulador de crédito online.',
      source: 'WEBSITE_SIMULATOR_MODAL'
    }

    const res = await axios.post('/api/public/site/lead', payload)
    if (res.data?.success) {
      $q.notify({
        type: 'positive',
        message: 'Proposta enviada com sucesso! A equipa Clack Microcrédito entrará em contacto.',
        position: 'top',
        timeout: 5000
      })
      leadModalOpen.value = false
      modalForm.value.name = ''
      modalForm.value.phone = ''
      modalForm.value.message = ''
    }
  } catch (err) {
    $q.notify({
      type: 'negative',
      message: 'Erro ao enviar proposta. Pode enviar diretamente pelo WhatsApp oficial.',
      position: 'top'
    })
  } finally {
    submittingLead.value = false
  }
}

// Efeito de Scroll no Topo
const handleScroll = () => {
  isScrolled.value = window.scrollY > 40
}

// Carregar dados dinâmicos da base de dados via API pública
const loadSiteData = async () => {
  try {
    const res = await axios.get('/api/public/site/content')
    if (res.data?.success) {
      const cfg = res.data.config || {}
      isMaintenanceMode.value = Boolean(cfg.isMaintenance)
      maintenanceConfig.value = {
        title: cfg.maintenanceTitle || 'Website Temporariamente Indisponível',
        message: cfg.maintenanceMessage || 'Estamos a realizar trabalhos de manutenção e melhorias na nossa plataforma para melhor lhe servir. Estaremos de volta em breve.',
        until: cfg.maintenanceUntil || null
      }
      if (isMaintenanceMode.value && maintenanceConfig.value.until) {
        startCountdown()
      } else if (countdownInterval) {
        clearInterval(countdownInterval)
      }
      if (cfg.email) officialContact.value.email = cfg.email
      if (cfg.address) officialContact.value.address = cfg.address
      if (cfg.workingHours) officialContact.value.horario = cfg.workingHours
      if (cfg.phone) {
        let phoneVal = String(cfg.phone).trim()
        if (phoneVal.includes('870740202')) {
          phoneVal = '258842724906'
        }
        officialContact.value.phone = phoneVal
        const raw = phoneVal.replace(/\D/g, '')
        officialContact.value.whatsappRaw = raw.startsWith('258') ? raw : '258' + raw
        officialContact.value.whatsappDisplay = phoneVal
      }
      if (cfg.whatsapp) {
        let waVal = String(cfg.whatsapp).trim()
        if (waVal.includes('870740202')) {
          waVal = '258842724906'
        }
        const rawW = waVal.replace(/\D/g, '')
        officialContact.value.whatsappRaw = rawW.startsWith('258') ? rawW : '258' + rawW
      }

      if (res.data.products && Array.isArray(res.data.products) && res.data.products.length > 0) {
        availableProducts.value = res.data.products.map(p => ({
          ...p,
          interestRate: Number(p.interestRate || 15)
        }))
        selectedProduct.value = availableProducts.value[0]
      }

      if (res.data.faqs && Array.isArray(res.data.faqs) && res.data.faqs.length > 0) {
        faqsList.value = res.data.faqs
      }
    }
  } catch (err) {
    console.warn('[InstitutionalWebsite] Erro ao carregar dados dinâmicos da API:', err)
  }
}

onMounted(() => {
  loadSiteData()
  window.addEventListener('scroll', handleScroll)
})

onUnmounted(() => {
  if (countdownInterval) clearInterval(countdownInterval)
  window.removeEventListener('scroll', handleScroll)
})
</script>

<style scoped>
/* ── ESTILOS MODO DE MANUTENÇÃO PROGRAMADA ── */
.admin-maintenance-banner {
  position: sticky;
  top: 0;
  z-index: 10000;
}
.maintenance-screen {
  min-height: 100vh;
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  transition: background 0.25s ease, color 0.25s ease;
}

/* ── TEMA ESCURO (padrão institucional) ── */
.maint-theme-dark {
  --m-bg: linear-gradient(135deg, #0b1f3a 0%, #0d284e 50%, #14325a 100%);
  --m-header-bg: rgba(11, 31, 58, 0.92);
  --m-header-border: rgba(255, 255, 255, 0.1);
  --m-surface: rgba(15, 39, 71, 0.84);
  --m-surface-inner: #0b1f3a;
  --m-surface-border: rgba(245, 158, 11, 0.32);
  --m-card-border: rgba(255, 255, 255, 0.12);
  --m-text-primary: #ffffff;
  --m-text-secondary: #cbd5e1;
  --m-text-muted: #94a3b8;
  --m-accent: #fbbf24;
  --m-interest: #fdba74;
  --m-total: #4ade80;
  --m-badge-bg: rgba(245, 158, 11, 0.15);
  --m-badge-border: rgba(245, 158, 11, 0.35);
  --m-box-bg: #08172b;
  --m-box-border: rgba(255, 255, 255, 0.14);
  --m-table-head-bg: #14325a;
  --m-table-head-text: #f8fafc;
  --m-table-bg: #0b1f3a;
  --m-table-zebra: #0f2747;
  --m-table-border: rgba(255, 255, 255, 0.09);
  --m-table-text: #f1f5f9;
  --m-toggle-bg: rgba(245, 158, 11, 0.12);
  background: var(--m-bg);
  color: var(--m-text-primary);
}

/* ── TEMA CLARO (alto contraste) ── */
.maint-theme-light {
  --m-bg: linear-gradient(160deg, #f8fafc 0%, #eef2f7 60%, #e2e8f0 100%);
  --m-header-bg: rgba(255, 255, 255, 0.96);
  --m-header-border: #cbd5e1;
  --m-surface: #ffffff;
  --m-surface-inner: #f8fafc;
  --m-surface-border: #cbd5e1;
  --m-card-border: #cbd5e1;
  --m-text-primary: #0f172a;
  --m-text-secondary: #334155;
  --m-text-muted: #64748b;
  --m-accent: #b45309;
  --m-interest: #c2410c;
  --m-total: #15803d;
  --m-badge-bg: #fef3c7;
  --m-badge-border: #f59e0b;
  --m-box-bg: #f1f5f9;
  --m-box-border: #cbd5e1;
  --m-table-head-bg: #0b1f3a;
  --m-table-head-text: #ffffff;
  --m-table-bg: #ffffff;
  --m-table-zebra: #f8fafc;
  --m-table-border: #e2e8f0;
  --m-table-text: #0f172a;
  --m-toggle-bg: #fef3c7;
  background: var(--m-bg);
  color: var(--m-text-primary);
}

.maint-text-primary { color: var(--m-text-primary) !important; }
.maint-text-secondary { color: var(--m-text-secondary) !important; }
.maint-text-muted { color: var(--m-text-muted) !important; }
.maint-accent-text { color: var(--m-accent) !important; }
.maint-interest-text { color: var(--m-interest) !important; }
.maint-total-text { color: var(--m-total) !important; }

.maintenance-header {
  width: 100%;
  border-bottom: 1px solid var(--m-header-border);
  background-color: var(--m-header-bg);
  backdrop-filter: blur(8px);
}
.maint-header-inner {
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  box-sizing: border-box;
  gap: 8px;
}
.maint-brand-badge {
  width: 38px !important;
  height: 38px !important;
  flex-shrink: 0;
}
.maint-theme-toggle {
  flex-shrink: 0;
}
.maint-login-btn {
  flex-shrink: 0;
  white-space: nowrap;
}

.maintenance-body {
  flex: 1;
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  flex-wrap: nowrap;
  justify-content: flex-start;
}
.maintenance-icon-wrapper {
  position: relative;
  width: 78px;
  height: 78px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--m-badge-bg);
  border: 1px solid var(--m-badge-border);
}
.maintenance-icon-glow {
  position: absolute;
  inset: -10px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(245, 158, 11, 0.25) 0%, transparent 70%);
  animation: pulse-glow 3s infinite ease-in-out;
}
@keyframes pulse-glow {
  0%, 100% { transform: scale(0.95); opacity: 0.5; }
  50% { transform: scale(1.15); opacity: 0.9; }
}
.maintenance-badge {
  display: inline-flex;
  flex-wrap: wrap;
  max-width: 100%;
  padding: 6px 14px;
  border-radius: 20px;
  background: var(--m-badge-bg);
  border: 1px solid var(--m-badge-border);
}
.maintenance-title {
  font-size: clamp(22px, 5vw, 40px);
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.02em;
  max-width: 100%;
  word-break: break-word;
}
.maintenance-desc {
  font-size: clamp(14px, 2.2vw, 17px);
  line-height: 1.55;
  max-width: 650px;
  width: 100%;
}
.countdown-card {
  background: var(--m-surface);
  border: 1px solid var(--m-surface-border);
  backdrop-filter: blur(10px);
  max-width: 560px;
  width: 100%;
  box-sizing: border-box;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.12);
}
.countdown-timer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  width: 100%;
}
.countdown-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  background: var(--m-box-bg);
  border: 1px solid var(--m-box-border);
  border-radius: 8px;
  padding: 10px 8px;
  min-width: 0;
}
.countdown-val {
  font-size: clamp(20px, 5vw, 28px);
  font-weight: 800;
  color: var(--m-accent);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.countdown-lbl {
  font-size: 10px;
  text-transform: uppercase;
  color: var(--m-text-muted);
  letter-spacing: 0.04em;
  margin-top: 4px;
}
.countdown-sep {
  font-size: clamp(16px, 4vw, 24px);
  font-weight: 700;
  color: var(--m-accent);
}
.maintenance-card {
  background: var(--m-surface);
  border: 1px solid var(--m-card-border);
  box-sizing: border-box;
  transition: transform 0.2s ease, border-color 0.2s ease;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.1);
}
.maintenance-card:hover {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.45);
}
.maintenance-simulator-card {
  max-width: 880px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  background: var(--m-surface);
  border: 1px solid var(--m-surface-border);
  backdrop-filter: blur(12px);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.16);
}
.maint-sim-summary {
  background: var(--m-surface-inner);
  border: 1px solid var(--m-card-border);
}
.maint-sim-installment {
  font-size: clamp(22px, 5vw, 32px);
  line-height: 1.15;
}
.maint-sim-plan-toggle {
  background: var(--m-toggle-bg);
  border: 1px dashed var(--m-badge-border);
  border-radius: 8px;
}
.maint-sim-table-wrap {
  width: 100%;
  max-width: 100%;
  max-height: 320px;
  overflow: auto;
  -webkit-overflow-scrolling: touch;
  border: 1px solid var(--m-card-border);
  background: var(--m-table-bg);
}
.maint-sim-native-table {
  width: 100%;
  min-width: 460px;
  border-collapse: collapse;
  background: var(--m-table-bg);
  color: var(--m-table-text);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.maint-sim-native-table thead th {
  background: var(--m-table-head-bg);
  color: var(--m-table-head-text);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 9px 10px;
  position: sticky;
  top: 0;
  z-index: 1;
  white-space: nowrap;
  border-bottom: 1px solid var(--m-table-border);
}
.maint-sim-native-table tbody td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--m-table-border);
  white-space: nowrap;
}
.maint-sim-native-table tbody tr:nth-child(even) {
  background: var(--m-table-zebra);
}
.maint-col-order {
  font-weight: 700;
  color: var(--m-accent);
}
.maint-col-capital {
  color: var(--m-table-text);
  font-weight: 500;
}
.maint-col-interest {
  color: var(--m-interest);
  font-weight: 500;
}
.maint-col-installment {
  color: var(--m-table-text);
  font-weight: 700;
}
.maint-col-balance {
  color: var(--m-text-muted);
}

@media (max-width: 599px) {
  .maint-header-inner {
    padding-left: 12px !important;
    padding-right: 12px !important;
  }
  .maintenance-body {
    padding-left: 12px !important;
    padding-right: 12px !important;
  }
  .countdown-timer {
    gap: 4px;
  }
  .countdown-box {
    padding: 8px 4px;
  }
  .countdown-lbl {
    font-size: 9px;
  }
  .maint-brand-badge {
    width: 34px !important;
    height: 34px !important;
  }
}

/* ── PALETA INSTITUCIONAL CLACK MICROCRÉDITO ── */
.bg-navy-dark {
  background-color: #0b1f3a !important;
}
.bg-navy-light {
  background-color: #14325a !important;
}
.bg-light {
  background-color: #f8fafc !important;
}

.clack-website {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  color: #1e293b;
  background-color: #ffffff;
  overflow-x: hidden;
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 20px;
}
.max-w-800 {
  max-width: 800px;
  margin: 0 auto;
}

/* ── HEADER & NAVBAR ÚNICA ── */
.site-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  background: rgba(11, 31, 58, 0.95);
  backdrop-filter: blur(10px);
  transition: all 0.3s ease;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.site-header.scrolled {
  background: rgba(11, 31, 58, 0.98);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25);
}
.top-bar {
  background-color: #071527;
  padding: 7px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.hover-amber:hover {
  color: #f59e0b !important;
}
.main-nav {
  padding: 14px 0;
}
.brand-link {
  display: flex;
  align-items: center;
  color: inherit;
}
.brand-logo-badge {
  width: 44px;
  height: 44px;
  background: linear-gradient(135deg, #d97706, #f59e0b);
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px rgba(245, 158, 11, 0.35);
}
.brand-title {
  display: block;
  font-size: 1.15rem;
  font-weight: 800;
  color: #ffffff;
  line-height: 1.2;
}
.brand-subtitle {
  display: block;
  font-size: 0.72rem;
  color: #94a3b8;
  letter-spacing: 0.5px;
}
.desktop-links .nav-item {
  color: #cbd5e1;
  text-decoration: none;
  font-size: 0.92rem;
  font-weight: 500;
  padding: 6px 12px;
  border-radius: 6px;
  transition: all 0.2s;
}
.desktop-links .nav-item:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.08);
}
.highlight-link {
  color: #f59e0b !important;
  font-weight: 700 !important;
}
.system-login-btn {
  border-radius: 10px;
  font-weight: 600;
}

/* ── HERO SECTION ── */
.hero-section {
  position: relative;
  background: linear-gradient(135deg, #071527 0%, #0b1f3a 50%, #12345e 100%);
  padding: 170px 0 110px;
  overflow: hidden;
}
.hero-bg-overlay {
  position: absolute;
  top: 0; left: 0; right: 0; bottom: 0;
  background-image: radial-gradient(circle at 50% 30%, rgba(245, 158, 11, 0.08) 0%, transparent 60%);
  pointer-events: none;
}
.hero-container {
  position: relative;
  z-index: 2;
}
.hero-content-wrapper {
  max-width: 820px;
  margin: 0 auto;
}
.hero-title {
  font-size: 3rem;
  font-weight: 800;
  line-height: 1.16;
  letter-spacing: -0.02em;
  margin-bottom: 20px;
}
.hero-subtitle {
  font-size: 1.15rem;
  line-height: 1.6;
  margin: 0 auto 30px;
  color: #cbd5e1;
}
.hero-btn-primary {
  border-radius: 12px;
  padding: 12px 28px;
  box-shadow: 0 6px 20px rgba(245, 158, 11, 0.35);
}
.hero-btn-secondary {
  border-radius: 12px;
  padding: 12px 28px;
}

/* ── SIMULADOR ÚNICO ── */
.simulator-main-box {
  background: rgba(15, 43, 78, 0.95);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 24px;
  padding: 40px;
  box-shadow: 0 25px 50px rgba(0, 0, 0, 0.45);
}
.sim-ctrl-label {
  font-size: 1rem;
  font-weight: 700;
  color: #ffffff;
}
.amount-input-box {
  display: flex;
  align-items: center;
  background: rgba(7, 21, 39, 0.85);
  border: 1px solid rgba(245, 158, 11, 0.4);
  border-radius: 8px;
  padding: 4px 12px;
}
.currency-tag {
  font-size: 0.85rem;
  font-weight: 700;
  color: #f59e0b;
  margin-right: 6px;
}
.custom-number-input {
  background: transparent;
  border: none;
  outline: none;
  color: #ffffff;
  font-size: 1.1rem;
  font-weight: 700;
  width: 140px;
  text-align: right;
}
.sim-result-card {
  background: rgba(7, 21, 39, 0.88);
  border: 1px solid rgba(245, 158, 11, 0.35);
  border-radius: 20px;
  padding: 26px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
}
.result-highlight-box {
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: 14px;
}

/* ── SECTION PADRÃO ── */
.section-padding {
  padding: 85px 0;
}
.section-heading {
  margin-bottom: 45px;
}
.section-tag {
  display: inline-block;
  padding: 4px 14px;
  border-radius: 20px;
  background: #e2e8f0;
  color: #0f2b48;
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 1px;
  margin-bottom: 10px;
}
.tag-amber {
  background: rgba(245, 158, 11, 0.2);
  color: #f59e0b;
}
.section-title {
  font-size: 2.2rem;
  font-weight: 800;
  color: #0f172a;
  margin: 0 0 12px;
  letter-spacing: -0.01em;
}
.section-description {
  font-size: 1.05rem;
  color: #64748b;
  max-width: 650px;
  margin: 0 auto;
}

/* ── PRODUTOS ── */
.product-card {
  position: relative;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 18px;
  padding: 24px;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  transition: transform 0.3s, box-shadow 0.3s;
}
.product-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 16px 30px rgba(0, 0, 0, 0.08);
}
.featured-product {
  border: 2px solid #f59e0b;
}
.product-badge {
  position: absolute;
  top: -12px;
  right: 20px;
  background: linear-gradient(135deg, #d97706, #f59e0b);
  color: #ffffff;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 3px 12px;
  border-radius: 12px;
  text-transform: uppercase;
}
.product-icon-wrap {
  width: 52px;
  height: 52px;
  background: #fef3c7;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 14px;
}
.product-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: #0f172a;
  margin: 0 0 8px;
}
.product-summary {
  font-size: 0.86rem;
  color: #64748b;
  line-height: 1.45;
  margin-bottom: 16px;
}
.product-specs {
  background: #f8fafc;
  padding: 12px;
  border-radius: 10px;
}
.spec-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.82rem;
  padding: 4px 0;
}
.spec-label {
  color: #64748b;
}
.product-bullets {
  line-height: 1.5;
}
.select-prod-btn {
  border-radius: 10px;
  font-weight: 600;
}

/* ── SOBRE NÓS ── */
.about-title {
  font-size: 1.7rem;
  font-weight: 800;
  color: #0f172a;
  margin-bottom: 16px;
}
.about-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #f1f5f9;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 0.85rem;
  font-weight: 600;
  color: #1e293b;
}
.about-pillars-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}
.pillar-box {
  background: #ffffff;
  padding: 22px;
  border-radius: 16px;
  border: 1px solid #e2e8f0;
}
.pillar-icon-box {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 12px;
}
.pillar-title {
  font-size: 1.05rem;
  font-weight: 700;
  color: #0f172a;
  margin: 0 0 6px;
}
.pillar-text {
  font-size: 0.84rem;
  color: #64748b;
  line-height: 1.5;
  margin: 0;
}

/* ── PORQUÊ A CLACK? ── */
.why-card {
  background: rgba(15, 43, 78, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 18px;
  padding: 28px 22px;
  height: 100%;
  text-align: center;
  transition: transform 0.2s;
}
.why-card:hover {
  transform: translateY(-4px);
}
.why-icon-box {
  width: 60px;
  height: 60px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 16px;
}
.why-title {
  font-size: 1.15rem;
  font-weight: 700;
  color: #ffffff;
  margin: 0 0 10px;
}
.why-desc {
  font-size: 0.88rem;
  color: #94a3b8;
  line-height: 1.5;
  margin: 0;
}

/* ── COMO FUNCIONA ── */
.step-card {
  position: relative;
  background: #ffffff;
  padding: 36px 24px;
  border-radius: 18px;
  border: 1px solid #e2e8f0;
  height: 100%;
}
.step-number-bubble {
  position: absolute;
  top: -16px;
  left: 50%;
  transform: translateX(-50%);
  width: 32px;
  height: 32px;
  background: #0f2b48;
  color: #ffffff;
  font-weight: 800;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.step-icon-box {
  width: 68px;
  height: 68px;
  border-radius: 18px;
  margin: 0 auto 16px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.step-title {
  font-size: 1.2rem;
  font-weight: 700;
  color: #0f172a;
  margin: 0 0 10px;
}
.step-text {
  font-size: 0.88rem;
  color: #64748b;
  line-height: 1.5;
  margin: 0;
}

/* ── FAQ ── */
.faq-accordion-list {
  background: #ffffff;
  border-radius: 16px;
  border: 1px solid #e2e8f0;
  overflow: hidden;
}
.faq-header {
  font-size: 1rem;
  padding: 16px 20px;
}

/* ── CONTACTO ÚNICO ── */
.official-contact-box {
  background: rgba(15, 43, 78, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 20px;
  padding: 30px;
}
.contact-entry {
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  padding-bottom: 10px;
}
.contact-val {
  display: block;
  font-size: 0.95rem;
  font-weight: 600;
  margin-top: 3px;
  text-decoration: none;
  line-height: 1.45;
}
.lead-form-box {
  background: rgba(15, 43, 78, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 20px;
  padding: 32px;
}
.form-title {
  font-size: 1.4rem;
  font-weight: 700;
}

/* ── FOOTER ÚNICO ── */
.site-footer {
  background-color: #050d18;
  color: #cbd5e1;
  padding: 60px 0 20px;
}
.footer-col-title {
  font-size: 1rem;
  font-weight: 700;
  margin: 0 0 16px;
}
.footer-links-list {
  list-style: none;
  padding: 0;
  margin: 0;
}
.footer-links-list li {
  margin-bottom: 8px;
}
.footer-links-list a {
  color: #94a3b8;
  text-decoration: none;
  font-size: 0.88rem;
  transition: color 0.2s;
}
.footer-links-list a:hover {
  color: #f59e0b;
}

/* ── APENAS 1 BOTÃO FLUTUANTE DE WHATSAPP ── */
.floating-whatsapp-btn {
  position: fixed;
  bottom: 24px;
  right: 24px;
  width: 58px;
  height: 58px;
  background-color: #25d366;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 18px rgba(37, 211, 102, 0.5);
  z-index: 999;
  transition: transform 0.3s;
}
.floating-whatsapp-btn:hover {
  transform: scale(1.08);
}

.lead-modal-card {
  width: 500px;
  max-width: 90vw;
  border-radius: 18px;
}
.border-bottom {
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}
.rounded-borders {
  border-radius: 10px;
}

@media (max-width: 768px) {
  .hero-title {
    font-size: 2.1rem;
  }
  .section-title {
    font-size: 1.8rem;
  }
  .about-pillars-grid {
    grid-template-columns: 1fr;
  }
  .simulator-main-box {
    padding: 20px;
  }
}
</style>
