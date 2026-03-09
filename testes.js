/* ==========================================================================
   TESTES UNITÁRIOS - JEST STYLE
   ========================================================================== */

class AgroAnalyticsTests {
    constructor() {
        this.passed = 0;
        this.failed = 0;
        this.tests = [];
    }
    
    run() {
        console.group('🧪 Executando Testes Unitários');
        
        this.testUtils();
        this.testDataAnalyzer();
        this.testConfig();
        this.testErrorHandler();
        
        this.printResults();
        console.groupEnd();
    }
    
    assertEquals(actual, expected, message) {
        const passed = actual === expected;
        if (passed) {
            console.log(`✅ ${message}`);
            this.passed++;
        } else {
            console.error(`❌ ${message} - Esperado: ${expected}, Recebido: ${actual}`);
            this.failed++;
        }
    }
    
    assertDeepEquals(actual, expected, message) {
        const passed = JSON.stringify(actual) === JSON.stringify(expected);
        if (passed) {
            console.log(`✅ ${message}`);
            this.passed++;
        } else {
            console.error(`❌ ${message} - Esperado:`, expected, 'Recebido:', actual);
            this.failed++;
        }
    }
    
    testUtils() {
        console.group('📦 Utils');
        
        // Teste formatNumber
        this.assertEquals(Utils.formatNumber(1234.56, 2), '1.234,56', 'formatNumber deve formatar número corretamente');
        this.assertEquals(Utils.formatNumber(0, 2), '0', 'formatNumber deve lidar com zero');
        this.assertEquals(Utils.formatNumber(null, 2), '0', 'formatNumber deve lidar com null');
        
        // Teste timeToDecimalHours
        this.assertEquals(Utils.timeToDecimalHours('01:30:00'), 1.5, 'timeToDecimalHours deve converter HH:MM:SS');
        this.assertEquals(Utils.timeToDecimalHours('02:15:00'), 2.25, 'timeToDecimalHours deve lidar com minutos quebrados');
        this.assertEquals(Utils.timeToDecimalHours(''), 0, 'timeToDecimalHours deve lidar com string vazia');
        
        // Teste truncateText
        this.assertEquals(Utils.truncateText('Texto curto', 20), 'Texto curto', 'truncateText não deve truncar texto curto');
        this.assertEquals(Utils.truncateText('Texto muito longo para truncar', 10), 'Texto muit...', 'truncateText deve truncar texto longo');
        
        // Teste parseDate
        const date1 = Utils.parseDate('01/02/2023');
        this.assertEquals(date1 instanceof Date, true, 'parseDate deve criar Date de string PT-BR');
        
        const date2 = Utils.parseDate('2023-02-01');
        this.assertEquals(date2 instanceof Date, true, 'parseDate deve criar Date de string ISO');
        
        console.groupEnd();
    }
    
    testDataAnalyzer() {
        console.group('📊 DataAnalyzer');
        
        const analyzer = new DataAnalyzer();
        
        // Dados de teste
        const testData = [
            {
                equipamentoId: 'EQ001',
                equipamentoDesc: 'Trator 1',
                horasOperacionais: 10,
                grupoOperacao: 'PRODUTIVA',
                descOperacao: 'Plantio',
                frente: 'PREPARO'
            },
            {
                equipamentoId: 'EQ001',
                equipamentoDesc: 'Trator 1',
                horasOperacionais: 5,
                grupoOperacao: 'MANUTENCAO',
                descOperacao: 'Manutenção',
                frente: 'PREPARO'
            },
            {
                equipamentoId: 'EQ002',
                equipamentoDesc: 'Colheitadeira 1',
                horasOperacionais: 8,
                grupoOperacao: 'PRODUTIVA',
                descOperacao: 'Colheita',
                frente: 'COLHEITA'
            }
        ];
        
        const results = analyzer.analyze(testData);
        
        // Teste KPIs
        this.assertEquals(results.kpis.produtivas, 18, 'KPIs deve somar horas produtivas corretamente');
        this.assertEquals(results.kpis.manutencao, 5, 'KPIs deve somar horas de manutenção corretamente');
        this.assertEquals(results.kpis.total, 23, 'KPIs deve somar total de horas corretamente');
        
        // Teste operações
        this.assertEquals(results.operations.length, 2, 'Deve ter 2 operações produtivas');
        
        // Teste equipamentos
        this.assertEquals(results.tableData.length, 2, 'Deve ter 2 equipamentos');
        
        // Teste filtro por operação
        const filteredKPIs = analyzer.getKPIsForFilter('Plantio');
        this.assertEquals(filteredKPIs.produtivas, 10, 'Filtro por operação deve retornar KPIs corretos');
        
        // Teste dados para gráfico
        const chartData = analyzer.getDataForChart('Plantio');
        this.assertEquals(chartData.length, 1, 'Filtro por operação deve retornar apenas equipamentos daquela operação');
        this.assertEquals(chartData[0].breakdown.PRODUTIVAS, 10, 'Breakdown deve estar correto');
        
        console.groupEnd();
    }
    
    testConfig() {
        console.group('⚙️ Config');
        
        // Teste categorias
        this.assertEquals(Array.isArray(Config.CATEGORIES.PREPARO), true, 'Categorias deve ser array');
        this.assertEquals(Config.CATEGORIES.PREPARO.includes('FRENTE PREPARO'), true, 'PREPARO deve conter FRENTE PREPARO');
        
        // Teste cores
        this.assertEquals(Config.COLORS.STATUS.PRODUTIVAS, '#40800C', 'Cor PRODUTIVAS deve ser verde');
        this.assertEquals(Config.COLORS.STATUS.MANUTENCAO, '#E74C3C', 'Cor MANUTENCAO deve ser vermelho');
        
        // Teste aliases
        this.assertEquals(Config.PARSING.ALIASES['DESC.OPERAÇÃO'].includes('DESC.OPERAÃ‡ÃƒO'), true, 'Aliases deve incluir versão com encoding errado');
        
        console.groupEnd();
    }
    
    testErrorHandler() {
        console.group('⚠️ ErrorHandler');
        
        // Teste criação de toast
        const toast = ErrorHandlerInstance.showInfo('Mensagem de teste', 'Título Teste');
        this.assertEquals(toast instanceof HTMLElement, true, 'Toast deve ser elemento HTML');
        this.assertEquals(toast.classList.contains('toast'), true, 'Toast deve ter classe toast');
        this.assertEquals(toast.classList.contains('info'), true, 'Toast deve ter tipo info');
        
        // Limpa toasts
        document.querySelectorAll('.toast').forEach(t => t.remove());
        
        console.groupEnd();
    }
    
    printResults() {
        console.log('\n📋 Resultados:');
        console.log(`   ✅ Passados: ${this.passed}`);
        console.log(`   ❌ Falhos: ${this.failed}`);
        console.log(`   📊 Total: ${this.passed + this.failed}`);
        
        if (this.failed === 0) {
            console.log('\n🎉 Todos os testes passaram!');
        } else {
            console.warn(`\n⚠️ ${this.failed} testes falharam.`);
        }
    }
}

// Executar testes
if (typeof window !== 'undefined' && window.location.hash === '#test') {
    document.addEventListener('DOMContentLoaded', () => {
        const tests = new AgroAnalyticsTests();
        tests.run();
    });
}
