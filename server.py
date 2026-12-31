import csv
import io
import json
import mimetypes
import os
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import mysql.connector

# === KONFIGURASI ===
HOST = "127.0.0.1"
PORT = 5000
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

DB_CONFIG = {
    "host": "localhost",
    "port": 3306,
    "user": "root",
    "password": "",
    "database": "gudang_sembako",
}

STOK_MENIPIS_BATAS = 10
INT_MAX = 2147483647
BLOCKED_EXTENSIONS = {".py", ".sql"}


def get_db():
    return mysql.connector.connect(**DB_CONFIG)


def status_stok(stok):
    if stok <= 0:
        return "Habis"
    if stok <= STOK_MENIPIS_BATAS:
        return "Menipis"
    return "Aman"


def format_dt(val):
    if isinstance(val, datetime):
        return val.strftime("%Y-%m-%d %H:%M:%S")
    return str(val) if val is not None else ""


def parse_int(value, field_name, min_value=0, max_value=INT_MAX):
    if isinstance(value, (bool, float)) or value is None or value == "":
        raise ValueError(f"{field_name} wajib berupa angka bulat.")
    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            raise ValueError(f"{field_name} wajib berupa angka bulat.")
        try:
            num = int(raw)
        except ValueError:
            raise ValueError(f"{field_name} wajib berupa angka bulat.")
    elif isinstance(value, int):
        num = value
    else:
        raise ValueError(f"{field_name} wajib berupa angka bulat.")
    if num < min_value:
        raise ValueError(f"{field_name} minimal {min_value}.")
    if num > max_value:
        raise ValueError(f"{field_name} maksimal {max_value}.")
    return num


def date_filter_sql(column, rng):
    """Kembalikan potongan WHERE berdasarkan rentang waktu."""
    if rng == "today":
        return f"{column} >= CURDATE()"
    if rng == "7d":
        return f"{column} >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)"
    if rng == "30d":
        return f"{column} >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)"
    return "1=1"


def normalize_range(raw, allow_all=True, default="today"):
    valid = {"today", "7d", "30d"}
    if allow_all:
        valid.add("all")
    return raw if raw in valid else default


def label_periode(rng):
    return {
        "today": "Hari Ini",
        "7d": "7 Hari Terakhir",
        "30d": "30 Hari Terakhir",
        "all": "Semua Data",
    }.get(rng, "Hari Ini")


def serialize_barang(row):
    stok = int(row["stok"])
    harga = int(row["harga"])
    return {
        "id": int(row["id"]),
        "nama_barang": row["nama_barang"],
        "stok": stok,
        "harga": harga,
        "nilai": stok * harga,
        "status": status_stok(stok),
        "updated_at": format_dt(row["updated_at"]),
    }


def serialize_riwayat(row):
    return {
        "id": int(row["id"]),
        "barang_id": int(row["barang_id"]),
        "nama_barang": row["nama_barang"],
        "tipe": row["tipe"],
        "jumlah": int(row["jumlah"]),
        "keterangan": row["keterangan"] or "",
        "tanggal": format_dt(row["tanggal"]),
    }


# === QUERY DATA ===
def query_barang(cur, q="", rng="all"):
    conditions = [date_filter_sql("updated_at", rng)]
    params = []
    if q:
        conditions.append("nama_barang LIKE %s")
        params.append(f"%{q}%")
    where_sql = " AND ".join(conditions)
    cur.execute(
        f"""
        SELECT id, nama_barang, stok, harga, updated_at
        FROM barang
        WHERE {where_sql}
        ORDER BY updated_at DESC, id DESC
        """,
        params,
    )
    return [serialize_barang(r) for r in cur.fetchall()]


def query_riwayat(cur, rng="all", tipe="all", q=""):
    conditions = [date_filter_sql("r.tanggal", rng)]
    params = []
    if tipe in ("masuk", "keluar"):
        conditions.append("r.tipe = %s")
        params.append(tipe)
    if q:
        conditions.append("(b.nama_barang LIKE %s OR r.keterangan LIKE %s)")
        like = f"%{q}%"
        params.extend([like, like])
    where_sql = " AND ".join(conditions)
    cur.execute(
        f"""
        SELECT r.id, r.barang_id, b.nama_barang, r.tipe, r.jumlah, r.keterangan, r.tanggal
        FROM riwayat r
        JOIN barang b ON b.id = r.barang_id
        WHERE {where_sql}
        ORDER BY r.tanggal DESC, r.id DESC
        """,
        params,
    )
    return [serialize_riwayat(r) for r in cur.fetchall()]


