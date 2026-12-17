const express = require('express');
const session = require('express-session');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const path = require('path');
require('dotenv').config();

const pool = require('./db');
const KelolaMasterBahanController = require('./controllers/KelolaMasterBahanController');
const KelolaMasterResepController = require('./controllers/KelolaMasterResepController');
const KelolaEstimasiHargaController = require('./controllers/KelolaEstimasiHargaController');
const CatatanMasakController = require('./controllers/CatatanMasakController');
const DaftarBelanjaController = require('./controllers/DaftarBelanjaController');
const BeritaTrendingController = require('./controllers/BeritaTrendingController');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: process.env.SESSION_SECRET || 'olahin-node-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

// Serve static HTML files from public/
app.use(express.static(path.join(__dirname, 'public')));

// Halaman user dan admin dipisah ke folder masing-masing
const legacyPages = {
    '/index.html': '/user/index.html',
    '/login.html': '/user/login.html',
    '/register.html': '/user/register.html',
    '/anggaran.html': '/user/anggaran.html',
    '/resep.html': '/user/resep.html',
    '/stok.html': '/user/stok.html',
    '/admin.html': '/admin/admin.html',
    '/admin-bahan.html': '/admin/admin-bahan.html',
    '/admin-harga.html': '/admin/admin-harga.html',
    '/admin-resep.html': '/admin/admin-resep.html'
};

app.get('/', (req, res) => res.redirect('/user/'));
app.get(['/admin', '/admin/'], (req, res) => res.redirect('/admin/admin.html'));

for (const [oldPath, newPath] of Object.entries(legacyPages)) {
    app.get(oldPath, (req, res) => res.redirect(301, newPath));
}

// Helper to get active user ID (from session, request, or default user 1)
function getUserId(req) {
    return req.session?.userId || Number(req.body?.id_user || req.query?.id_user) || 1;
}

function getCurrentMonth() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

