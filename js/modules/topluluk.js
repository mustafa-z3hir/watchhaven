// Topluluk Modülü
import { db, auth } from '../core/firebase-config.js';
import { 
    collection, doc, setDoc, updateDoc, getDocs, getDoc,
    query, where, orderBy, limit, increment, serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';
import { uiService } from './ui.js';

class Community {
    constructor() {
        this.currentTab = 'teams';
        this.init();
    }

    async init() {
        this.setupEventListeners();
        await this.loadTeams();
        await this.loadActiveUsers();
    }

    setupEventListeners() {
        // Tab değiştirme
        document.querySelectorAll('.community-tabs .tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.community-tabs .tab-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');

                const tab = e.target.textContent.toLowerCase();
                this.switchTab(tab);
            });
        });

        // Arama
        const searchInput = document.getElementById('communitySearch');
        if (searchInput) {
            searchInput.addEventListener('input', uiService.debounce((e) => {
                this.search(e.target.value);
            }, 500));
        }

        // Ekip kurma formu
        document.getElementById('createTeamForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.createTeam(new FormData(e.target));
        });
    }

    switchTab(tab) {
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        
        const tabMap = {
            'ekipler': 'teamsTab',
            'kullanıcılar': 'usersTab',
            'trend': 'trendingTab',
            'etkinlikler': 'eventsTab'
        };

        const tabId = tabMap[tab];
        if (tabId) {
            document.getElementById(tabId)?.classList.add('active');
        }

        this.currentTab = tab;
    }

    async loadTeams() {
        try {
            const q = query(
                collection(db, "teams"),
                where("isPublic", "==", true),
                orderBy("memberCount", "desc"),
                limit(10)
            );

            const snapshot = await getDocs(q);
            this.renderTeams(snapshot.docs);
        } catch (error) {
            console.error("Ekip yükleme hatası:", error);
        }
    }

    renderTeams(teams) {
        const container = document.getElementById('popularTeams');
        if (!container) return;

        container.innerHTML = teams.map(teamDoc => {
            const team = teamDoc.data();
            return `
                <div class="team-card" onclick="viewTeam('${teamDoc.id}')">
                    <div class="team-banner" style="background: ${team.bannerColor || 'linear-gradient(135deg, var(--wh-primary), var(--wh-secondary))'}"></div>
                    <img src="${team.logo || 'assets/default-team.png'}" alt="${team.name}" class="team-avatar">
                    <h3>${team.name}</h3>
                    <p>${this.formatNumber(team.memberCount || 0)} üye • ${team.postCount || 0} gönderi/gün</p>
                    <button class="btn btn-primary" onclick="event.stopPropagation(); joinTeam('${teamDoc.id}')">Katıl</button>
                </div>
            `;
        }).join('');
    }

    async loadActiveUsers() {
        try {
            const q = query(
                collection(db, "users"),
                orderBy("totalEngagement", "desc"),
                limit(10)
            );

            const snapshot = await getDocs(q);
            this.renderLeaderboard(snapshot.docs);
        } catch (error) {
            console.error("Kullanıcı yükleme hatası:", error);
        }
    }

    renderLeaderboard(users) {
        const container = document.getElementById('activeUsers');
        if (!container) return;

        container.innerHTML = users.map((userDoc, index) => {
            const user = userDoc.data();
            return `
                <div class="leaderboard-item ${index < 3 ? 'top-3' : ''}">
                    <span class="rank">${index + 1}</span>
                    <img src="${user.avatar || 'assets/default-avatar.png'}" alt="${user.displayName}">
                    <div class="user-info">
                        <h4>${user.displayName}</h4>
                        <p>${this.formatNumber(user.clipsCount || 0)} klip • ${this.formatNumber(user.followersCount || 0)} takipçi</p>
                    </div>
                    <button class="btn btn-primary" onclick="viewProfile('${userDoc.id}')">Profil</button>
                </div>
            `;
        }).join('');
    }

    async createTeam(formData) {
        if (!auth.currentUser) {
            uiService.showToast("Ekip kurmak için giriş yapmalısınız", "error");
            return;
        }

        try {
            const teamData = {
                name: formData.get('teamName'),
                handle: formData.get('teamName').toLowerCase().replace(/\s+/g, '_'),
                bio: formData.get('teamBio'),
                category: formData.get('category'),
                privacy: formData.get('privacy'),
                createdBy: auth.currentUser.uid,
                createdAt: serverTimestamp(),
                memberCount: 1,
                postCount: 0,
                followerCount: 0,
                isPublic: formData.get('privacy') === 'public',
                logo: null,
                coverImage: null,
                bannerColor: 'linear-gradient(135deg, var(--wh-primary), var(--wh-secondary))'
            };

            const teamRef = await setDoc(doc(collection(db, "teams")), teamData);

            // Kurucuyu admin olarak ekle
            await setDoc(doc(db, "teams", teamRef.id, "members", auth.currentUser.uid), {
                uid: auth.currentUser.uid,
                name: auth.currentUser.displayName,
                avatar: auth.currentUser.photoURL,
                role: 'admin',
                joinedAt: serverTimestamp()
            });

            // Kullanıcının ekiplerine ekle
            await updateDoc(doc(db, "users", auth.currentUser.uid), {
                teams: arrayUnion(teamRef.id)
            });

            closeModal('createTeamModal');
            uiService.showToast("Ekip başarıyla kuruldu!", "success");
            
            // Yeni ekibe yönlendir
            window.location.href = `ekip-profil.html?id=${teamRef.id}`;
        } catch (error) {
            console.error("Ekip kurma hatası:", error);
            uiService.showToast("Ekip kurulurken hata oluştu", "error");
        }
    }

    async joinTeam(teamId) {
        if (!auth.currentUser) {
            uiService.showToast("Katılmak için giriş yapmalısınız", "error");
            return;
        }

        try {
            const teamDoc = await getDoc(doc(db, "teams", teamId));
            const team = teamDoc.data();

            if (team.privacy === 'private') {
                // İstek gönder
                await setDoc(doc(collection(db, "teams", teamId, "joinRequests")), {
                    userId: auth.currentUser.uid,
                    userName: auth.currentUser.displayName,
                    requestedAt: serverTimestamp()
                });
                uiService.showToast("Katılma isteği gönderildi");
            } else {
                // Direkt katıl
                await setDoc(doc(db, "teams", teamId, "members", auth.currentUser.uid), {
                    uid: auth.currentUser.uid,
                    name: auth.currentUser.displayName,
                    avatar: auth.currentUser.photoURL,
                    role: 'member',
                    joinedAt: serverTimestamp()
                });

                await updateDoc(doc(db, "teams", teamId), {
                    memberCount: increment(1)
                });

                uiService.showToast("Ekibe katıldınız!");
                window.location.href = `ekip-profil.html?id=${teamId}`;
            }
        } catch (error) {
            console.error("Katılma hatası:", error);
        }
    }

    search(term) {
        if (!term) {
            this.loadTeams();
            return;
        }

        // Client-side filtreleme (ileride Algolia eklenebilir)
        const teams = document.querySelectorAll('.team-card');
        teams.forEach(card => {
            const name = card.querySelector('h3')?.textContent.toLowerCase() || '';
            const visible = name.includes(term.toLowerCase());
            card.style.display = visible ? 'block' : 'none';
        });
    }

    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num;
    }
}

// Global instance
const community = new Community();

// Global fonksiyonlar
window.switchTab = (tab) => community.switchTab(tab);
window.viewTeam = (teamId) => window.location.href = `ekip-profil.html?id=${teamId}`;
window.joinTeam = (teamId) => community.joinTeam(teamId);
window.viewProfile = (userId) => window.location.href = `profil.html?id=${userId}`;
window.openCreateTeamModal = () => openModal('createTeamModal');
window.followUser = async (userId) => {
    const { sosyalService } = await import('./sosyal.js');
    await sosyalService.followUser(userId);
    uiService.showToast("Takip edildi!");
};

export default Community;