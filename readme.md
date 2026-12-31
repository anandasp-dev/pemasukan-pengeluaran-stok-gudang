# Gudang Saya

Aplikasi web sederhana untuk mengelola stok barang sembako, mencatat transaksi barang masuk dan keluar, memantau pergerakan stok melalui grafik, serta mengekspor laporan dalam format CSV dan JSON.

## Fitur

### Dashboard

* Menampilkan 4 ringkasan utama yaitu Total Unit Stok, Barang Keluar, Stok Menipis, dan Total Nilai Stok
* Menyediakan filter rentang waktu Hari Ini, 7 Hari, dan 30 Hari
* Menampilkan grafik batang untuk Barang Keluar dan grafik garis untuk Barang Masuk
* Mendukung ekspor gabungan data stok dan riwayat langsung dari halaman Dashboard

### Stok Barang

* Menambah, mengubah, dan menghapus data barang
* Pencarian barang berdasarkan nama
* Perhitungan nilai stok dan penentuan status otomatis (Aman, Menipis, Habis)
* Pembagian halaman tabel sebanyak 8 data per halaman
* Ekspor data stok barang ke format CSV atau JSON

### Riwayat Transaksi

* Mencatat transaksi barang masuk dan barang keluar yang langsung memperbarui jumlah stok
* Pencarian berdasarkan nama barang atau keterangan transaksi
* Filter rentang waktu (Hari Ini, 7 Hari, 30 Hari, Semua) dan jenis transaksi (Masuk, Keluar)
* Opsi Batalkan pada riwayat untuk menghapus transaksi sekaligus mengembalikan jumlah stok
* Opsi Hapus pada riwayat untuk menghapus catatan transaksi tanpa mengubah jumlah stok
* Pembagian halaman tabel sebanyak 8 data per halaman

### Antarmuka dan Ekspor

* Ekspor CSV menggunakan pemisah titik koma dengan pengodean UTF-8 agar rapi saat dibuka di Excel
* Menggunakan dialog konfirmasi bawaan browser dan notifikasi sementara setelah aksi selesai
* Tampilan responsif untuk layar desktop maupun perangkat seluler

## Struktur File

* gudang/server.py : Server HTTP Python, penyedia REST API, validasi data, koneksi database, dan ekspor file
* gudang/gudang_sembako.sql : Struktur tabel dan data awal database MySQL
* gudang/index.html : Struktur halaman utama untuk Dashboard, Stok Barang, dan Riwayat
* gudang/app.js : Logika antarmuka, komunikasi API dengan Fetch, grafik, pencarian, dan pagination
* gudang/style.css : Pengaturan tata letak, warna, ikon, dan tampilan responsif

## Teknologi dan Konsep yang Digunakan

* Backend: Python 3 dengan pustaka standar (http.server, json, csv, urllib.parse, datetime) dan mysql-connector-python
* Database: MySQL dengan relasi tabel dan transaksi database (ON DELETE CASCADE)
* Frontend: HTML5, CSS3, dan JavaScript murni
* Pustaka Eksternal: Chart.js dan Google Fonts Inter melalui CDN
* Konsep: REST API (GET, POST, PUT, DELETE), validasi input sisi server dan klien, debounce pada pencarian, pagination tabel, serta ekspor data dinamis

## Struktur Database

Nama database: gudang_sembako

1. Tabel barang

* id (integer, primary key, auto increment)
* nama_barang (varchar 100)
* stok (integer)
* harga (integer)
* updated_at (datetime)

2. Tabel riwayat

* id (integer, primary key, auto increment)
* barang_id (integer, foreign key ke tabel barang)
* tipe (enum masuk atau keluar)
* jumlah (integer)
* keterangan (varchar 255, opsional)
* tanggal (datetime)

## Cara Menjalankan

1. Pastikan Python 3 dan MySQL server (misalnya XAMPP atau Laragon) sudah terpasang dan berjalan pada localhost port 3306.
2. Buat database baru bernama gudang_sembako melalui phpMyAdmin atau klien MySQL.
3. Impor file gudang/gudang_sembako.sql ke dalam database gudang_sembako.
4. Pasang dependensi Python yang diperlukan melalui terminal:

```
pip install mysql-connector-python
```

5. Periksa bagian DB_CONFIG pada file gudang/server.py jika username atau password MySQL Anda berbeda (bawaan menggunakan user root tanpa password).
6. Masuk ke folder gudang lalu jalankan server:

```
cd gudang
python server.py
```

7. Buka browser dan akses alamat berikut:

```
http://127.0.0.1:5000
```

8. Untuk menghentikan server, tekan Ctrl ditambah C pada terminal.

## Versi

Version 1.0

## Penulis

Nama Anda