// Klip Detay Modülü
import { db, auth } from '../core/firebase-config.js';
import { doc, getDoc, updateDoc, increment, arrayUnion } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';
import { uiService } from './ui.js';
import { klipService } from './klip.js';

class ClipDetail {
    constructor() {
        this.clipId = new URLSearchParams(window.location.search).get('id');
        this.clipData = null;
        this.player = null;
        this.init();
    }

    async init() {
        if (!this.clipId) {
            window.location.href = 'kesfet.html';
            return;
        }

        await this.loadClip();
        this.setupPlayer();
        this.setupEventListeners();
        this.incrementViews();
        this.loadNextClips();
    }

    async loadClip() {
        const result = await klipService.getClip(this.clipId);
        if (!result.success) {
            uiService.showToast(result.error, 'error');
            window.location.href = 'kesfet.html';
            return;
        }

        this.clipData = result.clip;
        this.renderClip();
    }

    renderClip() {
        const clip = this.clipData;

        // Header
        document.getElementById('creatorAvatar').src = clip.creatorAvatar || 'assets/default-avatar.png';
        document.getElementById('clipTitle').textContent = clip.title;
        document.getElementById('creatorName').textContent = '@' + clip.creatorName;

        // Video
        const video = document.getElementById('clipVideo');
        video.poster = clip.thumbnail;
        video.src = clip.videoUrl;

        // Detaylar
        document.getElementById('clipDescription').textContent = clip.description || 'Açıklama yok';
        
        // Etiketler
        const tagsContainer = document.getElementById('clipTags');
        tagsContainer.innerHTML = (clip.tags || []).map(tag => 
            `<span>#${tag}</span>`
        ).join('');

        // Anime kaynağı
        document.getElementById('animeThumbnail').src = clip.animeCover;
        document.getElementById('animeTitle').textContent = clip.animeTitle;
        document.getElementById('episodeNumber').textContent = clip.episodeNumber;

        // Butonlar
        this.updateLikeButton();
        document.getElementById('likeCount').textContent = this.formatNumber(clip.likesCount || 0);
        document.getElementById('commentCount').textContent = this.formatNumber(clip.commentsCount || 0);
    }

    setupPlayer() {
        const video = document.getElementById('clipVideo');
        const overlay = document.getElementById('videoOverlay');
        const playBtn = document.getElementById('playPauseBtn');
        const progressBar = document.getElementById('progressBar');
        const progressFill = document.getElementById('progressFill');
        const currentTime = document.getElementById('currentTime');
        const totalTime = document.getElementById('totalTime');

        // Başlangıç ve bitiş zamanları
        const startTime = this.clipData.startTime || 0;
        const endTime = this.clipData.endTime || video.duration;

        video.addEventListener('loadedmetadata', () => {
            video.currentTime = startTime;
            totalTime.textContent = this.formatTime(endTime - startTime);
        });

        // Oynat/Duraklat
        const togglePlay = () => {
            if (video.paused) {
                video.play();
                playBtn.innerHTML = '<i class="fas fa-pause"></i>';
                overlay.classList.remove('paused');
            } else {
                video.pause();
                playBtn.innerHTML = '<i class="fas fa-play"></i>';
                overlay.classList.add('paused');
            }
        };

        video.addEventListener('click', togglePlay);
        playBtn.addEventListener('click', togglePlay);

        // Progress
        video.addEventListener('timeupdate', () => {
            const progress = ((video.currentTime - startTime) / (endTime - startTime)) * 100;
            progressFill.style.width = progress + '%';
            currentTime.textContent = this.formatTime(video.currentTime - startTime);

            // Bitiş kontrolü
            if (video.currentTime >= endTime) {
                video.currentTime = startTime;
                video.pause();
                playBtn.innerHTML = '<i class="fas fa-play"></i>';
            }
        });

        // Seek
        progressBar.addEventListener('click', (e) => {
            const rect = progressBar.getBoundingClientRect();
            const pos = (e.clientX - rect.left) / rect.width;
            video.currentTime = startTime + (pos * (endTime - startTime));
        });

        this.player = video;
    }

    setupEventListeners() {
        // Like
        document.getElementById('likeBtn')?.addEventListener('click', () => this.toggleLike());

        // Yorumlar
        document.querySelector('.action-btn[onclick="openComments()"]')?.addEventListener('click', () => {
            document.getElementById('commentsDrawer').classList.remove('hidden');
            this.loadComments();
        });

        // Tepkiler
        document.querySelector('.action-btn[onclick="showReactions()"]')?.addEventListener('click', () => {
            document.getElementById('reactionsModal').classList.remove('hidden');
        });
    }

