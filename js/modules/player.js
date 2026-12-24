// js/modules/player.js - Gelişmiş versiyon
export const playerService = {
    // URL'den parametreleri al
    parsePlayerParams() {
        const params = new URLSearchParams(window.location.search);
        return {
            animeId: params.get('anime'),
            episode: parseInt(params.get('episode')) || 1,
            startTime: parseInt(params.get('start')) || 0, // Klip başlangıcı
            clipId: params.get('clip'), // Klip modu
            partyId: params.get('party'), // Watch party
            quality: params.get('quality') || 'auto'
        };
    },

    // Player'ı başlat
    async initPlayer(containerId, options = {}) {
        const params = this.parsePlayerParams();
        const anime = await animeService.getAnime(params.animeId);
        const episode = anime.episodes.find(e => e.number === params.episode);
        
        // Video kaynakları
        const sources = episode.videoSources.map(src => ({
            src: src.url,
            type: 'video/mp4',
            size: src.quality.replace('p', ''),
            label: src.quality
        }));

        // Plyr veya custom player init
        const player = new Plyr(`#${containerId}`, {
            controls: [
                'play-large', 'play', 'progress', 'current-time', 'duration',
                'mute', 'volume', 'captions', 'settings', 'pip', 'airplay', 'fullscreen'
            ],
            settings: ['captions', 'quality', 'speed', 'loop'],
            quality: { default: 1080, options: [2160, 1440, 1080, 720, 480] },
            speed: { selected: 1, options: [0.5, 0.75, 1, 1.25, 1.5, 2] }
        });

        // Başlangıç zamanı (klip veya devam et)
        player.on('ready', () => {
            if (params.startTime > 0) {
                player.currentTime = params.startTime;
            } else {
                // Kullanıcının son kaldığı yer
                this.getLastPosition(params.animeId, params.episode).then(pos => {
                    if (pos > 30) { // 30 saniyeden fazlaysa sor
                        showResumeDialog(pos);
                    }
                });
            }
        });

        // İlerleme kaydetme (her 10 saniyede)
        let saveInterval;
        player.on('play', () => {
            saveInterval = setInterval(() => {
                this.saveProgress(params.animeId, params.episode, player.currentTime);
            }, 10000);
        });

        player.on('pause', () => {
            clearInterval(saveInterval);
            this.saveProgress(params.animeId, params.episode, player.currentTime);
        });

        // Klip modu (başlangıç-bitiş arası loop)
        if (params.clipId) {
            const clip = await klipService.getClip(params.clipId);
            player.on('timeupdate', () => {
                if (player.currentTime >= clip.endTime) {
                    player.currentTime = clip.startTime;
                }
            });
        }

        // Watch Party senkronizasyonu
        if (params.partyId) {
            this.syncWithParty(player, params.partyId);
        }

        // Klip kesme arayüzü
        this.initClipEditor(player, params);

        return player;
    },

    // Klip kesme arayüzü (player üzerinde)
    initClipEditor(player, params) {
        const editor = document.createElement('div');
        editor.className = 'clip-editor';
        editor.innerHTML = `
            <button id="startClip" class="clip-btn"><i class="fas fa-scissors"></i> Başlangıç İşaretle</button>
            <button id="endClip" class="clip-btn" disabled>Bitiş İşaretle</button>
            <button id="previewClip" class="clip-btn" disabled>Önizle</button>
            <button id="shareClip" class="clip-btn primary" disabled>Paylaş</button>
        `;
        
        document.querySelector('.plyr__controls').appendChild(editor);

        let startTime = null;
        let endTime = null;

        document.getElementById('startClip').onclick = () => {
            startTime = player.currentTime;
            document.getElementById('endClip').disabled = false;
            showToast(`Başlangıç: ${formatTime(startTime)}`);
        };

        document.getElementById('endClip').onclick = () => {
            endTime = player.currentTime;
            if (endTime <= startTime) {
                showToast('Bitiş başlangıçtan sonra olmalı', 'error');
                return;
            }
            document.getElementById('previewClip').disabled = false;
            document.getElementById('shareClip').disabled = false;
        };

        document.getElementById('previewClip').onclick = () => {
            player.currentTime = startTime;
            player.play();
            const checkEnd = setInterval(() => {
                if (player.currentTime >= endTime) {
                    player.pause();
                    clearInterval(checkEnd);
                }
            }, 100);
        };

        document.getElementById('shareClip').onclick = async () => {
            const title = prompt('Klip başlığı:');
            if (!title) return;
            
            const clip = await klipService.createClip(
                params.animeId,
                params.episode,
                startTime,
                endTime,
                title,
                prompt('Açıklama (isteğe bağlı):') || ''
            );
            
            // Paylaşım modalı aç
            openShareModal(clip);
        };
    },

    // Watch Party senkronizasyon
    async syncWithParty(player, partyId) {
        const partyRef = doc(db, "watchParties", partyId);
        
        // Host mu kontrol et
        const partyDoc = await getDoc(partyRef);
        const isHost = partyDoc.data().host === auth.currentUser.uid;

        if (!isHost) {
            // Host'u dinle
            onSnapshot(partyRef, (doc) => {
                const data = doc.data();
                if (Math.abs(player.currentTime - data.currentTime) > 2) {
                    player.currentTime = data.currentTime;
                }
                if (data.isPlaying && player.paused) player.play();
                if (!data.isPlaying && !player.paused) player.pause();
            });
        } else {
            // Host olarak gönder
            setInterval(async () => {
                await updateDoc(partyRef, {
                    currentTime: player.currentTime,
                    isPlaying: !player.paused,
                    timestamp: serverTimestamp()
                });
            }, 1000);
        }

        // Sohbet panelini aç
        this.openPartyChat(partyId);
    }
};