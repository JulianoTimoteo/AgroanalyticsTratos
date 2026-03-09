/* ==========================================================================
   ANALISADOR DE DADOS - v4.3
   CORREÇÕES:
   - Filtro de data ativo em TODAS as abas (incluindo SCORE, OEE e FINANCEIRO)
   - Filtro de equipe (grupo) respeitado em:
       • VISÃO GLOBAL (ALL) — só Fertirrigação, Herbicida, Tratos, Preparo, Linha Amarela, Apoio
       • SCORE, OEE, FINANCEIRO, MOTOR, SEM_APONTAMENTO, OFICINA
   - Conformidade (% apontamento) consistente com aba "Sem Apontamento"
   - Cálculos financeiros usam:
       • Config. Analytics Global (custo hora máquina, operador, motor ocioso)
       • OU custos por equipe de Config. Analytics 4.0, quando existir
   - “Hoje”/Semana/Mês já vêm filtrados via app._computeFilter()
   - Lógica de turno: DataAnalyzer só aplica o que recebe de app (não decide sobre turno)
   ========================================================================== */

class DataAnalyzer {
    constructor() {
        this.rawData              = [];
        this._results             = null;
        this._currentCat          = 'ALL';
        this._dateFilter          = null;
        this._turnoFilter         = null;
        this._equipFilter         = null;
        this._globalEquipCatCache = null;
        this.periodoInfo          = { label: 'Todo o período', dias: 0, inicio: null, fim: null };
        this.turnoRules           = TurnoRulesInstance;

        // Filtro de equipe (grupo) por aba: controlado pelo visualizer/app
        this._filtroGrupoAtual = null;
    }

    // ----------------------- SETUP DE FILTROS -------------------------------

    setDateFilter(f) {
        this._dateFilter = f;
        this._results    = null;
    }

    setTurnoFilter(t) {
        this._turnoFilter = t;
        this._results     = null;
    }

    setEquipeFilter(grupo) {
        // grupo: string ou 'Todos'
        this._filtroGrupoAtual = grupo && grupo !== 'Todos' ? grupo : null;
        this._results = null;
    }

    // -------------------- APLICAÇÃO DE DATA E TURNO -------------------------

    _applyDate(data) {
        if (!this._dateFilter) return data;
        const { start, end } = this._dateFilter;
        const yS = start.getFullYear(), mS = start.getMonth(), dS = start.getDate();
        const yE = end.getFullYear(),   mE = end.getMonth(),   dE = end.getDate();
        const startN = yS * 10000 + mS * 100 + dS;
        const endN   = yE * 10000 + mE * 100 + dE;
        return data.filter(d => {
            if (!d.data) return false;
            const n = d.data.getFullYear() * 10000 + d.data.getMonth() * 100 + d.data.getDate();
            return n >= startN && n <= endN;
        });
    }

    _applyTurno(data) {
        if (!this._turnoFilter || this._turnoFilter.length === 0) return data;
        return data.filter(d => {
            if (d.codTurno === null || d.codTurno === undefined || d.codTurno === 0) return true;
            return this._turnoFilter.includes(d.codTurno);
        });
    }

    // ----------------------- CATEGORIAS / EQUIPES ---------------------------

    _buildGlobalEquipCatCache() {
        if (this._globalEquipCatCache) return this._globalEquipCatCache;
        const cache = new Map();
        this.rawData
            .filter(d => d.grupoEquipamento &&
                         d.grupoEquipamento.toUpperCase() === 'FRENTE TPL' &&
                         d.categoriaTPL)
            .forEach(d => {
                if (!cache.has(d.equipamentoId)) cache.set(d.equipamentoId, new Set());
                cache.get(d.equipamentoId).add(d.categoriaTPL);
            });
        this._globalEquipCatCache = cache;
        return cache;
    }

    /**
     * Filtro por categoria (aba selecionada).
     * ATENÇÃO: app.js já aplicou filtro de data + turno ANTES de vir pra cá.
     */
    _filterByCategory(data, category) {
        if (category === 'ALL') return data;

        if (category === 'OFICINA') {
            return data.filter(d =>
                (d.grupoEquipamento && d.grupoEquipamento.toUpperCase() === 'OFICINA') ||
                d.isManutOficina === true
            );
        }

        if (category === 'SEM_APONTAMENTO') {
            return data.filter(d => d.isSemApontamento === true);
        }

        // Motor, Score, OEE, Financeiro recebem filtro de data externamente,
        // aqui mantemos todos os registros filtrados naquele período.
        if (['MOTOR', 'SCORE', 'OEE', 'FINANCEIRO'].includes(category)) {
            return data;
        }

        const groups    = (Config.CATEGORY_MAPPING_GRUPO[category] || []).map(g => g.toUpperCase().trim());
        const cache     = this._buildGlobalEquipCatCache();
        const tplEquips = new Set();
        for (const [id, cats] of cache.entries()) {
            if (cats.has(category)) tplEquips.add(id);
        }

        return data.filter(d => {
            if (!d.grupoEquipamento) return false;
            const g = d.grupoEquipamento.toUpperCase().trim();
            if (groups.includes(g)) return true;
            if (g === 'FRENTE TPL' && tplEquips.has(d.equipamentoId)) return true;
            return false;
        });
    }

