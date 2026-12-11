# ZaeLabs — YouTube Downloader

YouTube Video, Shorts, Audio, & HD Thumbnail Downloader dengan UI **Light Aura** dan **ZaeCore Engine v2.4**.

## Fitur
- Pilihan resolusi lengkap: **1080p Full HD, 720p HD, 480p, 360p**, serta **Audio (M4A/WEBM)** dengan tab filter (`All` / `Video` / `Audio`).
- Pratinjau video YouTube langsung (otomatis menyesuaikan rasio 16:9 untuk video biasa dan 9:15 untuk Shorts).
- Tombol **Save Thumbnail** HD sekali klik & **Saved Downloads Library** di ikon folder.

## Deploy ke Vercel
1. Upload seluruh file ini ke repository GitHub baru.
2. Buka [vercel.com](https://vercel.com) -> **Add New...** -> **Project** -> pilih repo -> **Deploy**.

## Jalankan di Lokal (Support Auto-Merge 1080p/4K via FFmpeg)
```bash
pip install -r requirements.txt
python server.py
```
Buka `http://127.0.0.1:5000`.
