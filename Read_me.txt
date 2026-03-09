README - AgroAnalytics
📋 Visão Geral
AgroAnalytics é um dashboard executivo para monitoramento e análise de frotas agrícolas, com foco em eficiência operacional, gestão de turnos e análise de produtividade. O sistema processa dados de equipamentos agrícolas (tratores, colheitadeiras, etc.) e fornece métricas em tempo real sobre utilização, eficiência e disponibilidade.

🏗️ Arquitetura do Sistema
Estrutura de Arquivos
text
AGROANALYTICS/
├── index.html                 # Interface principal
├── style.css                  # Estilos globais e temas
├── config.js                   # Configurações e mapeamentos
├── utils.js                    # Funções utilitárias
├── turno-rules.js              # Regras de cálculo de turnos
├── intelligent-processor.js    # Processamento de arquivos
├── data-analyzer.js            # Análise e cálculos
├── visualizer-charts.js        # Renderização de gráficos
├── app.js                      # Lógica principal da aplicação
├── manifest.json               # Configuração PWA
└── .vscode/
    └── launch.json             # Configuração de debug
🔧 Módulos e Funcionalidades
1. Configurações Globais (config.js)
Mapeamento de colunas do arquivo fonte

Definição de categorias de equipamentos

Cores e estilos padrão

Configuração de turnos (valores default)

Lista de operações excluídas (ex: Equipamento Inativo)

2. Utilitários (utils.js)
Formatação de números (padrão brasileiro)

Conversão de tempo (HH:MM:SS → decimal)

Correção de encoding de caracteres

Parse de datas (múltiplos formatos)

Funções de debounce/throttle

3. Regras de Turnos (turno-rules.js)
Identificação de dias trabalhados vs. não trabalhados

Regra: 24h com mesmo código = dia não trabalhado

Cálculo de meta de horas por equipamento

Cálculo de eficiência baseada em dias trabalhados

4. Processador Inteligente (intelligent-processor.js)
Leitura de arquivos CSV/Excel

Normalização de dados

Mapeamento flexível de colunas (via aliases)

Correção automática de encoding

Filtro de registros inativos

5. Analisador de Dados (data-analyzer.js)
Cálculo de KPIs (produtivas, improdutivas, manutenção, etc.)

Agrupamento por categoria (Preparo, Herbicida, Tratos, etc.)

Filtros por data e turno

Cálculo de eficiência operacional e calendário

Análises especiais:

Sem Apontamento

Motor Ligado

Oficina

6. Visualizador de Gráficos (visualizer-charts.js)
Gráfico de barras empilhadas por equipamento

Tabela detalhada com eficiência

Painéis especiais para análises específicas

Tooltips informativos

Destaque visual para metas atingidas (≥100%)

7. Aplicação Principal (app.js)
Gerenciamento de estado

Event listeners (upload, navegação, filtros)

Integração com Google Sheets

Persistência de tema (claro/escuro)

Sistema de notificações (toasts)

📊 Estrutura de Dados
Colunas Esperadas no Arquivo Fonte
Coluna	Descrição	Aliases
COD. EQUIPAMENTO	Código do equipamento	COD EQUIPAMENTO, CODIGO EQUIPAMENTO
DESC.EQUIPAMENTO	Descrição do equipamento	DESC EQUIPAMENTO, DESCRICAO EQUIPAMENTO
GRUPO EQUIPAMENTO	Grupo da frota	GRUPO, FRENTE
HRS OPERACIONAIS	Horas trabalhadas	HORAS OPERACIONAIS, HRS, HORAS
COD. OPERACAO	Código da operação	COD OPERACAO, CODIGO OPERACAO
DESC.OPERAÇÃO	Descrição da operação	DESC.OPERACAO, OPERACAO
DESC.GRUPO OPERAC.	Status da operação	GRUPO OPERACIONAL
DATA/HORA LOCAL	Data e hora	DATA/HORA, DATA
COD. TURNO	Turno (1, 2, 3)	COD TURNO, TURNO
HRS MOTOR LIGADO	Horas com motor ligado	MOTOR LIGADO
HRS IMPLEMENTO LIGADO	Horas com implemento	IMPLEMENTO LIGADO
Status de Operação (Normalizados)
PRODUTIVAS - Operações produtivas

IMPRODUTIVAS - Horas improdutivas

MANUTENCAO - Manutenção corretiva

PREVENTIVA - Manutenção preventiva

CLIMATICO - Paradas climáticas

INDETERMINADO - Status não classificado

🎯 Categorias de Equipamentos
Categoria	Grupos Incluídos
PREPARO	FRENTE PREPARO, PREPARO DE SOLO
HERBICIDA	HERBICIDA, APLICAÇÃO HERBICIDA
FERTIRRIGACAO	FERTIRRIGACAO, FRENTE DE FERTIRRIGACAO
TRATOS	TRATOS CULTURAIS, TRATOS
LINHA_AMARELA	LINHA AMARELA, PATROLA, MOTO NIVELADORA
APOIO	APOIO, CAMINHÃO PRANCHA
COLHEITA	COLHEITA, CAMINHOES, FRENTE 08-36
OFICINA	OFICINA, MANUTENÇÃO
📈 Cálculos e Métricas
KPIs Principais
Produtivas: Horas em operação produtiva

Improdutivas: Horas paradas não justificadas

Manutenção: Horas em manutenção corretiva

Climáticas: Paradas por condições climáticas

Preventiva: Horas em manutenção preventiva

Eficiência
Eficiência Operacional
text
(Horas Produtivas) ÷ (Total de Horas Registradas) × 100
Mede a qualidade da operação dentro do tempo registrado.

