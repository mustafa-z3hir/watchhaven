// js/modules/storage.js
import { storage } from '../core/firebase-config.js';
import { ref, uploadBytes, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";

export const storageService = {
    // Dosya yükle
    async uploadFile(file, path) {
        try {
            const storageRef = ref(storage, `${path}/${Date.now()}_${file.name}`);
            const snapshot = await uploadBytes(storageRef, file);
            const url = await getDownloadURL(snapshot.ref);
            return { success: true, url, path: snapshot.ref.fullPath };
        } catch (error) {
            console.error("Yükleme hatası:", error);
            return { success: false, error: error.message };
        }
    },
    
    // Avatar yükle
    async uploadAvatar(userId, file) {
        return this.uploadFile(file, `avatars/${userId}`);
    },
    
    // Kapak fotoğrafı yükle
    async uploadCover(userId, file) {
        return this.uploadFile(file, `covers/${userId}`);
    },
    
    // Hikaye yükle
    async uploadStory(userId, file) {
        return this.uploadFile(file, `stories/${userId}`);
    },
    
    // Dosya sil
    async deleteFile(path) {
        try {
            const fileRef = ref(storage, path);
            await deleteObject(fileRef);
            return true;
        } catch (error) {
            console.error("Silme hatası:", error);
            return false;
        }
    }
};