// ==========================================
// 1. AUTHENTICATION ROUTES
// ==========================================
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        if (!username || !email || !password) {
            return res.status(422).json({ status: 'error', message: 'Username, email, dan password wajib diisi.' });
        }

        const [existing] = await pool.query('SELECT id_user FROM users WHERE username = ? OR email = ?', [username, email]);
        if (existing.length > 0) {
            return res.status(409).json({ status: 'error', message: 'Username atau email sudah terdaftar.' });
        }

        const hashed = await bcrypt.hash(password, 10);
        const [result] = await pool.query(
            'INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)',
            [username, email, hashed, 'user']
        );

        req.session.userId = result.insertId;
        req.session.username = username;

        res.status(201).json({
            status: 'success',
            message: 'Registrasi berhasil!',
            user: { id_user: result.insertId, username, email, role: 'user' }
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(422).json({ status: 'error', message: 'Email dan password wajib diisi.' });
        }

        const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
        if (rows.length === 0) {
            return res.status(401).json({ status: 'error', message: 'Email atau password salah.' });
        }

        const user = rows[0];
        // Handle Laravel $2y$ prefix compatibility with bcryptjs
        const hash = user.password.replace(/^\$2y\$/, '$2a$');
        const match = await bcrypt.compare(password, hash);
        if (!match) {
            return res.status(401).json({ status: 'error', message: 'Email atau password salah.' });
        }

        req.session.userId = user.id_user;
        req.session.username = user.username;

        res.json({
            status: 'success',
            message: 'Login berhasil!',
            user: {
                id_user: user.id_user,
                username: user.username,
                email: user.email,
                role: user.role
            }
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/auth/logout', (req, res) => {
    req.session.destroy(() => {
        res.json({ status: 'success', message: 'Logout berhasil.' });
    });
});

app.get('/api/auth/me', async (req, res) => {
    const userId = req.session?.userId;
    if (!userId) {
        return res.json({ loggedIn: false, user: { id_user: 1, username: 'Farrel (Demo)' } });
    }
    const [rows] = await pool.query('SELECT id_user, username, email, role, foto_profil FROM users WHERE id_user = ?', [userId]);
    if (rows.length === 0) {
        return res.json({ loggedIn: false, user: null });
    }
    res.json({ loggedIn: true, user: rows[0] });
});

// ==========================================
// 2. DASHBOARD ROUTE
// ==========================================
app.get('/api/dashboard', async (req, res) => {
    try {
        const userId = getUserId(req);
        const bulanTahun = req.query.bulan_tahun || getCurrentMonth();

        // Ensure anggaran exists for user & month
        let [anggaranRows] = await pool.query(
            'SELECT * FROM anggaran_user WHERE id_user = ? AND bulan_tahun = ? LIMIT 1',
            [userId, bulanTahun]
        );
        if (anggaranRows.length === 0) {
            const [ins] = await pool.query(
                'INSERT INTO anggaran_user (id_user, target_bulanan, total_pengeluaran_aktual, minggu_ke, bulan_tahun, kategori_terbanyak) VALUES (?, ?, ?, ?, ?, ?)',
                [userId, 1000000, 0, 1, bulanTahun, 'Grocery']
            );
            [anggaranRows] = await pool.query('SELECT * FROM anggaran_user WHERE id_anggaran = ?', [ins.insertId]);
        }
        const anggaran = anggaranRows[0];

        const [sumRows] = await pool.query(
            'SELECT COALESCE(SUM(harga), 0) AS total FROM weekly_grocery WHERE id_user = ? AND bulan_tahun = ?',
            [userId, bulanTahun]
        );
        const totalPengeluaran = Number(sumRows[0].total || 0);

        if (Number(anggaran.total_pengeluaran_aktual) !== totalPengeluaran) {
            await pool.query('UPDATE anggaran_user SET total_pengeluaran_aktual = ? WHERE id_anggaran = ?', [totalPengeluaran, anggaran.id_anggaran]);
            anggaran.total_pengeluaran_aktual = totalPengeluaran;
        }

        const sisaAnggaran = Math.max(0, Number(anggaran.target_bulanan) - totalPengeluaran);
        const persenTerpakai = Number(anggaran.target_bulanan) > 0
            ? Math.min(100, Math.round((totalPengeluaran / Number(anggaran.target_bulanan)) * 100))
            : 0;

        // Top 3 categories from weekly_grocery
        const [riwayatKategori] = await pool.query(
            'SELECT kategori, COUNT(*) AS total FROM weekly_grocery WHERE id_user = ? GROUP BY kategori ORDER BY total DESC LIMIT 3',
            [userId]
        );

        // Trending recipes
        let [resepTrending] = await pool.query('SELECT * FROM master_resep LIMIT 3');
        if (resepTrending.length === 0) {
            resepTrending = [
                {
                    id_resep: null,
                    judul_resep: 'Mie Goreng',
                    gambar_url: 'https://images.unsplash.com/photo-1612927601601-6638404737ce?auto=format&fit=crop&w=600&q=80',
                    instruksi_masak: 'Mie lembut dengan sayuran yang melimpah.',
                    waktu_memasak: 15,
                    kesulitan: 'Mudah',
                    porsi: 2,
                    rating: 4.8,
                    tag: 'Karbohidrat'
                },
                {
                    id_resep: null,
                    judul_resep: 'Ayam Geprek',
                    gambar_url: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=600&q=80',
                    instruksi_masak: 'Ayam yang dipukul gurih berpadu sambal bawang pedas.',
                    waktu_memasak: 30,
                    kesulitan: 'Mudah',
                    porsi: 2,
                    rating: 4.9,
                    tag: 'Karbohidrat'
                },
                {
                    id_resep: null,
                    judul_resep: 'Pancake Raspberry',
                    gambar_url: 'https://images.unsplash.com/photo-1528207776546-365bb710ee93?auto=format&fit=crop&w=600&q=80',
                    instruksi_masak: 'Pancake dengan raspberry yang cream dipadu dengan madu yang manis.',
                    waktu_memasak: 15,
                    kesulitan: 'Mudah',
                    porsi: 1,
                    rating: 4.6,
                    tag: 'Dessert'
                }
            ];
        }

        // Trending news
        let [beritaTerkini] = await pool.query('SELECT * FROM berita_trending ORDER BY id_berita DESC LIMIT 3');
        if (beritaTerkini.length === 0) {
            beritaTerkini = [
                {
                    judul: 'Fluktuatif, Harga Cabai Rawit dari 65 Ribu ke 75 Ribu, Kini Turun 70 rb - Gema Surya FM',
                    gambar_url: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=600&q=80',
                    link_tujuan: '#'
                },
                {
                    judul: 'Permintaan melonjak menjadi penyebab bawang merah naik harga!',
                    gambar_url: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=600&q=80',
                    link_tujuan: '#'
                },
                {
                    judul: 'Harga beras naik terus, pakar ekonomi beri komentar ini',
                    gambar_url: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=600&q=80',
                    link_tujuan: '#'
                }
            ];
        }

        res.json({
            status: 'success',
            anggaran,
            sisa_anggaran: sisaAnggaran,
            persen_terpakai: persenTerpakai,
            riwayat_kategori: riwayatKategori,
            resep_trending: resepTrending,
            berita_terkini: beritaTerkini
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

// ==========================================
// 3. ANGGARAN & WEEKLY GROCERY ROUTES
// ==========================================
app.get('/api/anggaran', async (req, res) => {
    try {
        const userId = getUserId(req);
        const bulanTahun = req.query.bulan_tahun || getCurrentMonth();
        const mingguKe = Number(req.query.minggu_ke || 1);

        let [anggaranRows] = await pool.query(
            'SELECT * FROM anggaran_user WHERE id_user = ? AND bulan_tahun = ? LIMIT 1',
            [userId, bulanTahun]
        );
        if (anggaranRows.length === 0) {
            const [ins] = await pool.query(
                'INSERT INTO anggaran_user (id_user, target_bulanan, total_pengeluaran_aktual, minggu_ke, bulan_tahun, kategori_terbanyak) VALUES (?, ?, ?, ?, ?, ?)',
                [userId, 1000000, 0, mingguKe, bulanTahun, 'Grocery']
            );
            [anggaranRows] = await pool.query('SELECT * FROM anggaran_user WHERE id_anggaran = ?', [ins.insertId]);
        }
        const anggaran = anggaranRows[0];

        const [sumRows] = await pool.query(
            'SELECT COALESCE(SUM(harga), 0) AS total FROM weekly_grocery WHERE id_user = ? AND bulan_tahun = ?',
            [userId, bulanTahun]
        );
        const totalPengeluaran = Number(sumRows[0].total || 0);

        if (Number(anggaran.total_pengeluaran_aktual) !== totalPengeluaran) {
            await pool.query('UPDATE anggaran_user SET total_pengeluaran_aktual = ? WHERE id_anggaran = ?', [totalPengeluaran, anggaran.id_anggaran]);
            anggaran.total_pengeluaran_aktual = totalPengeluaran;
        }

        // Chart per week (1..4)
        const chartMingguan = { 1: 0, 2: 0, 3: 0, 4: 0 };
        const [weekSums] = await pool.query(
            'SELECT minggu_ke, COALESCE(SUM(harga), 0) AS total FROM weekly_grocery WHERE id_user = ? AND bulan_tahun = ? AND minggu_ke BETWEEN 1 AND 4 GROUP BY minggu_ke',
            [userId, bulanTahun]
        );
        for (const row of weekSums) {
            chartMingguan[row.minggu_ke] = Number(row.total);
        }

        // Groceries for selected week
        const [groceries] = await pool.query(
            'SELECT * FROM weekly_grocery WHERE id_user = ? AND bulan_tahun = ? AND minggu_ke = ? ORDER BY id_grocery DESC',
            [userId, bulanTahun, mingguKe]
        );

        const sisaAnggaran = Math.max(0, Number(anggaran.target_bulanan) - totalPengeluaran);
        const persenTerpakai = Number(anggaran.target_bulanan) > 0
            ? Math.min(100, Math.round((totalPengeluaran / Number(anggaran.target_bulanan)) * 100))
            : 0;

        res.json({
            status: 'success',
            bulan_tahun: bulanTahun,
            minggu_ke: mingguKe,
            anggaran,
            sisa_anggaran: sisaAnggaran,
            persen_terpakai: persenTerpakai,
            chart_mingguan: chartMingguan,
            groceries
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/anggaran/target', async (req, res) => {
    try {
        const userId = getUserId(req);
        const { target_bulanan, bulan_tahun } = req.body;
        if (target_bulanan === undefined || !bulan_tahun) {
            return res.status(422).json({ status: 'error', message: 'target_bulanan dan bulan_tahun wajib diisi.' });
        }

        const [existing] = await pool.query(
            'SELECT id_anggaran FROM anggaran_user WHERE id_user = ? AND bulan_tahun = ?',
            [userId, bulan_tahun]
        );

        if (existing.length > 0) {
            await pool.query('UPDATE anggaran_user SET target_bulanan = ? WHERE id_anggaran = ?', [Number(target_bulanan), existing[0].id_anggaran]);
        } else {
            await pool.query(
                'INSERT INTO anggaran_user (id_user, target_bulanan, total_pengeluaran_aktual, minggu_ke, bulan_tahun) VALUES (?, ?, 0, 1, ?)',
                [userId, Number(target_bulanan), bulan_tahun]
            );
        }

        const [updated] = await pool.query('SELECT * FROM anggaran_user WHERE id_user = ? AND bulan_tahun = ?', [userId, bulan_tahun]);
        res.json({ status: 'success', message: 'Target anggaran berhasil diperbarui.', data: updated[0] });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/grocery', async (req, res) => {
    try {
        const userId = getUserId(req);
        const { nama_barang, jumlah, satuan, kuantitas, harga, kategori, hari, minggu_ke, bulan_tahun } = req.body;

        if (!nama_barang || harga === undefined || !hari || !minggu_ke || !bulan_tahun) {
            return res.status(422).json({ status: 'error', message: 'Data belanjaan tidak lengkap.' });
        }

        const finalKuantitas = kuantitas || `${jumlah || 1} ${satuan || 'kg'}`;

        const [result] = await pool.query(
            'INSERT INTO weekly_grocery (id_user, nama_barang, kuantitas, harga, kategori, hari, minggu_ke, bulan_tahun) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [userId, nama_barang, finalKuantitas, Number(harga), kategori || 'Grocery', hari, Number(minggu_ke), bulan_tahun]
        );

        const [rows] = await pool.query('SELECT * FROM weekly_grocery WHERE id_grocery = ?', [result.insertId]);
        res.status(201).json({ status: 'success', message: 'Bahan belanjaan berhasil ditambahkan!', data: rows[0] });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.put('/api/grocery/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const [existing] = await pool.query('SELECT * FROM weekly_grocery WHERE id_grocery = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Data belanjaan tidak ditemukan.' });
        }

        const cur = existing[0];
        const { nama_barang, jumlah, satuan, kuantitas, harga, kategori, hari } = req.body;
        const finalKuantitas = kuantitas || (jumlah && satuan ? `${jumlah} ${satuan}` : cur.kuantitas);

        await pool.query(
            'UPDATE weekly_grocery SET nama_barang = ?, kuantitas = ?, harga = ?, kategori = ?, hari = ? WHERE id_grocery = ?',
            [
                nama_barang ?? cur.nama_barang,
                finalKuantitas,
                harga !== undefined ? Number(harga) : cur.harga,
                kategori ?? cur.kategori,
                hari ?? cur.hari,
                id
            ]
        );

        const [updated] = await pool.query('SELECT * FROM weekly_grocery WHERE id_grocery = ?', [id]);
        res.json({ status: 'success', message: 'Bahan belanjaan berhasil diubah!', data: updated[0] });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/grocery/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const [existing] = await pool.query('SELECT id_grocery FROM weekly_grocery WHERE id_grocery = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: `Data belanjaan dengan ID ${id} tidak ditemukan.` });
        }

        await pool.query('DELETE FROM weekly_grocery WHERE id_grocery = ?', [id]);
        res.json({ status: 'success', message: 'Bahan belanjaan berhasil dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

// ==========================================
// 4. RESEP ROUTES
// ==========================================
app.get('/api/resep', async (req, res) => {
    try {
        const [recipes] = await pool.query('SELECT * FROM master_resep ORDER BY id_resep DESC');
        res.json({ status: 'success', data: recipes });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/resep/:id', async (req, res) => {
    try {
        const [recipes] = await pool.query('SELECT * FROM master_resep WHERE id_resep = ?', [req.params.id]);
        if (recipes.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Resep tidak ditemukan.' });
        }
        const [bahan] = await pool.query(
            `SELECT k.*, m.nama_bahan FROM kebutuhan_bahan_resep k 
             LEFT JOIN master_bahan m ON k.id_bahan = m.id_bahan 
             WHERE k.id_resep = ?`,
            [req.params.id]
        );
        res.json({ status: 'success', data: { ...recipes[0], kebutuhan_bahan: bahan } });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/resep', async (req, res) => {
    try {
        const userId = getUserId(req);
        const { judul_resep, instruksi_masak, kesulitan, porsi, waktu_memasak, gambar_url } = req.body;
        if (!judul_resep || !instruksi_masak) {
            return res.status(422).json({ status: 'error', message: 'Judul resep dan instruksi masak wajib diisi.' });
        }

        const [result] = await pool.query(
            'INSERT INTO master_resep (id_user, judul_resep, instruksi_masak, kesulitan, porsi, waktu_memasak, gambar_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [userId, judul_resep, instruksi_masak, kesulitan || 'Mudah', Number(porsi || 1), Number(waktu_memasak || 15), gambar_url || null]
        );
        const [rows] = await pool.query('SELECT * FROM master_resep WHERE id_resep = ?', [result.insertId]);
        res.status(201).json({ status: 'success', message: 'Resep berhasil ditambahkan!', data: rows[0] });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.put('/api/resep/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const [existing] = await pool.query('SELECT * FROM master_resep WHERE id_resep = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Resep tidak ditemukan.' });
        }
        const cur = existing[0];
        const { judul_resep, instruksi_masak, kesulitan, porsi, waktu_memasak, gambar_url } = req.body;

        await pool.query(
            'UPDATE master_resep SET judul_resep = ?, instruksi_masak = ?, kesulitan = ?, porsi = ?, waktu_memasak = ?, gambar_url = ? WHERE id_resep = ?',
            [
                judul_resep ?? cur.judul_resep,
                instruksi_masak ?? cur.instruksi_masak,
                kesulitan ?? cur.kesulitan,
                porsi !== undefined ? Number(porsi) : cur.porsi,
                waktu_memasak !== undefined ? Number(waktu_memasak) : cur.waktu_memasak,
                gambar_url !== undefined ? gambar_url : cur.gambar_url,
                id
            ]
        );
        const [updated] = await pool.query('SELECT * FROM master_resep WHERE id_resep = ?', [id]);
        res.json({ status: 'success', message: 'Resep berhasil diperbarui!', data: updated[0] });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/resep/:id', async (req, res) => {
    try {
        const [existing] = await pool.query('SELECT id_resep FROM master_resep WHERE id_resep = ?', [req.params.id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Resep tidak ditemukan.' });
        }
        await pool.query('DELETE FROM master_resep WHERE id_resep = ?', [req.params.id]);
        res.json({ status: 'success', message: 'Resep berhasil dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

// ==========================================
// 5. STOK USER ROUTES
// ==========================================
app.get('/api/stok', async (req, res) => {
    try {
        const userId = getUserId(req);
        const [rows] = await pool.query(
            `SELECT s.*, b.nama_bahan, k.nama_kategori FROM stok_user s 
             LEFT JOIN master_bahan b ON s.id_bahan = b.id_bahan 
             LEFT JOIN master_kategori k ON b.id_kategori = k.id_kategori
             WHERE s.id_user = ? ORDER BY s.tanggal_kadaluarsa ASC`,
            [userId]
        );
        res.json({ status: 'success', data: rows });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/stok', async (req, res) => {
    try {
        const userId = getUserId(req);
        const { id_bahan, nama_bahan_custom, kategori_custom, kuantitas, tanggal_kadaluarsa } = req.body;
        if (!kuantitas || !tanggal_kadaluarsa) {
            return res.status(422).json({ status: 'error', message: 'Kuantitas dan tanggal kadaluarsa wajib diisi.' });
        }

        const [result] = await pool.query(
            'INSERT INTO stok_user (id_user, id_bahan, nama_bahan_custom, kategori_custom, kuantitas, tanggal_kadaluarsa) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, id_bahan || null, nama_bahan_custom || null, kategori_custom || null, kuantitas, tanggal_kadaluarsa]
        );
        const [rows] = await pool.query('SELECT * FROM stok_user WHERE id_stok = ?', [result.insertId]);
        res.status(201).json({ status: 'success', message: 'Stok berhasil ditambahkan!', data: rows[0] });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.put('/api/stok/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const [existing] = await pool.query('SELECT * FROM stok_user WHERE id_stok = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Stok tidak ditemukan.' });
        }
        const cur = existing[0];
        const { id_bahan, nama_bahan_custom, kategori_custom, kuantitas, tanggal_kadaluarsa } = req.body;

        await pool.query(
            'UPDATE stok_user SET id_bahan = ?, nama_bahan_custom = ?, kategori_custom = ?, kuantitas = ?, tanggal_kadaluarsa = ? WHERE id_stok = ?',
            [
                id_bahan !== undefined ? (id_bahan || null) : cur.id_bahan,
                nama_bahan_custom ?? cur.nama_bahan_custom,
                kategori_custom ?? cur.kategori_custom,
                kuantitas ?? cur.kuantitas,
                tanggal_kadaluarsa ?? cur.tanggal_kadaluarsa,
                id
            ]
        );
        const [updated] = await pool.query('SELECT * FROM stok_user WHERE id_stok = ?', [id]);
        res.json({ status: 'success', message: 'Stok berhasil diperbarui!', data: updated[0] });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/stok/:id', async (req, res) => {
    try {
        const [existing] = await pool.query('SELECT id_stok FROM stok_user WHERE id_stok = ?', [req.params.id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Stok tidak ditemukan.' });
        }
        await pool.query('DELETE FROM stok_user WHERE id_stok = ?', [req.params.id]);
        res.json({ status: 'success', message: 'Stok berhasil dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

// ==========================================
// 5B. DAFTAR BELANJA ROUTES
// ==========================================
app.get('/api/daftar-belanja', async (req, res) => {
    try {
        const userId = getUserId(req);
        const [rows] = await pool.query(
            `SELECT d.*, b.nama_bahan, b.satuan_terkecil, b.harga_estimasi,
                    ROUND(d.jumlah_kurang * b.harga_estimasi) AS total_estimasi
             FROM daftar_belanja d
             JOIN master_bahan b ON d.id_bahan = b.id_bahan
             WHERE d.id_user = ? AND (d.status_beli = 0 OR d.status_beli IS NULL)
             ORDER BY d.id_belanja DESC`,
            [userId]
        );
        const totalBiaya = rows.reduce((sum, r) => sum + Number(r.total_estimasi || 0), 0);
        res.json({ status: 'success', total_estimasi_biaya: totalBiaya, data: rows });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/daftar-belanja', async (req, res) => {
    try {
        const userId = getUserId(req);
        const { id_bahan, jumlah_kurang } = req.body;
        if (!id_bahan || !jumlah_kurang || Number(jumlah_kurang) <= 0) {
            return res.status(400).json({ status: 'error', message: 'Pilih bahan dan jumlah beli (> 0).' });
        }

        const [result] = await pool.query(
            'INSERT INTO daftar_belanja (id_user, id_bahan, jumlah_kurang, status_beli) VALUES (?, ?, ?, 0)',
            [userId, Number(id_bahan), Number(jumlah_kurang)]
        );
        res.status(201).json({ status: 'success', message: 'Berhasil ditambahkan ke daftar belanja!', id_belanja: result.insertId });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.patch('/api/daftar-belanja/:id/selesai', async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await pool.query(
            `SELECT d.*, b.satuan_terkecil FROM daftar_belanja d
             JOIN master_bahan b ON d.id_bahan = b.id_bahan
             WHERE d.id_belanja = ?`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Item belanja tidak ditemukan.' });
        }
        const item = rows[0];
        await pool.query('UPDATE daftar_belanja SET status_beli = 1 WHERE id_belanja = ?', [id]);

        // Otomatis tambahkan ke stok_user dengan estimasi kadaluarsa +7 hari
        const expDate = new Date();
        expDate.setDate(expDate.getDate() + 7);
        const expStr = expDate.toISOString().split('T')[0];

        await pool.query(
            'INSERT INTO stok_user (id_user, id_bahan, kuantitas, tanggal_kadaluarsa) VALUES (?, ?, ?, ?)',
            [item.id_user, item.id_bahan, `${Number(item.jumlah_kurang)} ${item.satuan_terkecil}`, expStr]
        );

        res.json({ status: 'success', message: 'Belanja selesai! Bahan otomatis masuk ke Stok Dapur.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/daftar-belanja/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM daftar_belanja WHERE id_belanja = ?', [req.params.id]);
        res.json({ status: 'success', message: 'Item daftar belanja dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

// ==========================================
// 6. MASTER BAHAN & KATEGORI ROUTES
// ==========================================
app.get('/api/kategori', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM master_kategori ORDER BY nama_kategori ASC');
        res.json({ status: 'success', data: rows });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/kategori', async (req, res) => {
    try {
        const { nama_kategori } = req.body;
        if (!nama_kategori) return res.status(422).json({ status: 'error', message: 'Nama kategori wajib diisi.' });
        const [result] = await pool.query('INSERT INTO master_kategori (nama_kategori) VALUES (?)', [nama_kategori]);
        res.status(201).json({ status: 'success', data: { id_kategori: result.insertId, nama_kategori } });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/kategori/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM master_kategori WHERE id_kategori = ?', [req.params.id]);
        res.json({ status: 'success', message: 'Kategori dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.get('/api/bahan', async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT b.*, k.nama_kategori FROM master_bahan b 
             LEFT JOIN master_kategori k ON b.id_kategori = k.id_kategori 
             ORDER BY b.nama_bahan ASC`
        );
        res.json({ status: 'success', data: rows });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.post('/api/bahan', async (req, res) => {
    try {
        const { id_kategori, nama_bahan, satuan_terkecil, harga_estimasi } = req.body;
        if (!id_kategori || !nama_bahan || !satuan_terkecil || harga_estimasi === undefined) {
            return res.status(422).json({ status: 'error', message: 'Semua field bahan wajib diisi.' });
        }
        const [result] = await pool.query(
            'INSERT INTO master_bahan (id_kategori, nama_bahan, satuan_terkecil, harga_estimasi) VALUES (?, ?, ?, ?)',
            [Number(id_kategori), nama_bahan, satuan_terkecil, Number(harga_estimasi)]
        );
        res.status(201).json({ status: 'success', data: { id_bahan: result.insertId, id_kategori, nama_bahan, satuan_terkecil, harga_estimasi } });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.delete('/api/bahan/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM master_bahan WHERE id_bahan = ?', [req.params.id]);
        res.json({ status: 'success', message: 'Bahan dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

// ==========================================
// 7. ADMIN MANAGEMENT ROUTES
// ==========================================
app.get('/api/admin/stats', async (req, res) => {
    try {
        const [[u]] = await pool.query('SELECT COUNT(*) AS total FROM users');
        const [[r]] = await pool.query('SELECT COUNT(*) AS total FROM master_resep');
        const [[b]] = await pool.query('SELECT COUNT(*) AS total FROM master_bahan');
        const [recentResep] = await pool.query(
            `SELECT m.id_resep, m.judul_resep, m.kesulitan, m.porsi, m.waktu_memasak, u.username, u.email
             FROM master_resep m
             LEFT JOIN users u ON m.id_user = u.id_user
             ORDER BY m.id_resep DESC LIMIT 5`
        );

        res.json({
            status: 'success',
            data: {
                total_user: u.total,
                total_resep: r.total,
                total_bahan: b.total,
                recent_resep: recentResep
            }
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

// Halaman 1: Kelola Master Bahan & Kategori
app.get('/api/admin/bahan-kategori', KelolaMasterBahanController.getBahanDanKategori);
app.post('/api/admin/kategori', KelolaMasterBahanController.storeKategori);
app.put('/api/admin/kategori/:id', KelolaMasterBahanController.updateKategori);
app.delete('/api/admin/kategori/:id', KelolaMasterBahanController.destroyKategori);
app.post('/api/admin/bahan', KelolaMasterBahanController.storeBahan);
app.put('/api/admin/bahan/:id', KelolaMasterBahanController.updateBahan);
app.delete('/api/admin/bahan/:id', KelolaMasterBahanController.destroyBahan);

// Halaman 2: Kelola Master Resep
app.get('/api/admin/resep', KelolaMasterResepController.index);
app.get('/api/admin/resep/:id', KelolaMasterResepController.show);
app.post('/api/admin/resep', KelolaMasterResepController.store);
app.put('/api/admin/resep/:id', KelolaMasterResepController.update);
app.delete('/api/admin/resep/:id', KelolaMasterResepController.destroy);

// Halaman 3: Kelola Estimasi Harga Bahan
app.get('/api/admin/estimasi-harga', KelolaEstimasiHargaController.index);
app.patch('/api/admin/estimasi-harga/:id', KelolaEstimasiHargaController.updateHarga);

// ==========================================
// 8. CATATAN MASAK ROUTES
// ==========================================
app.get('/api/catatan-masak', CatatanMasakController.index);
app.post('/api/catatan-masak', CatatanMasakController.store);
app.delete('/api/catatan-masak/:id', CatatanMasakController.destroy);

// ==========================================
// 9. DAFTAR BELANJA ROUTES
// ==========================================
app.get('/api/daftar-belanja', DaftarBelanjaController.index);
app.post('/api/daftar-belanja', DaftarBelanjaController.store);
app.patch('/api/daftar-belanja/:id', DaftarBelanjaController.updateStatus);

// ==========================================
// 10. BERITA TRENDING ROUTES
// ==========================================
app.get('/api/berita', BeritaTrendingController.index);
app.post('/api/berita', BeritaTrendingController.store);
app.delete('/api/berita/:id', BeritaTrendingController.destroy);

app.listen(PORT, () => {
    console.log(`Olahin Node.js server running at http://localhost:${PORT}`);
});
