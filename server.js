const express = require('express');
const WebTorrent = require('webtorrent');
const path = require('path');
const fs = require('fs');

const app = express();
const client = new WebTorrent();
const port = 3000;

app.use(express.json());
app.use(express.static('public'));

const DOWNLOAD_DIR = path.join(__dirname, 'downloads');
if (!fs.existsSync(DOWNLOAD_DIR)) {
    fs.mkdirSync(DOWNLOAD_DIR);
}

// 현재 진행 중인 토렌트 관리
let activeTorrents = [];

app.post('/api/add', (req, res) => {
    const { magnetLink } = req.body;
    if (!magnetLink) return res.status(400).json({ error: 'Magnet link is required' });

    try {
        client.add(magnetLink, { path: DOWNLOAD_DIR }, (torrent) => {
            console.log('Client is downloading:', torrent.infoHash);
            
            activeTorrents.push({
                infoHash: torrent.infoHash,
                name: torrent.name,
                progress: 0,
                downloadSpeed: 0,
                status: 'downloading'
            });

            torrent.on('done', () => {
                console.log('Download finished:', torrent.name);
                const index = activeTorrents.findIndex(t => t.infoHash === torrent.infoHash);
                if (index !== -1) {
                    activeTorrents[index].status = 'done';
                    activeTorrents[index].progress = 100;
                }
            });
        });
        res.json({ message: 'Torrent added successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/status', (req, res) => {
    const status = client.torrents.map(t => ({
        name: t.name,
        progress: (t.progress * 100).toFixed(2),
        downloadSpeed: (t.downloadSpeed / 1024 / 1024).toFixed(2) + ' MB/s',
        numPeers: t.numPeers,
        timeRemaining: Math.round(t.timeRemaining / 1000) + 's',
        status: t.done ? 'done' : 'downloading'
    }));
    res.json(status);
});

app.get('/api/files', (req, res) => {
    fs.readdir(DOWNLOAD_DIR, (err, files) => {
        if (err) return res.status(500).json({ error: 'Could not list files' });
        
        const fileInfos = files.map(file => {
            const stats = fs.statSync(path.join(DOWNLOAD_DIR, file));
            return {
                name: file,
                size: (stats.size / 1024 / 1024).toFixed(2) + ' MB',
                mtime: stats.mtime
            };
        }).sort((a, b) => b.mtime - a.mtime);
        
        res.json(fileInfos);
    });
});

app.get('/download/:filename', (req, res) => {
    const filePath = path.join(DOWNLOAD_DIR, req.params.filename);
    if (fs.existsSync(filePath)) {
        res.download(filePath);
    } else {
        res.status(404).send('File not found');
    }
});

app.listen(port, () => {
    console.log(`Torrent Seedbox server running at http://localhost:${port}`);
});
