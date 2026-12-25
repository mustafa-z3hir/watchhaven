// js/core/firebase-config.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-analytics.js";

const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "watchhaven.firebaseapp.com",
    projectId: "watchhaven",
    storageBucket: "watchhaven.appspot.com",
    messagingSenderId: "123456789",
    appId: "YOUR_APP_ID",
    measurementId: "G-XXXXXXXXXX"
};

const isDemo = !firebaseConfig.apiKey || firebaseConfig.apiKey === "YOUR_API_KEY";

const DEMO_USER = {
    uid: "demo-user-01",
    displayName: "anime_lover_99",
    email: "demo@watchhaven.app",
    photoURL: "assets/avatar.svg"
};

let auth, db, storage, analytics;

if (isDemo) {
    auth = {
        currentUser: DEMO_USER,
        onAuthStateChanged(cb) {
            setTimeout(() => cb(DEMO_USER), 0);
            return () => {};
        },
        signOut: async () => {}
    };
    db = null;
    storage = null;
    analytics = null;
} else {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);
    analytics = getAnalytics(app);
}

export { auth, db, storage, analytics, isDemo };