    /**
     * Filtro de equipe na aba (grupo selecionado) — por nome de grupoEquipamento.
     */
    _applyEquipeFilter(data) {
        if (!this._filtroGrupoAtual) return data;
        const alvo = this._filtroGrupoAtual.toUpperCase().trim();
        return data.filter(d => {
            const g = (d.grupoEquipamento || '').toUpperCase().trim();
            return g.includes(alvo) || alvo.includes(g);
        });
    }

    _filterByOp(data, descOperacao) {
        if (descOperacao === 'TODAS') return data;
        const equipsComOp = new Set(
            data.filter(d => d.grupoOperacao === 'PRODUTIVAS' && d.descOperacao === descOperacao)
                .map(d => d.equipamentoId)
        );
        return data.filter(d => equipsComOp.has(d.equipamentoId));
    }

    // ----------------------- ENTRADA PRINCIPAL DA ABA ----------------------

    /**
     * Chamado pelo app para recalcular tudo quando:
     * - muda categoria (aba);
     * - muda data / turno;
     * - muda filtro de operação (barra);
     * - muda filtro de equipe (barra).
     */
    filterByCategory(category, filtroGrupo = null) {
        this._currentCat        = category;
        this._equipFilter       = null;
        this._globalEquipCatCache = null;
        this._filtroGrupoAtual  = filtroGrupo && filtroGrupo !== 'Todos' ? filtroGrupo : null;

        // 1) Aplicar data e turno na base bruta
        const dated  = this._applyTurno(this._applyDate(this.rawData));

        // 2) Filtrar por categoria (aba)
        let dataCat = this._filterByCategory(dated, category);

        // 3) Filtrar por equipe (grupo) se houver
        dataCat = this._applyEquipeFilter(dataCat);

        // 4) Calcular período
        this._calcPeriodoInfo(dataCat);

        // 5) KPIs padrão (para tabela/equipamentos)
        const kpis       = this._calcKpis(dataCat);
        const operations = this._getProductiveOps(dataCat);
        const tableData  = this._buildTableData(dataCat, this._dateFilter, this._turnoFilter);
        const chartData  = this._buildChartData(dataCat);

        // 6) Especiais de cada aba
        const semApontData   = category === 'SEM_APONTAMENTO' ? this._buildSemApontamento(dataCat)            : null;
        const motorData      = category === 'MOTOR'           ? this._buildMotorAnalysis(dataCat)              : null;
        const oficinaData    = category === 'OFICINA'         ? this._buildOficinaAnalysis(dataCat)            : null;
        const scoreData      = category === 'SCORE'           ? this._buildScoreData(tableData, dataCat)       : null;
        const oeeData        = category === 'OEE'             ? this._buildOeeData(tableData, dataCat)         : null;
        const financeiroData = category === 'FINANCEIRO'      ? this._buildFinanceiroData(tableData, dataCat)  : null;

        this._results = {
            kpis, operations, tableData, chartData, data: dataCat,
            semApontData, motorData, oficinaData, scoreData, oeeData, financeiroData
        };
        // Guarda os dados originais da aba (sem filtro de operação) para reuso
        this._dataCatFull = dataCat;

        return this._results;
    }

    getResults() { return this._results; }

    filterByOperation(descOperacao) {
        if (!this._results) return this._results;
        this._equipFilter = null;
        // Sempre filtra a partir dos dados ORIGINAIS da aba, nunca de um filtro anterior
        const base      = this._dataCatFull || this._results.data;
        const filtered  = this._filterByOp(base, descOperacao);
        const kpis      = this._calcKpis(filtered);
        const tableData = this._buildTableData(filtered, this._dateFilter, this._turnoFilter);
        const chartData = this._buildChartData(filtered);
        // Mantém operations sempre baseada nos dados originais (não filtrar a lista de ops)
        this._results = {
            ...this._results,
            kpis, tableData, chartData,
            data: filtered
            // operations permanece inalterado — lista de ops do período completo da aba
        };
        return this._results;
    }

    filterByEquip(equipId) {
        if (!this._results) return null;
        this._equipFilter = equipId;
        const data = equipId
            ? this._results.data.filter(d => d.equipamentoId === equipId)
            : this._results.data;
        return this._buildTableData(data, this._dateFilter, this._turnoFilter);
    }

    clearEquipFilter() { this._equipFilter = null; }

    resetCache() {
        this._globalEquipCatCache = null;
        this._results             = null;
        this._turnoFilter         = null;
        this._filtroGrupoAtual    = null;
        this._dataCatFull         = null;
    }

    // ------------------------- PERÍODO / KPIs BÁSICOS -----------------------

