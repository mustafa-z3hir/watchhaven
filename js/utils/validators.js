// js/utils/validators.js

const YASAKLI_KELIMELER = [
    'admin', 'moderator', 'mod', 'sistem', 'destek', 'support', 'root', 'owner',
    'official', 'watchhaven', 'resmi', 'yetkili', 'kurucu', 'founder'
];

const YASAKLI_PATTERNS = [
    /^\d+$/, /^anonim/i, /^misafir/i, /^user\d+$/i, /^test/i, /^\./, /\.$/, /_{2,}/, /\.{2,}/
];

export const validators = {
    emailGecerli(email) {
        const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return regex.test(email) && email.length <= 100;
    },
    
    kullaniciAdiGecerli(username) {
        const trimmed = username.trim();
        
        if (trimmed.length < 3 || trimmed.length > 20) {
            return { gecerli: false, hata: "3-20 karakter arası olmalı" };
        }
        
        if (!/^[a-zA-Z0-9_.]+$/.test(trimmed)) {
            return { gecerli: false, hata: "Sadece harf, rakam, _ ve . kullanılabilir" };
        }
        
        for (let pattern of YASAKLI_PATTERNS) {
            if (pattern.test(trimmed)) {
                return { gecerli: false, hata: "Bu format kullanılamaz" };
            }
        }
        
        const lower = trimmed.toLowerCase();
        for (let kelime of YASAKLI_KELIMELER) {
            if (lower.includes(kelime)) {
                return { gecerli: false, hata: "Bu kullanıcı adı yasaklı" };
            }
        }
        
        return { gecerli: true };
    },
    
    sifreGecerli(password) {
        if (password.length < 6) {
            return { gecerli: false, hata: "En az 6 karakter olmalı" };
        }
        if (password.length > 50) {
            return { gecerli: false, hata: "Çok uzun" };
        }
        return { gecerli: true };
    }
};