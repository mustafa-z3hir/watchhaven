// Klip Modülü - Tam Versiyon
import { db, auth } from '../core/firebase-config.js';
import { 
    doc, setDoc, getDoc, updateDoc, deleteDoc,
    collection, query, where, orderBy, limit, getDocs,
    increment, arrayUnion, serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';
import { uiService } from './ui.js';
import { storageService } from './storage.js';

export const klipService = {
    // Anime'den klip kes
    async createClip(animeId, episodeNumber, startTime, endTime, title, description, isPublic = true) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            // Önce anime bilgilerini al
            const animeDoc = await getDoc(doc(db, "animes", animeId));
            if (!animeDoc.exists()) {
                return { success: false, error: "Anime bulunamadı" };
            }

            const anime = animeDoc.data();
            const episode = anime.episodes?.find(e => e.number === episodeNumber);
            
            if (!episode) {
                return { success: false, error: "Bölüm bulunamadı" };
            }

            const clipId = 'clip_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 5);

            const clip = {
                id: clipId,
                animeId,
                animeTitle: anime.title,
                animeCover: anime.coverImage,
                episodeNumber,
                episodeTitle: episode.title,
                startTime: Math.floor(startTime),
                endTime: Math.floor(endTime),
                duration: Math.floor(endTime - startTime),
                title: title || `${anime.title} - Bölüm ${episodeNumber}`,
                description: description || '',
                videoUrl: episode.videoSources[0]?.url, // Ana video URL'i
                thumbnail: episode.thumbnail || anime.coverImage,
                creator: auth.currentUser.uid,
                creatorName: auth.currentUser.displayName,
                creatorAvatar: auth.currentUser.photoURL,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                views: 0,
                likes: [],
                likesCount: 0,
                comments: [],
                commentsCount: 0,
                shares: 0,
                isPublic,
                allowComments: true,
                tags: [],
                status: 'active' // active, reported, removed
            };

            // Firestore'a kaydet
            await setDoc(doc(db, "clips", clipId), clip);

            // Kullanıcının kliplerine ekle
            await updateDoc(doc(db, "users", auth.currentUser.uid), {
                clips: arrayUnion(clipId),
                clipsCount: increment(1)
            });

            // Anime'nin klip sayısını artır
            await updateDoc(doc(db, "animes", animeId), {
                clipsCount: increment(1)
            });

            return { success: true, clip };
        } catch (error) {
            console.error("Klip oluşturma hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Klip getir
    async getClip(clipId) {
        try {
            const clipDoc = await getDoc(doc(db, "clips", clipId));
            if (!clipDoc.exists()) {
                return { success: false, error: "Klip bulunamadı" };
            }
            return { success: true, clip: { id: clipDoc.id, ...clipDoc.data() } };
        } catch (error) {
            console.error("Klip getirme hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Klip izle (doğrudan anime player'da aç)
    async watchClip(clipId) {
        const result = await this.getClip(clipId);
        if (!result.success) {
            uiService.showToast(result.error, 'error');
            return;
        }

        const clip = result.clip;
        window.location.href = `izle.html?anime=${clip.animeId}&episode=${clip.episodeNumber}&start=${clip.startTime}&end=${clip.endTime}&clip=${clipId}`;
    },

    // Klip sil
    async deleteClip(clipId) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const clipDoc = await getDoc(doc(db, "clips", clipId));
            if (!clipDoc.exists()) {
                return { success: false, error: "Klip bulunamadı" };
            }

            const clip = clipDoc.data();
            
            // Sadece sahibi veya admin silebilir
            if (clip.creator !== auth.currentUser.uid) {
                // Admin kontrolü
                const userDoc = await getDoc(doc(db, "users", auth.currentUser.uid));
                if (userDoc.data()?.role !== 'admin') {
                    return { success: false, error: "Bu klipli silme yetkiniz yok" };
                }
            }

            await deleteDoc(doc(db, "clips", clipId));

            // Kullanıcının listesinden kaldır
            await updateDoc(doc(db, "users", clip.creator), {
                clips: arrayRemove(clipId),
                clipsCount: increment(-1)
            });

            // Anime sayısını azalt
            await updateDoc(doc(db, "animes", clip.animeId), {
                clipsCount: increment(-1)
            });

            return { success: true };
        } catch (error) {
            console.error("Klip silme hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Klip güncelle
    async updateClip(clipId, updates) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const clipDoc = await getDoc(doc(db, "clips", clipId));
            if (!clipDoc.exists()) {
                return { success: false, error: "Klip bulunamadı" };
            }

            const clip = clipDoc.data();
            if (clip.creator !== auth.currentUser.uid) {
                return { success: false, error: "Bu klipli düzenleme yetkiniz yok" };
            }

            const allowedUpdates = ['title', 'description', 'isPublic', 'allowComments', 'tags'];
            const updateData = {};
            
            allowedUpdates.forEach(field => {
                if (updates[field] !== undefined) {
                    updateData[field] = updates[field];
                }
            });

            updateData.updatedAt = serverTimestamp();

            await updateDoc(doc(db, "clips", clipId), updateData);
            return { success: true };
        } catch (error) {
            console.error("Klip güncelleme hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Deep link oluştur (paylaşım için)
    generateShareLink(clipId) {
        return `${window.location.origin}/klip.html?id=${clipId}`;
    },

    // Embed kodu oluştur
    generateEmbedCode(clipId) {
        return `<iframe src="${window.location.origin}/embed/clip/${clipId}" 
                width="100%" height="400" frameborder="0" allowfullscreen></iframe>`;
    },

    // Beğeni ekle/kaldır
    async toggleLike(clipId) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const clipRef = doc(db, "clips", clipId);
            const clipDoc = await getDoc(clipRef);
            
            if (!clipDoc.exists()) {
                return { success: false, error: "Klip bulunamadı" };
            }

            const clip = clipDoc.data();
            const isLiked = clip.likes?.includes(auth.currentUser.uid);

            if (isLiked) {
                await updateDoc(clipRef, {
                    likes: arrayRemove(auth.currentUser.uid),
                    likesCount: increment(-1)
                });
                
                // Bildirim sil (varsa)
                // ...
            } else {
                await updateDoc(clipRef, {
                    likes: arrayUnion(auth.currentUser.uid),
                    likesCount: increment(1)
                });

                // Bildirim gönder
                if (clip.creator !== auth.currentUser.uid) {
                    const { bildirimService } = await import('./bildirimler.js');
                    await bildirimService.notifyLike(
                        clip.creator,
                        auth.currentUser,
                        clipId,
                        clip.thumbnail
                    );
                }
            }

            return { success: true, isLiked: !isLiked };
        } catch (error) {
            console.error("Beğeni hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Yorum ekle
    async addComment(clipId, content, parentId = null) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const comment = {
                id: 'comment_' + Date.now(),
                clipId,
                content,
                authorId: auth.currentUser.uid,
                authorName: auth.currentUser.displayName,
                authorAvatar: auth.currentUser.photoURL,
                parentId,
                createdAt: serverTimestamp(),
                likes: [],
                likesCount: 0
            };

            await updateDoc(doc(db, "clips", clipId), {
                comments: arrayUnion(comment),
                commentsCount: increment(1)
            });

            // Bildirim gönder
            const clipDoc = await getDoc(doc(db, "clips", clipId));
            const clip = clipDoc.data();
            
            if (clip.creator !== auth.currentUser.uid) {
                const { bildirimService } = await import('./bildirimler.js');
                await bildirimService.notifyComment(
                    clip.creator,
                    auth.currentUser,
                    clipId,
                    content,
                    clip.thumbnail
                );
            }

            return { success: true, comment };
        } catch (error) {
            console.error("Yorum ekleme hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Görüntülenme sayısını artır
    async incrementViews(clipId) {
        try {
            await updateDoc(doc(db, "clips", clipId), {
                views: increment(1)
            });
            return true;
        } catch (error) {
            console.error("Görüntülenme hatası:", error);
            return false;
        }
    },

    // Trend klipleri getir
    async getTrendingClips(limit = 20) {
        try {
            const q = query(
                collection(db, "clips"),
                where("isPublic", "==", true),
                where("status", "==", "active"),
                orderBy("views", "desc"),
                limit(limit)
            );

            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error("Trend klipleri getirme hatası:", error);
            return [];
        }
    },

    // Kullanıcının kliplerini getir
    async getUserClips(userId, limit = 20) {
        try {
            const q = query(
                collection(db, "clips"),
                where("creator", "==", userId),
                where("status", "==", "active"),
                orderBy("createdAt", "desc"),
                limit(limit)
            );

            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error("Kullanıcı klipleri hatası:", error);
            return [];
        }
    },

    // Anime'nin kliplerini getir
    async getAnimeClips(animeId, limit = 20) {
        try {
            const q = query(
                collection(db, "clips"),
                where("animeId", "==", animeId),
                where("isPublic", "==", true),
                where("status", "==", "active"),
                orderBy("likesCount", "desc"),
                limit(limit)
            );

            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
        } catch (error) {
            console.error("Anime klipleri hatası:", error);
            return [];
        }
    },

    // Reaksiyon ekle (TikTok tarzı)
    async addReaction(clipId, type, timestamp) {
        // type: 'like', 'love', 'laugh', 'wow', 'sad', 'angry'
        const reactions = {
            like: '❤️',
            love: '😍',
            laugh: '😂',
            wow: '😮',
            sad: '😢',
            angry: '😡'
        };

        try {
            await updateDoc(doc(db, "clips", clipId), {
                reactions: arrayUnion({
                    userId: auth.currentUser?.uid,
                    type,
                    emoji: reactions[type],
                    timestamp, // videonun hangi saniyesinde
                    createdAt: serverTimestamp()
                })
            });
            return true;
        } catch (error) {
            console.error("Reaksiyon hatası:", error);
            return false;
        }
    },

    // Raporla
    async reportClip(clipId, reason, details = '') {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            await setDoc(doc(collection(db, "reports")), {
                type: 'clip',
                targetId: clipId,
                reason,
                details,
                reporterId: auth.currentUser.uid,
                reporterName: auth.currentUser.displayName,
                createdAt: serverTimestamp(),
                status: 'pending'
            });

            return { success: true };
        } catch (error) {
            console.error("Raporlama hatası:", error);
            return { success: false, error: error.message };
        }
    }
};

// Global fonksiyonlar
window.createClip = async (animeId, episodeNumber, startTime, endTime, title, description) => {
    const result = await klipService.createClip(animeId, episodeNumber, startTime, endTime, title, description);
    if (result.success) {
        uiService.showToast('Klip oluşturuldu!');
        return result.clip;
    } else {
        uiService.showToast(result.error, 'error');
        return null;
    }
};

window.watchClip = (clipId) => klipService.watchClip(clipId);
window.deleteClip = async (clipId) => {
    if (confirm('Bu klipli silmek istediğinize emin misiniz?')) {
        const result = await klipService.deleteClip(clipId);
        if (result.success) {
            uiService.showToast('Klip silindi');
        } else {
            uiService.showToast(result.error, 'error');
        }
    }
};

window.shareClip = (clipId) => {
    const link = klipService.generateShareLink(clipId);
    navigator.clipboard.writeText(link);
    uiService.showToast('Link kopyalandı!');
};

window.reportClip = async (clipId) => {
    const reason = prompt('Raporlama sebebi:');
    if (reason) {
        const result = await klipService.reportClip(clipId, reason);
        if (result.success) {
            uiService.showToast('Raporunuz alındı');
        }
    }
};

export default klipService;