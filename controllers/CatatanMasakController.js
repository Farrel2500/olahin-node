const pool = require('../db');

function getUserId(req) {
    return req.session?.userId || Number(req.body?.id_user || req.query?.id_user) || 1;
}

/**
 * Validasi payload catatan masak: id_resep wajib ada dan minimal salah satu
 * dari teks_catatan atau file_audio harus diisi.
 * @returns {{valid: boolean, message?: string}}
 */
function validasiPayloadCatatan(body) {
    const { id_resep, teks_catatan, file_audio } = body;

    if (!id_resep) {
        return { valid: false, message: 'Resep wajib dipilih.' };
    }

    const teksKosong = !teks_catatan || String(teks_catatan).trim() === '';
    const audioKosong = !file_audio || String(file_audio).trim() === '';

    if (teksKosong && audioKosong) {
        return { valid: false, message: 'Teks catatan atau file audio wajib diisi.' };
    }

    return { valid: true };
}

exports.index = async (req, res) => {
    try {
        const userId = getUserId(req);
        const idResep = Number(req.query.id_resep || 0);

        let query = `SELECT c.*, r.judul_resep 
                     FROM catatan_masak c 
                     LEFT JOIN master_resep r ON c.id_resep = r.id_resep 
                     WHERE c.id_user = ?`;
        const params = [userId];

        if (idResep) {
            query += ' AND c.id_resep = ?';
            params.push(idResep);
        }

        query += ' ORDER BY c.id_catatan DESC';

        const [rows] = await pool.query(query, params);
        res.json({ status: 'success', data: rows });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.store = async (req, res) => {
    try {
        const userId = getUserId(req);
        const cek = validasiPayloadCatatan(req.body);
        if (!cek.valid) {
            return res.status(400).json({ status: 'error', message: cek.message });
        }

        const { id_resep, teks_catatan, file_audio } = req.body;

        const [resep] = await pool.query('SELECT id_resep FROM master_resep WHERE id_resep = ?', [id_resep]);
        if (resep.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Resep tidak ditemukan.' });
        }

        const [result] = await pool.query(
            'INSERT INTO catatan_masak (id_user, id_resep, teks_catatan, file_audio) VALUES (?, ?, ?, ?)',
            [
                userId,
                Number(id_resep),
                teks_catatan && String(teks_catatan).trim() !== '' ? String(teks_catatan).trim() : null,
                file_audio && String(file_audio).trim() !== '' ? String(file_audio).trim() : null
            ]
        );

        const [rows] = await pool.query(
            `SELECT c.*, r.judul_resep 
             FROM catatan_masak c 
             LEFT JOIN master_resep r ON c.id_resep = r.id_resep 
             WHERE c.id_catatan = ?`,
            [result.insertId]
        );

        res.status(201).json({
            status: 'success',
            message: 'Catatan masak berhasil disimpan.',
            data: rows[0]
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.destroy = async (req, res) => {
    try {
        const userId = getUserId(req);
        const { id } = req.params;

        const [existing] = await pool.query(
            'SELECT id_catatan FROM catatan_masak WHERE id_catatan = ? AND id_user = ?',
            [id, userId]
        );
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Catatan masak tidak ditemukan.' });
        }

        await pool.query('DELETE FROM catatan_masak WHERE id_catatan = ? AND id_user = ?', [id, userId]);
        res.json({ status: 'success', message: 'Catatan masak berhasil dihapus.' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.validasiPayloadCatatan = validasiPayloadCatatan;
