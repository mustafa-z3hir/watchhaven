// js/modules/ui.js
import { state } from '../core/state.js';

export const uiService = {
    // Skeleton loading göster
    showSkeleton(containerId, count = 3) {
        const container = document.getElementById(containerId);
        if (!container) return;
        
        container.innerHTML = Array(count).fill('<div class="skeleton-card"></div>').join('');
    },
    
    // Anime kartı render
    renderAnimeCard(anime) {
        return `
            <div class="anime-card" onclick="location.href='anime-detay.html?id=${anime.id}'">
                <div class="thumbnail">
                    <img src="${anime.coverImage}" loading="lazy" alt="${anime.title}">
                    <div class="overlay">
                        <button class="play-btn"><i class="fas fa-play"></i></button>
                    </div>
                    ${anime.episodes?.[0]?.duration ? `<span class="duration">${this.formatDuration(anime.episodes[0].duration)}</span>` : ''}
                </div>
                <div class="info">
                    <h3 class="title">${anime.title}</h3>
                    <div class="meta">
                        <span>${anime.studio || 'Unknown'}</span>
                        <span>•</span>
                        <span>${anime.year || '2024'}</span>
                    </div>
                </div>
            </div>
        `;
    },
    
    // Gönderi kartı render
    renderPost(post) {
        return `
            <article class="post-card" data-id="${post.id}">
                <div class="post-header">
                    <div class="user-info">
                        <img src="${post.userAvatar}" class="avatar">
                        <div class="user-meta">
                            <span class="username">${post.username}</span>
                            <span class="location">${post.animeTitle} • ${post.episodeInfo}</span>
                        </div>
                    </div>
                    <button class="more-btn" onclick="showPostMenu('${post.id}')">
                        <i class="fas fa-ellipsis-h"></i>
                    </button>
                </div>
                <div class="post-media">
                    ${post.videoUrl ? `
                        <video src="${post.videoUrl}" poster="${post.thumbnail}" loop playsinline></video>
                    ` : `
                        <img src="${post.imageUrl}" alt="Post">
                    `}
                    <div class="video-overlay">
                        <button class="sound-toggle" onclick="toggleSound(this)">
                            <i class="fas fa-volume-mute"></i>
                        </button>
                        ${post.isClip ? `
                            <div class="clip-info">
                                <span class="timestamp">${this.formatTime(post.startTime)} - ${this.formatTime(post.endTime)}</span>
                                <button onclick="watchFull('${post.animeId}', ${post.episodeNumber})" class="watch-full">
                                    <i class="fas fa-play"></i> Bölümü İzle
                                </button>
                            </div>
                        ` : ''}
                    </div>
                </div>
                <div class="post-actions">
                    <div class="left-actions">
                        <button class="action-btn like-btn ${post.isLiked ? 'active' : ''}" onclick="toggleLike('${post.id}')">
                            <i class="${post.isLiked ? 'fas' : 'far'} fa-heart"></i>
                        </button>
                        <button class="action-btn" onclick="openComments('${post.id}')">
                            <i class="far fa-comment"></i>
                        </button>
                        <button class="action-btn" onclick="sharePost('${post.id}')">
                            <i class="far fa-paper-plane"></i>
                        </button>
                    </div>
                    <div class="right-actions">
                        <button class="action-btn ${post.isSaved ? 'active' : ''}" onclick="savePost('${post.id}')">
                            <i class="${post.isSaved ? 'fas' : 'far'} fa-bookmark"></i>
                        </button>
                    </div>
                </div>
                <div class="post-info">
                    <div class="likes-count">${this.formatNumber(post.likesCount)} beğenme</div>
                    <div class="caption">
                        <span class="username">${post.username}</span> ${post.caption}
                    </div>
                    <div class="comments-preview" onclick="openComments('${post.id}')">
                        ${post.commentsCount > 0 ? `${post.commentsCount} yorumun tümünü gör` : 'Yorum ekle...'}
                    </div>
                    <div class="post-time">${this.timeAgo(post.createdAt)}</div>
                </div>
            </article>
        `;
    },
    
    // Hikaye render
    renderStory(story) {
        return `
            <div class="story" onclick="viewStory('${story.id}')">
                <div class="story-ring ${story.hasUnseen ? 'has-story' : ''}">
                    <img src="${story.userAvatar}" alt="${story.username}">
                </div>
                <span>${story.username}</span>
            </div>
        `;
    },
    
    // Sohbet öğesi render
    renderConversation(conv) {
        return `
            <div class="conversation-item ${conv.unreadCount > 0 ? 'unread' : ''}" onclick="openChat('${conv.id}')">
                <img src="${conv.otherUserAvatar}" class="conv-avatar">
                <div class="conv-info">
                    <div class="conv-header">
                        <span class="conv-name">${conv.otherUserName}</span>
                        <span class="conv-time">${this.timeAgo(conv.lastMessage?.timestamp)}</span>
                    </div>
                    <div class="conv-preview">
                        <span class="conv-text">${conv.lastMessage?.content || ''}</span>
                        ${conv.unreadCount > 0 ? `<span class="unread-count">${conv.unreadCount}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    },
    
    // Mesaj render
    renderMessage(msg) {
        const isMe = msg.sender === state.user?.uid;
        const isAnimeShare = msg.type === 'anime_share';
        const isClipShare = msg.type === 'clip_share';
        
        return `
            <div class="message ${isMe ? 'sent' : 'received'}">
                <div class="message-content">
                    ${isAnimeShare ? `
                        <div class="shared-anime">
                            <img src="${msg.metadata.animeCover}">
                            <div class="shared-info">
                                <span class="shared-title">${msg.metadata.animeTitle}</span>
                                <span class="shared-ep">Bölüm ${msg.metadata.episodeNumber}</span>
                                <button onclick="watchShared('${msg.metadata.animeId}', ${msg.metadata.episodeNumber})" class="watch-btn">
                                    <i class="fas fa-play"></i> İzle
                                </button>
                            </div>
                        </div>
                    ` : isClipShare ? `
                        <div class="shared-clip">
                            <img src="${msg.metadata.clipThumbnail}">
                            <div class="shared-info">
                                <span class="shared-title">${msg.metadata.animeTitle}</span>
                                <span class="shared-duration">${this.formatDuration(msg.metadata.duration)}</span>
                            </div>
                        </div>
                    ` : `
                        <p>${msg.content}</p>
                    `}
                    <span class="message-time">
                        ${this.formatTime(msg.timestamp)}
                        ${isMe ? `<i class="fas fa-check${msg.read ? '-double seen' : ''}"></i>` : ''}
                    </span>
                </div>
            </div>
        `;
    },
    
    // Bildirim render
    renderNotification(notif) {
        return `
            <div class="notif-item ${notif.read ? '' : 'unread'}" onclick="handleNotification('${notif.id}')">
                <img src="${notif.userAvatar}" class="notif-avatar">
                <div class="notif-content">
                    <p>${notif.message}</p>
                    <span class="notif-time">${this.timeAgo(notif.timestamp)}</span>
                </div>
                ${notif.previewImage ? `<img src="${notif.previewImage}" class="notif-preview">` : ''}
            </div>
        `;
    },
    
    // Yardımcı fonksiyonlar
    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num;
    },
    
    formatDuration(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    },
    
    formatTime(timestamp) {
        if (!timestamp) return '';
        const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
        return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    },
    
    timeAgo(timestamp) {
        if (!timestamp) return '';
        const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
        const now = new Date();
        const diff = Math.floor((now - date) / 1000);
        
        if (diff < 60) return 'şimdi';
        if (diff < 3600) return `${Math.floor(diff / 60)} dk`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} sa`;
        if (diff < 604800) return `${Math.floor(diff / 86400)} gün`;
        return date.toLocaleDateString('tr-TR');
    }
};