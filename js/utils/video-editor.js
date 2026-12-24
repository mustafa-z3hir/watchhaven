// js/utils/video-editor.js

export const videoEditor = {
    // Klip zamanlarını hesapla
    calculateClipTimes(startPercent, endPercent, duration) {
        return {
            start: Math.floor((startPercent / 100) * duration),
            end: Math.floor((endPercent / 100) * duration)
        };
    },
    
    // Timeline görseli oluştur (thumbnail strip)
    async generateThumbnails(videoUrl, count = 10) {
        return new Promise((resolve) => {
            const video = document.createElement('video');
            video.src = videoUrl;
            video.crossOrigin = 'anonymous';
            
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const thumbnails = [];
            
            video.onloadedmetadata = () => {
                canvas.width = 160;
                canvas.height = 90;
                
                const interval = video.duration / count;
                let current = 0;
                
                const capture = () => {
                    video.currentTime = current;
                };
                
                video.onseeked = () => {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    thumbnails.push(canvas.toDataURL('image/jpeg'));
                    
                    current += interval;
                    if (current < video.duration && thumbnails.length < count) {
                        capture();
                    } else {
                        resolve(thumbnails);
                    }
                };
                
                capture();
            };
        });
    },
    
    // Format dönüştürme (saniye -> HH:MM:SS)
    formatTime(seconds) {
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);
        
        if (hrs > 0) {
            return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }
};