/* ==========================================================================
   APLICAÇÃO PRINCIPAL - v4.1 CORRIGIDA
   CORREÇÕES:
   - Filtro "hoje" usa último dia com dados válidos
   - Filtros de data funcionam em TODAS as abas especiais
   - Filtro de equipe funciona em Motor, Sem Apontamento, OEE, Financeiro
   - Visão Global carrega imediatamente ao iniciar
   - Turnos removidos das abas: SEM_APONTAMENTO, MOTOR, OFICINA, SCORE, OEE, FINANCEIRO
   - Barra de data removida de: CONFIG_TURNOS, CONFIG_ANALYTICS, OFICINA
   ========================================================================== */

class AgroAnalyticsApp {
    constructor() {
        this.processor       = new IntelligentProcessor();
        this.analyzer        = new DataAnalyzer();
        this.visualizer      = new ChartVisualizer();
        this.currentCategory = 'ALL';
        this._dateRange      = 'all';
        this._dataMinDate    = null;
        this._dataMaxDate    = null;
        this._currentTurno   = 0;

        this.GOOGLE_SHEETS_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTdjgp0pIF-x6ws1Dis5LlBNkvipY9BdFKUhMLvpWAe3GxE3CAUv9cSpPum0CkWjNLns7g29N-2GuBB/pub?output=csv';

        // URL da planilha de Disponibilidade GATEC (Google Sheets publicado como CSV)
        // ── URLs das 3 planilhas GATEC — endpoint /gviz/tq (sem CORS, sem proxy) ─
        this.GATEC_URL    = 'https://docs.google.com/spreadsheets/d/1kMdunj5Rp_6US5jBO4nL3aveYxWlBs0L7IZdpPOmUw0/gviz/tq?tqx=out:csv';  // acm
        this.GATEC_URL_D1 = 'https://docs.google.com/spreadsheets/d/1XE-vc7WbF0aDEIaLq1dO8YhOmyAxl3f5YcbxFqVeHAQ/gviz/tq?tqx=out:csv';  // acmd1
        this.GATEC_URL_D7 = 'https://docs.google.com/spreadsheets/d/1sSWbsIkIAdJkKHR5jHOW2gb2wYTAOm15JGmgYmX-iTo/gviz/tq?tqx=out:csv';  // acmd7

        // Categorias que NÃO usam filtro de data (configs puras)
        this.specialCategories = ['CONFIG_TURNOS', 'CONFIG_ANALYTICS'];

        // Categorias que SÃO filtráveis por data mas mostram painel especial
        this.specialPanelCategories = [
            'SEM_APONTAMENTO', 'MOTOR', 'OFICINA',
            'SCORE', 'OEE', 'FINANCEIRO',
            'GATEC',
            'CONFIG_TURNOS', 'CONFIG_ANALYTICS'
        ];

        // Categorias que NÃO mostram filtro de turno
        // Nenhuma aba exibe filtro de turno
        this.semTurnoCategories = [
            'ALL', 'GATEC',
            'CONFIG_TURNOS', 'CONFIG_ANALYTICS',
            'SEM_APONTAMENTO', 'MOTOR', 'OFICINA',
            'SCORE', 'OEE', 'FINANCEIRO'
        ];

        // Categorias que NÃO mostram filtro de data
        this.semDataCategories = [
            'CONFIG_TURNOS', 'CONFIG_ANALYTICS', 'OFICINA', 'GATEC'
        ];

        this._filtroGrupoPorAba = {};
        this._gatecData = null;
        this._customStart = null;
        this._customEnd   = null;

        // Cache dos dias com dados válidos (Set de strings YYYY-MM-DD)
        this._diasComDados = new Set();

        this.clearOldCache();
    }

