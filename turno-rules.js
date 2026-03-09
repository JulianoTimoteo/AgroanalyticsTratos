/* ==========================================================================
   REGRAS DE TURNOS - Cálculo de dias efetivamente trabalhados
   ========================================================================== */

class TurnoRules {
    constructor() {
        this.cache = new Map();
        this.debug = false; // Desativa logs por padrão
    }

    /**
     * Identifica se um equipamento trabalhou em um determinado dia
     * Regra: Se passou 24h com um único código (ex: "Sem Operação", "Pátio"), não trabalhou
     */
    equipamentoTrabalhouNoDia(registrosDoDia) {
        if (!registrosDoDia || registrosDoDia.length === 0) return false;
        
        // Se tem menos de 2 registros no dia, considera que trabalhou (pode ser dado consolidado)
        if (registrosDoDia.length < 2) return true;
        
        // Ordena por hora
        const sorted = [...registrosDoDia].sort((a, b) => {
            if (!a.data || !b.data) return 0;
            return a.data.getTime() - b.data.getTime();
        });
        
        // Verifica se o primeiro e último registro são do mesmo tipo e cobrem o dia todo
        const primeiro = sorted[0];
        const ultimo = sorted[sorted.length - 1];
        
        const primeiroHora = primeiro.data ? primeiro.data.getHours() : 0;
        const ultimoHora = ultimo.data ? ultimo.data.getHours() : 23;
        
        const mesmoTipo = primeiro.descOperacao === ultimo.descOperacao;
        const cobreDiaInteiro = primeiroHora <= 1 && ultimoHora >= 22;
        const horasCobertas = this.calcularHorasCobertas(sorted);
        
        // Se cobre mais de 23h com o mesmo tipo de operação, não trabalhou
        if (mesmoTipo && horasCobertas >= 23) {
            if (this.debug) {
                console.log(`⚠️ Equipamento ${primeiro.equipamentoId} não trabalhou no dia: ${horasCobertas.toFixed(1)}h com "${primeiro.descOperacao}"`);
            }
            return false;
        }
        
        return true;
    }

    /**
     * Calcula quantas horas do dia estão cobertas pelos registros
     */
    calcularHorasCobertas(registros) {
        if (!registros || registros.length === 0) return 0;
        
        let totalHoras = 0;
        let ultimoHorario = null;
        
        for (const reg of registros.sort((a, b) => a.data - b.data)) {
            if (!reg.data) continue;
            
            const horaAtual = reg.data.getHours() + reg.data.getMinutes() / 60;
            
            if (ultimoHorario !== null) {
                totalHoras += horaAtual - ultimoHorario;
            }
            ultimoHorario = horaAtual;
        }
        
        // Adiciona até o fim do dia se necessário
        if (ultimoHorario !== null && ultimoHorario < 24) {
            totalHoras += 24 - ultimoHorario;
        }
        
        return totalHoras;
    }

    /**
     * Calcula dias efetivamente trabalhados por equipamento no período
     */
    calcularDiasTrabalhados(equipamentoId, registros, dataInicio, dataFim) {
        const diasTrabalhados = new Set();
        const diasNaoTrabalhados = new Set();
        
        // Agrupa registros por dia
        const registrosPorDia = new Map();
        
        registros.forEach(reg => {
            if (!reg.data) return;
            
            // Ajusta para UTC para evitar problemas de fuso
            const data = new Date(reg.data);
            const diaStr = data.toISOString().split('T')[0]; // YYYY-MM-DD
            
            if (!registrosPorDia.has(diaStr)) {
                registrosPorDia.set(diaStr, []);
            }
            registrosPorDia.get(diaStr).push(reg);
        });
        
        // Para cada dia no período, verifica se o equipamento trabalhou
        let dataAtual = new Date(dataInicio);
        const fim = new Date(dataFim);
        
        while (dataAtual <= fim) {
            const diaStr = dataAtual.toISOString().split('T')[0];
            const registrosDoDia = registrosPorDia.get(diaStr) || [];
            
            if (this.equipamentoTrabalhouNoDia(registrosDoDia)) {
                diasTrabalhados.add(diaStr);
            } else {
                diasNaoTrabalhados.add(diaStr);
            }
            
            dataAtual.setDate(dataAtual.getDate() + 1);
        }
        
        // Log apenas se debug ativo
        if (this.debug) {
            console.log(`📊 Equipamento ${equipamentoId}: ${diasTrabalhados.size} dias trabalhados, ${diasNaoTrabalhados.size} dias sem trabalho`);
        }
        
        return {
            diasTrabalhados: diasTrabalhados.size,
            diasNaoTrabalhados: diasNaoTrabalhados.size,
            totalDias: diasTrabalhados.size + diasNaoTrabalhados.size
        };
    }

    /**
     * Calcula a meta de horas para um equipamento baseado nos dias trabalhados
     */
    calcularMetaHoras(diasTrabalhados, horasPorTurno) {
        return diasTrabalhados * horasPorTurno;
    }

    /**
     * Calcula a eficiência baseada nos dias efetivamente trabalhados
     */
    calcularEficiencia(horasProdutivas, diasTrabalhados, horasPorTurno) {
        if (diasTrabalhados === 0) return 0;
        const meta = this.calcularMetaHoras(diasTrabalhados, horasPorTurno);
        return (horasProdutivas / meta) * 100;
    }

    /**
     * Ativa/desativa logs de depuração
     */
    setDebug(enabled) {
        this.debug = enabled;
    }
}

// Instância global
const TurnoRulesInstance = new TurnoRules();
// Desativa logs por padrão
TurnoRulesInstance.setDebug(false);
