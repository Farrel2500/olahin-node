const pool = require('../db');

/**
 * Validasi payload berita trending: judul dan link tujuan wajib diisi
 * serta panjangnya tidak melebihi batas kolom database.
 * @returns {{valid: boolean, message?: string}}
 */
function validasiPayloadBerita(body) {
    const { judul, link_tujuan, gambar_url } = body;

    if (!judul || String(judul).trim() === '') {
        return { valid: false, message: 'Judul berita wajib diisi.' };
    }

    if (String(judul).trim().length > 150) {
        return { valid: false, message: 'Judul berita maksimal 150 karakter.' };
    }

    if (!link_tujuan || String(link_tujuan).trim() === '') {
        return { valid: false, message: 'Link tujuan berita wajib diisi.' };
    }

    if (String(link_tujuan).trim().length > 255) {
        return { valid: false, message: 'Link tujuan berita maksimal 255 karakter.' };
    }

    if (gambar_url && String(gambar_url).trim().length > 255) {
        return { valid: false, message: 'URL gambar maksimal 255 karakter.' };
    }

    if (body.views !== undefined && body.views !== null && body.views !== '') {
        const viewsNum = Number(body.views);
        if (Number.isNaN(viewsNum) || !Number.isInteger(viewsNum) || viewsNum < 0) {
            return { valid: false, message: 'Jumlah views harus berupa angka bulat >= 0.' };
        }
    }

    return { valid: true };
}

exports.index = async (req, res) => {
    try {
        let limit = Number(req.query.limit || 0);
        if (Number.isNaN(limit) || limit <= 0) {
            limit = 0;
        }

        let query = 'SELECT * FROM berita_trending ORDER BY id_berita DESC';
        const params = [];

        if (limit > 0) {
            query += ' LIMIT ?';
            params.push(limit);
        }

        const [rows] = await pool.query(query, params);
        res.json({ status: 'success', data: rows });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.store = async (req, res) => {
    try {
        const cek = validasiPayloadBerita(req.body);
        if (!cek.valid) {
            return res.status(400).json({ status: 'error', message: cek.message });
        }

        const { judul, gambar_url, link_tujuan, views } = req.body;

        const [result] = await pool.query(
            'INSERT INTO berita_trending (judul, gambar_url, link_tujuan, views) VALUES (?, ?, ?, ?)',
            [
                String(judul).trim(),
                gambar_url && String(gambar_url).trim() !== '' ? String(gambar_url).trim() : null,
                String(link_tujuan).trim(),
                views !== undefined && views !== null && views !== '' ? Number(views) : 0
            ]
        );

        const [rows] = await pool.query('SELECT * FROM berita_trending WHERE id_berita = ?', [result.insertId]);

        res.status(201).json({
            status: 'success',
            message: 'Berita trending berhasil ditambahkan.',
            data: rows[0]
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.destroy = async (req, res) => {
    try {
        const { id } = req.params;

        const [existing] = await pool.query('SELECT id_berita FROM berita_trending WHERE id_berita = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Berita trending tidak ditemukan.' });
        }

        await pool.query('DELETE FROM berita_trending WHERE id_berita = ?', [id]);
        res.json({ status: 'success', message: 'Berita trending berhasil dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.validasiPayloadBerita = validasiPayloadBerita;
