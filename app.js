const SUPABASE_URL = 'https://qzzdheolaekmbhwogjel.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_nRJrYQGI6y0nUqYK9C9G5A_18d80btt';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// กำหนดบัญชีผู้ดูแลระบบ (Admin Credentials)
const ADMIN_LOGIN_EMAIL = 'test';
const ADMIN_LOGIN_PASS = '1234';
let isAdminAuthenticated = sessionStorage.getItem('aura_is_admin') === 'true';

let showtimesData = [];
let concessionsData = [];
let allCustomersData = [];
let activeCustomerCoupons = [];
let activeCustomerObj = null; // null = ลูกค้าทั่วไป (ไม่ใช่สมาชิก)

const MOVIE_POSTERS = {
  1: 'https://i.pinimg.com/736x/42/bb/ba/42bbbaefd687903bc80b02c014e64a5b.jpg',
  2: 'https://i.pinimg.com/736x/a5/db/1c/a5db1c46a01a5e26115ed1690d95bbd4.jpg',
  3: 'https://i.pinimg.com/736x/fc/64/f4/fc64f4ef0381331d52a80b204ce75749.jpg',
  4: 'https://i.pinimg.com/1200x/2b/74/6b/2b746bc85973887c1cdc4da17a1a03f0.jpg',
  5: 'https://i.pinimg.com/736x/ff/f6/bf/fff6bf99bc04449c9b65a16402ebf743.jpg',
  6: 'https://i.pinimg.com/1200x/d3/5c/c8/d35cc8fe1a80b13da3799e4e0dd435b9.jpg',
  7: 'https://i.pinimg.com/1200x/fa/8c/80/fa8c80b1695d091d62efef11ef07d9de.jpg',
  8: 'https://i.pinimg.com/736x/ca/00/2e/ca002e2a376766389d00d71a7c750504.jpg',
  9: 'https://i.pinimg.com/1200x/4f/80/a3/4f80a372b6e7d4b9d7197c50583f3619.jpg',
  10: 'https://i.pinimg.com/1200x/8e/78/6f/8e786f9347cb239f46f174ab1f521df9.jpg'
};

// สถานะการสนทนาจองตั๋วในแชตบอท
let botBookingState = {
  step: 'IDLE',
  movie: null,
  date: null,
  time: null,
  hall: 'THEATRE 1 (IMAX LASER)',
  seats: [],
  seatTotal: 0,
  selectedCoupon: null,
  finalPrice: 0
};

let botSelectedTempSeats = [];
let botCancelPendingId = null;
let botModifyBookingObj = null;
let botCandidateCancelList = [];

window.addEventListener('DOMContentLoaded', async () => {
  await loadUserPortal();
  applyRoleAccessControl();
  resetNongGrandChat();
  if (isAdminAuthenticated) {
    loadDashboardViews();
    loadProductsCRUD();
    initAnalyticsFilters();
    renderAdminAnalytics();
  }
});

// ซิงก์ข้อมูลอัตโนมัติเมื่อผู้ใช้สลับแท็บกลับมาจากหน้าห้าง mall.html
window.addEventListener('focus', () => {
  refreshCinemaLoyalty(true);
});

supabaseClient.auth.onAuthStateChange((event, session) => {
  if (isAdminAuthenticated) return;
  if (session && session.user?.email) {
    const matched = allCustomersData.find(c => c.email.toLowerCase() === session.user.email.toLowerCase());
    if (matched) {
      updateActiveCustomerState(matched.customer_id);
    }
    updateAuthNavbarUI(session.user.email, false);
    toggleAuthModal(false);
    syncActiveCustomerCoupons();
    loadBookingHistory();
  }
});

// ==========================================
// 1. ระบบควบคุมสิทธิ์ (Admin Access Control: test / 1234) & Login
// ==========================================
function updateAuthNavbarUI(labelText, isAdmin) {
  const btnOpenAuth = document.getElementById('btn-open-auth');
  const loggedInBox = document.getElementById('user-logged-in-box');
  const badge = document.getElementById('user-badge');

  if (labelText) {
    if (btnOpenAuth) btnOpenAuth.classList.add('hidden');
    if (loggedInBox) loggedInBox.classList.remove('hidden');
    if (badge) {
      badge.textContent = isAdmin ? `🛡️ Admin (${labelText})` : `👤 ${labelText}`;
    }
  } else {
    if (btnOpenAuth) btnOpenAuth.classList.remove('hidden');
    if (loggedInBox) loggedInBox.classList.add('hidden');
  }
}

function applyRoleAccessControl() {
  const btnAdminView = document.getElementById('btn-admin-view');
  const topCustSelect = document.getElementById('cinema-customer-select');
  const topCustLabel = document.getElementById('current-user-display-name');
  const botCustSelect = document.getElementById('bot-customer-select');
  const botCustLabel = document.getElementById('bot-user-display-name');

  if (isAdminAuthenticated) {
    if (btnAdminView) btnAdminView.classList.remove('hidden');
    if (topCustSelect) topCustSelect.classList.remove('hidden');
    if (topCustLabel) topCustLabel.classList.add('hidden');
    if (botCustSelect) botCustSelect.classList.remove('hidden');
    if (botCustLabel) botCustLabel.classList.add('hidden');
    updateAuthNavbarUI(ADMIN_LOGIN_EMAIL, true);
  } else {
    if (btnAdminView) btnAdminView.classList.add('hidden');
    if (topCustSelect) topCustSelect.classList.add('hidden');
    if (topCustLabel) topCustLabel.classList.remove('hidden');
    if (botCustSelect) botCustSelect.classList.add('hidden');
    if (botCustLabel) botCustLabel.classList.remove('hidden');

    switchRole('user');
    if (!activeCustomerObj) {
      updateAuthNavbarUI(null, false);
    }
  }
}

function toggleAuthModal(show) {
  const modal = document.getElementById('auth-modal');
  const msg = document.getElementById('auth-msg');
  if (msg) msg.textContent = '';
  if (show) modal.classList.remove('hidden');
  else modal.classList.add('hidden');
}

function toggleBotModal() {
  const modal = document.getElementById('bot-modal');
  modal.classList.toggle('hidden');
  if (!modal.classList.contains('hidden')) {
    refreshCinemaLoyalty(true);
  }
}

function switchRole(role) {
  if (role === 'admin' && !isAdminAuthenticated) {
    toggleAuthModal(true);
    const msg = document.getElementById('auth-msg');
    if (msg) {
      msg.className = 'text-xs text-center text-amber-400 mt-2';
      msg.textContent = 'กรุณาเข้าสู่ระบบผู้ดูแลระบบ (Admin) ก่อนเข้าใช้งานหลังบ้าน';
    }
    return;
  }

  const viewUser = document.getElementById('view-user');
  const viewAdmin = document.getElementById('view-admin');
  const btnUser = document.getElementById('btn-user-view');
  const btnAdmin = document.getElementById('btn-admin-view');

  if (role === 'user') {
    viewUser.classList.remove('hidden');
    viewAdmin.classList.add('hidden');
    btnUser.className = 'px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold transition cursor-pointer';
    btnAdmin.className = `${isAdminAuthenticated ? '' : 'hidden '}px-3.5 py-1.5 rounded-lg text-slate-300 hover:bg-slate-700 font-medium transition cursor-pointer`;
  } else {
    viewUser.classList.add('hidden');
    viewAdmin.classList.remove('hidden');
    btnAdmin.className = 'px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold transition cursor-pointer';
    btnUser.className = 'px-3.5 py-1.5 rounded-lg text-slate-300 hover:bg-slate-700 font-medium transition cursor-pointer';
    loadDashboardViews();
    loadProductsCRUD();
    initAnalyticsFilters();
    renderAdminAnalytics();
  }
}

async function handleRegister() {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value.trim();
  const msg = document.getElementById('auth-msg');

  const { error } = await supabaseClient.auth.signUp({ email, password });
  if (error) {
    msg.className = 'text-xs text-center text-rose-400 mt-2';
    msg.textContent = 'สมัครไม่สำเร็จ: ' + error.message;
  } else {
    msg.className = 'text-xs text-center text-emerald-400 mt-2';
    msg.textContent = 'สมัครสมาชิกสำเร็จ! กดเข้าสู่ระบบได้เลย';
  }
}

async function handleLogin() {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value.trim();
  const msg = document.getElementById('auth-msg');

  // 1. ตรวจสอบบัญชีผู้ดูแลระบบ (Admin: test / 1234)
  if (email === ADMIN_LOGIN_EMAIL && password === ADMIN_LOGIN_PASS) {
    isAdminAuthenticated = true;
    sessionStorage.setItem('aura_is_admin', 'true');
    toggleAuthModal(false);
    applyRoleAccessControl();
    resetNongGrandChat();
    switchRole('admin');
    return;
  }

  // 2. ตรวจสอบบัญชีลูกค้าสมาชิกจากตาราง customer_profiles หรือ Supabase Auth
  const matchedMember = allCustomersData.find(c => c.email.toLowerCase() === email.toLowerCase());
  if (matchedMember && password === '1234') {
    isAdminAuthenticated = false;
    sessionStorage.removeItem('aura_is_admin');
    updateActiveCustomerState(matchedMember.customer_id);
    updateAuthNavbarUI(matchedMember.full_name, false);
    toggleAuthModal(false);
    applyRoleAccessControl();
    await syncActiveCustomerCoupons();
    loadBookingHistory();
    resetNongGrandChat();
    return;
  }

  const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    msg.className = 'text-xs text-center text-rose-400 mt-2';
    msg.textContent = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  } else if (data?.user) {
    isAdminAuthenticated = false;
    sessionStorage.removeItem('aura_is_admin');
    if (matchedMember) updateActiveCustomerState(matchedMember.customer_id);
    updateAuthNavbarUI(data.user.email, false);
    toggleAuthModal(false);
    applyRoleAccessControl();
    await syncActiveCustomerCoupons();
    loadBookingHistory();
    resetNongGrandChat();
  }
}

async function handleLogout() {
  isAdminAuthenticated = false;
  sessionStorage.removeItem('aura_is_admin');
  localStorage.removeItem('aura_active_customer_id');
  activeCustomerObj = null;
  try {
    await supabaseClient.auth.signOut();
  } catch (_) { }

  updateActiveCustomerState('GUEST');
  updateAuthNavbarUI(null, false);
  applyRoleAccessControl();
  await syncActiveCustomerCoupons();
  loadBookingHistory();
  resetNongGrandChat();
}

// ==========================================
// 2. ระบบซิงก์สมาชิก & คูปองที่แลกจากห้าง Aura (Cross-System Loyalty)
// ==========================================
async function loadCustomersAndLoyalty() {
  const { data: custs } = await supabaseClient
    .from('customer_profiles')
    .select('*, membership_tiers(*)')
    .order('customer_id', { ascending: true });
  allCustomersData = custs || [];

  const savedCustomerId = isAdminAuthenticated
    ? (localStorage.getItem('aura_active_customer_id') || '1')
    : (localStorage.getItem('aura_active_customer_id') || 'GUEST');

  populateCinemaCustomerDropdowns(savedCustomerId);
  await syncActiveCustomerCoupons();
}

function populateCinemaCustomerDropdowns(selectedVal) {
  const topSel = document.getElementById('cinema-customer-select');
  const botSel = document.getElementById('bot-customer-select');

  const optionsHtml = isAdminAuthenticated
    ? `
      <option value="GUEST">👤 ลูกค้าทั่วไป (ไม่ใช่สมาชิก Aura)</option>
      ${allCustomersData.map(c => `
        <option value="${c.customer_id}">
          👑 #${c.customer_id} ${c.full_name} (${c.membership_tiers?.tier_name || 'Member'})
        </option>
      `).join('')}
    `
    : `<option value="GUEST">👤 ลูกค้าทั่วไป (ยังไม่เข้าสู่ระบบ)</option>`;

  if (topSel) {
    topSel.innerHTML = optionsHtml;
    topSel.value = selectedVal;
  }
  if (botSel) {
    botSel.innerHTML = optionsHtml;
    botSel.value = selectedVal;
  }
  updateActiveCustomerState(selectedVal);
}

function updateActiveCustomerState(val) {
  if (!isAdminAuthenticated && val !== 'GUEST' && !activeCustomerObj) {
    val = 'GUEST';
  }

  localStorage.setItem('aura_active_customer_id', String(val));
  const topSel = document.getElementById('cinema-customer-select');
  const botSel = document.getElementById('bot-customer-select');
  const topLabel = document.getElementById('current-user-display-name');
  const botLabel = document.getElementById('bot-user-display-name');

  if (topSel) topSel.value = String(val);
  if (botSel) botSel.value = String(val);

  if (val === 'GUEST' || !val) {
    activeCustomerObj = null;
    if (topLabel) topLabel.textContent = '👤 ลูกค้าทั่วไป (ยังไม่เข้าสู่ระบบ)';
    if (botLabel) botLabel.textContent = 'ลูกค้าทั่วไป';
  } else {
    activeCustomerObj = allCustomersData.find(c => String(c.customer_id) === String(val)) || null;
    if (activeCustomerObj) {
      if (topLabel) topLabel.textContent = `👑 ${activeCustomerObj.full_name}`;
      if (botLabel) botLabel.textContent = activeCustomerObj.full_name;
    } else {
      if (topLabel) topLabel.textContent = '👤 ลูกค้าทั่วไป (ยังไม่เข้าสู่ระบบ)';
      if (botLabel) botLabel.textContent = 'ลูกค้าทั่วไป';
    }
  }
}

async function handleCinemaCustomerChange(val) {
  if (!isAdminAuthenticated) return;
  updateActiveCustomerState(val);
  await syncActiveCustomerCoupons();
  loadBookingHistory();
  resetNongGrandChat();
}

async function refreshCinemaLoyalty(silent = false) {
  const { data: custs } = await supabaseClient
    .from('customer_profiles')
    .select('*, membership_tiers(*)')
    .order('customer_id', { ascending: true });
  if (custs) allCustomersData = custs;

  const currentVal = localStorage.getItem('aura_active_customer_id') || 'GUEST';
  updateActiveCustomerState(currentVal);
  await syncActiveCustomerCoupons();

  if (!silent) {
    alert(`อัปเดตสิทธิ์สมาชิกและคูปองเรียบร้อยแล้ว!
แต้มคงเหลือ: ${activeCustomerObj ? activeCustomerObj.current_points : 0} PTS | คูปองพร้อมใช้: ${activeCustomerCoupons.length} ใบ`);
  }
}

