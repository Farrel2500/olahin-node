const pool = require('../db');

/**
 * Validasi format gambar hanya menerima .jpg, .jpeg, .png, .webp
 * @returns {{valid: boolean, message?: string}}
 */
function validasiFormatGambar(gambarUrl) {
    if (!gambarUrl || String(gambarUrl).trim() === '') {
        return { valid: true }; // opsional jika kosong
    }

    const cleanUrl = String(gambarUrl).trim().split('?')[0].split('#')[0].toLowerCase();
    const allowedExt = ['.jpg', '.jpeg', '.png', '.webp'];
    const isValid = allowedExt.some(ext => cleanUrl.endsWith(ext));

    if (!isValid) {
        return {
            valid: false,
            message: 'Format gambar tidak valid. Hanya menerima ekstensi .jpg, .jpeg, .png, atau .webp.'
        };
    }

    return { valid: true };
}

function validasiPayloadResep(body) {
    const { judul_resep, instruksi_masak, kesulitan, porsi, waktu_memasak, gambar_url, kebutuhan_bahan } = body;

    if (!judul_resep || String(judul_resep).trim() === '' || !instruksi_masak || String(instruksi_masak).trim() === '') {
        return { valid: false, message: 'Judul resep dan instruksi masak wajib diisi.' };
    }

    if (!kesulitan || !['Mudah', 'Sedang', 'Sulit'].includes(kesulitan)) {
        return { valid: false, message: 'Tingkat kesulitan harus Mudah, Sedang, atau Sulit.' };
    }

    if (!porsi || Number(porsi) <= 0 || !waktu_memasak || Number(waktu_memasak) <= 0) {
        return { valid: false, message: 'Porsi dan waktu memasak wajib diisi dengan angka lebih dari 0.' };
    }

    const imgCheck = validasiFormatGambar(gambar_url);
    if (!imgCheck.valid) {
        return imgCheck;
    }

    if (!Array.isArray(kebutuhan_bahan) || kebutuhan_bahan.length === 0) {
        return { valid: false, message: 'Minimal 1 kebutuhan bahan wajib diisi.' };
    }

    for (let i = 0; i < kebutuhan_bahan.length; i++) {
        const item = kebutuhan_bahan[i];
        if ((!item.id_bahan && !item.nama_bahan_custom) || !item.jumlah_kebutuhan || Number(item.jumlah_kebutuhan) <= 0 || !item.satuan || String(item.satuan).trim() === '') {
            return {
                valid: false,
                message: `Baris kebutuhan bahan ke-${i + 1} belum lengkap (bahan, jumlah > 0, dan satuan wajib diisi).`
            };
        }
    }

    return { valid: true };
}

