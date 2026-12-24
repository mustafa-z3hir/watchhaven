import { auth, db } from '../core/firebase-config.js';
import { 
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    updateProfile,
    GoogleAuthProvider,
    signInWithPopup
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import {
    doc,
    setDoc,
    getDoc,
    collection,
    query,
    where,
    getDocs
} from "https://www.gstatic.com/firebasejs/10.7.1/firestore.js";
import { validators } from '../utils/validators.js';

export const authService = {
    async kayitOl(email, password, username) {
        try {
            const usernameCheck = validators.kullaniciAdiGecerli(username);
            if (!usernameCheck.gecerli) throw new Error(usernameCheck.hata);

            const usernameQ = query(collection(db, "users"), where("username", "==", username.toLowerCase()));
            if (!(await getDocs(usernameQ)).empty) throw new Error("Bu kullanıcı adı alınmış");

            const userCred = await createUserWithEmailAndPassword(auth, email, password);
            await updateProfile(userCred.user, { displayName: username });

            await setDoc(doc(db, "users", userCred.user.uid), {
                username: username.toLowerCase(),
                displayName: username,
                email: email.toLowerCase(),
                createdAt: new Date().toISOString(),
                followers: [],
                following: [],
                favorites: [],
                watchHistory: [],
                clips: []
            });

            return { success: true, user: userCred.user };
        } catch (error) {
            return { success: false, error: error.message };
        }
    },

    async girisYap(email, password) {
        try {
            const userCred = await signInWithEmailAndPassword(auth, email, password);
            return { success: true, user: userCred.user };
        } catch (error) {
            return { success: false, error: "Email veya şifre hatalı" };
        }
    },

    async socialLogin(provider) {
        try {
            const prov = provider === 'google' ? new GoogleAuthProvider() : null;
            const result = await signInWithPopup(auth, prov);
            return { success: true, user: result.user };
        } catch (error) {
            return { success: false, error: error.message };
        }
    },

    async cikisYap() {
        await signOut(auth);
    },

    authDurumunuIzle(callback) {
        return onAuthStateChanged(auth, callback);
    }
};

// Form event listeners
document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const result = await authService.girisYap(
        document.getElementById('loginEmail').value,
        document.getElementById('loginPassword').value
    );
    if (result.success) window.location.href = 'index.html';
    else document.getElementById('loginError').textContent = result.error;
});

document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = document.getElementById('regPassword').value;
    if (pass !== document.getElementById('regPasswordConfirm').value) {
        document.getElementById('registerError').textContent = "Şifreler eşleşmiyor";
        return;
    }
    const result = await authService.kayitOl(
        document.getElementById('regEmail').value,
        pass,
        document.getElementById('regUsername').value
    );
    if (result.success) window.location.href = 'index.html';
    else document.getElementById('registerError').textContent = result.error;
});