def query_dashboard(cur, rng):
    cur.execute("SELECT CURDATE() AS today")
    today = cur.fetchone()["today"]

    # Snapshot stok saat ini
    cur.execute(
        """
        SELECT
            COALESCE(SUM(stok), 0) AS total_stok,
            COALESCE(SUM(stok * harga), 0) AS total_nilai,
            COALESCE(SUM(CASE WHEN stok <= %s THEN 1 ELSE 0 END), 0) AS stok_menipis
        FROM barang
        """,
        (STOK_MENIPIS_BATAS,),
    )
    snap = cur.fetchone()

    # Akumulasi masuk & keluar sesuai periode
    where_tgl = date_filter_sql("tanggal", rng)
    cur.execute(
        f"""
        SELECT
            COALESCE(SUM(CASE WHEN tipe = 'keluar' THEN jumlah ELSE 0 END), 0) AS barang_keluar,
            COALESCE(SUM(CASE WHEN tipe = 'masuk' THEN jumlah ELSE 0 END), 0) AS barang_masuk
        FROM riwayat
        WHERE {where_tgl}
        """
    )
    trx = cur.fetchone()

    # Deret harian untuk grafik
    days_count = {"today": 1, "7d": 7, "30d": 30}[rng]
    cur.execute(
        f"""
        SELECT
            DATE_FORMAT(tanggal, '%Y-%m-%d') AS tgl,
            COALESCE(SUM(CASE WHEN tipe = 'keluar' THEN jumlah ELSE 0 END), 0) AS keluar,
            COALESCE(SUM(CASE WHEN tipe = 'masuk' THEN jumlah ELSE 0 END), 0) AS masuk
        FROM riwayat
        WHERE {where_tgl}
        GROUP BY DATE_FORMAT(tanggal, '%Y-%m-%d')
        ORDER BY tgl ASC
        """
    )
    daily_map = {
        r["tgl"]: (int(r["keluar"]), int(r["masuk"])) for r in cur.fetchall()
    }

    labels, keluar_series, masuk_series = [], [], []
    start_date = today - timedelta(days=days_count - 1)
    for i in range(days_count):
        d = start_date + timedelta(days=i)
        key = d.strftime("%Y-%m-%d")
        k_val, m_val = daily_map.get(key, (0, 0))
        labels.append(d.strftime("%d/%m"))
        keluar_series.append(k_val)
        masuk_series.append(m_val)

    return {
        "range": rng,
        "periode_label": label_periode(rng),
        "summary": {
            "total_stok": int(snap["total_stok"]),
            "barang_keluar": int(trx["barang_keluar"]),
            "barang_masuk": int(trx["barang_masuk"]),
            "stok_menipis": int(snap["stok_menipis"]),
            "total_nilai": int(snap["total_nilai"]),
        },
        "chart": {
            "labels": labels,
            "keluar": keluar_series,
            "masuk": masuk_series,
        },
    }


def build_csv_bytes(scope, stok_rows, riwayat_rows):
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";")

    def write_stok_section():
        writer.writerow([
            "ID", "Nama Barang", "Stok", "Status",
            "Harga (Rp)", "Nilai Stok (Rp)", "Terakhir Diperbarui",
        ])
        for r in stok_rows:
            writer.writerow([
                r["id"], r["nama_barang"], r["stok"], r["status"],
                r["harga"], r["nilai"], r["updated_at"],
            ])

    def write_riwayat_section():
        writer.writerow([
            "ID", "Nama Barang", "Jumlah", "Tipe", "Tanggal", "Keterangan",
        ])
        for r in riwayat_rows:
            writer.writerow([
                r["id"], r["nama_barang"], r["jumlah"],
                r["tipe"].capitalize(), r["tanggal"], r["keterangan"],
            ])

    if scope == "stok":
        write_stok_section()
    elif scope == "riwayat":
        write_riwayat_section()
    else:
        writer.writerow(["", "DATA STOK BARANG"])
        write_stok_section()
        writer.writerow([])
        writer.writerow(["", "RIWAYAT TRANSAKSI"])
        write_riwayat_section()

    return buf.getvalue().encode("utf-8-sig")