// ดึงเฉพาะคูปองของลูกค้าที่กำลังใช้งาน และยังไม่ถูกใช้ (is_used = false) เท่านั้น!
async function syncActiveCustomerCoupons() {
  const tierBadge = document.getElementById('member-tier-badge');
  const ptsEl = document.getElementById('member-points');
  const countEl = document.getElementById('member-coupon-count');
  const botPill = document.getElementById('bot-member-status-pill');
  const bookCouponSel = document.getElementById('book-coupon');
  const step4Hint = document.getElementById('step4-coupon-hint');

  if (!activeCustomerObj) {
    activeCustomerCoupons = [];
    if (tierBadge) tierBadge.textContent = 'Guest Mode';
    if (ptsEl) ptsEl.textContent = '0 PTS';
    if (countEl) countEl.textContent = '0 ใบ';
    if (botPill) botPill.textContent = 'ไม่ได้สะสมแต้ม';
    if (bookCouponSel) {
      bookCouponSel.innerHTML = `<option value="0" data-discount="0">-- ลูกค้าทั่วไป (ไม่มีคูปองส่วนลด) --</option>`;
    }
    if (step4Hint) {
      step4Hint.textContent = 'คุณกำลังใช้งานในโหมดลูกค้าทั่วไป (ไม่ได้รับแต้มสะสม 50 บาท = 1 คะแนน)';
    }
    calculateFinalCheckout();
    return;
  }

  const { data: cp } = await supabaseClient
    .from('customer_coupons')
    .select('coupon_id, coupon_code, is_used, mall_campaigns(title, discount_value)')
    .eq('customer_id', activeCustomerObj.customer_id)
    .eq('is_used', false)
    .order('coupon_id', { ascending: false });

  activeCustomerCoupons = cp || [];

  const tierName = activeCustomerObj.membership_tiers?.tier_name || 'Classic';
  const pts = Number(activeCustomerObj.current_points || 0);

  if (tierBadge) tierBadge.textContent = `${tierName} Tier`;
  if (ptsEl) ptsEl.textContent = `${pts.toLocaleString()} PTS`;
  if (countEl) countEl.textContent = `${activeCustomerCoupons.length} ใบ`;
  if (botPill) botPill.textContent = `${pts.toLocaleString()} PTS • คูปอง ${activeCustomerCoupons.length} ใบ`;

  if (bookCouponSel) {
    if (activeCustomerCoupons.length === 0) {
      bookCouponSel.innerHTML = `<option value="0" data-discount="0">-- ยังไม่มีคูปอง (ไปกดใช้แต้มแลกที่ห้าง Aura ก่อนนะ) --</option>`;
      if (step4Hint) {
        step4Hint.innerHTML = `💡 คุณมี <strong>${pts.toLocaleString()} PTS</strong> สามารถข้ามไปกดแลกคูปองส่วนลดที่ <a href="mall.html#section-campaigns" class="text-amber-400 underline">ห้าง Aura Avenue</a> แล้วกลับมากด "ซิงก์สิทธิ์" เพื่อใช้ลดราคาได้เลย!`;
      }
    } else {
      bookCouponSel.innerHTML = `<option value="0" data-discount="0">-- ไม่ใช้คูปองส่วนลด --</option>` +
        activeCustomerCoupons.map(c => `<option value="${c.coupon_id}" data-discount="${c.mall_campaigns?.discount_value || 0}">🎟️ ${c.coupon_code}: ${c.mall_campaigns?.title} (-${c.mall_campaigns?.discount_value} THB)</option>`).join('');
      if (step4Hint) {
        step4Hint.textContent = `✨ พบคูปองที่แลกมาจากห้าง Aura พร้อมใช้งาน ${activeCustomerCoupons.length} ใบ`;
      }
    }
  }
  calculateFinalCheckout();
}

// ==========================================
// 3. ฝั่งลูกค้า: Wizard 4 ขั้นตอนแบบ CINE MALL
// ==========================================
let allMoviesData = [];
let selectedMovieObj = null;
let selectedDate = null;
let selectedShowtimeObj = null;
let selectedSeats = [];

async function loadUserPortal() {
  const { data: movies } = await supabaseClient.from('movies').select('*').order('movie_id', { ascending: true });
  allMoviesData = movies || [];

  const { data: st } = await supabaseClient
    .from('showtimes')
    .select('showtime_id, movie_id, show_date, start_time, base_price, cinema_halls(name, hall_type)')
    .order('show_date')
    .order('start_time');
  showtimesData = st || [];

  const { data: cc } = await supabaseClient.from('concession_items').select('*');
  concessionsData = cc || [];
  document.getElementById('book-concession').innerHTML = `<option value="0" data-price="0">-- ไม่รับชุดป๊อปคอร์น/เครื่องดื่ม --</option>` +
    concessionsData.map(c => `<option value="${c.item_id}" data-price="${c.price}">🍿 ${c.name} (+${c.price} THB)</option>`).join('');

  await loadCustomersAndLoyalty();
  renderMoviesGrid();
  loadBookingHistory();
  initAnalyticsFilters();
}

