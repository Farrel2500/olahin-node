const pool = require('../db');

function getUserId(req) {
    return req.session?.userId || Number(req.body?.id_user || req.query?.id_user) || 1;
}

/**
 * Validasi jumlah kekurangan bahan: wajib angka dan lebih dari 0.
 * @returns {{valid: boolean, value?: number, message?: string}}
 */
function validasiJumlahKurang(jumlahKurang) {
    if (jumlahKurang === undefined || jumlahKurang === null || String(jumlahKurang).trim() === '') {
        return { valid: false, message: 'Jumlah kurang wajib diisi.' };
    }

    const num = Number(jumlahKurang);
    if (Number.isNaN(num) || !Number.isFinite(num)) {
        return { valid: false, message: 'Jumlah kurang harus berupa angka yang valid.' };
    }

    if (num <= 0) {
        return { valid: false, message: 'Jumlah kurang harus lebih dari 0.' };
    }

    return { valid: true, value: Math.round(num * 100) / 100 };
}

/**
 * Validasi status beli hanya menerima 0 (belum dibeli) atau 1 (sudah dibeli).
 * @returns {{valid: boolean, value?: number, message?: string}}
 */
function validasiStatusBeli(statusBeli) {
    const normalized = String(statusBeli).trim().toLowerCase();
    if (!['0', '1', 'true', 'false'].includes(normalized)) {
        return { valid: false, message: 'Status beli harus 0 (belum dibeli) atau 1 (sudah dibeli).' };
    }

    const value = normalized === '1' || normalized === 'true' ? 1 : 0;
    return { valid: true, value };
}

exports.index = async (req, res) => {
    try {
        const userId = getUserId(req);
        const statusBeli = req.query.status_beli;

        let query = `SELECT d.*, b.nama_bahan, b.satuan_terkecil, b.harga_estimasi 
                     FROM daftar_belanja d 
                     LEFT JOIN master_bahan b ON d.id_bahan = b.id_bahan 
                     WHERE d.id_user = ?`;
        const params = [userId];

        if (statusBeli !== undefined && String(statusBeli).trim() !== '') {
            query += ' AND d.status_beli = ?';
            params.push(Number(statusBeli) ? 1 : 0);
        }

        query += ' ORDER BY d.status_beli ASC, d.id_belanja DESC';

        const [rows] = await pool.query(query, params);

        const belumDibeli = rows.filter(r => Number(r.status_beli) === 0).length;
        const sudahDibeli = rows.length - belumDibeli;

        res.json({
            status: 'success',
            summary: { total: rows.length, belum_dibeli: belumDibeli, sudah_dibeli: sudahDibeli },
            data: rows
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.store = async (req, res) => {
    try {
        const userId = getUserId(req);
        const { id_bahan } = req.body;

        if (!id_bahan) {
            return res.status(400).json({ status: 'error', message: 'Bahan wajib dipilih.' });
        }

        const cek = validasiJumlahKurang(req.body.jumlah_kurang);
        if (!cek.valid) {
            return res.status(400).json({ status: 'error', message: cek.message });
        }

        const [bahan] = await pool.query(
            'SELECT id_bahan, nama_bahan, satuan_terkecil FROM master_bahan WHERE id_bahan = ?',
            [id_bahan]
        );
        if (bahan.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Bahan tidak ditemukan.' });
        }

        const [existing] = await pool.query(
            'SELECT id_belanja, jumlah_kurang FROM daftar_belanja WHERE id_user = ? AND id_bahan = ? AND status_beli = 0',
            [userId, id_bahan]
        );

        let idBelanja;
        if (existing.length > 0) {
            idBelanja = existing[0].id_belanja;
            await pool.query(
                'UPDATE daftar_belanja SET jumlah_kurang = ? WHERE id_belanja = ?',
                [Number(existing[0].jumlah_kurang) + cek.value, idBelanja]
            );
        } else {
            const [result] = await pool.query(
                'INSERT INTO daftar_belanja (id_user, id_bahan, jumlah_kurang, status_beli) VALUES (?, ?, ?, 0)',
                [userId, Number(id_bahan), cek.value]
            );
            idBelanja = result.insertId;
        }

        const [rows] = await pool.query(
            `SELECT d.*, b.nama_bahan, b.satuan_terkecil, b.harga_estimasi 
             FROM daftar_belanja d 
             LEFT JOIN master_bahan b ON d.id_bahan = b.id_bahan 
             WHERE d.id_belanja = ?`,
            [idBelanja]
        );

        res.status(201).json({
            status: 'success',
            message: existing.length > 0
                ? `Jumlah kekurangan "${bahan[0].nama_bahan}" berhasil ditambahkan ke daftar belanja.`
                : 'Bahan berhasil ditambahkan ke daftar belanja.',
            data: rows[0]
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.updateStatus = async (req, res) => {
    try {
        const userId = getUserId(req);
        const { id } = req.params;

        const [existing] = await pool.query(
            `SELECT d.id_belanja, d.jumlah_kurang, d.status_beli, b.nama_bahan 
             FROM daftar_belanja d 
             LEFT JOIN master_bahan b ON d.id_bahan = b.id_bahan 
             WHERE d.id_belanja = ? AND d.id_user = ?`,
            [id, userId]
        );
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Data daftar belanja tidak ditemukan.' });
        }

        const { status_beli, jumlah_kurang } = req.body;
        const cur = existing[0];

        let finalStatus = cur.status_beli;
        if (status_beli !== undefined) {
            const cekStatus = validasiStatusBeli(status_beli);
            if (!cekStatus.valid) {
                return res.status(400).json({ status: 'error', message: cekStatus.message });
            }
            finalStatus = cekStatus.value;
        }

        let finalJumlah = cur.jumlah_kurang;
        if (jumlah_kurang !== undefined) {
            const cekJumlah = validasiJumlahKurang(jumlah_kurang);
            if (!cekJumlah.valid) {
                return res.status(400).json({ status: 'error', message: cekJumlah.message });
            }
            finalJumlah = cekJumlah.value;
        }

        await pool.query(
            'UPDATE daftar_belanja SET jumlah_kurang = ?, status_beli = ? WHERE id_belanja = ? AND id_user = ?',
            [finalJumlah, finalStatus, id, userId]
        );

        const [rows] = await pool.query(
            `SELECT d.*, b.nama_bahan, b.satuan_terkecil, b.harga_estimasi 
             FROM daftar_belanja d 
             LEFT JOIN master_bahan b ON d.id_bahan = b.id_bahan 
             WHERE d.id_belanja = ?`,
            [id]
        );

        res.json({
            status: 'success',
            message: `Daftar belanja "${cur.nama_bahan || '-'}" berhasil diperbarui.`,
            data: rows[0]
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.validasiJumlahKurang = validasiJumlahKurang;
exports.validasiStatusBeli = validasiStatusBeli;
