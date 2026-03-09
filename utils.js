/* ==========================================================================
   UTILS - FUNÇÕES AUXILIARES
   ========================================================================== */

const Utils = {
    formatNumber: (value, decimals = 2) => {
        if (value == null || isNaN(value) || value === 0) return '0';
        return value.toFixed(decimals).replace('.', ',');
    },

    timeToDecimalHours: (timeStr) => {
        if (!timeStr) return 0;
        const str = String(timeStr).trim();
        if (str === '' || str === '0') return 0;
        if (!isNaN(str) && !str.includes(':')) return parseFloat(str);
        const parts = str.split(':');
        if (parts.length < 2) return 0;
        return (parseInt(parts[0]) || 0) + (parseInt(parts[1]) || 0) / 60 + (parseInt(parts[2]) || 0) / 3600;
    },

    truncateText: (text, maxLength = 25) => {
        if (!text) return '';
        const str = String(text);
        return str.length <= maxLength ? str : str.substring(0, maxLength) + '...';
    },

    generateId: () => '_' + Math.random().toString(36).substr(2, 9),

    fixEncoding: (text) => {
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
    },

    parseDate: (dateValue) => {
        if (!dateValue) return null;
        if (typeof dateValue === 'string') {
            // DD/MM/YYYY HH:MM:SS
            const parts = dateValue.split(' ')[0].split('/');
            if (parts.length === 3) {
                const d = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
                if (!isNaN(d)) return d;
            }
        }
        if (typeof dateValue === 'number') {
            return new Date(Math.round((dateValue - 25569) * 86400 * 1000));
        }
        return null;
    },

    formatDate: (date) => {
        if (!date) return '';
        return date.getDate().toString().padStart(2,'0') + '/' +
               (date.getMonth()+1).toString().padStart(2,'0') + '/' +
               date.getFullYear();
    },

    startOfWeek: (date) => {
        const d = new Date(date);
        d.setDate(d.getDate() - d.getDay());
        d.setHours(0,0,0,0);
        return d;
    },

    startOfFortnite: (date) => {
        const d = new Date(date);
        const day = d.getDate();
        if (day >= 16) {
            d.setDate(16);
        } else {
            d.setDate(1);
        }
        d.setHours(0,0,0,0);
        return d;
    },

    startOfMonth: (date) => new Date(date.getFullYear(), date.getMonth(), 1)
};