    _calcPeriodoInfo(data) {
        const diasSet = new Set();
        let minTs = Infinity, maxTs = -Infinity;
        data.forEach(d => {
            if (!d.data) return;
            const ts = d.data.getTime();
            if (ts < minTs) minTs = ts;
            if (ts > maxTs) maxTs = ts;
            diasSet.add(`${d.data.getFullYear()}-${d.data.getMonth()}-${d.data.getDate()}`);
        });
        const dias = diasSet.size;
        this.periodoInfo = {
            dias,
            inicio: minTs < Infinity ? new Date(minTs) : null,
            fim:    maxTs > -Infinity ? new Date(maxTs) : null,
            label:  dias === 0 ? 'Sem dados' : dias === 1 ? '1 dia' : `${dias} dias`
        };
    }

    _calcKpis(data) {
        const k = { produtivas: 0, improdutivas: 0, manutencao: 0, preventiva: 0, climaticas: 0, total: 0 };
        data.forEach(d => {
            const h = d.horasOperacionais || 0;
            k.total += h;
            if      (d.grupoOperacao === 'PRODUTIVAS')   k.produtivas   += h;
            else if (d.grupoOperacao === 'IMPRODUTIVAS') k.improdutivas += h;
            else if (d.grupoOperacao === 'MANUTENCAO')   k.manutencao   += h;
            else if (d.grupoOperacao === 'PREVENTIVA')   k.preventiva   += h;
            else if (d.grupoOperacao === 'CLIMATICO')    k.climaticas   += h;
        });
        return k;
    }

    _getProductiveOps(data) {
        const map = new Map();
        data.filter(d => d.grupoOperacao === 'PRODUTIVAS').forEach(d => {
            if (!map.has(d.descOperacao)) map.set(d.descOperacao, d.codOperacao);
        });
        return [...map.entries()]
            .map(([descricao, codigo]) => ({ descricao, codigo }))
            .sort((a, b) => a.descricao.localeCompare(b.descricao));
    }

    // --------------------- TABELA POR EQUIPAMENTO ---------------------------

