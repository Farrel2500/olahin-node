const pool = require('../db');

/**
 * Validasi nominal harga estimasi: tidak boleh kosong, harus angka valid, dan > 0.
 * @returns {{valid: boolean, value?: number, message?: string}}
 */
function validasiNominalHarga(harga) {
    if (harga === undefined || harga === null || String(harga).trim() === '') {
        return { valid: false, message: 'Nominal harga estimasi tidak boleh kosong.' };
    }

    const num = Number(harga);
    if (Number.isNaN(num) || !Number.isFinite(num)) {
        return { valid: false, message: 'Nominal harga estimasi harus berupa angka yang valid.' };
    }

    if (num <= 0) {
        return { valid: false, message: 'Nominal harga estimasi harus bernilai lebih dari 0.' };
    }

    return { valid: true, value: Math.round(num) };
}

exports.index = async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT b.id_bahan, b.nama_bahan, b.satuan_terkecil, b.harga_estimasi, k.nama_kategori
             FROM master_bahan b
             LEFT JOIN master_kategori k ON b.id_kategori = k.id_kategori
             ORDER BY b.nama_bahan ASC`
        );

        res.json({
            status: 'success',
            data: rows
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.updateHarga = async (req, res) => {
    try {
        const { id } = req.params;
        const { harga_estimasi } = req.body;

        const [existing] = await pool.query('SELECT id_bahan, nama_bahan FROM master_bahan WHERE id_bahan = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Bahan tidak ditemukan.' });
        }

        const cek = validasiNominalHarga(harga_estimasi);
        if (!cek.valid) {
            return res.status(400).json({ status: 'error', message: cek.message });
        }

        await pool.query('UPDATE master_bahan SET harga_estimasi = ? WHERE id_bahan = ?', [cek.value, id]);

        const [updated] = await pool.query(
            `SELECT b.id_bahan, b.nama_bahan, b.satuan_terkecil, b.harga_estimasi, k.nama_kategori
             FROM master_bahan b
             LEFT JOIN master_kategori k ON b.id_kategori = k.id_kategori
             WHERE b.id_bahan = ?`,
            [id]
        );

        res.json({
            status: 'success',
            message: `Harga estimasi "${existing[0].nama_bahan}" berhasil diperbarui.`,
            data: updated[0]
        });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
};

exports.validasiNominalHarga = validasiNominalHarga;
