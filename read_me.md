# 🚜 AgroAnalytics v2.0 — Dashboard Executivo de Frota

Sistema de dashboard web para análise de performance operacional de frentes de trabalho (Preparo, Herbicida, Tratos, Fertirrigação, Linha Amarela, Apoio, Colheita), baseado em leitura de arquivos TPL (CSV/XLSX).

---

## 📂 Estrutura do Projeto

Todos os arquivos devem estar na **mesma pasta**:

| Arquivo | Função |
|---|---|
| `index.html` | Interface visual e estrutura da página |
| `style.css` | Estilização, cores, responsividade |
| `config.js` | Mapeamento de categorias, cores, operações |
| `utils.js` | Conversão de horas, formatação, encoding |
| `intelligent-processor.js` | Leitura e normalização do CSV/XLSX |
| `data-analyzer.js` | KPIs, filtros, rankings, cache de categorias |
| `visualizer-charts.js` | Gráfico de corrida, tabela, filtros |
| `app.js` | Orquestração geral e eventos |

---

## 🚀 Como Executar

1. Coloque todos os 8 arquivos na mesma pasta
2. Dê duplo clique em `index.html`
3. Clique em **Upload TPL** na barra lateral esquerda
4. Selecione seu arquivo `.csv` ou `.xlsx` exportado do sistema TPL

---

## 📊 Dicionário de Colunas TPL

| Campo no Sistema | Coluna no Arquivo | Descrição |
|---|---|---|
| Equipamento | `COD. EQUIPAMENTO` | Código da frota |
| Descrição | `DESC.EQUIPAMENTO` | Nome do equipamento |
| Data | `DATA/HORA LOCAL` | Data da operação (DD/MM/YYYY) |
| Grupo | `GRUPO EQUIPAMENTO` | Frente de trabalho |
| Operação Desc | `DESC.OPERAÇÃO` | Nome da atividade |
| Operação Cod | `COD. OPERACAO` | Código da atividade |
| Grupo Operacional | `DESC.GRUPO OPERAC.` | Produtivas / Improdutivas / Manutenção / Climático |
| Horas | `HRS OPERACIONAIS` | Tempo no formato HH:MM:SS |

---

## 🔧 Correção Crítica v2.0 — Filtro de Data

**Problema identificado:** O filtro de data (Hoje / Semana / Quinzena / Mês) retornava os mesmos valores independente do período selecionado para equipamentos FRENTE TPL.

**Causa raiz:** O cache de categorias (que associa cada equipamento à sua frente — Herbicida, Preparo, etc.) era construído **sobre os dados já filtrados por data**. Quando o período filtrado não continha operações produtivas de um equipamento (ex: equipamento em manutenção na semana, mas com operações herbicida em janeiro), o equipamento ficava sem categoria e sumia ou era ignorado.

**Solução implementada:**
- O cache de categorias é construído **uma única vez, sobre TODOS os dados do arquivo** (sem filtro de data)
- O filtro de data é aplicado **depois**, apenas para calcular horas e KPIs
- Resultado: o equipamento 11618 em manutenção na semana de 22-28/02 aparece corretamente em FERTIRRIGAÇÃO com suas horas de manutenção daquela semana

**Como funciona o filtro de período:**
- A data de referência ("hoje") é sempre o **último dia com dados no arquivo**, não a data atual do computador
- Isso garante que arquivos de 2025 funcionem corretamente mesmo sendo abertos em 2026
- `Hoje` = último dia do arquivo
- `Semana` = últimos 7 dias até o último dia do arquivo
- `Quinzena` = últimos 15 dias
- `Mês` = 1° dia do mês do último registro até o último registro
- `3 Meses` = últimos 90 dias
- `Todos` = sem filtro (período completo do arquivo)

---

## 📈 Dois Tipos de Arquivo TPL Suportados

### Tipo A: Grupos explícitos
O `GRUPO EQUIPAMENTO` já vem com o nome da frente (HERBICIDA, PREPARO, TRATOS CULTURAIS, etc.). O sistema usa mapeamento direto.

### Tipo B: FRENTE TPL (arquivo pitangueiras_521)
Todos os equipamentos têm `GRUPO EQUIPAMENTO = FRENTE TPL`. O sistema classifica cada equipamento pela operação produtiva registrada:

| Categoria | Operações (COD. OPERACAO) |
|---|---|
| PREPARO | 1001, 1011, 1013–1016, 1018, 1020, Subsolagem, Terraceamento... |
| HERBICIDA | 1031, 1032, 1078, 1079, 1090, 1091, Aplicação de Herbicida... |
| TRATOS | 1022, 1023, 1041, 1049, 1069, 1081, Manobra TPL... |
| FERTIRRIGAÇÃO | 1028, 1030, 1050, 1071, Aplicação Mista - Correção Solo... |

---

## 💡 Sobre a Eficiência

Dois indicadores são calculados por equipamento:

**Eficiência Operacional** = Hrs Produtivas ÷ Total de Hrs Registradas × 100
> Mede a qualidade da operação quando o equipamento está em uso no período

**Eficiência Calendário** = Hrs Produtivas ÷ (Dias com dados × 24h) × 100
> Mede o aproveitamento real do equipamento em relação ao tempo total disponível

Passe o mouse sobre a coluna Eficiência de qualquer linha para ver o cálculo detalhado.

---

## 🛠 Tecnologias

- **HTML5 / CSS3** — Grid & Flexbox
- **JavaScript ES6+** — sem frameworks pesados
- **SheetJS** — leitura de XLSX
- **Chart.js** — gráfico de corrida interativo
- **FontAwesome** — ícones

---

*AgroAnalytics v2.0 — Análise de frota a nível Supervisor e Gerência*
