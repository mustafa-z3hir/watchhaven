// Bildirimler Modülü
import { db } from '../core/firebase-config.js';
import { 
    collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, 
    query, where, orderBy, limit, writeBatch, increment, serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';

export const bildirimService = {
    // Bildirim gönder
    async sendNotification(userId, data) {
        try {
            const notifRef = doc(collection(db, "notifications"));
            await setDoc(notifRef, {
                userId,
                type: data.type, // 'like', 'comment', 'follow', 'message', 'new_episode', 'mention'
                title: data.title,
                body: data.body,
                data: data.data || {},
                image: data.image || null,
                read: false,
                createdAt: serverTimestamp(),
                senderId: data.senderId || null,
                senderName: data.senderName || null,
                senderAvatar: data.senderAvatar || null
            });

            // Kullanıcının unread count'unu artır
            await updateDoc(doc(db, "users", userId), {
                unreadNotifications: increment(1)
            });

            return true;
        } catch (error) {
            console.error("Bildirim gönderme hatası:", error);
            return false;
        }
    },

    // Bildirimleri dinle (real-time)
    subscribeToNotifications(userId, callback) {
        const q = query(
            collection(db, "notifications"),
            where("userId", "==", userId),
            orderBy("createdAt", "desc"),
            limit(50)
        );

        return onSnapshot(q, (snapshot) => {
            const notifications = [];
            snapshot.forEach(doc => {
                notifications.push({ id: doc.id, ...doc.data() });
            });
            callback(notifications);
        }, (error) => {
            console.error("Bildirim dinleme hatası:", error);
        });
    },

    // Bildirimi okundu olarak işaretle
    async markAsRead(notificationId) {
        try {
            await updateDoc(doc(db, "notifications", notificationId), {
                read: true,
                readAt: serverTimestamp()
            });
            return true;
        } catch (error) {
            console.error("Okundu işaretleme hatası:", error);
            return false;
        }
    },

    // Tümünü okundu işaretle
    async markAllRead(userId) {
        try {
            const q = query(
                collection(db, "notifications"),
                where("userId", "==", userId),
                where("read", "==", false)
            );

            const snapshot = await getDocs(q);
            const batch = writeBatch(db);

            snapshot.forEach(doc => {
                batch.update(doc.ref, {
                    read: true,
                    readAt: serverTimestamp()
                });
            });

            // Kullanıcı count'unu sıfırla
            batch.update(doc(db, "users", userId), {
                unreadNotifications: 0
            });

            await batch.commit();
            return true;
        } catch (error) {
            console.error("Toplu okundu hatası:", error);
            return false;
        }
    },

    // Bildirim sil
    async deleteNotification(notificationId) {
        try {
            await deleteDoc(doc(db, "notifications", notificationId));
            return true;
        } catch (error) {
            console.error("Bildirim silme hatası:", error);
            return false;
        }
    },

    // Belirli tipte bildirim gönder (helper)
    async notifyLike(userId, sender, postId, postImage) {
        return this.sendNotification(userId, {
            type: 'like',
            title: 'Yeni Beğeni',
            body: `${sender.displayName} gönderini beğendi`,
            senderId: sender.uid,
            senderName: sender.displayName,
            senderAvatar: sender.photoURL,
            image: postImage,
            data: { postId, type: 'like' }
        });
    },

    async notifyComment(userId, sender, postId, comment, postImage) {
        return this.sendNotification(userId, {
            type: 'comment',
            title: 'Yeni Yorum',
            body: `${sender.displayName}: ${comment.substring(0, 50)}${comment.length > 50 ? '...' : ''}`,
            senderId: sender.uid,
            senderName: sender.displayName,
            senderAvatar: sender.photoURL,
            image: postImage,
            data: { postId, type: 'comment' }
        });
    },

    async notifyFollow(userId, sender) {
        return this.sendNotification(userId, {
            type: 'follow',
            title: 'Yeni Takipçi',
            body: `${sender.displayName} seni takip etmeye başladı`,
            senderId: sender.uid,
            senderName: sender.displayName,
            senderAvatar: sender.photoURL,
            data: { type: 'follow' }
        });
    },

    async notifyMessage(userId, sender, message, conversationId) {
        return this.sendNotification(userId, {
            type: 'message',
            title: 'Yeni Mesaj',
            body: `${sender.displayName}: ${message.substring(0, 50)}${message.length > 50 ? '...' : ''}`,
            senderId: sender.uid,
            senderName: sender.displayName,
            senderAvatar: sender.photoURL,
            data: { conversationId, type: 'message' }
        });
    },

    // Push notification izni iste
    async requestPermission() {
        if (!('Notification' in window)) {
            console.log('Bu tarayıcı bildirim desteklemiyor');
            return false;
        }

        const permission = await Notification.requestPermission();
        return permission === 'granted';
    },

    // Push bildirim göster (tarayıcı bildirimi)
    showPushNotification(title, options = {}) {
        if (!('Notification' in window) || Notification.permission !== 'granted') {
            return;
        }

        const notification = new Notification(title, {
            icon: '/assets/icons/logo.png',
            badge: '/assets/icons/badge.png',
            tag: options.tag || 'watchhaven',
            requireInteraction: false,
            ...options
        });

        notification.onclick = () => {
            window.focus();
            if (options.data?.url) {
                window.location.href = options.data.url;
            }
            notification.close();
        };

        return notification;
    },

    // FCM token kaydet (ileride kullanılabilir)
    async saveFCMToken(userId, token) {
        try {
            await updateDoc(doc(db, "users", userId), {
                fcmToken: token,
                fcmTokenUpdatedAt: serverTimestamp()
            });
            return true;
        } catch (error) {
            console.error("FCM token kaydetme hatası:", error);
            return false;
        }
    }
};

// Bildirimler sayfası için UI fonksiyonları
export function renderNotificationItem(notif) {
    const icons = {
        like: 'fa-heart',
        comment: 'fa-comment',
        follow: 'fa-user-plus',
        message: 'fa-envelope',
        new_episode: 'fa-play-circle',
        mention: 'fa-at',
        system: 'fa-bell'
    };

    const isUnread = !notif.read ? 'unread' : '';
    const time = notif.createdAt?.toDate ? 
        timeAgo(notif.createdAt.toDate()) : 
        timeAgo(new Date(notif.createdAt));

    return `
        <div class="notif-item ${isUnread}" data-id="${notif.id}" onclick="handleNotification('${notif.id}')">
            <img src="${notif.senderAvatar || 'assets/default-avatar.png'}" class="notif-avatar">
            <div class="notif-content">
                <p>
                    ${notif.senderName ? `<strong>${notif.senderName}</strong> ` : ''}
                    ${notif.body}
                </p>
                <span class="notif-time">
                    <i class="fas ${icons[notif.type] || 'fa-bell'}"></i> ${time}
                </span>
            </div>
            ${notif.image ? `<img src="${notif.image}" class="notif-preview">` : ''}
            ${!notif.read ? '<span class="unread-dot"></span>' : ''}
        </div>
    `;
}

function timeAgo(date) {
    const now = new Date();
    const diff = Math.floor((now - date) / 1000);

    if (diff < 60) return 'şimdi';
    if (diff < 3600) return `${Math.floor(diff / 60)} dk`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} sa`;
    if (diff < 604800) return `${Math.floor(diff / 86400)} gün`;
    return date.toLocaleDateString('tr-TR');
}

// Global handler
window.handleNotification = async (notifId) => {
    // Okundu olarak işaretle
    await bildirimService.markAsRead(notifId);
    
    // İlgili sayfaya yönlendir (bildirim verisinden)
    const notif = await getDoc(doc(db, "notifications", notifId));
    if (notif.exists()) {
        const data = notif.data();
        if (data.data?.postId) {
            window.location.href = `index.html?post=${data.data.postId}`;
        } else if (data.data?.conversationId) {
            window.location.href = `sohbet.html?id=${data.data.conversationId}`;
        }
    }
};

window.markAllRead = async () => {
    if (!state.user) return;
    await bildirimService.markAllRead(state.user.uid);
    uiService.showToast('Tüm bildirimler okundu olarak işaretlendi');
};