// Ekip Modülü
import { db, auth } from '../core/firebase-config.js';
import { 
    doc, getDoc, setDoc, updateDoc, deleteDoc,
    collection, query, where, orderBy, limit, getDocs,
    arrayUnion, arrayRemove, increment, serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { state } from '../core/state.js';
import { uiService } from './ui.js';
import { bildirimService } from './bildirimler.js';

class TeamProfile {
    constructor() {
        this.teamId = new URLSearchParams(window.location.search).get('id');
        this.teamData = null;
        this.isMember = false;
        this.isAdmin = false;
        this.init();
    }

    async init() {
        if (!this.teamId) {
            window.location.href = 'topluluk.html';
            return;
        }

        await this.loadTeamData();
        this.setupEventListeners();
        this.loadTabContent('posts');
    }

    async loadTeamData() {
        try {
            const teamDoc = await getDoc(doc(db, "teams", this.teamId));
            if (!teamDoc.exists()) {
                throw new Error("Ekip bulunamadı");
            }

            this.teamData = { id: teamDoc.id, ...teamDoc.data() };
            
            // Üyelik kontrolü
            if (auth.currentUser) {
                const memberDoc = await getDoc(doc(db, "teams", this.teamId, "members", auth.currentUser.uid));
                this.isMember = memberDoc.exists();
                this.isAdmin = memberDoc.data()?.role === 'admin' || this.teamData.createdBy === auth.currentUser.uid;
            }

            this.renderTeam();
        } catch (error) {
            console.error("Ekip yükleme hatası:", error);
            uiService.showToast("Ekip yüklenirken hata oluştu", "error");
        }
    }

    renderTeam() {
        const team = this.teamData;

        // Cover
        const cover = document.getElementById('teamCover');
        if (cover) {
            cover.style.backgroundImage = `url(${team.coverImage || ''})`;
            cover.style.background = team.coverImage ? '' : 'linear-gradient(135deg, var(--wh-primary), var(--wh-secondary))';
        }

        // Logo
        const logo = document.getElementById('teamLogo');
        if (logo) logo.src = team.logo || 'assets/default-team.png';

        // Bilgiler
        document.getElementById('teamName').textContent = team.name;
        document.getElementById('teamHandle').textContent = `@${team.handle || team.name.toLowerCase().replace(/\s+/g, '')}`;
        document.getElementById('teamBio').textContent = team.bio || 'Henüz açıklama eklenmemiş.';

        // İstatistikler
        document.getElementById('memberCount').textContent = this.formatNumber(team.memberCount || 0);
        document.getElementById('postCount').textContent = this.formatNumber(team.postCount || 0);
        document.getElementById('followerCount').textContent = this.formatNumber(team.followerCount || 0);

        // Butonlar
        const joinBtn = document.getElementById('joinBtn');
        if (joinBtn) {
            if (this.isMember) {
                joinBtn.innerHTML = '<i class="fas fa-check"></i> Üyesin';
                joinBtn.classList.add('btn-secondary');
                joinBtn.onclick = () => this.leaveTeam();
            } else {
                joinBtn.innerHTML = '<i class="fas fa-user-plus"></i> Katıl';
                joinBtn.classList.add('btn-primary');
                joinBtn.onclick = () => this.joinTeam();
            }
        }

        // Admin kontrolleri
        if (this.isAdmin) {
            this.showAdminControls();
        }
    }

    async joinTeam() {
        if (!auth.currentUser) {
            uiService.showToast("Katılmak için giriş yapmalısınız", "error");
            return;
        }

        try {
            // Üye ekle
            await setDoc(doc(db, "teams", this.teamId, "members", auth.currentUser.uid), {
                uid: auth.currentUser.uid,
                name: auth.currentUser.displayName,
                avatar: auth.currentUser.photoURL,
                role: 'member',
                joinedAt: serverTimestamp()
            });

            // Sayıyı artır
            await updateDoc(doc(db, "teams", this.teamId), {
                memberCount: increment(1)
            });

            // Kullanıcının ekiplerine ekle
            await updateDoc(doc(db, "users", auth.currentUser.uid), {
                teams: arrayUnion(this.teamId)
            });

            this.isMember = true;
            this.renderTeam();
            uiService.showToast("Ekibe katıldınız!");
        } catch (error) {
            console.error("Katılma hatası:", error);
            uiService.showToast("Katılırken hata oluştu", "error");
        }
    }

    async leaveTeam() {
        if (!confirm("Ekipten ayrılmak istediğinize emin misiniz?")) return;

        try {
            await deleteDoc(doc(db, "teams", this.teamId, "members", auth.currentUser.uid));

            await updateDoc(doc(db, "teams", this.teamId), {
                memberCount: increment(-1)
            });

            await updateDoc(doc(db, "users", auth.currentUser.uid), {
                teams: arrayRemove(this.teamId)
            });

            this.isMember = false;
            this.renderTeam();
            uiService.showToast("Ekipten ayrıldınız");
        } catch (error) {
            console.error("Ayrılma hatası:", error);
        }
    }

    async loadTabContent(tab) {
        const container = document.getElementById('postsGrid');
        const membersSection = document.getElementById('membersSection');
        const aboutSection = document.getElementById('aboutSection');
        const eventsSection = document.getElementById('eventsSection');

        // Tüm section'ları gizle
        container.style.display = 'none';
        if (membersSection) membersSection.classList.add('hidden');
        if (aboutSection) aboutSection.classList.add('hidden');
        if (eventsSection) eventsSection.classList.add('hidden');

        switch(tab) {
            case 'posts':
                container.style.display = 'grid';
                await this.loadPosts();
                break;
            case 'members':
                if (membersSection) {
                    membersSection.classList.remove('hidden');
                    await this.loadMembers();
                }
                break;
            case 'about':
                if (aboutSection) aboutSection.classList.remove('hidden');
                break;
            case 'events':
                if (eventsSection) {
                    eventsSection.classList.remove('hidden');
                    await this.loadEvents();
                }
                break;
        }
    }

    async loadPosts() {
        const q = query(
            collection(db, "posts"),
            where("teamId", "==", this.teamId),
            orderBy("createdAt", "desc"),
            limit(20)
        );

        const snapshot = await getDocs(q);
        const container = document.getElementById('postsGrid');
        
        if (snapshot.empty) {
            container.innerHTML = '<div class="empty-state">Henüz gönderi yok</div>';
            return;
        }

        container.innerHTML = snapshot.docs.map(doc => {
            const post = doc.data();
            return `
                <div class="post-card">
                    <div class="post-header">
                        <img src="${this.teamData.logo}" class="post-avatar">
                        <div>
                            <strong>${this.teamData.name}</strong>
                            <span>${uiService.timeAgo(post.createdAt)}</span>
                        </div>
                    </div>
                    ${post.imageUrl ? `<div class="post-media"><img src="${post.imageUrl}" alt=""></div>` : ''}
                    ${post.videoUrl ? `<div class="post-media"><video src="${post.videoUrl}" poster="${post.thumbnail}"></video></div>` : ''}
                    <div class="post-actions">
                        <button onclick="toggleLike('${doc.id}')"><i class="far fa-heart"></i> ${post.likesCount || 0}</button>
                        <button onclick="commentPost('${doc.id}')"><i class="far fa-comment"></i> ${post.commentsCount || 0}</button>
                        <button onclick="sharePost('${doc.id}')"><i class="fas fa-share"></i></button>
                    </div>
                </div>
            `;
        }).join('');
    }

    async loadMembers() {
        const q = query(collection(db, "teams", this.teamId, "members"), orderBy("joinedAt", "desc"));
        const snapshot = await getDocs(q);
        const container = document.getElementById('membersGrid');

        container.innerHTML = snapshot.docs.map(doc => {
            const member = doc.data();
            const isAdmin = member.role === 'admin';
            return `
                <div class="member-card">
                    <img src="${member.avatar || 'assets/default-avatar.png'}" alt="${member.name}">
                    <h4>${member.name}</h4>
                    <span>${isAdmin ? 'Admin' : 'Üye'}</span>
                    <button onclick="viewProfile('${member.uid}')">Profil</button>
                </div>
            `;
        }).join('');
    }

    async loadEvents() {
        const q = query(
            collection(db, "events"),
            where("teamId", "==", this.teamId),
            where("date", ">=", new Date().toISOString()),
            orderBy("date", "asc"),
            limit(10)
        );

        const snapshot = await getDocs(q);
        const container = document.getElementById('eventsList');

        if (snapshot.empty) {
            container.innerHTML = '<div class="empty-state">Yaklaşan etkinlik yok</div>';
            return;
        }

        container.innerHTML = snapshot.docs.map(doc => {
            const event = doc.data();
            const date = new Date(event.date);
            return `
                <div class="event-card">
                    <div class="event-date">
                        <span class="day">${date.getDate()}</span>
                        <span class="month">${date.toLocaleString('tr-TR', { month: 'short' })}</span>
                    </div>
                    <div class="event-info">
                        <h4>${event.title}</h4>
                        <p><i class="fas fa-clock"></i> ${event.time}</p>
                        <p><i class="fas fa-users"></i> ${event.participants || 0} katılımcı</p>
                    </div>
                    <button class="btn btn-primary" onclick="joinEvent('${doc.id}')">Katıl</button>
                </div>
            `;
        }).join('');
    }

    showAdminControls() {
        // Admin için ekstra butonlar ekle
        const actions = document.querySelector('.team-actions');
        if (actions && !document.getElementById('adminBtn')) {
            const adminBtn = document.createElement('button');
            adminBtn.id = 'adminBtn';
            adminBtn.className = 'btn btn-secondary';
            adminBtn.innerHTML = '<i class="fas fa-cog"></i> Yönet';
            adminBtn.onclick = () => this.openAdminPanel();
            actions.appendChild(adminBtn);
        }
    }

    openAdminPanel() {
        // Admin panel modal'ı aç
        window.location.href = `ekip-yonetim.html?id=${this.teamId}`;
    }

    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num;
    }

    setupEventListeners() {
        // Tab butonları
        document.querySelectorAll('.team-tabs .tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.team-tabs .tab-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                
                const tab = e.target.textContent.toLowerCase();
                if (tab.includes('gönderi')) this.loadTabContent('posts');
                else if (tab.includes('üye')) this.loadTabContent('members');
                else if (tab.includes('hakkında')) this.loadTabContent('about');
                else if (tab.includes('etkinlik')) this.loadTabContent('events');
            });
        });
    }
}

// Global instance
const teamProfile = new TeamProfile();

// Global fonksiyonlar
window.joinTeam = () => teamProfile.joinTeam();
window.leaveTeam = () => teamProfile.leaveTeam();
window.switchTeamTab = (tab) => teamProfile.loadTabContent(tab);
window.shareTeam = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    uiService.showToast('Ekip linki kopyalandı!');
};
window.joinEvent = async (eventId) => {
    // Etkinliğe katılma mantığı
    uiService.showToast('Etkinliğe katıldınız!');
};

export default TeamProfile;