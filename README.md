# YouTube Downloader

Aplikasi web **YouTube Downloader** berbasis Python (Flask) dengan tampilan **Light Aura** dan **ZaeCore Engine v2.4**. Mendukung unduhan video YouTube, YouTube Shorts, pilihan resolusi lengkap, ekstraksi audio, dan pengunduh thumbnail HD.

## Fitur Utama
- **Pilihan Resolusi Lengkap:** Mendukung **360p, 480p, 720p HD, hingga 1080p+ Full HD** dengan filter kategori (`All`, `Video`, `Audio`).
- **YouTube Shorts & Video Player:** Pratinjau otomatis menyesuaikan rasio **16:9** untuk video reguler dan **9:15** untuk Shorts.
- **Audio & HD Thumbnail:** Ekstrak stream audio (`M4A` / `WEBM`) serta unduh thumbnail resolusi tinggi (`maxresdefault.jpg`) dalam satu klik.
- **Auto-Merge Lokal via FFmpeg:** Saat dijalankan di komputer lokal yang terpasang `ffmpeg`, video resolusi tinggi (1080p/2K/4K) otomatis digabung dengan audio menjadi satu file MP4 utuh.

## Struktur File
```text
YouTube-Downloader/
├── index.html                # Halaman utama (UI Light Aura & logo 3D)
├── server.py                 # Backend Flask, resolver yt-dlp/Piped & local merge
├── youtube-downloader.js     # Logika frontend, filter resolusi & progress bar
├── theme-ui.js               # Panel info engine, log aktivitas & notifikasi
├── requirements.txt          # Dependensi Python
└── vercel.json               # Konfigurasi routing deployment Vercel
```

## Cara Menjalankan di Lokal (Laptop / PC)
1. **Pastikan Python 3.9+ terpasang** (opsional: pasang `ffmpeg` agar resolusi 1080p+ otomatis tergabung dengan audio).
2. **Clone atau ekstrak project ini**, lalu buka foldernya:
   ```bash
   git clone [https://github.com/irsyazaelani/YouTube-Downloader.git](https://github.com/irsyazaelani/YouTube-Downloader.git)
   cd YouTube-Downloader
   ```
3. **Install dependensi Python:**
   ```bash
   pip install -r requirements.txt
   ```
4. **Jalankan server lokal:**
   ```bash
   python server.py
   ```
5. **Buka di browser:** Kunjungi `http://127.0.0.1:5000`.

## Cara Deploy ke Vercel (Termasuk Setup Cookies Anti-Blokir)
1. **Upload seluruh file** ke folder paling luar (*root*) repository GitHub kamu.
2. Buka [vercel.com](https://vercel.com) → **Add New...** → **Project** → pilih repository **YouTube-Downloader** → klik **Deploy**.
3. **Agar tidak terkena pesan *"Sign in to confirm you're not a bot"* di server Vercel:**
   - Pasang ekstensi browser **Get cookies.txt LOCALLY**, buka `youtube.com` menggunakan akun Google cadangan di mode *Incognito*, lalu ekspor file `youtube.com_cookies.txt`.
   - Ubah isi file cookies menjadi Base64 lewat terminal:
     ```bash
     python -c "import base64; print(base64.b64encode(open('youtube.com_cookies.txt','rb').read()).decode())"
     ```
   - Masuk ke dashboard proyek di **Vercel → Settings → Environment Variables**, tambahkan:
     - **Key:** `YOUTUBE_COOKIES_B64`
     - **Value:** *(tempel hasil string Base64 tadi)*
   - Klik **Save**, lalu buka tab **Deployments** → klik titik tiga (`...`) → **Redeploy**.

## Cara Menggunakan
1. Salin URL video (`youtube.com/watch?v=...`, `youtu.be/...`, atau `youtube.com/shorts/...`).
2. Tempel link di kolom input bagian bawah dan tekan **Enter**.
3. Gunakan tab **All / Video / Audio** untuk memilih resolusi yang diinginkan, lalu klik **Download Selected**.
