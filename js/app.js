// Ana Uygulama Dosyası
import { state } from './core/state.js';
import { auth, db } from './core/firebase-config.js';
import { router } from './core/router.js';
import { uiService } from './modules/ui.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

class App {
    constructor() {
        this.init();
    }

    init() {
        this.setupAuthListener();
        this.setupGlobalEvents();
        this.initTheme();
        this.checkMobile();
        this.setupNavigation();
    }

    setupAuthListener() {
        auth.onAuthStateChanged((user) => {
            if (user) {
                state.set('user', user);
                this.loadUserData(user.uid);
                this.setupNotifications(user.uid);
                this.updateUIForUser(user);
            } else {
                state.set('user', null);
                this.updateUIForGuest();
            }
        });
    }

    async loadUserData(userId) {
        try {
            const userDoc = await getDoc(doc(db, "users", userId));
            if (userDoc.exists()) {
                state.set('userData', userDoc.data());
                this.updateNavAvatar(userDoc.data().avatar);
            }
        } catch (error) {
            console.error("Kullanıcı verisi yüklenirken hata:", error);
        }
    }

    setupNotifications(userId) {
        // Bildirimleri dinlemeye başla
        import('./modules/bildirimler.js').then(({ bildirimService }) => {
            bildirimService.subscribeToNotifications(userId, (notifications) => {
                const unreadCount = notifications.filter(n => !n.read).length;
                this.updateNotificationBadge(unreadCount);
            });
        });
    }

    updateUIForUser(user) {
        // Navigasyon avatarını güncelle
        const navAvatars = document.querySelectorAll('.nav-avatar');
        navAvatars.forEach(avatar => {
            avatar.src = user.photoURL || 'assets/default-avatar.png';
        });

        // Giriş butonlarını gizle
        const authButtons = document.querySelectorAll('.auth-only');
        authButtons.forEach(btn => btn.style.display = 'flex');
    }

    updateUIForGuest() {
        // Navigasyon avatarını default yap
        const navAvatars = document.querySelectorAll('.nav-avatar');
        navAvatars.forEach(avatar => {
            avatar.src = 'assets/default-avatar.png';
        });

        // Giriş butonlarını göster
        const authButtons = document.querySelectorAll('.auth-only');
        authButtons.forEach(btn => btn.style.display = 'none');
    }

    updateNavAvatar(url) {
        const navAvatars = document.querySelectorAll('.nav-avatar');
        navAvatars.forEach(avatar => {
            if (url) avatar.src = url;
        });
    }

    updateNotificationBadge(count) {
        const badges = document.querySelectorAll('.badge');
        badges.forEach(badge => {
            if (count > 0) {
                badge.textContent = count > 99 ? '99+' : count;
                badge.style.display = 'flex';
            } else {
                badge.style.display = 'none';
            }
        });
    }

    setupGlobalEvents() {
        // Global hata yakalama
        window.addEventListener('error', (e) => {
            console.error('Global hata:', e.error);
        });

        // Online/Offline durumu
        window.addEventListener('online', () => {
            uiService.showToast('İnternet bağlantısı kuruldu', 'success');
        });

        window.addEventListener('offline', () => {
            uiService.showToast('İnternet bağlantısı kesildi', 'error');
        });

        // ESC ile modalları kapat
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeAllModals();
            }
        });

        // Dışarı tıklama ile modalları kapat
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.classList.add('hidden');
            }
        });
    }

    initTheme() {
        const savedTheme = localStorage.getItem('theme') || 'dark';
        document.documentElement.setAttribute('data-theme', savedTheme);
        state.set('theme', savedTheme);
    }

    toggleTheme() {
        const currentTheme = state.theme;
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        state.set('theme', newTheme);
    }

    checkMobile() {
        const isMobile = window.innerWidth <= 768;
        state.set('isMobile', isMobile);

        window.addEventListener('resize', () => {
            const newIsMobile = window.innerWidth <= 768;
            if (newIsMobile !== state.isMobile) {
                state.set('isMobile', newIsMobile);
            }
        });
    }

    setupNavigation() {
        // Aktif sayfayı işaretle
        const currentPage = window.location.pathname.split('/').pop() || 'index.html';
        document.querySelectorAll('.mobile-nav a').forEach(link => {
            const href = link.getAttribute('href');
            if (href === currentPage || (currentPage === '' && href === 'index.html')) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });
    }

    closeAllModals() {
        document.querySelectorAll('.modal').forEach(modal => {
            modal.classList.add('hidden');
        });
        
        document.querySelectorAll('.drawer').forEach(drawer => {
            drawer.classList.add('hidden');
        });
    }

    // Global yardımcı fonksiyonlar
    logout() {
        auth.signOut().then(() => {
            window.location.href = 'giris.html';
        });
    }

    goBack() {
        history.back();
    }

    shareContent(content) {
        if (navigator.share) {
            navigator.share(content);
        } else {
            navigator.clipboard.writeText(content.url || window.location.href);
            uiService.showToast('Link kopyalandı');
        }
    }
}

// Global fonksiyonlar
window.app = new App();
window.logout = () => app.logout();
window.goBack = () => app.goBack();
window.toggleTheme = () => app.toggleTheme();
window.closeAllModals = () => app.closeAllModals();

// Modal yönetimi
window.openModal = (modalId) => {
    document.getElementById(modalId)?.classList.remove('hidden');
};

window.closeModal = (modalId) => {
    document.getElementById(modalId)?.classList.add('hidden');
};

// Toast bildirimleri
window.showToast = (message, type = 'info') => {
    uiService.showToast(message, type);
};

export default App;