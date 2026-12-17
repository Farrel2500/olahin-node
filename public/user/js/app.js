// Shared utilities & navbar for Olahin HTML + Node.js

function formatRupiah(num) {
    return Number(num || 0).toLocaleString('id-ID');
}

function getCurrentMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

async function initNavbar(activePage) {
    const navEl = document.getElementById('navbar');
    if (!navEl) return;

    let userText = 'Farrel (Demo)';
    let loggedIn = false;
    try {
        const res = await fetch('/api/auth/me');
        const data = await res.json();
        if (data.user) {
            userText = data.user.username;
            loggedIn = data.loggedIn;
        }
    } catch (e) {}

    const linkClass = (page) =>
        activePage === page
            ? 'text-[#FF7A00] font-bold border-b-2 border-[#FF7A00] pb-1'
            : 'text-gray-600 hover:text-[#FF7A00] font-medium transition pb-1';

    navEl.innerHTML = `
    <nav class="bg-white border-b border-gray-100 sticky top-0 z-40">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="flex justify-between h-16 items-center">
                <div class="flex items-center space-x-8">
                    <a href="/user/index.html" class="flex items-center space-x-2">
                        <span class="text-2xl font-black text-[#FF7A00]">Olahin'</span>
                    </a>
                    <div class="hidden md:flex items-center space-x-6 text-sm">
                        <a href="/user/index.html" class="${linkClass('beranda')}">Beranda</a>
                        <a href="/user/resep.html" class="${linkClass('resep')}">Resep</a>
                        <a href="/user/anggaran.html" class="${linkClass('anggaran')}">Anggaran</a>
                        <a href="/user/stok.html" class="${linkClass('stok')}">Kelola Bahan</a>
                        <a href="/admin/admin.html" class="text-emerald-700 hover:text-emerald-900 font-semibold transition pb-1">Admin</a>
                    </div>
                </div>
                <div class="flex items-center space-x-4">
                    <span class="text-sm font-medium text-gray-700 hidden sm:inline">${userText}</span>
                    ${loggedIn
                        ? `<button onclick="logoutUser()" class="text-xs px-3 py-1.5 rounded-full border border-gray-300 text-gray-600 hover:bg-gray-50 transition">Logout</button>`
                        : `<a href="/user/login.html" class="text-xs px-4 py-1.5 rounded-full bg-[#FF7A00] text-white font-semibold hover:bg-[#e06b00] transition">Login</a>`
                    }
                </div>
            </div>
        </div>
    </nav>`;
}

async function logoutUser() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/user/login.html';
}
