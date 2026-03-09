/* ==========================================================================
   PROCESSADOR DE DADOS - v4.2
   CORREÇÕES:
   - parseCsv: remove BOM, parser RFC4180, parseDate robusto
   - parseGatecFile: usa XLSX.js (já carregado) em vez de TextDecoder('latin-1')
   ========================================================================== */

class IntelligentProcessor {
    async processFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    let jsonData = [];
                    const isCsv = /\.(csv|txt)$/i.test(file.name) ||
                                  file.type === 'text/csv' || file.type === 'text/plain';

                    if (isCsv) {
                        const text = new TextDecoder('utf-8').decode(new Uint8Array(e.target.result));
                        jsonData = this.parseCsv(text);
                    } else {
                        const workbook = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
                        const sheet = workbook.Sheets[workbook.SheetNames[0]];
                        jsonData = XLSX.utils.sheet_to_json(sheet, { defval: '' });
                    }

                    if (!jsonData || jsonData.length === 0) {
                        alert('Arquivo vazio ou sem dados reconhecidos!');
                        return resolve([]);
                    }

                    console.log('📋 Cabeçalhos encontrados:', Object.keys(jsonData[0]));
                    const normalized = this.normalizeData(jsonData);
                    const excluidos  = jsonData.length - normalized.length;
                    console.log(`✅ ${normalized.length} registros processados (${excluidos} inativos excluídos)`);

                    const grupos  = [...new Set(normalized.map(d => d.grupoEquipamento))].sort();
                    console.log('Grupos de equipamento:', grupos);

                    const comData = normalized.filter(d => d.data).length;
                    console.log(`📅 Registros com data: ${comData} de ${normalized.length}`);