    _buildTableData(data, dateFilter, turnoFilter) {
        const map                     = new Map();
        const registrosPorEquipamento = new Map();

        data.forEach(d => {
            if (!registrosPorEquipamento.has(d.equipamentoId))
                registrosPorEquipamento.set(d.equipamentoId, []);
            registrosPorEquipamento.get(d.equipamentoId).push(d);
        });

        let dataInicio = null, dataFim = null;
        if (dateFilter) {
            dataInicio = dateFilter.start;
            dataFim    = dateFilter.end;
        } else if (this.periodoInfo.inicio && this.periodoInfo.fim) {
            dataInicio = this.periodoInfo.inicio;
            dataFim    = this.periodoInfo.fim;
        }

        const turnosConfig = this._getTurnosConfig();
        let hrsDisponiveisPorDia = 0;
        let turnoInfo            = '';
        let turnoSelecionado     = 0;

        if (turnosConfig && turnosConfig.length > 0) {
            if (turnoFilter && turnoFilter.length === 1) {
                turnoSelecionado = turnoFilter[0];
                const tc = turnosConfig.find(t => t.turno === turnoSelecionado);
                if (tc && tc._totalDisponivel > 0) {
                    hrsDisponiveisPorDia = tc._totalDisponivel;
                    turnoInfo = `${hrsDisponiveisPorDia.toFixed(1)}h (${tc.descricao})`;
                }
            } else {
                hrsDisponiveisPorDia = turnosConfig.reduce((s, tc) => s + (tc._totalDisponivel || 0), 0);
                turnoInfo = `${hrsDisponiveisPorDia.toFixed(1)}h (${turnosConfig.length} turnos)`;
            }
        }
        if (hrsDisponiveisPorDia <= 0) {
            hrsDisponiveisPorDia = 4.3;
            turnoInfo = '4.3h (padrão)';
        }

        data.forEach(d => {
            if (!map.has(d.equipamentoId)) {
                map.set(d.equipamentoId, {
                    id: d.equipamentoId, desc: d.equipamentoDesc, grupo: d.grupoEquipamento,
                    totalHrs: 0, horasProdutivas: 0, horasImprod: 0, horasManut: 0,
                    horasClim: 0, horasPrev: 0, horasInd: 0,
                    hrsMotor: 0, hrsImpl: 0, hrsSemAp: 0
                });
            }
            const eq = map.get(d.equipamentoId);
            const h  = d.horasOperacionais || 0;
            eq.totalHrs += h;
            if      (d.grupoOperacao === 'PRODUTIVAS')   eq.horasProdutivas += h;
            else if (d.grupoOperacao === 'IMPRODUTIVAS') eq.horasImprod     += h;
            else if (d.grupoOperacao === 'MANUTENCAO')   eq.horasManut      += h;
            else if (d.grupoOperacao === 'CLIMATICO')    eq.horasClim       += h;
            else if (d.grupoOperacao === 'PREVENTIVA')   eq.horasPrev       += h;
            else                                         eq.horasInd        += h;
            eq.hrsMotor += d.hrsMotor    || 0;
            eq.hrsImpl  += d.hrsImplLig  || 0;
            if (d.isSemApontamento) eq.hrsSemAp += h;
        });

        map.forEach((eq, id) => {
            let diasTrabalhados = 0, diasNaoTrabalhados = 0;
            if (dataInicio && dataFim) {
                const res = this.turnoRules.calcularDiasTrabalhados(
                    id, registrosPorEquipamento.get(id) || [], dataInicio, dataFim
                );
                diasTrabalhados    = res.diasTrabalhados;
                diasNaoTrabalhados = res.diasNaoTrabalhados;
            } else {
                const diasComRegistro = new Set(
                    (registrosPorEquipamento.get(id) || [])
                        .filter(r => r.data)
                        .map(r => r.data.toISOString().split('T')[0])
                );
                diasTrabalhados = diasComRegistro.size;
            }

            const efOperacional = eq.totalHrs > 0 ? (eq.horasProdutivas / eq.totalHrs) * 100 : 0;
            const metaHoras     = diasTrabalhados * hrsDisponiveisPorDia;
            const efCalendario  = metaHoras > 0 ? (eq.horasProdutivas / metaHoras) * 100 : 0;

            const disponib       = eq.totalHrs > 0
                ? ((eq.totalHrs - eq.horasManut - eq.horasPrev) / eq.totalHrs) * 100 : 100;

            const pctSemAp       = eq.totalHrs > 0 ? (eq.hrsSemAp / eq.totalHrs) * 100 : 0;

            // Motor Ocioso: se não há dados de hrsMotor, não penalizar
            let pctMotorOcioso = 0;
            if (eq.hrsMotor > 0) {
                const estimOcioso = Math.max(0, eq.hrsMotor - eq.totalHrs);
                pctMotorOcioso = (estimOcioso / eq.hrsMotor) * 100;
            }

            const conformidade   = 100 - pctSemAp;

            const w   = Config.SCORE_WEIGHTS;
            const iup = Math.max(0, Math.min(100,
                (Math.min(efOperacional, 100) * w.produtivas)      +
                (Math.min(efCalendario,  100) * w.eficienciaTurno) +
                (Math.min(disponib,      100) * w.disponibilidade) +
                (Math.min(conformidade,  100) * w.conformidade)    +
                (Math.min(pctSemAp,      100) * w.semApontamento)  +
                (Math.min(pctMotorOcioso,100) * w.motorOcioso)
            ));

            eq.diasTrabalhados      = diasTrabalhados;
            eq.diasNaoTrabalhados   = diasNaoTrabalhados;
            eq.diasPeriodo          = diasTrabalhados + diasNaoTrabalhados;
            eq.hrsDisponiveisPorDia = hrsDisponiveisPorDia;
            eq.metaHoras            = metaHoras;
            eq.efOperacional        = efOperacional;
            eq.efCalendario         = efCalendario;
            eq.disponibilidade      = disponib;
            eq.pctSemApontamento    = pctSemAp;
            eq.pctMotorOcioso       = pctMotorOcioso;
            eq.conformidade         = conformidade;
            eq.scoreIUP             = iup;
            eq.turnoInfo            = turnoInfo;
            eq.turnoSelecionado     = turnoSelecionado;
        });

        // IMPORTANTE: para VISÃO GLOBAL (ALL) você pediu considerar apenas
        // equipes específicas na visão dos cards superiores. O filtro de
        // equipe (grupo) será aplicado no visualizer, aqui já está filtrado
        // por categoria/aba.
        return [...map.values()].sort((a, b) => b.totalHrs - a.totalHrs);
    }