    async init() {
        try {
            const saved = JSON.parse(localStorage.getItem('agro_financial_config') || '{}');
            if (saved.CUSTO_HORA_MAQUINA)  Config.FINANCIAL.CUSTO_HORA_MAQUINA  = saved.CUSTO_HORA_MAQUINA;
            if (saved.CUSTO_HORA_OPERADOR)  Config.FINANCIAL.CUSTO_HORA_OPERADOR  = saved.CUSTO_HORA_OPERADOR;
            if (saved.CUSTO_HORA_OCIOSO)    Config.FINANCIAL.CUSTO_HORA_OCIOSO    = saved.CUSTO_HORA_OCIOSO;
            if (saved.DIAS_ANO)             Config.FINANCIAL.DIAS_ANO             = saved.DIAS_ANO;
        } catch(e) {}

        const loading = document.getElementById('loadingOverlay');

        this.setupEventListeners();
        this.loadTheme();
        this.setupNavExpanders();
        this._onFinancialConfigChanged();
        this._refreshTurnoRadios();

        this.visualizer.onEquipClick((equipId) => {
            const r        = this.analyzer.getResults();
            const clearBtn = document.getElementById('btnClearEquip');
            if (!r) return;
            if (equipId) {
                const td = this.analyzer.filterByEquip(equipId);
                this.visualizer.updateTable(td, equipId, this.analyzer);
                document.getElementById('tableTitle').textContent = 'Equipamento ' + equipId;
                if (clearBtn) clearBtn.style.display = 'inline-flex';
            } else {
                this.analyzer.clearEquipFilter();
                this.visualizer.updateTable(r.tableData, null, this.analyzer);
                document.getElementById('tableTitle').textContent = 'Detalhamento da Frota';
                if (clearBtn) clearBtn.style.display = 'none';
            }
        });

        const btnClear = document.getElementById('btnClearEquip');
        if (btnClear) {
            btnClear.addEventListener('click', () => {
                this.visualizer._activeEquip = null;
                const r = this.analyzer.getResults();
                if (r) {
                    this.visualizer._highlightBars(null, r.chartData);
                    this.analyzer.clearEquipFilter();
                    this.visualizer.updateTable(r.tableData, null, this.analyzer);
                }
                document.getElementById('tableTitle').textContent = 'Detalhamento da Frota';
                btnClear.style.display = 'none';
            });
        }

        const btnEffInfo = document.getElementById('btnEffInfo');
        if (btnEffInfo) {
            btnEffInfo.addEventListener('click', () => {
                const p = document.getElementById('effInfoPanel');
                if (p) p.style.display = p.style.display === 'none' ? 'block' : 'none';
            });
        }
        const btnEffClose = document.getElementById('btnEffClose');
        if (btnEffClose) {
            btnEffClose.addEventListener('click', () => {
                const p = document.getElementById('effInfoPanel');
                if (p) p.style.display = 'none';
            });
        }

        await this.loadFromGoogleSheets();
        // Carrega GATEC em paralelo/background após os dados principais
        this.loadGatecFromUrl().catch(() => {/* silencioso — upload manual disponível */});

        if (loading) loading.classList.add('hidden');
        console.log('AgroAnalytics v4.1 pronto!');
    }

    clearOldCache() {
        try {
            localStorage.removeItem('agroanalytics_last_file');
        } catch (e) {}
    }

    async loadFromGoogleSheets() {
        try {
            this.showToast('Carregando dados do Google Sheets...', 'info', 'Atualizando');
            const response = await fetch(this.GOOGLE_SHEETS_URL);
            if (!response.ok) throw new Error(`Erro HTTP: ${response.status}`);

            const csvText = await response.text();
            const jsonData = this.processor.parseCsvDirect(csvText);

            if (!jsonData || jsonData.length === 0) {
                throw new Error('CSV vazio ou sem dados reconhecidos');
            }

            const normalized = this.processor.normalizeData(jsonData);

            if (normalized && normalized.length > 0) {
                await this.processLoadedData(normalized);
                this.showToast(`Dados carregados: ${normalized.length} registros`, 'success', 'Sucesso');
            } else {
                throw new Error('Nenhum registro válido encontrado na planilha');
            }
        } catch (error) {
            console.error('Erro ao carregar do Google Sheets:', error);
            this.showToast(`Erro ao carregar dados: ${error.message}`, 'error', 'Erro');
        }
    }

