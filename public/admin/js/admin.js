function formatRupiah(num) {
    return Number(num || 0).toLocaleString('id-ID');
}

function initAdminSidebar(activePage) {
    const sidebarEl = document.getElementById('adminSidebar');
    if (!sidebarEl) return;

    const navItem = (href, page, label, iconSvg) => {
        const isActive = activePage === page;
        const cls = isActive
            ? 'bg-[#FF8A00] text-white font-semibold shadow-md'
            : 'text-emerald-100/80 hover:bg-white/10 hover:text-white font-medium';
        return `
        <a href="${href}" class="flex items-center space-x-3 px-4 py-3 rounded-full text-sm transition ${cls}">
            ${iconSvg}
            <span>${label}</span>
        </a>`;
    };

    sidebarEl.innerHTML = `
    <aside class="w-64 bg-[#053D29] text-white min-h-screen flex flex-col justify-between shrink-0">
        <div class="p-6">
            <div class="mb-8 px-2">
                <div class="text-2xl font-black tracking-tight text-white">Olahin.</div>
                <div class="text-[10px] tracking-[0.18em] text-emerald-300/70 font-semibold mt-0.5 uppercase">Admin Management</div>
            </div>

            <nav class="space-y-2">
                ${navItem('/admin/admin.html', 'dashboard', 'Dashboard', '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"/></svg>')}
                ${navItem('/admin/admin-bahan.html', 'bahan', 'Master Bahan & Kategori', '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>')}
                ${navItem('/admin/admin-resep.html', 'resep', 'Kelola Master Resep', '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>')}
                ${navItem('/admin/admin-harga.html', 'harga', 'Estimasi Harga Bahan', '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>')}
                ${navItem('/admin/admin-berita.html', 'berita', 'Berita Trending', '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v12a2 2 0 002 2zM4 8h14M8 12h6M8 16h6"/></svg>')}
            </nav>

            <div class="mt-8 pt-6 border-t border-white/10">
                <div class="text-[10px] tracking-[0.18em] text-emerald-300/60 font-semibold uppercase px-4 mb-2">Aplikasi User</div>
                <a href="/user/index.html" class="flex items-center space-x-3 px-4 py-2.5 rounded-full text-xs text-emerald-100/80 hover:bg-white/10 hover:text-white transition">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"/></svg>
                    <span>Kembali ke Beranda User</span>
                </a>
            </div>
        </div>

        <div class="p-5 border-t border-white/10 flex items-center space-x-3">
            <div class="w-9 h-9 rounded-full bg-emerald-200 text-[#053D29] flex items-center justify-center font-bold text-sm">A</div>
            <div>
                <div class="text-xs font-bold text-white">Admin Olahin</div>
                <div class="text-[10px] text-emerald-300/70">Super Administrator</div>
            </div>
        </div>
    </aside>`;
}

function showAdminAlert(message, isError = false) {
    const box = document.getElementById('adminAlert');
    const text = document.getElementById('adminAlertText');
    if (!box || !text) return;

    box.className = isError
        ? 'p-4 rounded-2xl text-sm font-medium flex items-center justify-between bg-red-100 text-red-800 border border-red-200 shadow-sm'
        : 'p-4 rounded-2xl text-sm font-medium flex items-center justify-between bg-emerald-100 text-emerald-800 border border-emerald-200 shadow-sm';
    text.innerText = message;
    box.classList.remove('hidden');
}