    _getTurnosConfig() {
        try {
            const saved  = localStorage.getItem('agroanalytics_turnos');
            const turnos = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(Config.TURNOS_DEFAULT));
            const tts = (t) => {
                if (!t) return 0;
                const p = String(t).split(':').map(Number);
                return (p[0] || 0) * 3600 + (p[1] || 0) * 60 + (p[2] || 0);
            };
            return turnos.map(t => {
                const duracaoHrs = tts(t.hrsAtividade) / 3600;
                const dispMec    = (t.dispMecanica || 0) / 100;
                const deducoes   = ['deslocamento','trocaTurno','checklist','abastLubri',
                                     'refeicao','mudancaArea','manobra','abastInsumo']
                    .reduce((s, k) => s + tts(t[k]) / 3600, 0);
                const totalDisponivel = Math.max(0, (duracaoHrs * dispMec) - deducoes);
                return { ...t, _duracaoHrs: duracaoHrs, _deducoes: deducoes, _totalDisponivel: totalDisponivel };
            });
        } catch (e) {
            console.warn('Erro ao carregar config de turnos:', e);
            return null;
        }
    }

    _buildChartData(data) {
        const map = new Map();
        data.forEach(d => {
            if (!map.has(d.equipamentoId)) {
                map.set(d.equipamentoId, {
                    id: d.equipamentoId, desc: d.equipamentoDesc, grupo: d.grupoEquipamento,
                    breakdown: { PRODUTIVAS:0, IMPRODUTIVAS:0, MANUTENCAO:0, CLIMATICO:0, PREVENTIVA:0, INDETERMINADO:0 }
                });
            }
            const eq = map.get(d.equipamentoId);
            const h  = d.horasOperacionais || 0;
            if (eq.breakdown[d.grupoOperacao] !== undefined) eq.breakdown[d.grupoOperacao] += h;
            else eq.breakdown.INDETERMINADO += h;
        });
        return [...map.values()].sort((a, b) => {
            const ta = Object.values(a.breakdown).reduce((s,v)=>s+v,0);
            const tb = Object.values(b.breakdown).reduce((s,v)=>s+v,0);
            return tb - ta;
        });
    }

    // -------------------- SCORE OPERACIONAL (IUP) ---------------------------

    _buildScoreData(tableData, rawFiltrado) {
        const sorted     = [...tableData].sort((a, b) => b.scoreIUP - a.scoreIUP);
        const totalHrs   = tableData.reduce((s, e) => s + e.totalHrs, 0);
        const scoreFrota = totalHrs > 0
            ? tableData.reduce((s, e) => s + e.scoreIUP * e.totalHrs, 0) / totalHrs : 0;
        const nivel = Config.SCORE_LEVELS.find(l => scoreFrota >= l.min) || Config.SCORE_LEVELS[4];
        const distribuicao = Config.SCORE_LEVELS.map((l, idx) => ({
            ...l,
            count: tableData.filter(e => {
                const abaixo = Config.SCORE_LEVELS[idx - 1]?.min ?? 101;
                return e.scoreIUP >= l.min && e.scoreIUP < abaixo;
            }).length
        }));
        return {
            scoreFrota: Math.round(scoreFrota * 10) / 10,
            nivel, distribuicao,
            top10Melhores: sorted.slice(0, 10),
            top10Piores:   [...sorted].reverse().slice(0, 10),
            todos: sorted
        };
    }

    // -------------------------- OEE DE FROTA --------------------------------

    _buildOeeData(tableData, rawFiltrado) {
        const calcOee = (eq) => {
            const disponib  = eq.disponibilidade / 100;
            const perf      = eq.totalHrs > 0 ? eq.horasProdutivas / eq.totalHrs : 0;
            const qualidade = 1;
            const oee       = disponib * perf * qualidade * 100;
            return { disponib: disponib * 100, perf: perf * 100, qualidade: 100, oee };
        };
        const equips   = tableData.map(eq => ({ ...eq, ...calcOee(eq) })).sort((a, b) => b.oee - a.oee);
        const totalHrs = tableData.reduce((s, e) => s + e.totalHrs, 0);
        const oeeFrep  = totalHrs > 0
            ? equips.reduce((s, e) => s + e.oee * e.totalHrs, 0) / totalHrs : 0;
        const grupoMap = new Map();
        equips.forEach(eq => {
            if (!grupoMap.has(eq.grupo)) grupoMap.set(eq.grupo, { grupo: eq.grupo, oees: [], hrsTotal: 0 });
            const g = grupoMap.get(eq.grupo);
            g.oees.push(eq.oee * eq.totalHrs);
            g.hrsTotal += eq.totalHrs;
        });
        const porGrupo = [...grupoMap.values()]
            .map(g => ({ grupo: g.grupo, oee: g.hrsTotal > 0 ? g.oees.reduce((a,b)=>a+b,0)/g.hrsTotal : 0 }))
            .sort((a, b) => b.oee - a.oee);

        return { oeeFrep: Math.round(oeeFrep * 10) / 10, equips: equips.slice(0, 30), porGrupo };
    }

    // ------------------------ ANÁLISE FINANCEIRA ----------------------------

    _buildFinanceiroData(tableData, rawFiltrado) {
        const fin = Config.FINANCIAL;

        const getCat = (eq) => {
            const g = (eq.grupo || '').toUpperCase().trim();
            for (const [cat, grupos] of Object.entries(Config.CATEGORY_MAPPING_GRUPO || {})) {
                if (grupos.map(x => x.toUpperCase().trim()).some(x => g.includes(x) || x.includes(g.split(' ')[0]))) return cat;
            }
            return 'DEFAULT';
        };

        const getCustos = (cat) => {
            if (Config.getCustoEquipe) return Config.getCustoEquipe(cat);
            const base = Config.COSTS_POR_EQUIPE?.[cat] || Config.COSTS_POR_EQUIPE?.DEFAULT || {};
            const custoMaquina  = base.custoMaquina  ?? fin.CUSTO_HORA_MAQUINA;
            const custoOperador = base.custoOperador ?? fin.CUSTO_HORA_OPERADOR;
            const consumoRal    = base.consumoParadoLigado ?? fin.CONSUMO_PARADO_LIGADO_LH;
            const custoOcioso   = consumoRal * (fin.PRECO_DIESEL || 6.5);
            return { custoMaquina, custoOperador, custoOcioso, consumoRal };
        };

        let custoImprod = 0, custoMotorOcioso = 0, custoSemAp = 0;

        const custoPorGrupo = {};
        tableData.forEach(eq => {
            const cat   = getCat(eq);
            const c     = getCustos(cat);
            const hCat  = (c.custoMaquina || fin.CUSTO_HORA_MAQUINA) +
                          (c.custoOperador || fin.CUSTO_HORA_OPERADOR);

            const eqImprod  = (eq.horasImprod || 0) * hCat;
            const hrsOciosoEst = eq.hrsMotor > 0
                ? Math.min(eq.horasImprod || 0, eq.hrsMotor)
                : (eq.horasImprod || 0);
            const eqMotor   = hrsOciosoEst * (c.custoOcioso || fin.CUSTO_HORA_OCIOSO);
            const eqSemAp   = (eq.hrsSemAp || 0) * (c.custoOperador || fin.CUSTO_HORA_OPERADOR);

            custoImprod      += eqImprod;
            custoMotorOcioso += eqMotor;
            custoSemAp       += eqSemAp;

            const grpKey = eq.grupo || 'Sem Grupo';
            if (!custoPorGrupo[grpKey]) custoPorGrupo[grpKey] = {
                grupo: grpKey, custoImprod:0, custoMotor:0, custoSemAp:0, hrsImprod:0, equips:0
            };
            custoPorGrupo[grpKey].custoImprod += eqImprod;
            custoPorGrupo[grpKey].custoMotor  += eqMotor;
            custoPorGrupo[grpKey].custoSemAp  += eqSemAp;
            custoPorGrupo[grpKey].hrsImprod   += (eq.horasImprod || 0);
            custoPorGrupo[grpKey].equips++;
        });

        const custoPorGrupoArr = Object.values(custoPorGrupo)
            .map(g => ({ ...g, custoTotal: g.custoImprod + g.custoMotor + g.custoSemAp }))
            .sort((a,b) => b.custoTotal - a.custoTotal);

        // Custo por dia — inclui todos os registros (improd, motor, semAp)
        const custoPorDia = {};
        if (rawFiltrado && rawFiltrado.length > 0) {
            rawFiltrado.forEach(r => {
                if (!r.data) return;
                const dStr = r.data.getFullYear() + '-' +
                    String(r.data.getMonth()+1).padStart(2,'0') + '-' +
                    String(r.data.getDate()).padStart(2,'0');
                if (!custoPorDia[dStr]) custoPorDia[dStr] = { data: dStr, custoImprod:0, custoMotor:0, custoSemAp:0 };
                const rCat   = getCat({ grupo: r.grupoEquipamento || '' });
                const rCusto = getCustos(rCat);
                const hCat   = (rCusto.custoMaquina || fin.CUSTO_HORA_MAQUINA) +
                               (rCusto.custoOperador || fin.CUSTO_HORA_OPERADOR);
                const g = (r.grupoOperacao||'').toUpperCase();
                const isImprod = g === 'IMPRODUTIVAS';
                const isSemAp  = r.isSemApontamento === true;
                const hrsR = r.horasOperacionais || 0;
                if (isImprod) {
                    custoPorDia[dStr].custoImprod += hrsR * hCat;
                    // Motor ocioso estimado dentro das improdutivas
                    if ((r.hrsMotor||0) > 0) {
                        custoPorDia[dStr].custoMotor += Math.min(hrsR, r.hrsMotor) * (rCusto.custoOcioso || fin.CUSTO_HORA_OCIOSO);
                    }
                }
                if (isSemAp)  custoPorDia[dStr].custoSemAp += hrsR * (rCusto.custoOperador || fin.CUSTO_HORA_OPERADOR);
            });
        }
        const custoPorDiaArr = Object.values(custoPorDia)
            .map(d2 => ({
                ...d2,
                custoTotal: d2.custoImprod + d2.custoMotor + d2.custoSemAp,
                dataFmt: d2.data ? Utils.formatDate(new Date(d2.data + 'T12:00:00')) : d2.data
            }))
            .sort((a,b) => a.data.localeCompare(b.data));

        const custoTotal    = custoImprod + custoMotorOcioso + custoSemAp;
        const diasPeriodo   = this.periodoInfo.dias || 1;
        const projecaoAnual = diasPeriodo > 0 ? (custoTotal / diasPeriodo) * (fin.DIAS_ANO || 365) : 0;
        const custoPorDiaMedia = diasPeriodo > 0 ? custoTotal / diasPeriodo : 0;

        const hrsImprodTotal = tableData.reduce((s, eq) => s + (eq.horasImprod || 0), 0);
        const diasAno        = fin.DIAS_ANO || 365;
        const fatorAnual     = diasAno / diasPeriodo;
        const custoGlobal    = Config.getCustoEquipe ? Config.getCustoEquipe('ALL') : null;
        const custoHrTotal   = custoGlobal
            ? (custoGlobal.custoMaquina || fin.CUSTO_HORA_MAQUINA) +
              (custoGlobal.custoOperador || fin.CUSTO_HORA_OPERADOR)
            : (fin.CUSTO_HORA_MAQUINA + fin.CUSTO_HORA_OPERADOR);

        const sim5  = hrsImprodTotal * 0.05 * custoHrTotal * fatorAnual;
        const sim10 = hrsImprodTotal * 0.10 * custoHrTotal * fatorAnual;
        const sim20 = hrsImprodTotal * 0.20 * custoHrTotal * fatorAnual;

        // Sem slice aqui — feito no visualizer DEPOIS do filtro por equipe
        const topCustosos = tableData
            .map(eq => {
                const cat   = getCat(eq);
                const c     = getCustos(cat);
                const hCat  = (c.custoMaquina || fin.CUSTO_HORA_MAQUINA) +
                              (c.custoOperador || fin.CUSTO_HORA_OPERADOR);
                return { ...eq,
                    custoEstimado: ((eq.horasImprod || 0) + (eq.hrsSemAp || 0)) * hCat,
                    custoHrUsado: hCat
                };
            })
            .sort((a, b) => b.custoEstimado - a.custoEstimado);

        return {
            custoImprod, custoMotorOcioso, custoSemAp, custoTotal, projecaoAnual,
            hrsImprodTotal, diasPeriodo, custoPorDiaMedia,
            custoHrMaquina:  fin.CUSTO_HORA_MAQUINA,
            custoHrOperador: fin.CUSTO_HORA_OPERADOR,
            custoHrOcioso:   fin.CUSTO_HORA_OCIOSO,
            precoDiesel:     fin.PRECO_DIESEL,
            consumoParadoLigado:  fin.CONSUMO_PARADO_LIGADO_LH,
            custoHrTotal,
            diasAno,
            simulador: { sim5, sim10, sim20 },
            topCustosos,
            custoPorGrupo: custoPorGrupoArr,
            custoPorDia:   custoPorDiaArr
        };
    }

    // --------------------- SEM APONTAMENTO (ABA ESPECIAL) -------------------

    _buildSemApontamento(data) {
        const semAp    = data.filter(d => d.isSemApontamento === true);
        const equipMap = new Map();
        semAp.forEach(d => {
            if (!equipMap.has(d.equipamentoId)) {
                equipMap.set(d.equipamentoId, {
                    id: d.equipamentoId, desc: d.equipamentoDesc,
                    grupo: d.grupoEquipamento, totalHrs: 0, ocorrencias: 0
                });
            }
            const eq = equipMap.get(d.equipamentoId);
            eq.totalHrs += d.horasOperacionais || 0;
            eq.ocorrencias++;
        });

        const opMap = new Map();
        semAp
            .filter(d => d.operadorNome && !d.operadorNome.toLowerCase().includes('motorista generico'))
            .forEach(d => {
                const key = d.operadorCod;
                if (!opMap.has(key)) {
                    opMap.set(key, {
                        cod: d.operadorCod, nome: d.operadorNome,
                        totalHrs: 0, ocorrencias: 0, equipamentos: new Set(), grupos: new Set()
                    });
                }
                const op = opMap.get(key);
                op.totalHrs += d.horasOperacionais || 0;
                op.ocorrencias++;
                op.equipamentos.add(d.equipamentoId);
                op.grupos.add(d.grupoEquipamento);
            });

        const grupoMap = new Map();
        semAp.forEach(d => {
            if (!grupoMap.has(d.grupoEquipamento))
                grupoMap.set(d.grupoEquipamento, { grupo: d.grupoEquipamento, totalHrs: 0, ocorrencias: 0 });
            const g = grupoMap.get(d.grupoEquipamento);
            g.totalHrs += d.horasOperacionais || 0;
            g.ocorrencias++;
        });

        return {
            totalHrs: semAp.reduce((s, d) => s + (d.horasOperacionais || 0), 0),
            totalReg: semAp.length,
            porEquip:    [...equipMap.values()].sort((a, b) => b.totalHrs - a.totalHrs),
            porOperador: [...opMap.values()]
                .map(o => ({ ...o, equipamentos: o.equipamentos.size, grupos: [...o.grupos].join(', ') }))
                .sort((a, b) => b.totalHrs - a.totalHrs),
            porGrupo: [...grupoMap.values()].sort((a, b) => b.totalHrs - a.totalHrs)
        };
    }

    // --------------------- ANÁLISE DE MOTOR LIGADO --------------------------

    _buildMotorAnalysis(data) {
        const equipMap = new Map();
        const opMap    = new Map();

        data.forEach(d => {
            const hrsM = d.hrsMotor || 0;
            if (hrsM === 0) return;

            if (!equipMap.has(d.equipamentoId)) {
                equipMap.set(d.equipamentoId, {
                    id: d.equipamentoId, desc: d.equipamentoDesc, grupo: d.grupoEquipamento,
                    hrsProdutivas: 0, hrsOcioso: 0, hrsImprodMovimento: 0, hrsMotor: 0,
                    hrsManut: 0, hrsClim: 0, hrsPrev: 0
                });
            }
            const eq = equipMap.get(d.equipamentoId);
            eq.hrsMotor += hrsM;

            const g   = d.grupoOperacao || 'INDETERMINADO';
            const vel = d.velocidadeMedia;
            const estaParado = vel === null ? true : vel === 0;

            if      (g === 'PRODUTIVAS')   eq.hrsProdutivas += hrsM;
            else if (g === 'IMPRODUTIVAS') {
                if (estaParado) eq.hrsOcioso          += hrsM;
                else            eq.hrsImprodMovimento += hrsM;
            }
            else if (g === 'MANUTENCAO')   eq.hrsManut      += hrsM;
            else if (g === 'PREVENTIVA')   eq.hrsPrev       += hrsM;
            else if (g === 'CLIMATICO')    eq.hrsClim       += hrsM;

            const nomeOp = d.operadorNome || '';
            if (nomeOp &&
                !nomeOp.toLowerCase().includes('motorista generico') &&
                !nomeOp.includes('—')) {
                if (!opMap.has(d.operadorCod)) {
                    opMap.set(d.operadorCod, {
                        cod: d.operadorCod, nome: nomeOp,
                        hrsProdutivas: 0, hrsOcioso: 0, hrsImprodMovimento: 0, hrsMotor: 0,
                        hrsManut: 0, hrsClim: 0, hrsPrev: 0
                    });
                }
                const op = opMap.get(d.operadorCod);
                op.hrsMotor += hrsM;
                if      (g === 'PRODUTIVAS')   op.hrsProdutivas += hrsM;
                else if (g === 'IMPRODUTIVAS') {
                    if (estaParado) op.hrsOcioso          += hrsM;
                    else            op.hrsImprodMovimento += hrsM;
                }
                else if (g === 'MANUTENCAO')   op.hrsManut  += hrsM;
                else if (g === 'PREVENTIVA')   op.hrsPrev   += hrsM;
                else if (g === 'CLIMATICO')    op.hrsClim   += hrsM;
            }
        });

        const calcPct = (e) => e.hrsMotor > 0 ? (e.hrsOcioso / e.hrsMotor) * 100 : 0;
        const equips     = [...equipMap.values()]
            .map(e => ({ ...e, pctMotorSemOp: calcPct(e) }))
            .sort((a, b) => b.hrsMotor - a.hrsMotor);
        const operadores = [...opMap.values()]
            .map(e => ({ ...e, pctMotorSemOp: calcPct(e) }))
            .sort((a, b) => b.hrsMotor - a.hrsMotor);

        const temVelocidade = data.some(d => d.velocidadeMedia !== null && d.velocidadeMedia !== undefined);
        return { equips, operadores, temVelocidade };
    }

    // ------------------------ OFICINA (ABA ESPECIAL) ------------------------

    _buildOficinaAnalysis(data) {
        const oficina  = data.filter(d =>
            (d.grupoEquipamento && d.grupoEquipamento.toUpperCase() === 'OFICINA') ||
            d.isManutOficina === true
        );
        const equipMap = new Map();
        const diasMap  = new Map();
        const grupoMap = new Map();
        oficina.forEach(d => {
            if (!equipMap.has(d.equipamentoId)) {
                equipMap.set(d.equipamentoId, {
                    id: d.equipamentoId, desc: d.equipamentoDesc, grupo: d.grupoEquipamento,
                    hrsOficina: 0, ocorrencias: 0, periodos: []
                });
                diasMap.set(d.equipamentoId, new Set());
            }
            const eq = equipMap.get(d.equipamentoId);
            eq.hrsOficina += d.horasOperacionais || 0;
            eq.ocorrencias++;
            if (d.data) diasMap.get(d.equipamentoId).add(Utils.formatDate(d.data));
            if (!grupoMap.has(d.grupoEquipamento))
                grupoMap.set(d.grupoEquipamento, { grupo: d.grupoEquipamento, hrsOficina: 0, qtdEquip: new Set() });
            const g = grupoMap.get(d.grupoEquipamento);
            g.hrsOficina += d.horasOperacionais || 0;
            g.qtdEquip.add(d.equipamentoId);
        });
        equipMap.forEach((eq, id) => {
            const dias    = diasMap.get(id);
            eq.diasParado = dias ? dias.size : 0;
            eq.periodos   = dias ? [...dias].sort() : [];
        });
        const totalHrs = oficina.reduce((s, d) => s + (d.horasOperacionais || 0), 0);
        const equips   = [...equipMap.values()].sort((a, b) => b.hrsOficina - a.hrsOficina);
        const grupos   = [...grupoMap.values()]
            .map(g => ({ ...g, qtdEquip: g.qtdEquip.size }))
            .sort((a, b) => b.hrsOficina - a.hrsOficina);
        return { totalHrs, equips, grupos };
    }

    debugGrupos() {
        const grupos = [...new Set(this.rawData.map(d => d.grupoEquipamento))].sort();
        console.table(grupos.map(g => ({
            grupo: g,
            count: this.rawData.filter(d => d.grupoEquipamento === g).length
        })));
    }
}