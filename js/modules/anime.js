// js/modules/anime.js
import { db } from '../core/firebase-config.js';
import { 
    collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
    query, where, orderBy, limit, startAfter, arrayUnion, arrayRemove, increment 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

export const animeService = {
    // Anime getir
    async getAnime(animeId) {
        try {
            const docSnap = await getDoc(doc(db, "animes", animeId));
            if (!docSnap.exists()) throw new Error("Anime bulunamadı");
            return { id: docSnap.id, ...docSnap.data() };
        } catch (error) {
            console.error("Anime getirme hatası:", error);
            return null;
        }
    },
    
    // Anime listele
    async listAnimes(filters = {}, limitCount = 20) {
        try {
            let q = query(collection(db, "animes"), where("isActive", "==", true));
            
            if (filters.genre) {
                q = query(q, where("genres", "array-contains", filters.genre));
            }
            if (filters.status) {
                q = query(q, where("status", "==", filters.status));
            }
            if (filters.year) {
                q = query(q, where("year", "==", parseInt(filters.year)));
            }
            
            q = query(q, orderBy("createdAt", "desc"), limit(limitCount));
            
            const snapshot = await getDocs(q);
            return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (error) {
            console.error("Anime listeleme hatası:", error);
            return [];
        }
    },
    
    // Trend animeler
    async getTrending(limitCount = 10) {
        try {
            const q = query(
                collection(db, "animes"),
                where("isActive", "==", true),
                orderBy("views", "desc"),
                limit(limitCount)
            );
            const snapshot = await getDocs(q);
            return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (error) {
            console.error("Trend getirme hatası:", error);
            return [];
        }
    },
    
    // Arama
    async searchAnimes(searchTerm) {
        try {
            // Basit arama (Firestore text search sınırlı)
            const q = query(
                collection(db, "animes"),
                where("title", ">=", searchTerm),
                where("title", "<=", searchTerm + '\uf8ff'),
                limit(20)
            );
            const snapshot = await getDocs(q);
            return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (error) {
            console.error("Arama hatası:", error);
            return [];
        }
    },
    
    // Bölüm ekle
    async addEpisode(animeId, episodeData) {
        try {
            const animeRef = doc(db, "animes", animeId);
            await updateDoc(animeRef, {
                episodes: arrayUnion({
                    number: episodeData.number,
                    title: episodeData.title,
                    videoSources: episodeData.sources,
                    thumbnail: episodeData.thumbnail,
                    duration: episodeData.duration,
                    releaseDate: new Date().toISOString()
                }),
                updatedAt: new Date().toISOString()
            });
            return true;
        } catch (error) {
            console.error("Bölüm ekleme hatası:", error);
            return false;
        }
    },
    
    // Favorilere ekle/çıkar
    async toggleFavorite(userId, animeId) {
        try {
            const userRef = doc(db, "users", userId);
            const userDoc = await getDoc(userRef);
            const favorites = userDoc.data().favorites || [];
            
            if (favorites.includes(animeId)) {
                await updateDoc(userRef, {
                    favorites: arrayRemove(animeId)
                });
                return false; // Favoriden çıkarıldı
            } else {
                await updateDoc(userRef, {
                    favorites: arrayUnion(animeId)
                });
                return true; // Favoriye eklendi
            }
        } catch (error) {
            console.error("Favori hatası:", error);
            return null;
        }
    },
    
    // İzleme listesine ekle
    async addToList(userId, animeId, status) {
        try {
            const userRef = doc(db, "users", userId);
            await updateDoc(userRef, {
                [`watchList.${animeId}`]: {
                    status, // 'watching', 'completed', 'dropped', 'planned'
                    addedAt: new Date().toISOString()
                }
            });
            return true;
        } catch (error) {
            console.error("Liste ekleme hatası:", error);
            return false;
        }
    }
};