// Canlı Yayın / Watch Party Modülü
import { db } from '../core/firebase-config.js';
import { 
    doc, setDoc, updateDoc, onSnapshot, collection, 
    arrayUnion, arrayRemove, serverTimestamp, deleteDoc 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';
import { uiService } from './ui.js';

export const canliYayinService = {
    // Parti oluştur
    async createParty(animeId, episodeNumber) {
        if (!state.user) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const partyId = this.generatePartyId();
            const partyRef = doc(db, "parties", partyId);
            
            await setDoc(partyRef, {
                id: partyId,
                host: state.user.uid,
                hostName: state.user.displayName,
                hostAvatar: state.user.photoURL,
                animeId,
                episodeNumber,
                currentTime: 0,
                isPlaying: false,
                participants: [{
                    uid: state.user.uid,
                    name: state.user.displayName,
                    avatar: state.user.photoURL,
                    joinedAt: serverTimestamp()
                }],
                createdAt: serverTimestamp(),
                isActive: true,
                messages: []
            });

            return { success: true, partyId };
        } catch (error) {
            console.error("Parti oluşturma hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Partiye katıl
    async joinParty(partyId) {
        if (!state.user) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const partyRef = doc(db, "parties", partyId);
            
            // Önce parti var mı kontrol et
            const partyDoc = await getDoc(partyRef);
            if (!partyDoc.exists()) {
                return { success: false, error: "Parti bulunamadı" };
            }

            const party = partyDoc.data();
            if (!party.isActive) {
                return { success: false, error: "Parti sona ermiş" };
            }

            // Zaten katılmış mı kontrol et
            const alreadyJoined = party.participants?.some(p => p.uid === state.user.uid);
            
            if (!alreadyJoined) {
                await updateDoc(partyRef, {
                    participants: arrayUnion({
                        uid: state.user.uid,
                        name: state.user.displayName,
                        avatar: state.user.photoURL,
                        joinedAt: serverTimestamp()
                    })
                });
            }

            return { success: true, party: partyDoc.data() };
        } catch (error) {
            console.error("Partiye katılma hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Partiden ayrıl
    async leaveParty(partyId) {
        if (!state.user) return;

        try {
            const partyRef = doc(db, "parties", partyId);
            const partyDoc = await getDoc(partyRef);
            
            if (!partyDoc.exists()) return;

            const party = partyDoc.data();
            
            // Host ayrılıyorsa partiyi sonlandır
            if (party.host === state.user.uid) {
                await updateDoc(partyRef, {
                    isActive: false,
                    endedAt: serverTimestamp()
                });
            } else {
                // Normal katılımcı ayrılıyor
                const updatedParticipants = party.participants.filter(
                    p => p.uid !== state.user.uid
                );
                
                await updateDoc(partyRef, {
                    participants: updatedParticipants
                });
            }
        } catch (error) {
            console.error("Partiden ayrılma hatası:", error);
        }
    },

    // Parti durumunu dinle (real-time)
    subscribeToParty(partyId, callbacks) {
        const partyRef = doc(db, "parties", partyId);

        return onSnapshot(partyRef, (doc) => {
            if (!doc.exists()) {
                callbacks.onEnded?.();
                return;
            }

            const data = doc.data();
            
            if (!data.isActive) {
                callbacks.onEnded?.();
                return;
            }

            callbacks.onUpdate?.(data);
        }, (error) => {
            console.error("Parti dinleme hatası:", error);
            callbacks.onError?.(error);
        });
    },

    // Video senkronizasyonu (host için)
    async syncVideo(partyId, currentTime, isPlaying) {
        try {
            await updateDoc(doc(db, "parties", partyId), {
                currentTime,
                isPlaying,
                lastSync: serverTimestamp()
            });
            return true;
        } catch (error) {
            console.error("Senkronizasyon hatası:", error);
            return false;
        }
    },

    // Mesaj gönder
    async sendMessage(partyId, content, type = 'text') {
        if (!state.user) return { success: false, error: "Giriş yapmalısınız" };

        try {
            const message = {
                id: this.generateMessageId(),
                senderId: state.user.uid,
                senderName: state.user.displayName,
                senderAvatar: state.user.photoURL,
                content,
                type, // 'text', 'emoji', 'reaction'
                timestamp: serverTimestamp()
            };

            await updateDoc(doc(db, "parties", partyId), {
                messages: arrayUnion(message)
            });

            return { success: true, message };
        } catch (error) {
            console.error("Mesaj gönderme hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Tepki gönder (emoji)
    async sendReaction(partyId, emoji) {
        return this.sendMessage(partyId, emoji, 'reaction');
    },

    // Parti ayarlarını güncelle
    async updatePartySettings(partyId, settings) {
        try {
            await updateDoc(doc(db, "parties", partyId), {
                ...settings,
                updatedAt: serverTimestamp()
            });
            return true;
        } catch (error) {
            console.error("Ayar güncelleme hatası:", error);
            return false;
        }
    },

    // Aktif partileri listele
    async listActiveParties(limit = 20) {
        try {
            const q = query(
                collection(db, "parties"),
                where("isActive", "==", true),
                orderBy("createdAt", "desc"),
                limit(limit)
            );

            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error("Parti listeleme hatası:", error);
            return [];
        }
    },

    // Parti istatistikleri
    async getPartyStats(partyId) {
        try {
            const partyDoc = await getDoc(doc(db, "parties", partyId));
            if (!partyDoc.exists()) return null;

            const data = partyDoc.data();
            return {
                totalParticipants: data.participants?.length || 0,
                totalMessages: data.messages?.length || 0,
                duration: data.endedAt ? 
                    (data.endedAt - data.createdAt) / 1000 : 
                    (Date.now() - data.createdAt.toMillis()) / 1000,
                peakViewers: data.peakViewers || data.participants?.length || 0
            };
        } catch (error) {
            console.error("İstatistik hatası:", error);
            return null;
        }
    },

    // Partiyi sonlandır (host only)
    async endParty(partyId) {
        try {
            await updateDoc(doc(db, "parties", partyId), {
                isActive: false,
                endedAt: serverTimestamp()
            });
            return true;
        } catch (error) {
            console.error("Parti sonlandırma hatası:", error);
            return false;
        }
    },

    generatePartyId() {
        return 'party_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
    },

    generateMessageId() {
        return 'msg_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
    }
};

// Watch Party UI Controller
export class WatchPartyUI {
    constructor(partyId, isHost) {
        this.partyId = partyId;
        this.isHost = isHost;
        this.unsubscribe = null;
        this.elements = {};
        this.init();
    }

    init() {
        this.cacheElements();
        this.setupEventListeners();
        this.subscribeToParty();
        this.renderChat();
    }

    cacheElements() {
        this.elements = {
            container: document.getElementById('watchPartyContainer'),
            chatMessages: document.getElementById('partyChatMessages'),
            chatInput: document.getElementById('partyChatInput'),
            participantsList: document.getElementById('partyParticipants'),
            syncStatus: document.getElementById('syncStatus'),
            partyCode: document.getElementById('partyCode')
        };
    }

    setupEventListeners() {
        // Chat input
        this.elements.chatInput?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendChatMessage();
            }
        });

        // Emoji reactions
        document.querySelectorAll('.reaction-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const emoji = btn.dataset.emoji;
                this.sendReaction(emoji);
            });
        });
    }

    subscribeToParty() {
        this.unsubscribe = canliYayinService.subscribeToParty(this.partyId, {
            onUpdate: (data) => this.handlePartyUpdate(data),
            onEnded: () => this.handlePartyEnded(),
            onError: (error) => this.handleError(error)
        });
    }

    handlePartyUpdate(data) {
        // Video senkronizasyonu (sadece guest için)
        if (!this.isHost && window.player) {
            const timeDiff = Math.abs(window.player.currentTime - data.currentTime);
            
            // 2 saniyeden fazla fark varsa senkronize et
            if (timeDiff > 2) {
                window.player.currentTime = data.currentTime;
            }

            // Oynatma durumu
            if (data.isPlaying && window.player.paused) {
                window.player.play();
            } else if (!data.isPlaying && !window.player.paused) {
                window.player.pause();
            }
        }

        // Chat mesajlarını güncelle
        this.updateChat(data.messages);

        // Katılımcı listesini güncelle
        this.updateParticipants(data.participants);

        // Sync status
        if (this.elements.syncStatus) {
            this.elements.syncStatus.textContent = this.isHost ? 'Senkronize (Host)' : 'Senkronize';
            this.elements.syncStatus.className = 'sync-status active';
        }
    }

    handlePartyEnded() {
        uiService.showToast('Watch Party sona erdi', 'info');
        setTimeout(() => {
            window.location.href = 'index.html';
        }, 3000);
    }

    handleError(error) {
        uiService.showToast('Bağlantı hatası', 'error');
        console.error('Watch Party hatası:', error);
    }

    async sendChatMessage() {
        const content = this.elements.chatInput?.value.trim();
        if (!content) return;

        const result = await canliYayinService.sendMessage(this.partyId, content);
        
        if (result.success) {
            this.elements.chatInput.value = '';
            this.scrollToBottom();
        }
    }

    async sendReaction(emoji) {
        await canliYayinService.sendReaction(this.partyId, emoji);
    }

    updateChat(messages) {
        if (!this.elements.chatMessages || !messages) return;

        const html = messages.slice(-50).map(msg => this.renderMessage(msg)).join('');
        this.elements.chatMessages.innerHTML = html;
        this.scrollToBottom();
    }

    renderMessage(msg) {
        const isMe = msg.senderId === state.user?.uid;
        const time = msg.timestamp?.toDate ? 
            msg.timestamp.toDate().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) :
            new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

        if (msg.type === 'reaction') {
            return `
                <div class="chat-reaction ${isMe ? 'me' : ''}">
                    <span class="reaction-emoji">${msg.content}</span>
                    <span class="reaction-from">${msg.senderName}</span>
                </div>
            `;
        }

        return `
            <div class="chat-message ${isMe ? 'me' : ''}">
                ${!isMe ? `<img src="${msg.senderAvatar}" class="message-avatar">` : ''}
                <div class="message-bubble">
                    ${!isMe ? `<span class="message-sender">${msg.senderName}</span>` : ''}
                    <p>${this.escapeHtml(msg.content)}</p>
                    <span class="message-time">${time}</span>
                </div>
            </div>
        `;
    }

    updateParticipants(participants) {
        if (!this.elements.participantsList || !participants) return;

        const html = participants.map(p => `
            <div class="participant-item">
                <img src="${p.avatar || 'assets/default-avatar.png'}" alt="">
                <span>${p.name}</span>
                ${p.uid === state.user?.uid ? '<span class="you-badge">Sen</span>' : ''}
            </div>
        `).join('');

        this.elements.participantsList.innerHTML = html;
    }

    scrollToBottom() {
        if (this.elements.chatMessages) {
            this.elements.chatMessages.scrollTop = this.elements.chatMessages.scrollHeight;
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    destroy() {
        if (this.unsubscribe) {
            this.unsubscribe();
        }
        canliYayinService.leaveParty(this.partyId);
    }
}

// Global fonksiyonlar
window.createWatchParty = async (animeId, episodeNumber) => {
    const result = await canliYayinService.createParty(animeId, episodeNumber);
    if (result.success) {
        window.location.href = `izle.html?anime=${animeId}&episode=${episodeNumber}&party=${result.partyId}`;
    } else {
        uiService.showToast(result.error, 'error');
    }
};

window.joinWatchParty = async (partyId) => {
    const result = await canliYayinService.joinParty(partyId);
    if (result.success) {
        const { animeId, episodeNumber } = result.party;
        window.location.href = `izle.html?anime=${animeId}&episode=${episodeNumber}&party=${partyId}`;
    } else {
        uiService.showToast(result.error, 'error');
    }
};

window.copyPartyCode = (code) => {
    navigator.clipboard.writeText(code);
    uiService.showToast('Parti kodu kopyalandı!');
};

export default canliYayinService;