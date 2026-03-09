/* ==========================================================================
   GERENCIADOR DE ESTADO - SIGNALS
   ========================================================================== */

class Signal {
    constructor(initialValue) {
        this._value = initialValue;
        this._subscribers = new Set();
    }
    
    get value() {
        return this._value;
    }
    
    set value(newValue) {
        if (this._value !== newValue) {
            this._value = newValue;
            this.notify();
        }
    }
    
    subscribe(callback) {
        this._subscribers.add(callback);
        callback(this._value);
        return () => this._subscribers.delete(callback);
    }
    
    notify() {
        this._subscribers.forEach(callback => callback(this._value));
    }
    
    update(updater) {
        this.value = updater(this._value);
    }
}

class Computed {
    constructor(dependencies, compute) {
        this._dependencies = dependencies;
        this._compute = compute;
        this._value = null;
        this._subscribers = new Set();
        
        this._update = this._update.bind(this);
        dependencies.forEach(dep => dep.subscribe(this._update));
        this._update();
    }
    
    get value() {
        return this._value;
    }
    
    _update() {
        const newValue = this._compute();
        if (this._value !== newValue) {
            this._value = newValue;
            this._subscribers.forEach(callback => callback(this._value));
        }
    }
    
    subscribe(callback) {
        this._subscribers.add(callback);
        callback(this._value);
        return () => this._subscribers.delete(callback);
    }
}

class StateManager {
    constructor() {
        this.signals = new Map();
        this.computed = new Map();
    }
    
    createSignal(key, initialValue) {
        if (!this.signals.has(key)) {
            this.signals.set(key, new Signal(initialValue));
        }
        return this.signals.get(key);
    }
    
    getSignal(key) {
        return this.signals.get(key);
    }
    
    createComputed(key, dependencies, compute) {
        if (!this.computed.has(key)) {
            const deps = dependencies.map(dep => {
                if (typeof dep === 'string') return this.signals.get(dep);
                return dep;
            }).filter(Boolean);
            
            this.computed.set(key, new Computed(deps, compute));
        }
        return this.computed.get(key);
    }
    
    getComputed(key) {
        return this.computed.get(key);
    }
    
    batch(updates) {
        const oldValues = new Map();
        updates.forEach((value, key) => {
            const signal = this.signals.get(key);
            if (signal) oldValues.set(key, signal.value);
        });
        
        updates.forEach((value, key) => {
            const signal = this.signals.get(key);
            if (signal) signal._value = value;
        });
        
        updates.forEach((_, key) => {
            const signal = this.signals.get(key);
            if (signal) signal.notify();
        });
    }
    
    reset() {
        this.signals.clear();
        this.computed.clear();
    }
}

// Instância global
const AppState = new StateManager();

// Inicializa sinais padrão
AppState.createSignal('loading', false);
AppState.createSignal('theme', localStorage.getItem(Config.APP.STORAGE_KEY) || 'dark');
AppState.createSignal('currentCategory', 'ALL');
AppState.createSignal('currentFilter', 'TODAS');
AppState.createSignal('rawData', []);
AppState.createSignal('processedData', []);
AppState.createSignal('analyzer', null);
AppState.createSignal('lastUpdate', null);
AppState.createSignal('sidebarOpen', false);
AppState.createSignal('error', null);
AppState.createSignal('notifications', []);
