// Admin Panel Modülü
import { db, auth } from '../core/firebase-config.js';
import { 
    collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
    query, where, orderBy, limit, writeBatch, increment 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { uiService } from './ui.js';

class AdminPanel {
    constructor() {
        this.currentTab = 'dashboard';
        this.init();
    }

    async init() {
        // Admin yetkisi kontrolü
        if (!await this.checkAdminAccess()) {
            window.location.href = 'index.html';
            return;
        }

        this.setupEventListeners();
        this.loadDashboard();
    }

    async checkAdminAccess() {
        const user = auth.currentUser;
        if (!user) return false;

        try {
            const userDoc = await getDoc(doc(db, "users", user.uid));
            return userDoc.exists() && userDoc.data().role === 'admin';
        } catch (error) {
            return false;
        }
    }

    setupEventListeners() {
        // Tab değiştirme
        document.querySelectorAll('.admin-nav a').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const href = link.getAttribute('href');
                if (href) window.location.href = href;
            });
        });

        // Modal kapatma
        document.querySelector('.modal')?.addEventListener('click', (e) => {
            if (e.target === e.currentTarget) {
                this.closeModal();
            }
        });
    }

    async loadDashboard() {
        try {
            // İstatistikleri çek
            const stats = await this.getStats();
            this.renderStats(stats);
            
            // Son kayıtları çek
            const recentUsers = await this.getRecentUsers(5);
            this.renderRecentUsers(recentUsers);
            
            // Bekleyen onayları çek
            const pending = await this.getPendingApprovals();
            this.renderPendingApprovals(pending);
        } catch (error) {
            console.error("Dashboard yükleme hatası:", error);
        }
    }

    async getStats() {
        const [usersSnap, animeSnap, clipsSnap] = await Promise.all([
            getDocs(collection(db, "users")),
            getDocs(collection(db, "animes")),
            getDocs(collection(db, "clips"))
        ]);

        let totalViews = 0;
        animeSnap.forEach(doc => {
            totalViews += doc.data().views || 0;
        });

        return {
            users: usersSnap.size,
            anime: animeSnap.size,
            views: totalViews,
            clips: clipsSnap.size
        };
    }

    renderStats(stats) {
        document.getElementById('totalUsers').textContent = this.formatNumber(stats.users);
        document.getElementById('totalAnime').textContent = this.formatNumber(stats.anime);
        document.getElementById('totalViews').textContent = this.formatNumber(stats.views);
        document.getElementById('totalClips').textContent = this.formatNumber(stats.clips);
    }

    async getRecentUsers(limitCount = 5) {
        const q = query(
            collection(db, "users"),
            orderBy("createdAt", "desc"),
            limit(limitCount)
        );
        return await getDocs(q);
    }

    renderRecentUsers(snapshot) {
        const container = document.getElementById('recentUsers');
        if (!container) return;

        if (snapshot.empty) {
            container.innerHTML = '<p class="empty-text">Henüz kayıt yok</p>';
            return;
        }

        container.innerHTML = snapshot.docs.map(doc => {
            const user = doc.data();
            return `
                <div class="recent-user-item">
                    <img src="${user.avatar || 'assets/default-avatar.png'}" alt="">
                    <div>
                        <strong>${user.displayName || user.username}</strong>
                        <span>${user.email}</span>
                    </div>
                    <span class="time">${uiService.timeAgo(user.createdAt)}</span>
                </div>
            `;
        }).join('');
    }

    async getPendingApprovals() {
        const q = query(
            collection(db, "reports"),
            where("status", "==", "pending"),
            orderBy("createdAt", "desc"),
            limit(5)
        );
        return await getDocs(q);
    }

    renderPendingApprovals(snapshot) {
        const container = document.getElementById('pendingApprovals');
        if (!container) return;

        if (snapshot.empty) {
            container.innerHTML = '<p class="empty-text">Bekleyen onay yok</p>';
            return;
        }

        container.innerHTML = snapshot.docs.map(doc => {
            const report = doc.data();
            return `
                <div class="pending-item">
                    <i class="fas fa-flag"></i>
                    <div>
                        <strong>${report.type}</strong>
                        <span>${report.reason}</span>
                    </div>
                    <button onclick="admin.reviewReport('${doc.id}')">İncele</button>
                </div>
            `;
        }).join('');
    }

    // İçerik Yönetimi
    async loadContent() {
        const q = query(
            collection(db, "animes"),
            orderBy("createdAt", "desc"),
            limit(50)
        );

        const snapshot = await getDocs(q);
        this.renderAnimeTable(snapshot);
    }

    renderAnimeTable(snapshot) {
        const tbody = document.getElementById('animeTable');
        if (!tbody) return;

        tbody.innerHTML = snapshot.docs.map(doc => {
            const anime = doc.data();
            return `
                <tr>
                    <td><img src="${anime.coverImage}" alt="" style="width: 40px; height: 60px; object-fit: cover; border-radius: 4px;"></td>
                    <td>${anime.title}</td>
                    <td><span class="status-badge ${anime.status}">${anime.status}</span></td>
                    <td>${anime.episodes?.length || 0}</td>
                    <td>${this.formatNumber(anime.views || 0)}</td>
                    <td>
                        <button class="action-icon" onclick="admin.editAnime('${doc.id}')"><i class="fas fa-edit"></i></button>
                        <button class="action-icon delete" onclick="admin.deleteAnime('${doc.id}')"><i class="fas fa-trash"></i></button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    openAddAnime() {
        document.getElementById('addAnimeModal')?.classList.remove('hidden');
        this.loadGenres();
    }

    async loadGenres() {
        const genres = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mecha', 'Mystery', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller'];
        
        const container = document.querySelector('.genre-checkboxes');
        if (container) {
            container.innerHTML = genres.map(genre => `
                <label>
                    <input type="checkbox" name="genres" value="${genre}">
                    ${genre}
                </label>
            `).join('');
        }
    }

    async saveAnime(formData) {
        try {
            const animeData = {
                title: formData.get('title'),
                year: parseInt(formData.get('year')),
                synopsis: formData.get('synopsis'),
                coverImage: formData.get('coverImage'),
                studio: formData.get('studio'),
                genres: formData.getAll('genres'),
                status: 'upcoming',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                isActive: true,
                views: 0,
                rating: 0
            };

            await setDoc(doc(collection(db, "animes")), animeData);
            uiService.showToast('Anime başarıyla eklendi', 'success');
            this.closeModal();
            this.loadContent();
        } catch (error) {
            console.error("Anime ekleme hatası:", error);
            uiService.showToast('Anime eklenirken hata oluştu', 'error');
        }
    }

    async deleteAnime(animeId) {
        if (!confirm('Bu animeyi silmek istediğinize emin misiniz?')) return;

        try {
            await deleteDoc(doc(db, "animes", animeId));
            uiService.showToast('Anime silindi', 'success');
            this.loadContent();
        } catch (error) {
            uiService.showToast('Silme işlemi başarısız', 'error');
        }
    }

    // Kullanıcı Yönetimi
    async loadUsers() {
        const q = query(collection(db, "users"), limit(50));
        const snapshot = await getDocs(q);
        this.renderUsersTable(snapshot);
    }

    renderUsersTable(snapshot) {
        const tbody = document.getElementById('usersTable');
        if (!tbody) return;

        tbody.innerHTML = snapshot.docs.map(doc => {
            const user = doc.data();
            return `
                <tr>
                    <td><img src="${user.avatar || 'assets/default-avatar.png'}" alt="" style="width: 40px; height: 40px; border-radius: 50%;"></td>
                    <td>${user.username}</td>
                    <td>${user.email}</td>
                    <td>${user.role || 'user'}</td>
                    <td>${new Date(user.createdAt).toLocaleDateString('tr-TR')}</td>
                    <td><span class="status-badge ${user.status || 'active'}">${user.status || 'active'}</span></td>
                    <td>
                        <button class="action-icon" onclick="admin.editUser('${doc.id}')"><i class="fas fa-edit"></i></button>
                        <button class="action-icon delete" onclick="admin.banUser('${doc.id}')"><i class="fas fa-ban"></i></button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    async banUser(userId) {
        if (!confirm('Bu kullanıcıyı banlamak istediğinize emin misiniz?')) return;

        try {
            await updateDoc(doc(db, "users", userId), {
                status: 'banned',
                bannedAt: new Date().toISOString()
            });
            uiService.showToast('Kullanıcı banlandı', 'success');
            this.loadUsers();
        } catch (error) {
            uiService.showToast('İşlem başarısız', 'error');
        }
    }

    // Raporlar
    async loadReports() {
        const q = query(
            collection(db, "reports"),
            where("status", "==", "pending"),
            orderBy("createdAt", "desc")
        );
        const snapshot = await getDocs(q);
        this.renderReports(snapshot);
    }

    renderReports(snapshot) {
        const container = document.getElementById('reportsList');
        if (!container) return;

        container.innerHTML = snapshot.docs.map(doc => {
            const report = doc.data();
            return `
                <div class="report-item">
                    <img src="${report.previewImage || 'assets/default-thumb.jpg'}" alt="">
                    <div class="report-content">
                        <h4>${report.type} Raporu</h4>
                        <p>${report.reason}</p>
                        <span>Raporlayan: ${report.reporterName}</span>
                    </div>
                    <div class="report-actions">
                        <button class="btn btn-primary" onclick="admin.resolveReport('${doc.id}', 'approved')">Onayla</button>
                        <button class="btn btn-secondary" onclick="admin.resolveReport('${doc.id}', 'rejected')">Reddet</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    closeModal() {
        document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    }

    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num;
    }
}

// Form submit handler
document.getElementById('addAnimeForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    await admin.saveAnime(formData);
});

// Global instance
window.admin = new AdminPanel();

// Global fonksiyonlar
window.openAddAnime = () => admin.openAddAnime();
window.closeModal = () => admin.closeModal();

export default AdminPanel;