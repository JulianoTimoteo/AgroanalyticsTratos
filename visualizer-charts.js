/* ==========================================================================
   VISUALIZADOR - v4.0
   Novidades: renderScore (IUP), renderOee, renderFinanceiro, renderSemApontamento, renderMotor, renderOficina
   ========================================================================== */

class ChartVisualizer {
    constructor() {
        this.chart          = null;
        this._activeEquip   = null;
        this._onEquipClick  = null;
        this._lastChartData = [];
        this._analyzer      = null;
    }

    onEquipClick(cb) { this._onEquipClick = cb; }

    render(results, analyzer, currentCategory, filtroGrupo) {
        if (!results) return;
        this._analyzer      = analyzer;
        this._lastChartData = results.chartData || [];
        this._activeEquip   = null;

        this.updateKPIs(results.kpis);
        this._updatePeriodoBadge(analyzer);
        document.getElementById('lastUpdate').textContent = 'Atualizado: ' + new Date().toLocaleTimeString();

        // ── Delegação de renderização (painéis gerenciados pelo changeCategory) ──
        if (currentCategory === 'SEM_APONTAMENTO' && results.semApontData) {
            this.renderSemApontamento(results.semApontData, filtroGrupo);
            return;
        }
        if (currentCategory === 'MOTOR' && results.motorData) {
            this.renderMotor(results.motorData, filtroGrupo);
            return;
        }
        if (currentCategory === 'OFICINA' && results.oficinaData) {
            this.renderOficina(results.oficinaData);
            return;
        }
        if (currentCategory === 'SCORE' && results.scoreData) {
            this.renderScore(results.scoreData, filtroGrupo);
            return;
        }
        if (currentCategory === 'OEE' && results.oeeData) {
            this.renderOee(results.oeeData, filtroGrupo);
            return;
        }
        if (currentCategory === 'FINANCEIRO' && results.financeiroData) {
            this.renderFinanceiro(results.financeiroData, filtroGrupo);
            return;
        }
        if (currentCategory === 'ALL') {
            this.renderVisaoGlobal(results, analyzer);
            return;
        }

        // ── Aba operacional padrão ────────────────────────────────────────────
        const opFilter = document.getElementById('opFilterSection');
        if (opFilter) opFilter.style.display = 'block';
        this.renderFilterButtons(results.operations, analyzer);
        this.drawRaceChart(results.chartData);
        this.updateTable(results.tableData, null, analyzer);
    }

    _updatePeriodoBadge(analyzer) {
        const p   = analyzer.periodoInfo;
        const el  = document.getElementById('periodoBadge');
        const tip = document.getElementById('periodoTooltip');
        if (!p || p.dias === 0) { if(el) el.textContent=''; return; }
        const inicio = p.inicio ? Utils.formatDate(p.inicio) : '—';
        const fim    = p.fim    ? Utils.formatDate(p.fim)    : '—';
        if (el)  el.textContent  = p.label;
        if (tip) tip.textContent = p.dias === 1
            ? 'Período: ' + inicio + ' (' + p.label + ')'
            : 'Período: ' + inicio + ' a ' + fim + ' (' + p.label + ')';
    }

    updateKPIs(kpis) {
        document.getElementById('kpiProd').textContent   = Utils.formatNumber(kpis.produtivas,   1) + 'h';
        document.getElementById('kpiImprod').textContent = Utils.formatNumber(kpis.improdutivas, 1) + 'h';
        document.getElementById('kpiManut').textContent  = Utils.formatNumber(kpis.manutencao,   1) + 'h';
        document.getElementById('kpiPrev').textContent   = Utils.formatNumber(kpis.preventiva,   1) + 'h';
        document.getElementById('kpiClim').textContent   = Utils.formatNumber(kpis.climaticas,   1) + 'h';
    }