                    resolve(normalized);
                } catch (err) {
                    console.error('Erro ao processar:', err);
                    alert('Erro ao ler arquivo: ' + err.message);
                    reject(err);
                }
            };
            reader.onerror = (error) => reject(error);
            reader.readAsArrayBuffer(file);
        });
    }

    parseCsv(text) {
        const cleanText = text.replace(/^\uFEFF/, '');
        const lines = cleanText.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) return [];

        const sep = lines[0].split(';').length > lines[0].split(',').length ? ';' : ',';

        const parseLine = (line) => {
            const fields = [];
            let cur = '', inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (ch === '"') {
                    if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
                    else inQuotes = !inQuotes;
                } else if (ch === sep && !inQuotes) {
                    fields.push(cur.trim()); cur = '';
                } else { cur += ch; }
            }
            fields.push(cur.trim());
            return fields;
        };

        const headers = parseLine(lines[0]).map(h => this.fixEncoding(h.replace(/^"|"$/g, '').trim()));
        console.log('📋 Headers CSV:', headers);
        console.log('📋 Separador:', sep === ';' ? 'ponto-e-virgula' : 'virgula', '| Linhas:', lines.length);

        return lines.slice(1).map(line => {
            const vals = parseLine(line);
            const row  = {};
            headers.forEach((h, i) => { row[h] = (vals[i] || '').replace(/^"|"$/g, '').trim(); });
            return row;
        }).filter(r => Object.values(r).some(v => v !== ''));
    }

    parseCsvDirect(csvText) {
        return this.parseCsv(csvText);
    }

    fixEncoding(text) {
        if (!text || typeof text !== 'string') return text;
        const rep = {
            'Ã‡':'Ç','Ã§':'ç','Ã£':'ã','Ã¡':'á','Ã©':'é','Ãª':'ê',
            'Ã­':'í','Ã³':'ó','Ã´':'ô','Ãµ':'õ','Ãº':'ú','Ã¼':'ü',
            'Ã€':'À','Ã‚':'Â','Ãƒ':'Ã','Ã‰':'É','ÃŠ':'Ê','Ã"':'Ó',
            'Ã"':'Ô','Ã•':'Õ','Ãš':'Ú','Ã ':'à'
        };
        let t = text;
        for (const [w, c] of Object.entries(rep)) t = t.split(w).join(c);
        return t;
    }

    parseDate(dateValue) {
        if (dateValue === null || dateValue === undefined || dateValue === '') return null;

        // 1. Numero serial tipo number (ex: 46030 = 08/01/2026)
        //    O GAS setValues auto-converte "DD/MM/YYYY" para serial internamente
        if (typeof dateValue === 'number') {
            if (dateValue > 40000 && dateValue < 60000) {
                const d = new Date(Math.round((dateValue - 25569) * 86400 * 1000));
                if (!isNaN(d.getTime())) return d;
            }
            return null;
        }

        if (typeof dateValue !== 'string') return null;

        const str = String(dateValue).replace(/[\uFEFF]/g, '').replace(/\r/g, '').trim();
        if (!str || str === '0') return null;

        // 2. Serial como string ex: "46030"
        if (/^\d{4,6}$/.test(str)) {
            const n = parseInt(str);
            if (n > 40000 && n < 60000) {
                const d = new Date(Math.round((n - 25569) * 86400 * 1000));
                if (!isNaN(d.getTime())) return d;
            }
        }

        // 3. ISO: "2026-01-08" ou "2026-01-08T00:00:00"
        const m3 = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m3) {
            const d = new Date(+m3[1], +m3[2]-1, +m3[3]);
            if (!isNaN(d.getTime())) return d;
        }

        // 4. BR: "08/01/2026" ou "08/01/2026 08:15"
        const m4 = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (m4) {
            const dia = +m4[1], mes = +m4[2], ano = +m4[3];
            if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 && ano > 2000) {
                const d = new Date(ano, mes-1, dia);
                if (!isNaN(d.getTime())) return d;
            }
        }

        // 5. Traco: "08-01-2026"
        const m5 = str.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
        if (m5) {
            const d = new Date(+m5[3], +m5[2]-1, +m5[1]);
            if (!isNaN(d.getTime())) return d;
        }

        // 6. Fallback Date()
        const fb = new Date(str);
        if (!isNaN(fb.getTime()) && fb.getFullYear() > 2000 && fb.getFullYear() < 2100) return fb;

        return null;
    }

    timeToDecimalHours(timeStr) {
        if (!timeStr) return 0;
        const str = String(timeStr).trim();
        if (str === '' || str === '0') return 0;
        if (!isNaN(str) && !str.includes(':')) return parseFloat(str);
        const parts = str.split(':');
        if (parts.length < 2) return 0;
        return (parseInt(parts[0]) || 0) + (parseInt(parts[1]) || 0) / 60 + (parseInt(parts[2]) || 0) / 3600;
    }

    normalizeData(rawData) {
        const data = rawData.map(row => {
            const n = {};
            for (const k of Object.keys(row)) n[this.fixEncoding(k.trim())] = row[k];
            return n;
        });

        const headers = Object.keys(data[0] || {});
        console.log('📋 Headers normalizados:', headers);

        const findCol = (...opts) => {
            for (const opt of opts) {
                const exact = headers.find(h => h.toUpperCase().trim() === opt.toUpperCase().trim());
                if (exact) { console.log(`✅ Coluna encontrada: "${opt}" -> "${exact}"`); return exact; }
            }
            for (const opt of opts) {
                const partial = headers.find(h => h.toUpperCase().includes(opt.toUpperCase()));
                if (partial) { console.log(`✅ Coluna encontrada (parcial): "${opt}" -> "${partial}"`); return partial; }
            }
            console.log(`❌ Coluna não encontrada: ${opts[0]}`);
            return null;
        };

        const C = {
            equip:      findCol('COD. EQUIPAMENTO','COD EQUIPAMENTO','CODIGO EQUIPAMENTO'),
            operador:   findCol('COD. OPERADOR','COD OPERADOR','OPERADOR'),
            desc:       findCol('DESC.EQUIPAMENTO','DESC EQUIPAMENTO','DESCRICAO EQUIPAMENTO'),
            grupo:      findCol('GRUPO EQUIPAMENTO','GRUPO'),
            horas:      findCol('HRS OPERACIONAIS','HORAS OPERACIONAIS','HRS','HORAS'),
            hrsImplLig: findCol('HRS IMPLEMENTO LIGADO','IMPLEMENTO LIGADO'),
            hrsEsteira: findCol('HRS ESTEIRA LIGADA','ESTEIRA LIGADA'),
            hrsMotor:   findCol('HRS MOTOR LIGADO','MOTOR LIGADO'),
            hrsCorte:   findCol('HRS CORTE BASE AUT LIGADO','CORTE BASE'),
            opDesc:     findCol('DESC.OPERAÇÃO','DESC.OPERACAO','DESC.OPERAÃ‡ÃƒO','OPERACAO'),
            opCod:      findCol('COD. OPERACAO','COD OPERACAO','CODIGO OPERACAO'),
            status:     findCol('DESC.GRUPO OPERAC.','DESC.GRUPO OPERAC','GRUPO OPERACIONAL','STATUS'),
            data:       findCol('DATA/HORA LOCAL','DATA/HORA','DATA','DATA DE INICIO','DATA INICIO'),
            turno:      findCol('COD. TURNO','COD TURNO','TURNO'),
            velocidade: findCol('VELOCIDADE MEDIA','VELOCIDADE'),
            area:       findCol('AREA TRABALHADA ANALITICA','AREA')
        };

        console.log('📊 Mapeamento de colunas:', C);
        if (C.data && data.length > 0) {
            const s = data.slice(0, 3).map(r => r[C.data]);
            console.log('📅 Amostra DATA (top 3):', s.map(v => typeof v + ':' + JSON.stringify(v)));
        }

        const frenteOpLookup = {};
        if (Config && Config.FRENTE_TPL_CATEGORY_BY_OP) {
            for (const [cat, ops] of Object.entries(Config.FRENTE_TPL_CATEGORY_BY_OP)) {
                for (const op of ops) frenteOpLookup[op.toUpperCase().trim()] = cat;
            }
        }

        const result = [];
        let dataCount = 0;

        data.forEach((row) => {
            const rawEquip = C.equip && row[C.equip] ? String(row[C.equip]).trim() : '';
            if (!rawEquip || rawEquip === '0' || rawEquip === 'COD. EQUIPAMENTO') return;

            const codOp  = C.opCod  && row[C.opCod]  ? String(row[C.opCod]).trim()                    : '';
            const descOp = C.opDesc && row[C.opDesc]  ? this.fixEncoding(String(row[C.opDesc]).trim()) : '';
            const grupo  = C.grupo  && row[C.grupo]   ? this.fixEncoding(String(row[C.grupo]).trim())  : 'OUTROS';

            if (Config && Config.EXCLUDED_OPERATIONS && Config.EXCLUDED_OPERATIONS.includes(codOp)) return;
            if (Config && Config.EXCLUDED_DESC_OP && Config.EXCLUDED_DESC_OP.includes(descOp.toUpperCase())) return;

            const grupoNorm = grupo.toUpperCase().trim();
            if (Config && Config.COLHEITA_GRUPOS &&
                Config.COLHEITA_GRUPOS.map(g => g.toUpperCase().trim()).includes(grupoNorm)) return;

            const rawSt   = C.status && row[C.status] ? this.fixEncoding(String(row[C.status]).trim()) : 'Indeterminado';
            const grupoOp = (Config && Config.STATUS_NORMALIZE && Config.STATUS_NORMALIZE[rawSt.toLowerCase()]) || 'INDETERMINADO';

            let dataVal = null;
            if (C.data && row[C.data]) {
                dataVal = this.parseDate(row[C.data]);
                if (dataVal) dataCount++;
            }

            const horas      = this.timeToDecimalHours(C.horas      && row[C.horas]      ? row[C.horas]      : 0);
            const hrsImplLig = this.timeToDecimalHours(C.hrsImplLig && row[C.hrsImplLig] ? row[C.hrsImplLig] : 0);
            const hrsEsteira = this.timeToDecimalHours(C.hrsEsteira && row[C.hrsEsteira] ? row[C.hrsEsteira] : 0);
            const hrsMotor   = this.timeToDecimalHours(C.hrsMotor   && row[C.hrsMotor]   ? row[C.hrsMotor]   : 0);
            const hrsCorte   = this.timeToDecimalHours(C.hrsCorte   && row[C.hrsCorte]   ? row[C.hrsCorte]   : 0);

            const operadorRaw   = C.operador && row[C.operador] ? String(row[C.operador]).trim() : '—';
            const operadorMatch = operadorRaw.match(/^(\d+)\s*-\s*(.+)$/);
            const operadorCod   = operadorMatch ? operadorMatch[1] : operadorRaw;
            const operadorNome  = operadorMatch ? operadorMatch[2] : operadorRaw;

            const isSemApontamento = (Config && Config.SEM_APONTAMENTO_CODES && Config.SEM_APONTAMENTO_CODES.includes(codOp)) ||
                (Config && Config.SEM_APONTAMENTO_DESCS && Config.SEM_APONTAMENTO_DESCS.some(d => descOp.toUpperCase().includes(d)));
            const isManutOficina = Config && Config.MANUTENCAO_OFICINA_CODE && codOp === Config.MANUTENCAO_OFICINA_CODE;

            let categoriaTPL = null;
            if (grupo.toUpperCase() === 'FRENTE TPL') {
                if (codOp && frenteOpLookup[codOp.toUpperCase()])       categoriaTPL = frenteOpLookup[codOp.toUpperCase()];
                else if (descOp) categoriaTPL = frenteOpLookup[descOp.toUpperCase().trim()] || null;
            }

            const codTurnoRaw = C.turno && row[C.turno] ? parseInt(String(row[C.turno]).trim()) : 0;
            const codTurno    = [1,2,3,4,5,6].includes(codTurnoRaw) ? codTurnoRaw : 0;

            const velocidadeMedia = C.velocidade && row[C.velocidade]
                ? parseFloat(String(row[C.velocidade]).replace(',','.')) || 0
                : null;

            result.push({
                equipamentoId:     rawEquip,
                equipamentoDesc:   C.desc && row[C.desc] ? this.fixEncoding(String(row[C.desc]).trim()) : 'Sem Descrição',
                operadorCod, operadorNome,
                grupoEquipamento:  grupo,
                codOperacao:       codOp,
                descOperacao:      descOp || 'SEM OPERAÇÃO',
                grupoOperacao:     grupoOp,
                horasOperacionais: horas,
                hrsImplLig, hrsEsteira, hrsMotor, hrsCorte,
                velocidadeMedia,
                data:              dataVal,
                codTurno, categoriaTPL, isSemApontamento, isManutOficina
            });
        });

        console.log(`📅 Total de registros com data: ${dataCount} de ${result.length}`);
        return result;
    }

    // ── GATEC: usa XLSX.js — sem TextDecoder, funciona com .xls e .xlsx ──────
    async parseGatecFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    // XLSX.js lida com xls/xlsx/ods sem precisar de TextDecoder
                    const workbook = XLSX.read(new Uint8Array(e.target.result), {
                        type: 'array',
                        cellDates: true,
                        cellNF: false,
                        cellText: true
                    });

                    const sheetName = workbook.SheetNames[0];
                    const sheet     = workbook.Sheets[sheetName];

                    // Converte para array de arrays (raw) para análise manual
                    const raw = XLSX.utils.sheet_to_json(sheet, {
                        header: 1,
                        defval: '',
                        blankrows: false
                    });

                    console.log('📋 GATEC — planilha:', sheetName, '| linhas:', raw.length);
                    if (raw.length > 0) console.log('📋 GATEC — primeiras linhas:', raw.slice(0, 5));

                    const results = this._parseGatecRows(raw);
                    console.log(`✅ GATEC: ${results.length} equipamentos processados`);
                    resolve(results);
                } catch (err) {
                    console.error('Erro ao processar GATEC:', err);
                    reject(new Error('Erro ao processar GATEC: ' + err.message));
                }
            };
            reader.onerror = () => reject(new Error('Erro ao ler arquivo GATEC'));
            reader.readAsArrayBuffer(file);
        });
    }

    _parseGatecRows(rows) {
        // Heurística para identificar linhas de dados GATEC
        // Formato esperado: Equip | Permanência(H:MM) | Trabalho(H:MM) | Parados(H:MM) | Atend% | Dispon%
        const results = [];

        const timeToH = (val) => {
            if (!val) return 0;
            const str = String(val).trim();
            if (!str) return 0;
            // Formato H:MM ou HH:MM ou número decimal
            if (str.includes(':')) {
                const [h, m] = str.split(':').map(Number);
                return (h || 0) + (m || 0) / 60;
            }
            if (!isNaN(str)) return parseFloat(str);
            return 0;
        };

        const parsePct = (val) => {
            if (!val) return null;
            const str = String(val).replace('%', '').replace(',', '.').trim();
            const n   = parseFloat(str);
            return isNaN(n) ? null : n;
        };

        // Encontra linha de cabeçalho
        let headerRow = -1;
        const headerKeywords = ['EQUIPAMENTO','PERMANENCIA','PERMANÊNCIA','DISPONIB','TRABALHO'];
        for (let i = 0; i < Math.min(rows.length, 20); i++) {
            const rowStr = rows[i].map(c => String(c).toUpperCase()).join(' ');
            const matchCount = headerKeywords.filter(k => rowStr.includes(k)).length;
            if (matchCount >= 2) { headerRow = i; break; }
        }

        if (headerRow >= 0) {
            // Parse guiado por cabeçalho
            const headers = rows[headerRow].map(c => String(c).toUpperCase().trim());
            console.log('📋 GATEC cabeçalhos:', headers);

            const iEquip = headers.findIndex(h => h.includes('EQUIPAMENTO') || h.includes('DESCRI'));
            const iPerm  = headers.findIndex(h => h.includes('PERMANENC') || h.includes('PERMANÊNC'));
            const iTrab  = headers.findIndex(h => h.includes('TRABALHO') || h.includes('TRABALHADO'));
            const iParad = headers.findIndex(h => h.includes('PARADO'));
            const iAtend = headers.findIndex(h => h.includes('ATEND'));
            const iDisp  = headers.findIndex(h => h.includes('DISPONIB'));

            for (let i = headerRow + 1; i < rows.length; i++) {
                const row = rows[i];
                const equipDesc = iEquip >= 0 ? String(row[iEquip] || '').trim() : '';
                if (!equipDesc || equipDesc.length < 3) continue;
                // Ignora linhas de total/subtotal
                if (/^total|^sub.total|^geral/i.test(equipDesc)) continue;

                const hrsPerm  = iPerm  >= 0 ? timeToH(row[iPerm])  : 0;
                const hrsTrab  = iTrab  >= 0 ? timeToH(row[iTrab])  : 0;
                const hrsParad = iParad >= 0 ? timeToH(row[iParad]) : Math.max(0, hrsPerm - hrsTrab);
                let   atend    = iAtend >= 0 ? parsePct(row[iAtend]) : null;
                let   dispon   = iDisp  >= 0 ? parsePct(row[iDisp])  : null;

                if (atend  === null) atend  = hrsPerm > 0 ? (hrsTrab / hrsPerm) * 100 : 0;
                if (dispon === null) dispon = hrsPerm > 0 ? Math.max(0, 100 - (hrsParad / hrsPerm) * 100) : 100;

                if (hrsPerm < 0.1 && hrsTrab < 0.1) continue;

                results.push({
                    equipDesc:       this.fixEncoding(equipDesc),
                    hrsPermanencia:  hrsPerm,
                    hrsTrabalhado:   hrsTrab,
                    hrsParados:      hrsParad,
                    atendimento:     atend,
                    disponibilidade: dispon
                });
            }
        } else {
            // Fallback: heurística sem cabeçalho
            console.warn('⚠️ GATEC: cabeçalho não encontrado — usando heurística');
            for (const row of rows) {
                if (!row || row.length < 3) continue;
                const equipDesc = String(row[0] || '').trim();
                if (!equipDesc || equipDesc.length < 3 || /^\d+$/.test(equipDesc)) continue;
                if (/^total|^sub.total|^geral|^equip/i.test(equipDesc)) continue;

                const hrsPerm  = timeToH(row[1]);
                const hrsTrab  = timeToH(row[2]);
                const hrsParad = timeToH(row[3]) || Math.max(0, hrsPerm - hrsTrab);
                const atend    = hrsPerm > 0 ? (hrsTrab / hrsPerm) * 100 : 0;
                const dispon   = hrsPerm > 0 ? Math.max(0, 100 - (hrsParad / hrsPerm) * 100) : 100;

                if (hrsPerm < 0.1) continue;

                results.push({
                    equipDesc:       this.fixEncoding(equipDesc),
                    hrsPermanencia:  hrsPerm,
                    hrsTrabalhado:   hrsTrab,
                    hrsParados:      hrsParad,
                    atendimento:     atend,
                    disponibilidade: dispon
                });
            }
        }

        return results;
    }

    /**
     * Parseia o CSV do Google Sheets GATEC
     * Formato esperado:
     *   Periodo Ini | Periodo Final | Equipamento | Descricao | Disp
     *   01/01/2026  | 06/03/2026    | 83108       | 140/GSV/  | 91,00
     *
     * A coluna "Disp" pode mudar de posição mas nunca de nome.
     * O código numérico do equipamento vem na coluna "Equipamento".
     */
    parseGatecCsv(csvText) {
        if (!csvText || !csvText.trim()) return [];

        const lines = csvText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        if (lines.length < 2) return [];

        // Parse CSV RFC4180 (respeita aspas)
        const parseLine = (line) => {
            const result = [];
            let current = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (ch === '"') { inQuotes = !inQuotes; continue; }
                if (ch === ',' && !inQuotes) { result.push(current.trim()); current = ''; }
                else current += ch;
            }
            result.push(current.trim());
            return result;
        };

        // Normaliza datas para dd/MM/yyyy.
        // Aceita: "01/01/2026" (BR), "1/1/2026" (gviz M/D/YYYY), "2026-01-01" (ISO)
        const parseDataGatec = (val) => {
            if (!val) return '';
            const s = String(val).trim();
            // Já no formato dd/MM/yyyy com zero-padding → retorna como está
            if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
            // M/D/YYYY (gviz sem zero-padding) → converte para dd/MM/yyyy
            const m1 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
            if (m1) return String(m1[1]).padStart(2,'0') + '/' + String(m1[2]).padStart(2,'0') + '/' + m1[3];
            // ISO yyyy-MM-dd → converte
            const m2 = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (m2) return m2[3] + '/' + m2[2] + '/' + m2[1];
            return s;
        };

        const headers = parseLine(lines[0]).map(h => String(h).toUpperCase().trim());
        console.log('📋 GATEC CSV headers:', headers);

        // Localiza colunas por nome (posição-independente)
        const iEquip   = headers.findIndex(h => h.includes('EQUIPAMENTO'));
        const iDesc    = headers.findIndex(h => h.includes('DESCRICAO') || h.includes('DESCRIÇÃO') || (h.includes('DESC') && !h.includes('EQUIPAMENTO')));
        const iDisp    = headers.findIndex(h => h === 'DISP' || h.startsWith('DISP'));
        const iPeriIni = headers.findIndex(h => h.includes('PERIODO INI') || h.includes('PERÍODO INI') || h === 'PERIODO INI' || h.endsWith('INI'));
        const iPeriEnd = headers.findIndex(h => h.includes('PERIODO FIN') || h.includes('PERÍODO FIN') || h.includes('FINAL') || h.endsWith('FIM'));

        if (iEquip < 0 || iDisp < 0) {
            console.error('GATEC CSV: colunas obrigatórias não encontradas. Headers:', headers);
            return [];
        }

        const parsePct = (val) => {
            if (!val && val !== 0) return 0;
            const str = String(val).replace('%', '').replace(',', '.').trim();
            const n = parseFloat(str);
            return isNaN(n) ? 0 : n;
        };

        const results = [];
        for (let i = 1; i < lines.length; i++) {
            const row = parseLine(lines[i]);
            if (!row || row.length < 2) continue;

            const equipCod = String(row[iEquip] || '').trim();
            if (!equipCod || equipCod.length < 1) continue;

            const descricao = iDesc >= 0 ? String(row[iDesc] || '').trim() : equipCod;
            const disp      = parsePct(iDisp >= 0 ? row[iDisp] : 0);
            const periIni   = iPeriIni >= 0 ? parseDataGatec(row[iPeriIni]) : '';
            const periFin   = iPeriEnd >= 0 ? parseDataGatec(row[iPeriEnd]) : '';

            results.push({
                equipCod:        this.fixEncoding(equipCod),
                equipDesc:       this.fixEncoding(descricao || equipCod),
                disponibilidade: disp,
                hrsPermanencia:  0, hrsTrabalhado: 0, hrsParados: 0, atendimento: 0,
                periodoIni:      periIni,
                periodoFim:      periFin,
                _fromCsv:        true
            });
        }

        console.log(`✅ GATEC CSV: ${results.length} equipamentos parseados`);
        return results;
    }
}