exports.index = async (req, res) => {
    try {
        const [recipes] = await pool.query('SELECT * FROM master_resep ORDER BY id_resep DESC');
        const [kebutuhan] = await pool.query(
            `SELECT k.*, b.nama_bahan 
             FROM kebutuhan_bahan_resep k 
             LEFT JOIN master_bahan b ON k.id_bahan = b.id_bahan`
        );

        const data = recipes.map(r => ({
            ...r,
            kebutuhan_bahan: kebutuhan.filter(k => k.id_resep === r.id_resep)
        }));

        res.json({ status: 'success', data });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.show = async (req, res) => {
    try {
        const { id } = req.params;
        const [recipes] = await pool.query('SELECT * FROM master_resep WHERE id_resep = ?', [id]);
        if (recipes.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Resep tidak ditemukan.' });
        }

        const [kebutuhan] = await pool.query(
            `SELECT k.*, b.nama_bahan 
             FROM kebutuhan_bahan_resep k 
             LEFT JOIN master_bahan b ON k.id_bahan = b.id_bahan 
             WHERE k.id_resep = ?`,
            [id]
        );

        res.json({
            status: 'success',
            data: { ...recipes[0], kebutuhan_bahan: kebutuhan }
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.store = async (req, res) => {
    const cek = validasiPayloadResep(req.body);
    if (!cek.valid) {
        return res.status(400).json({ status: 'error', message: cek.message });
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const userId = req.session?.userId || 1;
        const { judul_resep, instruksi_masak, kesulitan, porsi, waktu_memasak, gambar_url, kebutuhan_bahan } = req.body;

        const [resepResult] = await conn.query(
            'INSERT INTO master_resep (id_user, judul_resep, instruksi_masak, kesulitan, porsi, waktu_memasak, gambar_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [userId, judul_resep.trim(), instruksi_masak.trim(), kesulitan, Number(porsi), Number(waktu_memasak), gambar_url ? gambar_url.trim() : null]
        );

        const newIdResep = resepResult.insertId;

        for (const item of kebutuhan_bahan) {
            await conn.query(
                'INSERT INTO kebutuhan_bahan_resep (id_resep, id_bahan, jumlah_kebutuhan, satuan, nama_bahan_custom) VALUES (?, ?, ?, ?, ?)',
                [
                    newIdResep,
                    item.id_bahan ? Number(item.id_bahan) : null,
                    Number(item.jumlah_kebutuhan),
                    String(item.satuan).trim(),
                    item.nama_bahan_custom ? String(item.nama_bahan_custom).trim() : null
                ]
            );
        }

        await conn.commit();

        const [created] = await pool.query('SELECT * FROM master_resep WHERE id_resep = ?', [newIdResep]);
        const [items] = await pool.query('SELECT * FROM kebutuhan_bahan_resep WHERE id_resep = ?', [newIdResep]);

        res.status(201).json({
            status: 'success',
            message: 'Master resep dan kebutuhan bahan berhasil disimpan.',
            data: { ...created[0], kebutuhan_bahan: items }
        });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ status: 'error', message: err.message });
    } finally {
        conn.release();
    }
};

exports.update = async (req, res) => {
    const { id } = req.params;
    const cek = validasiPayloadResep(req.body);
    if (!cek.valid) {
        return res.status(400).json({ status: 'error', message: cek.message });
    }

    const conn = await pool.getConnection();
    try {
        const [existing] = await conn.query('SELECT id_resep FROM master_resep WHERE id_resep = ?', [id]);
        if (existing.length === 0) {
            conn.release();
            return res.status(404).json({ status: 'error', message: 'Resep tidak ditemukan.' });
        }

        await conn.beginTransaction();

        const { judul_resep, instruksi_masak, kesulitan, porsi, waktu_memasak, gambar_url, kebutuhan_bahan } = req.body;

        await conn.query(
            'UPDATE master_resep SET judul_resep = ?, instruksi_masak = ?, kesulitan = ?, porsi = ?, waktu_memasak = ?, gambar_url = ? WHERE id_resep = ?',
            [judul_resep.trim(), instruksi_masak.trim(), kesulitan, Number(porsi), Number(waktu_memasak), gambar_url ? gambar_url.trim() : null, id]
        );

        await conn.query('DELETE FROM kebutuhan_bahan_resep WHERE id_resep = ?', [id]);

        for (const item of kebutuhan_bahan) {
            await conn.query(
                'INSERT INTO kebutuhan_bahan_resep (id_resep, id_bahan, jumlah_kebutuhan, satuan, nama_bahan_custom) VALUES (?, ?, ?, ?, ?)',
                [
                    Number(id),
                    item.id_bahan ? Number(item.id_bahan) : null,
                    Number(item.jumlah_kebutuhan),
                    String(item.satuan).trim(),
                    item.nama_bahan_custom ? String(item.nama_bahan_custom).trim() : null
                ]
            );
        }

        await conn.commit();

        const [updated] = await pool.query('SELECT * FROM master_resep WHERE id_resep = ?', [id]);
        const [items] = await pool.query('SELECT * FROM kebutuhan_bahan_resep WHERE id_resep = ?', [id]);

        res.json({
            status: 'success',
            message: 'Master resep berhasil diperbarui.',
            data: { ...updated[0], kebutuhan_bahan: items }
        });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ status: 'error', message: err.message });
    } finally {
        conn.release();
    }
};

exports.destroy = async (req, res) => {
    const { id } = req.params;
    const conn = await pool.getConnection();
    try {
        const [existing] = await conn.query('SELECT id_resep FROM master_resep WHERE id_resep = ?', [id]);
        if (existing.length === 0) {
            conn.release();
            return res.status(404).json({ status: 'error', message: 'Resep tidak ditemukan.' });
        }

        await conn.beginTransaction();
        await conn.query('DELETE FROM kebutuhan_bahan_resep WHERE id_resep = ?', [id]);
        await conn.query('DELETE FROM master_resep WHERE id_resep = ?', [id]);
        await conn.commit();

        res.json({ status: 'success', message: 'Master resep dan kebutuhan bahannya berhasil dihapus.' });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ status: 'error', message: err.message });
    } finally {
        conn.release();
    }
};

exports.validasiFormatGambar = validasiFormatGambar;