    // ══════════════════════════════════════════════════════════════════════════
    // VISÃO GLOBAL — Dashboard Gerencial (Diretoria) v4.2
    // ══════════════════════════════════════════════════════════════════════════
    _buildDonutSVG(prod, improd, manut, clim, prev, size = 80) {
        const tot = prod + improd + manut + clim + prev;
        // dark é o padrão; light-theme é adicionado quando o usuário troca
        const isDark = !document.body?.classList.contains('light-theme');
        const textColor = isDark ? '#ffffff' : '#111111';
        const subColor  = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.5)';
        const emptyColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)';
        if (tot === 0) {
            return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
                <circle cx="${size/2}" cy="${size/2}" r="${size/2-8}" fill="none" stroke="${emptyColor}" stroke-width="12"/>
                <text x="${size/2}" y="${size/2+4}" text-anchor="middle" fill="${subColor}" font-size="10">–</text>
            </svg>`;
        }
        const cx = size/2, cy = size/2, r = size/2 - 8, stroke = 12;
        const circ = 2 * Math.PI * r;
        const segs = [
            { v: prod,   c: '#40800C' },
            { v: improd, c: '#F39C12' },
            { v: manut,  c: '#E74C3C' },
            { v: clim,   c: '#3498DB' },
            { v: prev,   c: '#8E44AD' }
        ].filter(s => s.v > 0);
        let offset = -circ * 0.25;
        const paths = segs.map(s => {
            const dash = (s.v / tot) * circ;
            const gap  = circ - dash;
            const el   = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.c}" stroke-width="${stroke}" 
                stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" stroke-linecap="butt"/>`;
            offset -= dash;
            return el;
        });
        const pctProd = Math.round(prod/tot*100);
        return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${emptyColor}" stroke-width="${stroke}"/>
            ${paths.join('')}
            <text x="${cx}" y="${cy-5}" text-anchor="middle" class="donut-pct-text" font-size="${size > 70 ? 15 : 11}" font-weight="800">${pctProd}%</text>
            <text x="${cx}" y="${cy+11}" text-anchor="middle" class="donut-sub-text" font-size="9" font-weight="600">prod.</text>
        </svg>`;
    }

    _generateAnaliseInteligente(catKpis, catOrder, catCfg, tableData, periodoInfo) {
        const insights = [];
        const fmtH = v => Utils.formatNumber(v, 1) + 'h';

        // Análise global
        let totalProd = 0, totalGeral = 0, totalImpr = 0, totalManut = 0;
        catOrder.forEach(c => {
            const k = catKpis[c] || {};
            totalProd  += k.prod  || 0;
            totalImpr  += k.improd || 0;
            totalManut += k.manut || 0;
            totalGeral += (k.prod||0)+(k.improd||0)+(k.manut||0)+(k.clim||0)+(k.prev||0);
        });
        const pctProdGeral = totalGeral > 0 ? totalProd/totalGeral*100 : 0;
        const pctImprGeral = totalGeral > 0 ? totalImpr/totalGeral*100 : 0;

        // Pior e melhor equipe
        let melhorCat = null, piorCat = null, melhorPct = -1, piorPct = 101;
        catOrder.forEach(c => {
            const k = catKpis[c];
            const tot = (k.prod||0)+(k.improd||0)+(k.manut||0)+(k.clim||0)+(k.prev||0);
            if (tot < 5) return;
            const ef = tot > 0 ? (k.prod||0)/tot*100 : 0;
            if (ef > melhorPct) { melhorPct = ef; melhorCat = c; }
            if (ef < piorPct)   { piorPct = ef;   piorCat = c; }
        });

        // Equipes com manutenção crítica
        const equipsCriticos = catOrder.filter(c => {
            const k = catKpis[c];
            const tot = (k.prod||0)+(k.improd||0)+(k.manut||0)+(k.clim||0)+(k.prev||0);
            return tot > 5 && (k.manut||0)/tot > 0.20;
        });

        // Período
        const dias = periodoInfo?.dias || 1;
        const periodoLabel = periodoInfo?.label || '';

        // Gerar insights
        if (pctProdGeral >= 70) {
            insights.push({ icon:'✅', cls:'bom', titulo:'Frota com Alta Eficiência',
                txt: `A frota está com <b>${pctProdGeral.toFixed(1)}%</b> de produtividade global — acima da meta de 70%. Total de <b>${fmtH(totalProd)}</b> produtivas no período de ${dias} dia(s). Mantenha o ritmo e monitore as equipes abaixo de 60%.` });
        } else if (pctProdGeral >= 50) {
            insights.push({ icon:'⚠️', cls:'alerta', titulo:'Produtividade Abaixo do Ideal',
                txt: `Produtividade global em <b>${pctProdGeral.toFixed(1)}%</b> — abaixo da meta de 70%. Com ${fmtH(totalGeral)} de horas totais, apenas ${fmtH(totalProd)} geraram produção. Priorize redução de improdutividade nas equipes com menor índice.` });
        } else {
            insights.push({ icon:'🚨', cls:'critico', titulo:'Alerta: Produtividade Crítica',
                txt: `Produtividade global em <b>${pctProdGeral.toFixed(1)}%</b> — situação crítica. De ${fmtH(totalGeral)} totais, apenas ${fmtH(totalProd)} foram produtivas. Ação imediata necessária para mapear e eliminar causas raiz de improdutividade.` });
        }

        if (melhorCat && catCfg[melhorCat]) {
            const k = catKpis[melhorCat];
            const tot = (k.prod||0)+(k.improd||0)+(k.manut||0)+(k.clim||0)+(k.prev||0);
            insights.push({ icon:'🏆', cls:'bom', titulo:`Destaque: ${catCfg[melhorCat].label}`,
                txt: `<b>${catCfg[melhorCat].label}</b> lidera com <b>${melhorPct.toFixed(1)}%</b> de produtividade (${fmtH(k.prod||0)} produtivas de ${fmtH(tot)} totais). Referência de boas práticas para as outras equipes.` });
        }

        if (piorCat && piorCat !== melhorCat && catCfg[piorCat]) {
            const k = catKpis[piorCat];
            const tot = (k.prod||0)+(k.improd||0)+(k.manut||0)+(k.clim||0)+(k.prev||0);
            insights.push({ icon:'🔻', cls:'alerta', titulo:`Atenção: ${catCfg[piorCat].label}`,
                txt: `<b>${catCfg[piorCat].label}</b> está com a menor eficiência: <b>${piorPct.toFixed(1)}%</b> de produtividade (${fmtH(k.prod||0)} de ${fmtH(tot)} totais). Priorizar investigação de causas de improdutividade e ociosidade.` });
        }

        if (equipsCriticos.length > 0) {
            const nomes = equipsCriticos.map(c => catCfg[c]?.label || c).join(', ');
            insights.push({ icon:'🔧', cls:'alerta', titulo:'Manutenção Elevada Detectada',
                txt: `As equipes <b>${nomes}</b> registraram manutenção acima de 20% do tempo total. Avaliar plano de manutenção preventiva para reduzir paradas não planejadas.` });
        }

        if (pctImprGeral > 15) {
            const custoEst = totalImpr * (Config.FINANCIAL?.CUSTO_HORA_MAQUINA + Config.FINANCIAL?.CUSTO_HORA_OPERADOR || 285);
            insights.push({ icon:'💰', cls:'critico', titulo:'Impacto Financeiro de Improdutividade',
                txt: `${fmtH(totalImpr)} improdutivas no período representam custo estimado de <b>${Config.formatCurrency(custoEst)}</b>. Reduzir 10% geraria economia de <b>${Config.formatCurrency(custoEst * 0.1)}</b>. Foco em aguardo de insumos, deslocamentos e trocas de turno.` });
        }

        return insights;
    }

    renderVisaoGlobal(results, analyzer) {
        const sp = document.getElementById('specialPanel');
        const kpis = results.kpis || {};
        const tableData = results.tableData || [];

        const fmtH = (v) => Utils.formatNumber(v, 1) + 'h';

        // ── Configuração das categorias ───────────────────────────────────────
        const catOrder = ['FERTIRRIGACAO','HERBICIDA','TRATOS','PREPARO','LINHA_AMARELA','APOIO'];
        const catCfg = {
            FERTIRRIGACAO: { label:'Fertirrigação',   icon:'fa-water',       color:'#3498DB' },
            HERBICIDA:     { label:'Herbicida',        icon:'fa-spray-can',   color:'#27AE60' },
            TRATOS:        { label:'Tratos Culturais', icon:'fa-leaf',        color:'#40800C' },
            PREPARO:       { label:'Preparo de Solo',  icon:'fa-seedling',    color:'#8E44AD' },
            LINHA_AMARELA: { label:'Linha Amarela',    icon:'fa-truck-pickup',color:'#F39C12' },
            APOIO:         { label:'Apoio',            icon:'fa-truck',       color:'#E74C3C' }
        };

        // ── Calcular KPIs por categoria ───────────────────────────────────────
        const catKpis = {};
        // Equipamentos filtrados apenas das 6 categorias de frota
        const fleetEquips = tableData.filter(e => {
            const g = (e.grupo || '').toUpperCase();
            return catOrder.some(cat => {
                const grpNames = (Config.CATEGORY_MAPPING_GRUPO[cat] || []).map(x => x.toUpperCase());
                return grpNames.some(n => g.includes(n) || n.includes(g.split(' ')[0]));
            });
        });

        catOrder.forEach(cat => {
            const grpNames = (Config.CATEGORY_MAPPING_GRUPO[cat] || []).map(g => g.toUpperCase());
            const equips = fleetEquips.filter(e => {
                const g = (e.grupo || '').toUpperCase();
                return grpNames.some(n => g.includes(n) || n.includes(g.split(' ')[0]));
            });
            catKpis[cat] = {
                prod:   equips.reduce((s,e) => s + (e.horasProdutivas||0), 0),
                improd: equips.reduce((s,e) => s + (e.horasImprod||0),     0),
                manut:  equips.reduce((s,e) => s + (e.horasManut||0),       0),
                clim:   equips.reduce((s,e) => s + (e.horasClim||0),        0),
                prev:   equips.reduce((s,e) => s + (e.horasPrev||0),        0),
                equips: equips.length
            };
        });

        // KPIs globais calculados apenas da frota (6 categorias)
        const totalProd   = catOrder.reduce((s,c) => s + (catKpis[c]?.prod  || 0), 0);
        const totalImprod = catOrder.reduce((s,c) => s + (catKpis[c]?.improd || 0), 0);
        const totalManut  = catOrder.reduce((s,c) => s + (catKpis[c]?.manut  || 0), 0);
        const totalClim   = catOrder.reduce((s,c) => s + (catKpis[c]?.clim   || 0), 0);
        const totalPrev   = catOrder.reduce((s,c) => s + (catKpis[c]?.prev   || 0), 0);
        const totalGeral  = totalProd + totalImprod + totalManut + totalClim + totalPrev;
        const totalEquips = fleetEquips.length;

        const pct  = (v) => totalGeral > 0 ? (v / totalGeral * 100) : 0;
        const pctR = (v) => Math.round(pct(v));

        // ── Helpers ───────────────────────────────────────────────────────────
        // Barra GERAL (faixa Geral no topo)
        const barGlobal = (prod, improd, manut, clim, prev) => {
            const tot = prod + improd + manut + clim + prev;
            if (tot === 0) return '<div style="height:10px;background:rgba(255,255,255,.06);border-radius:5px"></div>';
            const w = v => Math.max(0, Math.round(v/tot*1000)/10);
            return `<div style="display:flex;height:10px;border-radius:5px;overflow:hidden">
                <div style="width:${w(prod)}%;background:#40800C" title="Produtivas ${fmtH(prod)}"></div>
                <div style="width:${w(improd)}%;background:#E74C3C" title="Improdutivas ${fmtH(improd)}"></div>
                <div style="width:${w(manut)}%;background:#F39C12" title="Manutenção ${fmtH(manut)}"></div>
                <div style="width:${w(clim)}%;background:#3498DB" title="Climáticas ${fmtH(clim)}"></div>
                <div style="width:${w(prev)}%;background:#8E44AD" title="Preventiva ${fmtH(prev)}"></div>
            </div>`;
        };

        // Card de equipe estilo Monit+ com rosca
        const catCard = (cat) => {
            const k   = catKpis[cat] || {};
            const cfg = catCfg[cat];
            const tot = (k.prod||0)+(k.improd||0)+(k.manut||0)+(k.clim||0)+(k.prev||0);
            const efProd  = tot > 0 ? Math.round((k.prod||0)/tot*100) : 0;
            const efColor = efProd >= 70 ? '#40800C' : efProd >= 50 ? '#F39C12' : '#E74C3C';
            const efBg    = efProd >= 70 ? 'rgba(64,128,12,.13)' : efProd >= 50 ? 'rgba(243,156,18,.13)' : 'rgba(231,76,60,.13)';
            const w = v => tot > 0 ? Math.max(0, Math.round(v/tot*1000)/10) : 0;
            const donut = this._buildDonutSVG(k.prod||0, k.improd||0, k.manut||0, k.clim||0, k.prev||0, 84);

            return `<div class="vg-card" data-cat="${cat}" onclick="window.app&&window.app.changeCategory('${cat}');window.app&&window.app._updateSidebarActive('${cat}')" title="Clique para analisar ${cfg.label}">
                <div class="vg-card-header">
                    <div class="vg-card-icon" style="background:${cfg.color}22;border:1px solid ${cfg.color}44">
                        <i class="fa-solid ${cfg.icon}" style="color:${cfg.color}"></i>
                    </div>
                    <div class="vg-card-title-group">
                        <div class="vg-card-name">${cfg.label}</div>
                        <div class="vg-card-meta">${k.equips||0} equip. · ${fmtH(tot)} total</div>
                    </div>
                    <span class="vg-card-ef" style="background:${efBg};color:${efColor}">${efProd}%</span>
                </div>
                <div class="vg-card-body">
                    <div class="vg-card-donut">${donut}</div>
                    <div class="vg-card-stats">
                        <div class="vg-stat-row"><span class="vg-stat-dot" style="background:#40800C"></span><span class="vg-stat-label">Produtivas</span><span class="vg-stat-val" style="color:#40800C">${fmtH(k.prod||0)}</span><span class="vg-stat-pct">${Math.round(w(k.prod||0))}%</span></div>
                        <div class="vg-stat-row"><span class="vg-stat-dot" style="background:#F39C12"></span><span class="vg-stat-label">Improdutivas</span><span class="vg-stat-val" style="color:#F39C12">${fmtH(k.improd||0)}</span><span class="vg-stat-pct">${Math.round(w(k.improd||0))}%</span></div>
                        <div class="vg-stat-row"><span class="vg-stat-dot" style="background:#E74C3C"></span><span class="vg-stat-label">Manutenção</span><span class="vg-stat-val" style="color:#E74C3C">${fmtH(k.manut||0)}</span><span class="vg-stat-pct">${Math.round(w(k.manut||0))}%</span></div>
                        ${(k.clim||0)>0?`<div class="vg-stat-row"><span class="vg-stat-dot" style="background:#3498DB"></span><span class="vg-stat-label">Climáticas</span><span class="vg-stat-val" style="color:#3498DB">${fmtH(k.clim)}</span><span class="vg-stat-pct">${Math.round(w(k.clim))}%</span></div>`:''}
                        ${(k.prev||0)>0?`<div class="vg-stat-row"><span class="vg-stat-dot" style="background:#8E44AD"></span><span class="vg-stat-label">Preventiva</span><span class="vg-stat-val" style="color:#8E44AD">${fmtH(k.prev)}</span><span class="vg-stat-pct">${Math.round(w(k.prev))}%</span></div>`:''}
                    </div>
                </div>
                <div class="vg-card-bar">
                    <div style="width:${w(k.prod||0)}%;background:#40800C;height:100%" title="Prod. ${Math.round(w(k.prod||0))}%"></div>
                    <div style="width:${w(k.improd||0)}%;background:#F39C12;height:100%" title="Improd. ${Math.round(w(k.improd||0))}%"></div>
                    <div style="width:${w(k.manut||0)}%;background:#E74C3C;height:100%" title="Manut. ${Math.round(w(k.manut||0))}%"></div>
                    <div style="width:${w(k.clim||0)}%;background:#3498DB;height:100%" title="Clim. ${Math.round(w(k.clim||0))}%"></div>
                    <div style="width:${w(k.prev||0)}%;background:#8E44AD;height:100%" title="Prev. ${Math.round(w(k.prev||0))}%"></div>
                </div>
                <div class="vg-card-footer"><i class="fa-solid fa-arrow-right"></i> Ver detalhes</div>
            </div>`;
        };

        // Análise inteligente
        const insights = this._generateAnaliseInteligente(catKpis, catOrder, catCfg, tableData, analyzer?.periodoInfo);
        const insightsHtml = insights.map(ins => `
            <div class="vg-insight" style="border-left:3px solid ${ins.cls==='critico'?'#E74C3C':ins.cls==='alerta'?'#F39C12':'#40800C'};background:${ins.cls==='critico'?'rgba(231,76,60,.06)':ins.cls==='alerta'?'rgba(243,156,18,.06)':'rgba(64,128,12,.06)'}">
                <span class="vg-insight-icon">${ins.icon}</span>
                <div>
                    <div class="vg-insight-title" style="color:${ins.cls==='critico'?'#E74C3C':ins.cls==='alerta'?'#F39C12':'#40800C'}">${ins.titulo}</div>
                    <div class="vg-insight-txt">${ins.txt}</div>
                </div>
            </div>`).join('');

        // Donut global
        const donutGlobal = this._buildDonutSVG(totalProd, totalImprod, totalManut, totalClim, totalPrev, 110);

        sp.innerHTML = `
        <style>
        .vg-dashboard { display:flex;flex-direction:column;gap:18px }
        .vg-hero { display:flex;gap:16px;align-items:stretch;flex-wrap:wrap }
        .vg-hero-donut { background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:22px 26px;display:flex;align-items:center;gap:22px;flex-shrink:0 }
        .vg-hero-donut-legend { display:flex;flex-direction:column;gap:9px;min-width:175px }
        .vg-hero-leg-row { display:flex;align-items:center;gap:8px;font-size:13px }
        .vg-hero-leg-dot { width:11px;height:11px;border-radius:50%;flex-shrink:0 }
        .vg-hero-leg-label { flex:1 }
        .vg-hero-leg-val { font-weight:800;font-size:14px }
        .vg-hero-leg-pct { opacity:.55;font-size:12px;margin-left:2px }
        .vg-hero-kpis { display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;flex:1 }
        .vg-hero-kpi { background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:12px;padding:18px 20px;display:flex;flex-direction:column;gap:5px;align-items:center;text-align:center }
        .vg-hero-kpi-val { font-size:26px;font-weight:900;line-height:1 }
        .vg-hero-kpi-label { font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.5px }
        .vg-hero-kpi-pct { font-size:12px;font-weight:700;margin-top:2px }
        .vg-cards-grid { display:grid;grid-template-columns:repeat(3,1fr);gap:16px }
        .vg-card { background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:14px;overflow:hidden;cursor:pointer;transition:all .2s;display:flex;flex-direction:column }
        .vg-card:hover { background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.22);transform:translateY(-2px);box-shadow:0 10px 28px rgba(0,0,0,.35) }
        .vg-card-header { display:flex;align-items:center;gap:12px;padding:16px 18px 10px }
        .vg-card-icon { width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:17px;flex-shrink:0 }
        .vg-card-title-group { flex:1;min-width:0 }
        .vg-card-name { font-size:15px;font-weight:800 }
        .vg-card-meta { font-size:11px;margin-top:2px }
        .vg-card-ef { font-size:15px;font-weight:800;padding:4px 12px;border-radius:20px;flex-shrink:0 }
        .vg-card-body { display:flex;align-items:center;gap:16px;padding:8px 18px 14px }
        .vg-card-donut { flex-shrink:0 }
        .vg-card-stats { display:flex;flex-direction:column;gap:6px;flex:1;min-width:0 }
        .vg-stat-row { display:flex;align-items:center;gap:6px;font-size:12px }
        .vg-stat-dot { width:8px;height:8px;border-radius:50%;flex-shrink:0 }
        .vg-stat-label { flex:1 }
        .vg-stat-val { font-weight:800;font-size:13px }
        .vg-stat-pct { opacity:.5;font-size:11px;width:32px;text-align:right }
        .vg-card-bar { display:flex;height:6px;width:100% }
        .vg-card-footer { padding:9px 18px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.5px;display:flex;align-items:center;gap:6px;border-top:1px solid rgba(255,255,255,.07) }
        .vg-insight { display:flex;gap:12px;padding:13px 16px;border-radius:8px;align-items:flex-start }
        .vg-insight-icon { font-size:20px;flex-shrink:0;margin-top:1px }
        .vg-insight-title { font-size:13px;font-weight:700;margin-bottom:4px }
        .vg-insight-txt { font-size:12px;line-height:1.7 }
        .vg-section-label { font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;margin-bottom:10px;display:flex;align-items:center;gap:8px }
        /* Tema claro: reduz opacidade nos labels secundários */
        body.light-theme .vg-stat-label { opacity:.6 }
        body.light-theme .vg-card-meta { opacity:.55 }
        body.light-theme .vg-card-footer { opacity:.45 }
        body.light-theme .vg-hero-leg-label { opacity:.75 }
        body.light-theme .vg-hero-kpi-label { opacity:.6 }
        body.light-theme .vg-section-label { opacity:.5 }
        /* Tema escuro: textos sempre brancos/visíveis */
        body:not(.light-theme) .vg-stat-label,
        body:not(.light-theme) .vg-card-meta,
        body:not(.light-theme) .vg-card-footer,
        body:not(.light-theme) .vg-hero-leg-label,
        body:not(.light-theme) .vg-hero-kpi-label,
        body:not(.light-theme) .vg-section-label { color:#fff;opacity:1 }
        body:not(.light-theme) .vg-hero-leg-pct,
        body:not(.light-theme) .vg-stat-pct { color:rgba(255,255,255,0.55);opacity:1 }
        .donut-pct-text { fill:#ffffff }
        .donut-sub-text { fill:rgba(255,255,255,0.5) }
        body.light-theme .donut-pct-text { fill:#111111 }
        body.light-theme .donut-sub-text { fill:rgba(0,0,0,0.45) }
        </style>

        <div class="vg-dashboard">
            <!-- ══ HERO: ROSCA GLOBAL + KPIs ══ -->
            <div class="vg-hero">
                <div class="vg-hero-donut">
                    ${donutGlobal}
                    <div>
                        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;opacity:.4;margin-bottom:10px">Toda a Frota · ${tableData.length} equip.</div>
                        <div class="vg-hero-donut-legend">
                            <div class="vg-hero-leg-row"><span class="vg-hero-leg-dot" style="background:#40800C"></span><span class="vg-hero-leg-label">Produtivas</span><span class="vg-hero-leg-val" style="color:#40800C">${fmtH(totalProd)}</span><span class="vg-hero-leg-pct">${pctR(totalProd)}%</span></div>
                            <div class="vg-hero-leg-row"><span class="vg-hero-leg-dot" style="background:#F39C12"></span><span class="vg-hero-leg-label">Improdutivas</span><span class="vg-hero-leg-val" style="color:#F39C12">${fmtH(totalImprod)}</span><span class="vg-hero-leg-pct">${pctR(totalImprod)}%</span></div>
                            <div class="vg-hero-leg-row"><span class="vg-hero-leg-dot" style="background:#E74C3C"></span><span class="vg-hero-leg-label">Manutenção</span><span class="vg-hero-leg-val" style="color:#E74C3C">${fmtH(totalManut)}</span><span class="vg-hero-leg-pct">${pctR(totalManut)}%</span></div>
                            ${totalClim>0?`<div class="vg-hero-leg-row"><span class="vg-hero-leg-dot" style="background:#3498DB"></span><span class="vg-hero-leg-label">Climáticas</span><span class="vg-hero-leg-val" style="color:#3498DB">${fmtH(totalClim)}</span><span class="vg-hero-leg-pct">${pctR(totalClim)}%</span></div>`:''}
                            ${totalPrev>0?`<div class="vg-hero-leg-row"><span class="vg-hero-leg-dot" style="background:#8E44AD"></span><span class="vg-hero-leg-label">Preventiva</span><span class="vg-hero-leg-val" style="color:#8E44AD">${fmtH(totalPrev)}</span><span class="vg-hero-leg-pct">${pctR(totalPrev)}%</span></div>`:''}
                            <div class="vg-hero-leg-row" style="margin-top:4px;border-top:1px solid rgba(255,255,255,.07);padding-top:6px"><span class="vg-hero-leg-label" style="opacity:.4">Total registrado</span><span class="vg-hero-leg-val" style="opacity:.6">${fmtH(totalGeral)}</span></div>
                        </div>
                    </div>
                </div>
                <div class="vg-hero-kpis">
                    <div class="vg-hero-kpi" style="border-left:3px solid #40800C">
                        <div class="vg-hero-kpi-val" style="color:#40800C">${fmtH(totalProd)}</div>
                        <div class="vg-hero-kpi-label">Horas Produtivas</div>
                        <div class="vg-hero-kpi-pct" style="color:#40800C">${pctR(totalProd)}% do total</div>
                    </div>
                    <div class="vg-hero-kpi" style="border-left:3px solid #F39C12">
                        <div class="vg-hero-kpi-val" style="color:#F39C12">${fmtH(totalImprod)}</div>
                        <div class="vg-hero-kpi-label">Improdutivas</div>
                        <div class="vg-hero-kpi-pct" style="color:#F39C12">${pctR(totalImprod)}% do total</div>
                    </div>
                    <div class="vg-hero-kpi" style="border-left:3px solid #E74C3C">
                        <div class="vg-hero-kpi-val" style="color:#E74C3C">${fmtH(totalManut)}</div>
                        <div class="vg-hero-kpi-label">Manutenção</div>
                        <div class="vg-hero-kpi-pct" style="color:#E74C3C">${pctR(totalManut)}% do total</div>
                    </div>
                    ${totalClim>0?`<div class="vg-hero-kpi" style="border-left:3px solid #3498DB">
                        <div class="vg-hero-kpi-val" style="color:#3498DB">${fmtH(totalClim)}</div>
                        <div class="vg-hero-kpi-label">Climáticas</div>
                        <div class="vg-hero-kpi-pct" style="color:#3498DB">${pctR(totalClim)}% do total</div>
                    </div>`:''}
                    ${totalPrev>0?`<div class="vg-hero-kpi" style="border-left:3px solid #8E44AD">
                        <div class="vg-hero-kpi-val" style="color:#8E44AD">${fmtH(totalPrev)}</div>
                        <div class="vg-hero-kpi-label">Preventiva</div>
                        <div class="vg-hero-kpi-pct" style="color:#8E44AD">${pctR(totalPrev)}% do total</div>
                    </div>`:''}
                    <div class="vg-hero-kpi" style="border-left:3px solid rgba(255,255,255,.2)">
                        <div class="vg-hero-kpi-val">${totalEquips}</div>
                        <div class="vg-hero-kpi-label">Equipamentos Únicos</div>
                        <div class="vg-hero-kpi-pct" style="opacity:.4">${fmtH(totalGeral)} registrado</div>
                    </div>
                </div>
            </div>

            <!-- ══ CARDS POR EQUIPE ══ -->
            <div>
                <div class="vg-section-label"><i class="fa-solid fa-layer-group"></i> Equipes da Frota — clique para detalhar</div>
                <div class="vg-cards-grid">
                    ${catOrder.map(c => catCard(c)).join('')}
                </div>
            </div>

            <!-- ══ ANÁLISE INTELIGENTE ══ -->
            <div class="panel sp-panel" style="padding:0">
                <div class="panel-header" style="margin-bottom:0">
                    <h3><i class="fa-solid fa-brain" style="color:#8E44AD;margin-right:8px"></i>🧠 Análise Inteligente — Visão Executiva</h3>
                    <p class="panel-subtitle">Diagnóstico automático com base nos dados filtrados</p>
                </div>
                <div style="padding:14px;display:flex;flex-direction:column;gap:10px">
                    ${insightsHtml || '<div style="opacity:.4;font-size:12px;padding:8px">Sem dados suficientes para análise.</div>'}
                </div>
            </div>
        </div>`;

        let biTip = document.getElementById('vgBiTooltip');
        if (!biTip) { biTip = document.createElement('div'); biTip.id='vgBiTooltip'; biTip.className='vg-bi-tooltip'; document.body.appendChild(biTip); }
        sp.querySelectorAll('.vg-card[data-cat]').forEach(card => {
            const cat=card.dataset.cat, k=catKpis[cat], cfg=catCfg[cat];
            if(!k||!cfg) return;
            const tot=(k.prod||0)+(k.improd||0)+(k.manut||0)+(k.clim||0)+(k.prev||0);
            if(tot===0) return;
            const pP=tot>0?(k.prod||0)/tot*100:0, pI=tot>0?(k.improd||0)/tot*100:0;
            const pM=tot>0?(k.manut||0)/tot*100:0, pC=tot>0?(k.clim||0)/tot*100:0;
            const fH=v=>Utils.formatNumber(v,1)+'h';
            let dc,dt;
            if(pP>=70){dc='bom';dt=`✅ Meta atingida! ${pP.toFixed(1)}% produtivo.`;}
            else if(pP>=52){const d=((70/100*tot)-(k.prod||0)).toFixed(0);dc='alerta';dt=`⚠️ ${pP.toFixed(1)}% — faltam ~${d}h para meta.`;}
            else{const d=((70/100*tot)-(k.prod||0)).toFixed(0);dc='critico';dt=`🚨 CRÍTICO: ${pP.toFixed(1)}%. Deficit ~${d}h.`;}
            const al=[];
            if(pI>40)al.push(`🔴 Improdutividade: ${pI.toFixed(1)}% (${fH(k.improd||0)})`);
            if(pM>15)al.push(`🔧 Manutenção: ${pM.toFixed(1)}% — meta ≤15%`);
            if(pC>5)al.push(`🌧 Perdas climáticas: ${pC.toFixed(1)}%`);
            al.push(`📊 Média/equip.: ${fH((k.prod||0)/(k.equips||1))} produtivas`);
            const html=`<div class="bi-title"><i class="fa-solid ${cfg.icon}" style="color:${cfg.color}"></i><span style="color:${cfg.color};margin-left:6px">${cfg.label}</span><span style="opacity:.4;font-size:10px;margin-left:6px">${k.equips||0} equip. · ${fH(tot)}</span></div>
                <div class="bi-kpi-row">
                    <div class="bi-kpi"><span class="bi-kpi-val" style="color:#40800C">${pP.toFixed(1)}%</span><span class="bi-kpi-lbl">Produtivo</span></div>
                    <div class="bi-kpi"><span class="bi-kpi-val" style="color:#F39C12">${pI.toFixed(1)}%</span><span class="bi-kpi-lbl">Improdutivo</span></div>
                    <div class="bi-kpi"><span class="bi-kpi-val" style="color:#E74C3C">${pM.toFixed(1)}%</span><span class="bi-kpi-lbl">Manutenção</span></div>
                    ${pC>0?`<div class="bi-kpi"><span class="bi-kpi-val" style="color:#3498DB">${pC.toFixed(1)}%</span><span class="bi-kpi-lbl">Climático</span></div>`:''}
                </div>
                <div class="bi-diag ${dc}">${dt}</div>
                ${al.length?`<ul style="margin:6px 0 0;padding-left:14px;font-size:10px;line-height:1.9">${al.map(a=>`<li>${a}</li>`).join('')}</ul>`:''}`;
            const pos=e=>{const tw=biTip.offsetWidth||360,left=e.clientX+20+tw>window.innerWidth-10?e.clientX-tw-12:e.clientX+20;biTip.style.left=Math.max(8,left)+'px';biTip.style.top=Math.min(e.clientY-20,window.innerHeight-340)+'px';};
            card.addEventListener('mouseenter',e=>{biTip.innerHTML=html;biTip.classList.add('visible');pos(e);});
            card.addEventListener('mousemove',e=>pos(e));
            card.addEventListener('mouseleave',()=>biTip.classList.remove('visible'));
        });
    }

    renderFilterButtons(opsList, analyzer) {
        const container = document.getElementById('operationFilters');
        container.innerHTML = '';
        const mk = (label, cb, active, title) => {
            const b = document.createElement('button');
            b.className = 'filter-btn' + (active ? ' active' : '');
            b.textContent = label;
            if (title) b.title = title;
            b.onclick = cb;
            return b;
        };

        const applyOpFilter = (descOperacao, activeBtn) => {
            container.querySelectorAll('.filter-btn').forEach(x => x.classList.remove('active'));
            if (activeBtn) activeBtn.classList.add('active');
            const r = analyzer.filterByOperation(descOperacao);
            this._lastChartData = r.chartData;
            this._activeEquip   = null;
            this.updateKPIs(r.kpis);
            if (!r.chartData || r.chartData.length === 0) {
                const wrapper = document.getElementById('chartWrapper');
                const titleEl = document.getElementById('chartTitle');
                if (titleEl) titleEl.textContent = descOperacao === 'TODAS' ? 'Sem dados para o período' : `Sem dados: ${descOperacao}`;
                if (wrapper) wrapper.style.height = '140px';
                if (this.chart) { this.chart.destroy(); this.chart = null; }
                const canvas = document.getElementById('chartMain');
                if (canvas) { const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, canvas.width, canvas.height); }
            } else {
                this.drawRaceChart(r.chartData);
            }
            this.updateTable(r.tableData, null, analyzer);
            this._resetTableHeader();
        };

        const allBtn = mk('TODAS', () => applyOpFilter('TODAS', allBtn), true);
        container.appendChild(allBtn);

        const EXCLUIR_FILTRO = ['MANOBRA TPL'];
        opsList
            .filter(op => !EXCLUIR_FILTRO.includes((op.descricao || '').toUpperCase()))
            .forEach(op => {
                const b = mk(op.descricao, () => applyOpFilter(op.descricao, b),
                             false, op.codigo ? 'Cód: ' + op.codigo : '');
                container.appendChild(b);
            });
    }

    _resetTableHeader() {
        document.getElementById('tableTitle').textContent  = 'Detalhamento da Frota';
        document.getElementById('btnClearEquip').style.display = 'none';
    }

    // ──────────────────────────────────────────────────────────────────────────
    // GRÁFICO DE CORRIDA
    // ──────────────────────────────────────────────────────────────────────────
    drawRaceChart(chartData) {
        const canvas  = document.getElementById('chartMain');
        const wrapper = document.getElementById('chartWrapper');
        const ctx     = canvas.getContext('2d');
        if (this.chart) { this.chart.destroy(); this.chart = null; }
        if (!chartData || chartData.length === 0) {
            document.getElementById('chartTitle').textContent = 'Sem dados para exibir';
            wrapper.style.height = '180px';
            return;
        }
        document.getElementById('chartTitle').textContent = 'Performance por Equipamento';
        const dynH = Math.max(280, chartData.length * 36 + 100);
        wrapper.style.height = dynH + 'px';
        const data   = [...chartData];
        const ORDER  = Config.STATUS_ORDER;
        const CLRS   = Config.COLORS.STATUS;
        const LABELS = { PRODUTIVAS:'Produtivas', IMPRODUTIVAS:'Improdutivas', MANUTENCAO:'Manutenção',
                         CLIMATICO:'Climáticas', PREVENTIVA:'Preventiva', INDETERMINADO:'Indeterminado' };
        const dark      = !document.body.classList.contains('light-theme');
        const textColor = dark ? '#94a3b8' : '#1e293b';
        const gridColor = dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
        const datasets  = ORDER.map(key => ({
            label: LABELS[key], data: data.map(d => parseFloat((d.breakdown[key]||0).toFixed(2))),
            backgroundColor: CLRS[key], borderRadius: 2, _key: key
        }));
        this._lastChartData = data;
        this.chart = new Chart(ctx, {
            type: 'bar',
            data: { labels: data.map(d => d.id), datasets },
            options: {
                indexAxis: 'y', responsive: true, maintainAspectRatio: false,
                onClick: (evt, elements) => {
                    if (elements.length === 0) {
                        if (this._activeEquip) { this._activeEquip=null; this._highlightBars(null,data); if(this._onEquipClick) this._onEquipClick(null); }
                        return;
                    }
                    const eq = data[elements[0].index];
                    const already = this._activeEquip === eq.id;
                    if (already) { this._activeEquip=null; this._highlightBars(null,data); if(this._onEquipClick) this._onEquipClick(null); }
                    else { this._activeEquip=eq.id; this._highlightBars(eq.id,data); if(this._onEquipClick) this._onEquipClick(eq.id); }
                },
                onHover: (evt,els) => { evt.native.target.style.cursor = els.length?'pointer':'default'; },
                scales: {
                    x: { stacked:true, position:'top', ticks:{color:textColor,font:{size:11},callback:v=>v===0?'':Utils.formatNumber(v,0)+'h'}, grid:{color:gridColor} },
                    y: { stacked:true, ticks:{color:textColor,font:{size:11,weight:'600'}}, grid:{color:gridColor} }
                },
                plugins: {
                    legend: { position:'bottom', labels:{color:textColor,boxWidth:12,padding:16,font:{size:11}} },
                    tooltip: {
                        callbacks: {
                            title: ctx => { const d=data[ctx[0].dataIndex]; return d.id+'  '+d.desc; },
                            label: ctx => {
                                const val=ctx.parsed.x; if(!val||val<0.01) return null;
                                const d=data[ctx.dataIndex];
                                const tot=Object.values(d.breakdown).reduce((s,v)=>s+v,0);
                                const pct=tot>0?((val/tot)*100).toFixed(1):'0.0';
                                return '  '+ctx.dataset.label+': '+Utils.formatNumber(val,1)+'h  ('+pct+'%)';
                            },
                            afterBody: ctx => {
                                const d=data[ctx[0].dataIndex];
                                const tot=Object.values(d.breakdown).reduce((s,v)=>s+v,0);
                                return ['─────────────────','Total: '+Utils.formatNumber(tot,1)+'h'];
                            }
                        }
                    }
                }
            }
        });
    }

    _highlightBars(equipId, data) {
        if (!this.chart) return;
        this.chart.data.datasets.forEach(ds => {
            const orig = Config.COLORS.STATUS[ds._key] || '#999';
            ds.backgroundColor = equipId===null ? orig : data.map(d=>d.id===equipId?orig:orig+'33');
        });
        this.chart.update('none');
    }

    // ──────────────────────────────────────────────────────────────────────────
// ──────────────────────────────────────────────────────────────────────────
// TABELA PADRÃO (com ênfase na meta atingida)
// ──────────────────────────────────────────────────────────────────────────
updateTable(equipList, highlightId, analyzer) {
    const tbody = document.querySelector('#tableEquipamentos tbody');
    tbody.innerHTML = '';
    if (!equipList || equipList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" class="empty-cell"><i class="fa-solid fa-magnifying-glass" style="display:block;font-size:22px;margin-bottom:10px;opacity:.3"></i>Nenhum dado para exibir</td></tr>';
        return;
    }
    equipList.forEach(eq => {
        const isHL    = highlightId && eq.id === highlightId;
        const efOp    = eq.efOperacional || 0;
        const efCal   = eq.efCalendario  || 0;
        const efCalDisplay = efCal > 100 ? 100 : efCal;
        
        // ENFASE NA META: cores e ícones mais expressivos
        let efColor, efIcon, efLabel, efClass, metaStatus;
        
        if (efCal >= 100) {
            efColor = '#1a7a3e'; // verde escuro (atingiu ou superou a meta)
            efIcon = 'fa-trophy';
            efLabel = Utils.formatNumber(efCal,0) + '% ✓ META ATINGIDA';
            efClass = 'meta-atingida';
            metaStatus = '🏆 Meta Atingida!';
        } else if (efCal >= 90) {
            efColor = '#40800C'; // verde (muito próximo da meta)
            efIcon = 'fa-circle-check';
            efLabel = Utils.formatNumber(efCal,0) + '% cal.';
            efClass = 'meta-proxima';
            metaStatus = '✓ Quase na meta';
        } else if (efCal >= 70) {
            efColor = '#F39C12'; // laranja (bom desempenho)
            efIcon = 'fa-arrow-trend-up';
            efLabel = Utils.formatNumber(efCal,0) + '% cal.';
            efClass = 'meta-boa';
            metaStatus = '📈 Bom desempenho';
        } else if (efCal >= 50) {
            efColor = '#F39C12'; // laranja (desempenho médio)
            efIcon = 'fa-minus';
            efLabel = Utils.formatNumber(efCal,0) + '% cal.';
            efClass = 'meta-media';
            metaStatus = '➖ Desempenho médio';
        } else {
            efColor = '#E74C3C'; // vermelho (abaixo da meta)
            efIcon = 'fa-arrow-trend-down';
            efLabel = Utils.formatNumber(efCal,0) + '% cal.';
            efClass = 'meta-baixa';
            metaStatus = '📉 Abaixo da meta';
        }

        const diasTrabalhados = eq.diasTrabalhados || 0;
        const diasNaoTrabalhados = eq.diasNaoTrabalhados || 0;
        const diasPeriodo = eq.diasPeriodo || 1;
        const hrsPorTurno = eq.hrsDisponiveisPorDia || 4.3;
        const metaHoras = eq.metaHoras || (diasTrabalhados * hrsPorTurno);
        
        // Tooltip explicativo detalhado com ênfase na meta
        const tooltipEf = 
            '🏆 ' + metaStatus + '\n\n' +
            '📊 Eficiência Operacional: ' + Utils.formatNumber(efOp,1) + '%\n' +
            '   = ' + Utils.formatNumber(eq.horasProdutivas,1) + 'h prod / ' + Utils.formatNumber(eq.totalHrs,1) + 'h reg\n\n' +
            '📅 Eficiência no Turno: ' + Utils.formatNumber(efCal,1) + '%\n' +
            '   = ' + Utils.formatNumber(eq.horasProdutivas,1) + 'h prod / ' + Utils.formatNumber(metaHoras,1) + 'h meta\n\n' +
            '📆 Dias no período: ' + diasPeriodo + '\n' +
            '   ✓ ' + diasTrabalhados + ' dias trabalhados\n' +
            '   ✗ ' + diasNaoTrabalhados + ' dias sem operação\n' +
            '   ⏱️ ' + hrsPorTurno.toFixed(1) + 'h por turno (turno ' + (eq.turnoSelecionado || 1) + 'T)\n\n' +
            (efCal >= 100 ? '🎉 PARABÉNS! Meta atingida!' : efCal >= 90 ? '👍 Muito bom, quase na meta!' : '💪 Continue melhorando!');
        
        const tr = document.createElement('tr');
        if (isHL) tr.style.background = 'rgba(64,128,12,0.1)';
        
        // Adiciona classe especial para meta atingida
        if (efCal >= 100) {
            tr.classList.add('meta-atingida-row');
        }
        
        const hrs = (h) => h > 0 
            ? '<span class="hrs-val">' + Utils.formatNumber(h,1) + 'h</span>' 
            : '<span class="hrs-zero">—</span>';
        
        // Ícone de troféu ou destaque visual
        const statusIcon = efCal >= 100 ? '🏆' : (efCal >= 90 ? '✓' : '');
        
        tr.innerHTML =
            '<td><span class="equip-badge">' + eq.id + '</span></td>' +
            '<td><span title="' + eq.desc + '">' + Utils.truncateText(eq.desc, 25) + ' ' + statusIcon + '</span></td>' +
            '<td><span class="group-tag">' + (eq.grupo || '-') + '</span></td>' +
            '<td class="text-right mono fw">' + Utils.formatNumber(eq.totalHrs, 1) + 'h</td>' +
            '<td class="text-right prod-cell">' + hrs(eq.horasProdutivas) + '</td>' +
            '<td class="text-right improd-cell">' + hrs(eq.horasImprod) + '</td>' +
            '<td class="text-right manut-cell">' + hrs(eq.horasManut) + '</td>' +
            '<td class="text-right clim-cell">' + hrs(eq.horasClim) + '</td>' +
            '<td class="text-center"><i class="fa-solid ' + efIcon + '" style="color:' + efColor + '; ' + (efCal >= 100 ? 'font-size:18px;' : '') + '"></i></td>' +
            '<td><div class="eff-cell" title="' + tooltipEf + '"><div class="eff-stack">' +
                '<div class="eff-main"><span class="mono eff-pct" style="color:' + efColor + ';font-weight:' + (efCal >= 100 ? '900' : '800') + ';font-size:' + (efCal >= 100 ? '16px' : '14px') + '">' + Utils.formatNumber(efOp, 0) + '%</span><span class="eff-label">oper.</span></div>' +
                '<div class="eff-cal"><span class="mono" style="color:' + (efCal >= 100 ? efColor : 'var(--text-secondary)') + ';font-size:' + (efCal >= 100 ? '11px' : '10px') + ';font-weight:' + (efCal >= 100 ? '700' : '400') + '">' + efLabel + '</span></div>' +
            '</div><div class="eff-track">' +
                '<div class="eff-fill" style="width:' + Math.min(efOp, 100) + '%;background:' + efColor + '"></div>' +
                '<div class="eff-fill-cal" style="width:' + Math.min(efCalDisplay, 100) + '%;background:' + efColor + '33"></div>' +
            '</div></div></td>';
        tbody.appendChild(tr);
    });
}

    // ──────────────────────────────────────────────────────────────────────────
    // ABA: SEM APONTAMENTO — v4.0 Analítico Executivo
    // ──────────────────────────────────────────────────────────────────────────
    renderSemApontamento(d, filtroGrupo) {
        this._semApontDataFull = d;  // cache para filtro
        const sp = document.getElementById('specialPanel');

        // Filtro de grupo — mantém todas as equipes visíveis, filtra apenas a exibição
        const grupoAtivo = filtroGrupo || 'Todos';
        // Não filtra d.porGrupo — mostra todos sempre. Filtra apenas a lista de equipamentos e operadores
        const porEquip    = grupoAtivo === 'Todos' ? d.porEquip    : d.porEquip.filter(e => e.grupo === grupoAtivo);
        const porOperador = grupoAtivo === 'Todos' ? d.porOperador : d.porOperador.filter(o => o.grupos && o.grupos.includes(grupoAtivo));
        const porGrupo    = d.porGrupo; // sempre todos
        const totalHrs    = grupoAtivo === 'Todos' ? d.totalHrs : porEquip.reduce((s,e)=>s+e.totalHrs,0);
        const totalReg    = grupoAtivo === 'Todos' ? d.totalReg : porEquip.reduce((s,e)=>s+e.ocorrencias,0);
        const dView = { ...d, porEquip, porOperador, porGrupo, totalHrs, totalReg };

        const allGrupos = ['Todos', ...([...new Set(d.porEquip.map(e=>e.grupo).filter(Boolean))].sort())];
        const filterBarHtml = `<div class="filter-section" style="margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.07)">
            <span style="font-size:11px;opacity:.5;margin-right:10px;font-weight:600;text-transform:uppercase">Equipe:</span>
            ${allGrupos.map(g => `<button class="filter-btn semp-grp-btn${g === grupoAtivo ? ' active' : ''}" data-grupo="${g}">${g}</button>`).join('')}
        </div>`;

        const totalGeral  = dView.totalHrs;
        const maxOpHrs    = dView.porOperador[0]?.totalHrs || 1;
        const maxEquipHrs = dView.porEquip[0]?.totalHrs    || 1;

        // Métricas derivadas
        const opRecorrentes  = dView.porOperador.filter(o => o.ocorrencias >= 3).length;
        const gruposCriticos = dView.porGrupo.filter(g => totalGeral > 0 && (g.totalHrs/totalGeral) > 0.20).length;
        const custoOpSemAp = (() => {
            try { const f=JSON.parse(localStorage.getItem('agro_financial_config')||'{}');
                  return f.CUSTO_HORA_OPERADOR || Config.FINANCIAL.CUSTO_HORA_OPERADOR || 35; }
            catch(e){ return 35; }
        })();
        const impactoFinBruto = totalGeral * custoOpSemAp;
        const nivelRisco = totalGeral > 500 ? 'CRÍTICO' : totalGeral > 200 ? 'ALTO' : totalGeral > 80 ? 'MÉDIO' : 'BAIXO';
        const corRisco   = nivelRisco==='CRÍTICO'?'#E74C3C':nivelRisco==='ALTO'?'#F39C12':nivelRisco==='MÉDIO'?'#F39C12':'#27AE60';

        sp.innerHTML = filterBarHtml + `
        <!-- ── KPI HERO ── -->
        <div class="sp-hero-section">
            <div class="sp-hero-kpi" style="border-left:4px solid #E74C3C">
                <div class="sp-hero-icon" style="color:#E74C3C"><i class="fa-solid fa-circle-exclamation"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val">${Utils.formatNumber(totalGeral,0)}h</div>
                    <div class="sp-hero-label">Total Hrs s/ Apontamento</div>
                    <div class="sp-hero-sub">${dView.totalReg} registros — ${dView.porEquip.length} equip. afetados</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid ${corRisco}">
                <div class="sp-hero-icon" style="color:${corRisco}"><i class="fa-solid fa-shield-halved"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:${corRisco}">${nivelRisco}</div>
                    <div class="sp-hero-label">Nível de Risco</div>
                    <div class="sp-hero-sub">${opRecorrentes} operador(es) com 3+ ocorrências</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #8E44AD">
                <div class="sp-hero-icon" style="color:#8E44AD"><i class="fa-solid fa-sack-dollar"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:#8E44AD;font-size:18px">${Config.formatCurrency(impactoFinBruto)}</div>
                    <div class="sp-hero-label">Impacto Financeiro Est.</div>
                    <div class="sp-hero-sub">${Utils.formatNumber(totalGeral,0)}h × R$${custoOpSemAp}/h operador</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #F39C12">
                <div class="sp-hero-icon" style="color:#F39C12"><i class="fa-solid fa-layer-group"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:#F39C12">${gruposCriticos}</div>
                    <div class="sp-hero-label">Grupo(s) Crítico(s)</div>
                    <div class="sp-hero-sub">com &gt;20% do total de s/ apontamento</div>
                </div>
            </div>
        </div>

        <!-- ── RANKINGS DUPLOS: PIORES × MELHORES ── -->
        <div class="sp-grid-2" style="margin-top:16px">

            <!-- TOP PIORES OPERADORES -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <div>
                        <h3><i class="fa-solid fa-ranking-star" style="color:#E74C3C;margin-right:8px"></i>🔴 Top 10 Operadores — Maior S/ Apontamento</h3>
                        <p class="panel-subtitle">Foco para acompanhamento, treinamento e medidas disciplinares</p>
                    </div>
                    <span class="chart-hint"><i class="fa-solid fa-circle-info"></i> Exclui Motorista Genérico</span>
                </div>
                <div class="table-container">
                    <table class="glass-table sem-ap-table">
                        <thead><tr>
                            <th style="width:32px">#</th>
                            <th>Operador</th>
                            <th class="text-right" title="Horas registradas como S/ Apontamento.
Fórmula: soma das HRS OPERACIONAIS com código de operação S/ Apontamento.
Quanto maior, mais impacto operacional e financeiro.">Hrs S/ Apt. ⓘ</th>
                            <th style="min-width:130px" title="Participação deste operador no total de horas S/ Apontamento do período.
Fórmula: Hrs operador ÷ Total geral × 100%
Operadores com >5% merecem atenção prioritária.">% do total ⓘ</th>
                            <th class="text-right" title="Número de registros individuais sem apontamento.
3+ ocorrências = padrão comportamental (não erro pontual).
Requer intervenção direta do supervisor.">Ocorr. ⓘ</th>
                            <th class="text-right" title="Quantidade de equipamentos diferentes onde este operador gerou S/ Apontamento.
Alto número pode indicar operador em rota, não fixo.">Equip. ⓘ</th>
                        </tr></thead>
                        <tbody>
                            ${dView.porOperador.slice(0,10).map((op, i) => {
                                const pct      = totalGeral > 0 ? (op.totalHrs/totalGeral*100) : 0;
                                const medalha  = i===0?'🥇':i===1?'🥈':i===2?'🥉':'';
                                const barColor = i<3 ? '#E74C3C' : i<6 ? '#F39C12' : '#64748b';
                                const badge    = pct>20 ? `<span class="status-pill pill-red" style="font-size:9px">CRÍTICO</span>` : pct>10 ? `<span class="status-pill pill-orange" style="font-size:9px">ALTO</span>` : '';
                                return `<tr style="background:${i<3?'rgba(231,76,60,0.05)':''}">
                                    <td><span class="rank-num ${i<3?'rank-top':''}" style="font-size:${i<3?'16px':'12px'}">${medalha||i+1}</span></td>
                                    <td>
                                        <div style="font-weight:600;font-size:12px">${Utils.truncateText(op.nome,24)}</div>
                                        <div style="font-size:10px;opacity:.6">Cód: ${op.cod} · ${Utils.truncateText(op.grupos,18)}</div>
                                    </td>
                                    <td class="text-right"><span class="hrs-badge-red">${Utils.formatNumber(op.totalHrs,1)}h</span></td>
                                    <td>
                                        <div class="pct-bar-wrap">
                                            <div class="pct-bar-track"><div class="pct-bar-fill" style="width:${Math.min(pct*3,100)}%;background:${barColor}"></div></div>
                                            <span class="pct-bar-label" style="color:${barColor}">${Utils.formatNumber(pct,1)}%</span>
                                        </div>
                                        ${badge}
                                    </td>
                                    <td class="text-right mono">${op.ocorrencias}</td>
                                    <td class="text-right mono">${op.equipamentos}</td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- TOP PIORES EQUIPAMENTOS -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <div>
                        <h3><i class="fa-solid fa-tractor" style="color:#E74C3C;margin-right:8px"></i>🔝 Top 10 Equipamentos — Maior Impacto</h3>
                        <p class="panel-subtitle">Equipamentos com maior acúmulo de horas não registradas</p>
                    </div>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr>
                            <th style="width:32px">#</th>
                            <th>Equipamento</th>
                            <th class="text-right" title="Total de horas sem apontamento neste equipamento no período.
Inclui todos os operadores que usaram a máquina.">Hrs S/ Apt. ⓘ</th>
                            <th style="min-width:130px" title="Proporção visual em relação ao equipamento com mais horas S/ Apontamento.
100% = maior impacto; não é % do total geral.">Proporção ⓘ</th>
                            <th class="text-right" title="Quantidade de registros individuais S/ Apontamento neste equipamento.">Ocorr. ⓘ</th>
                        </tr></thead>
                        <tbody>
                            ${dView.porEquip.slice(0,10).map((eq, i) => {
                                const pct        = maxEquipHrs > 0 ? (eq.totalHrs/maxEquipHrs*100) : 0;
                                const alertColor = pct > 75 ? '#E74C3C' : pct > 40 ? '#F39C12' : '#64748b';
                                const medalha    = i===0?'🥇':i===1?'🥈':i===2?'🥉':'';
                                return `<tr style="background:${i<3?'rgba(231,76,60,0.04)':''}">
                                    <td><span class="rank-num ${i<3?'rank-top':''}" style="font-size:${i<3?'16px':'12px'}">${medalha||i+1}</span></td>
                                    <td>
                                        <div style="font-weight:600;font-size:12px">${Utils.truncateText(eq.desc,24)}</div>
                                        <div style="display:flex;gap:4px;margin-top:2px">
                                            <span class="equip-badge" style="font-size:9px">${eq.id}</span>
                                            <span class="group-tag" style="font-size:9px">${eq.grupo}</span>
                                        </div>
                                    </td>
                                    <td class="text-right"><span style="color:${alertColor};font-weight:700">${Utils.formatNumber(eq.totalHrs,1)}h</span></td>
                                    <td>
                                        <div class="pct-bar-wrap">
                                            <div class="pct-bar-track"><div class="pct-bar-fill" style="width:${Math.min(pct,100)}%;background:${alertColor}"></div></div>
                                        </div>
                                    </td>
                                    <td class="text-right mono">${eq.ocorrencias}</td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>

        <!-- ── ANÁLISE POR GRUPO + DIAGNÓSTICO ── -->
        <div class="sp-grid-3" style="margin-top:16px">

            <!-- POR GRUPO -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-layer-group" style="color:#F39C12;margin-right:8px"></i>Distribuição por Grupo de Frota</h3>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr><th>Grupo</th><th class="text-right">Horas</th><th>% do Total</th></tr></thead>
                        <tbody>
                            ${dView.porGrupo.map(g => {
                                const pct      = totalGeral > 0 ? (g.totalHrs/totalGeral*100) : 0;
                                const barColor = pct > 25 ? '#E74C3C' : pct > 15 ? '#F39C12' : '#64748b';
                                const badge    = pct>25?`<span class="status-pill pill-red" style="font-size:9px;margin-left:4px">CRÍTICO</span>`:
                                                 pct>15?`<span class="status-pill pill-orange" style="font-size:9px;margin-left:4px">ALTO</span>`:'';
                                return `<tr>
                                    <td><span class="group-tag">${g.grupo}</span>${badge}</td>
                                    <td class="text-right"><b style="color:${barColor}">${Utils.formatNumber(g.totalHrs,0)}h</b></td>
                                    <td>
                                        <div class="pct-bar-wrap">
                                            <div class="pct-bar-track"><div class="pct-bar-fill" style="width:${Math.min(pct*3.5,100)}%;background:${barColor}"></div></div>
                                            <span class="pct-bar-label">${Utils.formatNumber(pct,0)}%</span>
                                        </div>
                                    </td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- DIAGNÓSTICO DE CAUSA + PLANO DE AÇÃO -->
            <div class="panel sp-panel" style="grid-column:span 2">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-stethoscope" style="color:#8E44AD;margin-right:8px"></i>Diagnóstico &amp; Plano de Ação</h3>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:16px">

                    <!-- DIAGNÓSTICO -->
                    <div>
                        <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.5;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,.07)">💡 Causa Raiz Provável</div>
                        <div class="sp-insight-item">
                            <span class="sp-insight-icon" style="color:#E74C3C">⚠️</span>
                            <div><b>Falha de disciplina operacional:</b> Operadores recorrentes (&ge;3 ocorrências) indicam comportamento padrão, não erro pontual. Requer intervenção direta do supervisor.</div>
                        </div>
                        <div class="sp-insight-item">
                            <span class="sp-insight-icon" style="color:#F39C12">🖥️</span>
                            <div><b>Problema sistêmico de apontamento:</b> Concentração em turnos de troca pode indicar falha na interface do sistema TPL em campo, não apenas falta de disciplina.</div>
                        </div>
                        <div class="sp-insight-item">
                            <span class="sp-insight-icon" style="color:#3498DB">📚</span>
                            <div><b>Lacuna de treinamento:</b> Operadores com menos tempo no cargo tendem a concentrar mais ocorrências. Revisar processo de integração.</div>
                        </div>
                        <div class="sp-insight-item">
                            <span class="sp-insight-icon" style="color:#8E44AD">🔒</span>
                            <div><b>Gargalo administrativo:</b> Aprovação tardia de apontamentos pelos supervisores abre janela para inconsistências retroativas.</div>
                        </div>
                    </div>

                    <!-- PLANO DE AÇÃO -->
                    <div>
                        <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.5;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,.07)">🗺 Plano de Ação por Nível</div>
                        <div class="sp-action-level" style="border-left:3px solid #F39C12">
                            <div class="sp-action-title" style="color:#F39C12">⚙️ Tático — 7 dias</div>
                            <div class="sp-action-item">Notificar os operadores com maior índice via supervisor</div>
                            <div class="sp-action-item">Auditoria retroativa dos equipamentos mais impactados</div>
                            <div class="sp-action-item">Bloquear abastecimento sem apontamento ativo</div>
                        </div>
                        <div class="sp-action-level" style="border-left:3px solid #3498DB;margin-top:10px">
                            <div class="sp-action-title" style="color:#3498DB">📋 Gerencial — 30 dias</div>
                            <div class="sp-action-item">Reciclagem obrigatória para operadores com 3+ ocorrências</div>
                            <div class="sp-action-item">Meta de máx. 5% s/ apontamento por grupo — bonificação atrelada</div>
                            <div class="sp-action-item">Prazo máximo de aprovação supervisão: 24h</div>
                        </div>
                        <div class="sp-action-level" style="border-left:3px solid #8E44AD;margin-top:10px">
                            <div class="sp-action-title" style="color:#8E44AD">🏛 Estratégico — 90 dias</div>
                            <div class="sp-action-item">Tablet/app integrado TPL direto na cabine do equipamento</div>
                            <div class="sp-action-item">Dashboard de conformidade em tempo real para supervisores</div>
                        </div>
                    </div>

                </div>
            </div>

        </div>`;

        // Binding filter buttons para Sem Apontamento
        sp.querySelectorAll('.semp-grp-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const g = btn.dataset.grupo;
                if (window.app) {
                    window.app._filtroGrupoPorAba = window.app._filtroGrupoPorAba || {};
                    window.app._filtroGrupoPorAba['SEM_APONTAMENTO'] = g;
                    window.app.applyFilters();
                } else { this.renderSemApontamento(this._semApontDataFull, g); }
            });
        });
    }

    // ──────────────────────────────────────────────────────────────────────────
    // ABA: MOTOR LIGADO — v4.0 Analítico Executivo
    // ──────────────────────────────────────────────────────────────────────────
    renderMotor(d, filtroGrupo) {
        this._motorDataFull  = d;  // cache para filtro
        const sp             = document.getElementById('specialPanel');

        // ── Filtro de grupo ───────────────────────────────────────────────────────
        const grupoAtivo = filtroGrupo || 'Todos';
        let equipsFiltered = d.equips;
        if (grupoAtivo !== 'Todos') {
            equipsFiltered = d.equips.filter(e => e.grupo === grupoAtivo);
        }
        const grupos    = [...new Set(d.equips.map(e=>e.grupo).filter(Boolean))].sort();
        const allGrupos = ['Todos', ...grupos];
        const filterBarMotor = `<div class="filter-section" style="margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.07)">
            <span style="font-size:11px;opacity:.5;margin-right:10px;font-weight:600;text-transform:uppercase">Equipe:</span>
            ${allGrupos.map(g => `<button class="filter-btn motor-grp-btn${g === grupoAtivo ? ' active' : ''}" data-grupo="${g}">${g}</button>`).join('')}
        </div>`;

        // Totais: soma sobre equipamentos FILTRADOS
        const totalMotor      = equipsFiltered.reduce((s,e)=>s+e.hrsMotor,           0);
        const totalProdutivo  = equipsFiltered.reduce((s,e)=>s+e.hrsProdutivas,     0);
        const totalOcioso     = equipsFiltered.reduce((s,e)=>s+e.hrsOcioso,         0);
        const totalImprodMov  = equipsFiltered.reduce((s,e)=>s+(e.hrsImprodMovimento||0), 0);
        const totalManut      = equipsFiltered.reduce((s,e)=>s+(e.hrsManut||0)+(e.hrsPrev||0), 0);
        const totalClim       = equipsFiltered.reduce((s,e)=>s+(e.hrsClim||0),      0);
        const pctOcioso       = totalMotor > 0 ? (totalOcioso   / totalMotor * 100) : 0;
        const pctProdutivo    = totalMotor > 0 ? (totalProdutivo/ totalMotor * 100) : 0;
        const pctImprodMov    = totalMotor > 0 ? (totalImprodMov/ totalMotor * 100) : 0;
        // Meta de motor ocioso: 5% (velocidade==0)
        const pctColor        = pctOcioso > 5 ? '#E74C3C' : pctOcioso > 3 ? '#F39C12' : '#27AE60';
        const pctProdColor    = pctProdutivo >= 70 ? '#27AE60' : pctProdutivo >= 50 ? '#F39C12' : '#E74C3C';
        const criticos        = equipsFiltered.filter(e=>e.pctMotorSemOp>5).length;
        const temVelocidade   = d.temVelocidade !== false;
        const avisoVel        = !temVelocidade ? '<div style="padding:8px 16px;background:rgba(243,156,18,0.1);border-radius:6px;font-size:11px;color:#F39C12;margin-bottom:8px"><i class="fa-solid fa-triangle-exclamation"></i> <b>Aviso:</b> Coluna VELOCIDADE MEDIA não encontrada nos dados.</div>' : '';
        const equipsSorted   = [...equipsFiltered].sort((a,b)=>b.hrsMotor-a.hrsMotor);
        const equipsEfic     = [...equipsFiltered].filter(e=>e.hrsMotor>0).sort((a,b)=>a.pctMotorSemOp-b.pctMotorSemOp);
        const equipsPior     = [...equipsFiltered].filter(e=>e.hrsMotor>0).sort((a,b)=>b.pctMotorSemOp-a.pctMotorSemOp);
        const maxMotor       = equipsSorted[0]?.hrsMotor || 1;
        // Impacto financeiro do motor ocioso
        // Combustível: usa preço diesel do Config
        const precoDiesel      = (() => { try { const f = JSON.parse(localStorage.getItem('agro_financial_config')||'{}'); return f.PRECO_DIESEL || Config.FINANCIAL.PRECO_DIESEL || 6.50; } catch(e){ return 6.50; } })();
        const consumoParadoLigado   = Config.FINANCIAL.CONSUMO_PARADO_LIGADO_LH || 5.0;
        const combustivelExtra = Math.round(totalOcioso * consumoParadoLigado);
        const custoCombustivel = combustivelExtra * precoDiesel;

        sp.innerHTML = filterBarMotor + avisoVel + `
        <!-- ── KPI HERO ── -->
        <div class="sp-hero-section">
            <div class="sp-hero-kpi" style="border-left:4px solid #3498DB">
                <div class="sp-hero-icon" style="color:#3498DB"><i class="fa-solid fa-engine"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val">${Utils.formatNumber(totalMotor,0)}h</div>
                    <div class="sp-hero-label">Total Motor Ligado</div>
                    <div class="sp-hero-sub">soma de todos os equipamentos no período</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid ${pctProdColor}">
                <div class="sp-hero-icon" style="color:${pctProdColor}"><i class="fa-solid fa-circle-check"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:${pctProdColor}">${Utils.formatNumber(pctProdutivo,0)}%</div>
                    <div class="sp-hero-label">% Motor Produtivo</div>
                    <div class="sp-hero-sub" title="Horas com motor ligado durante operações produtivas&#10;= HRS MOTOR LIGADO onde DESC.GRUPO OPERAC. = Produtivas">${Utils.formatNumber(totalProdutivo,1)}h em operações produtivas</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid ${pctColor}">
                <div class="sp-hero-icon" style="color:${pctColor}"><i class="fa-solid fa-gas-pump"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:${pctColor}">${Utils.formatNumber(pctOcioso,1)}%</div>
                    <div class="sp-hero-label">% Motor Ocioso</div>
                    <div class="sp-hero-sub" style="color:${pctColor}" title="Motor Ocioso = HRS MOTOR LIGADO + IMPRODUTIVA + VELOCIDADE MÉDIA == 0&#10;Deslocamento/mudança de área (improdutiva mas em movimento) NÃO conta como ocioso.&#10;Meta: menor que 5% das horas motor">${Utils.formatNumber(totalOcioso,1)}h motor ocioso (vel=0)</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #3498DB"
                title="Improdutivo em Movimento = IMPRODUTIVA + VELOCIDADE MÉDIA > 0&#10;Inclui: deslocamento sede→talhão, mudança de área, manobras em andamento.&#10;NÃO é contabilizado como motor ocioso.&#10;&#10;Avalie se esses deslocamentos podem ser otimizados logisticamente.">
                <div class="sp-hero-icon" style="color:#3498DB"><i class="fa-solid fa-route"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:#3498DB">${Utils.formatNumber(pctImprodMov,1)}%</div>
                    <div class="sp-hero-label">Improd. em Movimento</div>
                    <div class="sp-hero-sub">${Utils.formatNumber(totalImprodMov,1)}h deslocamento/mudança área</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #8E44AD">
                <div class="sp-hero-icon" style="color:#8E44AD"><i class="fa-solid fa-sack-dollar"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:#8E44AD">R$${Utils.formatNumber(custoCombustivel/1000,0)}K</div>
                    <div class="sp-hero-label">Combustível Extra Est.</div>
                    <div class="sp-hero-sub">${combustivelExtra.toLocaleString('pt-BR')}L × R$${precoDiesel}/L — custo evitável</div>
                </div>
            </div>
        </div>

        <!-- ── BARRA VISUAL ── -->
        <div class="motor-donut-section">
            <div class="motor-donut-label-group">
                <span class="motor-donut-title">Aproveitamento do Motor no Período</span>
                <span class="motor-donut-sub">Como o tempo com motor ligado foi utilizado — meta de ociosidade: &lt;5% (velocidade=0)</span>
            </div>
            <div class="motor-master-track">
                <div class="motor-master-seg" style="width:${Math.min(pctProdutivo,100)}%;background:#27AE60" title="Motor Produtivo (Produtivas): ${Utils.formatNumber(pctProdutivo,1)}%"></div>
                <div class="motor-master-seg" style="width:${Math.min(pctOcioso,100)}%;background:${pctColor}" title="Motor Ocioso (Improdutivas + Vel==0): ${Utils.formatNumber(pctOcioso,1)}% | Meta: <5%"></div>
            </div>
            <div class="motor-donut-legend">
                <span><span class="motor-leg-dot" style="background:#27AE60"></span>Motor Produtivo — ${Utils.formatNumber(pctProdutivo,1)}%</span>
                <span><span class="motor-leg-dot" style="background:${pctColor}"></span>Motor Ocioso (Improdutivas) — ${Utils.formatNumber(pctOcioso,1)}%</span>
                <span class="motor-leg-tip" style="color:${pctColor}">
                    ${pctOcioso > 5 ? '<i class="fa-solid fa-circle-exclamation"></i> Acima da meta (meta: <5%, vel=0)' : pctOcioso > 3 ? '<i class="fa-solid fa-triangle-exclamation"></i> Atenção — acima de 3%' : '<i class="fa-solid fa-circle-check"></i> Motor bem aproveitado (<3%)'}
                </span>
            </div>
        </div>

        <!-- ── RANKINGS DUPLOS: MAIOR MOTOR × MAIS EFICIENTES ── -->
        <div class="sp-grid-2" style="margin-top:16px">

            <!-- MAIOR HRS MOTOR -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <div>
                        <h3><i class="fa-solid fa-fire" style="color:#E74C3C;margin-right:8px"></i>🔥 Top 10 — Maior Hrs Motor Ligado</h3>
                        <p class="panel-subtitle">Equipamentos com maior acúmulo de horas de motor no período</p>
                    </div>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr>
                            <th style="width:32px">#</th>
                            <th>Equipamento</th>
                            <th class="text-right">Hrs Op</th>
                            <th class="text-right">Motor</th>
                            <th style="min-width:160px">Ociosidade</th>
                        </tr></thead>
                        <tbody>
                            ${equipsSorted.slice(0,10).map((eq, i) => {
                                const ac       = eq.pctMotorSemOp > 30 ? '#E74C3C' : eq.pctMotorSemOp > 15 ? '#F39C12' : '#27AE60';
                                const motorBarW = maxMotor > 0 ? (eq.hrsMotor/maxMotor*100) : 0;
                                const badge    = eq.pctMotorSemOp > 30 ? `<span class="status-pill pill-red" style="font-size:9px">CRÍTICO</span>` : eq.pctMotorSemOp > 15 ? `<span class="status-pill pill-orange" style="font-size:9px">ATENÇÃO</span>` : `<span class="status-pill pill-green" style="font-size:9px">OK</span>`;
                                const medalha  = i===0?'🥇':i===1?'🥈':i===2?'🥉':'';
                                return `<tr>
                                    <td><span class="rank-num ${i<3?'rank-top':''}" style="font-size:${i<3?'16px':'12px'}">${medalha||i+1}</span></td>
                                    <td>
                                        <div style="font-weight:600;font-size:12px">${Utils.truncateText(eq.desc,22)}</div>
                                        <div style="display:flex;gap:4px;margin-top:2px">
                                            <span class="equip-badge" style="font-size:9px">${eq.id}</span>
                                            <span class="group-tag" style="font-size:9px">${eq.grupo}</span>
                                        </div>
                                    </td>
                                    <td class="text-right"><span class="hrs-val">${Utils.formatNumber(eq.hrsOp,1)}h</span></td>
                                    <td class="text-right">
                                        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">
                                            <span style="color:#E74C3C;font-weight:700">${Utils.formatNumber(eq.hrsMotor,1)}h</span>
                                            <div style="width:70px;height:3px;background:rgba(255,255,255,.1);border-radius:2px">
                                                <div style="width:${Math.min(motorBarW,100)}%;height:3px;background:#E74C3C;border-radius:2px"></div>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <div class="motor-sem-op-cell">
                                            <div class="pct-bar-track" style="flex:1"><div class="pct-bar-fill" style="width:${Math.min(eq.pctMotorSemOp,100)}%;background:${ac}"></div></div>
                                            <span style="color:${ac};font-weight:700;min-width:36px;text-align:right">${Utils.formatNumber(eq.pctMotorSemOp,0)}%</span>
                                            ${badge}
                                        </div>
                                    </td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- PIOR APROVEITAMENTO -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <div>
                        <h3><i class="fa-solid fa-arrow-trend-down" style="color:#E74C3C;margin-right:8px"></i>🔴 Top 10 — Pior Aproveitamento Motor</h3>
                        <p class="panel-subtitle">Maior % de motor ligado sem operação registrada — intervenção prioritária</p>
                    </div>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr>
                            <th style="width:32px">#</th>
                            <th>Equipamento</th>
                            <th class="text-right">Motor</th>
                            <th style="min-width:160px">% Ociosidade</th>
                        </tr></thead>
                        <tbody>
                            ${equipsPior.slice(0,10).map((eq, i) => {
                                const ac    = eq.pctMotorSemOp > 30 ? '#E74C3C' : '#F39C12';
                                const badge = eq.pctMotorSemOp > 30 ? `<span class="status-pill pill-red" style="font-size:9px">CRÍTICO</span>` : `<span class="status-pill pill-orange" style="font-size:9px">ALTO</span>`;
                                return `<tr style="background:${i<3?'rgba(231,76,60,0.04)':''}">
                                    <td><span class="rank-num ${i<3?'rank-top':''}" style="font-size:${i<3?'16px':'12px'}">${i<3?['🥇','🥈','🥉'][i]:i+1}</span></td>
                                    <td>
                                        <div style="font-weight:600;font-size:12px">${Utils.truncateText(eq.desc,22)}</div>
                                        <div style="display:flex;gap:4px;margin-top:2px">
                                            <span class="equip-badge" style="font-size:9px">${eq.id}</span>
                                            <span class="group-tag" style="font-size:9px">${eq.grupo}</span>
                                        </div>
                                    </td>
                                    <td class="text-right" style="color:#E74C3C;font-weight:700">${Utils.formatNumber(eq.hrsMotor,1)}h</td>
                                    <td>
                                        <div class="motor-sem-op-cell">
                                            <div class="pct-bar-track" style="flex:1"><div class="pct-bar-fill" style="width:${Math.min(eq.pctMotorSemOp,100)}%;background:${ac}"></div></div>
                                            <span style="color:${ac};font-weight:700;min-width:36px;text-align:right">${Utils.formatNumber(eq.pctMotorSemOp,0)}%</span>
                                            ${badge}
                                        </div>
                                    </td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>

        <!-- ── MAIS EFICIENTES + OPERADORES ── -->
        <div class="sp-grid-2" style="margin-top:16px">

            <!-- MAIS EFICIENTES -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <div>
                        <h3><i class="fa-solid fa-circle-check" style="color:#27AE60;margin-right:8px"></i>🟢 Top 10 — Mais Eficientes no Motor</h3>
                        <p class="panel-subtitle">Menor ociosidade — referência de boas práticas operacionais</p>
                    </div>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr>
                            <th style="width:32px">#</th>
                            <th>Equipamento</th>
                            <th class="text-right">Motor</th>
                            <th style="min-width:140px">Eficiência Motor</th>
                        </tr></thead>
                        <tbody>
                            ${equipsEfic.slice(0,10).map((eq, i) => {
                                const efic = 100 - eq.pctMotorSemOp;
                                return `<tr>
                                    <td><span class="rank-num ${i<3?'rank-top':''}" style="font-size:${i<3?'16px':'12px'}">${i<3?['🥇','🥈','🥉'][i]:i+1}</span></td>
                                    <td>
                                        <div style="font-weight:600;font-size:12px">${Utils.truncateText(eq.desc,22)}</div>
                                        <div style="display:flex;gap:4px;margin-top:2px">
                                            <span class="equip-badge" style="font-size:9px">${eq.id}</span>
                                            <span class="group-tag" style="font-size:9px">${eq.grupo}</span>
                                        </div>
                                    </td>
                                    <td class="text-right" style="color:#27AE60;font-weight:700">${Utils.formatNumber(eq.hrsMotor,1)}h</td>
                                    <td>
                                        <div class="motor-sem-op-cell">
                                            <div class="pct-bar-track" style="flex:1"><div class="pct-bar-fill" style="width:${Math.min(efic,100)}%;background:#27AE60"></div></div>
                                            <span style="color:#27AE60;font-weight:700;min-width:40px;text-align:right">${Utils.formatNumber(efic,0)}%</span>
                                            <span class="status-pill pill-green" style="font-size:9px">OK</span>
                                        </div>
                                    </td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- OPERADORES EFICIÊNCIA MOTOR -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <div>
                        <h3><i class="fa-solid fa-user-gear" style="color:#F39C12;margin-right:8px"></i>Ranking Operadores — Eficiência do Motor</h3>
                        <p class="panel-subtitle">Do pior para o melhor aproveitamento de motor — exclui Motorista Genérico</p>
                    </div>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr>
                            <th style="width:32px">#</th>
                            <th>Operador</th>
                            <th class="text-right">Hrs Op</th>
                            <th class="text-right">Motor</th>
                            <th style="min-width:140px">Ociosidade</th>
                        </tr></thead>
                        <tbody>
                            ${[...d.operadores].sort((a,b)=>b.pctMotorSemOp-a.pctMotorSemOp).slice(0,12).map((op, i) => {
                                const ac    = op.pctMotorSemOp > 30 ? '#E74C3C' : op.pctMotorSemOp > 15 ? '#F39C12' : '#27AE60';
                                const badge = op.pctMotorSemOp > 30 ? `<span class="status-pill pill-red" style="font-size:9px">CRÍTICO</span>` : op.pctMotorSemOp > 15 ? `<span class="status-pill pill-orange" style="font-size:9px">ATENÇÃO</span>` : `<span class="status-pill pill-green" style="font-size:9px">OK</span>`;
                                return `<tr>
                                    <td><span style="font-size:11px;opacity:.6">${i+1}</span></td>
                                    <td>
                                        <div style="font-weight:600;font-size:12px">${Utils.truncateText(op.nome,22)}</div>
                                        <div style="font-size:10px;opacity:.6">Cód: ${op.cod}</div>
                                    </td>
                                    <td class="text-right"><span class="hrs-val">${Utils.formatNumber(op.hrsOp,1)}h</span></td>
                                    <td class="text-right" style="color:#E74C3C;font-weight:700">${Utils.formatNumber(op.hrsMotor,1)}h</td>
                                    <td>
                                        <div class="motor-sem-op-cell">
                                            <div class="pct-bar-track" style="flex:1"><div class="pct-bar-fill" style="width:${Math.min(op.pctMotorSemOp,100)}%;background:${ac}"></div></div>
                                            <span style="color:${ac};font-weight:700;min-width:36px;text-align:right">${Utils.formatNumber(op.pctMotorSemOp,0)}%</span>
                                            ${badge}
                                        </div>
                                    </td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>

        <!-- ── DIAGNÓSTICO + IMPACTO + RECOMENDAÇÕES ── -->
        <div class="sp-grid-3" style="margin-top:16px">

            <div class="panel sp-panel">
                <div class="panel-header"><h3><i class="fa-solid fa-stethoscope" style="color:#8E44AD;margin-right:8px"></i>Diagnóstico</h3></div>
                <div style="padding:14px">
                    <div class="sp-insight-item">
                        <span class="sp-insight-icon" style="color:#E74C3C">⛽</span>
                        <div><b>Uso excessivo identificado:</b> ${criticos} equipamento(s) com &gt;30% de ociosidade. Principal causa: operadores aguardam instruções com motor ligado durante pausas.</div>
                    </div>
                    <div class="sp-insight-item">
                        <span class="sp-insight-icon" style="color:#F39C12">🔧</span>
                        <div><b>Risco de manutenção precoce:</b> Motor acima do normal em relação às horas operacionais acelera desgaste de componentes internos — MTBF reduzido.</div>
                    </div>
                    <div class="sp-insight-item">
                        <span class="sp-insight-icon" style="color:#3498DB">🌙</span>
                        <div><b>Turno noturno crítico:</b> O turno 3 tende a concentrar maior ociosidade de motor por supervisão reduzida. Verificar relatórios por turno.</div>
                    </div>
                </div>
            </div>

            <div class="panel sp-panel">
                <div class="panel-header"><h3><i class="fa-solid fa-chart-line" style="color:#27AE60;margin-right:8px"></i>Impacto Financeiro Est.</h3></div>
                <div style="padding:14px">
                    <div style="margin-bottom:14px">
                        <div style="font-size:10px;text-transform:uppercase;letter-spacing:1px;opacity:.5;margin-bottom:4px">Combustível desperdiçado/mês</div>
                        <div style="font-size:24px;font-weight:800;color:#E74C3C">R$${Utils.formatNumber(custoCombustivel/1000,0)}K</div>
                        <div style="font-size:11px;opacity:.6">${Utils.formatNumber(totalOcioso,0)}h × ${consumoParadoLigado}L/h × R$${precoDiesel}/L</div>
                    </div>
                    <div style="margin-bottom:14px">
                        <div style="font-size:10px;text-transform:uppercase;letter-spacing:1px;opacity:.5;margin-bottom:4px">Projeção anualizada</div>
                        <div style="font-size:24px;font-weight:800;color:#F39C12">R$${Utils.formatNumber(custoCombustivel*12/1000,0)}K</div>
                        <div style="font-size:11px;opacity:.6">Custo evitável por ano</div>
                    </div>
                    <div>
                        <div style="font-size:10px;text-transform:uppercase;letter-spacing:1px;opacity:.5;margin-bottom:4px">Potencial de recuperação</div>
                        <div style="font-size:24px;font-weight:800;color:#27AE60">R$${Utils.formatNumber(custoCombustivel*12*0.6/1000,0)}K/ano</div>
                        <div style="font-size:11px;opacity:.6">Redução ociosidade de ${Utils.formatNumber(pctOcioso,1)}% → 5% (meta)</div>
                    </div>
                </div>
            </div>

            <div class="panel sp-panel">
                <div class="panel-header"><h3><i class="fa-solid fa-map" style="color:#3498DB;margin-right:8px"></i>Recomendações</h3></div>
                <div style="padding:14px">
                    <div class="sp-action-level" style="border-left:3px solid #E74C3C">
                        <div class="sp-action-title" style="color:#E74C3C">⚡ Imediato</div>
                        <div class="sp-action-item">Protocolo de desligamento obrigatório em pausas &gt;5 min</div>
                        <div class="sp-action-item">Alerta: motor &gt;15min sem deslocamento via telemetria</div>
                    </div>
                    <div class="sp-action-level" style="border-left:3px solid #F39C12;margin-top:10px">
                        <div class="sp-action-title" style="color:#F39C12">📋 30 dias</div>
                        <div class="sp-action-item">Instalar sistema de monitoramento de parado ligado nos ${criticos} equips críticos</div>
                        <div class="sp-action-item">Meta individual: ociosidade &lt;10% por operador</div>
                    </div>
                    <div class="sp-action-level" style="border-left:3px solid #8E44AD;margin-top:10px">
                        <div class="sp-action-title" style="color:#8E44AD">🏛 90 dias</div>
                        <div class="sp-action-item">Integração telemétrica total → desligamento automático</div>
                        <div class="sp-action-item">Substituição gradual da frota de maior consumo base</div>
                    </div>
                </div>
            </div>

        </div>`;

        // ── Filtro equipe Motor ───────────────────────────────────────────────
        sp.querySelectorAll('.motor-grp-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const g = btn.dataset.grupo;
                if (window.app) {
                    window.app._filtroGrupoPorAba = window.app._filtroGrupoPorAba || {};
                    window.app._filtroGrupoPorAba['MOTOR'] = g;
                    window.app.applyFilters();
                } else { this.renderMotor(this._motorDataFull, g); }
            });
        });
    }

    // ABA: OFICINA — v4.0 Analítico Executivo
    // ──────────────────────────────────────────────────────────────────────────
    // ABA: OFICINA — removida (integrada ao GATEC em desenvolvimento)
    renderOficina() {
        const sp = document.getElementById('specialPanel');
        sp.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;
                    min-height:280px;gap:18px;text-align:center;padding:40px 20px">
            <div style="font-size:52px">🔧</div>
            <div style="font-size:22px;font-weight:800">Análise de Manutenção</div>
            <div style="font-size:13px;max-width:420px;line-height:1.8;opacity:.65">
                Esta análise foi integrada à aba <b>GATEC</b>, que está em desenvolvimento.<br>
                Em breve você terá aqui a análise completa de disponibilidade mecânica com meta ≥ 85%.
            </div>
        </div>`;
    }


    renderScore(d, filtroGrupo) {
        this._scoreDataFull = d;
        const sp = document.getElementById('specialPanel');

        const scoreLevel = (score) => Config.SCORE_LEVELS.find(x => score >= x.min) || Config.SCORE_LEVELS[4];

        // ── Filtro Equipe ──────────────────────────────────────────────────────
        const grupos = [...new Set(d.todos.map(e => e.grupo).filter(Boolean))].sort();
        const grupoAtivo = filtroGrupo || 'Todos';
        const allGrupos  = ['Todos', ...grupos];

        // Score IUP agrega todos os turnos — sem filtro interno de turno
        let todosView = grupoAtivo === 'Todos' ? d.todos : d.todos.filter(e => e.grupo === grupoAtivo);
        // Limpar qualquer valor de turno salvo de sessões anteriores
        try { localStorage.removeItem('score_turno_view'); } catch(e) {}

        const top10Melhores = [...todosView].sort((a,b) => b.scoreIUP - a.scoreIUP).slice(0,10);
        const top10Piores   = [...todosView].sort((a,b) => a.scoreIUP - b.scoreIUP).slice(0,10);
        const scoreFrotaV   = todosView.length > 0 ? todosView.reduce((s,e) => s + e.scoreIUP, 0) / todosView.length : 0;
        const nivelV        = scoreLevel(scoreFrotaV);

        // ── Build filter bar HTML (Equipe only — sem turno no Score IUP) ─────
        const filterBar = `
        <div class="filter-section" style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;
             margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.07)">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span style="font-size:11px;opacity:.5;font-weight:700;text-transform:uppercase;white-space:nowrap">Equipe:</span>
                ${allGrupos.map(g => `<button class="filter-btn score-grp-btn${g===grupoAtivo?' active':''}" data-grupo="${g}">${g}</button>`).join('')}
            </div>
        </div>`;

        // ── Hero KPIs ──────────────────────────────────────────────────────────
        const heroKpis = `
        <div class="sp-hero-section">
            <div class="sp-hero-kpi" style="border-left:4px solid ${nivelV.color};flex:1.5"
                 title="Score IUP = Produtivas×35% + Ef.Turno×20% + Disponib.×15% + Conformidade×15% − S/Apontam.×10% − MotorOcioso×5%">
                <div class="sp-hero-icon" style="color:${nivelV.color};font-size:36px">${nivelV.icon}</div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="font-size:48px;color:${nivelV.color}">${Utils.formatNumber(scoreFrotaV,1)}</div>
                    <div class="sp-hero-label" title="Índice Único de Performance — média ponderada de 6 dimensões operacionais">IUP — Índice Único de Performance</div>
                    <div class="sp-hero-sub" style="color:${nivelV.color};font-weight:700">${nivelV.label}</div>
                </div>
            </div>
            ${Config.SCORE_LEVELS.map((l, li) => {
                const nextMin = li > 0 ? Config.SCORE_LEVELS[li-1].min : 999;
                const count = todosView.filter(e => e.scoreIUP >= l.min && e.scoreIUP < nextMin).length;
                const tip = todosView.filter(e => e.scoreIUP >= l.min && e.scoreIUP < nextMin).slice(0,5).map(e => e.desc).join('&#10;');
                return `<div class="sp-hero-kpi" style="border-left:4px solid ${l.color};cursor:default"
                    title="${l.label}&#10;Faixa: ≥${l.min}${nextMin<999?' até '+(nextMin-1):''}&#10;Equipamentos: ${count}${tip?'&#10;&#10;'+tip:''}">
                    <div class="sp-hero-icon" style="color:${l.color};font-size:20px">${l.icon}</div>
                    <div class="sp-hero-body">
                        <div class="sp-hero-val" style="color:${l.color}">${count}</div>
                        <div class="sp-hero-label">${l.label}</div>
                        <div class="sp-hero-sub">≥${l.min} pontos</div>
                    </div>
                </div>`;
            }).join('')}
        </div>`;

        // ── Top 10 Melhores ────────────────────────────────────────────────────
        const tabelaMelhores = top10Melhores.length === 0
            ? '<div style="padding:20px;text-align:center;opacity:.5">Nenhum equipamento neste filtro</div>'
            : `<div class="table-container"><table class="glass-table">
                <thead><tr>
                    <th style="width:32px">#</th>
                    <th>Equipamento</th>
                    <th class="text-right">Score IUP</th>
                    <th class="text-right">Produt.</th>
                    <th class="text-right">Ef.Tur.</th>
                    <th>Nível</th>
                </tr></thead>
                <tbody>
                ${top10Melhores.map((eq, i) => {
                    const l = scoreLevel(eq.scoreIUP);
                    const med = i < 3 ? ['🥇','🥈','🥉'][i] : '';
                    return `<tr style="background:${i<3?'rgba(64,128,12,0.06)':''}">
                        <td><span class="rank-num ${i<3?'rank-top':''}" style="font-size:${i<3?'16px':'12px'}">${med||i+1}</span></td>
                        <td>
                            <div style="font-weight:600;font-size:12px">${Utils.truncateText(eq.desc,22)}</div>
                            <div style="display:flex;gap:4px;margin-top:2px">
                                <span class="equip-badge" style="font-size:9px">${eq.id}</span>
                                <span class="group-tag" style="font-size:9px">${eq.grupo}</span>
                            </div>
                        </td>
                        <td class="text-right">
                            <div style="display:flex;flex-direction:column;align-items:flex-end">
                                <span style="font-size:18px;font-weight:900;color:${l.color}">${Utils.formatNumber(eq.scoreIUP,0)}</span>
                                <div style="width:60px;height:4px;background:rgba(255,255,255,.1);border-radius:2px;margin-top:2px">
                                    <div style="width:${Math.min(eq.scoreIUP,100)}%;height:4px;background:${l.color};border-radius:2px"></div>
                                </div>
                            </div>
                        </td>
                        <td class="text-right" style="color:#40800C;font-weight:700">${Utils.formatNumber(eq.efOperacional,0)}%</td>
                        <td class="text-right" style="color:#3498DB;font-weight:700">${Utils.formatNumber(eq.efCalendario,0)}%</td>
                        <td><span style="color:${l.color};font-size:10px;font-weight:700">${l.icon} ${l.label}</span></td>
                    </tr>`;
                }).join('')}
                </tbody></table></div>`;

        // ── Top 10 Piores ──────────────────────────────────────────────────────
        const tabelaPiores = top10Piores.length === 0
            ? '<div style="padding:20px;text-align:center;opacity:.5">Nenhum equipamento neste filtro</div>'
            : `<div class="table-container"><table class="glass-table">
                <thead><tr>
                    <th style="width:32px">#</th>
                    <th>Equipamento</th>
                    <th class="text-right">Score IUP</th>
                    <th class="text-right">S/ Ap.</th>
                    <th class="text-right">Motor Oc.</th>
                    <th>Nível</th>
                </tr></thead>
                <tbody>
                ${top10Piores.map((eq, i) => {
                    const l = scoreLevel(eq.scoreIUP);
                    return `<tr>
                        <td><span class="rank-num" style="font-size:12px">${i+1}</span></td>
                        <td>
                            <div style="font-weight:600;font-size:12px">${Utils.truncateText(eq.desc,22)}</div>
                            <div style="display:flex;gap:4px;margin-top:2px">
                                <span class="equip-badge" style="font-size:9px">${eq.id}</span>
                                <span class="group-tag" style="font-size:9px">${eq.grupo}</span>
                            </div>
                        </td>
                        <td class="text-right">
                            <div style="display:flex;flex-direction:column;align-items:flex-end">
                                <span style="font-size:18px;font-weight:900;color:${l.color}">${Utils.formatNumber(eq.scoreIUP,0)}</span>
                                <div style="width:60px;height:4px;background:rgba(255,255,255,.1);border-radius:2px;margin-top:2px">
                                    <div style="width:${Math.min(eq.scoreIUP,100)}%;height:4px;background:${l.color};border-radius:2px"></div>
                                </div>
                            </div>
                        </td>
                        <td class="text-right" style="color:#E74C3C;font-weight:700">${Utils.formatNumber(eq.hrsSemAp||0,1)}h</td>
                        <td class="text-right" style="color:#F39C12;font-weight:700">${Utils.formatNumber(eq.hrsMotorOcioso||0,1)}h</td>
                        <td><span style="color:${l.color};font-size:10px;font-weight:700">${l.icon} ${l.label}</span></td>
                    </tr>`;
                }).join('')}
                </tbody></table></div>`;

        // ── Tabela completa por grupo ───────────────────────────────────────────
        const grupos2 = [...new Set(todosView.map(e => e.grupo).filter(Boolean))].sort();
        const grupoRows = grupos2.map(g => {
            const eqs = todosView.filter(e => e.grupo === g);
            const avg = eqs.length > 0 ? eqs.reduce((s,e) => s + e.scoreIUP, 0) / eqs.length : 0;
            const lv  = scoreLevel(avg);
            return { g, avg, count: eqs.length, lv };
        }).sort((a,b) => b.avg - a.avg);

        // ── IUP Banner (educational — goes at the bottom) ─────────────────────
        const banner = `
        <div style="background:linear-gradient(135deg,rgba(52,152,219,.06),rgba(142,68,173,.04));
                    border:1px solid rgba(52,152,219,.15);border-radius:14px;padding:20px 24px;margin-top:0">
            <div style="display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap;margin-bottom:16px">
                <div style="font-size:34px">📐</div>
                <div style="flex:1;min-width:240px">
                    <div style="font-size:15px;font-weight:800;margin-bottom:5px">
                        Score IUP — Índice Único de Performance Operacional
                    </div>
                    <div style="font-size:12px;line-height:1.75;opacity:.82">
                        Indicador gerencial que consolida <b>6 dimensões operacionais</b> em um único número de 0 a 100.
                        Permite ranquear e comparar equipamentos e equipes de forma objetiva —
                        projetado para a tomada de decisão do nível operacional ao presidencial.
                        Sem turno selecionado, usa-se o turno mais longo disponível como referência.
                    </div>
                </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;margin-bottom:14px">
                <div style="background:rgba(64,128,12,.1);border-radius:8px;padding:10px 13px;border-left:3px solid #40800C"
                     title="Produtivas: 35% do score. Quanto mais horas em atividade produtiva, maior o score.">
                    <div style="font-weight:800;color:#40800C;font-size:11px">🌾 PRODUTIVAS ×35%</div>
                    <div style="font-size:10px;opacity:.72;margin-top:3px">Horas em atividade produtiva real. Peso maior da fórmula.</div>
                </div>
                <div style="background:rgba(52,152,219,.1);border-radius:8px;padding:10px 13px;border-left:3px solid #3498DB"
                     title="Eficiência no Turno: 20%. Quanto do turno disponível foi aproveitado para produção.">
                    <div style="font-weight:800;color:#3498DB;font-size:11px">⏱ EF. TURNO ×20%</div>
                    <div style="font-size:10px;opacity:.72;margin-top:3px">Aproveitamento do turno disponível para produção.</div>
                </div>
                <div style="background:rgba(39,174,96,.1);border-radius:8px;padding:10px 13px;border-left:3px solid #27AE60"
                     title="Disponibilidade Mecânica: 15%. % do tempo disponível — meta ≥ 85%.">
                    <div style="font-weight:800;color:#27AE60;font-size:11px">🔧 DISPONIB. ×15%</div>
                    <div style="font-size:10px;opacity:.72;margin-top:3px">% do tempo mecânico disponível. Meta ≥ 85%.</div>
                </div>
                <div style="background:rgba(41,128,185,.08);border-radius:8px;padding:10px 13px;border-left:3px solid #2980B9"
                     title="Conformidade: 15%. % de horas com apontamento operacional válido.">
                    <div style="font-weight:800;color:#2980B9;font-size:11px">📋 CONFORMIDADE ×15%</div>
                    <div style="font-size:10px;opacity:.72;margin-top:3px">% de horas com registro de apontamento válido.</div>
                </div>
                <div style="background:rgba(231,76,60,.08);border-radius:8px;padding:10px 13px;border-left:3px solid #E74C3C"
                     title="Sem Apontamento: −10% penalização. Horas sem registro reduzem o score.">
                    <div style="font-weight:800;color:#E74C3C;font-size:11px">⚠️ S/APONTAM. −10%</div>
                    <div style="font-size:10px;opacity:.72;margin-top:3px">Penalização por horas sem apontamento operacional.</div>
                </div>
                <div style="background:rgba(192,57,43,.06);border-radius:8px;padding:10px 13px;border-left:3px solid #C0392B"
                     title="Motor Ocioso: −5% penalização. Motor ligado sem produção gera custo sem retorno.">
                    <div style="font-weight:800;color:#C0392B;font-size:11px">🔴 MOTOR OCIOSO −5%</div>
                    <div style="font-size:10px;opacity:.72;margin-top:3px">Penalização por motor ligado sem gerar produção.</div>
                </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:12px;border-top:1px solid rgba(255,255,255,.07)">
                <span style="background:rgba(64,128,12,.15);border:1px solid #40800C;border-radius:6px;padding:3px 11px;font-size:11px;font-weight:800;color:#40800C"
                      title="Score ≥ 70: equipamento acima da meta operacional">✅ Excelente ≥ 70</span>
                <span style="background:rgba(39,174,96,.12);border:1px solid #27AE60;border-radius:6px;padding:3px 11px;font-size:11px;font-weight:800;color:#27AE60"
                      title="Score 50–69: bom desempenho">🟢 Bom 50–69</span>
                <span style="background:rgba(243,156,18,.12);border:1px solid #F39C12;border-radius:6px;padding:3px 11px;font-size:11px;font-weight:800;color:#F39C12"
                      title="Score 30–49: zona de atenção">⚠️ Atenção 30–49</span>
                <span style="background:rgba(231,76,60,.12);border:1px solid #E74C3C;border-radius:6px;padding:3px 11px;font-size:11px;font-weight:800;color:#E74C3C"
                      title="Score < 30: situação crítica">🚨 Crítico &lt; 30</span>
            </div>
        </div>`;

        sp.innerHTML = filterBar + heroKpis + `
        <div class="sp-grid-2" style="margin-top:16px;grid-template-columns:1fr 1fr;min-width:0;gap:12px">

            <!-- TOP 10 MELHORES -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-trophy" style="color:#40800C;margin-right:8px"></i>🏆 Top 10 — Melhores Scores</h3>
                    <p class="panel-subtitle">Equipamentos com maior Índice Único de Performance — referência operacional</p>
                </div>
                ${tabelaMelhores}
            </div>

            <!-- TOP 10 PIORES -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-arrow-trend-down" style="color:#E74C3C;margin-right:8px"></i>🚨 Top 10 — Atenção Imediata</h3>
                    <p class="panel-subtitle">Equipamentos que requerem intervenção operacional urgente</p>
                </div>
                ${tabelaPiores}
            </div>

        </div>

        <!-- RANKING POR GRUPO -->
        ${grupoRows.length > 0 ? `
        <div class="panel sp-panel" style="margin-top:12px">
            <div class="panel-header">
                <h3><i class="fa-solid fa-layer-group" style="color:#3498DB;margin-right:8px"></i>Score Médio por Grupo de Frota</h3>
                <p class="panel-subtitle">Comparativo de performance entre as equipes — ranking do melhor ao pior</p>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;padding:16px">
                ${grupoRows.map(({g, avg, count, lv}) => `
                <div style="background:rgba(255,255,255,.04);border:1px solid ${lv.color}33;border-radius:10px;padding:14px;
                            border-left:4px solid ${lv.color}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
                        <div>
                            <div style="font-weight:800;font-size:12px">${g}</div>
                            <div style="font-size:10px;opacity:.55;margin-top:2px">${count} equip.</div>
                        </div>
                        <div style="font-size:26px;font-weight:900;color:${lv.color}">${Utils.formatNumber(avg,0)}</div>
                    </div>
                    <div style="height:6px;background:rgba(255,255,255,.1);border-radius:3px">
                        <div style="width:${Math.min(avg,100)}%;height:6px;background:${lv.color};border-radius:3px;
                                    transition:width .4s ease"></div>
                    </div>
                    <div style="font-size:10px;color:${lv.color};font-weight:700;margin-top:6px">${lv.icon} ${lv.label}</div>
                </div>`).join('')}
            </div>
        </div>` : ''}

        <!-- BANNER EXPLICATIVO (educacional — sempre ao final) -->
        <div class="panel sp-panel" style="margin-top:12px">
            <div class="panel-header">
                <h3><i class="fa-solid fa-circle-info" style="color:#3498DB;margin-right:8px"></i>Como o Score IUP é calculado</h3>
                <p class="panel-subtitle">Metodologia, pesos e referências — para todos os níveis de gestão</p>
            </div>
            <div style="padding:16px">
                ${banner}
            </div>
        </div>`;

        // ── Bindings ───────────────────────────────────────────────────────────
        sp.querySelectorAll('.score-grp-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const g = btn.dataset.grupo;
                if (window.app) {
                    window.app._filtroGrupoPorAba = window.app._filtroGrupoPorAba || {};
                    window.app._filtroGrupoPorAba['SCORE'] = g;
                }
                this.renderScore(d, g);
            });
        });

        // turno interno removido do Score IUP — usa apenas filtro global de período
    }


    // ──────────────────────────────────────────────────────────────────────────
    // ABA: OEE DE FROTA
    // ──────────────────────────────────────────────────────────────────────────
    renderOee(d, filtroGrupo) {
        this._oeeDataFull = d;  // cache para filtro
        const sp = document.getElementById('specialPanel');

        // Filtro de grupo
        const grupos = [...new Set(d.equips.map(e => e.grupo).filter(Boolean))].sort();
        const grupoAtivo = filtroGrupo || 'Todos';

        // Filtra equips pelo grupo se necessário
        let equipsView = d.equips;
        let oeeFrep = d.oeeFrep;
        let porGrupoView = d.porGrupo;
        if (grupoAtivo !== 'Todos') {
            equipsView = equipsView.filter(e => e.grupo === grupoAtivo);
            const totalHrs = equipsView.reduce((s, e) => s + e.totalHrs, 0);
            oeeFrep = totalHrs > 0 ? equipsView.reduce((s, e) => s + e.oee * e.totalHrs, 0) / totalHrs : 0;
            oeeFrep = Math.round(oeeFrep * 10) / 10;
            porGrupoView = d.porGrupo.filter(g => g.grupo === grupoAtivo);
        }

        const oeeColor = oeeFrep >= 85 ? '#40800C' : oeeFrep >= 65 ? '#F39C12' : '#E74C3C';
        const allGrupos = ['Todos', ...grupos];
        const filterBarHtml = `<div class="filter-section" style="margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.07)">
            <span style="font-size:11px;opacity:.5;margin-right:10px;font-weight:600;text-transform:uppercase">Equipe:</span>
            ${allGrupos.map(g => `<button class="filter-btn oee-grp-btn${g === grupoAtivo ? ' active' : ''}" data-grupo="${g}">${g}</button>`).join('')}
        </div>`;

        sp.innerHTML = filterBarHtml + `
        <div class="sp-hero-section" style="flex-wrap:nowrap;overflow-x:auto;gap:8px">
            <div class="sp-hero-kpi" style="border-left:4px solid ${oeeColor};flex:1.5;min-width:160px"
                 title="OEE = Disponibilidade × Performance × Qualidade&#10;Disponibilidade = 1 − (Manutenção / Total)&#10;Performance = Produtivas / Total&#10;Referência: ≥85% excelente | 65–85% atenção | <65% crítico">
                <div class="sp-hero-icon" style="color:${oeeColor};font-size:28px"><i class="fa-solid fa-gauge-high"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="font-size:48px;color:${oeeColor}">${Utils.formatNumber(oeeFrep,1)}%</div>
                    <div class="sp-hero-label" title="OEE = Overall Equipment Effectiveness (Eficiência Global do Equipamento). Produto de 3 fatores: Disponibilidade × Performance × Qualidade. Padrão mundial de benchmarking industrial.">OEE — Overall Equipment Effectiveness</div>
                    <div class="sp-hero-sub" style="color:${oeeColor}">
                        ${oeeFrep >= 85 ? '🏆 Classe mundial (≥85%)' : oeeFrep >= 65 ? '⚠️ Abaixo da referência (65–85%)' : '🚨 Crítico (< 65%)'}
                    </div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #3498DB"
                title="Disponibilidade = 1 − (Hrs Manutenção / Total Horas)&#10;Considera manutenção corretiva + preventiva.&#10;Referência: ≥90% excelente | 70–90% atenção | <70% crítico&#10;&#10;Cálculo: média simples entre todos os equipamentos do filtro.">
                <div class="sp-hero-icon" style="color:#3498DB"><i class="fa-solid fa-wrench"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val">${Utils.formatNumber(equipsView.reduce((s,e)=>s+e.disponib,0)/Math.max(equipsView.length,1),1)}%</div>
                    <div class="sp-hero-label">Disponibilidade Média</div>
                    <div class="sp-hero-sub">D = 1 − (Manut / Total)</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #27AE60"
                title="Performance = Hrs Produtivas / Total Horas&#10;Mede a capacidade de transformar horas disponíveis em produção real.&#10;Referência: ≥80% excelente | 60–80% atenção | <60% crítico&#10;&#10;Cálculo: média simples entre todos os equipamentos do filtro.">
                <div class="sp-hero-icon" style="color:#27AE60"><i class="fa-solid fa-bolt"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val">${Utils.formatNumber(equipsView.reduce((s,e)=>s+e.perf,0)/Math.max(equipsView.length,1),1)}%</div>
                    <div class="sp-hero-label">Performance Média</div>
                    <div class="sp-hero-sub">P = Produtivas / Total</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #F39C12"
                title="Índice de Conformidade de Apontamentos&#10;Mede a % de horas com apontamento operacional válido.&#10;Fórmula: 1 − (Hrs Sem Apontamento / Total Horas)&#10;Alta conformidade indica rastreabilidade e controle do campo.">
                <div class="sp-hero-icon" style="color:#F39C12"><i class="fa-solid fa-clipboard-check"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val">${Utils.formatNumber(Math.max(0,(1-(equipsView.reduce((s,e)=>s+(e.pctSemAp||0),0)/Math.max(equipsView.length,1)/100))*100),1)}%</div>
                    <div class="sp-hero-label">Conformidade Apontamentos</div>
                    <div class="sp-hero-sub">1 − (% Sem Apontamento)</div>
                </div>
            </div>
        </div>

        <!-- ══ BANNER OEE ══ -->
        <div style="background:linear-gradient(135deg,rgba(52,152,219,.08),rgba(142,68,173,.06));
                    border:1px solid rgba(52,152,219,.2);border-radius:12px;padding:16px 20px;margin-bottom:16px">
            <div style="display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap">
                <div style="font-size:32px">⚙️</div>
                <div style="flex:1;min-width:220px">
                    <div style="font-size:15px;font-weight:800;margin-bottom:6px">
                        OEE — Overall Equipment Effectiveness (Eficiência Global do Equipamento)
                    </div>
                    <div style="font-size:12px;line-height:1.7;opacity:.82">
                        Padrão mundial de benchmarking industrial adotado por fábricas e frotas de alta performance.
                        OEE = <b>Disponibilidade × Performance × Conformidade</b>. Um OEE de 85% é considerado <b>Classe Mundial</b>.
                        Identifica onde a frota perde eficiência e quantifica o impacto financeiro dessas perdas.
                    </div>
                </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-top:14px">
                <div style="background:rgba(64,128,12,.1);border-radius:8px;padding:12px 14px;border-left:3px solid #40800C"
                     title="Disponibilidade = % do tempo planejado que o equipamento estava operacional. Manutenção não planejada e paradas reduzem este índice.">
                    <div style="font-size:12px;font-weight:700;color:#40800C;margin-bottom:5px">📊 DISPONIBILIDADE ⓘ</div>
                    <div style="font-size:11px;opacity:.78;line-height:1.6">
                        % do tempo que o equipamento estava mecânica e fisicamente disponível para operar.
                        Paradas não planejadas e manutenção são as principais perdas.
                    </div>
                    <div style="font-size:10px;font-weight:700;color:#40800C;margin-top:6px">Meta: ≥ 85%</div>
                </div>
                <div style="background:rgba(243,156,18,.1);border-radius:8px;padding:12px 14px;border-left:3px solid #F39C12"
                     title="Performance = velocidade real de operação vs capacidade máxima possível. Aguardos, improdutividade e operação lenta reduzem.">
                    <div style="font-size:12px;font-weight:700;color:#F39C12;margin-bottom:5px">⚡ PERFORMANCE ⓘ</div>
                    <div style="font-size:11px;opacity:.78;line-height:1.6">
                        Quanto da capacidade produtiva máxima está sendo aproveitada.
                        Improdutividade, aguardos de insumos e trocas de área reduzem a performance.
                    </div>
                    <div style="font-size:10px;font-weight:700;color:#F39C12;margin-top:6px">Meta: ≥ 90%</div>
                </div>
                <div style="background:rgba(52,152,219,.1);border-radius:8px;padding:12px 14px;border-left:3px solid #3498DB"
                     title="Conformidade = % de horas com apontamento operacional válido. Horas sem apontamento são horas cegas para a gestão — não é possível saber o que aconteceu.">
                    <div style="font-size:12px;font-weight:700;color:#3498DB;margin-bottom:5px">✅ CONFORMIDADE ⓘ</div>
                    <div style="font-size:11px;opacity:.78;line-height:1.6">
                        % de horas com apontamento operacional registrado.
                        Horas sem apontamento = horas cegas = perdas não contabilizadas.
                    </div>
                    <div style="font-size:10px;font-weight:700;color:#3498DB;margin-top:6px">Meta: ≥ 95%</div>
                </div>
                <div style="background:rgba(142,68,173,.1);border-radius:8px;padding:12px 14px;border-left:3px solid #8E44AD"
                     title="OEE Combinado = Disponib. × Perf. × Conform. Nível Classe Mundial: OEE ≥ 85%. Indica a eficiência real combinada de toda a frota.">
                    <div style="font-size:12px;font-weight:700;color:#8E44AD;margin-bottom:5px">🏆 OEE COMBINADO ⓘ</div>
                    <div style="font-size:11px;opacity:.78;line-height:1.6">
                        OEE = Dispon. × Performance × Conformidade.
                        Um OEE de 85% = padrão de <b>Classe Mundial</b> industrial.
                    </div>
                    <div style="font-size:10px;font-weight:700;color:#8E44AD;margin-top:6px">Classe Mundial: ≥ 85%</div>
                </div>
            </div>
        </div>

        <div class="sp-grid-2" style="margin-top:16px;grid-template-columns:1fr 1fr;min-width:0">
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-trophy" style="color:#40800C;margin-right:8px"></i>🏆 Top 15 — Melhor OEE</h3>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr>
                            <th style="width:32px">#</th>
                            <th>Equipamento</th>
                            <th class="text-right">Disp.</th>
                            <th class="text-right">Perf.</th>
                            <th style="min-width:120px">OEE</th>
                        </tr></thead>
                        <tbody>
                            ${equipsView.slice(0,15).map((eq, i) => {
                                const c = eq.oee >= 85 ? '#40800C' : eq.oee >= 65 ? '#F39C12' : '#E74C3C';
                                const medalha = i<3?['🥇','🥈','🥉'][i]:'';
                                return `<tr>
                                    <td><span class="rank-num ${i<3?'rank-top':''}" style="font-size:${i<3?'16px':'12px'}">${medalha||i+1}</span></td>
                                    <td>
                                        <div style="font-weight:600;font-size:12px">${Utils.truncateText(eq.desc,22)}</div>
                                        <div style="display:flex;gap:4px;margin-top:2px">
                                            <span class="equip-badge" style="font-size:9px">${eq.id}</span>
                                            <span class="group-tag" style="font-size:9px">${eq.grupo}</span>
                                        </div>
                                    </td>
                                    <td class="text-right" style="color:#3498DB;font-weight:700">${Utils.formatNumber(eq.disponib,0)}%</td>
                                    <td class="text-right" style="color:#27AE60;font-weight:700">${Utils.formatNumber(eq.perf,0)}%</td>
                                    <td>
                                        <div style="display:flex;align-items:center;gap:6px">
                                            <div style="flex:1;height:6px;background:rgba(255,255,255,.1);border-radius:3px">
                                                <div style="width:${Math.min(eq.oee,100)}%;height:6px;background:${c};border-radius:3px"></div>
                                            </div>
                                            <span style="color:${c};font-weight:800;min-width:36px;text-align:right">${Utils.formatNumber(eq.oee,0)}%</span>
                                        </div>
                                    </td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-layer-group" style="color:#F39C12;margin-right:8px"></i>OEE por Grupo de Frota</h3>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr>
                            <th>Grupo</th>
                            <th style="min-width:160px">OEE</th>
                            <th>Nível</th>
                        </tr></thead>
                        <tbody>
                            ${porGrupoView.map(g => {
                                const c = g.oee >= 85 ? '#40800C' : g.oee >= 65 ? '#F39C12' : '#E74C3C';
                                const lbl = g.oee >= 85 ? '🏆 Excelente' : g.oee >= 65 ? '⚠️ Regular' : '🚨 Crítico';
                                return `<tr>
                                    <td><span class="group-tag">${g.grupo}</span></td>
                                    <td>
                                        <div style="display:flex;align-items:center;gap:6px">
                                            <div style="flex:1;height:6px;background:rgba(255,255,255,.1);border-radius:3px">
                                                <div style="width:${Math.min(g.oee,100)}%;height:6px;background:${c};border-radius:3px"></div>
                                            </div>
                                            <span style="color:${c};font-weight:800;min-width:36px;text-align:right">${Utils.formatNumber(g.oee,0)}%</span>
                                        </div>
                                    </td>
                                    <td style="color:${c};font-size:11px;font-weight:700">${lbl}</td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
                <div style="padding:12px 16px;border-top:1px solid rgba(255,255,255,.06);font-size:11px;opacity:.6">
                    <b>OEE = Disponibilidade × Performance × Qualidade</b><br>
                    Referência mundial: ≥85% = Excelente | 65–85% = Atenção | &lt;65% = Crítico
                </div>
            </div>
        </div>`;
        sp.querySelectorAll('.oee-grp-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const g = btn.dataset.grupo;
                if (window.app) {
                    window.app._filtroGrupoPorAba = window.app._filtroGrupoPorAba || {};
                    window.app._filtroGrupoPorAba['OEE'] = g;
                    window.app.applyFilters();
                } else { this.renderOee(this._oeeDataFull, g); }
            });
        });
    }

    renderFinanceiro(d, filtroGrupo) {
        this._finDataFull = d;  // cache para filtro
        const sp = document.getElementById('specialPanel');
        const fmt = (v) => Config.formatCurrency(v);

        // Filtro de grupo — usar custoPorGrupo para ter TODAS as equipes, não só top 10
        const allGruposFinFull = d.custoPorGrupo
            ? [...new Set(d.custoPorGrupo.map(g => g.grupo).filter(Boolean))].sort()
            : [...new Set(d.topCustosos.map(e => e.grupo).filter(Boolean))].sort();
        const grupoAtivo = filtroGrupo || 'Todos';
        const allGrupos = ['Todos', ...allGruposFinFull];
        const filterBarHtml = `<div class="filter-section" style="margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.07)">
            <span style="font-size:11px;opacity:.5;margin-right:10px;font-weight:600;text-transform:uppercase">Equipe:</span>
            ${allGrupos.map(g => `<button class="filter-btn fin-grp-btn${g === grupoAtivo ? ' active' : ''}" data-grupo="${g}">${g}</button>`).join('')}
        </div>`;

        // ── Filtrar topCustosos por grupo e RECALCULAR KPIs ──────────────────────
        // Filtrar por grupo ANTES do slice — corrige top10 vazio por equipe
        const topCustososFull = grupoAtivo === 'Todos'
            ? d.topCustosos
            : d.topCustosos.filter(e => (e.grupo||'').toLowerCase().includes(grupoAtivo.toLowerCase()) ||
                                        grupoAtivo.toLowerCase().includes((e.grupo||'').toLowerCase()));
        const topCustososView = topCustososFull.slice(0, 10);

        // Recalcular KPIs para o grupo filtrado
        let custoTotal, custoImprod, custoMotorOcioso, custoSemAp2, projecaoAnual, hrsImprodTotal2;
        if (grupoAtivo === 'Todos') {
            custoTotal       = d.custoTotal;
            custoImprod      = d.custoImprod;
            custoMotorOcioso = d.custoMotorOcioso;
            custoSemAp2      = d.custoSemAp;
            projecaoAnual    = d.projecaoAnual;
            hrsImprodTotal2  = d.hrsImprodTotal;
        } else {
            // Usar custoPorGrupo (calculado por getCustoEquipe, mais preciso)
            const grpData = d.custoPorGrupo
                ? d.custoPorGrupo.find(g => g.grupo === grupoAtivo)
                : null;
            if (grpData) {
                custoImprod      = grpData.custoImprod;
                custoMotorOcioso = grpData.custoMotor;
                custoSemAp2      = grpData.custoSemAp;
                custoTotal       = grpData.custoTotal;
                hrsImprodTotal2  = grpData.hrsImprod;
            } else {
                const f = Config.FINANCIAL;
                const grpEquips = topCustososView;
                const hCat = (f.CUSTO_HORA_MAQUINA || 250) + (f.CUSTO_HORA_OPERADOR || 35);
                custoImprod      = grpEquips.reduce((s,e) => s + (e.horasImprod||0) * hCat, 0);
                custoMotorOcioso = 0;
                custoSemAp2      = grpEquips.reduce((s,e) => s + (e.hrsSemAp||0) * (f.CUSTO_HORA_OPERADOR||35), 0);
                custoTotal       = custoImprod + custoSemAp2;
                hrsImprodTotal2  = grpEquips.reduce((s,e) => s + (e.horasImprod||0), 0);
            }
            const diasPer2 = d.diasPeriodo || 1;
            projecaoAnual  = diasPer2 > 0 ? (custoTotal / diasPer2) * (Config.FINANCIAL.DIAS_ANO || 365) : 0;
        }

        // Dados para tooltips do simulador
        const hrsImprod  = Utils.formatNumber(hrsImprodTotal2 || 0, 1);
        const diasPer    = d.diasPeriodo || 1;
        const diasAno    = Config.FINANCIAL.DIAS_ANO;
        const custoHr    = d.custoHrTotal || (Config.FINANCIAL.CUSTO_HORA_MAQUINA + Config.FINANCIAL.CUSTO_HORA_OPERADOR);
        const fatorAnual = diasAno / diasPer;

        const simTooltip = (pct) =>
            `Fórmula: ${hrsImprod}h improd × ${pct}% × R$${custoHr}/h × (${diasAno}d ÷ ${diasPer}d)` +
            `\n= Economia potencial em 1 ano agrícola`;

        // Tooltip do custo total
        const ttCustoTotal = `Soma: Improdutividade + Motor Ocioso + Sem Apontamento\nPeríodo: ${diasPer} dias`;
        // Tooltip da projeção anual
        const ttProjecao   = `(Custo total ÷ ${diasPer} dias) × ${diasAno} dias úteis agrícolas`;
        // Tooltip custo improdutividade
        const ttImprod = `Custo de Improdutividade\nF\u00f3rmula: Hrs Improdutivas \u00d7 (R$${Config.FINANCIAL.CUSTO_HORA_MAQUINA}/h m\u00e1quina + R$${Config.FINANCIAL.CUSTO_HORA_OPERADOR}/h operador) = R$${Config.FINANCIAL.CUSTO_HORA_MAQUINA + Config.FINANCIAL.CUSTO_HORA_OPERADOR}/h\nImprodutivas = motor ligado, operador presente, sem gerar produ\u00e7\u00e3o.\nN\u00e3o inclui manuten\u00e7\u00e3o nem clim\u00e1tico.\nAjuste em Configura\u00e7\u00f5es \u2192 Analytics 4.0.`;
        const ttMotor = `Custo de Motor Ocioso\nF\u00f3rmula: Hrs Motor em Improdutivas \u00d7 R$${Config.FINANCIAL.CUSTO_HORA_OCIOSO}/h\nMotor Ocioso = HRS MOTOR LIGADO com DESC.GRUPO OPERAC. = Improdutivas.\nMeta: ociosidade < 15% das horas motor.\nAjuste em Configura\u00e7\u00f5es \u2192 Analytics 4.0.`;

        sp.innerHTML = filterBarHtml + `
        <div class="sp-hero-section" style="flex-wrap:nowrap;overflow-x:auto;gap:8px">
            <div class="sp-hero-kpi" style="border-left:4px solid #E74C3C;flex:1.5;min-width:180px" title="${ttCustoTotal}">
                <div class="sp-hero-icon" style="color:#E74C3C;font-size:28px"><i class="fa-solid fa-circle-dollar-to-slot"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:#E74C3C">${fmt(custoTotal)}</div>
                    <div class="sp-hero-label">Custo Total Est. de Perdas no Período</div>
                    <div class="sp-hero-sub">Improdutividade + Motor Ocioso + S/ Apontamento${grupoAtivo !== 'Todos' ? ' — ' + grupoAtivo : ''}</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #F39C12" title="${ttProjecao}">
                <div class="sp-hero-icon" style="color:#F39C12"><i class="fa-solid fa-calendar-xmark"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:#F39C12">${fmt(projecaoAnual)}</div>
                    <div class="sp-hero-label">Projeção Anual</div>
                    <div class="sp-hero-sub">${Config.FINANCIAL.DIAS_ANO} dias úteis agrícolas</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #3498DB" title="${ttImprod}">
                <div class="sp-hero-icon" style="color:#3498DB"><i class="fa-solid fa-arrow-down-wide-short"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:#3498DB">${fmt(custoImprod)}</div>
                    <div class="sp-hero-label">Custo de Improdutividade</div>
                    <div class="sp-hero-sub">R$${Config.FINANCIAL.CUSTO_HORA_MAQUINA + Config.FINANCIAL.CUSTO_HORA_OPERADOR}/h (máq + op.)</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #8E44AD" title="${custoMotorOcioso === 0 ? 'Custo Motor Ocioso = R$ 0,00\n\nMotivo: Não há dados de HRS MOTOR LIGADO na planilha para o período/filtro selecionado.\nVerifique se a coluna HRS MOTOR LIGADO está preenchida na fonte de dados.' : ttMotor}">
                <div class="sp-hero-icon" style="color:#8E44AD"><i class="fa-solid fa-gas-pump"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:${custoMotorOcioso === 0 ? 'rgba(142,68,173,0.4)' : '#8E44AD'}">${fmt(custoMotorOcioso)}</div>
                    <div class="sp-hero-label">Custo Motor Ocioso</div>
                    <div class="sp-hero-sub">${custoMotorOcioso === 0 ? '⚠️ Passe o mouse para ver motivo' : 'R$' + Config.FINANCIAL.CUSTO_HORA_OCIOSO + '/h combustível'}</div>
                </div>
            </div>
        </div>

        <div class="sp-grid-2" style="margin-top:16px">
            <!-- SIMULADOR -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-sliders" style="color:#27AE60;margin-right:8px"></i>🧮 Simulador de Ganho</h3>
                    <p class="panel-subtitle">Projeção anual se reduzir % de improdutividade</p>
                </div>
                <div style="padding:16px;display:flex;flex-direction:column;gap:12px">
                    ${[
                        { label:'Redução de 5%',  pct:5,  val: d.simulador.sim5,  color: '#3498DB' },
                        { label:'Redução de 10%', pct:10, val: d.simulador.sim10, color: '#27AE60' },
                        { label:'Redução de 20%', pct:20, val: d.simulador.sim20, color: '#40800C' }
                    ].map(s => `
                    <div style="border-radius:8px;padding:14px;background:rgba(39,174,96,0.06);border:1px solid rgba(39,174,96,0.2)"
                         title="${simTooltip(s.pct)}">
                        <div style="display:flex;justify-content:space-between;align-items:center">
                            <div>
                                <div style="font-size:12px;font-weight:700;opacity:.7">${s.label} de improdutividade</div>
                                <div style="font-size:10px;opacity:.5">Projeção de economia anual</div>
                            </div>
                            <div style="font-size:20px;font-weight:900;color:${s.color}">${fmt(s.val)}/ano</div>
                        </div>
                    </div>`).join('')}
                    <div style="font-size:11px;opacity:.5;padding-top:4px">
                        * Estimativa baseada em R$${Config.FINANCIAL.CUSTO_HORA_MAQUINA + Config.FINANCIAL.CUSTO_HORA_OPERADOR}/h por equipamento + operador.<br>
                          Ajuste os custos em config.js → Config.FINANCIAL para maior precisão.
                    </div>
                </div>
            </div>

            <!-- TOP EQUIPAMENTOS CUSTOSOS -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-ranking-star" style="color:#E74C3C;margin-right:8px"></i>Top 10 — Maior Custo Estimado</h3>
                    <p class="panel-subtitle">Equipamentos que mais contribuem para perdas financeiras</p>
                </div>
                <div class="table-container">
                    <table class="glass-table">
                        <thead><tr>
                            <th style="width:32px">#</th>
                            <th>Equipamento</th>
                            <th class="text-right">Hrs Improd.</th>
                            <th class="text-right">Custo Est.</th>
                        </tr></thead>
                        <tbody>
                            ${topCustososView.map((eq, i) => {
                                const c = i < 3 ? '#E74C3C' : i < 6 ? '#F39C12' : '#64748b';
                                const medalha = i<3?['🥇','🥈','🥉'][i]:'';
                                return `<tr style="background:${i<3?'rgba(231,76,60,0.04)':''}">
                                    <td><span class="rank-num ${i<3?'rank-top':''}" style="font-size:${i<3?'16px':'12px'}">${medalha||i+1}</span></td>
                                    <td>
                                        <div style="font-weight:600;font-size:12px">${Utils.truncateText(eq.desc,22)}</div>
                                        <div style="display:flex;gap:4px;margin-top:2px">
                                            <span class="equip-badge" style="font-size:9px">${eq.id}</span>
                                            <span class="group-tag" style="font-size:9px">${eq.grupo}</span>
                                        </div>
                                    </td>
                                    <td class="text-right" style="color:${c};font-weight:700">${Utils.formatNumber(eq.horasImprod + eq.hrsSemAp,1)}h</td>
                                    <td class="text-right" style="color:${c};font-weight:800">${fmt(eq.custoEstimado)}</td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

        <div class="panel sp-panel" style="margin-top:16px">
            <div class="panel-header">
                <h3><i class="fa-solid fa-circle-info" style="color:#3498DB;margin-right:8px"></i>Metodologia de Cálculo</h3>
            </div>
            <div style="padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;font-size:12px">
                <div style="background:rgba(52,152,219,0.06);padding:10px;border-radius:6px">
                    <b style="color:#3498DB">Custo Improdutividade</b><br>
                    Horas improdutivas × (R$${Config.FINANCIAL.CUSTO_HORA_MAQUINA} máq + R$${Config.FINANCIAL.CUSTO_HORA_OPERADOR} op)
                </div>
                <div style="background:rgba(142,68,173,0.06);padding:10px;border-radius:6px">
                    <b style="color:#8E44AD">Custo Motor Ocioso</b><br>
                    (Hrs motor − Hrs op) × R$${Config.FINANCIAL.CUSTO_HORA_OCIOSO}/h combustível
                </div>
                <div style="background:rgba(243,156,18,0.06);padding:10px;border-radius:6px">
                    <b style="color:#F39C12">Custo S/ Apontamento</b><br>
                    Hrs sem apontamento × R$${Config.FINANCIAL.CUSTO_HORA_OPERADOR}/h operador
                </div>
                <div style="background:rgba(39,174,96,0.06);padding:10px;border-radius:6px">
                    <b style="color:#27AE60">Projeção Anual</b><br>
                    (Custo total / dias período) × ${Config.FINANCIAL.DIAS_ANO} dias úteis agrícolas
                </div>
            </div>
        </div>

        <!-- ── CUSTO POR EQUIPE E POR DIA ─────────────────────────────────── -->
        <div class="sp-grid-2" style="margin-top:16px">
            <!-- CUSTO POR EQUIPE -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-layer-group" style="color:#3498DB;margin-right:8px"></i>Custo Estimado por Equipe</h3>
                    <p class="panel-subtitle">Ranking de custo total de perdas por grupo de frota</p>
                </div>
                <div style="padding:14px;display:flex;flex-direction:column;gap:10px">
                    ${(() => {
                        const grpData = grupoAtivo === 'Todos' ? (d.custoPorGrupo||[]) : (d.custoPorGrupo||[]).filter(g => g.grupo === grupoAtivo);
                        const maxCusto = grpData[0]?.custoTotal || 1;
                        return grpData.length > 0 ? grpData.map((g,i) => {
                            const pctBar = maxCusto > 0 ? (g.custoTotal/maxCusto*100) : 0;
                            const c = i===0?'#E74C3C':i===1?'#F39C12':i===2?'#3498DB':'#64748b';
                            const custoDia = d.diasPeriodo > 0 ? g.custoTotal/d.diasPeriodo : 0;
                            return `<div style="background:rgba(255,255,255,.03);border-radius:8px;padding:10px 12px">
                                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                                    <div>
                                        <span style="font-size:12px;font-weight:700">${Utils.truncateText(g.grupo,22)}</span>
                                        <span style="font-size:10px;opacity:.4;margin-left:6px">${g.equips} equip.</span>
                                    </div>
                                    <div style="text-align:right">
                                        <div style="font-size:14px;font-weight:800;color:${c}">${fmt(g.custoTotal)}</div>
                                        <div style="font-size:10px;opacity:.45">${fmt(custoDia)}/dia</div>
                                    </div>
                                </div>
                                <div style="height:5px;background:rgba(255,255,255,.06);border-radius:3px;overflow:hidden">
                                    <div style="width:${pctBar.toFixed(1)}%;height:100%;background:${c};border-radius:3px"></div>
                                </div>
                                <div style="display:flex;gap:12px;margin-top:6px;font-size:10px;opacity:.6">
                                    <span style="color:#E74C3C">${fmt(g.custoImprod)} improd.</span>
                                    <span style="color:#F39C12">${fmt(g.custoMotor)} motor</span>
                                    <span style="color:#8E44AD">${fmt(g.custoSemAp)} s/ap.</span>
                                </div>
                            </div>`;
                        }).join('') : '<div style="opacity:.4;font-size:12px;padding:8px">Sem dados de grupo disponíveis.</div>';
                    })()}
                </div>
            </div>

            <!-- CUSTO POR DIA -->
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-calendar-days" style="color:#27AE60;margin-right:8px"></i>Evolução Diária de Custos</h3>
                    <p class="panel-subtitle">Custo estimado de perdas por dia no período${grupoAtivo !== 'Todos' ? ' · ' + grupoAtivo : ''}</p>
                </div>
                <div style="padding:14px">
                    ${(() => {
                        const dias = d.custoPorDia || [];
                        if (dias.length === 0) return '<div style="opacity:.4;font-size:12px">Sem dados diários disponíveis.</div>';
                        const maxDia = Math.max(...dias.map(d=>d.custoTotal), 1);
                        const mediaC = dias.length > 0 ? dias.reduce((s,d)=>s+d.custoTotal,0)/dias.length : 0;
                        return `<div style="margin-bottom:8px;font-size:11px;opacity:.5">Média diária: <b style="opacity:1;color:#27AE60">${fmt(mediaC)}</b></div>
                        <div style="display:flex;flex-direction:column;gap:6px;max-height:280px;overflow-y:auto">
                        ${dias.map(dia => {
                            const pct = maxDia > 0 ? (dia.custoTotal/maxDia*100) : 0;
                            const isAcima = dia.custoTotal > mediaC;
                            return `<div style="display:flex;align-items:center;gap:8px">
                                <div style="font-size:10px;opacity:.6;width:68px;flex-shrink:0">${dia.dataFmt||dia.data}</div>
                                <div style="flex:1;height:18px;background:rgba(255,255,255,.04);border-radius:3px;overflow:hidden;position:relative">
                                    <div style="width:${pct.toFixed(1)}%;height:100%;background:${isAcima?'rgba(231,76,60,.5)':'rgba(39,174,96,.5)'};border-radius:3px"></div>
                                </div>
                                <div style="font-size:11px;font-weight:700;color:${isAcima?'#E74C3C':'#27AE60'};width:100px;text-align:right;flex-shrink:0">${fmt(dia.custoTotal)}</div>
                            </div>`;
                        }).join('')}</div>`;
                    })()}
                </div>
            </div>
        </div>

        <!-- ── ANÁLISE BI INTELIGENTE ─────────────────────────────────────── -->
        <div class="panel sp-panel" style="margin-top:16px">
            <div class="panel-header">
                <h3><i class="fa-solid fa-brain" style="color:#8E44AD;margin-right:8px"></i>🧠 Análise Inteligente — Visão Executiva</h3>
                <p class="panel-subtitle">Diagnóstico automático com base nos dados do período${grupoAtivo !== 'Todos' ? ' · ' + grupoAtivo : ''}</p>
            </div>
            <div style="padding:16px;display:flex;flex-direction:column;gap:14px">
                ${(() => {
                    const hrsProd   = topCustososView.reduce((s,e)=>s+(e.horasProd||0),0);
                    const hrsImpR   = topCustososView.reduce((s,e)=>s+(e.horasImprod||0),0);
                    const hrsSemApR = topCustososView.reduce((s,e)=>s+(e.hrsSemAp||0),0);
                    const hrsTotal  = hrsProd + hrsImpR + hrsSemApR + 0.001;
                    const pctProd   = hrsProd/hrsTotal*100;
                    const pctImpR   = hrsImpR/hrsTotal*100;
                    const economiaSe10pct = hrsImpR*0.1*(Config.FINANCIAL.CUSTO_HORA_MAQUINA+Config.FINANCIAL.CUSTO_HORA_OPERADOR);
                    const economiaSe20pct = hrsImpR*0.2*(Config.FINANCIAL.CUSTO_HORA_MAQUINA+Config.FINANCIAL.CUSTO_HORA_OPERADOR);
                    const equipsTop3 = topCustososView.slice(0,3).map(e=>e.desc||e.id).join(', ');
                    const diasPerR   = d.diasPeriodo||1;

                    const insights = [];

                    if (pctImpR > 50) {
                        insights.push({icon:'🚨',cls:'critico',txt:`Improdutividade crítica: ${pctImpR.toFixed(1)}% do tempo total (${Utils.formatNumber(hrsImpR,0)}h) sem gerar produção. Cada 10% reduzido representa <b>${Config.formatCurrency(economiaSe10pct)}</b> de economia no período. Prioridade máxima: mapear e eliminar causas raiz.`});
                    } else if (pctImpR > 30) {
                        insights.push({icon:'⚠️',cls:'alerta',txt:`Improdutividade acima do ideal: ${pctImpR.toFixed(1)}% (${Utils.formatNumber(hrsImpR,0)}h). Reduzir em 10% geraria economia de <b>${Config.formatCurrency(economiaSe10pct)}</b> neste período. Foco em rotas, aguardo de insumos e trocas de turno.`});
                    } else {
                        insights.push({icon:'✅',cls:'bom',txt:`Improdutividade controlada: ${pctImpR.toFixed(1)}% do tempo. Manter o monitoramento diário para garantir que esse índice não aumente com o avanço da safra.`});
                    }

                    if (hrsSemApR > hrsImpR * 0.15) {
                        insights.push({icon:'📋',cls:'alerta',txt:`Horas sem apontamento representam ${Utils.formatNumber(hrsSemApR,0)}h — isso obscurece a análise financeira real. Cada hora sem registro pode esconder perdas ou ganhos não contabilizados. Exigir apontamento 100% da frota.`});
                    }

                    if (topCustososView.length > 0) {
                        const topCusto = topCustososView[0];
                        insights.push({icon:'💰',cls:'critico',txt:`<b>${Utils.truncateText(topCusto.desc||topCusto.id,25)}</b> é o equipamento de maior custo estimado: <b>${Config.formatCurrency(topCusto.custoEstimado)}</b> em ${diasPerR} dias. Esse único equipamento representa ${Utils.formatNumber(topCusto.custoEstimado/(custoTotal||1)*100,0)}% do custo total da frota. Revisão operacional urgente.`});
                    }

                    insights.push({icon:'📈',cls:'bom',txt:`Potencial de melhoria: reduzir a improdutividade em 20% resultaria em <b>${Config.formatCurrency(economiaSe20pct)}</b> de economia no período atual, ou <b>${Config.formatCurrency(economiaSe20pct*(Config.FINANCIAL.DIAS_ANO/diasPerR))}</b> projetados para o ano agrícola.`});

                    return insights.map(i => `
                    <div style="display:flex;gap:12px;padding:12px 14px;border-radius:8px;border-left:3px solid ${i.cls==='critico'?'#E74C3C':i.cls==='alerta'?'#F39C12':'#40800C'};background:${i.cls==='critico'?'rgba(231,76,60,.06)':i.cls==='alerta'?'rgba(243,156,18,.06)':'rgba(64,128,12,.06)'}">
                        <span style="font-size:20px;flex-shrink:0">${i.icon}</span>
                        <div style="font-size:12px;line-height:1.6;color:${i.cls==='critico'?'#E74C3C':i.cls==='alerta'?'#F39C12':'#27AE60'}">${i.txt}</div>
                    </div>`).join('');
                })()}
            </div>
        </div>`;
        sp.querySelectorAll('.fin-grp-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const g = btn.dataset.grupo;
                if (window.app) {
                    window.app._filtroGrupoPorAba = window.app._filtroGrupoPorAba || {};
                    window.app._filtroGrupoPorAba['FINANCEIRO'] = g;
                    window.app.applyFilters();
                } else {
                    this.renderFinanceiro(this._finDataFull, g);
                }
            });
        });
    }
    _saveTurnos(turnos) {
        try { localStorage.setItem('agroanalytics_turnos', JSON.stringify(turnos)); } catch(e) {}
    }
    _loadTurnos() {
        try { const s = localStorage.getItem('agroanalytics_turnos'); if(s) return JSON.parse(s); } catch(e) {}
        return JSON.parse(JSON.stringify(Config.TURNOS_DEFAULT));
    }
    _saveTurnoAtivoIdx(idx) {
        try { localStorage.setItem('agroanalytics_turno_ativo', String(idx)); } catch(e) {}
    }
    _loadTurnoAtivoIdx() {
        try {
            const v = localStorage.getItem('agroanalytics_turno_ativo');
            if (v !== null) return parseInt(v) || 0;
        } catch(e) {}
        return 0;
    }
    // ══════════════════════════════════════════════════════════════════════════
    // ABA: DISPONIBILIDADE MECÂNICA — GATEC
    // ══════════════════════════════════════════════════════════════════════════
    // ══════════════════════════════════════════════════════════════════════════
    // ABA: GATEC × SOLINFTEC — tabela unificada, só equipamentos com COD idêntico
    // ══════════════════════════════════════════════════════════════════════════
    // ══════════════════════════════════════════════════════════════════════════
    // ABA: GATEC × SOLINFTEC — tabela unificada + gráficos circulares + filtros
    // ══════════════════════════════════════════════════════════════════════════
    renderGatec(gatecDataRaw, solinftecResults, filterGrupo, analyzer) {
        const sp = document.getElementById('specialPanel');
        sp.style.display = 'block';
        document.getElementById('stdPanel').style.display = 'none';

        // Normaliza estrutura: aceita array legado ou {acm, acmd1, acmd7}
        let gatecAcm = [], gatecD1 = [], gatecD7 = [];
        if (gatecDataRaw && typeof gatecDataRaw === 'object' && !Array.isArray(gatecDataRaw)) {
            gatecAcm = gatecDataRaw.acm   || [];
            gatecD1  = gatecDataRaw.acmd1 || [];
            gatecD7  = gatecDataRaw.acmd7 || [];
        } else if (Array.isArray(gatecDataRaw)) {
            gatecAcm = gatecDataRaw; // legado: upload manual
        }
        const gatecData = gatecAcm;
        const noGatec = gatecAcm.length === 0;
        const noSolin = !solinftecResults || !solinftecResults.tableData || solinftecResults.tableData.length === 0;

        // ── Helper: parse data GATEC (dd/MM/yyyy ou yyyy-MM-dd ou Date) ────────
        const parseGatecDate = (val) => {
            if (!val) return null;
            if (val instanceof Date) return val;
            const s = String(val).trim();
            // dd/MM/yyyy
            const m1 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
            if (m1) return new Date(+m1[3], +m1[2]-1, +m1[1]);
            // yyyy-MM-dd
            const m2 = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (m2) return new Date(+m2[1], +m2[2]-1, +m2[3]);
            return null;
        };

        // ── Calcula Disp. Solinftec filtrada por intervalo de datas ─────────────
        // rawData: array de registros brutos com d.equipamentoId, d.data (Date),
        // d.grupoOperacao, d.horasOperacionais
        const rawData = (analyzer && analyzer.rawData) ? analyzer.rawData : [];

        // Pré-índice: Map<equipId, registro[]>
        const rawByEquip = new Map();
        rawData.forEach(d => {
            if (!rawByEquip.has(d.equipamentoId)) rawByEquip.set(d.equipamentoId, []);
            rawByEquip.get(d.equipamentoId).push(d);
        });

        // Calcula disponibilidade Solinftec = 100% - (horasManut / totalHoras) no intervalo [ini, fin]
        const calcDispSolin = (equipId, iniDate, finDate) => {
            const regs = rawByEquip.get(equipId);
            if (!regs || !regs.length || !iniDate || !finDate) return null;
            const iniT = iniDate.getTime();
            const finT = finDate.getTime();
            let totalH = 0, manutH = 0;
            regs.forEach(d => {
                if (!d.data) return;
                const t = d.data.getTime();
                if (t < iniT || t > finT) return;
                const h = d.horasOperacionais || 0;
                totalH += h;
                if (d.grupoOperacao === 'MANUTENCAO' || d.grupoOperacao === 'PREVENTIVA') manutH += h;
            });
            if (totalH === 0) return null;
            return Math.max(0, 100 - (manutH / totalH * 100));
        };

        // ── Helpers ──────────────────────────────────────────────────────────
        const dispColor  = (v) => v === null ? '#64748b' : v >= 85 ? '#40800C' : v >= 70 ? '#F39C12' : '#E74C3C';
        const dispLabel  = (v) => v === null ? '—' : v >= 85 ? '✅ Excelente' : v >= 70 ? '⚠️ Atenção' : '🚨 Crítico';
        const fmtH       = (v) => v > 0 ? `${Utils.formatNumber(v,1)}h` : '<span style="opacity:.3">—</span>';
        const fmtPct     = (v, d=1) => v !== null && v !== undefined ? `${Utils.formatNumber(v,d)}%` : '—';

        const dispBarFn = (v, color) => v !== null ? `
            <div style="display:flex;align-items:center;gap:6px">
                <div style="flex:1;height:5px;background:rgba(128,128,128,.2);border-radius:3px;min-width:50px">
                    <div style="width:${Math.min(v,100)}%;height:5px;background:${color};border-radius:3px"></div>
                </div>
                <span style="color:${color};font-weight:800;min-width:40px;text-align:right;font-size:12px">${fmtPct(v)}</span>
            </div>` : '<span style="opacity:.3;font-size:11px">— sem dados —</span>';

        // ── Mapas GATEC (acm = período total, d1 = ontem, d7 = últimos 7 dias) ─
        const buildGatecMap = (list) => {
            const m = new Map();
            (list || []).forEach(gEq => {
                const cod = String(gEq.equipCod || '').replace(/\D/g, '');
                if (cod) m.set(cod, gEq);
            });
            return m;
        };
        const gatecMap  = buildGatecMap(gatecAcm);
        const gatecMapD1= buildGatecMap(gatecD1);
        const gatecMapD7= buildGatecMap(gatecD7);
        const hasD1 = gatecD1.length > 0;
        const hasD7 = gatecD7.length > 0;

        // ── Descobrir grupos disponíveis (Solinftec) ─────────────────────────
        const gruposDisponiveis = [];
        if (!noSolin) {
            const gs = new Set(solinftecResults.tableData.map(eq => eq.grupo || 'SEM GRUPO'));
            ['ALL',...[...gs].sort()].forEach(g => gruposDisponiveis.push(g));
        }

        // ── Estado do filtro ─────────────────────────────────────────────────
        const grupoAtivo = filterGrupo || this._gatecGrupoFiltro || 'ALL';

        // ── Helper: extrair Disp. de um item GATEC ───────────────────────────
        const getDisp = (item) => {
            if (!item) return null;
            const v = item.disponibilidade;
            if (v === null || v === undefined || v === '') return null;
            const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
            return isNaN(n) ? null : n;
        };

        // ── Construir linhas ─────────────────────────────────────────────────
        let allRows = [];
        if (!noSolin) {
            solinftecResults.tableData.forEach(eq => {
                const solCod = String(eq.id || '').replace(/\D/g, '');
                if (!solCod) return;

                // Busca par GATEC nos 3 períodos
                const gEq   = noGatec ? null : (gatecMap.get(solCod)   || null);
                const gEqD1 = hasD1   ? (gatecMapD1.get(solCod) || null) : null;
                const gEqD7 = hasD7   ? (gatecMapD7.get(solCod) || null) : null;

                if (!noGatec && !gEq) return; // só aparece se COD bate no acm

                // ── Disponibilidade GATEC (direto da planilha) ────────────────
                const dispGatecAcm = getDisp(gEq);
                const dispGatecD1  = getDisp(gEqD1);
                const dispGatecD7  = getDisp(gEqD7);

                // ── Períodos de cada janela GATEC → parse datas ───────────────
                const acmIni = gEq   ? parseGatecDate(gEq.periodoIni)    : null;
                const acmFin = gEq   ? parseGatecDate(gEq.periodoFim)    : null;
                const d1Ini  = gEqD1 ? parseGatecDate(gEqD1.periodoIni)  : null;
                const d1Fin  = gEqD1 ? parseGatecDate(gEqD1.periodoFim)  : null;
                const d7Ini  = gEqD7 ? parseGatecDate(gEqD7.periodoIni)  : null;
                const d7Fin  = gEqD7 ? parseGatecDate(gEqD7.periodoFim)  : null;

                // ── Disponibilidade Solinftec calculada no mesmo período ───────
                // Acumulado: usa período do acm GATEC (ou período geral se sem GATEC)
                const dispSolinAcm = calcDispSolin(eq.id, acmIni, acmFin);
                const dispSolinD1  = calcDispSolin(eq.id, d1Ini,  d1Fin);
                const dispSolinD7  = calcDispSolin(eq.id, d7Ini,  d7Fin);

                // Fallback acm: período completo do relatório Solinftec
                let dispSolinAcmFinal = dispSolinAcm;
                if (dispSolinAcmFinal === null) {
                    const total = (eq.horasProdutivas||0)+(eq.horasImprod||0)+(eq.horasManut||0)+(eq.horasClim||0)+(eq.horasPrev||0);
                    dispSolinAcmFinal = total > 0 ? Math.max(0, 100 - ((eq.horasManut||0) / total * 100)) : null;
                }

                allRows.push({
                    cod:  solCod,
                    desc: eq.desc || eq.id || '',
                    grupo: eq.grupo || '',
                    // Disponibilidades GATEC (fonte: planilha GATEC)
                    dispGatec: dispGatecAcm,  // acumulado
                    dispD1:    dispGatecD1,   // ontem
                    dispD7:    dispGatecD7,   // 7 dias
                    // Disponibilidades Solinftec (calculadas no mesmo período do GATEC)
                    dispSolin:    dispSolinAcmFinal, // acumulado (mesma janela do acm)
                    dispSolinD1:  dispSolinD1,       // mesmo intervalo que d1
                    dispSolinD7:  dispSolinD7,        // mesmo intervalo que d7
                    // Períodos
                    periodoAcmIni: gEq   ? (gEq.periodoIni   || '') : '',
                    periodoAcmFin: gEq   ? (gEq.periodoFim   || '') : '',
                    periodoD1Ini:  gEqD1 ? (gEqD1.periodoIni || '') : '',
                    periodoD1Fin:  gEqD1 ? (gEqD1.periodoFim || '') : '',
                    periodoD7Ini:  gEqD7 ? (gEqD7.periodoIni || '') : '',
                    periodoD7Fin:  gEqD7 ? (gEqD7.periodoFim || '') : '',
                    // Horas brutas (acumulado)
                    produtivas:   eq.horasProdutivas || 0,
                    improdutivas: eq.horasImprod     || 0,
                    manutencao:   eq.horasManut      || 0,
                    climatico:    eq.horasClim       || 0,
                    preventiva:   eq.horasPrev       || 0,
                    total: (eq.horasProdutivas||0)+(eq.horasImprod||0)+(eq.horasManut||0)+(eq.horasClim||0)+(eq.horasPrev||0),
                    efOperacional: eq.efOperacional || 0
                });
            });
        }

        // ── Filtrar por grupo ─────────────────────────────────────────────────
        const rows = grupoAtivo === 'ALL' ? allRows : allRows.filter(r => r.grupo === grupoAtivo);

        // ── Ordenar: menor Disp. GATEC primeiro (críticos no topo) ────────────
        // Se empate ou sem GATEC, ordena por dispSolin ascendente
        const rowsSorted = [...rows].sort((a, b) => {
            const da = a.dispGatec !== null ? a.dispGatec : (a.dispSolin !== null ? a.dispSolin : 100);
            const db = b.dispGatec !== null ? b.dispGatec : (b.dispSolin !== null ? b.dispSolin : 100);
            return da - db; // ASC — piores primeiro
        });

        // ── KPIs ─────────────────────────────────────────────────────────────
        const nRows    = rows.length;
        const gatecRows = rows.filter(r => r.dispGatec !== null);
        const avgGatec = gatecRows.length > 0 ? gatecRows.reduce((s,r) => s+r.dispGatec, 0) / gatecRows.length : 0;
        const solinRows= rows.filter(r => r.dispSolin !== null);
        const avgSolin = solinRows.length > 0 ? solinRows.reduce((s,r) => s+r.dispSolin, 0) / solinRows.length : 0;
        const deltaRows= rows.filter(r => r.dispGatec !== null && r.dispSolin !== null);
        const avgDelta = deltaRows.length > 0
            ? deltaRows.reduce((s,r) => s + (r.dispSolin - r.dispGatec), 0) / deltaRows.length
            : null;
        const criticos  = gatecRows.filter(r => r.dispGatec < 70).length;
        const excelente = gatecRows.filter(r => r.dispGatec >= 85).length;
        const atencao   = gatecRows.filter(r => r.dispGatec >= 70 && r.dispGatec < 85).length;

        // Período (usa janela acumulada do primeiro equipamento)
        const periodoStr = rows.length > 0 && rows[0].periodoAcmIni
            ? `${rows[0].periodoAcmIni} → ${rows[0].periodoAcmFin || ''}` : '';

        // ── Banner GATEC não carregado ────────────────────────────────────────
        const gatecBanner = noGatec ? `
        <div style="background:rgba(231,76,60,.08);border:1px solid rgba(231,76,60,.3);border-radius:10px;
                    padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
            <i class="fa-solid fa-triangle-exclamation" style="color:#E74C3C;font-size:18px;flex-shrink:0"></i>
            <div style="flex:1;min-width:180px">
                <div style="font-weight:700;font-size:13px;color:#E74C3C">Planilha GATEC não carregada</div>
                <div style="font-size:11px;opacity:.7;margin-top:2px">Carregamento automático falhou (CORS). Use Upload GATEC na barra lateral.</div>
            </div>
            <label for="gatecFileInput" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:8px 14px;
                   background:#E74C3C;color:#fff;border-radius:6px;font-size:12px;font-weight:700;flex-shrink:0">
                <i class="fa-solid fa-upload"></i> Upload GATEC (.xls)
            </label>
        </div>` : '';

        if (noSolin) {
            sp.innerHTML = `${gatecBanner}
            <div style="text-align:center;padding:60px 24px">
                <i class="fa-solid fa-tractor" style="font-size:56px;color:#3498DB;opacity:.3;display:block;margin-bottom:16px"></i>
                <div style="font-size:18px;font-weight:700;margin-bottom:8px">Dados Solinftec não carregados</div>
                <div style="opacity:.6">Faça upload do arquivo TPL para ver a comparação.</div>
            </div>`;
            return;
        }

        // ── Donut chart data ─────────────────────────────────────────────────
        const donutGatec  = [
            { label:'🚨 Crítico (<70%)',      val: criticos,          color:'#E74C3C' },
            { label:'⚠️ Atenção (70–85%)',    val: atencao,           color:'#F39C12' },
            { label:'✅ Excelente (≥85%)',    val: excelente,         color:'#40800C' },
            { label:'📋 Sem dados GATEC',     val: nRows - gatecRows.length, color:'#64748b' }
        ].filter(d => d.val > 0);

        // Solinftec breakdown — horas totais
        const totalProd  = rows.reduce((s,r) => s+r.produtivas, 0);
        const totalImprod= rows.reduce((s,r) => s+r.improdutivas, 0);
        const totalManut = rows.reduce((s,r) => s+r.manutencao, 0);
        const totalClim  = rows.reduce((s,r) => s+r.climatico, 0);
        const totalHTotal= rows.reduce((s,r) => s+r.total, 0);
        const donutSolin = [
            { label:'Produtivas',    val: totalProd,   color:'#40800C' },
            { label:'Improdutivas',  val: totalImprod, color:'#F39C12' },
            { label:'Manutenção',    val: totalManut,  color:'#E74C3C' },
            { label:'Climático',     val: totalClim,   color:'#3498DB' }
        ].filter(d => d.val > 0);

        // ── Build donut SVG helper ────────────────────────────────────────────
        const buildDonut = (segments, size, id) => {
            const total = segments.reduce((s,d)=>s+d.val,0);
            if (total === 0) return '<div style="opacity:.3;font-size:12px;text-align:center;padding:20px">Sem dados</div>';
            const cx = size/2, cy = size/2, r = size*0.38, innerR = size*0.24;
            let startAngle = -Math.PI/2;
            let paths = '';
            let legendItems = '';
            segments.forEach((seg, i) => {
                const angle = (seg.val / total) * 2 * Math.PI;
                const endAngle = startAngle + angle;
                const x1 = cx + r * Math.cos(startAngle), y1 = cy + r * Math.sin(startAngle);
                const x2 = cx + r * Math.cos(endAngle),   y2 = cy + r * Math.sin(endAngle);
                const ix1= cx + innerR * Math.cos(endAngle),   iy1= cy + innerR * Math.sin(endAngle);
                const ix2= cx + innerR * Math.cos(startAngle), iy2= cy + innerR * Math.sin(startAngle);
                const large = angle > Math.PI ? 1 : 0;
                const pct = (seg.val/total*100).toFixed(1);
                const midAngle = startAngle + angle/2;
                const mx = cx + (r+innerR)/2 * Math.cos(midAngle);
                const my = cy + (r+innerR)/2 * Math.sin(midAngle);
                paths += `<path d="M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${large} 0 ${ix2} ${iy2} Z"
                    fill="${seg.color}" opacity="0.9" stroke="var(--bg-body)" stroke-width="2"
                    data-donut-id="${id}" data-idx="${i}"
                    style="cursor:pointer;transition:opacity .15s"
                    onmouseenter="this.setAttribute('opacity','1');document.getElementById('${id}-tooltip').innerHTML='<b>${seg.label.replace(/'/g,"&apos;")}</b><br>${typeof seg.val === 'number' && seg.val < 200 ? seg.val+' equipamentos' : Utils.formatNumber(seg.val,1)+'h'} (${pct}%)';document.getElementById('${id}-tooltip').style.display='block'"
                    onmouseleave="this.setAttribute('opacity','0.9');document.getElementById('${id}-tooltip').style.display='none'"
                />`;
                legendItems += `<div style="display:flex;align-items:center;gap:6px;font-size:11px;margin-bottom:4px">
                    <div style="width:10px;height:10px;border-radius:2px;background:${seg.color};flex-shrink:0"></div>
                    <span style="opacity:.8">${seg.label}</span>
                    <span style="margin-left:auto;font-weight:700;opacity:.9">${pct}%</span>
                </div>`;
                startAngle = endAngle;
            });
            return `<div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;justify-content:center">
                <div style="position:relative">
                    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${paths}</svg>
                    <div id="${id}-tooltip" style="display:none;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
                         background:rgba(0,0,0,.85);color:#fff;padding:8px 12px;border-radius:8px;font-size:11px;text-align:center;
                         pointer-events:none;white-space:nowrap;z-index:10;line-height:1.5"></div>
                </div>
                <div style="min-width:130px">${legendItems}</div>
            </div>`;
        };

        // ── Filtros de grupo ──────────────────────────────────────────────────
        const isLight = document.body.classList.contains('light') || document.documentElement.classList.contains('light') || document.body.getAttribute('data-theme') === 'light';
        const gruposButtons = gruposDisponiveis.map(g => {
            const active = grupoAtivo === g;
            const count = g === 'ALL' ? allRows.length : allRows.filter(r => r.grupo === g).length;
            const activeBg      = '#27ae60';
            const activeColor   = '#ffffff';
            const inactiveBg    = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)';
            const inactiveColor = isLight ? '#1a1a1a' : 'var(--text-primary)';
            const inactiveBorder= isLight ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.12)';
            return `<button onclick="window.app.visualizer._gatecGrupoFiltro='${g}';window.app.changeCategory('GATEC')"
                style="border:none;cursor:pointer;padding:5px 12px;border-radius:20px;font-size:11px;font-weight:700;
                       background:${active ? activeBg : inactiveBg};
                       color:${active ? activeColor : inactiveColor};
                       border:1px solid ${active ? activeBg : inactiveBorder};
                       transition:all .15s">
                ${g === 'ALL' ? '🌐 Todos' : g} <span style="opacity:.6">(${count})</span>
            </button>`;
        }).join('');

        // ── Render HTML ───────────────────────────────────────────────────────
        sp.innerHTML = `
        ${gatecBanner}

        <!-- TÍTULO + FILTROS -->
        <div style="margin-bottom:16px">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px">
                <h2 style="font-size:20px;font-weight:900;margin:0;letter-spacing:-.4px">
                    <i class="fa-solid fa-screwdriver-wrench" style="color:#E74C3C;margin-right:8px"></i>Disponibilidade GATEC × Solinftec
                    ${periodoStr ? `<span style="font-size:12px;font-weight:400;opacity:.5;margin-left:8px">📅 ${periodoStr}</span>` : ''}
                </h2>
            </div>
            <!-- FILTRO DE EQUIPE -->
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span style="font-size:11px;font-weight:700;opacity:.6;text-transform:uppercase;letter-spacing:.5px">Equipe:</span>
                ${gruposButtons}
            </div>
        </div>

        <!-- KPI CARDS -->
        <div class="sp-hero-section" style="margin-bottom:16px">
            <div class="sp-hero-kpi" style="border-left:4px solid #F39C12"
                 title="Equipamentos com código idêntico encontrado em ambas as fontes">
                <div class="sp-hero-icon" style="color:#F39C12"><i class="fa-solid fa-code-compare"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:#F39C12">
                        ${gatecRows.length}<span style="font-size:16px;opacity:.5"> / ${nRows}</span>
                    </div>
                    <div class="sp-hero-label">Equipamentos com GATEC</div>
                    <div class="sp-hero-sub">${grupoAtivo === 'ALL' ? 'Todas as equipes' : grupoAtivo}</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid ${dispColor(avgGatec)}"
                 title="Média da coluna Disp. da planilha GATEC — Meta ≥ 85%">
                <div class="sp-hero-icon" style="color:${dispColor(avgGatec)}"><i class="fa-solid fa-screwdriver-wrench"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:${dispColor(avgGatec)}">${Utils.formatNumber(avgGatec,1)}%</div>
                    <div class="sp-hero-label">Disp. Média GATEC</div>
                    <div class="sp-hero-sub">${dispLabel(avgGatec)} — Meta ≥ 85%</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid ${dispColor(avgSolin)}"
                 title="Disponibilidade calculada pelo Solinftec = 100% − (Manutenção ÷ Total horas apontados)">
                <div class="sp-hero-icon" style="color:${dispColor(avgSolin)}"><i class="fa-solid fa-tractor"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:${dispColor(avgSolin)}">${Utils.formatNumber(avgSolin,1)}%</div>
                    <div class="sp-hero-label">Disp. Média Solinftec</div>
                    <div class="sp-hero-sub">100% − (Manut ÷ Total)</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid ${avgDelta !== null ? (avgDelta >= 0 ? '#40800C' : '#E74C3C') : '#64748b'}"
                 title="Diferença entre Disp. Solinftec e Disp. GATEC. Positivo = Solinftec melhor; Negativo = GATEC melhor.">
                <div class="sp-hero-icon" style="color:${avgDelta !== null ? (avgDelta >= 0 ? '#40800C' : '#E74C3C') : '#64748b'}">
                    <i class="fa-solid fa-${avgDelta !== null && avgDelta >= 0 ? 'arrow-trend-up' : 'arrow-trend-down'}"></i>
                </div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val" style="color:${avgDelta !== null ? (avgDelta >= 0 ? '#40800C' : '#E74C3C') : '#64748b'}">
                        ${avgDelta !== null ? (avgDelta >= 0 ? '+' : '') + Utils.formatNumber(avgDelta,1) + '%' : '—'}
                    </div>
                    <div class="sp-hero-label">Δ Solinftec − GATEC</div>
                    <div class="sp-hero-sub">${criticos} críticos / ${atencao} atenção / ${excelente} excelentes</div>
                </div>
            </div>
        </div>

        <!-- TABELA UNIFICADA -->
        <div class="panel sp-panel">
            <div class="panel-header">
                <div>
                    <h3><i class="fa-solid fa-table" style="color:#F39C12;margin-right:8px"></i>
                        Equipamentos — Piores primeiros
                        <span style="font-size:11px;font-weight:400;opacity:.6;margin-left:8px">${nRows} equip.${grupoAtivo !== 'ALL' ? ' · '+grupoAtivo : ''}</span>
                    </h3>
                    <p class="panel-subtitle">
                        Para cada janela: <b style="color:#E74C3C">🔴 GATEC</b> = planilha GATEC &nbsp;|&nbsp;
                        <b style="color:#3498DB">🔵 Solinftec</b> = 100%−(Manut÷Total) no mesmo período
                    </p>
                </div>
            </div>
            <div class="table-container">
                <table class="glass-table">
                    <thead>
                        <tr>
                            <th style="min-width:30px">#</th>
                            <th style="min-width:50px">COD.</th>
                            <th style="min-width:150px">Equipamento</th>
                            <th colspan="2" style="text-align:center;background:rgba(231,76,60,.08);border-bottom:2px solid #E74C3C">
                                <i class="fa-solid fa-clock-rotate-left" style="margin-right:4px;color:#E74C3C"></i>D-1 (ontem)
                            </th>
                            <th colspan="2" style="text-align:center;background:rgba(243,156,18,.08);border-bottom:2px solid #F39C12">
                                <i class="fa-solid fa-calendar-week" style="margin-right:4px;color:#F39C12"></i>D-7 (7 dias)
                            </th>
                            <th colspan="2" style="text-align:center;background:rgba(39,174,96,.08);border-bottom:2px solid #27ae60">
                                <i class="fa-solid fa-screwdriver-wrench" style="margin-right:4px;color:#27ae60"></i>Acumulado
                            </th>
                        </tr>
                        <tr style="font-size:10px;opacity:.8">
                            <th colspan="3"></th>
                            <th style="min-width:100px;color:#E74C3C;text-align:center" title="Disp. D-1 extraída da planilha GATEC">GATEC</th>
                            <th style="min-width:100px;color:#3498DB;text-align:center" title="Disp. Solinftec calculada no mesmo período D-1">Solinftec</th>
                            <th style="min-width:100px;color:#E74C3C;text-align:center" title="Disp. D-7 extraída da planilha GATEC">GATEC</th>
                            <th style="min-width:100px;color:#3498DB;text-align:center" title="Disp. Solinftec calculada no mesmo período D-7">Solinftec</th>
                            <th style="min-width:100px;color:#E74C3C;text-align:center" title="Disp. acumulada extraída da planilha GATEC">GATEC</th>
                            <th style="min-width:100px;color:#3498DB;text-align:center" title="Disp. Solinftec calculada no mesmo período acumulado">Solinftec</th>
                        </tr>
                    </thead>
                    <tbody>
                    ${rowsSorted.length === 0 ? `
                        <tr><td colspan="9" style="text-align:center;padding:40px;opacity:.5">
                            ${noGatec ? 'Faça upload do GATEC para ver disponibilidade.' : 'Nenhum equipamento com COD idêntico encontrado.'}
                        </td></tr>` :
                    rowsSorted.map((r, i) => {
                        const critBadge = r.dispGatec !== null && r.dispGatec < 70
                            ? `<span style="background:#E74C3C;color:#fff;font-size:9px;padding:1px 5px;border-radius:3px;margin-left:4px;vertical-align:middle">CRÍTICO</span>`
                            : '';
                        return `<tr>
                            <td style="font-size:11px;opacity:.6">${i+1}</td>
                            <td style="font-family:monospace;font-size:11px;opacity:.8">${r.cod}</td>
                            <td style="font-weight:600;font-size:12px">
                                ${Utils.truncateText(r.desc, 22)}${critBadge}
                                ${r.grupo ? `<div style="font-size:10px;opacity:.4;margin-top:1px">${r.grupo}</div>` : ''}
                            </td>
                            <td style="background:rgba(231,76,60,.04)">${dispBarFn(r.dispD1,    dispColor(r.dispD1))}</td>
                            <td style="background:rgba(52,152,219,.04)">${dispBarFn(r.dispSolinD1,  dispColor(r.dispSolinD1))}</td>
                            <td style="background:rgba(243,156,18,.04)">${dispBarFn(r.dispD7,    dispColor(r.dispD7))}</td>
                            <td style="background:rgba(52,152,219,.04)">${dispBarFn(r.dispSolinD7,  dispColor(r.dispSolinD7))}</td>
                            <td style="background:rgba(39,174,96,.04)">${dispBarFn(r.dispGatec, dispColor(r.dispGatec))}</td>
                            <td style="background:rgba(52,152,219,.04)">${dispBarFn(r.dispSolin,    dispColor(r.dispSolin))}</td>
                        </tr>`;
                    }).join('')}
                    </tbody>
                </table>
            </div>
        </div>`;

        // Salva estado do filtro
        this._gatecGrupoFiltro = grupoAtivo;
    }


    // ══════════════════════════════════════════════════════════════════════════
    // ABA: CONFIG. ANALYTICS 4.0 — Custos e Parâmetros Financeiros
    // ══════════════════════════════════════════════════════════════════════════
    renderConfigTurnos() {
        const sp = document.getElementById('specialPanel');

        // Load saved turnos
        let turnos = [];
        try {
            const saved = localStorage.getItem('agroanalytics_turnos');
            turnos = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(Config.TURNOS_DEFAULT));
        } catch(e) {
            turnos = JSON.parse(JSON.stringify(Config.TURNOS_DEFAULT));
        }

        // Load active turno key
        let activeTurnoKey = null;
        try { activeTurnoKey = localStorage.getItem('agro_turno_ativo'); } catch(e) {}

        // Preset configurations
        const presets = [
            { key: '3x8',  label: '3 turnos × 8h (24h/dia)',  turnoDuration: 8,  count: 3 },
            { key: '2x12', label: '2 turnos × 12h (24h/dia)', turnoDuration: 12, count: 2 },
            { key: '2x10', label: '2 turnos × 10h (20h/dia)', turnoDuration: 10, count: 2 },
            { key: '1x8',  label: '1 turno × 8h (8h/dia)',    turnoDuration: 8,  count: 1 },
            { key: '1x10', label: '1 turno × 10h (10h/dia)',  turnoDuration: 10, count: 1 },
            { key: '1x12', label: '1 turno × 12h (12h/dia)',  turnoDuration: 12, count: 1 },
        ];

        const hhmm = (dec) => {
            const h = Math.floor(Math.abs(dec));
            const m = Math.round((Math.abs(dec) - h) * 60);
            return h.toString().padStart(2,'0') + ':' + m.toString().padStart(2,'0') + ':00';
        };
        const decToH = (str) => {
            if (!str) return 0;
            const p = String(str).split(':');
            return (parseInt(p[0])||0) + (parseInt(p[1]||0))/60 + (parseInt(p[2]||0))/3600;
        };

        const buildTurnoCard = (t, idx) => {
            const dur     = decToH(t.hrsAtividade);
            const disp    = t.dispMecanica || 85;
            const desl    = decToH(t.deslocamento);
            const troca   = decToH(t.trocaTurno);
            const check   = decToH(t.checklist);
            const abast   = decToH(t.abastLubri);
            const ref     = decToH(t.refeicao);
            const mud     = decToH(t.mudancaArea);
            const man     = decToH(t.manobra);
            const insumo  = decToH(t.abastInsumo);
            const isActive = String(t.turno) === String(activeTurnoKey);

            const tempoDescontos = desl + troca + check + abast + ref + mud + man + insumo;
            const dispMecH = dur * (disp / 100);
            const dispProd = Math.max(0, dispMecH - tempoDescontos);
            const pct = dur > 0 ? Math.round((dispProd / dur) * 100) : 0;

            return `<div class="turno-card ${isActive ? 'turno-card-active' : ''}" data-idx="${idx}" style="
                background:${isActive ? 'rgba(64,128,12,0.12)' : 'rgba(255,255,255,0.04)'};
                border:2px solid ${isActive ? '#40800C' : 'rgba(255,255,255,0.1)'};
                border-radius:14px;padding:20px;margin-bottom:16px;position:relative">

                ${isActive ? '<div style="position:absolute;top:12px;right:12px;background:#40800C;color:#fff;font-size:10px;font-weight:800;padding:2px 9px;border-radius:20px">✅ ATIVO NOS CÁLCULOS</div>' : ''}

                <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
                    <div style="font-size:22px;font-weight:900;min-width:80px">
                        Turno <span style="color:${isActive?'#40800C':'#3498DB'}">${t.turno}</span>
                    </div>
                    <input class="tc-desc" data-idx="${idx}" type="text" value="${t.descricao||''}"
                        placeholder="Descrição do turno"
                        style="flex:1;min-width:140px;padding:7px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.15);
                               background:rgba(255,255,255,.07);font-size:13px;font-weight:600">
                    <div style="display:flex;align-items:center;gap:6px;margin-left:auto">
                        <button class="btn-ativar-turno" data-idx="${idx}" style="
                            background:${isActive?'#40800C':'rgba(255,255,255,.1)'};border:none;border-radius:8px;
                            padding:7px 14px;font-size:11px;font-weight:700;cursor:pointer;color:#fff">
                            ${isActive ? '✅ Ativo' : 'Selecionar'}
                        </button>
                        <button class="btn-del-turno" data-idx="${idx}" style="
                            background:rgba(231,76,60,.15);border:1px solid rgba(231,76,60,.3);
                            border-radius:8px;padding:7px 10px;font-size:11px;cursor:pointer;color:#E74C3C">
                            🗑
                        </button>
                    </div>
                </div>

                <!-- Grid de inputs -->
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin-bottom:16px">
                    ${[
                        ['tc-dur','hrsAtividade','Duração do Turno (h)','⏱ Duração total do turno em horas. Ex: 8, 10, 12, 24','dur'],
                        ['tc-disp','dispMecanica','Disponib. Mecânica (%)','🔧 % do tempo em que o equipamento está disponível (não em manutenção). Meta ≥ 85%','disp'],
                        ['tc-desl','deslocamento','Deslocamento (h)','🚜 Tempo de deslocamento sede→talhão (ida e volta). Não é produtivo.','desl'],
                        ['tc-troca','trocaTurno','Troca de Turno (h)','🔄 Tempo de briefing, passagem de turno e acerto de equipe.','troca'],
                        ['tc-check','checklist','Checklist Pré-op. (h)','📋 Tempo de inspeção e checklist antes de iniciar operação.','check'],
                        ['tc-abast','abastLubri','Abast./Lubrif. (h)','⛽ Tempo de abastecimento de combustível e lubrificação.','abast'],
                        ['tc-ref','refeicao','Refeição (h)','🍽 Tempo de parada para refeição.','ref'],
                        ['tc-mud','mudancaArea','Mudança de Área (h)','📍 Tempo de mudança entre talhões durante a jornada.','mud'],
                        ['tc-man','manobra','Manobra (h)','↩️ Tempo de manobra em cabeceiras.','man'],
                        ['tc-insumo','abastInsumo','Abast. Insumo (h)','🌿 Tempo de abastecimento de insumos (fertilizante/herbicida).','insumo'],
                    ].map(([cls, field, label, tip, valKey]) => {
                        const rawVal = field === 'dispMecanica' ? (t[field] || 85) : decToH(t[field]);
                        const displayVal = field === 'dispMecanica' ? rawVal : (rawVal > 0 ? rawVal.toFixed(2) : '0');
                        return `<div style="display:flex;flex-direction:column;gap:4px">
                            <label title="${tip}" style="font-size:10px;font-weight:700;opacity:.7;cursor:help">${label} ⓘ</label>
                            <input class="${cls}" data-idx="${idx}" data-field="${field}" type="number"
                                min="0" step="${field==='dispMecanica'?'1':'0.25'}"
                                max="${field==='dispMecanica'?'100':dur+1}"
                                value="${displayVal}"
                                style="padding:7px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.15);
                                       background:rgba(255,255,255,.07);font-size:12px;width:100%;box-sizing:border-box">
                        </div>`;
                    }).join('')}
                </div>

                <!-- Resultado calculado -->
                <div style="background:rgba(64,128,12,0.08);border:1px solid rgba(64,128,12,0.25);
                            border-radius:10px;padding:12px 16px;display:flex;gap:20px;flex-wrap:wrap;align-items:center">
                    <div style="text-align:center;min-width:80px">
                        <div style="font-size:24px;font-weight:900;color:#40800C">${dispProd.toFixed(1)}h</div>
                        <div style="font-size:10px;opacity:.6;margin-top:2px">Horas Prod. Real</div>
                    </div>
                    <div style="text-align:center;min-width:60px">
                        <div style="font-size:20px;font-weight:800;color:${pct>=70?'#40800C':pct>=50?'#F39C12':'#E74C3C'}">${pct}%</div>
                        <div style="font-size:10px;opacity:.6;margin-top:2px">% Aproveit.</div>
                    </div>
                    <div style="flex:1;min-width:180px;font-size:11px;opacity:.75;line-height:1.6">
                        Disp. Mec.: <b>${dispMecH.toFixed(1)}h</b> (${disp}% de ${dur}h) →
                        Descontos: <b>${tempoDescontos.toFixed(1)}h</b> →
                        <b style="color:#40800C">Prod. real: ${dispProd.toFixed(1)}h</b>
                    </div>
                </div>
            </div>`;
        };

        const presetBar = presets.map(p => `
            <button class="turno-preset-btn" data-key="${p.key}" style="
                padding:7px 14px;border-radius:20px;border:1px solid rgba(255,255,255,.2);
                background:rgba(255,255,255,.06);font-size:11px;font-weight:700;cursor:pointer;color:inherit;
                white-space:nowrap">
                ${p.label}
            </button>`).join('');

        sp.innerHTML = `
        <div style="padding:4px 0">
            <div class="panel sp-panel">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-clock" style="color:#3498DB;margin-right:8px"></i>Configuração de Turnos — Horas Disponíveis para Produção</h3>
                    <p class="panel-subtitle">
                        Configure cada turno operacional com suas características de tempo.
                        O turno marcado como <b>Ativo</b> é usado nos cálculos de meta, eficiência e Score IUP.
                        As horas produtivas reais = Duração × Disp.Mec.(%) − todos os descontos.
                    </p>
                </div>

                <!-- Filtro de preset -->
                <div style="margin-bottom:20px">
                    <div style="font-size:11px;font-weight:700;opacity:.6;margin-bottom:8px;text-transform:uppercase;letter-spacing:.5px">
                        📋 Configurações Pré-definidas (clique para aplicar)
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap">
                        ${presetBar}
                    </div>
                </div>

                <div id="turnoCardsContainer">
                    ${turnos.map((t, i) => buildTurnoCard(t, i)).join('')}
                </div>

                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px">
                    <button id="btnAddTurno" style="
                        padding:9px 18px;border-radius:8px;border:1px dashed rgba(52,152,219,.5);
                        background:rgba(52,152,219,.08);color:#3498DB;font-weight:700;cursor:pointer;font-size:12px">
                        <i class="fa-solid fa-plus"></i> Adicionar Turno
                    </button>
                    <button id="btnSalvarTurnos" style="
                        padding:9px 20px;border-radius:8px;border:none;
                        background:#40800C;color:#fff;font-weight:800;cursor:pointer;font-size:13px">
                        <i class="fa-solid fa-floppy-disk"></i> Salvar Configuração
                    </button>
                    <button id="btnRestaurarTurnos" style="
                        padding:9px 18px;border-radius:8px;border:1px solid rgba(231,76,60,.4);
                        background:rgba(231,76,60,.08);color:#E74C3C;font-weight:700;cursor:pointer;font-size:12px">
                        <i class="fa-solid fa-rotate-left"></i> Restaurar Padrão
                    </button>
                </div>
            </div>

            <!-- Info panel -->
            <div class="panel sp-panel" style="margin-top:12px">
                <div class="panel-header">
                    <h3><i class="fa-solid fa-circle-info" style="color:#3498DB;margin-right:8px"></i>Como os Turnos Impactam os Cálculos</h3>
                </div>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;font-size:12px;line-height:1.7">
                    <div style="background:rgba(64,128,12,.08);border-radius:10px;padding:14px;border-left:3px solid #40800C">
                        <div style="font-weight:800;margin-bottom:4px">🎯 Meta de Horas</div>
                        Meta = Dias Trabalhados × Horas Prod. Real do turno ativo.<br>
                        Exemplo: 5 dias × 4,3h = <b>21,5h de meta</b>.
                    </div>
                    <div style="background:rgba(52,152,219,.08);border-radius:10px;padding:14px;border-left:3px solid #3498DB">
                        <div style="font-weight:800;margin-bottom:4px">📊 Eficiência de Turno (Score IUP)</div>
                        Ef.Turno = Produtivas / Meta.<br>
                        Quanto maior a meta corretamente configurada, mais preciso o Score IUP.
                    </div>
                    <div style="background:rgba(243,156,18,.08);border-radius:10px;padding:14px;border-left:3px solid #F39C12">
                        <div style="font-weight:800;margin-bottom:4px">⚠️ Turno Não Configurado</div>
                        Se o turno ativo não tiver horas configuradas, o sistema usa 4,3h como padrão.<br>
                        Configure corretamente para resultados precisos.
                    </div>
                </div>
            </div>
        </div>`;

        // ----- Event Listeners -----
        const rerenderAll = () => {
            // Rebuild inner cards without full re-render to avoid losing activeTurnoKey
            const container = document.getElementById('turnoCardsContainer');
            if (container) container.innerHTML = turnos.map((t,i) => buildTurnoCard(t,i)).join('');
            bindEvents();
        };

        const readInputs = () => {
            sp.querySelectorAll('.turno-card').forEach(card => {
                const idx = parseInt(card.dataset.idx);
                if (isNaN(idx) || !turnos[idx]) return;
                const t = turnos[idx];
                const desc = card.querySelector('.tc-desc');
                if (desc) t.descricao = desc.value;
                card.querySelectorAll('input[data-field]').forEach(inp => {
                    const field = inp.dataset.field;
                    const val = parseFloat(inp.value) || 0;
                    if (field === 'dispMecanica') {
                        t[field] = Math.min(100, Math.max(0, val));
                    } else {
                        t[field] = hhmm(val);
                    }
                });
            });
        };

        const bindEvents = () => {
            sp.querySelectorAll('.btn-ativar-turno').forEach(btn => {
                btn.addEventListener('click', () => {
                    readInputs();
                    const idx = parseInt(btn.dataset.idx);
                    activeTurnoKey = String(turnos[idx].turno);
                    try { localStorage.setItem('agro_turno_ativo', activeTurnoKey); } catch(e) {}
                    rerenderAll();
                });
            });

            sp.querySelectorAll('.btn-del-turno').forEach(btn => {
                btn.addEventListener('click', () => {
                    readInputs();
                    const idx = parseInt(btn.dataset.idx);
                    if (turnos.length <= 1) return;
                    turnos.splice(idx, 1);
                    rerenderAll();
                });
            });

            sp.querySelectorAll('.turno-preset-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const key = btn.dataset.key;
                    const preset = presets.find(p => p.key === key);
                    if (!preset) return;
                    const newTurnos = [];
                    for (let i = 0; i < preset.count; i++) {
                        const base = Config.TURNOS_DEFAULT[i] || Config.TURNOS_DEFAULT[0];
                        newTurnos.push({
                            ...JSON.parse(JSON.stringify(base)),
                            turno: i + 1,
                            descricao: 'Turno ' + (i + 1),
                            hrsAtividade: hhmm(preset.turnoDuration)
                        });
                    }
                    turnos = newTurnos;
                    activeTurnoKey = '1';
                    try { localStorage.setItem('agro_turno_ativo', activeTurnoKey); } catch(e) {}
                    rerenderAll();
                });
            });
        };

        bindEvents();

        document.getElementById('btnAddTurno').addEventListener('click', () => {
            readInputs();
            const maxTurno = turnos.reduce((m, t) => Math.max(m, t.turno || 0), 0);
            const base = JSON.parse(JSON.stringify(Config.TURNOS_DEFAULT[0]));
            base.turno = maxTurno + 1;
            base.descricao = 'Turno ' + (maxTurno + 1);
            turnos.push(base);
            rerenderAll();
        });

        document.getElementById('btnSalvarTurnos').addEventListener('click', () => {
            readInputs();
            try {
                localStorage.setItem('agroanalytics_turnos', JSON.stringify(turnos));
                if (activeTurnoKey) localStorage.setItem('agro_turno_ativo', activeTurnoKey);
            } catch(e) {}
            // Update Config
            Config.TURNOS_DEFAULT = JSON.parse(JSON.stringify(turnos));
            const btn = document.getElementById('btnSalvarTurnos');
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Salvo!';
            btn.style.background = '#27AE60';
            setTimeout(() => {
                btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Salvar Configuração';
                btn.style.background = '#40800C';
            }, 2500);
            // Notify app to recalculate
            if (window.app && window.app.applyFilters) window.app.applyFilters();
        });

        document.getElementById('btnRestaurarTurnos').addEventListener('click', () => {
            try {
                localStorage.removeItem('agroanalytics_turnos');
                localStorage.removeItem('agro_turno_ativo');
            } catch(e) {}
            this.renderConfigTurnos();
        });
    }

    renderConfigAnalytics() {
        const sp = document.getElementById('specialPanel');
        document.getElementById('stdPanel').style.display = 'none';
        sp.style.display = 'block';

        const f = Config.FINANCIAL;
        let saved = {};
        try { saved = JSON.parse(localStorage.getItem('agro_financial_config') || '{}'); } catch(e) {}
        const maq     = saved.CUSTO_HORA_MAQUINA  ?? f.CUSTO_HORA_MAQUINA;
        const op      = saved.CUSTO_HORA_OPERADOR  ?? f.CUSTO_HORA_OPERADOR;
        const diesel   = saved.PRECO_DIESEL         ?? (f.PRECO_DIESEL || 6.50);
        const paradoLig = saved.CONSUMO_PARADO_LIGADO_LH   ?? (f.CONSUMO_PARADO_LIGADO_LH || 5.0);
        const oci      = Math.round(paradoLig * diesel * 10) / 10;
        const dias     = saved.DIAS_ANO             ?? f.DIAS_ANO;

        // Custos por equipe
        let savedEquipe = {};
        try { savedEquipe = JSON.parse(localStorage.getItem('agro_costs_por_equipe') || '{}'); } catch(e) {}
        const equipes = [
            { cat: 'FERTIRRIGACAO',  label: 'Fertirrigação',    icon: 'fa-water',         color: '#3498DB' },
            { cat: 'HERBICIDA',      label: 'Herbicida',         icon: 'fa-spray-can',     color: '#27AE60' },
            { cat: 'TRATOS',         label: 'Tratos Culturais',  icon: 'fa-leaf',          color: '#40800C' },
            { cat: 'PREPARO',        label: 'Preparo de Solo',   icon: 'fa-seedling',      color: '#8E44AD' },
            { cat: 'LINHA_AMARELA',  label: 'Linha Amarela',     icon: 'fa-truck-pickup',  color: '#F39C12' },
            { cat: 'APOIO',          label: 'Apoio',             icon: 'fa-truck',         color: '#E74C3C' },
        ];

        const getEq = (cat, field) => {
            const s = savedEquipe[cat] || {};
            const d = (Config.COSTS_POR_EQUIPE && Config.COSTS_POR_EQUIPE[cat]) || Config.COSTS_POR_EQUIPE?.DEFAULT || {};
            return s[field] ?? d[field] ?? (field==='custoMaquina'?250:field==='custoOperador'?35:5.0);
        };

        sp.innerHTML = `
        <div class="sp-hero-section">
            <div class="sp-hero-kpi" style="border-left:4px solid #27AE60"
                title="Custo médio por hora do equipamento parado (improdutivo).&#10;Inclui: depreciação, manutenção preventiva, seguro, licenciamento.&#10;Pode ser customizado por equipe na seção abaixo.">
                <div class="sp-hero-icon" style="color:#27AE60"><i class="fa-solid fa-tractor"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val analytics-kpi-maq" style="color:#27AE60">R$${maq}/h</div>
                    <div class="sp-hero-label">Custo Hora Máquina</div>
                    <div class="sp-hero-sub">Padrão global</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #3498DB"
                title="Custo médio do operador por hora, incluindo encargos sociais.&#10;Fórmula: (Salário bruto × (1 + alíquota encargos)) ÷ horas mensais.&#10;Pode ser customizado por equipe na seção abaixo.">
                <div class="sp-hero-icon" style="color:#3498DB"><i class="fa-solid fa-user-helmet-safety"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val analytics-kpi-op" style="color:#3498DB">R$${op}/h</div>
                    <div class="sp-hero-label">Custo Hora Operador</div>
                    <div class="sp-hero-sub">Padrão global</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #F39C12"
                title="Custo do motor ligado sem trabalhar (velocidade=0 em operação improdutiva).&#10;Fórmula: Consumo parado c/ motor ligado (L/h) × Preço diesel (R$/L)&#10;= ${paradoLig}L/h × R$${diesel}/L = R$${oci}/h&#10;&#10;Meta: motor ocioso < 5% das horas totais de motor.">
                <div class="sp-hero-icon" style="color:#F39C12"><i class="fa-solid fa-gas-pump"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val analytics-kpi-oci" style="color:#F39C12">R$${oci}/h</div>
                    <div class="sp-hero-label">Custo Motor Ocioso</div>
                    <div class="sp-hero-sub analytics-kpi-oci-sub">${paradoLig}L/h × R$${diesel}/L</div>
                </div>
            </div>
            <div class="sp-hero-kpi" style="border-left:4px solid #8E44AD"
                title="Dias úteis agrícolas no ano.&#10;Usado para projetar o custo do período selecionado para 1 ano completo.&#10;Fórmula: (Custo do período ÷ Dias do período) × Dias úteis/ano">
                <div class="sp-hero-icon" style="color:#8E44AD"><i class="fa-solid fa-calendar-days"></i></div>
                <div class="sp-hero-body">
                    <div class="sp-hero-val analytics-kpi-dias" style="color:#8E44AD">${dias} dias</div>
                    <div class="sp-hero-label">Dias Úteis/Ano</div>
                    <div class="sp-hero-sub">Base para projeção anual</div>
                </div>
            </div>
        </div>

        <!-- ── PAINEL GLOBAL ── -->
        <div class="panel sp-panel" style="margin-top:16px">
            <div class="panel-header">
                <div>
                    <h3><i class="fa-solid fa-sliders" style="color:#8E44AD;margin-right:8px"></i>Parâmetros Globais — Custo Motor e Projeção</h3>
                    <p class="panel-subtitle">Valores padrão usados quando não há custo específico por equipe definido abaixo.</p>
                </div>
            </div>
            <div style="padding:20px;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px">

                <div style="background:rgba(39,174,96,0.06);border-radius:10px;padding:16px;border:1px solid rgba(39,174,96,0.2)">
                    <div style="font-weight:700;color:#27AE60;margin-bottom:4px"><i class="fa-solid fa-tractor"></i> Custo Hora Máquina (R$/h)</div>
                    <div style="font-size:11px;opacity:.6;margin-bottom:10px">Deprec. + manutenção + seguro do equipamento parado.<br>Ex: trator médio ≈ R$200–350/h.</div>
                    <input id="cfgMaq" type="number" min="0" step="5" value="${maq}"
                        style="width:100%;padding:8px 12px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:rgba(0,0,0,.2);color:inherit;font-size:18px;font-weight:700"
                        title="Custo padrão por hora de equipamento improdutivo.&#10;Sobrescrito por equipe na tabela abaixo.">
                </div>

                <div style="background:rgba(52,152,219,0.06);border-radius:10px;padding:16px;border:1px solid rgba(52,152,219,0.2)">
                    <div style="font-weight:700;color:#3498DB;margin-bottom:4px"><i class="fa-solid fa-user-helmet-safety"></i> Custo Hora Operador (R$/h)</div>
                    <div style="font-size:11px;opacity:.6;margin-bottom:10px">Salário + encargos ÷ horas mensais trabalhadas.<br>Ex: operador ≈ R$30–50/h.</div>
                    <input id="cfgOp" type="number" min="0" step="1" value="${op}"
                        style="width:100%;padding:8px 12px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:rgba(0,0,0,.2);color:inherit;font-size:18px;font-weight:700"
                        title="Custo padrão do operador por hora, com encargos incluídos.&#10;Sobrescrito por equipe na tabela abaixo.">
                </div>

                <div style="background:rgba(231,76,60,0.06);border-radius:10px;padding:16px;border:1px solid rgba(231,76,60,0.2)">
                    <div style="font-weight:700;color:#E74C3C;margin-bottom:4px"><i class="fa-solid fa-gas-pump"></i> Preço do Diesel (R$/L)</div>
                    <div style="font-size:11px;opacity:.6;margin-bottom:10px">Preço atual do diesel por litro. Usado em: Custo Ocioso = Consumo × Preço.<br>Ex: R$6,50/L</div>
                    <input id="cfgDiesel" type="number" min="0" step="0.10" value="${diesel}"
                        style="width:100%;padding:8px 12px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:rgba(0,0,0,.2);color:inherit;font-size:18px;font-weight:700"
                        title="Preço do diesel em R$/litro.&#10;Custo Motor Ocioso = Consumo parado c/ motor ligado (L/h) × Preço diesel (R$/L).&#10;Atualizado conforme cotação do posto da usina.">
                </div>

                <div style="background:rgba(243,156,18,0.06);border-radius:10px;padding:16px;border:1px solid rgba(243,156,18,0.2)">
                    <div style="font-weight:700;color:#F39C12;margin-bottom:4px"><i class="fa-solid fa-gauge"></i> Consumo Parado c/ Motor Ligado (L/h)</div>
                    <div style="font-size:11px;opacity:.6;margin-bottom:10px">Consumo médio do motor parado com motor ligado. Custo Ocioso = Parenti × Diesel.<br>Ex: trator médio ≈ 4–6 L/h</div>
                    <input id="cfgParadoLigado" type="number" min="0" step="0.5" value="${paradoLig}"
                        style="width:100%;padding:8px 12px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:rgba(0,0,0,.2);color:inherit;font-size:18px;font-weight:700"
                        title="Consumo do motor parado ligado (litros/hora).&#10;Linha Amarela: 8–12 L/h | Tratores médios: 4–6 L/h | Pulverizadores: 3–5 L/h.&#10;Use o consumo específico por equipe para maior precisão.">
                </div>

                <div style="background:rgba(142,68,173,0.06);border-radius:10px;padding:16px;border:1px solid rgba(142,68,173,0.2)">
                    <div style="font-weight:700;color:#8E44AD;margin-bottom:4px"><i class="fa-solid fa-calendar-days"></i> Dias Úteis Agrícolas / Ano</div>
                    <div style="font-size:11px;opacity:.6;margin-bottom:10px">Base para extrapolação anual na aba Financeiro.<br>Ex: 330 = 365 − fins de semana − paradas.</div>
                    <input id="cfgDias" type="number" min="1" max="365" step="1" value="${dias}"
                        style="width:100%;padding:8px 12px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:rgba(0,0,0,.2);color:inherit;font-size:18px;font-weight:700"
                        title="Dias úteis agrícolas no ano.&#10;Projeção Anual = (Custo período ÷ Dias período) × Dias Úteis Ano.">
                </div>

            </div>
            <div style="padding:0 20px 20px;display:flex;gap:12px;flex-wrap:wrap">
                <button id="btnSalvarAnalytics" style="padding:10px 24px;border-radius:8px;background:#27AE60;color:#fff;border:none;cursor:pointer;font-size:14px;font-weight:700;display:flex;align-items:center;gap:8px">
                    <i class="fa-solid fa-floppy-disk"></i> Salvar Global
                </button>
                <button id="btnResetAnalytics" style="padding:10px 24px;border-radius:8px;background:transparent;color:inherit;border:1px solid rgba(255,255,255,.2);cursor:pointer;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px">
                    <i class="fa-solid fa-rotate-left"></i> Restaurar Padrão
                </button>
            </div>
        </div>

        <!-- ── PAINEL POR EQUIPE ── -->
        <div class="panel sp-panel" style="margin-top:16px">
            <div class="panel-header">
                <div>
                    <h3><i class="fa-solid fa-users" style="color:#3498DB;margin-right:8px"></i>Custos por Equipe — Precisão Máxima</h3>
                    <p class="panel-subtitle">Configure o custo real por equipamento de cada frota. Estes valores sobrescrevem os globais nos cálculos financeiros.</p>
                </div>
            </div>
            <div style="padding:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:16px">
                ${equipes.map(eq => {
                    const cm = getEq(eq.cat,'custoMaquina');
                    const co = getEq(eq.cat,'custoOperador');
                    const cr = getEq(eq.cat,'consumoParadoLigado');
                    const custoOc = Math.round(cr * diesel * 10)/10;
                    const h = [
                        '<div style="background:rgba(0,0,0,0.15);border-radius:10px;padding:14px;border:1px solid rgba(255,255,255,.08);border-top:3px solid '+eq.color+'">',
                        '<div style="font-weight:700;color:'+eq.color+';margin-bottom:12px;font-size:13px"><i class="fa-solid '+eq.icon+'"></i> '+eq.label+'</div>',
                        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">',
                        '<div>',
                        '<div style="font-size:9px;text-transform:uppercase;letter-spacing:.8px;opacity:.5;margin-bottom:3px">Máquina R$/h</div>',
                        '<input data-cat="'+eq.cat+'" data-field="custoMaquina" type="number" min="0" step="5" value="'+cm+'"',
                        ' style="width:100%;padding:5px 8px;border-radius:5px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.2);color:inherit;font-size:15px;font-weight:700"',
                        ' title="Custo hora máquina para '+eq.label+'. Deprec.+manut.+seguro.">',
                        '</div>',
                        '<div>',
                        '<div style="font-size:9px;text-transform:uppercase;letter-spacing:.8px;opacity:.5;margin-bottom:3px">Operador R$/h</div>',
                        '<input data-cat="'+eq.cat+'" data-field="custoOperador" type="number" min="0" step="1" value="'+co+'"',
                        ' style="width:100%;padding:5px 8px;border-radius:5px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.2);color:inherit;font-size:15px;font-weight:700"',
                        ' title="Custo hora operador para '+eq.label+' (salário+encargos÷horas mensais).">',
                        '</div>',
                        '<div>',
                        '<div style="font-size:9px;text-transform:uppercase;letter-spacing:.8px;opacity:.5;margin-bottom:3px">Parado Ligado L/h</div>',
                        '<input data-cat="'+eq.cat+'" data-field="consumoParadoLigado" type="number" min="0" step="0.5" value="'+cr+'"',
                        ' style="width:100%;padding:5px 8px;border-radius:5px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.2);color:inherit;font-size:15px;font-weight:700"',
                        ' title="Consumo parado ligado (L/h). Custo Ocioso = '+cr+'L/h × R$'+diesel+'/L = R$'+custoOc+'/h">',
                        '</div>',
                        '</div>',
                        '<div style="margin-top:8px;font-size:10px;opacity:.5">',
                        'Custo improd.: R$'+(cm+co)+'/h | Motor ocioso: R$'+custoOc+'/h',
                        '</div>',
                        '</div>'
                    ].join('');
                    return h;
                }).join('')}
            </div>
            <div style="padding:0 16px 16px;display:flex;gap:12px;flex-wrap:wrap">
                <button id="btnSalvarEquipe" style="padding:10px 24px;border-radius:8px;background:#3498DB;color:#fff;border:none;cursor:pointer;font-size:14px;font-weight:700;display:flex;align-items:center;gap:8px">
                    <i class="fa-solid fa-floppy-disk"></i> Salvar Custos por Equipe
                </button>
                <button id="btnResetEquipe" style="padding:10px 24px;border-radius:8px;background:transparent;color:inherit;border:1px solid rgba(255,255,255,.2);cursor:pointer;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px">
                    <i class="fa-solid fa-rotate-left"></i> Restaurar Padrões
                </button>
            </div>
        </div>

        <div class="panel sp-panel" style="margin-top:16px">
            <div class="panel-header">
                <h3><i class="fa-solid fa-circle-info" style="color:#3498DB;margin-right:8px"></i>Como cada parâmetro entra nos cálculos</h3>
            </div>
            <div style="padding:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;font-size:12px">
                <div style="background:rgba(52,152,219,0.05);border-radius:8px;padding:12px;border-left:3px solid #3498DB">
                    <b style="color:#3498DB">Custo Improdutividade</b>
                    <div style="margin-top:6px;font-family:monospace;font-size:11px;opacity:.9">Hrs Improdutivas × (Máq + Op)</div>
                    <div style="margin-top:6px;opacity:.6;line-height:1.5">Horas com motor ligado, operador presente, sem produção. Não inclui manutenção nem climático.</div>
                </div>
                <div style="background:rgba(243,156,18,0.05);border-radius:8px;padding:12px;border-left:3px solid #F39C12">
                    <b style="color:#F39C12">Custo Motor Ocioso</b>
                    <div style="margin-top:6px;font-family:monospace;font-size:11px;opacity:.9">Hrs Motor Improdutivas × Ocioso</div>
                    <div style="margin-top:6px;opacity:.6;line-height:1.5">Combustível consumido com motor ligado mas equipamento parado ou em espera.</div>
                </div>
                <div style="background:rgba(231,76,60,0.05);border-radius:8px;padding:12px;border-left:3px solid #E74C3C">
                    <b style="color:#E74C3C">Custo Sem Apontamento</b>
                    <div style="margin-top:6px;font-family:monospace;font-size:11px;opacity:.9">Hrs S/ Apt. × Custo Operador</div>
                    <div style="margin-top:6px;opacity:.6;line-height:1.5">Horas não registradas — mínimo é o custo do operador presente.</div>
                </div>
                <div style="background:rgba(39,174,96,0.05);border-radius:8px;padding:12px;border-left:3px solid #27AE60">
                    <b style="color:#27AE60">Projeção Anual</b>
                    <div style="margin-top:6px;font-family:monospace;font-size:11px;opacity:.9">(Custo ÷ Dias período) × Dias/Ano</div>
                    <div style="margin-top:6px;opacity:.6;line-height:1.5">Extrapolação do custo do período para 1 ano agrícola completo.</div>
                </div>
            </div>
        </div>`;

        document.getElementById('btnSalvarAnalytics').addEventListener('click', () => {
            const novoMaq    = parseFloat(document.getElementById('cfgMaq').value)    || 250;
            const novoOp     = parseFloat(document.getElementById('cfgOp').value)     || 35;
            const novoDiesel = parseFloat(document.getElementById('cfgDiesel').value) || 6.50;
            const novoRal    = parseFloat(document.getElementById('cfgParadoLigado').value)|| 5.0;
            const novoOci    = Math.round(novoRal * novoDiesel * 10) / 10;
            const novoDias   = parseInt(document.getElementById('cfgDias').value)     || 330;

            Config.FINANCIAL.CUSTO_HORA_MAQUINA   = novoMaq;
            Config.FINANCIAL.CUSTO_HORA_OPERADOR  = novoOp;
            Config.FINANCIAL.CUSTO_HORA_OCIOSO    = novoOci;
            Config.FINANCIAL.PRECO_DIESEL         = novoDiesel;
            Config.FINANCIAL.CONSUMO_PARADO_LIGADO_LH   = novoRal;
            Config.FINANCIAL.DIAS_ANO             = novoDias;

            try {
                localStorage.setItem('agro_financial_config', JSON.stringify({
                    CUSTO_HORA_MAQUINA: novoMaq, CUSTO_HORA_OPERADOR: novoOp,
                    CUSTO_HORA_OCIOSO: novoOci, PRECO_DIESEL: novoDiesel,
                    CONSUMO_PARADO_LIGADO_LH: novoRal, DIAS_ANO: novoDias
                }));
            } catch(e) {}

            const btn = document.getElementById('btnSalvarAnalytics');
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Salvo!';
            btn.style.background = '#40800C';
            setTimeout(() => { btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Salvar Global'; btn.style.background = '#27AE60'; }, 2500);
            // Atualizar os KPI cards com os novos valores imediatamente
            const novoOci2 = Math.round(novoRal * novoDiesel * 10) / 10;
            const kpiMaq  = document.querySelector('.analytics-kpi-maq');
            const kpiOp   = document.querySelector('.analytics-kpi-op');
            const kpiOci  = document.querySelector('.analytics-kpi-oci');
            const kpiDias = document.querySelector('.analytics-kpi-dias');
            const kpiOciSub = document.querySelector('.analytics-kpi-oci-sub');
            if (kpiMaq)  kpiMaq.textContent  = 'R$' + novoMaq + '/h';
            if (kpiOp)   kpiOp.textContent   = 'R$' + novoOp  + '/h';
            if (kpiOci)  kpiOci.textContent  = 'R$' + novoOci2 + '/h';
            if (kpiDias) kpiDias.textContent = novoDias + ' dias';
            if (kpiOciSub) kpiOciSub.textContent = novoRal + 'L/h × R$' + novoDiesel + '/L';
            if (window.app && window.app._onFinancialConfigChanged) window.app._onFinancialConfigChanged();
        });

        document.getElementById('btnResetAnalytics').addEventListener('click', () => {
            document.getElementById('cfgMaq').value     = 250;
            document.getElementById('cfgOp').value      = 35;
            document.getElementById('cfgDiesel').value  = 6.50;
            document.getElementById('cfgParadoLigado').value = 5.0;
            document.getElementById('cfgDias').value    = 330;
        });

        // Salvar custos por equipe
        document.getElementById('btnSalvarEquipe').addEventListener('click', () => {
            const novoDiesel = parseFloat(document.getElementById('cfgDiesel').value) || 6.50;
            const result = {};
            sp.querySelectorAll('input[data-cat]').forEach(inp => {
                const cat   = inp.dataset.cat;
                const field = inp.dataset.field;
                if (!result[cat]) result[cat] = {};
                result[cat][field] = parseFloat(inp.value) || 0;
            });
            try { localStorage.setItem('agro_costs_por_equipe', JSON.stringify(result)); } catch(e) {}

            // Atualiza Config.COSTS_POR_EQUIPE em memória
            if (Config.COSTS_POR_EQUIPE) {
                for (const [cat, vals] of Object.entries(result)) {
                    if (!Config.COSTS_POR_EQUIPE[cat]) Config.COSTS_POR_EQUIPE[cat] = {};
                    Object.assign(Config.COSTS_POR_EQUIPE[cat], vals);
                }
            }

            const btn = document.getElementById('btnSalvarEquipe');
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Salvo!';
            btn.style.background = '#40800C';
            setTimeout(() => { btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Salvar Custos por Equipe'; btn.style.background = '#3498DB'; }, 2500);
            if (window.app && window.app._onFinancialConfigChanged) window.app._onFinancialConfigChanged();
        });

        document.getElementById('btnResetEquipe').addEventListener('click', () => {
            try { localStorage.removeItem('agro_costs_por_equipe'); } catch(e) {}
            this.renderConfigAnalytics();
        });
    }


}