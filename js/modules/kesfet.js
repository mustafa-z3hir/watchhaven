// Keşfet Modülü - TikTok/Reels tarzı
import { db } from '../core/firebase-config.js';
import { collection, query, where, orderBy, limit, startAfter, getDocs } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';
import { uiService } from './ui.js';

class Discover {
    constructor() {
        this.clips = [];
        this.currentIndex = 0;
        this.lastDoc = null;
        this.loading = false;
        this.init();
    }

    async init() {
        this.setupEventListeners();
        await this.loadClips();
        this.setupIntersectionObserver();
    }

    setupEventListeners() {
        // Kategori butonları
        document.querySelectorAll('.cat-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.filterClips(e.target.dataset.cat);
            });
        });

        // Arama
        const searchInput = document.getElementById('discoverSearch');
        if (searchInput) {
            searchInput.addEventListener('input', uiService.debounce((e) => {
                this.searchClips(e.target.value);
            }, 500));
        }

        // Video olayları
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.pauseAllVideos();
            } else {
                this.playCurrentVideo();
            }
        });
    }

    async loadClips(category = 'all', append = false) {
        if (this.loading) return;
        this.loading = true;

        try {
            let q = query(
                collection(db, "clips"),
                where("isPublic", "==", true),
                orderBy("createdAt", "desc"),
                limit(10)
            );

            if (this.lastDoc && append) {
                q = query(q, startAfter(this.lastDoc));
            }

            const snapshot = await getDocs(q);
            
            if (snapshot.empty) {
                if (!append) {
                    document.getElementById('discoverFeed').innerHTML = 
                        '<div class="empty-state">Henüz klip yok</div>';
                }
                return;
            }

            this.lastDoc = snapshot.docs[snapshot.docs.length - 1];

            const newClips = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));

            if (append) {
                this.clips = [...this.clips, ...newClips];
            } else {
                this.clips = newClips;
            }

            this.renderClips(append);
        } catch (error) {
            console.error("Klip yükleme hatası:", error);
        } finally {
            this.loading = false;
        }
    }

    renderClips(append = false) {
        const container = document.getElementById('discoverFeed');
        if (!container) return;

        const html = this.clips.map((clip, index) => `
            <div class="discover-item" data-index="${index}" data-id="${clip.id}">
                <video 
                    src="${clip.videoUrl}" 
                    poster="${clip.thumbnail}"
                    loop 
                    playsinline
                    preload="metadata"
                    muted
                ></video>
                <div class="discover-overlay">
                    <div class="discover-actions">
                        <button class="action-btn like ${clip.likes?.includes(state.user?.uid) ? 'active' : ''}" 
                                onclick="discover.toggleLike('${clip.id}', this)">
                            <i class="${clip.likes?.includes(state.user?.uid) ? 'fas' : 'far'} fa-heart"></i>
                            <span class="count">${this.formatNumber(clip.likes?.length || 0)}</span>
                        </button>
                        <button class="action-btn" onclick="discover.openComments('${clip.id}')">
                            <i class="far fa-comment"></i>
                        </button>
                        <button class="action-btn" onclick="discover.shareClip('${clip.id}')">
                            <i class="fas fa-share"></i>
                        </button>
                    </div>
                    <div class="discover-info">
                        <div class="user-info" onclick="discover.viewProfile('${clip.creator}')">
                            <img src="${clip.creatorAvatar}" class="user-avatar">
                            <span class="username">@${clip.creatorName}</span>
                        </div>
                        <p class="caption">${clip.title || ''}</p>
                    </div>
                </div>
            </div>
        `).join('');

        if (append) {
            container.insertAdjacentHTML('beforeend', html);
        } else {
            container.innerHTML = html;
        }

        // Video olaylarını bağla
        this.attachVideoEvents();
        
        // İlk videoyu oynat
        if (!append) {
            this.playCurrentVideo();
        }
    }

    attachVideoEvents() {
        document.querySelectorAll('.discover-item video').forEach(video => {
            // Tap to toggle play/pause
            video.addEventListener('click', () => {
                if (video.paused) {
                    video.play();
                } else {
                    video.pause();
                }
            });

            // Double tap to like
            let lastTap = 0;
            video.addEventListener('touchend', (e) => {
                const currentTime = new Date().getTime();
                const tapLength = currentTime - lastTap;
                if (tapLength < 300 && tapLength > 0) {
                    // Double tap
                    const item = video.closest('.discover-item');
                    const likeBtn = item.querySelector('.like');
                    const clipId = item.dataset.id;
                    this.toggleLike(clipId, likeBtn);
                    this.showHeartAnimation(e);
                }
                lastTap = currentTime;
            });
        });
    }

    setupIntersectionObserver() {
        const options = {
            root: document.querySelector('.discover-feed'),
            threshold: 0.5
        };

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const index = parseInt(entry.target.dataset.index);
                    this.currentIndex = index;
                    this.playCurrentVideo();
                    
                    // Son clip görünürse daha fazla yükle
                    if (index === this.clips.length - 2) {
                        this.loadClips('all', true);
                    }
                } else {
                    const video = entry.target.querySelector('video');
                    if (video) video.pause();
                }
            });
        }, options);

        document.querySelectorAll('.discover-item').forEach(item => {
            observer.observe(item);
        });
    }

    playCurrentVideo() {
        const currentItem = document.querySelector(`.discover-item[data-index="${this.currentIndex}"]`);
        if (currentItem) {
            const video = currentItem.querySelector('video');
            if (video) {
                // Diğerlerini durdur
                document.querySelectorAll('.discover-item video').forEach(v => {
                    if (v !== video) v.pause();
                });
                
                // Bunu oynat
                video.play().catch(() => {
                    // Autoplay engellendi, sesi kapat ve tekrar dene
                    video.muted = true;
                    video.play();
                });
            }
        }
    }

    pauseAllVideos() {
        document.querySelectorAll('.discover-item video').forEach(video => {
            video.pause();
        });
    }

    async toggleLike(clipId, btn) {
        if (!state.user) {
            uiService.showToast("Beğenmek için giriş yapmalısınız", "error");
            return;
        }

        // UI'ı hemen güncelle (optimistic)
        const isLiked = btn.classList.contains('active');
        const icon = btn.querySelector('i');
        const count = btn.querySelector('.count');
        const currentCount = parseInt(count.textContent.replace('K', '000').replace('M', '000000')) || 0;

        if (isLiked) {
            btn.classList.remove('active');
            icon.className = 'far fa-heart';
            count.textContent = this.formatNumber(currentCount - 1);
        } else {
            btn.classList.add('active');
            icon.className = 'fas fa-heart';
            count.textContent = this.formatNumber(currentCount + 1);
        }

        // Firebase güncelleme
        try {
            const { sosyalService } = await import('./sosyal.js');
            if (isLiked) {
                await sosyalService.unlikePost(clipId);
            } else {
                await sosyalService.likePost(clipId);
            }
        } catch (error) {
            console.error("Beğeni hatası:", error);
            // Hata olursa UI'ı geri al
            if (isLiked) {
                btn.classList.add('active');
                icon.className = 'fas fa-heart';
            } else {
                btn.classList.remove('active');
                icon.className = 'far fa-heart';
            }
        }
    }

    showHeartAnimation(e) {
        const heart = document.createElement('div');
        heart.innerHTML = '<i class="fas fa-heart"></i>';
        heart.style.cssText = `
            position: absolute;
            left: ${e.changedTouches[0].clientX}px;
            top: ${e.changedTouches[0].clientY}px;
            color: var(--wh-secondary);
            font-size: 3rem;
            animation: heartPop 0.8s ease-out forwards;
            pointer-events: none;
            z-index: 1000;
        `;
        
        document.body.appendChild(heart);
        setTimeout(() => heart.remove(), 800);
    }

    openComments(clipId) {
        // Yorumlar drawer'ını aç
        const event = new CustomEvent('openComments', { detail: { clipId } });
        document.dispatchEvent(event);
    }

    shareClip(clipId) {
        const url = `${window.location.origin}/klip.html?id=${clipId}`;
        
        if (navigator.share) {
            navigator.share({
                title: 'WatchHaven\'da bir klip',
                url: url
            });
        } else {
            navigator.clipboard.writeText(url);
            uiService.showToast("Link kopyalandı");
        }
    }

    viewProfile(userId) {
        window.location.href = `profil.html?id=${userId}`;
    }

    filterClips(category) {
        // Firebase'den filtreli çek veya client-side filtrele
        this.loadClips(category);
    }

    async searchClips(term) {
        if (!term) {
            this.loadClips();
            return;
        }

        // Basit client-side arama (ileride Algolia veya benzeri eklenebilir)
        const filtered = this.clips.filter(clip => 
            clip.title?.toLowerCase().includes(term.toLowerCase()) ||
            clip.creatorName?.toLowerCase().includes(term.toLowerCase())
        );

        if (filtered.length > 0) {
            this.renderFilteredClips(filtered);
        } else {
            document.getElementById('discoverFeed').innerHTML = 
                '<div class="empty-state">Sonuç bulunamadı</div>';
        }
    }

    renderFilteredClips(clips) {
        // Geçici olarak filtrelenmiş listeyi göster
        const container = document.getElementById('discoverFeed');
        container.innerHTML = clips.map((clip, index) => `
            <div class="discover-item" data-index="${index}" data-id="${clip.id}">
                <!-- Aynı içerik -->
            </div>
        `).join('');
    }

    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num;
    }
}

// Global instance
window.discover = new Discover();

// Global fonksiyonlar
window.toggleLike = (clipId, btn) => window.discover.toggleLike(clipId, btn);
window.openComments = (clipId) => window.discover.openComments(clipId);
window.shareClip = (clipId) => window.discover.shareClip(clipId);

export default Discover;