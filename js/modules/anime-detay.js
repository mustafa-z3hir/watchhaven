// Anime Detay Sayfası Modülü
import { db } from '../core/firebase-config.js';
import { doc, getDoc, updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { auth } from '../core/firebase-config.js';
import { state } from '../core/state.js';
import { uiService } from './ui.js';

class AnimeDetail {
    constructor() {
        this.animeId = new URLSearchParams(window.location.search).get('id');
        this.animeData = null;
        this.init();
    }

    async init() {
        if (!this.animeId) {
            window.location.href = 'index.html';
            return;
        }

        await this.loadAnime();
        this.setupEventListeners();
    }

    async loadAnime() {
        try {
            const docRef = doc(db, "animes", this.animeId);
            const docSnap = await getDoc(docRef);

            if (!docSnap.exists()) {
                throw new Error("Anime bulunamadı");
            }

            this.animeData = { id: docSnap.id, ...docSnap.data() };
            this.renderAnime();
            this.renderEpisodes();
            this.updateWatchButton();
        } catch (error) {
            console.error("Anime yükleme hatası:", error);
            uiService.showToast("Anime yüklenirken hata oluştu", "error");
        }
    }

    renderAnime() {
        const anime = this.animeData;
        
        // Hero backdrop
        const backdrop = document.getElementById('heroBackdrop');
        if (backdrop && anime.backdropImage) {
            backdrop.style.backgroundImage = `url(${anime.backdropImage})`;
        }

        // Poster
        const poster = document.getElementById('animePoster');
        if (poster) poster.src = anime.coverImage || 'assets/default-poster.jpg';

        // Başlık
        const title = document.getElementById('animeTitle');
        if (title) title.textContent = anime.title;

        // Meta bilgiler
        const rating = document.getElementById('animeRating');
        if (rating) rating.innerHTML = `<i class="fas fa-star"></i> ${anime.rating || 'N/A'}`;

        const year = document.getElementById('animeYear');
        if (year) year.textContent = anime.year || '2024';

        const status = document.getElementById('animeStatus');
        if (status) status.textContent = this.getStatusText(anime.status);

        // Türler
        const genresContainer = document.getElementById('animeGenres');
        if (genresContainer && anime.genres) {
            genresContainer.innerHTML = anime.genres.map(genre => 
                `<span class="genre-tag">${genre}</span>`
            ).join('');
        }

        // Synopsis
        const synopsis = document.getElementById('animeSynopsis');
        if (synopsis) synopsis.textContent = anime.synopsis || 'Açıklama bulunmuyor.';

        // Footer bilgileri
        const footerTitle = document.getElementById('animeTitleFooter');
        if (footerTitle) footerTitle.textContent = anime.title;

        const footerSynopsis = document.getElementById('animeSynopsis');
        if (footerSynopsis) footerSynopsis.textContent = anime.synopsis;

        const cover = document.getElementById('animeCover');
        if (cover) cover.src = anime.coverImage;
    }

    renderEpisodes() {
        const grid = document.getElementById('episodesGrid');
        if (!grid || !this.animeData.episodes) return;

        grid.innerHTML = this.animeData.episodes.map((episode, index) => `
            <div class="episode-card" onclick="animeDetail.watchEpisode(${episode.number})">
                <img src="${episode.thumbnail || this.animeData.coverImage}" alt="Bölüm ${episode.number}">
                <div class="episode-info">
                    <div class="episode-number">Bölüm ${episode.number}</div>
                    <div class="episode-title">${episode.title || `Bölüm ${episode.number}`}</div>
                </div>
            </div>
        `).join('');
    }

    getStatusText(status) {
        const statuses = {
            'ongoing': 'Devam Ediyor',
            'completed': 'Tamamlandı',
            'upcoming': 'Yakında',
            'dropped': 'Bırakıldı'
        };
        return statuses[status] || status;
    }

    updateWatchButton() {
        const btn = document.querySelector('.play-main-btn');
        if (!btn || !this.animeData.episodes?.length) return;

        const firstEpisode = this.animeData.episodes[0];
        btn.onclick = () => this.watchEpisode(firstEpisode.number);
    }

    watchEpisode(episodeNumber) {
        window.location.href = `izle.html?anime=${this.animeId}&episode=${episodeNumber}`;
    }

    async toggleFavorite() {
        if (!auth.currentUser) {
            uiService.showToast("Favorilere eklemek için giriş yapmalısınız", "error");
            return;
        }

        const userRef = doc(db, "users", auth.currentUser.uid);
        const userDoc = await getDoc(userRef);
        const favorites = userDoc.data()?.favorites || [];
        const isFavorited = favorites.includes(this.animeId);

        try {
            if (isFavorited) {
                await updateDoc(userRef, {
                    favorites: arrayRemove(this.animeId)
                });
                uiService.showToast("Favorilerden çıkarıldı");
            } else {
                await updateDoc(userRef, {
                    favorites: arrayUnion(this.animeId)
                });
                uiService.showToast("Favorilere eklendi");
            }

            // Buton ikonunu güncelle
            const btn = document.querySelector('.btn-secondary i');
            if (btn) {
                btn.className = isFavorited ? 'far fa-heart' : 'fas fa-heart';
            }
        } catch (error) {
            console.error("Favori hatası:", error);
            uiService.showToast("İşlem başarısız oldu", "error");
        }
    }

    async addToList(status) {
        if (!auth.currentUser) {
            uiService.showToast("Listeye eklemek için giriş yapmalısınız", "error");
            return;
        }

        try {
            const userRef = doc(db, "users", auth.currentUser.uid);
            await updateDoc(userRef, {
                [`watchList.${this.animeId}`]: {
                    status,
                    addedAt: new Date().toISOString(),
                    lastWatched: null
                }
            });

            const statusTexts = {
                'watching': 'İzleniyor listesine eklendi',
                'completed': 'Tamamlandı olarak işaretlendi',
                'planned': 'Planlananlara eklendi',
                'dropped': 'Bırakıldı olarak işaretlendi'
            };

            uiService.showToast(statusTexts[status] || "Listeye eklendi");
        } catch (error) {
            console.error("Liste ekleme hatası:", error);
            uiService.showToast("İşlem başarısız oldu", "error");
        }
    }

    setupEventListeners() {
        // Favori butonu
        const favBtn = document.querySelector('.btn-secondary');
        if (favBtn) {
            favBtn.addEventListener('click', () => this.toggleFavorite());
        }

        // Listeye ekle butonları
        const watchBtn = document.querySelector('.btn-primary');
        if (watchBtn) {
            watchBtn.addEventListener('click', () => this.addToList('watching'));
        }
    }
}

// Global instance
window.animeDetail = new AnimeDetail();

// Global fonksiyonlar
window.watchFirstEpisode = () => {
    if (window.animeDetail.animeData?.episodes?.length > 0) {
        const firstEpisode = window.animeDetail.animeData.episodes[0];
        window.location.href = `izle.html?anime=${window.animeDetail.animeId}&episode=${firstEpisode.number}`;
    }
};

window.toggleFavorite = () => window.animeDetail.toggleFavorite();
window.addToList = (status) => window.animeDetail.addToList(status);

export default AnimeDetail;