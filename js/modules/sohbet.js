// js/modules/sohbet.js
import { 
    collection, doc, setDoc, updateDoc, onSnapshot,
    query, orderBy, limit, arrayUnion, serverTimestamp 
} from "firebase/firestore";

export const sohbetService = {
    // Yeni sohbet başlat
    async startConversation(userId) {
        const currentUser = auth.currentUser.uid;
        const conversationId = [currentUser, userId].sort().join('_');
        
        const convoRef = doc(db, "conversations", conversationId);
        await setDoc(convoRef, {
            participants: [currentUser, userId],
            createdAt: serverTimestamp(),
            lastMessage: null,
            unreadCount: { [currentUser]: 0, [userId]: 0 }
        }, { merge: true });
        
        return conversationId;
    },

    // Mesaj gönder
    async sendMessage(conversationId, content, type = 'text', metadata = {}) {
        const message = {
            id: generateId(),
            sender: auth.currentUser.uid,
            content,
            type, // 'text', 'image', 'video', 'anime_share', 'clip_share'
            metadata, // anime bilgisi, klip bilgisi vs.
            timestamp: serverTimestamp(),
            read: false,
            reactions: []
        };

        const batch = writeBatch(db);
        
        // Mesajı ekle
        batch.set(doc(collection(db, "conversations", conversationId, "messages")), message);
        
        // Son mesajı güncelle
        batch.update(doc(db, "conversations", conversationId), {
            lastMessage: message,
            [`unreadCount.${metadata.otherUser}`]: increment(1)
        });
        
        await batch.commit();
        
        // Push notification gönder
        await sendNotification(metadata.otherUser, {
            type: 'message',
            title: `${auth.currentUser.displayName} mesaj gönderdi`,
            body: type === 'text' ? content : 'Medya içeriği',
            data: { conversationId }
        });
    },

    // Anime paylaş (DM'de)
    async shareAnime(conversationId, animeId, episodeNumber, timestamp = null, note = "") {
        const animeData = await animeService.getAnime(animeId);
        
        return this.sendMessage(conversationId, note, 'anime_share', {
            animeId,
            animeTitle: animeData.title,
            animeCover: animeData.coverImage,
            episodeNumber,
            timestamp, // "12:45" gibi
            note
        });
    },

    // Klip paylaş
    async shareClip(conversationId, clipId, note = "") {
        const clipData = await klipService.getClip(clipId);
        
        return this.sendMessage(conversationId, note, 'clip_share', {
            clipId,
            clipThumbnail: clipData.thumbnail,
            animeTitle: clipData.animeTitle,
            duration: clipData.duration,
            note
        });
    },

    // Real-time mesaj dinleme
    subscribeToMessages(conversationId, callback) {
        const q = query(
            collection(db, "conversations", conversationId, "messages"),
            orderBy("timestamp", "desc"),
            limit(50)
        );
        
        return onSnapshot(q, (snapshot) => {
            const messages = [];
            snapshot.forEach(doc => {
                messages.push({ id: doc.id, ...doc.data() });
            });
            callback(messages.reverse());
        });
    },

    // Grup sohbeti oluştur (Watch Party için)
    async createGroupChat(name, participants, type = 'group') {
        const groupId = generateId();
        
        await setDoc(doc(db, "groups", groupId), {
            name,
            participants,
            type, // 'group', 'watch_party'
            createdBy: auth.currentUser.uid,
            createdAt: serverTimestamp(),
            isActive: true
        });
        
        return groupId;
    }
};