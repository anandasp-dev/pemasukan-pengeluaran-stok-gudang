-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Waktu pembuatan: 24 Des 2026 pada 12.16
-- Versi server: 8.0.30
-- Versi PHP: 8.1.10

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Basis data: `gudang_sembako`
--

-- --------------------------------------------------------

--
-- Struktur dari tabel `barang`
--

CREATE TABLE `barang` (
  `id` int NOT NULL,
  `nama_barang` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `stok` int NOT NULL DEFAULT '0',
  `harga` int NOT NULL DEFAULT '0',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `barang`
--

INSERT INTO `barang` (`id`, `nama_barang`, `stok`, `harga`, `updated_at`) VALUES
(1, 'Beras Ramos 5 kg (sak)', 42, 72000, '2026-12-23 04:30:34'),
(2, 'Beras Pandan Wangi 5 kg (sak)', 8, 86000, '2026-12-20 13:30:00'),
(3, 'Minyak Goreng 1 L (pouch)', 65, 17500, '2026-12-23 00:26:26'),
(4, 'Minyak Goreng 2 L (pouch)', 9, 34000, '2026-12-21 15:05:00'),
(5, 'Gula Pasir 1 kg', 54, 17000, '2026-12-23 00:26:16'),
(6, 'Tepung Terigu 1 kg', 38, 13000, '2026-12-19 14:45:00'),
(7, 'Telur Ayam Negeri (kg)', 6, 29000, '2026-11-19 10:30:00'),
(8, 'Mie Instan Goreng (dus)', 24, 112000, '2026-12-22 14:20:00'),
(9, 'Mie Instan Kuah (dus)', 18, 108000, '2026-12-09 11:25:00'),
(10, 'Kecap Manis 550 ml (botol)', 30, 22000, '2026-12-13 15:15:00'),
(11, 'Garam Dapur 500 gr (bks)', 7, 5500, '2026-11-15 09:40:00'),
(12, 'Susu Kental Manis (kaleng)', 44, 12500, '2026-12-03 10:15:00');

-- --------------------------------------------------------

--
-- Struktur dari tabel `riwayat`
--

CREATE TABLE `riwayat` (
  `id` int NOT NULL,
  `barang_id` int NOT NULL,
  `tipe` enum('masuk','keluar') COLLATE utf8mb4_unicode_ci NOT NULL,
  `jumlah` int NOT NULL,
  `keterangan` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `tanggal` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `riwayat`
--

INSERT INTO `riwayat` (`id`, `barang_id`, `tipe`, `jumlah`, `keterangan`, `tanggal`) VALUES
(1, 1, 'keluar', 6, 'Pengambilan toko langganan', '2026-12-23 00:26:36'),
(2, 3, 'keluar', 12, 'Pesanan warung Bu Rini', '2026-12-23 00:26:26'),
(3, 5, 'masuk', 20, 'Restock supplier utama', '2026-12-23 00:26:16'),
(4, 8, 'keluar', 4, 'Pesanan grosir', '2026-12-22 14:20:00'),
(5, 1, 'masuk', 25, 'Pengiriman penggilingan', '2026-12-22 10:10:00'),
(6, 4, 'keluar', 7, 'Pengambilan toko berkah', '2026-12-21 15:05:00'),
(7, 3, 'masuk', 30, 'Restock minyak goreng', '2026-12-21 09:30:00'),
(8, 2, 'keluar', 5, 'Penjualan paket sembako', '2026-12-20 13:30:00'),
(9, 5, 'keluar', 9, 'Pesanan toko sari', '2026-12-20 11:50:00'),
(10, 4, 'masuk', 15, 'Restock minyak 2 L', '2026-12-20 08:45:00'),
(11, 6, 'keluar', 10, 'Pesanan usaha kue', '2026-12-19 14:45:00'),
(12, 1, 'keluar', 8, 'Pesanan warung makan', '2026-12-19 12:00:00'),
(13, 2, 'masuk', 12, 'Restock beras pandan', '2026-12-19 09:15:00'),
(14, 6, 'masuk', 15, 'Restock tepung terigu', '2026-12-18 10:20:00'),
(15, 8, 'keluar', 3, 'Pengambilan harian', '2026-12-18 15:40:00'),
(16, 8, 'masuk', 15, 'Restock mie goreng', '2026-12-17 09:30:00'),
(17, 3, 'keluar', 10, 'Pesanan akhir pekan', '2026-12-17 12:15:00'),
(18, 10, 'keluar', 6, 'Pengambilan warung makan', '2026-12-13 15:15:00'),
(19, 9, 'masuk', 12, 'Restock mie kuah', '2026-12-09 11:25:00'),
(20, 9, 'keluar', 6, 'Pengambilan warung', '2026-12-05 13:40:00'),
(21, 12, 'masuk', 24, 'Restock distributor', '2026-12-03 10:15:00'),
(22, 10, 'masuk', 20, 'Restock kecap manis', '2026-12-02 09:10:00'),
(23, 12, 'keluar', 10, 'Pesanan toko makmur', '2026-11-28 14:10:00'),
(24, 7, 'keluar', 8, 'Pengambilan harian', '2026-11-19 10:30:00'),
(25, 11, 'keluar', 5, 'Pengambilan toko kecil', '2026-11-15 09:40:00'),
(26, 7, 'masuk', 25, 'Restock telur peternak', '2026-11-11 08:30:00'),
(27, 11, 'masuk', 18, 'Restock garam dapur', '2026-11-08 08:45:00');

--
-- Indeks untuk tabel yang dibuang
--

--
-- Indeks untuk tabel `barang`
--
ALTER TABLE `barang`
  ADD PRIMARY KEY (`id`);

--
-- Indeks untuk tabel `riwayat`
--
ALTER TABLE `riwayat`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_riwayat_barang` (`barang_id`);

--
-- AUTO_INCREMENT untuk tabel yang dibuang
--

--
-- AUTO_INCREMENT untuk tabel `barang`
--
ALTER TABLE `barang`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=16;

--
-- AUTO_INCREMENT untuk tabel `riwayat`
--
ALTER TABLE `riwayat`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=32;

--
-- Ketidakleluasaan untuk tabel pelimpahan (Dumped Tables)
--

--
-- Ketidakleluasaan untuk tabel `riwayat`
--
ALTER TABLE `riwayat`
  ADD CONSTRAINT `fk_riwayat_barang` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
