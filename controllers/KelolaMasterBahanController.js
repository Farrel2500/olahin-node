const pool = require('../db');

/**
 * Validasi agar nama_kategori tidak kosong dan tidak duplikat.
 * @returns {Promise<{valid: boolean, message?: string}>}
 */
async function validasiDuplikatKategori(namaKategori, excludeId = null) {
    if (!namaKategori || String(namaKategori).trim() === '') {
        return { valid: false, message: 'Nama kategori wajib diisi.' };
    }

    const trimmed = String(namaKategori).trim();
    let query = 'SELECT id_kategori FROM master_kategori WHERE LOWER(nama_kategori) = LOWER(?)';
    const params = [trimmed];

    if (excludeId) {
        query += ' AND id_kategori != ?';
        params.push(excludeId);
    }

    const [rows] = await pool.query(query, params);
    if (rows.length > 0) {
        return { valid: false, message: `Kategori "${trimmed}" sudah ada (duplikat).` };
    }

    return { valid: true };
}

exports.getBahanDanKategori = async (req, res) => {
    try {
        const [bahan] = await pool.query(
            `SELECT b.*, k.nama_kategori 
             FROM master_bahan b 
             LEFT JOIN master_kategori k ON b.id_kategori = k.id_kategori 
             ORDER BY b.id_bahan DESC`
        );
        const [kategori] = await pool.query('SELECT * FROM master_kategori ORDER BY nama_kategori ASC');

        res.json({
            status: 'success',
            data: { bahan, kategori }
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.storeKategori = async (req, res) => {
    try {
        const { nama_kategori } = req.body;
        const cek = await validasiDuplikatKategori(nama_kategori);
        if (!cek.valid) {
            return res.status(400).json({ status: 'error', message: cek.message });
        }

        const trimmed = String(nama_kategori).trim();
        const [result] = await pool.query('INSERT INTO master_kategori (nama_kategori) VALUES (?)', [trimmed]);

        res.status(201).json({
            status: 'success',
            message: 'Kategori berhasil ditambahkan.',
            data: { id_kategori: result.insertId, nama_kategori: trimmed }
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.updateKategori = async (req, res) => {
    try {
        const { id } = req.params;
        const { nama_kategori } = req.body;

        const [existing] = await pool.query('SELECT id_kategori FROM master_kategori WHERE id_kategori = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Kategori tidak ditemukan.' });
        }

        const cek = await validasiDuplikatKategori(nama_kategori, id);
        if (!cek.valid) {
            return res.status(400).json({ status: 'error', message: cek.message });
        }

        const trimmed = String(nama_kategori).trim();
        await pool.query('UPDATE master_kategori SET nama_kategori = ? WHERE id_kategori = ?', [trimmed, id]);

        res.json({
            status: 'success',
            message: 'Kategori berhasil diperbarui.',
            data: { id_kategori: Number(id), nama_kategori: trimmed }
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.destroyKategori = async (req, res) => {
    try {
        const { id } = req.params;
        const [existing] = await pool.query('SELECT id_kategori FROM master_kategori WHERE id_kategori = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Kategori tidak ditemukan.' });
        }

        await pool.query('DELETE FROM master_kategori WHERE id_kategori = ?', [id]);
        res.json({ status: 'success', message: 'Kategori berhasil dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.storeBahan = async (req, res) => {
    try {
        const { id_kategori, nama_bahan, satuan_terkecil, harga_estimasi } = req.body;

        if (!id_kategori || !nama_bahan || String(nama_bahan).trim() === '' || !satuan_terkecil || String(satuan_terkecil).trim() === '' || harga_estimasi === undefined || harga_estimasi === '') {
            return res.status(400).json({ status: 'error', message: 'Semua kolom bahan (kategori, nama bahan, satuan terkecil, harga estimasi) wajib diisi.' });
        }

        const hargaNum = Number(harga_estimasi);
        if (Number.isNaN(hargaNum) || hargaNum < 0) {
            return res.status(400).json({ status: 'error', message: 'Harga estimasi harus berupa angka yang valid (>= 0).' });
        }

        const [result] = await pool.query(
            'INSERT INTO master_bahan (id_kategori, nama_bahan, satuan_terkecil, harga_estimasi) VALUES (?, ?, ?, ?)',
            [Number(id_kategori), String(nama_bahan).trim(), String(satuan_terkecil).trim(), hargaNum]
        );

        const [rows] = await pool.query(
            'SELECT b.*, k.nama_kategori FROM master_bahan b LEFT JOIN master_kategori k ON b.id_kategori = k.id_kategori WHERE b.id_bahan = ?',
            [result.insertId]
        );

        res.status(201).json({
            status: 'success',
            message: 'Master bahan berhasil ditambahkan.',
            data: rows[0]
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.updateBahan = async (req, res) => {
    try {
        const { id } = req.params;
        const { id_kategori, nama_bahan, satuan_terkecil, harga_estimasi } = req.body;

        const [existing] = await pool.query('SELECT id_bahan FROM master_bahan WHERE id_bahan = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Bahan tidak ditemukan.' });
        }

        if (!id_kategori || !nama_bahan || String(nama_bahan).trim() === '' || !satuan_terkecil || String(satuan_terkecil).trim() === '' || harga_estimasi === undefined || harga_estimasi === '') {
            return res.status(400).json({ status: 'error', message: 'Semua kolom bahan wajib diisi.' });
        }

        const hargaNum = Number(harga_estimasi);
        if (Number.isNaN(hargaNum) || hargaNum < 0) {
            return res.status(400).json({ status: 'error', message: 'Harga estimasi harus berupa angka yang valid (>= 0).' });
        }

        await pool.query(
            'UPDATE master_bahan SET id_kategori = ?, nama_bahan = ?, satuan_terkecil = ?, harga_estimasi = ? WHERE id_bahan = ?',
            [Number(id_kategori), String(nama_bahan).trim(), String(satuan_terkecil).trim(), hargaNum, id]
        );

        const [rows] = await pool.query(
            'SELECT b.*, k.nama_kategori FROM master_bahan b LEFT JOIN master_kategori k ON b.id_kategori = k.id_kategori WHERE b.id_bahan = ?',
            [id]
        );

        res.json({
            status: 'success',
            message: 'Master bahan berhasil diperbarui.',
            data: rows[0]
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.destroyBahan = async (req, res) => {
    try {
        const { id } = req.params;
        const [existing] = await pool.query('SELECT id_bahan FROM master_bahan WHERE id_bahan = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Bahan tidak ditemukan.' });
        }

        await pool.query('DELETE FROM master_bahan WHERE id_bahan = ?', [id]);
        res.json({ status: 'success', message: 'Master bahan berhasil dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.validasiDuplikatKategori = validasiDuplikatKategori;