    async processLoadedData(data) {
        // Mapear todos os dias que possuem dados reais (não zeros)
        this._diasComDados = new Set();

        data.forEach(d => {
            if (!d.data) return;
            const hrs = d.horasOperacionais || 0;
            if (hrs > 0) {
                const key = d.data.getFullYear() + '-' +
                    String(d.data.getMonth() + 1).padStart(2, '0') + '-' +
                    String(d.data.getDate()).padStart(2, '0');
                this._diasComDados.add(key);
            }
        });

        // Calcular min/max somente dos dias com dados válidos
        const diasArr = [...this._diasComDados].sort();
        if (diasArr.length > 0) {
            const [yMin, mMin, dMin] = diasArr[0].split('-').map(Number);
            const [yMax, mMax, dMax] = diasArr[diasArr.length - 1].split('-').map(Number);
            this._dataMinDate = new Date(yMin, mMin - 1, dMin, 12, 0, 0, 0);
            this._dataMaxDate = new Date(yMax, mMax - 1, dMax, 12, 0, 0, 0);

            const rangeEl = document.getElementById('dataDateRange');
            if (rangeEl) {
                rangeEl.textContent = Utils.formatDate(this._dataMinDate) + ' – ' + Utils.formatDate(this._dataMaxDate);
            }
        }

        this.analyzer.rawData = data;
        this.analyzer.resetCache();

        this._dateRange    = 'all';
        this._currentTurno = 0;

        document.querySelectorAll('.date-filter-btn').forEach(b => b.classList.remove('active'));
        const allBtn = document.querySelector('.date-filter-btn[data-range="all"]');
        if (allBtn) allBtn.classList.add('active');

        document.querySelectorAll('.turno-radio').forEach(r => {
            if (r.value === '0') r.checked = true;
        });

        this.analyzer.setDateFilter(null);
        this.analyzer.setTurnoFilter(null);

        // Renderizar visão global IMEDIATAMENTE após carregar dados
        this.changeCategory('ALL');
        this.updateDateLabel(null);

        this._checkDataFreshness();
        this._checkSingleApontamento24h(data);
    }

    _checkSingleApontamento24h(data) {
        if (sessionStorage.getItem('agro_24h_check_done')) return;
        sessionStorage.setItem('agro_24h_check_done', '1');

        const byEquipDay = new Map();
        data.forEach(r => {
            if (!r.data) return;
            const key = r.equipamentoId + '_' + r.data.getFullYear() + '-' +
                String(r.data.getMonth() + 1).padStart(2, '0') + '-' +
                String(r.data.getDate()).padStart(2, '0');
            if (!byEquipDay.has(key)) byEquipDay.set(key, []);
            byEquipDay.get(key).push(r);
        });

        const suspeitos = [];
        byEquipDay.forEach((registros, key) => {
            if (registros.length === 1) {
                const hrs = registros[0].horasOperacionais || 0;
                if (hrs >= 23.5) {
                    suspeitos.push({
                        id: registros[0].equipamentoId,
                        desc: registros[0].equipamentoDesc,
                        hrs,
                        dia: key.split('_')[1]
                    });
                }
            }
        });

        if (suspeitos.length > 0) {
            const nomes = suspeitos.slice(0, 3).map(s => `${s.id} (${s.hrs.toFixed(0)}h)`).join(', ');
            const msg = `${suspeitos.length} equip. com apontamento único de 24h: ${nomes}.`;
            setTimeout(() => this.showToast(msg, 'warning', '⚠️ Atenção'), 2500);
        }
    }

    // ── CORREÇÃO PRINCIPAL: _computeFilter usa último dia com dados válidos ──
    _computeFilter() {
        if (this._dateRange === 'all') return null;

        // Referência: SEMPRE o último dia com dados válidos
        const dataMax = this._dataMaxDate;
        if (!dataMax) return null;

        const ref    = new Date(dataMax.getFullYear(), dataMax.getMonth(), dataMax.getDate(), 12, 0, 0, 0);
        const refEnd = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 23, 59, 59, 999);

        let start;

        switch (this._dateRange) {
            case 'today':
                // Traz o último dia com dados válidos, não o dia atual do calendário
                start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 0, 0, 0, 0);
                return { start, end: refEnd };

