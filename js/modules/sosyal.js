// Sosyal Modülü - Tam Versiyon
import { db, auth } from '../core/firebase-config.js';
import { 
    doc, updateDoc, arrayUnion, arrayRemove, increment, 
    setDoc, deleteDoc, getDoc, writeBatch, serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';
import { uiService } from './ui.js';
import { bildirimService } from './bildirimler.js';

export const sosyalService = {
    // Beğen
    async likePost(postId) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const postRef = doc(db, "posts", postId);
            const postDoc = await getDoc(postRef);
            
            if (!postDoc.exists()) {
                return { success: false, error: "Gönderi bulunamadı" };
            }

            const post = postDoc.data();

            await updateDoc(postRef, {
                likes: arrayUnion(auth.currentUser.uid),
                likesCount: increment(1)
            });

            // Bildirim gönder
            if (post.userId !== auth.currentUser.uid) {
                await bildirimService.notifyLike(
                    post.userId,
                    auth.currentUser,
                    postId,
                    post.imageUrl || post.videoUrl
                );
            }

            return { success: true };
        } catch (error) {
            console.error("Beğeni hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Beğeniyi kaldır
    async unlikePost(postId) {
        try {
            const postRef = doc(db, "posts", postId);
            await updateDoc(postRef, {
                likes: arrayRemove(auth.currentUser.uid),
                likesCount: increment(-1)
            });
            return { success: true };
        } catch (error) {
            console.error("Beğeni kaldırma hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Kaydet
    async savePost(postId) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const userRef = doc(db, "users", auth.currentUser.uid);
            await updateDoc(userRef, {
                savedPosts: arrayUnion(postId)
            });
            return { success: true };
        } catch (error) {
            console.error("Kaydetme hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Kaydı kaldır
    async unsavePost(postId) {
        try {
            const userRef = doc(db, "users", auth.currentUser.uid);
            await updateDoc(userRef, {
                savedPosts: arrayRemove(postId)
            });
            return { success: true };
        } catch (error) {
            console.error("Kayıt kaldırma hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Takip et
    async followUser(userId) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        if (userId === auth.currentUser.uid) {
            return { success: false, error: "Kendinizi takip edemezsiniz" };
        }

        try {
            const batch = writeBatch(db);
            
            // Beni takip etti
            batch.update(doc(db, "users", userId), {
                followers: arrayUnion(auth.currentUser.uid),
                followersCount: increment(1)
            });
            
            // Ben takip ettim
            batch.update(doc(db, "users", auth.currentUser.uid), {
                following: arrayUnion(userId),
                followingCount: increment(1)
            });
            
            await batch.commit();

            // Bildirim gönder
            await bildirimService.notifyFollow(
                userId,
                auth.currentUser
            );

            return { success: true };
        } catch (error) {
            console.error("Takip hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Takibi bırak
    async unfollowUser(userId) {
        try {
            const batch = writeBatch(db);
            
            batch.update(doc(db, "users", userId), {
                followers: arrayRemove(auth.currentUser.uid),
                followersCount: increment(-1)
            });
            
            batch.update(doc(db, "users", auth.currentUser.uid), {
                following: arrayRemove(userId),
                followingCount: increment(-1)
            });
            
            await batch.commit();
            return { success: true };
        } catch (error) {
            console.error("Takip bırakma hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Yorum yap
    async comment(postId, content, parentId = null) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        if (!content.trim()) {
            return { success: false, error: "Yorum boş olamaz" };
        }

        try {
            const commentId = 'comment_' + Date.now().toString(36);
            const commentRef = doc(collection(db, "posts", postId, "comments"), commentId);
            
            const comment = {
                id: commentId,
                content: content.trim(),
                author: auth.currentUser.uid,
                authorName: auth.currentUser.displayName,
                authorAvatar: auth.currentUser.photoURL,
                parentId,
                isSpoiler: content.includes('!spoiler') || content.includes('#spoiler'),
                createdAt: serverTimestamp(),
                likes: [],
                likesCount: 0,
                replies: []
            };

            await setDoc(commentRef, comment);

            // Yorum sayısını artır
            await updateDoc(doc(db, "posts", postId), {
                commentsCount: increment(1)
            });

            // Bildirim gönder
            const postDoc = await getDoc(doc(db, "posts", postId));
            const post = postDoc.data();
            
            if (post.userId !== auth.currentUser.uid) {
                await bildirimService.notifyComment(
                    post.userId,
                    auth.currentUser,
                    postId,
                    content,
                    post.imageUrl || post.videoUrl
                );
            }

            // Yanıt bildirimi
            if (parentId) {
                const parentDoc = await getDoc(doc(db, "posts", postId, "comments", parentId));
                if (parentDoc.exists()) {
                    const parent = parentDoc.data();
                    if (parent.author !== auth.currentUser.uid) {
                        await bildirimService.sendNotification(parent.author, {
                            type: 'reply',
                            title: 'Yeni Yanıt',
                            body: `${auth.currentUser.displayName} yorumunuza yanıt verdi`,
                            senderId: auth.currentUser.uid,
                            senderName: auth.currentUser.displayName,
                            senderAvatar: auth.currentUser.photoURL,
                            data: { postId, commentId: parentId }
                        });
                    }
                }
            }

            return { success: true, comment };
        } catch (error) {
            console.error("Yorum hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Yorum beğen
    async likeComment(postId, commentId) {
        if (!auth.currentUser) return { success: false, error: "Giriş yapmalısınız" };

        try {
            const commentRef = doc(db, "posts", postId, "comments", commentId);
            await updateDoc(commentRef, {
                likes: arrayUnion(auth.currentUser.uid),
                likesCount: increment(1)
            });
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    },

    // Gönderi paylaş (repost)
    async repost(postId, caption = '') {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const originalPost = await getDoc(doc(db, "posts", postId));
            if (!originalPost.exists()) {
                return { success: false, error: "Gönderi bulunamadı" };
            }

            const original = originalPost.data();

            const newPost = {
                userId: auth.currentUser.uid,
                username: auth.currentUser.displayName,
                userAvatar: auth.currentUser.photoURL,
                caption: caption || `(@${original.username} gönderisini paylaştı)`,
                originalPostId: postId,
                originalUser: original.userId,
                originalUsername: original.username,
                imageUrl: original.imageUrl,
                videoUrl: original.videoUrl,
                thumbnail: original.thumbnail,
                isRepost: true,
                createdAt: serverTimestamp(),
                likes: [],
                likesCount: 0,
                comments: [],
                commentsCount: 0,
                shares: 0
            };

            await setDoc(doc(collection(db, "posts")), newPost);

            // Orijinal gönderinin paylaşım sayısını artır
            await updateDoc(doc(db, "posts", postId), {
                shares: increment(1)
            });

            return { success: true };
        } catch (error) {
            console.error("Paylaşma hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Gönderi sil
    async deletePost(postId) {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            const postDoc = await getDoc(doc(db, "posts", postId));
            if (!postDoc.exists()) {
                return { success: false, error: "Gönderi bulunamadı" };
            }

            const post = postDoc.data();
            if (post.userId !== auth.currentUser.uid) {
                return { success: false, error: "Bu gönderiyi silme yetkiniz yok" };
            }

            await deleteDoc(doc(db, "posts", postId));
            return { success: true };
        } catch (error) {
            console.error("Silme hatası:", error);
            return { success: false, error: error.message };
        }
    },

    // Gönderi raporla
    async reportPost(postId, reason, details = '') {
        if (!auth.currentUser) {
            return { success: false, error: "Giriş yapmalısınız" };
        }

        try {
            await setDoc(doc(collection(db, "reports")), {
                type: 'post',
                targetId: postId,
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
window.toggleLike = async (postId) => {
    const btn = document.querySelector(`[data-post-id="${postId}"] .like-btn`) || 
                event?.target?.closest('.like-btn');
    
    const isLiked = btn?.classList.contains('active');
    const result = isLiked ? 
        await sosyalService.unlikePost(postId) : 
        await sosyalService.likePost(postId);

    if (result.success) {
        btn?.classList.toggle('active');
        const icon = btn?.querySelector('i');
        if (icon) {
            icon.className = isLiked ? 'far fa-heart' : 'fas fa-heart';
        }
        
        // Sayıyı güncelle
        const countEl = btn?.querySelector('.count') || 
                       btn?.closest('.post-actions')?.querySelector('.likes-count');
        if (countEl) {
            let count = parseInt(countEl.textContent.replace(/[^0-9]/g, '')) || 0;
            count = isLiked ? count - 1 : count + 1;
            countEl.textContent = count.toLocaleString('tr-TR') + ' beğenme';
        }
    }
};

window.toggleSave = async (postId) => {
    const btn = event?.target?.closest('.save-btn');
    const isSaved = btn?.classList.contains('active');
    
    const result = isSaved ? 
        await sosyalService.unsavePost(postId) : 
        await sosyalService.savePost(postId);

    if (result.success) {
        btn?.classList.toggle('active');
        const icon = btn?.querySelector('i');
        if (icon) {
            icon.className = isSaved ? 'far fa-bookmark' : 'fas fa-bookmark';
        }
        uiService.showToast(isSaved ? 'Kaydedilenlerden çıkarıldı' : 'Kaydedildi');
    }
};

window.toggleFollow = async (userId) => {
    const btn = event?.target;
    const isFollowing = btn?.textContent === 'Takip Ediliyor';
    
    const result = isFollowing ? 
        await sosyalService.unfollowUser(userId) : 
        await sosyalService.followUser(userId);

    if (result.success) {
        btn.textContent = isFollowing ? 'Takip Et' : 'Takip Ediliyor';
        btn.className = isFollowing ? 'btn btn-primary' : 'btn btn-secondary';
    }
};

window.postComment = async (postId) => {
    const input = document.getElementById('commentInput');
    const content = input?.value.trim();
    
    if (!content) return;

    const result = await sosyalService.comment(postId, content);
    
    if (result.success) {
        input.value = '';
        uiService.showToast('Yorum eklendi');
        // Yorum listesini yenile
        loadComments(postId);
    }
};

window.sharePost = (postId) => {
    const modal = document.getElementById('shareModal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.dataset.postId = postId;
    }
};

window.repost = async (postId) => {
    const caption = prompt('Bir şeyler eklemek ister misiniz? (İsteğe bağlı)');
    const result = await sosyalService.repost(postId, caption || '');
    
    if (result.success) {
        uiService.showToast('Gönderi paylaşıldı');
    }
};

window.reportPost = async (postId) => {
    const reasons = ['Spam', 'Nefret Söylemi', 'Şiddet', 'Yanıltıcı Bilgi', 'Telif Hakkı'];
    const reason = prompt('Raporlama sebebi:\n' + reasons.map((r, i) => `${i + 1}. ${r}`).join('\n'));
    
    if (reason) {
        const result = await sosyalService.reportPost(postId, reason);
        if (result.success) {
            uiService.showToast('Raporunuz alındı');
        }
    }
};

export default sosyalService;