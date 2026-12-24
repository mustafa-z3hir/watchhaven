// js/core/state.js
export const state = {
    user: null,
    userData: null,
    theme: localStorage.getItem('theme') || 'dark',
    currentPage: window.location.pathname,
    notifications: [],
    unreadMessages: 0,
    player: null,
    currentAnime: null,
    currentEpisode: null,
    
    // State değişikliklerini dinle
    listeners: {},
    
    set(key, value) {
        this[key] = value;
        this.emit(key, value);
    },
    
    on(event, callback) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(callback);
    },
    
    emit(event, data) {
        if (this.listeners[event]) {
            this.listeners[event].forEach(cb => cb(data));
        }
    }
};