            case 'week':
                start = new Date(refEnd);
                start.setDate(start.getDate() - 6);
                start.setHours(0, 0, 0, 0);
                // Garante que não vai além do mínimo de dados
                if (this._dataMinDate && start < this._dataMinDate) {
                    start = new Date(this._dataMinDate.getFullYear(), this._dataMinDate.getMonth(), this._dataMinDate.getDate(), 0, 0, 0, 0);
                }
                return { start, end: refEnd };

            case 'fortnight':
                start = new Date(refEnd);
                start.setDate(start.getDate() - 14);
                start.setHours(0, 0, 0, 0);
                if (this._dataMinDate && start < this._dataMinDate) {
                    start = new Date(this._dataMinDate.getFullYear(), this._dataMinDate.getMonth(), this._dataMinDate.getDate(), 0, 0, 0, 0);
                }
                return { start, end: refEnd };

            case 'month':
                start = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0, 0);
                return { start, end: refEnd };

            case '3months':
                start = new Date(refEnd);
                start.setMonth(start.getMonth() - 3);
                start.setHours(0, 0, 0, 0);
                return { start, end: refEnd };

            case 'custom':
                if (this._customStart && this._customEnd) {
                    return { start: this._customStart, end: this._customEnd };
                }
                return null;

            default:
                return null;
        }
    }

    applyFilters() {
        if (!this.analyzer || !this.analyzer.rawData || this.analyzer.rawData.length === 0) return;

        const cat = this.currentCategory;
        const filtroGrupo = (this._filtroGrupoPorAba || {})[cat];

        // Configs puras: sem filtro de data
        if (this.specialCategories.includes(cat)) {
            this.analyzer.setDateFilter(null);
            this.analyzer.setTurnoFilter(null);
            this.updateDateLabel(null);

            if (cat === 'CONFIG_TURNOS') {
                this.visualizer.renderConfigTurnos();
                return;
            }
            if (cat === 'CONFIG_ANALYTICS') {
                this.visualizer.renderConfigAnalytics();
                return;
            }
            return;
        }

        // GATEC: cruza disponibilidade GATEC com apontamentos Solinftec
        if (cat === 'GATEC') {
            const filter = this._computeFilter();
            const results = this.analyzer.filterByCategory('ALL', filter);
            this.visualizer.renderGatec(this._gatecData, results, this.visualizer._gatecGrupoFiltro || 'ALL', this.analyzer);
            return;
        }

        // Todas as outras: aplicar filtro de data
        const filter = this._computeFilter();

        // Turno: não aplicar nas categorias sem turno
        const turnoFilter = (this._currentTurno === 0 || this.semTurnoCategories.includes(cat))
            ? null
            : [this._currentTurno];

        this.analyzer.setDateFilter(filter);
        this.analyzer.setTurnoFilter(turnoFilter);
        this.updateDateLabel(filter);

        const results = this.analyzer.filterByCategory(cat);
        this.visualizer.render(results, this.analyzer, cat, filtroGrupo);
    }

    updateDateLabel(filter) {
        const el = document.getElementById('activeDateLabel');
        if (!el) return;
        if (!filter) {
            el.textContent = 'Todo o período';
            return;
        }
        const s = Utils.formatDate(filter.start);
        const e = Utils.formatDate(filter.end);

        // Para o filtro "hoje", mostrar o dia real dos dados
        if (this._dateRange === 'today' && this._dataMaxDate) {
            const maxFmt = Utils.formatDate(this._dataMaxDate);
            const todayFmt = Utils.formatDate(new Date());
            if (maxFmt !== todayFmt) {
                el.textContent = maxFmt + ' (último dia com dados)';
                return;
            }
        }
        el.textContent = s === e ? s : s + ' – ' + e;
    }

    changeCategory(category) {
        this.currentCategory = category;

        const specialPanel = document.getElementById('specialPanel');
        const stdPanel     = document.getElementById('stdPanel');
        const kpiContainer = document.getElementById('kpiContainer');
        const turnoBar     = document.querySelector('.turno-filter-bar');
        const dateBarEl    = document.querySelector('.date-filter-bar');
        const customPanel  = document.getElementById('customDatePanel');

        const isSpecial = this.specialPanelCategories.includes(category);
        const isGlobal  = category === 'ALL';
        const isStd     = !isSpecial && !isGlobal;

        // Mostrar/ocultar painéis
        if (specialPanel) specialPanel.style.display = (isSpecial || isGlobal) ? 'block' : 'none';
        if (stdPanel)     stdPanel.style.display     = isStd ? 'flex' : 'none';
        if (kpiContainer) kpiContainer.style.display = isStd ? 'grid' : 'none';

        // Filtro de turno: ocultar nas categorias sem turno
        if (turnoBar) {
            turnoBar.style.display = this.semTurnoCategories.includes(category) ? 'none' : '';
        }

        // Barra de data: ocultar nas configs
        if (dateBarEl) {
            dateBarEl.style.display = this.semDataCategories.includes(category) ? 'none' : '';
        }

        // Fechar painel de data customizada ao trocar de aba
        if (customPanel && this._dateRange !== 'custom') {
            customPanel.classList.add('custom-date-panel--hidden');
        }

        // Atualizar menu ativo
        document.querySelectorAll('.nav-item').forEach(btn =>
            btn.classList.toggle('active', btn.dataset.category === category));
        document.querySelectorAll('.nav-subitem').forEach(btn =>
            btn.classList.toggle('active', btn.dataset.category === category));

        // Títulos das páginas
        const labels = {
            ALL:             'Visão Global',
            FERTIRRIGACAO:   'Fertirrigação',
            HERBICIDA:       'Herbicida',
            TRATOS:          'Tratos Culturais',
            LINHA_AMARELA:   'Linha Amarela',
            APOIO:           'Apoio',
            PREPARO:         'Preparo',
            OFICINA:         'Equipamentos em Oficina',
            SEM_APONTAMENTO: 'Sem Apontamento',
            MOTOR:           'Análise de Motor Ligado',
            CONFIG_TURNOS:   'Configuração de Turnos',
            CONFIG_ANALYTICS:'Config. Analytics 4.0',
            SCORE:           'Score Operacional (IUP)',
            OEE:             'OEE de Frota',
            FINANCEIRO:      'Análise Financeira',
            GATEC:           'Disponibilidade Mecânica — GATEC',
                    };

        const pageTitle = document.getElementById('pageTitle');
        if (pageTitle) pageTitle.textContent = labels[category] || category;

        const tableTitle = document.getElementById('tableTitle');
        if (tableTitle) tableTitle.textContent = 'Detalhamento da Frota';

        const clearBtn = document.getElementById('btnClearEquip');
        if (clearBtn) clearBtn.style.display = 'none';

        // Renderizar
        if (category === 'CONFIG_TURNOS') {
            this.visualizer.renderConfigTurnos();
        } else if (category === 'CONFIG_ANALYTICS') {
            this.visualizer.renderConfigAnalytics();
        } else {
            this.applyFilters();
        }
    }

    setupNavExpanders() {
        document.querySelectorAll('.nav-expander').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const parent = btn.closest('.nav-item-group');
                if (!parent) return;
                const sub    = parent.querySelector('.nav-subitems');
                const isOpen = parent.classList.contains('expanded');
                parent.classList.toggle('expanded', !isOpen);
                if (sub) sub.style.display = isOpen ? 'none' : 'flex';
                const icon = btn.querySelector('i');
                if (icon) icon.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(90deg)';
            });
        });

        document.querySelectorAll('.nav-subitem').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                document.querySelectorAll('.nav-subitem').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.changeCategory(btn.dataset.category);
            });
        });
    }

    setupEventListeners() {
        const fileInput = document.getElementById('fileInput');
        if (fileInput) {
            fileInput.addEventListener('change', (e) => {
                if (e.target.files[0]) this.handleUpload(e.target.files[0]);
            });
        }

        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                if (e.target.closest('.nav-expander')) return;
                this.changeCategory(e.currentTarget.dataset.category);
            });
        });

        const btnTheme = document.getElementById('btnTheme');
        if (btnTheme) btnTheme.addEventListener('click', () => this.toggleTheme());

        const gatecInput = document.getElementById('gatecFileInput');
        if (gatecInput) {
            gatecInput.addEventListener('change', (e) => {
                if (e.target.files[0]) this.handleGatecUpload(e.target.files[0]);
                e.target.value = '';
            });
        }

        document.querySelectorAll('.date-filter-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.date-filter-btn').forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');
                this._dateRange = e.currentTarget.dataset.range;

                const panel = document.getElementById('customDatePanel');
                if (panel) panel.classList.toggle('custom-date-panel--hidden', this._dateRange !== 'custom');

                if (this._dateRange !== 'custom') this.applyFilters();
            });
        });

        this._setupCustomDatePicker();
    }

    _setupCustomDatePicker() {
        const panel = document.getElementById('customDatePanel');
        if (!panel) return;

        const inputStart = document.getElementById('customDateStart');
        const inputEnd   = document.getElementById('customDateEnd');
        const btnApply   = document.getElementById('customDateApply');
        const btnCancel  = document.getElementById('customDateCancel');

        if (this._dataMinDate && inputStart) {
            inputStart.value = this._dataMinDate.toISOString().split('T')[0];
        }
        if (this._dataMaxDate && inputEnd) {
            inputEnd.value = this._dataMaxDate.toISOString().split('T')[0];
        }

        if (btnApply) {
            btnApply.addEventListener('click', () => {
                const startVal = inputStart ? inputStart.value : '';
                const endVal   = inputEnd   ? inputEnd.value   : '';

                if (!startVal || !endVal) {
                    this.showToast('Preencha as duas datas', 'warning', 'Data inválida');
                    return;
                }

                const s = new Date(startVal + 'T00:00:00');
                const e = new Date(endVal   + 'T23:59:59');

                if (s > e) {
                    this.showToast('Data inicial deve ser anterior à data final', 'warning', 'Data inválida');
                    return;
                }

                this._customStart = s;
                this._customEnd   = e;
                this.applyFilters();
                this.showToast(`${Utils.formatDate(s)} – ${Utils.formatDate(e)}`, 'success', 'Período personalizado');
            });
        }

        if (btnCancel) {
            btnCancel.addEventListener('click', () => {
                panel.classList.add('custom-date-panel--hidden');
                document.querySelectorAll('.date-filter-btn').forEach(b => b.classList.remove('active'));
                const allBtn = document.querySelector('.date-filter-btn[data-range="all"]');
                if (allBtn) allBtn.classList.add('active');
                this._dateRange   = 'all';
                this._customStart = null;
                this._customEnd   = null;
                this.applyFilters();
            });
        }
    }

    async handleUpload(file) {
        const loading = document.getElementById('loadingOverlay');
        if (loading) loading.classList.remove('hidden');
        try {
            const data = await this.processor.processFile(file);
            if (data && data.length > 0) {
                await this.processLoadedData(data);
                this.showToast(`Arquivo carregado: ${data.length} registros`, 'success', 'Upload realizado');
            } else {
                alert('Nenhum dado encontrado no arquivo.');
            }
        } catch (err) {
            console.error('Erro no upload:', err);
            this.showToast('Erro ao processar arquivo: ' + err.message, 'error', 'Falha no upload');
        } finally {
            if (loading) loading.classList.add('hidden');
            const fileInput = document.getElementById('fileInput');
            if (fileInput) fileInput.value = '';
        }
    }

    async handleGatecUpload(file) {
        try {
            this.showToast('Processando planilha GATEC...', 'info', 'GATEC');
            const data = await this.processor.parseGatecFile(file);
            if (data && data.length > 0) {
                this._gatecData = { acm: data, acmd1: [], acmd7: [] };
                this.showToast(`GATEC carregado: ${data.length} equipamentos`, 'success', 'GATEC');
                if (this.currentCategory === 'GATEC') this.applyFilters();
            } else {
                this.showToast('Nenhum dado encontrado no arquivo GATEC', 'warning', 'GATEC');
            }
        } catch (err) {
            console.error('Erro GATEC:', err);
            this.showToast('Erro ao processar GATEC: ' + err.message, 'error', 'GATEC');
        }
    }

    async loadGatecFromUrl() {
        // 3 planilhas separadas — endpoint /gviz/tq sem CORS, sem proxy
        const sheets = [
            { key: 'acm',   url: this.GATEC_URL },
            { key: 'acmd1', url: this.GATEC_URL_D1 },
            { key: 'acmd7', url: this.GATEC_URL_D7 }
        ];

        const fetchCsv = async (url) => {
            try {
                const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                const t = await r.text();
                if (!t || t.trim().startsWith('<!') || t.length < 10) return null;
                return t;
            } catch (e) {
                console.warn(`⚠️ GATEC fetch falhou:`, e.message);
                return null;
            }
        };

        const result = { acm: [], acmd1: [], acmd7: [] };
        let anyLoaded = false;

        for (const sheet of sheets) {
            const csvText = await fetchCsv(sheet.url);
            if (!csvText) continue;
            const data = this.processor.parseGatecCsv(csvText);
            if (data && data.length > 0) {
                result[sheet.key] = data;
                anyLoaded = true;
                console.log(`✅ GATEC ${sheet.key}: ${data.length} equipamentos`);
            } else {
                console.warn(`⚠️ GATEC ${sheet.key}: 0 registros parseados`);
            }
        }

        if (anyLoaded) {
            this._gatecData = result;
            const n = result.acm.length, nD1 = result.acmd1.length, nD7 = result.acmd7.length;
            this.showToast(`GATEC: ${n} equip. | D-1: ${nD1} | D-7: ${nD7}`, nD1 && nD7 ? 'success' : 'warning', 'GATEC');
            if (this.currentCategory === 'GATEC') this.applyFilters();
        } else {
            console.warn('⚠️ GATEC: falha no carregamento automático. Use upload manual.');
        }
    }

    _onTurnoAtivoChanged(idx, turnoData) {
        if (this.analyzer && this.analyzer.rawData && this.analyzer.rawData.length > 0) {
            this.applyFilters();
        }
    }

    _onFinancialConfigChanged() {
        try {
            const saved = JSON.parse(localStorage.getItem('agro_financial_config') || '{}');
            if (saved.CUSTO_HORA_MAQUINA)  Config.FINANCIAL.CUSTO_HORA_MAQUINA  = saved.CUSTO_HORA_MAQUINA;
            if (saved.CUSTO_HORA_OPERADOR)  Config.FINANCIAL.CUSTO_HORA_OPERADOR  = saved.CUSTO_HORA_OPERADOR;
            if (saved.CUSTO_HORA_OCIOSO)    Config.FINANCIAL.CUSTO_HORA_OCIOSO    = saved.CUSTO_HORA_OCIOSO;
            if (saved.PRECO_DIESEL)         Config.FINANCIAL.PRECO_DIESEL         = saved.PRECO_DIESEL;
            if (saved.CONSUMO_RALENTI_LH)   Config.FINANCIAL.CONSUMO_RALENTI_LH   = saved.CONSUMO_RALENTI_LH;
            if (saved.DIAS_ANO)             Config.FINANCIAL.DIAS_ANO             = saved.DIAS_ANO;
        } catch(e) {}
        try {
            const savedEq = JSON.parse(localStorage.getItem('agro_costs_por_equipe') || '{}');
            if (Config.COSTS_POR_EQUIPE) {
                for (const [cat, vals] of Object.entries(savedEq)) {
                    if (!Config.COSTS_POR_EQUIPE[cat]) Config.COSTS_POR_EQUIPE[cat] = {};
                    Object.assign(Config.COSTS_POR_EQUIPE[cat], vals);
                }
            }
        } catch(e) {}
        if (this.analyzer && this.analyzer.rawData && this.analyzer.rawData.length > 0) {
            this.showToast('Parâmetros atualizados.', 'success', 'Config. Analytics');
        }
    }

    _refreshTurnoRadios() {
        const sel = document.getElementById('turnoSelect');
        if (!sel) return;

        let turnos = [];
        try {
            const saved = localStorage.getItem('agroanalytics_turnos');
            turnos = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(Config.TURNOS_DEFAULT));
        } catch(e) {
            turnos = JSON.parse(JSON.stringify(Config.TURNOS_DEFAULT));
        }

        const tts = (t) => {
            if (!t) return 0;
            const p = String(t).split(':').map(Number);
            return (p[0]||0)*3600 + (p[1]||0)*60 + (p[2]||0);
        };

        // Determine default: prefer turno active key, fallback to turno with highest duration
        let defaultKey = 0;
        try {
            const ak = localStorage.getItem('agro_turno_ativo');
            if (ak) defaultKey = parseInt(ak);
        } catch(e) {}
        // If no active key set and _currentTurno is 0 on first load, use default
        // (0 = "Todos" = uses all turnos summed, which is also valid)

        let html = `<option value="0">${turnos.length > 1 ? 'Todos os turnos' : 'Padrão'}</option>`;
        turnos.forEach((t, idx) => {
            const hrsN  = (tts(t.hrsAtividade) / 3600).toFixed(0);
            const label = t.descricao || ('Turno ' + (idx + 1));
            const val   = t.turno || (idx + 1);
            const sel_  = this._currentTurno === val ? 'selected' : '';
            html += `<option value="${val}" ${sel_}>${label} — ${hrsN}h/dia</option>`;
        });

        sel.innerHTML = html;
        if (this._currentTurno > 0) sel.value = String(this._currentTurno);

        sel.onchange = (e) => {
            this._currentTurno = parseInt(e.target.value);
            this.applyFilters();
        };
    }

    toggleTheme() {
        document.body.classList.toggle('light-theme');
        const isLight  = document.body.classList.contains('light-theme');
        const btnTheme = document.getElementById('btnTheme');
        if (btnTheme) {
            btnTheme.innerHTML = (isLight
                ? '<i class="fa-solid fa-sun"></i>'
                : '<i class="fa-solid fa-moon"></i>') + ' Alternar Tema';
        }
        localStorage.setItem(Config.APP.STORAGE_KEY, isLight ? 'light' : 'dark');
        if (this.analyzer && this.analyzer.rawData && this.analyzer.rawData.length > 0) {
            const r = this.analyzer.getResults();
            if (r && this.visualizer) this.visualizer.drawRaceChart(r.chartData);
        }
    }

    loadTheme() {
        if (localStorage.getItem(Config.APP.STORAGE_KEY) === 'light') {
            document.body.classList.add('light-theme');
            const btnTheme = document.getElementById('btnTheme');
            if (btnTheme) btnTheme.innerHTML = '<i class="fa-solid fa-sun"></i> Alternar Tema';
        }
    }

    showToast(message, type = 'info', title = null) {
        if (typeof window.ErrorHandlerInstance !== 'undefined' && window.ErrorHandlerInstance) {
            try {
                if      (type === 'success') window.ErrorHandlerInstance.showSuccess(message, title || 'Sucesso');
                else if (type === 'error')   window.ErrorHandlerInstance.showError(message, title || 'Erro');
                else if (type === 'warning') window.ErrorHandlerInstance.showWarning(message, title || 'Atenção');
                else                         window.ErrorHandlerInstance.showInfo(message, title || 'Informação');
            } catch (e) {}
        }
    }

    _checkDataFreshness() {
        if (!this._dataMaxDate) return;
        const today    = new Date();
        const todayNorm = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const maxNorm   = new Date(this._dataMaxDate.getFullYear(), this._dataMaxDate.getMonth(), this._dataMaxDate.getDate());
        const diffDays  = Math.round((todayNorm - maxNorm) / 86400000);

        if (diffDays > 0) {
            const dataFmt = Utils.formatDate(this._dataMaxDate);
            const msg = diffDays === 1
                ? `Último dado: ${dataFmt} (ontem). Filtro "Hoje" mostrará esse dia.`
                : `Último dado: ${dataFmt} (${diffDays} dias atrás). Filtros relativos usarão essa data como referência.`;
            setTimeout(() => {
                this.showToast(msg, 'warning', '📅 Dados históricos');
            }, 1500);
        }
    }
}

// Inicializa
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        window.app = new AgroAnalyticsApp();
        window.app.init();
    }, 100);
});