function goToStep(step) {
  [1, 2, 3, 4].forEach(s => {
    document.getElementById(`wizard-step-${s}`).classList.add('hidden');
  });
  document.getElementById(`wizard-step-${step}`).classList.remove('hidden');

  const stepBar = document.getElementById('booking-step-bar');
  if (step === 1) {
    stepBar.classList.add('hidden');
  } else {
    stepBar.classList.remove('hidden');
    [2, 3, 4].forEach(tab => {
      const el = document.getElementById(`step-tab-${tab}`);
      if (tab === step) {
        el.className = 'py-3 bg-white text-slate-950 font-extrabold cursor-pointer transition';
      } else if (tab < step) {
        el.className = 'py-3 bg-zinc-800 text-amber-400 font-bold cursor-pointer transition';
      } else {
        el.className = 'py-3 bg-zinc-900 text-zinc-500 transition';
      }
    });
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function getMoviePosterUrl(movieId) {
  const numId = Number(movieId);
  if (MOVIE_POSTERS[numId]) return MOVIE_POSTERS[numId];
  const keys = Object.keys(MOVIE_POSTERS);
  const fallbackKey = keys[(numId - 1) % keys.length] || 1;
  return MOVIE_POSTERS[fallbackKey];
}

function renderMoviesGrid() {
  const grid = document.getElementById('movie-poster-grid');
  grid.innerHTML = allMoviesData.map(m => {
    const imgUrl = getMoviePosterUrl(m.movie_id);
    const isComingSoon = m.release_date && m.release_date > '2026-11-18';
    return `
      <div onclick="openMovieShowtimes(${m.movie_id})" class="group cursor-pointer space-y-2.5">
        <div class="relative rounded-xl overflow-hidden border border-zinc-800 group-hover:border-amber-400 transition shadow-lg">
          <img src="${imgUrl}" alt="${m.title}" class="w-full h-72 object-cover group-hover:scale-105 transition duration-300" />
          ${isComingSoon ? '<span class="absolute top-2.5 right-2.5 bg-rose-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow">COMING SOON</span>' : ''}
          <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-end p-3">
            <span class="w-full text-center bg-amber-500 text-slate-950 font-bold text-xs py-2 rounded-lg">เลือกรอบฉาย</span>
          </div>
        </div>
        <div class="space-y-1">
          <div class="text-[11px] font-bold text-amber-400 tracking-wider uppercase">${m.release_date || '16 NOV 2026'}</div>
          <h3 class="font-bold text-sm text-white group-hover:text-amber-400 transition line-clamp-1">${m.title}</h3>
          <div class="flex items-center gap-1.5 pt-0.5">
            <span class="bg-zinc-800 text-zinc-300 text-[10px] px-2 py-0.5 rounded-full">${m.age_rating || 'PG-13'}</span>
            <span class="bg-zinc-800 text-zinc-300 text-[10px] px-2 py-0.5 rounded-full">${m.duration_min} นาที</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function openMovieShowtimes(movieId) {
  selectedMovieObj = allMoviesData.find(m => m.movie_id === movieId);
  if (!selectedMovieObj) return;

  const imgUrl = getMoviePosterUrl(movieId);
  document.getElementById('step2-poster').src = imgUrl;
  document.getElementById('step2-release').textContent = selectedMovieObj.release_date || '16 November 2026';
  document.getElementById('step2-title').textContent = selectedMovieObj.title;
  document.getElementById('step2-rating').textContent = selectedMovieObj.age_rating || 'PG-13';
  document.getElementById('step2-duration').textContent = `🕒 ${selectedMovieObj.duration_min} นาที`;

  const movieShowtimes = showtimesData.filter(s => s.movie_id === movieId);
  const dates = [...new Set(movieShowtimes.map(s => s.show_date))];
  selectedDate = dates[0] || null;

  renderDateAndSlots(movieId);
  goToStep(2);
}

function renderDateAndSlots(movieId) {
  const consecutiveDates = [
    { date: '2026-11-21', dayName: 'SAT', dayNum: '21' },
    { date: '2026-11-22', dayName: 'SUN', dayNum: '22' },
    { date: '2026-11-23', dayName: 'MON', dayNum: '23' },
    { date: '2026-11-24', dayName: 'TUE', dayNum: '24' },
    { date: '2026-11-25', dayName: 'WED', dayNum: '25' },
    { date: '2026-11-26', dayName: 'THU', dayNum: '26' },
    { date: '2026-11-27', dayName: 'FRI', dayNum: '27' }
  ];

  if (!selectedDate || !consecutiveDates.some(d => d.date === selectedDate)) {
    selectedDate = consecutiveDates[0].date;
  }

  const dateContainer = document.getElementById('date-pills-container');
  dateContainer.innerHTML = consecutiveDates.map(d => {
    const active = d.date === selectedDate;
    return `
      <button type="button" onclick="changeShowDate(${movieId}, '${d.date}')"
        class="w-16 h-16 shrink-0 rounded-xl border flex flex-col items-center justify-center transition cursor-pointer ${active ? 'bg-zinc-900 border-amber-400 text-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.3)]' : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-600'}">
        <span class="text-[10px] font-semibold uppercase">${d.dayName}</span>
        <span class="text-lg font-extrabold">${d.dayNum}</span>
      </button>
    `;
  }).join('');

  const halls = [
    { id: 1, name: 'THEATRE 1 (IMAX LASER)', sound: 'EN/TH' },
    { id: 2, name: 'THEATRE 2 (4DX)', sound: 'TH' },
    { id: 3, name: 'THEATRE 3 (STANDARD)', sound: 'EN/TH' }
  ];
  const timePools = [
    ['11:00', '14:30', '18:10'],
    ['12:15', '16:00'],
    ['13:30', '17:45', '21:15'],
    ['15:20'],
    ['10:45', '19:30', '22:10']
  ];

  const dbShowtimeId = showtimesData.find(s => s.movie_id === movieId)?.showtime_id || showtimesData[0]?.showtime_id || 1;

  document.getElementById('showtime-slots-container').innerHTML = halls.map((hall, idx) => {
    const poolIndex = (movieId + idx + parseInt(selectedDate.slice(-2))) % timePools.length;
    const count = ((movieId + hall.id + parseInt(selectedDate.slice(-1))) % 3) + 1;
    const times = timePools[poolIndex].slice(0, count);

    return `
      <div class="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-5 space-y-3">
        <div class="flex items-center gap-3 text-xs">
          <span class="font-extrabold text-sm text-white uppercase tracking-wider">${hall.name}</span>
          <span class="text-zinc-500">|</span>
          <span class="text-zinc-300">🔊 ${hall.sound}</span>
          <span class="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[10px] font-bold">${selectedMovieObj.age_rating || 'PG-13'}</span>
        </div>
        <div class="flex flex-wrap gap-3 pt-1">
          ${times.map(t => `
            <button type="button" onclick="openCustomSeatSelection(${dbShowtimeId}, '${hall.name}', '${selectedDate}', '${t}')"
              class="bg-white hover:bg-amber-400 text-slate-950 font-extrabold px-6 py-2.5 rounded-lg text-sm transition cursor-pointer shadow">
              ${t}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function openCustomSeatSelection(showtimeId, hallName, showDate, startTime) {
  selectedShowtimeObj = {
    showtime_id: showtimeId,
    show_date: showDate,
    start_time: startTime,
    cinema_halls: { name: hallName }
  };
  selectedSeats = [];

  const imgUrl = getMoviePosterUrl(selectedMovieObj.movie_id);
  document.getElementById('step3-poster').src = imgUrl;
  document.getElementById('step3-title').textContent = selectedMovieObj.title;
  document.getElementById('step3-duration').textContent = `🕒 ${selectedMovieObj.duration_min} นาที`;
  document.getElementById('step3-rating').textContent = selectedMovieObj.age_rating || 'PG-13';
  document.getElementById('step3-date').textContent = showDate;
  document.getElementById('step3-hall').textContent = hallName;
  document.getElementById('step3-time').textContent = startTime;

  renderMajorSeatMap();
  updateStep3Summary();
  goToStep(3);
}

function changeShowDate(movieId, d) {
  selectedDate = d;
  renderDateAndSlots(movieId);
}

function getSlotKey(movieId, showDate, startTime, hallName) {
  return `booked_${movieId}_${showDate}_${startTime}_${hallName}`;
}

function renderMajorSeatMap() {
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const cols = 14;

  const slotKey = getSlotKey(
    selectedMovieObj?.movie_id,
    selectedShowtimeObj?.show_date,
    selectedShowtimeObj?.start_time,
    selectedShowtimeObj?.cinema_halls?.name
  );
  const occupiedSeats = JSON.parse(localStorage.getItem(slotKey) || '[]');

  const gridEl = document.getElementById('seat-map-grid');
  if (!gridEl) return;

  gridEl.innerHTML = rows.map(row => {
    const isPremium = ['F', 'G', 'H'].includes(row);
    const price = isPremium ? 340 : 260;
    const type = isPremium ? 'Premium (ไกลจอ)' : 'Normal (ใกล้จอ)';

    let rowHtml = `<div class="flex items-center justify-between gap-2">
      <span class="w-5 text-xs font-bold text-zinc-400 text-center">${row}</span>
      <div class="flex gap-1.5 justify-center flex-1">`;

    for (let c = 1; c <= cols; c++) {
      const code = `${row}${c}`;
      const isOccupied = occupiedSeats.includes(code);
      const isPicked = selectedSeats.some(s => s.code === code);

      if (isOccupied) {
        rowHtml += `<div class="w-6 h-6 rounded-full bg-zinc-800 border border-zinc-600 text-zinc-400 text-[10px] flex items-center justify-center cursor-not-allowed" title="ไม่ว่าง (ชำระเงินแล้ว)">👤</div>`;
      } else if (isPicked) {
        rowHtml += `<button type="button" onclick="toggleMajorSeat('${code}', '${type}', ${price})"
          class="w-6 h-6 rounded-full bg-[#d4af37] text-slate-950 font-black text-xs flex items-center justify-center shadow ring-2 ring-white cursor-pointer" title="${code} (${price}฿)">✓</button>`;
      } else {
        rowHtml += `<button type="button" onclick="toggleMajorSeat('${code}', '${type}', ${price})"
          class="w-6 h-6 rounded-t-md ${isPremium ? 'bg-amber-600/80 hover:bg-amber-400' : 'bg-red-700 hover:bg-red-500'} text-white text-[9px] font-bold flex items-center justify-center transition cursor-pointer" title="${code} - ${type} (${price}฿)">💺</button>`;
      }
    }

    rowHtml += `</div><span class="w-5 text-xs font-bold text-zinc-400 text-center">${row}</span></div>`;
    return rowHtml;
  }).join('');
}

function toggleMajorSeat(code, type, price) {
  const idx = selectedSeats.findIndex(s => s.code === code);
  if (idx >= 0) selectedSeats.splice(idx, 1);
  else selectedSeats.push({ code, type, price });

  renderMajorSeatMap();
  updateStep3Summary();
}

function updateStep3Summary() {
  const seatNames = selectedSeats.map(s => s.code).join(', ');
  const total = selectedSeats.reduce((sum, s) => sum + s.price, 0);
  document.getElementById('step3-seats').textContent = seatNames || '-';
  document.getElementById('step3-price').textContent = total.toLocaleString();
}

async function proceedToCheckout() {
  if (selectedSeats.length === 0) {
    alert('กรุณาคลิกเลือกที่นั่งบนผังโรงภาพยนตร์อย่างน้อย 1 ที่นั่งก่อนครับ');
    return;
  }
  await syncActiveCustomerCoupons();
  calculateFinalCheckout();
  goToStep(4);
}

function calculateFinalCheckout() {
  const seatTotal = selectedSeats.reduce((sum, s) => sum + s.price, 0);
  const ccSelect = document.getElementById('book-concession');
  const cpSelect = document.getElementById('book-coupon');

  const snackPrice = Number(ccSelect?.options[ccSelect.selectedIndex]?.dataset.price || 0);
  const discount = Number(cpSelect?.options[cpSelect.selectedIndex]?.dataset.discount || 0);
  const finalAmount = Math.max(0, (seatTotal + snackPrice) - discount);

  if (document.getElementById('step4-seat-list')) {
    document.getElementById('step4-seat-list').textContent = selectedSeats.map(s => s.code).join(', ');
    document.getElementById('calc-seat-price').textContent = seatTotal;
    document.getElementById('calc-snack-price').textContent = snackPrice;
    document.getElementById('calc-discount').textContent = discount;
    document.getElementById('calc-final').textContent = finalAmount;
  }
}

function recordBookingChannelLog(entry) {
  const logs = JSON.parse(localStorage.getItem('aura_booking_channel_logs') || '[]');
  logs.unshift({
    status: 'CONFIRMED',
    ...entry,
    created_at: new Date().toISOString()
  });
  localStorage.setItem('aura_booking_channel_logs', JSON.stringify(logs));
}

async function awardAuraPointsForPurchase(customerObj, netAmount, bookingId) {
  if (!customerObj) return 0;
  const earnedPts = Math.floor(Number(netAmount) / 50);
  if (earnedPts <= 0) return 0;

  const newPoints = Number(customerObj.current_points || 0) + earnedPts;
  const newSpend = Number(customerObj.total_lifetime_spend || 0) + Number(netAmount);

  await supabaseClient
    .from('customer_profiles')
    .update({ current_points: newPoints, total_lifetime_spend: newSpend })
    .eq('customer_id', customerObj.customer_id);

  await supabaseClient.from('point_transactions').insert([{
    customer_id: customerObj.customer_id,
    points_change: earnedPts,
    transaction_type: 'TICKET_EARN',
    reference_id: `BK-${bookingId}`,
    description: `Earned from Grand Cineplex booking #BK-${bookingId} (50 THB = 1 PT)`
  }]);

  customerObj.current_points = newPoints;
  customerObj.total_lifetime_spend = newSpend;
  return earnedPts;
}

async function consumeMallCoupon(couponId, bookingId, discountApplied) {
  if (!couponId || Number(couponId) === 0) return;
  await supabaseClient
    .from('customer_coupons')
    .update({ is_used: true })
    .eq('coupon_id', Number(couponId));

  await supabaseClient.from('cinema_redemptions').insert([{
    booking_id: bookingId,
    coupon_id: Number(couponId),
    discount_applied: Number(discountApplied)
  }]);
}

async function submitUserBooking(e) {
  e.preventDefault();
  const seatTotal = Number(document.getElementById('calc-seat-price').textContent);
  const snackPrice = Number(document.getElementById('calc-snack-price').textContent);
  const discount = Number(document.getElementById('calc-discount').textContent);
  const finalAmount = Number(document.getElementById('calc-final').textContent);
  const couponId = Number(document.getElementById('book-coupon').value || 0);
  const custId = activeCustomerObj ? activeCustomerObj.customer_id : 1;

  const { data, error } = await supabaseClient.from('cinema_bookings').insert([{
    customer_id: custId,
    status: 'CONFIRMED',
    original_amount: seatTotal + snackPrice,
    discount_amount: discount,
    final_amount: finalAmount
  }]).select();

  if (error) {
    alert('เกิดข้อผิดพลาด: ' + error.message);
    return;
  }

  const bookingId = data?.[0]?.booking_id || Math.floor(100 + Math.random() * 900);
  const seatCodes = selectedSeats.map(s => s.code);

  if (couponId > 0) {
    await consumeMallCoupon(couponId, bookingId, discount);
  }

  const earnedPts = await awardAuraPointsForPurchase(activeCustomerObj, finalAmount, bookingId);

  const slotKey = getSlotKey(
    selectedMovieObj?.movie_id,
    selectedShowtimeObj?.show_date,
    selectedShowtimeObj?.start_time,
    selectedShowtimeObj?.cinema_halls?.name
  );
  const existingBooked = JSON.parse(localStorage.getItem(slotKey) || '[]');
  const updatedBooked = [...new Set([...existingBooked, ...seatCodes])];
  localStorage.setItem(slotKey, JSON.stringify(updatedBooked));

  recordBookingChannelLog({
    booking_id: bookingId,
    channel: 'WEB',
    customer_id: activeCustomerObj ? activeCustomerObj.customer_id : 'GUEST',
    customer_name: activeCustomerObj ? activeCustomerObj.full_name : 'ลูกค้าทั่วไป',
    movie_id: selectedMovieObj?.movie_id || 1,
    movie_title: selectedMovieObj?.title || 'Movie Ticket',
    show_date: selectedShowtimeObj?.show_date || '2026-11-21',
    start_time: selectedShowtimeObj?.start_time || '18:10',
    hall_name: selectedShowtimeObj?.cinema_halls?.name || 'THEATRE 1 (IMAX LASER)',
    seats: seatCodes,
    ticket_count: seatCodes.length,
    coupon_id: couponId || null,
    earned_points: earnedPts,
    final_amount: finalAmount
  });

  await syncActiveCustomerCoupons();

  const imgUrl = getMoviePosterUrl(selectedMovieObj?.movie_id);
  document.getElementById('ticket-poster').src = imgUrl;
  document.getElementById('ticket-movie').textContent = selectedMovieObj?.title || 'Movie Ticket';
  document.getElementById('ticket-date').textContent = selectedShowtimeObj?.show_date || '-';
  document.getElementById('ticket-time').textContent = `${selectedShowtimeObj?.start_time || '-'} น.`;
  document.getElementById('ticket-hall').textContent = selectedShowtimeObj?.cinema_halls?.name || 'Theatre 1';
  document.getElementById('ticket-seats').textContent = seatCodes.join(', ');
  document.getElementById('ticket-total').textContent = `${finalAmount} THB ${earnedPts > 0 ? `(+${earnedPts} PTS)` : ''}`;
  document.getElementById('ticket-id').textContent = bookingId;

  document.getElementById('eticket-modal').classList.remove('hidden');
  loadBookingHistory();
  if (isAdminAuthenticated) {
    loadDashboardViews();
    renderAdminAnalytics();
  }
}

function closeTicketModal() {
  document.getElementById('eticket-modal').classList.add('hidden');
  goToStep(1);
}

async function handleWebCancelBooking(bookingId) {
  if (!confirm(`ยืนยันการยกเลิกตั๋ว #BK-${bookingId} และคืนที่นั่งว่างใช่ไหมครับ?`)) return;
  const res = await cancelBookingById(bookingId);
  if (res && res.unauthorized) {
    alert(`ไม่สามารถยกเลิกตั๋ว #BK-${bookingId} ได้ เนื่องจากไม่ใช่รายการของบัญชีที่กำลังใช้งานอยู่ครับ`);
    return;
  }
  alert(`ยกเลิกตั๋ว #BK-${bookingId} และคืนที่นั่งเรียบร้อยแล้วครับ`);
}

async function loadBookingHistory() {
  const listDiv = document.getElementById('user-bookings-list');
  const channelLogs = JSON.parse(localStorage.getItem('aura_booking_channel_logs') || '[]');

  let bookings = [];
  if (activeCustomerObj) {
    const { data } = await supabaseClient
      .from('cinema_bookings')
      .select('*')
      .eq('customer_id', activeCustomerObj.customer_id)
      .order('booking_id', { ascending: false })
      .limit(6);
    bookings = data || [];
  } else {
    bookings = channelLogs
      .filter(l => l.customer_id === 'GUEST')
      .slice(0, 6)
      .map(l => ({
        booking_id: l.booking_id,
        status: l.status || 'CONFIRMED',
        original_amount: l.final_amount,
        discount_amount: 0,
        final_amount: l.final_amount
      }));
  }

  if (!bookings || bookings.length === 0) {
    listDiv.innerHTML = '<p class="text-zinc-400">ยังไม่มีประวัติการจองของบัญชีนี้</p>';
    return;
  }

  listDiv.innerHTML = bookings.map(b => {
    const matchedLog = channelLogs.find(l => Number(l.booking_id) === Number(b.booking_id));
    const isCancelled = b.status === 'CANCELLED' || matchedLog?.status === 'CANCELLED';
    const channelBadge = matchedLog?.channel === 'BOT'
      ? '<span class="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] px-2 py-0.5 rounded-full ml-1">🤖 BOT</span>'
      : '<span class="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] px-2 py-0.5 rounded-full ml-1">🌐 WEB</span>';

    return `
      <div class="p-3 border ${isCancelled ? 'border-rose-900/60 opacity-60' : 'border-zinc-800'} rounded-xl bg-zinc-950 flex justify-between items-center gap-2">
        <div>
          <div class="font-bold text-white">E-Ticket #${b.booking_id} <span class="${isCancelled ? 'text-rose-400' : 'text-emerald-400'}">[${isCancelled ? 'CANCELLED' : b.status}]</span> ${channelBadge}</div>
          <div class="text-zinc-400">${matchedLog ? `${matchedLog.movie_title} • ที่นั่ง ${matchedLog.seats.join(', ')}` : `เต็ม ${b.original_amount}฿ • ลด ${b.discount_amount}฿`}</div>
        </div>
        <div class="text-right space-y-1">
          <div class="font-extrabold text-sm text-amber-400">${b.final_amount} ฿</div>
          ${!isCancelled ? `<button type="button" onclick="handleWebCancelBooking(${b.booking_id})" class="text-[10px] bg-rose-950 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-700/60 px-2 py-0.5 rounded-md cursor-pointer transition">ยกเลิกตั๋ว</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

// ==========================================
// 4. ฝั่งแอดมิน: Dashboard Views, Channel Analytics & CRUD (Movies)
// ==========================================
function initAnalyticsFilters() {
  const dateSelect = document.getElementById('filter-stat-date');
  const movieSelect = document.getElementById('filter-stat-movie');
  if (!dateSelect || !movieSelect) return;

  const dates = ['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'];
  const currentDate = dateSelect.value;
  dateSelect.innerHTML = `<option value="ALL">ทุกวันที่ฉาย</option>` +
    dates.map(d => `<option value="${d}">${d}</option>`).join('');
  if (dates.includes(currentDate)) dateSelect.value = currentDate;

  const currentMovie = movieSelect.value;
  movieSelect.innerHTML = `<option value="ALL">ภาพยนตร์ทุกเรื่อง</option>` +
    allMoviesData.map(m => `<option value="${m.title}">${m.title}</option>`).join('');
  if (allMoviesData.some(m => m.title === currentMovie)) movieSelect.value = currentMovie;
}

function seedDefaultAnalyticsIfEmpty() {
  const existing = JSON.parse(localStorage.getItem('aura_booking_channel_logs') || '[]');
  if (existing.length > 0) return existing;

  const sampleLogs = [
    { booking_id: 28, channel: 'BOT', status: 'CONFIRMED', customer_id: 1, customer_name: 'Somchai Prasert', movie_id: 1, movie_title: 'Dune: Part Two', show_date: '2026-11-21', start_time: '18:10', hall_name: 'THEATRE 1 (IMAX LASER)', seats: ['D7', 'D8'], ticket_count: 2, earned_points: 10, final_amount: 520, created_at: '2026-11-17T10:15:00+07:00' },
    { booking_id: 29, channel: 'WEB', status: 'CONFIRMED', customer_id: 2, customer_name: 'Suda Wongsuwan', movie_id: 5, movie_title: 'The Batman Part II', show_date: '2026-11-21', start_time: '14:30', hall_name: 'THEATRE 2 (4DX)', seats: ['F5', 'F6'], ticket_count: 2, earned_points: 13, final_amount: 680, created_at: '2026-11-17T11:20:00+07:00' },
    { booking_id: 30, channel: 'BOT', status: 'CONFIRMED', customer_id: 3, customer_name: 'Anan Suksom', movie_id: 6, movie_title: 'Interstellar: 12th Anniversary Re-release', show_date: '2026-11-22', start_time: '18:10', hall_name: 'THEATRE 1 (IMAX LASER)', seats: ['G10'], ticket_count: 1, earned_points: 6, final_amount: 340, created_at: '2026-11-17T13:45:00+07:00' }
  ];
  localStorage.setItem('aura_booking_channel_logs', JSON.stringify(sampleLogs));
  return sampleLogs;
}

function renderAdminAnalytics() {
  if (!isAdminAuthenticated) return;
  const allLogs = seedDefaultAnalyticsIfEmpty();
  const fChannel = document.getElementById('filter-stat-channel')?.value || 'ALL';
  const fDate = document.getElementById('filter-stat-date')?.value || 'ALL';
  const fMovie = document.getElementById('filter-stat-movie')?.value || 'ALL';
  const fTime = document.getElementById('filter-stat-time')?.value || 'ALL';

  const filtered = allLogs.filter(item => {
    if (item.status === 'CANCELLED') return false;
    if (fChannel !== 'ALL' && item.channel !== fChannel) return false;
    if (fDate !== 'ALL' && item.show_date !== fDate) return false;
    if (fMovie !== 'ALL' && item.movie_title !== fMovie) return false;
    if (fTime !== 'ALL' && item.start_time !== fTime) return false;
    return true;
  });

  const totalCount = filtered.length;
  const botCount = filtered.filter(i => i.channel === 'BOT').length;
  const webCount = filtered.filter(i => i.channel === 'WEB').length;
  const totalRev = filtered.reduce((sum, i) => sum + Number(i.final_amount || 0), 0);
  const totalTickets = filtered.reduce((sum, i) => sum + Number(i.ticket_count || 1), 0);

  const botPct = totalCount > 0 ? Math.round((botCount / totalCount) * 100) : 0;
  const webPct = totalCount > 0 ? Math.round((webCount / totalCount) * 100) : 0;

  document.getElementById('stat-total-bookings').textContent = `${totalCount} รายการ`;
  document.getElementById('stat-total-revenue').textContent = `รายได้รวม ${totalRev.toLocaleString()} ฿`;
  document.getElementById('stat-bot-bookings').textContent = `${botCount} รายการ`;
  document.getElementById('stat-bot-pct').textContent = `คิดเป็น ${botPct}% ของยอดจองที่กรอง`;
  document.getElementById('stat-web-bookings').textContent = `${webCount} รายการ`;
  document.getElementById('stat-web-pct').textContent = `คิดเป็น ${webPct}% ของยอดจองที่กรอง`;
  document.getElementById('stat-total-tickets').textContent = `${totalTickets} ที่นั่ง`;

  const tableDiv = document.getElementById('admin-channel-logs-table');
  if (!filtered.length) {
    tableDiv.innerHTML = '<p class="text-xs text-slate-400 p-4">ไม่พบข้อมูลรายการจองตามเงื่อนไขตัวกรองที่เลือก</p>';
    return;
  }

  tableDiv.innerHTML = `
    <table class="min-w-full text-xs text-left border-collapse">
      <thead class="bg-slate-800 text-amber-300 uppercase">
        <tr>
          <th class="px-3.5 py-2.5">Booking ID</th>
          <th class="px-3.5 py-2.5">ช่องทาง</th>
          <th class="px-3.5 py-2.5">ภาพยนตร์</th>
          <th class="px-3.5 py-2.5">วันที่ฉาย</th>
          <th class="px-3.5 py-2.5">รอบฉาย</th>
          <th class="px-3.5 py-2.5">ที่นั่ง</th>
          <th class="px-3.5 py-2.5 text-right">ยอดสุทธิ (฿)</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-800 bg-slate-900/60">
        ${filtered.map(row => `
          <tr class="hover:bg-slate-800/70">
            <td class="px-3.5 py-2 font-mono font-bold text-white">#${row.booking_id}</td>
            <td class="px-3.5 py-2">
              ${row.channel === 'BOT'
      ? '<span class="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold text-[10px]">🤖 AI Chatbot</span>'
      : '<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold text-[10px]">🌐 Web UI</span>'}
            </td>
            <td class="px-3.5 py-2 font-semibold text-slate-100">${row.movie_title}</td>
            <td class="px-3.5 py-2 text-slate-300">${row.show_date}</td>
            <td class="px-3.5 py-2 text-amber-300 font-semibold">${row.start_time} น.</td>
            <td class="px-3.5 py-2 text-slate-200">${(row.seats || []).join(', ')} (${row.ticket_count} ใบ)</td>
            <td class="px-3.5 py-2 text-right font-extrabold text-amber-400">${Number(row.final_amount).toLocaleString()} ฿</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderHtmlTable(rows) {
  if (!rows || rows.length === 0) return '<p class="text-sm text-slate-400 p-4">ไม่พบข้อมูล</p>';
  const headers = Object.keys(rows[0]);
  let html = '<table class="min-w-full text-xs text-left border-collapse">';
  html += '<thead class="bg-slate-800 text-amber-300 font-semibold uppercase"><tr>';
  headers.forEach(h => html += `<th class="border-b border-slate-700 px-3.5 py-2.5">${h}</th>`);
  html += '</tr></thead><tbody class="divide-y divide-slate-800 bg-slate-900/60">';
  rows.forEach(row => {
    html += '<tr class="hover:bg-slate-800/70 transition">';
    headers.forEach(h => html += `<td class="px-3.5 py-2.5 text-slate-200">${row[h] ?? '-'}</td>`);
    html += '</tr>';
  });
  html += '</tbody></table>';
  return html;
}

async function loadDashboardViews() {
  if (!isAdminAuthenticated) return;
  const { data: movies } = await supabaseClient.from('v_movie_box_office_summary').select('*');
  document.getElementById('view-movies-table').innerHTML = renderHtmlTable(movies);

  const { data: showtimes } = await supabaseClient
    .from('showtimes')
    .select('showtime_id, show_date, start_time, base_price, movies(title), cinema_halls(name)')
    .order('show_date', { ascending: true })
    .limit(15);

  const formattedShowtimes = (showtimes || []).map(s => ({
    SHOWTIME_ID: s.showtime_id,
    MOVIE_TITLE: s.movies?.title || '-',
    THEATRE: s.cinema_halls?.name || '-',
    SHOW_DATE: s.show_date,
    START_TIME: s.start_time,
    BASE_PRICE: `${s.base_price} ฿`
  }));
  document.getElementById('view-stores-table').innerHTML = renderHtmlTable(formattedShowtimes);

  const { data: bookings } = await supabaseClient
    .from('cinema_bookings')
    .select('booking_id, customer_id, booking_date, status, original_amount, discount_amount, final_amount')
    .order('booking_id', { ascending: false })
    .limit(15);

  document.getElementById('view-redemptions-table').innerHTML = renderHtmlTable(bookings);
}

async function loadProductsCRUD() {
  if (!isAdminAuthenticated) return;
  const { data, error } = await supabaseClient
    .from('movies')
    .select('*')
    .order('movie_id', { ascending: false });

  if (error) return;

  let html = '<table class="min-w-full text-xs text-left border-collapse">';
  html += '<thead class="bg-slate-800 text-amber-300"><tr><th class="p-2.5">ID</th><th class="p-2.5">ชื่อภาพยนตร์</th><th class="p-2.5">ความยาว (นาที)</th><th class="p-2.5">เรตผู้ชม</th><th class="p-2.5 text-center">จัดการ</th></tr></thead><tbody class="divide-y divide-slate-800 bg-slate-900/60">';

  (data || []).forEach(item => {
    html += `<tr class="hover:bg-slate-800/70">
      <td class="p-2.5">${item.movie_id}</td>
      <td class="p-2.5 font-bold text-white">${item.title}</td>
      <td class="p-2.5">${item.duration_min} นาที</td>
      <td class="p-2.5">${item.age_rating || '-'}</td>
      <td class="p-2.5 text-center space-x-2">
        <button onclick='editMovieCRUD(${JSON.stringify(item)})' class="text-amber-400 hover:underline font-medium cursor-pointer">แก้ไข</button>
        <button onclick="deleteMovieCRUD(${item.movie_id})" class="text-rose-400 hover:underline font-medium cursor-pointer">ลบ</button>
      </td>
    </tr>`;
  });
  html += '</tbody></table>';
  document.getElementById('crud-products-table').innerHTML = html;
}

async function saveMovieCRUD(e) {
  e.preventDefault();
  if (!isAdminAuthenticated) return;
  const id = document.getElementById('crud-movie-id').value;
  const payload = {
    title: document.getElementById('crud-movie-title').value,
    duration_min: parseInt(document.getElementById('crud-movie-duration').value),
    age_rating: document.getElementById('crud-movie-rating').value,
    release_date: '2026-11-21'
  };

  if (id) {
    await supabaseClient.from('movies').update(payload).eq('movie_id', id);
  } else {
    await supabaseClient.from('movies').insert([payload]);
  }
  resetMovieForm();
  loadProductsCRUD();
  loadUserPortal();
  loadDashboardViews();
}

function editMovieCRUD(item) {
  document.getElementById('crud-movie-id').value = item.movie_id;
  document.getElementById('crud-movie-title').value = item.title;
  document.getElementById('crud-movie-duration').value = item.duration_min;
  document.getElementById('crud-movie-rating').value = item.age_rating || 'PG-13';
  document.getElementById('crud-submit-btn').textContent = 'อัปเดต';
}

async function deleteMovieCRUD(id) {
  if (!isAdminAuthenticated) return;
  if (!confirm('ยืนยันการลบภาพยนตร์เรื่องนี้ออกจากโปรแกรมฉาย?')) return;
  await supabaseClient.from('movies').delete().eq('movie_id', id);
  loadProductsCRUD();
  loadUserPortal();
  loadDashboardViews();
}

function resetMovieForm() {
  document.getElementById('movie-crud-form').reset();
  document.getElementById('crud-movie-id').value = '';
  document.getElementById('crud-submit-btn').textContent = 'บันทึก';
}

// ==========================================
// 5. น้องแกรน แอดมินดูแลลูกค้า (LIVE SUPABASE QUERY + HUMAN-LIKE CHAT + CHAT_LOGS)
// ==========================================
function resetNongGrandChat() {
  botSelectedTempSeats = [];
  botCancelPendingId = null;
  botModifyBookingObj = null;
  botCandidateCancelList = [];
  botBookingState = {
    step: 'IDLE',
    movie: null,
    date: null,
    time: null,
    hall: 'THEATRE 1 (IMAX LASER)',
    seats: [],
    seatTotal: 0,
    selectedCoupon: null,
    finalPrice: 0
  };

  const chatBox = document.getElementById('chat-messages');
  if (!chatBox) return;

  const greeting = activeCustomerObj
    ? `<p>หวัดดีค่าคุณ <strong>${activeCustomerObj.full_name}</strong> 😊 วันนี้แวะมาดูหนังเรื่องไหนดีคะ?</p>
       <p>จะให้ช่วยเช็กรอบ จองตั๋ว หรือดูแต้มสะสม บอกน้องแกรนได้เลยนะคะ</p>`
    : `<p>หวัดดีค่า น้องแกรนดูแลอยู่นะคะ 😊 วันนี้อยากดูหนังเรื่องไหนเป็นพิเศษไหมคะ?</p>
       <p>จะเช็กรอบ จองตั๋ว หรือเปลี่ยนที่นั่ง ทักบอกได้เลยน้า</p>`;

  chatBox.innerHTML = `
    <div class="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl rounded-tl-sm text-xs sm:text-sm text-zinc-100 space-y-2.5 max-w-[92%]">
      <div class="space-y-1.5">${greeting}</div>
      <div class="grid grid-cols-2 gap-1.5 pt-0.5 text-xs">
        <button type="button" onclick="quickBotAction('อยากจองตั๋วหนังค่ะ')"
          class="bg-zinc-800 hover:bg-amber-500 hover:text-slate-950 text-left px-3 py-2 rounded-xl font-semibold transition cursor-pointer">
          🎟️ จองตั๋วภาพยนตร์
        </button>
        <button type="button" onclick="quickBotAction('อยากขอยกเลิกการจองตั๋วค่ะ')"
          class="bg-zinc-800 hover:bg-rose-500 hover:text-white text-left px-3 py-2 rounded-xl font-semibold transition cursor-pointer">
          ❌ ยกเลิก / เปลี่ยนที่นั่ง
        </button>
        <button type="button" onclick="quickBotAction('ตอนนี้ฉันมีแต้มสะสมเท่าไหร่คะ')"
          class="bg-zinc-800 hover:bg-amber-500 hover:text-slate-950 text-left px-3 py-2 rounded-xl font-semibold transition cursor-pointer">
          👑 เช็กแต้ม & คูปอง
        </button>
        <button type="button" onclick="quickBotAction('รอบฉาย IMAX และ 4DX วันนี้มีเรื่องอะไรบ้างคะ')"
          class="bg-zinc-800 hover:bg-amber-500 hover:text-slate-950 text-left px-3 py-2 rounded-xl font-semibold transition cursor-pointer">
          🎬 เช็กรอบฉาย & โรงหนัง
        </button>
      </div>
    </div>
  `;
}

function quickBotAction(text) {
  const input = document.getElementById('chat-input');
  input.value = text;
  sendChatQuestion(new Event('submit'));
}

// บันทึกประวัติการสอบถาม AI Chatbot ลงตาราง chat_logs บน Supabase
async function logChatToSupabase(questionText, generatedSql, summaryText) {
  try {
    const cleanSummary = (summaryText || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
    await supabaseClient.from('chat_logs').insert([{
      customer_id: activeCustomerObj ? activeCustomerObj.customer_id : null,
      question: questionText,
      generated_sql: generatedSql || '-- Interactive Assistant Query',
      response_summary: cleanSummary
    }]);
  } catch (err) {
    console.warn('Could not insert chat_logs:', err);
  }
}

function buildCompactSeatMapHtml(movieId, showDate, startTime, hallName, mode = 'BOOK') {
  botSelectedTempSeats = [];
  const rows = ['A', 'B', 'C', 'D', 'E', 'F'];
  const cols = 10;
  const slotKey = getSlotKey(movieId, showDate, startTime, hallName);
  const occupied = JSON.parse(localStorage.getItem(slotKey) || '[]');
  const mapUid = `botmap_${Date.now()}`;
  const confirmBtnText = mode === 'MODIFY' ? 'ยืนยันเปลี่ยนเป็นที่นั่งนี้ ✓' : 'ยืนยันเลือกที่นั่ง ✓';

  let html = `
    <div id="${mapUid}" class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2.5 my-1.5">
      <div class="text-center border-b border-amber-500/30 pb-1 text-[9px] font-bold tracking-[0.28em] text-amber-300">SCREEN (${hallName})</div>
      <div class="space-y-1 overflow-x-auto">
  `;

  rows.forEach(r => {
    const isPrem = r === 'F';
    html += `<div class="flex items-center justify-center gap-1">
      <span class="w-3.5 text-[9px] font-bold text-zinc-500">${r}</span>`;
    for (let c = 1; c <= cols; c++) {
      const code = `${r}${c}`;
      const isSold = occupied.includes(code);
      if (isSold) {
        html += `<span class="w-5 h-5 rounded bg-zinc-800 text-zinc-600 text-[8px] flex items-center justify-center cursor-not-allowed" title="${code} ไม่ว่าง">✕</span>`;
      } else {
        const baseCls = isPrem ? 'bg-amber-600/85 hover:bg-amber-400 text-white' : 'bg-rose-700 hover:bg-rose-500 text-white';
        html += `<button type="button" data-seat="${code}" data-basecls="${baseCls}" onclick="toggleBotSeatVisual(this, '${mapUid}', '${code}')"
          class="bot-seat-btn w-5 h-5 rounded ${baseCls} text-[8px] font-bold flex items-center justify-center cursor-pointer transition">${c}</button>`;
      }
    }
    html += `</div>`;
  });

  html += `
      </div>
      <div class="flex justify-center gap-3 text-[9px] text-zinc-400 pt-1 border-t border-zinc-800/80">
        <span>🟥 ใกล้จอ (A-E) 260฿</span>
        <span>🟨 ไกลจอ (F) 340฿</span>
        <span>🟩 ที่เลือก</span>
        <span>✕ เต็ม</span>
      </div>
      <div class="pt-1 flex items-center justify-between gap-2">
        <span id="${mapUid}_label" class="text-[11px] text-amber-300 font-semibold truncate">ที่นั่งที่เลือก: ยังไม่ได้เลือก</span>
        <button type="button" onclick="confirmBotPickedSeats('${mapUid}', '${mode}')"
          class="shrink-0 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold px-3 py-1.5 rounded-xl text-[11px] cursor-pointer transition">
          ${confirmBtnText}
        </button>
      </div>
    </div>
  `;
  return html;
}

function toggleBotSeatVisual(btn, mapUid, seatCode) {
  const idx = botSelectedTempSeats.indexOf(seatCode);
  const baseCls = btn.dataset.basecls;

  if (idx >= 0) {
    botSelectedTempSeats.splice(idx, 1);
    btn.className = `bot-seat-btn w-5 h-5 rounded ${baseCls} text-[8px] font-bold flex items-center justify-center cursor-pointer transition`;
  } else {
    botSelectedTempSeats.push(seatCode);
    btn.className = `bot-seat-btn w-5 h-5 rounded bg-emerald-400 text-slate-950 ring-2 ring-white text-[8px] font-black flex items-center justify-center cursor-pointer transition`;
  }

  const labelEl = document.getElementById(`${mapUid}_label`);
  if (labelEl) {
    labelEl.textContent = botSelectedTempSeats.length > 0
      ? `ที่เลือก: ${botSelectedTempSeats.join(', ')}`
      : 'ที่นั่งที่เลือก: ยังไม่ได้เลือก';
  }
}

function confirmBotPickedSeats(mapUid, mode = 'BOOK') {
  const input = document.getElementById('chat-input');
  const typed = input.value.trim();
  if (botSelectedTempSeats.length > 0) {
    const prefix = mode === 'MODIFY' ? 'เปลี่ยนเป็นที่นั่ง' : 'เลือกที่นั่ง';
    quickBotAction(`${prefix} ${botSelectedTempSeats.join(', ')}`);
  } else if (typed) {
    sendChatQuestion(new Event('submit'));
  } else {
    alert('กรุณาจิ้มเลือกที่นั่งบนผังอย่างน้อย 1 ที่นั่งก่อนนะคะ');
  }
}

function renderBotETicketCard(bookingId, movie, showDate, startTime, hallName, seats, totalAmount, earnedPts) {
  const imgUrl = getMoviePosterUrl(movie.movie_id);
  return `
    <div class="bg-zinc-950 border border-amber-500/60 rounded-2xl overflow-hidden shadow-lg my-1.5">
      <div class="gold-gradient px-3.5 py-2 text-slate-950 flex justify-between items-center">
        <span class="text-[10px] font-black tracking-widest uppercase">GRAND CINEPLEX • E-TICKET</span>
        <span class="text-xs font-extrabold">#BK-${bookingId}</span>
      </div>
      <div class="p-3.5 space-y-2.5 text-xs">
        <div class="flex gap-3 items-center">
          <img src="${imgUrl}" class="w-11 h-14 object-cover rounded-lg border border-zinc-700 shrink-0" />
          <div class="min-w-0">
            <h4 class="font-bold text-sm text-amber-400 truncate">${movie.title}</h4>
            <p class="text-[11px] text-zinc-400">${showDate} • ${startTime} น.</p>
            <p class="text-[11px] text-emerald-400 font-semibold">ที่นั่ง: ${seats.join(', ')}</p>
          </div>
        </div>
        <div class="flex justify-between items-center pt-2 border-t border-zinc-800 text-[11px]">
          <span class="text-zinc-400">ยอดชำระ: <strong class="text-white">${totalAmount.toLocaleString()} ฿</strong></span>
          ${earnedPts > 0
      ? `<span class="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-bold">+${earnedPts} แต้ม Aura</span>`
      : `<span class="text-zinc-500">ไม่ได้รับแต้ม</span>`}
        </div>
      </div>
    </div>
  `;
}

async function getMyActiveBookingsList() {
  const currentOwnerId = activeCustomerObj ? String(activeCustomerObj.customer_id) : 'GUEST';
  const logs = JSON.parse(localStorage.getItem('aura_booking_channel_logs') || '[]')
    .filter(l => l.status !== 'CANCELLED' && String(l.customer_id) === currentOwnerId);

  const combinedItems = [];
  const seenIds = new Set();

  logs.forEach(l => {
    seenIds.add(Number(l.booking_id));
    combinedItems.push({
      booking_id: Number(l.booking_id),
      movie_title: l.movie_title || 'Movie Ticket',
      show_date: l.show_date || '2026-11-21',
      start_time: l.start_time || '18:10',
      hall_name: l.hall_name || 'THEATRE 1 (IMAX LASER)',
      seats: l.seats || [],
      final_amount: l.final_amount,
      logRef: l
    });
  });

  if (activeCustomerObj) {
    const { data: dbConfirmed } = await supabaseClient
      .from('cinema_bookings')
      .select('booking_id, final_amount, status')
      .eq('status', 'CONFIRMED')
      .eq('customer_id', activeCustomerObj.customer_id)
      .order('booking_id', { ascending: false })
      .limit(6);

    (dbConfirmed || []).forEach(b => {
      if (!seenIds.has(Number(b.booking_id))) {
        seenIds.add(Number(b.booking_id));
        combinedItems.push({
          booking_id: Number(b.booking_id),
          movie_title: 'ตั๋วภาพยนตร์',
          show_date: '-',
          start_time: '-',
          hall_name: '-',
          seats: [],
          final_amount: b.final_amount,
          logRef: null
        });
      }
    });
  }

  return combinedItems;
}

async function cancelBookingById(bookingId) {
  const bId = Number(bookingId);
  const currentOwnerId = activeCustomerObj ? Number(activeCustomerObj.customer_id) : 'GUEST';

  const { data: dbBooking } = await supabaseClient
    .from('cinema_bookings')
    .select('booking_id, customer_id, status')
    .eq('booking_id', bId)
    .maybeSingle();

  const logs = JSON.parse(localStorage.getItem('aura_booking_channel_logs') || '[]');
  const idx = logs.findIndex(l => Number(l.booking_id) === bId);
  const targetLog = idx >= 0 ? logs[idx] : null;

  let isOwner = false;
  if (activeCustomerObj) {
    if (dbBooking && Number(dbBooking.customer_id) === currentOwnerId) isOwner = true;
    else if (targetLog && Number(targetLog.customer_id) === currentOwnerId) isOwner = true;
  } else {
    if (targetLog && targetLog.customer_id === 'GUEST') isOwner = true;
  }

  if (!isOwner) {
    return { unauthorized: true };
  }

  let updateQuery = supabaseClient
    .from('cinema_bookings')
    .update({ status: 'CANCELLED' })
    .eq('booking_id', bId);
  if (activeCustomerObj) {
    updateQuery = updateQuery.eq('customer_id', currentOwnerId);
  }
  await updateQuery;

  await supabaseClient
    .from('booking_tickets')
    .delete()
    .eq('booking_id', bId);

  const { data: redemptions } = await supabaseClient
    .from('cinema_redemptions')
    .select('coupon_id')
    .eq('booking_id', bId);

  if (redemptions && redemptions.length > 0) {
    for (const r of redemptions) {
      await supabaseClient
        .from('customer_coupons')
        .update({ is_used: false })
        .eq('coupon_id', Number(r.coupon_id));
    }
    await supabaseClient
      .from('cinema_redemptions')
      .delete()
      .eq('booking_id', bId);
  }

  if (targetLog) {
    targetLog.status = 'CANCELLED';
    localStorage.setItem('aura_booking_channel_logs', JSON.stringify(logs));

    const slotKey = getSlotKey(targetLog.movie_id, targetLog.show_date, targetLog.start_time, targetLog.hall_name);
    const occupied = JSON.parse(localStorage.getItem(slotKey) || '[]');
    const released = occupied.filter(code => !(targetLog.seats || []).includes(code));
    localStorage.setItem(slotKey, JSON.stringify(released));

    if (selectedMovieObj && selectedShowtimeObj) {
      renderMajorSeatMap();
    }

    if (targetLog.coupon_id) {
      await supabaseClient
        .from('customer_coupons')
        .update({ is_used: false })
        .eq('coupon_id', Number(targetLog.coupon_id));
    }

    if (targetLog.earned_points && targetLog.customer_id && targetLog.customer_id !== 'GUEST') {
      const cust = allCustomersData.find(c => Number(c.customer_id) === Number(targetLog.customer_id));
      if (cust) {
        const revertedPts = Math.max(0, Number(cust.current_points || 0) - Number(targetLog.earned_points));
        await supabaseClient
          .from('customer_profiles')
          .update({ current_points: revertedPts })
          .eq('customer_id', cust.customer_id);

        await supabaseClient.from('point_transactions').insert([{
          customer_id: cust.customer_id,
          points_change: -Number(targetLog.earned_points),
          transaction_type: 'BOOKING_CANCEL',
          reference_id: `BK-${bId}`,
          description: `Cancelled booking #BK-${bId}`
        }]);
      }
    }
  }

  await refreshCinemaLoyalty(true);
  loadBookingHistory();
  if (isAdminAuthenticated) {
    loadDashboardViews();
    renderAdminAnalytics();
  }

  return targetLog;
}

async function changeSeatsForBooking(bookingId, newSeats) {
  const bId = Number(bookingId);
  const currentOwnerId = activeCustomerObj ? String(activeCustomerObj.customer_id) : 'GUEST';
  const logs = JSON.parse(localStorage.getItem('aura_booking_channel_logs') || '[]');
  const idx = logs.findIndex(l => Number(l.booking_id) === bId && String(l.customer_id) === currentOwnerId);
  if (idx < 0) return null;

  const targetLog = logs[idx];
  const slotKey = getSlotKey(targetLog.movie_id, targetLog.show_date, targetLog.start_time, targetLog.hall_name);
  const occupied = JSON.parse(localStorage.getItem(slotKey) || '[]');

  const withoutOld = occupied.filter(code => !(targetLog.seats || []).includes(code));
  const conflicts = newSeats.filter(s => withoutOld.includes(s));
  if (conflicts.length > 0) {
    return { conflict: conflicts };
  }

  const updatedOccupied = [...new Set([...withoutOld, ...newSeats])];
  localStorage.setItem(slotKey, JSON.stringify(updatedOccupied));

  const newTotal = newSeats.reduce((sum, code) => sum + (['H', 'G', 'F'].includes(code[0]) ? 340 : 260), 0);
  targetLog.seats = newSeats;
  targetLog.ticket_count = newSeats.length;
  targetLog.final_amount = newTotal;
  localStorage.setItem('aura_booking_channel_logs', JSON.stringify(logs));

  await supabaseClient
    .from('cinema_bookings')
    .update({ original_amount: newTotal, final_amount: newTotal })
    .eq('booking_id', bId);

  if (selectedMovieObj && selectedShowtimeObj) {
    renderMajorSeatMap();
  }
  loadBookingHistory();
  if (isAdminAuthenticated) {
    loadDashboardViews();
    renderAdminAnalytics();
  }

  return targetLog;
}

function extractBookingIdStrictly(text) {
  const explicitMatch = text.match(/(?:#\s*(?:bk-)?|bk-?|บิล\s*|รหัส\s*)(\d+)\b/i);
  if (explicitMatch) return Number(explicitMatch[1]);
  if (/^\s*\d+\s*$/.test(text)) return Number(text.trim());
  return null;
}

function extractSeatCodes(text) {
  const matches = text.toUpperCase().match(/[A-H](?:1[0-4]|[1-9])(?![0-9A-Z])/g);
  return matches ? [...new Set(matches)] : [];
}

// ฟังก์ชันแปลงเวลาภาษาพูด เช่น "11", "11 โมง", "บ่าย 2", "18.10" ให้เป็น HH:MM
function extractShowtimeFromText(text) {
  // 1. รูปแบบมาตรฐาน 11:00 หรือ 11.00
  const colonMatch = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  if (colonMatch) {
    return `${colonMatch[1].padStart(2, '0')}:${colonMatch[2]}`;
  }

  // 2. รูปแบบภาษาพูด เช่น "11", "11 โมง", "รอบ 14", "18 น."
  const spokenMatch = text.match(/(?:รอบ\s*)?\b([01]?\d|2[0-3])\b(?:\s*(?:โมง|น\.|นาฬิกา))?/);
  if (spokenMatch) {
    const hr = parseInt(spokenMatch[1], 10);
    if (hr === 11) return '11:00';
    if (hr === 14 || hr === 2) return '14:30'; // รองรับทั้ง "14" และ "บ่าย 2"
    if (hr === 18 || hr === 6) return '18:10'; // รองรับทั้ง "18" และ "6 โมงเย็น"
    if (hr === 21 || hr === 9) return '21:15'; // รองรับทั้ง "21" และ "3 ทุ่ม"
    if (hr >= 10 && hr <= 23) return `${String(hr).padStart(2, '0')}:00`;
  }

  return null;
}

function buildCancelPromptResponse(targetItem, currentOwnerId) {
  const bId = Number(targetItem.booking_id);
  botCancelPendingId = bId;
  botModifyBookingObj = targetItem.logRef || null;
  botCandidateCancelList = [];

  const seatText = targetItem.seats && targetItem.seats.length > 0 ? ` ที่นั่ง <strong>${targetItem.seats.join(', ')}</strong>` : '';
  const timeText = targetItem.start_time && targetItem.start_time !== '-' ? ` รอบ ${targetItem.start_time} น.` : '';

  return {
    html: `
      <p>เช็กให้แล้วค่า รายการ <strong>#BK-${bId}</strong> (${targetItem.movie_title}${timeText}${seatText}) รอบฉายยังไม่เริ่มค่ะ 😊</p>
      <p class="mt-1">ไม่ทราบว่าอยากให้ <strong>เปลี่ยนตำแหน่งที่นั่งแทน</strong> หรือ <strong>ยืนยันยกเลิกตั๋วและคืนที่นั่ง</strong> ดีคะ?</p>
      <div class="flex flex-wrap gap-1.5 pt-2">
        ${targetItem.logRef ? `
          <button type="button" onclick="quickBotAction('เปลี่ยนที่นั่งแทนค่ะ')"
            class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-xl text-xs cursor-pointer transition">
            💺 เปลี่ยนที่นั่งแทน
          </button>
        ` : ''}
        <button type="button" onclick="quickBotAction('ยืนยันยกเลิก #BK-${bId}')"
          class="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-1.5 rounded-xl text-xs cursor-pointer transition">
          ✅ ยืนยันยกเลิกตั๋วนี้เลย
        </button>
        <button type="button" onclick="quickBotAction('ไม่ยกเลิกแล้วค่ะ')"
          class="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-1.5 rounded-xl text-xs cursor-pointer transition">
          เก็บตั๋วไว้เหมือนเดิม
        </button>
      </div>
    `,
    sql: `SELECT booking_id, status, final_amount FROM cinema_bookings WHERE booking_id = ${bId} AND customer_id = ${currentOwnerId};`
  };
}

async function handleConversationalTicketBot(question) {
  const q = question.trim();
  const qLower = q.toLowerCase();
  const currentOwnerId = activeCustomerObj ? String(activeCustomerObj.customer_id) : 'GUEST';

  const isAffirmative = ['ใช่', 'ยืนยัน', 'ตกลง', 'ได้เลย', 'โอเค', 'ok', 'yes', 'confirm', 'เอาเลย', 'จองเลย'].some(w => qLower.includes(w));
  const isNegative = ['ไม่', 'ยกเลิกขั้นตอน', 'เปลี่ยนใจ', 'no', 'cancel'].some(w => qLower === w || qLower.startsWith('ไม่เอา') || qLower.startsWith('ไม่ยืนยัน') || qLower.startsWith('ไม่ยกเลิก'));

  const explicitBookingId = extractBookingIdStrictly(q);
  const mentionedSeats = extractSeatCodes(q);

  // =========================================================================
  // 1. ขั้นตอนยืนยันการยกเลิกตั๋ว
  // =========================================================================
  if (botCancelPendingId !== null) {
    if (isAffirmative && !qLower.includes('เปลี่ยน')) {
      const bId = botCancelPendingId;
      botCancelPendingId = null;
      botModifyBookingObj = null;
      const cancelled = await cancelBookingById(bId);
      if (cancelled && cancelled.unauthorized) {
        return {
          html: `<p>ขออภัยด้วยนะคะ รหัส <strong>#BK-${bId}</strong> ไม่ใช่รายการของบัญชีนี้ น้องแกรนไม่สามารถยกเลิกแทนท่านอื่นได้ค่า 🔒</p>`,
          sql: `-- Unauthorized cancellation blocked`
        };
      }
      return {
        html: `
          <p>เรียบร้อยแล้วค่า 🙏 น้องแกรนยกเลิกตั๋ว <strong>#BK-${bId}</strong> ${cancelled ? `(${cancelled.movie_title})` : ''} และคืนที่นั่ง <strong>${cancelled ? cancelled.seats.join(', ') : ''}</strong> กลับเข้าระบบให้แล้วนะคะ</p>
          <p class="text-xs text-zinc-400">ถ้าอยากจองรอบใหม่หรือให้ช่วยเช็กเรื่องไหน ทักบอกน้องแกรนได้ตลอดเลยน้า ✨</p>
        `,
        sql: `UPDATE cinema_bookings SET status = 'CANCELLED' WHERE booking_id = ${bId}; DELETE FROM booking_tickets WHERE booking_id = ${bId};`
      };
    }
    if (isNegative) {
      botCancelPendingId = null;
      botModifyBookingObj = null;
      return {
        html: `<p>โอเคค่า งั้นน้องแกรนเก็บตั๋วใบเดิมไว้ให้เหมือนเดิมนะคะ ขอให้ดูหนังให้สนุกน้า 🍿😊</p>`,
        sql: `-- Cancellation aborted by user`
      };
    }
  }

  // =========================================================================
  // 2. ขั้นตอนเปลี่ยนที่นั่งแทนการยกเลิก
  // =========================================================================
  if (botModifyBookingObj) {
    if (mentionedSeats.length > 0 && !qLower.includes('ยกเลิก')) {
      const updated = await changeSeatsForBooking(botModifyBookingObj.booking_id, mentionedSeats);
      if (updated && updated.conflict) {
        return {
          html: `<p>อุ๊ย ที่นั่ง <strong>${updated.conflict.join(', ')}</strong> มีคนจองไปแล้วค่า 😅 ลองเลือกที่นั่งว่างตำแหน่งอื่นบนผังแทนน้า</p>`,
          sql: `SELECT seat_id FROM booking_tickets;`
        };
      }
      const bId = botModifyBookingObj.booking_id;
      botModifyBookingObj = null;
      botCancelPendingId = null;
      return {
        html: `
          <p>เรียบร้อยค่า! น้องแกรนย้ายที่นั่งในบิล <strong>#BK-${bId}</strong> (${updated.movie_title}) เป็น <strong>${mentionedSeats.join(', ')}</strong> ยอดชำระ <strong>${updated.final_amount.toLocaleString()} บาท</strong> ให้แล้วนะคะ 🙏</p>
          <p class="text-xs text-emerald-400">ไม่ต้องจองใหม่ ใช้ตั๋วใบเดิม #BK-${bId} เข้าโรงรอบ ${updated.start_time} น. ได้เลยค่า ✨</p>
        `,
        sql: `UPDATE cinema_bookings SET final_amount = ${updated.final_amount} WHERE booking_id = ${bId};`
      };
    }

    if (qLower.includes('เปลี่ยนที่นั่ง') || qLower.includes('ย้ายที่นั่ง') || qLower.includes('เปลี่ยน')) {
      return {
        html: `
          <p>ได้เลยค่า จิ้มเลือกที่นั่งใหม่บนผังด้านล่างได้เลยนะคะ เดี๋ยวน้องแกรนอัปเดตลงบิล <strong>#BK-${botModifyBookingObj.booking_id}</strong> ให้ทันทีค่ะ 👇</p>
          ${buildCompactSeatMapHtml(botModifyBookingObj.movie_id, botModifyBookingObj.show_date, botModifyBookingObj.start_time, botModifyBookingObj.hall_name, 'MODIFY')}
        `,
        sql: `SELECT seat_number FROM hall_seats;`
      };
    }
  }

  // =========================================================================
  // 3. บริบทการเลือกรายการที่จะยกเลิก (เช่น พิมพ์ "e2", "ยกเลิกตั๋วหนังe2", "อันแรก")
  // =========================================================================
  if (botCandidateCancelList.length > 0 && botBookingState.step !== 'ASK_SEATS') {
    let matchedCandidate = null;

    if (explicitBookingId !== null) {
      matchedCandidate = botCandidateCancelList.find(item => Number(item.booking_id) === explicitBookingId);
    }

    if (!matchedCandidate && mentionedSeats.length > 0) {
      matchedCandidate = botCandidateCancelList.find(item =>
        (item.seats || []).some(s => mentionedSeats.includes(s.toUpperCase()))
      );
    }

    if (!matchedCandidate) {
      if (qLower.includes('แรก') || qLower.includes('ที่ 1') || qLower.includes('ที่1')) {
        matchedCandidate = botCandidateCancelList[0];
      } else if (qLower.includes('ที่ 2') || qLower.includes('ที่2') || qLower.includes('สอง')) {
        matchedCandidate = botCandidateCancelList[1];
      }
    }

    if (!matchedCandidate) {
      matchedCandidate = botCandidateCancelList.find(item =>
        item.movie_title && qLower.includes(item.movie_title.toLowerCase())
      );
    }

    if (matchedCandidate) {
      if (qLower.includes('ยืนยันยกเลิก')) {
        botCandidateCancelList = [];
        const cancelled = await cancelBookingById(matchedCandidate.booking_id);
        return {
          html: `<p>เรียบร้อยแล้วค่า 🙏 น้องแกรนยกเลิกตั๋ว <strong>#BK-${matchedCandidate.booking_id}</strong> (${matchedCandidate.movie_title}) และคืนที่นั่ง <strong>${matchedCandidate.seats.join(', ')}</strong> ให้แล้วนะคะ</p>`,
          sql: `UPDATE cinema_bookings SET status = 'CANCELLED' WHERE booking_id = ${matchedCandidate.booking_id};`
        };
      }
      return buildCancelPromptResponse(matchedCandidate, currentOwnerId);
    }
  }

  // =========================================================================
  // 4. คำสั่งขอยกเลิกตั๋วโดยตรง
  // =========================================================================
  if (qLower.includes('ยกเลิก') || qLower.includes('คืนที่นั่ง') || qLower.includes('จองผิด')) {
    const myBookings = await getMyActiveBookingsList();

    if (explicitBookingId !== null) {
      const ownItem = myBookings.find(b => Number(b.booking_id) === explicitBookingId);
      if (!ownItem) {
        return {
          html: `<p>น้องแกรนเช็กในระบบให้แล้วค่ะ รหัส <strong>#BK-${explicitBookingId}</strong> ไม่ใช่รายการของบัญชีนี้ น้องแกรนเลยไม่สามารถยกเลิกตั๋วของท่านอื่นได้นะคะ 🔒</p>`,
          sql: `SELECT booking_id FROM cinema_bookings WHERE booking_id = ${explicitBookingId} AND customer_id = ${currentOwnerId};`
        };
      }
      if (qLower.includes('ยืนยันยกเลิก')) {
        botCancelPendingId = null;
        botModifyBookingObj = null;
        const cancelled = await cancelBookingById(explicitBookingId);
        return {
          html: `<p>เรียบร้อยแล้วค่า 🙏 น้องแกรนยกเลิกตั๋ว <strong>#BK-${explicitBookingId}</strong> ${cancelled ? `(${cancelled.movie_title})` : ''} และคืนที่นั่ง <strong>${cancelled ? cancelled.seats.join(', ') : ''}</strong> กลับเข้าระบบให้แล้วนะคะ</p>`,
          sql: `UPDATE cinema_bookings SET status = 'CANCELLED' WHERE booking_id = ${explicitBookingId};`
        };
      }
      return buildCancelPromptResponse(ownItem, currentOwnerId);
    }

    if (mentionedSeats.length > 0) {
      const seatMatchedBooking = myBookings.find(b =>
        (b.seats || []).some(s => mentionedSeats.includes(s.toUpperCase()))
      );
      if (seatMatchedBooking) {
        return buildCancelPromptResponse(seatMatchedBooking, currentOwnerId);
      } else {
        return {
          html: `<p>น้องแกรนเช็กให้แล้วค่ะ ไม่พบรายการจองที่นั่ง <strong>${mentionedSeats.join(', ')}</strong> ในบัญชีของคุณลูกค้านะคะ ลองเช็กดูรายการที่มีด้านล่างก่อนน้า 👇</p>`,
          sql: `SELECT booking_id FROM cinema_bookings WHERE customer_id = ${currentOwnerId};`
        };
      }
    }

    if (!myBookings.length) {
      botCandidateCancelList = [];
      return {
        html: `<p>น้องแกรนเช็กในระบบให้แล้วค่ะ ตอนนี้ยังไม่มีรายการจองตั๋วที่ใช้งานอยู่เลยค่า ✨</p>`,
        sql: `SELECT booking_id, status FROM cinema_bookings WHERE status = 'CONFIRMED' AND customer_id = ${currentOwnerId};`
      };
    }

    botCandidateCancelList = myBookings;
    return {
      html: `
        <p>ได้ค่า น้องแกรนดึงรายการจองของคุณมาให้แล้ว ต้องการจัดการใบไหนจิ้มเลือกหรือพิมพ์บอกที่นั่งได้เลยน้า 👇</p>
        <div class="space-y-1.5 pt-1">
          ${myBookings.slice(0, 5).map(item => `
            <button type="button" onclick="quickBotAction('ขอยกเลิกตั๋ว #BK-${item.booking_id}')"
              class="w-full flex items-center justify-between bg-zinc-800 hover:bg-rose-950/70 border border-zinc-700 hover:border-rose-500/50 px-3 py-2 rounded-xl text-xs transition cursor-pointer">
              <span><strong>#BK-${item.booking_id} • ${item.movie_title} ${item.seats.length ? `(${item.seats.join(', ')})` : ''}</strong></span>
              <span class="text-amber-300 font-bold">เลือกจัดการ</span>
            </button>
          `).join('')}
        </div>
      `,
      sql: `SELECT booking_id, status, final_amount FROM cinema_bookings WHERE status = 'CONFIRMED' AND customer_id = ${currentOwnerId} ORDER BY booking_id DESC;`
    };
  }

  // =========================================================================
  // 5. Flow การจองตั๋ว (Step 5: ยืนยันออกตั๋ว)
  // =========================================================================
  if (botBookingState.step === 'CONFIRM') {
    if (isNegative) {
      botBookingState = { step: 'IDLE', movie: null, date: null, time: null, hall: 'THEATRE 1 (IMAX LASER)', seats: [], seatTotal: 0, selectedCoupon: null, finalPrice: 0 };
      return {
        html: `<p>โอเคค่า น้องแกรนยกเลิกขั้นตอนการจองนี้ให้เรียบร้อยแล้วนะคะ ยังไม่มีการออกตั๋วหรือหักแต้มค่ะ 😊 มีเรื่องไหนให้ช่วยบอกได้เลยน้า</p>`,
        sql: `-- Booking draft cancelled`
      };
    }

    if (isAffirmative) {
      const { movie, date, time, hall, seats, seatTotal, selectedCoupon, finalPrice } = botBookingState;
      const discount = selectedCoupon ? Number(selectedCoupon.mall_campaigns?.discount_value || 0) : 0;
      const custId = activeCustomerObj ? activeCustomerObj.customer_id : 1;

      const { data } = await supabaseClient.from('cinema_bookings').insert([{
        customer_id: custId,
        status: 'CONFIRMED',
        original_amount: seatTotal,
        discount_amount: discount,
        final_amount: finalPrice
      }]).select();

      const bookingId = data?.[0]?.booking_id || Math.floor(100 + Math.random() * 900);

      if (selectedCoupon) {
        await consumeMallCoupon(selectedCoupon.coupon_id, bookingId, discount);
      }

      const earnedPts = await awardAuraPointsForPurchase(activeCustomerObj, finalPrice, bookingId);

      const slotKey = getSlotKey(movie.movie_id, date, time, hall);
      const existingBooked = JSON.parse(localStorage.getItem(slotKey) || '[]');
      localStorage.setItem(slotKey, JSON.stringify([...new Set([...existingBooked, ...seats])]));

      recordBookingChannelLog({
        booking_id: bookingId,
        channel: 'BOT',
        customer_id: activeCustomerObj ? activeCustomerObj.customer_id : 'GUEST',
        customer_name: activeCustomerObj ? activeCustomerObj.full_name : 'ลูกค้าทั่วไป',
        movie_id: movie.movie_id,
        movie_title: movie.title,
        show_date: date,
        start_time: time,
        hall_name: hall,
        seats: seats,
        ticket_count: seats.length,
        coupon_id: selectedCoupon ? selectedCoupon.coupon_id : null,
        earned_points: earnedPts,
        final_amount: finalPrice
      });

      await syncActiveCustomerCoupons();
      loadBookingHistory();
      if (isAdminAuthenticated) {
        loadDashboardViews();
        renderAdminAnalytics();
      }

      const ticketHtml = renderBotETicketCard(bookingId, movie, date, time, hall, seats, finalPrice, earnedPts);
      botBookingState = { step: 'IDLE', movie: null, date: null, time: null, hall: 'THEATRE 1 (IMAX LASER)', seats: [], seatTotal: 0, selectedCoupon: null, finalPrice: 0 };

      return {
        html: `
          <p>เรียบร้อยแล้วค่า 🙏 ออกตั๋ว E-Ticket ให้ด้านล่างนี้เลยนะคะ เซฟไว้ยื่นเข้าโรงได้เลย ขอให้สนุกกับหนังน้า 🎟️✨</p>
          ${ticketHtml}
        `,
        sql: `INSERT INTO cinema_bookings (customer_id, status, original_amount, discount_amount, final_amount) VALUES (${custId}, 'CONFIRMED', ${seatTotal}, ${discount}, ${finalPrice});`
      };
    }
  }

  // =========================================================================
  // 6. Step 4: เลือกใช้คูปอง & ถามยืนยันการซื้อตั๋ว
  // =========================================================================
  if (botBookingState.step === 'ASK_COUPON') {
    let chosenCoupon = null;
    if (!qLower.includes('ไม่ใช้')) {
      chosenCoupon = activeCustomerCoupons.find(c =>
        qLower.includes(c.coupon_code.toLowerCase()) || qLower.includes(String(c.coupon_id))
      ) || activeCustomerCoupons[0] || null;
    }

    const discount = chosenCoupon ? Number(chosenCoupon.mall_campaigns?.discount_value || 0) : 0;
    const finalPrice = Math.max(0, botBookingState.seatTotal - discount);
    const previewPts = activeCustomerObj ? Math.floor(finalPrice / 50) : 0;

    botBookingState.selectedCoupon = chosenCoupon;
    botBookingState.finalPrice = finalPrice;
    botBookingState.step = 'CONFIRM';

    return {
      html: `
        <p>น้องแกรนสรุปรายละเอียดให้เช็กก่อนออกตั๋วนะคะ ✨</p>
        <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs space-y-1 my-1.5">
          <div>🎬 เรื่อง: <strong>${botBookingState.movie.title}</strong> (${botBookingState.date} เวลา ${botBookingState.time} น.)</div>
          <div>💺 ที่นั่ง: <strong>${botBookingState.seats.join(', ')}</strong> (ราคาเต็ม ${botBookingState.seatTotal.toLocaleString()} บาท)</div>
          ${chosenCoupon ? `<div class="text-emerald-400">🎟️ ใช้คูปอง ${chosenCoupon.coupon_code} (ส่วนลด -${discount} บาท)</div>` : ''}
          <div class="text-amber-400 font-bold pt-1">💰 ยอดชำระสุทธิ: ${finalPrice.toLocaleString()} บาท ${previewPts > 0 ? `(รับเพิ่ม +${previewPts} แต้ม Aura)` : ''}</div>
        </div>
        <p class="text-xs text-zinc-200">ยืนยันออกตั๋วตามนี้เลยมั้ยคะ? 😊</p>
        <div class="flex gap-2 pt-1">
          <button type="button" onclick="quickBotAction('ใช่ค่ะ ยืนยันการจองเลย')"
            class="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2 rounded-xl text-xs cursor-pointer transition">
            ✅ ใช่ค่ะ ยืนยันออกตั๋วเลย
          </button>
          <button type="button" onclick="quickBotAction('ไม่ยืนยัน')"
            class="px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 py-2 rounded-xl text-xs cursor-pointer transition">
            ยกเลิก
          </button>
        </div>
      `,
      sql: `SELECT coupon_id, coupon_code FROM customer_coupons WHERE customer_id = ${activeCustomerObj?.customer_id || 0} AND is_used = false;`
    };
  }

  // =========================================================================
  // 7. Step 3: รับรหัสที่นั่งตอนกำลังจองตั๋ว
  // =========================================================================
  if ((botBookingState.step === 'ASK_SEATS' || botBookingState.step === 'CONFIRM') && mentionedSeats.length > 0) {
    const { movie, date, time, hall } = botBookingState;
    const slotKey = getSlotKey(movie.movie_id, date, time, hall);
    const occupied = JSON.parse(localStorage.getItem(slotKey) || '[]');

    const conflictSeats = mentionedSeats.filter(s => occupied.includes(s));
    if (conflictSeats.length > 0) {
      const row = conflictSeats[0][0];
      const availableInRow = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `${row}${n}`).filter(code => !occupied.includes(code)).slice(0, 3);
      return {
        html: `<p>แง ที่นั่ง <strong>${conflictSeats.join(', ')}</strong> มีคนจองไปแล้วค่า 😅 แถวเดียวกันยังว่างตรง <strong>${availableInRow.join(', ') || 'แถวอื่น'}</strong> จิ้มเลือกใหม่ได้เลยน้า</p>`,
        sql: `SELECT seat_id FROM booking_tickets WHERE showtime_id = ${movie.movie_id};`
      };
    }

    const total = mentionedSeats.reduce((sum, code) => sum + (['H', 'G', 'F'].includes(code[0]) ? 340 : 260), 0);
    botBookingState.seats = mentionedSeats;
    botBookingState.seatTotal = total;

    await syncActiveCustomerCoupons();
    if (activeCustomerObj && activeCustomerCoupons.length > 0) {
      botBookingState.step = 'ASK_COUPON';
      return {
        html: `
          <p>ที่นั่ง <strong>${mentionedSeats.join(', ')}</strong> (${total.toLocaleString()} บาท) ว่างค่า! คุณมีคูปองส่วนลดจากห้าง Aura ด้วย จะใช้ลดราคาเลยมั้ยคะ? 🎟️</p>
          <div class="space-y-1.5 pt-1.5 text-xs">
            ${activeCustomerCoupons.map(c => `
              <button type="button" onclick="quickBotAction('ใช้คูปอง ${c.coupon_code}')"
                class="w-full text-left bg-emerald-950/60 hover:bg-emerald-900/80 border border-emerald-500/40 text-emerald-200 px-3 py-2 rounded-xl font-semibold cursor-pointer transition">
                🎟️ ใช้ ${c.coupon_code} (ลด ${c.mall_campaigns?.discount_value} ฿)
              </button>
            `).join('')}
            <button type="button" onclick="quickBotAction('ไม่ใช้คูปองค่ะ')"
              class="w-full text-center bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1.5 rounded-xl cursor-pointer">
              ไม่ใช้คูปองค่ะ
            </button>
          </div>
        `,
        sql: `SELECT coupon_id, coupon_code FROM customer_coupons WHERE customer_id = ${activeCustomerObj.customer_id} AND is_used = false;`
      };
    }

    const previewPts = activeCustomerObj ? Math.floor(total / 50) : 0;
    botBookingState.selectedCoupon = null;
    botBookingState.finalPrice = total;
    botBookingState.step = 'CONFIRM';

    return {
      html: `
        <p>ล็อกที่นั่ง <strong>${mentionedSeats.join(', ')}</strong> เรื่อง <strong>${movie.title}</strong> รอบ ${time} น. ให้ชั่วคราวแล้วค่า ✨</p>
        <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs flex justify-between items-center my-1.5">
          <span>ยอดชำระสุทธิ: <strong class="text-amber-400 text-sm">${total.toLocaleString()} บาท</strong></span>
          <span class="text-zinc-400">${previewPts > 0 ? `รับ +${previewPts} แต้ม Aura` : 'ลูกค้าทั่วไป (ไม่ได้รับแต้ม)'}</span>
        </div>
        <p class="text-xs text-zinc-200">ยืนยันออกตั๋วเลยมั้ยคะ? 😊</p>
        <div class="flex gap-2 pt-1">
          <button type="button" onclick="quickBotAction('ใช่ค่ะ ยืนยันการจองเลย')"
            class="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2 rounded-xl text-xs cursor-pointer transition">
            ✅ ใช่ค่ะ ยืนยันออกตั๋วเลย
          </button>
          <button type="button" onclick="quickBotAction('ไม่ยืนยัน')"
            class="px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 py-2 rounded-xl text-xs cursor-pointer transition">
            ยกเลิก
          </button>
        </div>
      `,
      sql: `SELECT * FROM hall_seats WHERE seat_number IN (${mentionedSeats.map(s => `'${s}'`).join(',')});`
    };
  }

  // =========================================================================
  // 8. บุคลิกและพฤติกรรมการสนทนาแบบคนจริง (น้องแกรน แอดมินดูแลลูกค้า)
  // =========================================================================
  // 8.1 ห้ามเปิดเผยว่าเป็น AI / บอท แม้จะถูกถาม
  if (/(เป็น\s*ai|เป็นบอท|บอทปะ|บอทไหม|บอทรึเปล่า|หุ่นยนต์|ปัญญาประดิษฐ์|คนจริงไหม|ใช่คนไหม|chatgpt|gemini|llm)/i.test(qLower)) {
    return {
      html: `
        <p>คนจริงๆ ค่าา 😂 น้องแกรนแอดมินเอง นั่งเฝ้าหน้าจอช่วยดูตั๋วให้ลูกค้าอยู่นี่เลย</p>
        <p>ว่าแต่มีเรื่องไหนให้น้องแกรนช่วยเช็กไหมคะ?</p>
      `,
      sql: `-- Human persona guard`
    };
  }

  // 8.2 จับอารมณ์คู่สนทนา: ลูกค้าหงุดหงิด / บ่น / ไม่พอใจ -> ขอโทษและแสดงความเข้าใจก่อนแก้ปัญหา
  if (/(ช้าจัง|ช้ามาก|รอนาน|หงุดหงิด|โมโห|เซ็ง|แย่มาก|ห่วย|พัง|ทำไม.*ช้า|ทำไม.*ไม่ได้|เสียอารมณ์|งงมาก)/.test(qLower)) {
    return {
      html: `
        <p>ต้องขอโทษมากๆ เลยค่ะ 🙏 เข้าใจเลยว่ามันน่าหงุดหงิด เดี๋ยวน้องแกรนรีบช่วยดูให้เดี๋ยวนี้เลยนะคะ</p>
        <p>รบกวนบอกรายละเอียดหรือเลขบิลที่ติดปัญหาหน่อยค่า เดี๋ยวรีบเช็กให้ทันทีเลย</p>
      `,
      sql: `-- Empathy response for frustrated user`
    };
  }

  // 8.3 จับอารมณ์คู่สนทนา: คุยเล่น / ขำ / แซว -> เล่นมุกกลับเบาๆ ชวนคุยต่อ
  if (/(555|ฮ่าๆ|ขำ|เหงา|เบื่อ|น่ารัก|จีบ|กินข้าวยัง|ทำไรอยู่|ง่วง)/.test(qLower)) {
    return {
      html: `
        <p>แหม มาแนวนี้เลยเหรอคะ 😂 แอบกระซิบว่าถ้าเหงาๆ เบื่อๆ แวะมาดูหนังตากแอร์เย็นๆ ที่ Grand Cineplex ช่วยได้เยอะเลยน้า</p>
        <p>ปกติชอบดูหนังแนวไหนเป็นหลักคะ? เดี๋ยวน้องแกรนช่วยเล็งเรื่องเด็ดๆ ให้ 😊</p>
      `,
      sql: `-- Playful banter response`
    };
  }

  // 8.4 ถามราคาตั๋ว / ที่นั่ง -> ตอบสั้นกระชับ + แอบกระซิบแนะนำ + ถามกลับ
  if (qLower.includes('ราคา') || qLower.includes('กี่บาท') || qLower.includes('เท่าไหร่') || qLower.includes('แพง')) {
    return {
      html: `
        <p>จริงๆ แล้วราคาตั๋วขึ้นอยู่กับโซนที่นั่งเลยค่า แถว A-E (Normal) อยู่ที่ <strong>260 บาท</strong> ส่วนแถว F-H (Premium) <strong>340 บาท</strong></p>
        <p>แอบกระซิบว่าแถว F-G มุมมองกำลังสวยเลยนะคะ ดูสบายตาไม่เมื่อยคอ ✨ ปกติชอบนั่งใกล้จอหรือไกลจอดีคะ?</p>
      `,
      sql: `SELECT seat_type, base_price FROM showtimes LIMIT 5;`
    };
  }

  // 8.5 ถามโปรโมชั่น / ส่วนลด / แคมเปญแลกแต้มจาก Supabase
  if (qLower.includes('โปร') || qLower.includes('ส่วนลด') || qLower.includes('แคมเปญ') || qLower.includes('แลกแต้ม')) {
    const { data: campaigns } = await supabaseClient
      .from('mall_campaigns')
      .select('title, points_required, discount_value')
      .order('discount_value', { ascending: false })
      .limit(4);

    if (campaigns && campaigns.length > 0) {
      return {
        html: `
          <p>อ๋อ ตอนนี้มีโปรแลกแต้มจากห้าง Aura Avenue มาใช้ลดค่าตั๋วได้ด้วยนะคะ คุ้มมาก ✨</p>
          <div class="space-y-1 pt-1 text-xs">
            ${campaigns.map(c => `
              <div class="bg-zinc-950 border border-zinc-800 px-3 py-1.5 rounded-lg flex justify-between items-center gap-2">
                <span><strong>${c.title}</strong> (${c.points_required} แต้ม)</span>
                <span class="text-emerald-400 font-bold shrink-0">ลด ${c.discount_value} ฿</span>
              </div>
            `).join('')}
          </div>
          <p class="pt-1">อยากให้น้องแกรนช่วยเช็กแต้มในบัญชีให้เลยไหมคะ?</p>
        `,
        sql: `SELECT title, points_required, discount_value FROM mall_campaigns ORDER BY discount_value DESC LIMIT 4;`
      };
    }
  }

  // =========================================================================
  // 9. ค้นหาข้อมูลสดจากฐานข้อมูล Supabase (Live Database Query)
  // =========================================================================
  // 9.1 สอบถามรอบฉายจริง / โรง IMAX / 4DX จากตาราง showtimes & cinema_halls บน Supabase
  if (qLower.includes('imax') || qLower.includes('4dx') || qLower.includes('standard') || qLower.includes('โรงไหน') || qLower.includes('กี่โมง')) {
    const filterType = qLower.includes('imax') ? 'IMAX' : (qLower.includes('4dx') ? '4DX' : null);
    let query = supabaseClient
      .from('showtimes')
      .select('show_date, start_time, base_price, movies(title), cinema_halls(name, hall_type)')
      .order('show_date', { ascending: true })
      .limit(8);

    const { data: stRows } = await query;
    const filteredRows = (stRows || []).filter(r => !filterType || (r.cinema_halls?.hall_type || '').toUpperCase().includes(filterType));

    if (filteredRows.length > 0) {
      return {
        html: `
          <p>เดี๋ยวดูให้นะคะ รอบฉายที่ว่างตอนนี้ตามนี้เลยค่า 🎬</p>
          <div class="space-y-1 pt-1 text-xs">
            ${filteredRows.slice(0, 5).map(r => `
              <div class="bg-zinc-950 border border-zinc-800 px-3 py-1.5 rounded-lg flex justify-between items-center gap-2">
                <span><strong>${r.movies?.title}</strong> • ${r.cinema_halls?.name} (${r.show_date} ${r.start_time.slice(0, 5)} น.)</span>
                <span class="text-amber-400 font-bold shrink-0">${r.base_price} ฿</span>
              </div>
            `).join('')}
          </div>
          <p class="pt-1">เล็งเรื่องไหนหรือรอบไหนไว้เป็นพิเศษไหมคะ? เดี๋ยวจองให้เลย 😊</p>
        `,
        sql: `SELECT m.title, ch.name AS hall_name, st.show_date, st.start_time, st.base_price FROM showtimes st JOIN movies m ON st.movie_id = m.movie_id JOIN cinema_halls ch ON st.hall_id = ch.hall_id;`
      };
    }
  }

  // 9.2 สอบถามร้านค้า / โซนในห้าง Aura Avenue จากตาราง mall_stores บน Supabase
  if (qLower.includes('ร้าน') || qLower.includes('ชั้นไหน') || qLower.includes('ห้าง')) {
    const { data: stores } = await supabaseClient
      .from('mall_stores')
      .select('store_number, name, floor_level, store_categories(name)')
      .eq('is_active', true)
      .limit(8);

    if (stores && stores.length > 0) {
      const matchedStores = stores.filter(s => qLower.includes(s.name.toLowerCase()));
      const showList = matchedStores.length > 0 ? matchedStores : stores.slice(0, 5);
      return {
        html: `
          <p>อ๋อ ร้านในห้าง <strong>Aura Avenue</strong> อยู่ตามชั้นนี้เลยค่า</p>
          <div class="space-y-1 pt-1 text-xs">
            ${showList.map(s => `
              <div class="bg-zinc-950 border border-zinc-800 px-3 py-1.5 rounded-lg flex justify-between">
                <span><strong>${s.name}</strong> (${s.store_categories?.name || 'Store'})</span>
                <span class="text-sky-400 font-bold">ชั้น ${s.floor_level}</span>
              </div>
            `).join('')}
          </div>
          <p class="pt-1">แวะเดินช้อปเสร็จแล้วจะดูหนังต่อเลยไหมคะ? 😊</p>
        `,
        sql: `SELECT store_number, name, floor_level FROM mall_stores WHERE is_active = true;`
      };
    }
  }

  // 9.3 สอบถามแต้มสะสม & คูปอง
  if (qLower.includes('แต้ม') || qLower.includes('คะแนน') || qLower.includes('คูปอง') || qLower.includes('สมาชิก') || qLower.includes('tier')) {
    if (!activeCustomerObj) {
      return {
        html: `
          <p>ตอนนี้ใช้งานแบบ <strong>ลูกค้าทั่วไป</strong> เลยยังไม่มีแต้มสะสมในระบบค่า 😊 ถ้าล็อกอินสมาชิกจะสะสมแต้มได้ทุกๆ 50 บาท = 1 คะแนนเลยน้า</p>
        `,
        sql: `SELECT tier_name, point_multiplier FROM membership_tiers;`
      };
    }

    await syncActiveCustomerCoupons();
    const pts = Number(activeCustomerObj.current_points || 0);
    const tier = activeCustomerObj.membership_tiers?.tier_name || 'Classic';
    const couponInfo = activeCustomerCoupons.length > 0
      ? `และมีคูปองส่วนลดจากห้าง Aura พร้อมใช้ <strong>${activeCustomerCoupons.length} ใบ</strong> (${activeCustomerCoupons.map(c => `${c.coupon_code} ลด ${c.mall_campaigns?.discount_value}฿`).join(', ')})`
      : `ส่วนคูปองส่วนลดตอนนี้ยังไม่มีในกระเป๋าค่า (เอาแต้มไปแลกได้ที่ <a href="mall.html#section-campaigns" class="text-amber-400 underline font-bold">ห้าง Aura Avenue</a> เดือนละ 5 โค้ดน้า)`;

    return {
      html: `
        <p>คุณ <strong>${activeCustomerObj.full_name}</strong> (${tier}) ตอนนี้มี <strong>${pts.toLocaleString()} คะแนน</strong> ค่า 👑</p>
        <p class="text-xs text-zinc-200 mt-1">${couponInfo}</p>
      `,
      sql: `SELECT cp.full_name, mt.tier_name, cp.current_points FROM customer_profiles cp JOIN membership_tiers mt ON cp.tier_id = mt.tier_id WHERE cp.customer_id = ${activeCustomerObj.customer_id};`
    };
  }

  // 9.4 ประวัติการจอง
  if (qLower.includes('ประวัติ') || qLower.includes('ตั๋วของฉัน')) {
    const myBookings = await getMyActiveBookingsList();
    return {
      html: myBookings.length
        ? `<p>รายการจองล่าสุดของคุณค่า 🎫</p><div class="space-y-1 pt-1 text-xs">${myBookings.slice(0, 4).map(l => `<div class="bg-zinc-950 px-3 py-1.5 rounded-lg border border-zinc-800">#BK-${l.booking_id} • ${l.movie_title} ${l.seats.length ? `(${l.seats.join(', ')})` : ''} — <strong class="text-emerald-400">CONFIRMED</strong></div>`).join('')}</div>`
        : `<p>ยังไม่มีประวัติการจองของบัญชีนี้เลยค่า สนใจดูเรื่องไหนบอกน้องแกรนได้เลยน้า 🍿</p>`,
      sql: `SELECT booking_id, status, final_amount FROM cinema_bookings WHERE customer_id = ${currentOwnerId} ORDER BY booking_id DESC LIMIT 3;`
    };
  }

  // 9.5 จับชื่อหนังเพื่อเข้า Flow จองตั๋ว
  const matchedMovie = allMoviesData.find(m =>
    qLower.includes(m.title.toLowerCase()) ||
    (qLower.includes('dune') && m.title.toLowerCase().includes('dune')) ||
    (qLower.includes('batman') && m.title.toLowerCase().includes('batman')) ||
    (qLower.includes('avatar') && m.title.toLowerCase().includes('avatar')) ||
    (qLower.includes('oppenheimer') && m.title.toLowerCase().includes('oppenheimer')) ||
    (qLower.includes('spider') && m.title.toLowerCase().includes('spider')) ||
    (qLower.includes('interstellar') && m.title.toLowerCase().includes('interstellar')) ||
    (qLower.includes('inside out') && m.title.toLowerCase().includes('inside out')) ||
    (qLower.includes('quiet place') && m.title.toLowerCase().includes('quiet place')) ||
    (qLower.includes('fast') && m.title.toLowerCase().includes('fast')) ||
    (qLower.includes('your name') && m.title.toLowerCase().includes('kimi'))
  );

  const dateMatch = q.match(/2026-\d{2}-\d{2}/);
  const timeMatch = extractShowtimeFromText(q);

  if (matchedMovie) {
    botBookingState.movie = matchedMovie;
    const isComingSoon = matchedMovie.release_date && matchedMovie.release_date > '2026-11-18';

    if (isComingSoon) {
      const nowShowing = allMoviesData.filter(m => !m.release_date || m.release_date <= '2026-11-18');
      botBookingState.step = 'ASK_MOVIE';
      return {
        html: `
          <p>แง เรื่อง <strong>${matchedMovie.title}</strong> ยังไม่เข้าฉายเลยค่า (เข้าฉาย ${matchedMovie.release_date}) 🥹 ดูเรื่องอื่นที่ฉายอยู่ตอนนี้แทนมั้ยคะ?</p>
          <div class="flex flex-wrap gap-1.5 pt-1.5">
            ${nowShowing.map(m => `<button type="button" onclick="quickBotAction('จอง ${m.title}')" class="bg-zinc-800 hover:bg-amber-500 hover:text-slate-950 text-amber-200 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer">🎬 ${m.title}</button>`).join('')}
          </div>
        `,
        sql: `SELECT title, release_date FROM movies WHERE movie_id = ${matchedMovie.movie_id};`
      };
    }

    const chosenDate = dateMatch ? dateMatch[0] : (botBookingState.date || '2026-11-21');
    const chosenTime = timeMatch || null;
    botBookingState.date = chosenDate;
    botBookingState.time = chosenTime;

    if (!chosenTime) {
      botBookingState.step = 'ASK_DATE_TIME';
      return {
        html: `
          <p>เรื่อง <strong>${matchedMovie.title}</strong> (${chosenDate}) สะดวกรอบกี่โมงดีคะ จิ้มเลือกด้านล่างได้เลยค่า 👇</p>
          <div class="flex flex-wrap gap-1.5 pt-1.5">
            <button type="button" onclick="quickBotAction('รอบ 11:00')" class="bg-white hover:bg-amber-400 text-slate-950 font-bold px-3 py-1 rounded-lg text-xs cursor-pointer">11:00</button>
            <button type="button" onclick="quickBotAction('รอบ 14:30')" class="bg-white hover:bg-amber-400 text-slate-950 font-bold px-3 py-1 rounded-lg text-xs cursor-pointer">14:30</button>
            <button type="button" onclick="quickBotAction('รอบ 18:10')" class="bg-white hover:bg-amber-400 text-slate-950 font-bold px-3 py-1 rounded-lg text-xs cursor-pointer">18:10</button>
            <button type="button" onclick="quickBotAction('รอบ 21:15')" class="bg-white hover:bg-amber-400 text-slate-950 font-bold px-3 py-1 rounded-lg text-xs cursor-pointer">21:15</button>
          </div>
        `,
        sql: `SELECT show_date, start_time FROM showtimes WHERE movie_id = ${matchedMovie.movie_id};`
      };
    }

    botBookingState.step = 'ASK_SEATS';
    return {
      html: `
        <p>รอบ <strong>${chosenTime} น.</strong> นะคะ จิ้มเลือกที่นั่งว่างบนผังด้านล่างได้เลยค่า (เลือกได้หลายที่นั่งแล้วกดยืนยันน้า) 👇</p>
        ${buildCompactSeatMapHtml(matchedMovie.movie_id, chosenDate, chosenTime, botBookingState.hall, 'BOOK')}
      `,
      sql: `SELECT seat_number, seat_type FROM hall_seats WHERE hall_id = 1;`
    };
  }

  if ((botBookingState.step === 'ASK_DATE_TIME' || botBookingState.movie) && (dateMatch || timeMatch)) {
    if (dateMatch) botBookingState.date = dateMatch[0];
    if (timeMatch) botBookingState.time = timeMatch;

    if (botBookingState.movie && botBookingState.time) {
      botBookingState.step = 'ASK_SEATS';
      return {
        html: `
          <p>รอบ <strong>${botBookingState.time} น.</strong> นะคะ จิ้มเลือกที่นั่งว่างบนผังด้านล่างได้เลยค่า 👇</p>
          ${buildCompactSeatMapHtml(botBookingState.movie.movie_id, botBookingState.date, botBookingState.time, botBookingState.hall, 'BOOK')}
        `,
        sql: `SELECT seat_number, seat_type FROM hall_seats WHERE hall_id = 1;`
      };
    }
  }

  if (qLower.includes('จอง') || qLower.includes('ตั๋ว') || qLower.includes('รอบฉาย') || qLower.includes('หนัง') || qLower.includes('แนะนำ')) {
    botBookingState.step = 'ASK_MOVIE';
    const availableMovies = allMoviesData.length ? allMoviesData : [];
    return {
      html: `
        <p>ตอนนี้มีหนังน่าดูเข้าฉายเพียบเลยค่า (ครบทั้ง ${availableMovies.length} เรื่อง) อยากดูเรื่องไหนจิ้มเลือกได้เลยน้า 🎬</p>
        <div class="flex flex-wrap gap-1.5 pt-1.5 max-h-40 overflow-y-auto">
          ${availableMovies.map(m => `<button type="button" onclick="quickBotAction('จอง ${m.title}')" class="bg-zinc-800 hover:bg-amber-500 hover:text-slate-950 text-amber-200 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer">🎬 ${m.title}</button>`).join('')}
        </div>
      `,
      sql: `SELECT movie_id, title, duration_min, age_rating FROM movies ORDER BY movie_id;`
    };
  }

  if (qLower.includes('สวัสดี') || qLower.includes('หวัดดี') || qLower.includes('hi') || qLower.includes('hello')) {
    resetNongGrandChat();
    return { skipAppend: true };
  }

  if (qLower.includes('ขอบคุณ') || qLower.includes('thank')) {
    return {
      html: `<p>ยินดีมากเลยค่า 🙏 ถ้ามีอะไรให้น้องแกรนช่วยเพิ่ม ทักมาได้ตลอดเลยนะคะ ขอให้มีความสุขกับการดูหนังค่า 🍿✨</p>`,
      sql: `-- Polite closing`
    };
  }

  return null;
}

async function sendChatQuestion(e) {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  const question = input.value.trim();
  if (!question) return;

  const chatBox = document.getElementById('chat-messages');

  chatBox.innerHTML += `
    <div class="flex justify-end">
      <div class="bg-amber-500 text-slate-950 font-semibold px-3.5 py-2 rounded-2xl rounded-tr-sm max-w-[80%] text-xs sm:text-sm shadow">${question}</div>
    </div>`;
  input.value = '';

  const typingId = `typing_${Date.now()}`;
  chatBox.innerHTML += `
    <div id="${typingId}" class="bg-zinc-900 border border-zinc-800 px-4 py-2.5 rounded-2xl rounded-tl-sm w-fit text-xs text-zinc-400 flex items-center gap-1.5">
      <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce"></span>
      <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" style="animation-delay: 0.15s"></span>
      <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" style="animation-delay: 0.3s"></span>
    </div>`;
  chatBox.scrollTop = chatBox.scrollHeight;

  try {
    const [botReply] = await Promise.all([
      handleConversationalTicketBot(question),
      new Promise(r => setTimeout(r, 550))
    ]);

    document.getElementById(typingId)?.remove();

    if (botReply) {
      if (!botReply.skipAppend) {
        const sqlBlock = isAdminAuthenticated
          ? `<details class="pt-1">
              <summary class="text-[10px] text-zinc-500 hover:text-zinc-300 cursor-pointer select-none">ดู SQL หลังบ้าน</summary>
              <pre class="mt-1 bg-black/70 text-emerald-400 p-2 rounded-lg text-[10px] overflow-x-auto">${botReply.sql}</pre>
            </details>`
          : '';
        chatBox.innerHTML += `
          <div class="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl rounded-tl-sm max-w-[92%] text-xs sm:text-sm text-zinc-100 leading-relaxed space-y-1.5">
            ${botReply.html}
            ${sqlBlock}
          </div>`;
        // บันทึกประวัติการถาม-ตอบลงตาราง chat_logs บน Supabase
        logChatToSupabase(question, botReply.sql, botReply.html);
      }
      return;
    }

    if (question.includes('ป๊อปคอร์น') || question.includes('ของว่าง') || question.includes('เมนู')) {
      const replyHtml = `
        <p>เมนูของว่างยอดฮิตหน้าโรงค่า หอมๆ กรอบๆ เลย 🍿</p>
        <div class="space-y-1 text-xs">
          ${concessionsData.slice(0, 4).map(c => `<div class="flex justify-between bg-zinc-950 px-3 py-1.5 rounded-lg"><span>${c.name}</span><strong class="text-amber-400">${c.price} ฿</strong></div>`).join('')}
        </div>`;
      chatBox.innerHTML += `
        <div class="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl rounded-tl-sm max-w-[92%] text-xs sm:text-sm text-zinc-100 space-y-1.5">
          ${replyHtml}
        </div>`;
      logChatToSupabase(question, 'SELECT name, price FROM concession_items;', replyHtml);
      return;
    }

    if (isAdminAuthenticated) {
      const topCust = [...allCustomersData]
        .sort((a, b) => Number(b.total_lifetime_spend) - Number(a.total_lifetime_spend))
        .slice(0, 5)
        .map(c => ({ ID: c.customer_id, NAME: c.full_name, POINTS: c.current_points, SPEND: c.total_lifetime_spend }));

      chatBox.innerHTML += `
        <div class="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl rounded-tl-sm max-w-[92%] text-xs sm:text-sm text-zinc-100 space-y-2">
          <p>[Admin Mode] ข้อมูลสมาชิกยอดใช้จ่ายสูงสุด 5 อันดับแรกค่า 📊</p>
          <div class="overflow-x-auto rounded-lg border border-zinc-800">${renderHtmlTable(topCust)}</div>
        </div>`;
      logChatToSupabase(question, 'SELECT customer_id, full_name, current_points, total_lifetime_spend FROM customer_profiles ORDER BY total_lifetime_spend DESC LIMIT 5;', 'Top 5 customers report');
    } else {
      const fallbackHtml = `
        <p>อันนี้ขอเช็กกับทีมหลังบ้านแป๊บนึงนะคะ เดี๋ยวรีบมาแจ้งค่า 🙏</p>
        <p>ระหว่างนี้ถ้าอยากให้ช่วยเช็กรอบหนัง จองตั๋ว หรือเปลี่ยนที่นั่ง บอกน้องแกรนได้เลยน้า 😊</p>
      `;
      chatBox.innerHTML += `
        <div class="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl rounded-tl-sm max-w-[92%] text-xs sm:text-sm text-zinc-100 space-y-1.5">
          ${fallbackHtml}
        </div>`;
      logChatToSupabase(question, '-- Unmatched prompt', fallbackHtml);
    }
  } finally {
    document.getElementById(typingId)?.remove();
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}