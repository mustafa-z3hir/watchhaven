// Profil Modülü
import { db, auth } from '../core/firebase-config.js';
import { doc, getDoc, updateDoc, collection, query, where, getDocs, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';
import { uiService } from './ui.js';
import { storageService } from './storage.js';

class Profile {
    constructor() {
        this.userId = new URLSearchParams(window.location.search).get('id') || auth.currentUser?.uid;
        this.userData = null;
        this.activeTab = 'posts';
        this.init();
    }

    async init() {
        if (!this.userId) {
            window.location.href = 'giris.html';
            return;
        }

        await this.loadUserData();
        this.setupEventListeners();
        this.loadTabContent('posts');
    }

    async loadUserData() {
        try {
            const userRef = doc(db, "users", this.userId);
            const userSnap = await getDoc(userRef);

            if (!userSnap.exists()) {
                throw new Error("Kullanıcı bulunamadı");
            }

            this.userData = userSnap.data();
            this.renderProfile();
        } catch (error) {
            console.error("Profil yükleme hatası:", error);
            uiService.showToast("Profil yüklenirken hata oluştu", "error");
        }
    }

    renderProfile() {
        const user = this.userData;

        // Cover
        const cover = document.getElementById('coverImage');
        if (cover) {
            cover.style.backgroundImage = `url(${user.coverImage || 'assets/default-cover.jpg'})`;
        }

        // Avatar
        const avatar = document.getElementById('profileAvatar');
        if (avatar) avatar.src = user.avatar || 'assets/default-avatar.png';

        // İsim ve kullanıcı adı
        const name = document.getElementById('profileName');
        if (name) name.textContent = user.displayName || user.username;

        const handle = document.getElementById('profileHandle');
        if (handle) handle.textContent = `@${user.username}`;

        // Bio
        const bio = document.getElementById('profileBio');
        if (bio) bio.textContent = user.bio || 'Henüz bir biyografi eklenmemiş.';

        // İstatistikler
        const following = document.getElementById('followingCount');
        if (following) following.textContent = user.following?.length || 0;

        const followers = document.getElementById('followersCount');
        if (followers) followers.textContent = user.followers?.length || 0;

        const likes = document.getElementById('likesCount');
        if (likes) likes.textContent = this.formatNumber(user.totalLikes || 0);

        // Kendi profili mi kontrol et
        const isOwnProfile = this.userId === auth.currentUser?.uid;
        const actions = document.querySelector('.profile-actions');
        
        if (actions) {
            if (isOwnProfile) {
                actions.innerHTML = `
                    <button class="btn btn-secondary" onclick="profile.editProfile()">Düzenle</button>
                    <button class="btn btn-primary" onclick="profile.shareProfile()">Paylaş</button>
                `;
            } else {
                const isFollowing = user.followers?.includes(auth.currentUser?.uid);
                actions.innerHTML = `
                    <button class="btn ${isFollowing ? 'btn-secondary' : 'btn-primary'}" 
                            onclick="profile.toggleFollow()">
                        ${isFollowing ? 'Takip Ediliyor' : 'Takip Et'}
                    </button>
                    <button class="btn btn-secondary" onclick="profile.sendMessage()">Mesaj</button>
                `;
            }
        }

        // Avatar edit butonu sadece kendi profilinde
        const editAvatar = document.querySelector('.edit-avatar');
        if (editAvatar) {
            editAvatar.style.display = isOwnProfile ? 'flex' : 'none';
        }
    }

    async loadTabContent(tab) {
        this.activeTab = tab;
        const container = document.getElementById('postsGrid');
        if (!container) return;

        container.innerHTML = '<div class="skeleton-loader">Yükleniyor...</div>';

        try {
            let content = '';

            switch(tab) {
                case 'posts':
                    content = await this.loadPosts();
                    break;
                case 'favorites':
                    content = await this.loadFavorites();
                    break;
                case 'history':
                    content = await this.loadHistory();
                    break;
                case 'clips':
                    content = await this.loadClips();
                    break;
            }

            container.innerHTML = content || '<div class="empty-state">Henüz içerik yok</div>';
        } catch (error) {
            console.error("Tab yükleme hatası:", error);
            container.innerHTML = '<div class="error">Yüklenirken hata oluştu</div>';
        }
    }

    async loadPosts() {
        const q = query(
            collection(db, "posts"),
            where("userId", "==", this.userId),
            orderBy("createdAt", "desc"),
            limit(20)
        );

        const snapshot = await getDocs(q);
        if (snapshot.empty) return '';

        return snapshot.docs.map(doc => {
            const post = doc.data();
            return `
                <div class="post-grid-item" onclick="viewPost('${doc.id}')">
                    ${post.videoUrl ? `
                        <video src="${post.videoUrl}" poster="${post.thumbnail}"></video>
                    ` : `
                        <img src="${post.imageUrl}" alt="">
                    `}
                    <div class="post-overlay">
                        <span><i class="fas fa-heart"></i> ${post.likesCount || 0}</span>
                        <span><i class="fas fa-comment"></i> ${post.commentsCount || 0}</span>
                    </div>
                </div>
            `;
        }).join('');
    }

    async loadFavorites() {
        if (!this.userData.favorites?.length) return '';

        const favorites = [];
        for (const animeId of this.userData.favorites.slice(0, 20)) {
            const animeDoc = await getDoc(doc(db, "animes", animeId));
            if (animeDoc.exists()) {
                favorites.push({ id: animeDoc.id, ...animeDoc.data() });
            }
        }

        return favorites.map(anime => `
            <div class="favorite-card" onclick="location.href='anime-detay.html?id=${anime.id}'">
                <img src="${anime.coverImage}" alt="${anime.title}">
                <div class="favorite-info">
                    <h3>${anime.title}</h3>
                    <p>${anime.year} • ${anime.status}</p>
                </div>
            </div>
        `).join('');
    }

    async loadHistory() {
        const history = this.userData.watchHistory || [];
        if (!history.length) return '';

        return history.slice(0, 20).map(item => `
            <div class="history-item" onclick="location.href='izle.html?anime=${item.animeId}&episode=${item.episode}'">
                <img src="${item.thumbnail}" alt="">
                <div class="history-info">
                    <h4>${item.animeTitle}</h4>
                    <p>Bölüm ${item.episode} • ${this.timeAgo(item.watchedAt)}</p>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${item.progress || 0}%"></div>
                    </div>
                </div>
            </div>
        `).join('');
    }

    async loadClips() {
        const q = query(
            collection(db, "clips"),
            where("creator", "==", this.userId),
            where("isPublic", "==", true),
            orderBy("createdAt", "desc"),
            limit(20)
        );

        const snapshot = await getDocs(q);
        if (snapshot.empty) return '';

        return snapshot.docs.map(doc => {
            const clip = doc.data();
            return `
                <div class="clip-card" onclick="viewClip('${doc.id}')">
                    <video src="${clip.videoUrl}" poster="${clip.thumbnail}"></video>
                    <div class="clip-stats">
                        <span><i class="fas fa-play"></i> ${this.formatNumber(clip.views)}</span>
                        <span><i class="fas fa-heart"></i> ${clip.likes?.length || 0}</span>
                    </div>
                </div>
            `;
        }).join('');
    }

    async toggleFollow() {
        if (!auth.currentUser) {
            uiService.showToast("Takip etmek için giriş yapmalısınız", "error");
            return;
        }

        const currentUserRef = doc(db, "users", auth.currentUser.uid);
        const targetUserRef = doc(db, "users", this.userId);

        const isFollowing = this.userData.followers?.includes(auth.currentUser.uid);

        try {
            if (isFollowing) {
                // Unfollow
                await updateDoc(currentUserRef, {
                    following: arrayRemove(this.userId)
                });
                await updateDoc(targetUserRef, {
                    followers: arrayRemove(auth.currentUser.uid)
                });
                uiService.showToast("Takipten çıkıldı");
            } else {
                // Follow
                await updateDoc(currentUserRef, {
                    following: arrayUnion(this.userId)
                });
                await updateDoc(targetUserRef, {
                    followers: arrayUnion(auth.currentUser.uid)
                });
                uiService.showToast("Takip edildi");
            }

            // Yeniden yükle
            await this.loadUserData();
        } catch (error) {
            console.error("Takip hatası:", error);
            uiService.showToast("İşlem başarısız oldu", "error");
        }
    }

    async changeAvatar() {
        if (this.userId !== auth.currentUser?.uid) return;

        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        
        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            try {
                uiService.showToast("Yükleniyor...");
                const result = await storageService.uploadAvatar(this.userId, file);
                
                if (result.success) {
                    await updateDoc(doc(db, "users", this.userId), {
                        avatar: result.url
                    });
                    
                    document.getElementById('profileAvatar').src = result.url;
                    uiService.showToast("Profil fotoğrafı güncellendi");
                }
            } catch (error) {
                console.error("Avatar yükleme hatası:", error);
                uiService.showToast("Yükleme başarısız oldu", "error");
            }
        };

        input.click();
    }

    editProfile() {
        // Modal aç veya sayfaya yönlendir
        window.location.href = 'profil-duzenle.html';
    }

    shareProfile() {
        const url = `${window.location.origin}/profil.html?id=${this.userId}`;
        navigator.clipboard.writeText(url);
        uiService.showToast("Profil linki kopyalandı");
    }

    sendMessage() {
        window.location.href = `sohbet.html?user=${this.userId}`;
    }

    switchTab(tab) {
        // Aktif tab stilini güncelle
        document.querySelectorAll('.profile-tabs .tab-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.textContent.toLowerCase().includes(tab)) {
                btn.classList.add('active');
            }
        });

        this.loadTabContent(tab);
    }

    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num;
    }

    timeAgo(timestamp) {
        const date = new Date(timestamp);
        const now = new Date();
        const diff = Math.floor((now - date) / 1000);

        if (diff < 60) return 'şimdi';
        if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} sa önce`;
        if (diff < 604800) return `${Math.floor(diff / 86400)} gün önce`;
        return date.toLocaleDateString('tr-TR');
    }

    setupEventListeners() {
        // Tab butonları
        document.querySelectorAll('.profile-tabs .tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.target.textContent.toLowerCase();
                if (tab.includes('gönderi')) this.switchTab('posts');
                else if (tab.includes('favori')) this.switchTab('favorites');
                else if (tab.includes('geçmiş')) this.switchTab('history');
                else if (tab.includes('klip')) this.switchTab('clips');
            });
        });
    }
}

// Global instance
window.profile = new Profile();

// Global fonksiyonlar
window.switchTab = (tab) => window.profile.switchTab(tab);
window.changeAvatar = () => window.profile.changeAvatar();
window.editProfile = () => window.profile.editProfile();
window.shareProfile = () => window.profile.shareProfile();
window.toggleFollow = () => window.profile.toggleFollow();
window.sendMessage = () => window.profile.sendMessage();

export default Profile;