Eficiência no Turno (Meta)
text
(Horas Produtivas) ÷ (Dias Trabalhados × Horas por Turno) × 100
Mede o aproveitamento em relação à meta do turno. Atingir ≥100% significa que superou a meta.

Regras de Dias Trabalhados
Um dia é considerado não trabalhado quando:

Há um único registro cobrindo 24h (ex: "Sem Operação")

Múltiplos registros do mesmo tipo cobrem ≥23h

🎨 Interface do Usuário
Temas
Modo Escuro (padrão): Fundo escuro, texto claro

Modo Claro: Fundo claro, texto escuro (alto contraste)

Filtros
Período: Hoje, Semana, Quinzena, Mês, 3 Meses, Todos

Turno: Todos, 1T, 2T, 3T (radio buttons - single select)

Operação: Filtro por operação produtiva (botões com tooltips)

Abas Especiais
Sem Apontamento - Análise de horas não justificadas

Motor Ligado - Relação entre motor ligado e operação

Oficina - Equipamentos em manutenção

Config. Turnos - Configuração de horas disponíveis por turno

Indicadores Visuais
🏆 Meta Atingida (≥100%)

✓ Quase na Meta (≥90%)

📈 Bom Desempenho (≥70%)

📉 Abaixo da Meta (<50%)

Tooltips detalhados com fórmulas

🔌 Integrações
Google Sheets
O sistema pode carregar dados diretamente de uma planilha publicada no formato CSV:

text
https://docs.google.com/spreadsheets/d/e/[ID]/pub?output=csv
Upload Manual
Suporte para arquivos: CSV, TXT, XLSX, XLS

🚀 Como Usar
Abrir a aplicação - Carrega automaticamente dados do Google Sheets

Navegar por categorias - Clique nos botões da sidebar

Aplicar filtros - Período e turno na barra superior

Analisar gráfico - Clique nas barras para filtrar a tabela

Ver detalhes - Passe o mouse sobre a eficiência para ver cálculos

Configurar turnos - Ajuste horas disponíveis na aba específica

🛠️ Manutenção e Debug
Logs no Console
✅ Operações bem-sucedidas

⚠️ Avisos (ex: arquivo muito grande)

❌ Erros com stack trace

Cache
Tema salvo no localStorage

Configuração de turnos persistente

Debug de Grupos
javascript
// No console do navegador
app.analyzer.debugGrupos();
📝 Exemplos de Prompts para Manutenção
Para corrigir filtro de data:
text
No arquivo data-analyzer.js, verifique o método _applyDate.
Certifique-se de que está filtrando corretamente os registros com base no _dateFilter.
Os registros sem data devem ser excluídos do filtro.
Para ajustar cálculo de eficiência:
text
No arquivo data-analyzer.js, método _buildTableData:
- Verifique se diasTrabalhados está sendo calculado corretamente
- Confirme se hrsDisponiveisPorDia está vindo da configuração de turnos
- A eficiência deve ser (horasProdutivas) / (diasTrabalhados * horasPorTurno)
Para adicionar nova categoria:
text
No arquivo config.js, adicione em CATEGORY_MAPPING_GRUPO:
'NOVA_CATEGORIA': ['GRUPO1', 'GRUPO2']

No app.js, adicione o label em changeCategory()
No index.html, adicione o botão na sidebar
Para corrigir problema de abas especiais:
text
No app.js, método applyFilters():
- Verifique se specialCategories está definido
- Para categorias especiais, NÃO deve aplicar filtro de data
- Use this.specialCategories.includes(this.currentCategory)
Para depurar dias não trabalhados:
text
No turno-rules.js, ative o modo debug:
this.debug = true;

Verifique no console os logs de equipamentos que não trabalharam
e os motivos (24h com mesmo código)
📊 Exemplo de Dados
javascript
{
  equipamentoId: "11221",
  equipamentoDesc: "New Holland T7 240",
  grupoEquipamento: "FERTIRRIGACAO",
  horasOperacionais: 24.0,
  horasProdutivas: 5.2,
  grupoOperacao: "PRODUTIVAS",
  descOperacao: "Aplicação de Vinhaça",
  data: "2026-02-27T00:00:00.000Z",
  codTurno: 1,
  diasTrabalhados: 1,
  metaHoras: 4.3,
  efOperacional: 22,
  efCalendario: 121 // superou a meta!
}
🐛 Problemas Conhecidos e Soluções
1. Filtro de data não funciona
Solução: Verificar ordem de aplicação dos filtros em filterByCategory()

2. Erro QuotaExceeded no localStorage
Solução: Cache limitado a 10.000 registros (implementado)

3. Abas especiais mostrando KPIs
Solução: Usar specialCategories para ocultar KPIs

4. Eficiência calculada errada
Solução: Verificar diasTrabalhados e hrsDisponiveisPorDia

📦 Dependências
XLSX - Leitura de arquivos Excel

Chart.js - Gráficos interativos

Chart.js Plugin Datalabels - Rótulos nos gráficos

Font Awesome - Ícones

Google Fonts (Inter) - Tipografia

🔄 Fluxo de Dados
Upload/Google Sheets → CSV/Excel

IntelligentProcessor → Normalização

DataAnalyzer → Cálculos e agregações

ChartVisualizer → Renderização

app.js → Gerenciamento de estado e eventos

🎯 Performance
Processamento de até 50.000 registros

Cache limitado para evitar estouro de quota

Debounce em eventos de resize

Throttle em atualizações de UI

Versão Atual: 3.9
Última Atualização: Fevereiro/2026