# === HTTP HANDLER ===
class GudangHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        print(f"[{self.log_date_time_string()}] {format % args}")

    def send_bytes(self, status, body, content_type, extra_headers=None):
        try:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            if extra_headers:
                for key, val in extra_headers.items():
                    self.send_header(key, val)
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_bytes(status, body, "application/json; charset=utf-8")

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("Header Content-Length tidak valid.")
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        data = json.loads(raw) if raw.strip() else {}
        if not isinstance(data, dict):
            raise ValueError("Format payload JSON harus berupa objek.")
        return data

    def serve_static(self, path):
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        if ".." in rel.split("/"):
            return self.send_json(403, {"error": "Akses ditolak."})

        ext = os.path.splitext(rel)[1].lower()
        if ext in BLOCKED_EXTENSIONS:
            return self.send_json(403, {"error": "Akses ditolak."})

        base_real = os.path.realpath(BASE_DIR)
        full_path = os.path.realpath(os.path.join(base_real, rel))
        try:
            if os.path.commonpath([base_real, full_path]) != base_real:
                return self.send_json(403, {"error": "Akses ditolak."})
        except ValueError:
            return self.send_json(403, {"error": "Akses ditolak."})

        if not os.path.isfile(full_path):
            return self.send_json(404, {"error": "File tidak ditemukan."})

        ctype, _ = mimetypes.guess_type(full_path)
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"

        with open(full_path, "rb") as f:
            self.send_bytes(200, f.read(), ctype)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if not path.startswith("/api/"):
            return self.serve_static(path)

        conn = cur = None
        try:
            conn = get_db()
            cur = conn.cursor(dictionary=True)

            if path == "/api/dashboard":
                rng = normalize_range(qs.get("range", ["today"])[0], allow_all=False, default="today")
                return self.send_json(200, query_dashboard(cur, rng))

            if path == "/api/barang":
                q = qs.get("q", [""])[0].strip()
                return self.send_json(200, {"data": query_barang(cur, q=q, rng="all")})

            if path == "/api/riwayat":
                rng = normalize_range(qs.get("range", ["today"])[0], allow_all=True, default="today")
                tipe = qs.get("tipe", ["all"])[0]
                q = qs.get("q", [""])[0].strip()
                return self.send_json(200, {"data": query_riwayat(cur, rng=rng, tipe=tipe, q=q)})

            if path == "/api/export":
                scope = qs.get("scope", ["dashboard"])[0]
                fmt = qs.get("format", ["csv"])[0].lower()
                rng = qs.get("range", ["today"])[0]

                if scope not in ("dashboard", "stok", "riwayat"):
                    return self.send_json(400, {"error": "Parameter scope tidak valid."})
                if fmt not in ("csv", "json"):
                    return self.send_json(400, {"error": "Format export harus csv atau json."})
                if rng not in ("today", "7d", "30d", "all"):
                    return self.send_json(400, {"error": "Rentang waktu tidak valid."})

                stok_rows = query_barang(cur, rng=rng) if scope in ("stok", "dashboard") else []
                riwayat_rows = query_riwayat(cur, rng=rng) if scope in ("riwayat", "dashboard") else []

                stamp = datetime.now().strftime("%Y%m%d")
                filename = f"gudang-saya-{scope}-{rng}-{stamp}.{fmt}"
                headers = {"Content-Disposition": f'attachment; filename="{filename}"'}

                if fmt == "csv":
                    body = build_csv_bytes(scope, stok_rows, riwayat_rows)
                    return self.send_bytes(200, body, "text/csv; charset=utf-8", headers)

                payload = {
                    "aplikasi": "Gudang Saya",
                    "halaman": scope,
                    "periode": label_periode(rng),
                    "dieksport_pada": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                }
                if scope in ("stok", "dashboard"):
                    payload["stok"] = stok_rows
                if scope in ("riwayat", "dashboard"):
                    payload["riwayat"] = riwayat_rows

                json_text = json.dumps(payload, ensure_ascii=False, indent=4).replace("\n", "\r\n")
                body = json_text.encode("utf-8")
                return self.send_bytes(200, body, "application/json; charset=utf-8", headers)

            return self.send_json(404, {"error": "Endpoint tidak ditemukan."})

        except mysql.connector.Error as err:
            return self.send_json(500, {"error": f"Database error: {err.msg}"})
        finally:
            if cur:
                cur.close()
            if conn:
                conn.close()

    def do_POST(self):
        path = urlparse(self.path).path
        conn = cur = None
        try:
            data = self.read_json()
            conn = get_db()
            cur = conn.cursor(dictionary=True)

            if path == "/api/barang":
                nama = str(data.get("nama_barang", "")).strip()
                if not nama:
                    return self.send_json(400, {"error": "Nama barang wajib diisi."})
                if len(nama) > 100:
                    return self.send_json(400, {"error": "Nama barang maksimal 100 karakter."})
                stok = parse_int(data.get("stok"), "Stok", min_value=0)
                harga = parse_int(data.get("harga"), "Harga", min_value=0)

                cur.execute(
                    "INSERT INTO barang (nama_barang, stok, harga) VALUES (%s, %s, %s)",
                    (nama, stok, harga),
                )
                new_id = cur.lastrowid
                conn.commit()

                cur.execute(
                    "SELECT id, nama_barang, stok, harga, updated_at FROM barang WHERE id = %s",
                    (new_id,),
                )
                return self.send_json(201, {"data": serialize_barang(cur.fetchone())})

            if path == "/api/riwayat":
                barang_id = parse_int(data.get("barang_id"), "Barang", min_value=1)
                tipe = str(data.get("tipe", "")).strip().lower()
                if tipe not in ("masuk", "keluar"):
                    return self.send_json(400, {"error": "Tipe harus masuk atau keluar."})
                jumlah = parse_int(data.get("jumlah"), "Jumlah", min_value=1)
                keterangan = str(data.get("keterangan", "")).strip()[:255]

                conn.start_transaction()
                cur.execute("SELECT id, stok FROM barang WHERE id = %s FOR UPDATE", (barang_id,))
                barang = cur.fetchone()
                if not barang:
                    conn.rollback()
                    return self.send_json(404, {"error": "Barang tidak ditemukan."})

                stok_lama = int(barang["stok"])
                if tipe == "keluar" and jumlah > stok_lama:
                    conn.rollback()
                    return self.send_json(
                        400, {"error": f"Stok tidak mencukupi (tersedia: {stok_lama})."}
                    )

                stok_baru = stok_lama + jumlah if tipe == "masuk" else stok_lama - jumlah
                if stok_baru > INT_MAX:
                    conn.rollback()
                    return self.send_json(
                        400, {"error": f"Total stok melebihi batas maksimal ({INT_MAX})."}
                    )

                cur.execute(
                    "UPDATE barang SET stok = %s, updated_at = NOW() WHERE id = %s",
                    (stok_baru, barang_id),
                )
                cur.execute(
                    """
                    INSERT INTO riwayat (barang_id, tipe, jumlah, keterangan, tanggal)
                    VALUES (%s, %s, %s, %s, NOW())
                    """,
                    (barang_id, tipe, jumlah, keterangan),
                )
                new_id = cur.lastrowid
                conn.commit()

                cur.execute(
                    """
                    SELECT r.id, r.barang_id, b.nama_barang, r.tipe, r.jumlah, r.keterangan, r.tanggal
                    FROM riwayat r JOIN barang b ON b.id = r.barang_id
                    WHERE r.id = %s
                    """,
                    (new_id,),
                )
                return self.send_json(201, {"data": serialize_riwayat(cur.fetchone())})

            return self.send_json(404, {"error": "Endpoint tidak ditemukan."})

        except (json.JSONDecodeError, ValueError) as err:
            return self.send_json(400, {"error": str(err)})
        except mysql.connector.Error as err:
            if conn:
                try:
                    conn.rollback()
                except mysql.connector.Error:
                    pass
            return self.send_json(500, {"error": f"Database error: {err.msg}"})
        finally:
            if cur:
                cur.close()
            if conn:
                conn.close()

    def do_PUT(self):
        path = urlparse(self.path).path
        parts = [p for p in path.split("/") if p]
        if len(parts) != 3 or parts[0] != "api" or parts[1] != "barang":
            return self.send_json(404, {"error": "Endpoint tidak ditemukan."})

        conn = cur = None
        try:
            barang_id = parse_int(parts[2], "ID barang", min_value=1)
            data = self.read_json()

            nama = str(data.get("nama_barang", "")).strip()
            if not nama:
                return self.send_json(400, {"error": "Nama barang wajib diisi."})
            if len(nama) > 100:
                return self.send_json(400, {"error": "Nama barang maksimal 100 karakter."})
            stok = parse_int(data.get("stok"), "Stok", min_value=0)
            harga = parse_int(data.get("harga"), "Harga", min_value=0)

            conn = get_db()
            cur = conn.cursor(dictionary=True)
            cur.execute("SELECT id FROM barang WHERE id = %s", (barang_id,))
            if not cur.fetchone():
                return self.send_json(404, {"error": "Barang tidak ditemukan."})

            cur.execute(
                """
                UPDATE barang
                SET nama_barang = %s, stok = %s, harga = %s, updated_at = NOW()
                WHERE id = %s
                """,
                (nama, stok, harga, barang_id),
            )
            conn.commit()

            cur.execute(
                "SELECT id, nama_barang, stok, harga, updated_at FROM barang WHERE id = %s",
                (barang_id,),
            )
            return self.send_json(200, {"data": serialize_barang(cur.fetchone())})

        except (json.JSONDecodeError, ValueError) as err:
            return self.send_json(400, {"error": str(err)})
        except mysql.connector.Error as err:
            if conn:
                try:
                    conn.rollback()
                except mysql.connector.Error:
                    pass
            return self.send_json(500, {"error": f"Database error: {err.msg}"})
        finally:
            if cur:
                cur.close()
            if conn:
                conn.close()

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)
        parts = [p for p in path.split("/") if p]
        if len(parts) != 3 or parts[0] != "api" or parts[1] not in ("barang", "riwayat"):
            return self.send_json(404, {"error": "Endpoint tidak ditemukan."})

        conn = cur = None
        try:
            item_id = parse_int(parts[2], "ID", min_value=1)
            restore_stock = True
            if parts[1] == "riwayat":
                restore_raw = qs.get("restore", ["1"])[0].strip()
                if restore_raw not in ("0", "1"):
                    return self.send_json(400, {"error": "Parameter restore harus 0 atau 1."})
                restore_stock = restore_raw == "1"

            conn = get_db()
            cur = conn.cursor(dictionary=True)

            if parts[1] == "barang":
                conn.start_transaction()
                cur.execute("SELECT id FROM barang WHERE id = %s FOR UPDATE", (item_id,))
                if not cur.fetchone():
                    conn.rollback()
                    return self.send_json(404, {"error": "Barang tidak ditemukan."})

                # Hapus riwayat terkait terlebih dahulu agar aman meski tanpa ON DELETE CASCADE
                cur.execute("DELETE FROM riwayat WHERE barang_id = %s", (item_id,))
                cur.execute("DELETE FROM barang WHERE id = %s", (item_id,))
                conn.commit()
                return self.send_json(200, {"ok": True})

            conn.start_transaction()
            cur.execute(
                "SELECT id, barang_id, tipe, jumlah FROM riwayat WHERE id = %s FOR UPDATE",
                (item_id,),
            )
            trx = cur.fetchone()
            if not trx:
                conn.rollback()
                return self.send_json(404, {"error": "Riwayat tidak ditemukan."})

            if restore_stock:
                cur.execute("SELECT stok FROM barang WHERE id = %s FOR UPDATE", (trx["barang_id"],))
                barang = cur.fetchone()
                if barang:
                    stok_lama = int(barang["stok"])
                    jumlah = int(trx["jumlah"])
                    if trx["tipe"] == "masuk":
                        if stok_lama < jumlah:
                            conn.rollback()
                            return self.send_json(
                                400,
                                {
                                    "error": "Transaksi masuk tidak bisa dibatalkan karena stok saat ini lebih kecil dari jumlah masuk."
                                },
                            )
                        stok_baru = stok_lama - jumlah
                    else:
                        stok_baru = stok_lama + jumlah
                        if stok_baru > INT_MAX:
                            conn.rollback()
                            return self.send_json(
                                400,
                                {
                                    "error": f"Stok hasil pengembalian melebihi batas maksimal ({INT_MAX})."
                                },
                            )
                    cur.execute(
                        "UPDATE barang SET stok = %s, updated_at = NOW() WHERE id = %s",
                        (stok_baru, trx["barang_id"]),
                    )

            cur.execute("DELETE FROM riwayat WHERE id = %s", (item_id,))
            conn.commit()
            return self.send_json(200, {"ok": True, "restored": restore_stock})

        except ValueError as err:
            return self.send_json(400, {"error": str(err)})
        except mysql.connector.Error as err:
            if conn:
                try:
                    conn.rollback()
                except mysql.connector.Error:
                    pass
            return self.send_json(500, {"error": f"Database error: {err.msg}"})
        finally:
            if cur:
                cur.close()
            if conn:
                conn.close()


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), GudangHandler)
    print(f"Gudang Saya berjalan di http://{HOST}:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer dihentikan.")
        server.server_close()