    async toggleLike() {
        const result = await klipService.toggleLike(this.clipId);
        if (result.success) {
            this.updateLikeButton();
            const count = document.getElementById('likeCount');
            let current = parseInt(count.textContent.replace(/[^0-9]/g, '')) || 0;
            count.textContent = this.formatNumber(result.isLiked ? current + 1 : current - 1);
        }
    }

    updateLikeButton() {
        const btn = document.getElementById('likeBtn');
        const isLiked = this.clipData.likes?.includes(auth.currentUser?.uid);
        
        if (isLiked) {
            btn.classList.add('liked');
            btn.querySelector('i').className = 'fas fa-heart';
        } else {
            btn.classList.remove('liked');
            btn.querySelector('i').className = 'far fa-heart';
        }
    }

    async loadComments() {
        // Yorumları yükle
        const clipDoc = await getDoc(doc(db, "clips", this.clipId));
        const comments = clipDoc.data()?.comments || [];
        
        const list = document.getElementById('commentsList');
        list.innerHTML = comments.map(comment => `
            <div class="comment-item">
                <img src="${comment.authorAvatar}" class="comment-avatar">
                <div class="comment-content">
                    <strong>${comment.authorName}</strong>
                    <p>${comment.content}</p>
                    <span>${uiService.timeAgo(comment.createdAt)}</span>
                </div>
            </div>
        `).join('');
    }

    async postComment() {
        const input = document.getElementById('commentInput');
        const content = input.value.trim();
        
        if (!content) return;

        const result = await klipService.addComment(this.clipId, content);
        if (result.success) {
            input.value = '';
            this.loadComments();
            
            const count = document.getElementById('commentCount');
            let current = parseInt(count.textContent.replace(/[^0-9]/g, '')) || 0;
            count.textContent = this.formatNumber(current + 1);
        }
    }

    async incrementViews() {
        await klipService.incrementViews(this.clipId);
    }

    async loadNextClips() {
        const clips = await klipService.getTrendingClips(5);
        const container = document.getElementById('nextClips');
        
        container.innerHTML = clips
            .filter(c => c.id !== this.clipId)
            .slice(0, 4)
            .map(clip => `
                <div class="clip-thumb" onclick="location.href='klip.html?id=${clip.id}'">
                    <img src="${clip.thumbnail}" alt="${clip.title}">
                    <span>${this.formatTime(clip.duration)}</span>
                </div>
            `).join('');
    }

    watchFullEpisode() {
        const { animeId, episodeNumber } = this.clipData;
        window.location.href = `izle.html?anime=${animeId}&episode=${episodeNumber}`;
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num;
    }
}

// Global instance
const clipDetail = new ClipDetail();

// Global fonksiyonlar
window.toggleClipLike = () => clipDetail.toggleLike();
window.openComments = () => document.getElementById('commentsDrawer').classList.remove('hidden');
window.closeComments = () => document.getElementById('commentsDrawer').classList.add('hidden');
window.postClipComment = () => clipDetail.postComment();
window.showReactions = () => document.getElementById('reactionsModal').classList.remove('hidden');
window.sendReaction = (emoji) => {
    // Tepki gönderme
    document.getElementById('reactionsModal').classList.add('hidden');
    uiService.showToast(`${emoji} gönderildi!`);
};
window.watchFullEpisode = () => clipDetail.watchFullEpisode();
window.shareClip = () => {
    navigator.clipboard.writeText(window.location.href);
    uiService.showToast('Link kopyalandı!');
};
window.saveClip = async () => {
    // Kaydetme mantığı
    uiService.showToast('Klip kaydedildi!');
};
window.reportClip = () => {
    const reason = prompt('Raporlama sebebi:');
    if (reason) {
        klipService.reportClip(clipDetail.clipId, reason);
        uiService.showToast('Rapor alındı');
    }
};
window.copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    uiService.showToast('Link kopyalandı!');
};
window.embedClip = () => {
    const code = klipService.generateEmbedCode(clipDetail.clipId);
    navigator.clipboard.writeText(code);
    uiService.showToast('Embed kodu kopyalandı!');
};
window.notInterested = () => {
    uiService.showToast('Gösterilmeyecek');
};
window.blockCreator = () => {
    if (confirm('Bu kullanıcıyı engellemek istediğinize emin misiniz?')) {
        uiService.showToast('Kullanıcı engellendi');
    }
};
window.openClipMenu = () => openModal('clipMenuModal');

export default ClipDetail;