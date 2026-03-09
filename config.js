/* ==========================================================================
   CONFIGURAÇÕES GLOBAIS - v4.2
   CORREÇÕES:
   - COLHEITA_GRUPOS expandido com todas as variantes de COLHEDORA
   - hrsAtividade = DURAÇÃO do turno (ex: '08:00:00' = turno de 8h)
   - formatCurrency() sem abreviações (R$ 2.900.000,00 em vez de R$ 2,9M)
   ========================================================================== */

const Config = {
    APP: {
        NAME: "AgroAnalytics",
        VERSION: "4.2",
        STORAGE_KEY: "agroanalytics_theme"
    },

    COLORS: {
        STATUS: {
            'PRODUTIVAS':    '#40800C',
            'IMPRODUTIVAS':  '#F39C12',
            'CLIMATICO':     '#3498DB',
            'MANUTENCAO':    '#E74C3C',
            'PREVENTIVA':    '#8E44AD',
            'INDETERMINADO': '#64748b'
        },
        SCORE: {
            ELITE:  '#1a7a3e',
            HIGH:   '#40800C',
            OK:     '#F39C12',
            LOW:    '#E67E22',
            CRITIC: '#E74C3C'
        }
    },

    // ── Score Operacional (IUP) ─────────────────────────────────────────────
    // IUP = P×0.35 + E×0.20 + D×0.15 + C×0.15 − S×0.10 − M×0.05
    // P = Eficiência Operacional (Produtivas / Total registrado)
    // E = Eficiência de Turno (Produtivas / Meta do turno)
    // D = Disponibilidade (1 − Manutenção / Total)
    // C = Conformidade (100 − % Sem Apontamento)
    // S = % Sem Apontamento (penalidade)
    // M = % Motor Ocioso (penalidade)
    SCORE_WEIGHTS: {
        produtivas:           0.35,
        eficienciaTurno:      0.20,
        disponibilidade:      0.15,
        conformidade:         0.15,
        semApontamento:      -0.10,
        motorOcioso:         -0.05
    },
    SCORE_LEVELS: [
        { min: 90, label: 'Elite Operacional',  color: '#1a7a3e', icon: '🏆' },
        { min: 75, label: 'Alta Performance',   color: '#40800C', icon: '⭐' },
        { min: 60, label: 'Aceitável',          color: '#F39C12', icon: '✅' },
        { min: 40, label: 'Atenção',            color: '#E67E22', icon: '⚠️'  },
        { min:  0, label: 'Crítico',            color: '#E74C3C', icon: '🚨' }
    ],

    // ── Financeiro ──────────────────────────────────────────────────────────
    FINANCIAL: {
        CUSTO_HORA_MAQUINA:    250,   // R$/hora — custo médio máquina parada
        CUSTO_HORA_OPERADOR:    35,   // R$/hora — custo médio operador
        CUSTO_HORA_OCIOSO:      80,   // R$/hora — motor ocioso (combustível)
        PRECO_DIESEL:          6.50,  // R$/litro — preço do diesel
        CONSUMO_PARADO_LIGADO_LH:    5.0,   // L/hora — consumo médio em paradoLigado (motor ocioso)
        DIAS_ANO:              330    // dias úteis agrícolas/ano
    },

    // ── Custos por equipe (permite customização por categoria) ──────────────
    // Chaves: mesmas do CATEGORY_MAPPING_GRUPO. 'DEFAULT' é o fallback.
    // Custo Motor Ocioso = consumoLH * precoDiesel (calculado dinamicamente)
    COSTS_POR_EQUIPE: {
        DEFAULT:        { custoMaquina: 250, custoOperador: 35, consumoParadoLigado: 5.0, descricao: 'Padrão' },
        FERTIRRIGACAO:  { custoMaquina: 300, custoOperador: 35, consumoParadoLigado: 6.0, descricao: 'Fertirrigação' },
        HERBICIDA:      { custoMaquina: 220, custoOperador: 35, consumoParadoLigado: 4.5, descricao: 'Herbicida' },
        TRATOS:         { custoMaquina: 200, custoOperador: 35, consumoParadoLigado: 4.0, descricao: 'Tratos Culturais' },
        PREPARO:        { custoMaquina: 350, custoOperador: 35, consumoParadoLigado: 7.0, descricao: 'Preparo de Solo' },
        LINHA_AMARELA:  { custoMaquina: 450, custoOperador: 40, consumoParadoLigado: 9.0, descricao: 'Linha Amarela' },
        APOIO:          { custoMaquina: 180, custoOperador: 35, consumoParadoLigado: 4.0, descricao: 'Apoio' },
        ALL:            { custoMaquina: 250, custoOperador: 35, consumoParadoLigado: 5.0, descricao: 'Visão Global' }
    },

    // Helper: retorna custo para uma equipe, aplicando preço do diesel salvo
    getCustoEquipe(categoria) {
        const saved = (() => {
            try { return JSON.parse(localStorage.getItem('agro_costs_por_equipe') || '{}'); } catch(e) { return {}; }
        })();
        const precoDiesel = (() => {
            try {
                const fin = JSON.parse(localStorage.getItem('agro_financial_config') || '{}');
                return fin.PRECO_DIESEL || this.FINANCIAL.PRECO_DIESEL;
            } catch(e) { return this.FINANCIAL.PRECO_DIESEL; }
        })();
        const base = saved[categoria] || this.COSTS_POR_EQUIPE[categoria] || this.COSTS_POR_EQUIPE.DEFAULT;
        const custoOcioso = (base.consumoParadoLigado || 5) * precoDiesel;
        return { ...base, custoOcioso };
    },

    EXCLUDED_OPERATIONS:  ['3046'],
    EXCLUDED_DESC_OP:     ['EQUIPAMENTO INATIVO'],
    SEM_APONTAMENTO_CODES:['3038', '3072'],
    SEM_APONTAMENTO_DESCS:['SEM APONTAMENTO', 'SEM OPERACAO', 'SEM OPERAÇÃO'],
    MANUTENCAO_OFICINA_CODE: '3009',

    CATEGORY_MAPPING_GRUPO: {
        'FERTIRRIGACAO': ['FERTIRRIGACAO','FERTIRRIGAÇÃO','VINHAÇA','VINHACA','FERTIIRRIGACAO'],
        'HERBICIDA':     ['HERBICIDA'],
        'TRATOS':        ['TRATOS CULTURAIS','TRATOS'],
        'LINHA_AMARELA': ['LINHA AMARELA','PATROLA','MOTO NIVELADORA','MOTONIVELADORA'],
        'APOIO':         ['APOIO','PRANCHA','CAMINHAO PRANCHA','CAMINHÃO PRANCHA','TRANSBORDOS - TERCEIROS'],
        'PREPARO':       ['PREPARO'],
        'OFICINA':       ['OFICINA']
    },

    FRENTE_TPL_CATEGORY_BY_OP: {
        'PREPARO': [
            '1001','1011','1013','1014','1015','1016','1018','1020',
            'TERRACEAMENTO','ARAÇÃO','GRADAGEM ARADORA','GRADAGEM INTERMEDIARIA',
            'GRADAGEM NIVELADORA','SUBSOLAGEM','SULCAÇÃO','QUEBRA DE LOMBO',
            'SISTEMATIZACAO','CURVA EM NIVEL','TERRAPLANAGEM',
            'CARREGANDO - TERRA - BAGACO - OUTROS',
            'CONSERVACAO DE ESTRADAS','PA ATERRO DE ESTRADAS OUTROS',
            'SILAGEM','AUTO DESLOCAMENTO'
        ],
        'HERBICIDA': [
            '1031','1032','1078','1079','1090','1091',
            'APLICAÇÃO DE HERBICIDA','SEGUNDA APLICACAO DE HERBICIDA',
            'REPASSE APLIC HERBICIDA','CATACAO QUIMICA',
            'APLICAÇÃO DE INSETICIDA','DESSECACAO',
            'APLICACAO DE HERBICIDA','APLICACAO DE INSETICIDA'
        ],
        'TRATOS': [
            '1022','1023','1041','1048','1049','1069','1081',
            'CULTIVO','COBRIÇÃO DE CANA','ROÇADEIRA','ROÇAGEM',
            'SERVIÇOS CURRAL','TRAÇÃO','MANOBRA TPL','CANTERIZADOR DE CANA',
            'COBERTURA DE CANA','CAPINA MECANICA'
        ],
        'FERTIRRIGACAO': [
            '1028','1030','1050','1071',
            'APLICACAO DE CALCARIO','APLICAÇÃO DE CALCARIO',
            'APLICAÇÃO FERTILIZANTE FOLIAR','TRACAO MOTOBOMBA',
            'APLICAÇÃO MISTA - CORREÇÃO SOLO','APLICACAO MISTA - CORRECAO SOLO',
            'CARREGAMENTO DE TORTA'
        ]
    },

    STATUS_NORMALIZE: {
        'produtivas':    'PRODUTIVAS',
        'improdutivas':  'IMPRODUTIVAS',
        'climático':     'CLIMATICO',
        'climatico':     'CLIMATICO',
        'climaticas':    'CLIMATICO',
        'climáticas':    'CLIMATICO',
        'manutenção':    'MANUTENCAO',
        'manutencao':    'MANUTENCAO',
        'preventiva':    'PREVENTIVA',
        'indeterminado': 'INDETERMINADO',
        'indeterminada': 'INDETERMINADO'
    },

    STATUS_ORDER: ['PRODUTIVAS','IMPRODUTIVAS','MANUTENCAO','CLIMATICO','PREVENTIVA','INDETERMINADO'],

    // ── CORREÇÃO: Colhedoras excluídas da análise ────────────────────────────
    // Adicione aqui qualquer variante de nome de grupo que aparecer nos seus dados
    COLHEITA_GRUPOS: [
        'COLHEITA','CANAVIEIROS','CANAVIEIROS ',
        // Colhedoras — todas as variantes
        'COLHEDORA','COLHEDORAS',
        'COLHEDORA RESERVA','COLHEDORAS RESERVA',
        'COLHEDORA DE CANA','COLHEDORAS DE CANA',
        'COLHEITA MECANICA','COLHEITA MECÂNICA',
        // Frentes de colheita
        'FRENTE 08','FRENTE 10','FRENTE 11','FRENTE 12','FRENTE 13',
        'FRENTE 14','FRENTE 15','FRENTE 30','FRENTE 33','FRENTE 34',
        // Transporte
        'CAMINHOES PROPRIOS','CAMINHOES TERCEIROS',
        'CAMINHÕES PROPRIOS','CAMINHÕES TERCEIROS',
        'TRANSBORDOS - TERCEIROS'
    ],

    // ── Turnos Flexíveis v4.2 ───────────────────────────────────────────────
    // IMPORTANTE: hrsAtividade = DURAÇÃO DO TURNO em horas
    // Exemplos:
    //   Turno de  8h → '08:00:00'
    //   Turno de 10h → '10:00:00'
    //   Turno de 12h → '12:00:00'
    //   Turno de 24h → '24:00:00'
    //
    // O sistema aceita qualquer número de turnos.
    // O campo `turno` deve corresponder ao COD. TURNO nos dados da planilha.
    // NÃO é mais o horário de término do turno — é a sua DURAÇÃO.
    TURNOS_DEFAULT: [
        {
            turno: 1, descricao: 'Turno 1',
            hrsAtividade: '08:00:00', dispMecanica: 90,
            deslocamento: '00:40:00', trocaTurno: '00:00:00',
            checklist: '00:10:00',   abastLubri: '00:20:00',
            refeicao: '01:00:00',    mudancaArea: '00:45:00',
            manobra: '00:00:00',     abastInsumo: '00:00:00'
        },
        {
            turno: 2, descricao: 'Turno 2',
            hrsAtividade: '08:00:00', dispMecanica: 90,
            deslocamento: '00:40:00', trocaTurno: '00:00:00',
            checklist: '00:20:00',   abastLubri: '00:20:00',
            refeicao: '01:00:00',    mudancaArea: '00:45:00',
            manobra: '00:00:00',     abastInsumo: '00:00:00'
        },
        {
            turno: 3, descricao: 'Turno 3',
            hrsAtividade: '08:00:00', dispMecanica: 85,
            deslocamento: '00:40:00', trocaTurno: '00:30:00',
            checklist: '00:30:00',   abastLubri: '00:20:00',
            refeicao: '01:00:00',    mudancaArea: '00:45:00',
            manobra: '00:00:00',     abastInsumo: '00:00:00'
        }
    ],

    // ── Formatação Monetária COMPLETA — nunca usa abreviações ───────────────
    // Sempre exibe: R$ 2.900.000,00  (nunca R$ 2,9M ou R$ 2.9K)
    formatCurrency(value) {
        if (value == null || isNaN(value)) return 'R$ 0,00';
        return 'R$ ' + value.toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }
};