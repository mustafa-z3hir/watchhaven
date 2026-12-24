// js/core/router.js
export const router = {
    routes: {
        '/': 'index.html',
        '/index.html': 'index.html',
        '/kesfet.html': 'kesfet.html',
        '/izle.html': 'izle.html',
        '/sohbet.html': 'sohbet.html',
        '/profil.html': 'profil.html',
        '/giris.html': 'giris.html'
    },
    
    navigate(path) {
        window.location.href = path;
    },
    
    getParams() {
        return new URLSearchParams(window.location.search);
    },
    
    back() {
        history.back();
    }
};