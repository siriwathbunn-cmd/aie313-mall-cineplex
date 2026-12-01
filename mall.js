const SUPABASE_URL = 'https://qzzdheolaekmbhwogjel.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_nRJrYQGI6y0nUqYK9C9G5A_18d80btt';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const MONTHLY_COUPON_LIMIT = 5;

// Global State
let customersList = [];
let activeCustomer = null;
let zonesList = [];
let tiersList = [];
let storesList = [];
let productsList = [];
let inventoryList = [];
let campaignsList = [];
let couponsList = [];
let receiptsList = [];
let pointTransactionsList = [];
let storePerformanceList = [];
let customerTierOverviewList = [];
let crossRedemptionsList = [];
let parkingReportList = [];

let selectedFloorFilter = 'ALL';
let selectedCategoryFilter = 'ALL';
let selectedZoneFilter = 'ALL';
let globalSearchKeyword = '';
let botPersona = 'customer';

// แยกระบบสิทธิ์การเข้าสู่ระบบ: พนักงานห้าง (Staff) vs ลูกค้า (Customer)
const MALL_STAFF_ACCOUNTS = ['staff', 'test', 'admin', 'staff@auraavenue.co.th'];
const MALL_STAFF_PASS = '1234';
let isMallStaffAuthenticated =
  sessionStorage.getItem('aura_mall_staff') === 'true' ||
  sessionStorage.getItem('aura_is_admin') === 'true';
let mallLoggedInCustomerId = sessionStorage.getItem('aura_mall_customer_id') || null;

const CATEGORY_ACCENTS = {
  'Fashion & Apparel': { tag: 'bg-slate-950 text-white', img: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=600&q=75' },
  'Electronics & IT': { tag: 'bg-sky-950 text-white', img: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=600&q=75' },
  'Food & Beverages': { tag: 'bg-amber-950 text-amber-100', img: 'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=600&q=75' },
  'Beauty & Spa': { tag: 'bg-rose-950 text-rose-100', img: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=600&q=75' },
  'Entertainment & Hobbies': { tag: 'bg-indigo-950 text-indigo-100', img: 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=600&q=75' },
  'Supermarket & Lifestyle': { tag: 'bg-emerald-950 text-emerald-100', img: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=75' }
};

window.addEventListener('DOMContentLoaded', async () => {
  if (window.lucide) lucide.createIcons();
  setBotPersona('customer');
  await loadAllMallData();
});

// ====================================================================
// 1. LOAD ALL DATA FROM SUPABASE
// ====================================================================
async function loadAllMallData() {
  try {
    // 1. Customers & Tiers
    const { data: custData } = await supabaseClient
      .from('customer_profiles')
      .select('*, membership_tiers(*)')
      .order('customer_id', { ascending: true });
    customersList = custData || [];

    const { data: tierData } = await supabaseClient
      .from('membership_tiers')
      .select('*')
      .order('tier_id', { ascending: true });
    tiersList = tierData || [];

    // 2. Mall Zones + Stores + Categories
    const { data: zoneData } = await supabaseClient
      .from('mall_zones')
      .select('*')
      .order('zone_id', { ascending: true });
    zonesList = zoneData || [];

    const { data: storeData } = await supabaseClient
      .from('mall_stores')
      .select('*, mall_zones(zone_code, zone_name), store_categories(name, point_rate_multiplier)')
      .order('store_number', { ascending: true });
    storesList = storeData || [];

    // 3. Store Products & Inventory
    const { data: prodData } = await supabaseClient
      .from('store_products')
      .select('*, mall_stores(store_number, name, floor_level)')
      .order('product_id', { ascending: true });
    productsList = prodData || [];

    const { data: invData } = await supabaseClient
      .from('store_inventory')
      .select('*');
    inventoryList = invData || [];

    // 4. Store Receipts & Point Transactions
    const { data: recData } = await supabaseClient
      .from('store_receipts')
      .select('*, mall_stores(name, store_number), customer_profiles(full_name)')
      .order('purchase_date', { ascending: false })
      .limit(40);
    receiptsList = recData || [];

    const { data: ptData } = await supabaseClient
      .from('point_transactions')
      .select('*, customer_profiles(full_name)')
      .order('created_at', { ascending: false })
      .limit(100);
    pointTransactionsList = ptData || [];

    // 5. Campaigns & Customer Coupons
    const { data: campData } = await supabaseClient
      .from('mall_campaigns')
      .select('*')
      .order('points_required', { ascending: true });
    campaignsList = campData || [];

    const { data: coupData } = await supabaseClient
      .from('customer_coupons')
      .select('*, mall_campaigns(title, discount_value)')
      .order('coupon_id', { ascending: false });
    couponsList = coupData || [];

    // 6. Business Views
    const { data: vStore } = await supabaseClient
      .from('v_store_performance_summary')
      .select('*')
      .order('total_revenue', { ascending: false });
    storePerformanceList = vStore || [];

    const { data: vCust } = await supabaseClient
      .from('v_customer_tier_overview')
      .select('*')
      .order('actual_mall_spend', { ascending: false });
    customerTierOverviewList = vCust || [];

    const { data: vCross } = await supabaseClient
      .from('v_cross_campaign_redemptions')
      .select('*')
      .order('total_redeemed', { ascending: false });
    crossRedemptionsList = vCross || [];

    const { data: vPark } = await supabaseClient
      .from('v_parking_validation_report')
      .select('*')
      .order('parking_id', { ascending: true });
    parkingReportList = vPark || [];

    // Render Everything
    populateCustomerDropdowns();
    populateStoreDropdowns();
    applyMallAuthUI();
    renderMallZonesGrid();
    renderStoresGrid();
    renderFeaturedProducts();
    renderCampaignsAndWallet();
    renderParkingTable();
    renderAdminDashboard();
    initMallAdminAnalyticsFilters();
    renderMallAdminAnalytics();
  } catch (err) {
    console.error('Error loading mall data:', err);
  }
}

// นับจำนวนครั้งที่ลูกค้ากดแลกคูปองในเดือน/ปีปัจจุบัน (รีเซ็ตอัตโนมัติเมื่อขึ้นเดือนใหม่)
function getCustomerMonthlyRedeemedCount(customerId) {
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth();

  return pointTransactionsList.filter(pt => {
    if (Number(pt.customer_id) !== Number(customerId)) return false;
    if (pt.transaction_type !== 'COUPON_REDEEM') return false;
    if (!pt.created_at) return false;
    const d = new Date(pt.created_at);
    return d.getFullYear() === curYear && d.getMonth() === curMonth;
  }).length;
}

// ====================================================================
// 2. NAVIGATION, ROLE SWITCH, SEPARATED AUTH (CUSTOMER vs STAFF) & REGISTER
// ====================================================================
function applyMallAuthUI() {
  const btnAdmin = document.getElementById('btn-mall-admin');
  const guestBtns = document.getElementById('mall-auth-guest-btns');
  const loggedBox = document.getElementById('mall-auth-logged-box');
  const badge = document.getElementById('mall-auth-badge');
  const headerSel = document.getElementById('active-customer-select');
  const custLabel = document.getElementById('mall-customer-display-name');

  if (isMallStaffAuthenticated) {
    if (btnAdmin) btnAdmin.classList.remove('hidden');
    if (guestBtns) guestBtns.classList.add('hidden');
    if (loggedBox) loggedBox.classList.remove('hidden');
    if (badge) badge.textContent = '🛡️ พนักงานห้าง (Staff)';
    // แสดงรายชื่อสมาชิก dropdown เฉพาะฝั่งแอดมิน/พนักงานเท่านั้น
    if (headerSel) {
      headerSel.classList.remove('hidden');
      headerSel.disabled = false;
    }
    if (custLabel) custLabel.classList.add('hidden');
    if (!activeCustomer && customersList.length) {
      syncCustomerDropdown(customersList[0].customer_id);
    }
  } else if (mallLoggedInCustomerId) {
    if (btnAdmin) btnAdmin.classList.add('hidden');
    if (guestBtns) guestBtns.classList.add('hidden');
    if (loggedBox) loggedBox.classList.remove('hidden');
    if (headerSel) headerSel.classList.add('hidden');
    if (custLabel) custLabel.classList.remove('hidden');

    const matched = customersList.find(c => String(c.customer_id) === String(mallLoggedInCustomerId));
    if (matched) {
      syncCustomerDropdown(matched.customer_id);
      if (badge) badge.textContent = `👤 ${matched.full_name}`;
      if (custLabel) custLabel.textContent = `👑 ${matched.full_name}`;
    } else {
      if (badge) badge.textContent = '👤 สมาชิก Aura Privé';
      if (custLabel) custLabel.textContent = '👑 สมาชิก Aura Privé';
    }
    const adminView = document.getElementById('mall-view-admin');
    if (adminView && !adminView.classList.contains('hidden')) {
      switchMallRole('user');
    }
  } else {
    // ลูกค้าทั่วไป (ยังไม่เข้าสู่ระบบ): ซ่อนรายชื่อสมาชิกทั้งหมด
    activeCustomer = null;
    if (btnAdmin) btnAdmin.classList.add('hidden');
    if (guestBtns) guestBtns.classList.remove('hidden');
    if (loggedBox) loggedBox.classList.add('hidden');
    if (headerSel) headerSel.classList.add('hidden');
    if (custLabel) {
      custLabel.classList.remove('hidden');
      custLabel.textContent = '👤 ลูกค้าทั่วไป (ยังไม่เข้าสู่ระบบ)';
    }
    const headerPts = document.getElementById('header-member-pts');
    const uiPts = document.getElementById('ui-member-points');
    const uiTier = document.getElementById('ui-member-tier');
    if (headerPts) headerPts.textContent = '0';
    if (uiPts) uiPts.textContent = '0 PTS';
    if (uiTier) uiTier.textContent = 'Guest';
    renderCampaignsAndWallet();

    const adminView = document.getElementById('mall-view-admin');
    if (adminView && !adminView.classList.contains('hidden')) {
      switchMallRole('user');
    }
  }
}

function openMallAuthModal(tab = 'customer') {
  const modal = document.getElementById('mall-auth-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  switchMallAuthTab(tab);
}

function closeMallAuthModal() {
  const modal = document.getElementById('mall-auth-modal');
  if (modal) modal.classList.add('hidden');
  const msg = document.getElementById('mall-auth-msg');
  if (msg) msg.textContent = '';
}

function switchMallAuthTab(tab) {
  const tabs = ['customer', 'register', 'staff'];
  const forms = {
    customer: document.getElementById('form-mall-customer-login'),
    register: document.getElementById('form-mall-register'),
    staff: document.getElementById('form-mall-staff-login')
  };
  const msg = document.getElementById('mall-auth-msg');
  if (msg) msg.textContent = '';

  tabs.forEach(t => {
    const btn = document.getElementById(`tab-auth-${t}`);
    if (btn) {
      btn.className = t === tab
        ? 'py-3 bg-white text-slate-950 border-b-2 border-slate-950 cursor-pointer transition'
        : 'py-3 text-slate-500 hover:text-slate-950 cursor-pointer transition';
    }
    if (forms[t]) {
      if (t === tab) forms[t].classList.remove('hidden');
      else forms[t].classList.add('hidden');
    }
  });
}

function setMallAuthMsg(text, isError = true) {
  const msg = document.getElementById('mall-auth-msg');
  if (!msg) return;
  msg.className = `text-xs text-center mt-3 font-medium ${isError ? 'text-rose-600' : 'text-emerald-700'}`;
  msg.textContent = text;
}

async function handleMallCustomerLogin(e) {
  e.preventDefault();
  const email = document.getElementById('cust-login-email').value.trim().toLowerCase();
  const pass = document.getElementById('cust-login-pass').value.trim();

  const matched = customersList.find(c => (c.email || '').toLowerCase() === email);
  const savedPasses = JSON.parse(localStorage.getItem('aura_member_passwords') || '{}');
  const expectedPass = savedPasses[email] || '1234';

  if (!matched || pass !== expectedPass) {
    setMallAuthMsg('อีเมลหรือรหัสผ่านลูกค้าไม่ถูกต้อง (สมาชิกเดิมใช้รหัส 1234 หรือกดสมัครสมาชิกใหม่ได้เลยค่ะ)', true);
    return;
  }

  isMallStaffAuthenticated = false;
  sessionStorage.removeItem('aura_mall_staff');
  mallLoggedInCustomerId = String(matched.customer_id);
  sessionStorage.setItem('aura_mall_customer_id', mallLoggedInCustomerId);
  localStorage.setItem('aura_active_customer_id', mallLoggedInCustomerId);

  syncCustomerDropdown(matched.customer_id);
  applyMallAuthUI();
  closeMallAuthModal();
  showToast(`ยินดีต้อนรับคุณ ${matched.full_name} เข้าสู่ Aura Avenue ค่ะ`);
}

async function handleMallMemberRegister(e) {
  e.preventDefault();
  const fullName = document.getElementById('reg-full-name').value.trim();
  const email = document.getElementById('reg-email').value.trim().toLowerCase();
  const phone = document.getElementById('reg-phone').value.trim();
  const password = document.getElementById('reg-password').value.trim();

  if (customersList.some(c => (c.email || '').toLowerCase() === email)) {
    setMallAuthMsg('อีเมลนี้มีอยู่ในระบบสมาชิกแล้วค่ะ กรุณาเข้าสู่ระบบที่แท็บ "ลูกค้า"', true);
    return;
  }

  setMallAuthMsg('กำลังสร้างบัญชีสมาชิก Aura Privé...', false);

  const { data: inserted, error } = await supabaseClient
    .from('customer_profiles')
    .insert([{
      full_name: fullName,
      email: email,
      phone: phone,
      tier_id: 1,
      current_points: 100,
      total_lifetime_spend: 0
    }])
    .select('*, membership_tiers(*)');

  if (error || !inserted || !inserted[0]) {
    setMallAuthMsg('สมัครสมาชิกไม่สำเร็จ: ' + (error?.message || 'ไม่สามารถบันทึกข้อมูลได้'), true);
    return;
  }

  const newMember = inserted[0];
  const savedPasses = JSON.parse(localStorage.getItem('aura_member_passwords') || '{}');
  savedPasses[email] = password;
  localStorage.setItem('aura_member_passwords', JSON.stringify(savedPasses));

  try {
    await supabaseClient.from('point_transactions').insert([{
      customer_id: newMember.customer_id,
      points_change: 100,
      transaction_type: 'TIER_BONUS',
      reference_id: `WELCOME-${newMember.customer_id}`,
      description: 'Welcome bonus points for new Aura Privé member'
    }]);
  } catch (_) {}

  isMallStaffAuthenticated = false;
  sessionStorage.removeItem('aura_mall_staff');
  mallLoggedInCustomerId = String(newMember.customer_id);
  sessionStorage.setItem('aura_mall_customer_id', mallLoggedInCustomerId);
  localStorage.setItem('aura_active_customer_id', mallLoggedInCustomerId);

  document.getElementById('form-mall-register').reset();
  closeMallAuthModal();
  await loadAllMallData();
  syncCustomerDropdown(newMember.customer_id);
  applyMallAuthUI();
  showToast(`สมัครสมาชิกสำเร็จ! ยินดีต้อนรับคุณ ${fullName} รับทันที +100 แต้มต้อนรับ ✨`);
}

function handleMallStaffLogin(e) {
  e.preventDefault();
  const staffId = document.getElementById('staff-login-id').value.trim().toLowerCase();
  const pass = document.getElementById('staff-login-pass').value.trim();

  if (!MALL_STAFF_ACCOUNTS.includes(staffId) || pass !== MALL_STAFF_PASS) {
    setMallAuthMsg('รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง (ใช้ staff หรือ test / รหัส 1234)', true);
    return;
  }

  isMallStaffAuthenticated = true;
  mallLoggedInCustomerId = null;
  sessionStorage.setItem('aura_mall_staff', 'true');
  sessionStorage.setItem('aura_is_admin', 'true');
  sessionStorage.removeItem('aura_mall_customer_id');

  applyMallAuthUI();
  closeMallAuthModal();
  switchMallRole('admin');
  showToast('เข้าสู่ระบบพนักงานห้างเรียบร้อยแล้ว (สิทธิ์ผู้บริหาร & การเงิน)');
}

function handleMallLogout() {
  isMallStaffAuthenticated = false;
  mallLoggedInCustomerId = null;
  sessionStorage.removeItem('aura_mall_staff');
  sessionStorage.removeItem('aura_is_admin');
  sessionStorage.removeItem('aura_mall_customer_id');
  applyMallAuthUI();
  switchMallRole('user');
  showToast('ออกจากระบบเรียบร้อยแล้วค่ะ');
}

function switchMallRole(role) {
  if (role === 'admin' && !isMallStaffAuthenticated) {
    openMallAuthModal('staff');
    setMallAuthMsg('กรุณาเข้าสู่ระบบด้วยบัญชีพนักงานห้างก่อนเข้าใช้งานระบบผู้บริหารและหลังบ้านค่ะ', true);
    return;
  }
  const userView = document.getElementById('mall-view-user');
  const adminView = document.getElementById('mall-view-admin');
  const catNav = document.getElementById('central-category-nav');
  const btnUser = document.getElementById('btn-mall-user');
  const btnAdmin = document.getElementById('btn-mall-admin');

  if (role === 'user') {
    userView.classList.remove('hidden');
    adminView.classList.add('hidden');
    if (catNav) catNav.classList.remove('hidden');
    btnUser.className = 'px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold transition cursor-pointer';
    btnAdmin.className = `${isMallStaffAuthenticated ? '' : 'hidden '}px-3.5 py-1.5 rounded-lg text-slate-300 hover:bg-slate-700 font-medium transition cursor-pointer`;
    setBotPersona('customer');
  } else {
    userView.classList.add('hidden');
    adminView.classList.remove('hidden');
    if (catNav) catNav.classList.add('hidden');
    btnAdmin.className = 'px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold transition cursor-pointer';
    btnUser.className = 'px-3.5 py-1.5 rounded-lg text-slate-300 hover:bg-slate-700 font-medium transition cursor-pointer';
    setBotPersona('admin');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function scrollToSection(id) {
  switchMallRole('user');
  setTimeout(() => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 60);
}

function handleGlobalSearch(val) {
  globalSearchKeyword = val.toLowerCase().trim();
  renderStoresGrid();
  renderFeaturedProducts();
}

function showToast(msg) {
  const toast = document.getElementById('mall-toast');
  document.getElementById('mall-toast-text').textContent = msg;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3400);
}

// ====================================================================
// 3. CUSTOMER PROFILE SYNC
// ====================================================================
function populateCustomerDropdowns() {
  const headerSel = document.getElementById('active-customer-select');
  const posSel = document.getElementById('pos-customer-select');
  if (!customersList.length) return;

  const savedVal = localStorage.getItem('aura_active_customer_id');
  const savedId = savedVal && savedVal !== 'GUEST' ? Number(savedVal) : null;
  const prevId = activeCustomer ? activeCustomer.customer_id : (savedId || customersList[0].customer_id);
  const optionsHtml = customersList.map(c => `
    <option value="${c.customer_id}">
      #${c.customer_id} ${c.full_name} (${c.membership_tiers?.tier_name || 'Member'})
    </option>
  `).join('');

  if (headerSel) {
    headerSel.innerHTML = optionsHtml;
    headerSel.value = prevId;
  }
  if (posSel) {
    posSel.innerHTML = optionsHtml;
    posSel.value = prevId;
  }
  syncCustomerDropdown(prevId);
}

function handleCustomerChange() {
  const id = Number(document.getElementById('active-customer-select').value);
  syncCustomerDropdown(id);
}

function syncCustomerDropdown(id) {
  const numId = Number(id);
  activeCustomer = customersList.find(c => c.customer_id === numId) || customersList[0];
  if (activeCustomer) localStorage.setItem('aura_active_customer_id', String(activeCustomer.customer_id));
  if (!activeCustomer) return;

  const headerSel = document.getElementById('active-customer-select');
  const posSel = document.getElementById('pos-customer-select');
  if (headerSel) headerSel.value = activeCustomer.customer_id;
  if (posSel) posSel.value = activeCustomer.customer_id;

  const tier = activeCustomer.membership_tiers || {};
  const ptsFormatted = Number(activeCustomer.current_points || 0).toLocaleString();

  const headerPts = document.getElementById('header-member-pts');
  const uiPts = document.getElementById('ui-member-points');
  const uiTier = document.getElementById('ui-member-tier');
  if (headerPts) headerPts.textContent = ptsFormatted;
  if (uiPts) uiPts.textContent = `${ptsFormatted} PTS`;
  if (uiTier) uiTier.textContent = tier.tier_name || 'Classic';

  updatePosPreview();
  renderCampaignsAndWallet();
}

// ====================================================================
// 4. MALL ZONES, BRAND DIRECTORY & FEATURED PRODUCTS (CENTRAL EDITORIAL)
// ====================================================================
const ZONE_SPOT_GUIDE = {
  'ZN-FASHION-1': { icon: '👗', highlight: 'มุมช้อปแฟชั่นแบรนด์เนม, Muji Minimal & Central Food Hall' },
  'ZN-TECH-2': { icon: '💻', highlight: 'โซนลองแกดเจ็ต มือถือ คอมพิวเตอร์ และอุปกรณ์เสริมไอที' },
  'ZN-BEAUTY-2': { icon: '💄', highlight: 'มุมบิวตี้ สกินแคร์ น้ำหอม และร้านสุขภาพครบวงจร' },
  'ZN-DINING-3': { icon: '🍽️', highlight: 'มุมนัดกินข้าว บุฟเฟ่ต์ คาเฟ่นั่งชิล และของหวานยอดฮิต (แต้ม x1.20)' },
  'ZN-ENTERTAIN-4': { icon: '📚', highlight: 'มุมเงียบอ่านหนังสือ Kinokuniya, B2S Think Space, Loft & ของเล่น' },
  'ZN-CINE-5': { icon: '🎬', highlight: 'โซนโรงภาพยนตร์ Grand Cineplex (IMAX / 4DX / Standard) & เลาจน์รอชมหนัง' }
};

function renderMallZonesGrid() {
  const grid = document.getElementById('mall-zones-grid');
  if (!grid) return;

  if (!zonesList.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-8 text-xs text-slate-400">ยังไม่มีข้อมูลโซนในฐานข้อมูล</div>`;
    return;
  }

  grid.innerHTML = zonesList.map(z => {
    const storeCount = storesList.filter(s => Number(s.zone_id) === Number(z.zone_id)).length;
    const guide = ZONE_SPOT_GUIDE[z.zone_code] || { icon: '🏬', highlight: 'โซนร้านค้าและบริการภายในศูนย์การค้า' };
    const isActive = String(selectedZoneFilter) === String(z.zone_id);

    return `
      <div onclick="filterStoresByZone(${z.zone_id})"
        class="brand-tile cursor-pointer border p-5 flex flex-col justify-between space-y-4 transition ${isActive ? 'bg-slate-950 text-white border-slate-950' : 'bg-white text-slate-900 border-slate-200 hover:border-slate-950'}">
        <div class="space-y-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-mono font-bold tracking-wider ${isActive ? 'text-amber-300' : 'text-sky-800'}">${z.zone_code} • FLOOR ${z.floor_level}</span>
            <span class="px-2 py-0.5 text-[10px] font-bold ${isActive ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-700'}">${storeCount} ร้าน</span>
          </div>
          <h3 class="font-editorial font-bold text-lg flex items-center gap-2">
            <span>${guide.icon}</span>
            <span>${z.zone_name}</span>
          </h3>
          <p class="text-xs leading-relaxed ${isActive ? 'text-slate-300' : 'text-slate-500'}">${guide.highlight}</p>
        </div>
        <div class="pt-3 border-t ${isActive ? 'border-slate-800' : 'border-slate-100'} flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
          <span>${isActive ? 'กำลังแสดงโซนนี้ ✓' : 'ดูร้านค้าในโซนนี้ →'}</span>
        </div>
      </div>
    `;
  }).join('');
}

function filterStoresByZone(zoneId) {
  selectedZoneFilter = String(selectedZoneFilter) === String(zoneId) ? 'ALL' : String(zoneId);
  selectedFloorFilter = 'ALL';
  selectedCategoryFilter = 'ALL';
  renderMallZonesGrid();
  renderStoresGrid();
  scrollToSection('section-brands');
}

function filterStoresByCategory(catName, btnEl) {
  selectedCategoryFilter = catName;
  selectedZoneFilter = 'ALL';
  renderMallZonesGrid();
  document.querySelectorAll('.cat-nav-btn').forEach(b => {
    b.className = 'cat-nav-btn hover:text-slate-950 pb-1 cursor-pointer';
  });
  if (btnEl) {
    btnEl.className = 'cat-nav-btn text-slate-950 font-bold border-b-2 border-slate-950 pb-1 cursor-pointer';
  }
  renderStoresGrid();
  if (catName !== 'ALL') {
    scrollToSection('section-brands');
  }
}

function filterStoresByFloor(floor, btnEl) {
  selectedFloorFilter = floor;
  selectedZoneFilter = 'ALL';
  renderMallZonesGrid();
  document.querySelectorAll('.floor-btn').forEach(b => {
    b.className = 'floor-btn px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-medium cursor-pointer';
  });
  if (btnEl) {
    btnEl.className = 'floor-btn px-3.5 py-1.5 bg-slate-950 text-white text-xs font-semibold cursor-pointer';
  }
  renderStoresGrid();
}

function renderStoresGrid() {
  const grid = document.getElementById('mall-stores-grid');
  const filtered = storesList.filter(s => {
    const matchFloor = selectedFloorFilter === 'ALL' || String(s.floor_level) === selectedFloorFilter;
    const matchCat = selectedCategoryFilter === 'ALL' || (s.store_categories?.name || '') === selectedCategoryFilter;
    const matchZone = selectedZoneFilter === 'ALL' || String(s.zone_id) === String(selectedZoneFilter);
    const matchKey = !globalSearchKeyword ||
      s.name.toLowerCase().includes(globalSearchKeyword) ||
      (s.store_categories?.name || '').toLowerCase().includes(globalSearchKeyword) ||
      (s.mall_zones?.zone_name || '').toLowerCase().includes(globalSearchKeyword) ||
      (s.store_number || '').toLowerCase().includes(globalSearchKeyword);
    return matchFloor && matchCat && matchZone && matchKey;
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="col-span-full bg-slate-50 border border-slate-200 p-10 text-center text-xs text-slate-500">ไม่พบร้านค้าที่ตรงกับเงื่อนไขการค้นหา</div>`;
    return;
  }

  grid.innerHTML = filtered.map(s => {
    const catName = s.store_categories?.name || 'Lifestyle';
    const zoneName = s.mall_zones?.zone_name || 'Main Atrium';
    const rate = s.store_categories?.point_rate_multiplier || 1.0;
    const accent = CATEGORY_ACCENTS[catName] || { tag: 'bg-slate-900 text-white' };

    return `
      <div class="brand-tile bg-white border border-slate-200 p-6 flex flex-col justify-between space-y-5">
        <div class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-mono font-bold tracking-wider text-slate-400">${s.store_number} • FLOOR ${s.floor_level}</span>
            <span class="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${accent.tag}">
              ${catName}
            </span>
          </div>
          <h3 class="font-editorial font-bold text-xl text-slate-950 tracking-wide">${s.name}</h3>
          <p class="text-xs text-slate-500">${zoneName}</p>
        </div>

        <div class="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
          <span class="text-sky-900 font-bold">รับแต้ม x${Number(rate).toFixed(2)}</span>
          <button onclick="openInfoModal('${s.name.replace(/'/g, "")} (${s.store_number})', 'ตั้งอยู่ที่ชั้น ${s.floor_level} โซน ${zoneName} • หมวดหมู่ ${catName} • สมาชิก Aura Privé รับคะแนนสะสมคูณ ${Number(rate).toFixed(2)} เท่าทุกยอดใช้จ่าย')"
            class="text-slate-950 hover:text-sky-800 font-bold uppercase tracking-wider text-[11px] underline cursor-pointer">
            ข้อมูลร้านค้า →
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderFeaturedProducts() {
  const grid = document.getElementById('featured-products-grid');
  if (!grid) return;

  const filteredProds = productsList.filter(p =>
    !globalSearchKeyword ||
    p.name.toLowerCase().includes(globalSearchKeyword) ||
    (p.mall_stores?.name || '').toLowerCase().includes(globalSearchKeyword)
  ).slice(0, 10);

  if (!filteredProds.length) {
    grid.innerHTML = '<p class="col-span-full text-xs text-slate-400">ไม่พบรายการสินค้าที่ค้นหา</p>';
    return;
  }

  grid.innerHTML = filteredProds.map(p => `
    <div class="bg-white border border-slate-200 p-4 flex flex-col justify-between space-y-3 hover:border-slate-950 transition">
      <div class="space-y-1">
        <span class="text-[10px] font-bold uppercase tracking-wider text-sky-800 block">${p.mall_stores?.name || 'Flagship Store'}</span>
        <h4 class="font-bold text-xs sm:text-sm text-slate-900 line-clamp-2">${p.name}</h4>
        <span class="text-[10px] font-mono text-slate-400 block">SKU: ${p.product_code || '-'}</span>
      </div>
      <div class="pt-2 border-t border-slate-100 flex items-baseline justify-between">
        <span class="font-extrabold text-sm text-slate-950">${Number(p.price).toLocaleString()} ฿</span>
        <span class="text-[10px] text-emerald-700 font-semibold">In Stock</span>
      </div>
    </div>
  `).join('');
}

function quickSelectStoreForReceipt(storeId) {
  const select = document.getElementById('pos-store-select');
  if (select) {
    select.value = storeId;
    updatePosPreview();
  }
  scrollToSection('section-pos-parking');
}

// ====================================================================
// 5. CAMPAIGNS & COUPON WALLET (จำกัดสิทธิ์แลก 5 โค้ด/เดือน + ตัดสิทธิ์ข้ามระบบ)
// ====================================================================
function renderCampaignsAndWallet() {
  const campGrid = document.getElementById('mall-campaigns-grid');
  const walletList = document.getElementById('customer-wallet-list');

  const usedThisMonth = activeCustomer ? getCustomerMonthlyRedeemedCount(activeCustomer.customer_id) : 0;
  const remainingQuota = Math.max(0, MONTHLY_COUPON_LIMIT - usedThisMonth);
  const isQuotaReached = usedThisMonth >= MONTHLY_COUPON_LIMIT;

  const quotaBannerHtml = `
    <div class="col-span-full flex flex-wrap items-center justify-between gap-2 px-4 py-3 border ${isQuotaReached ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-sky-50/80 border-sky-200 text-sky-950'} text-xs">
      <div class="font-semibold">
        📅 โควตาแลกคูปองส่วนลดประจำเดือนนี้:
        <span class="font-extrabold underline ml-1">ใช้ไปแล้ว ${usedThisMonth} / ${MONTHLY_COUPON_LIMIT} โค้ด</span>
        <span class="text-[11px] opacity-80 ml-1">(คงเหลือ ${remainingQuota} โค้ด • รีเซ็ตทุกวันที่ 1 ของเดือนถัดไป)</span>
      </div>
      ${isQuotaReached ? '<span class="px-2.5 py-0.5 bg-rose-700 text-white text-[10px] font-bold uppercase">ครบโควตาเดือนนี้แล้ว</span>' : ''}
    </div>
  `;

  campGrid.innerHTML = quotaBannerHtml + campaignsList.map(c => {
    const hasEnoughPoints = (activeCustomer?.current_points || 0) >= c.points_required;
    const canRedeem = hasEnoughPoints && !isQuotaReached;

    let btnLabel = 'แลกคูปองสิทธิ์ทันที';
    if (isQuotaReached) btnLabel = `ครบสิทธิ์ ${MONTHLY_COUPON_LIMIT} โค้ด/เดือนแล้ว`;
    else if (!hasEnoughPoints) btnLabel = 'คะแนนสะสมไม่เพียงพอ';

    return `
      <div class="bg-white border border-slate-200 p-5 flex flex-col justify-between space-y-4 hover:border-slate-950 transition">
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="px-2.5 py-0.5 bg-slate-950 text-amber-300 text-[10px] font-bold tracking-wider uppercase">
              ใช้ ${c.points_required} PTS
            </span>
            <span class="text-xs font-extrabold text-sky-900">ส่วนลด ${Number(c.discount_value).toLocaleString()} ฿</span>
          </div>
          <h4 class="font-bold text-sm text-slate-950 leading-snug">${c.title}</h4>
          <p class="text-[11px] text-slate-500">ขั้นต่ำ ${Number(c.min_spend_required).toLocaleString()} ฿ • หมดเขต ${c.end_date}</p>
        </div>

        <button onclick="redeemCampaignCoupon(${c.campaign_id}, ${c.points_required}, '${c.title.replace(/'/g, "")}')"
          ${canRedeem ? '' : 'disabled'}
          class="w-full py-2.5 text-xs font-bold uppercase tracking-wider transition ${canRedeem ? 'bg-slate-950 hover:bg-sky-900 text-white cursor-pointer' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}">
          ${btnLabel}
        </button>
      </div>
    `;
  }).join('');

  const myCoupons = couponsList.filter(cp => cp.customer_id === activeCustomer?.customer_id);
  if (!myCoupons.length) {
    walletList.innerHTML = '<p class="text-xs text-slate-400 py-4 text-center">ยังไม่มีคูปองในกระเป๋าของสมาชิกท่านนี้</p>';
    return;
  }

  walletList.innerHTML = myCoupons.map(cp => `
    <div class="p-3.5 border ${cp.is_used ? 'border-slate-200 bg-slate-100/70 opacity-65' : 'border-sky-300 bg-sky-50/50'} flex items-center justify-between gap-2">
      <div>
        <div class="font-mono text-xs font-extrabold ${cp.is_used ? 'line-through text-slate-500' : 'text-slate-950'}">${cp.coupon_code}</div>
        <div class="text-[11px] text-slate-600 mt-0.5">${cp.mall_campaigns?.title || 'Mall Loyalty Coupon'}</div>
        <div class="text-[10px] text-slate-400">${cp.is_used ? 'ตัดสิทธิ์ใช้งานที่โรงภาพยนตร์แล้ว' : `หมดอายุ: ${cp.expires_at}`}</div>
      </div>
      <span class="px-2.5 py-0.5 text-[10px] font-bold uppercase shrink-0 ${cp.is_used ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'}">
        ${cp.is_used ? 'ใช้แล้ว' : 'พร้อมใช้'}
      </span>
    </div>
  `).join('');
}

async function redeemCampaignCoupon(campaignId, pointsRequired, title) {
  if (!activeCustomer || activeCustomer.current_points < pointsRequired) return;

  // ตรวจสอบโควตาจำกัด 5 โค้ด/เดือน ก่อนทำการแลก
  const usedThisMonth = getCustomerMonthlyRedeemedCount(activeCustomer.customer_id);
  if (usedThisMonth >= MONTHLY_COUPON_LIMIT) {
    alert(`ขออภัยค่ะ บัญชีของคุณใช้สิทธิ์แลกคูปองครบ ${MONTHLY_COUPON_LIMIT} โค้ดสำหรับเดือนนี้แล้ว (สิทธิ์จะรีเซ็ตในเดือนถัดไป)`);
    return;
  }

  const couponCode = `CPN-${campaignId}${activeCustomer.customer_id}-${Math.floor(100 + Math.random() * 900)}`;

  const { error } = await supabaseClient.from('customer_coupons').insert([{
    campaign_id: campaignId,
    customer_id: activeCustomer.customer_id,
    coupon_code: couponCode,
    is_used: false,
    redeemed_with_points: pointsRequired,
    expires_at: '2026-12-31'
  }]);

  if (error) {
    alert('แลกคูปองไม่สำเร็จ: ' + error.message);
    return;
  }

  const updatedPts = Number(activeCustomer.current_points) - pointsRequired;
  await supabaseClient
    .from('customer_profiles')
    .update({ current_points: updatedPts })
    .eq('customer_id', activeCustomer.customer_id);

  await supabaseClient.from('point_transactions').insert([{
    customer_id: activeCustomer.customer_id,
    points_change: -pointsRequired,
    transaction_type: 'COUPON_REDEEM',
    reference_id: couponCode,
    description: `Redeemed (${usedThisMonth + 1}/${MONTHLY_COUPON_LIMIT} this month): ${title}`
  }]);

  showToast(`แลกคูปอง ${couponCode} สำเร็จ! (ใช้สิทธิ์เดือนนี้ ${usedThisMonth + 1}/${MONTHLY_COUPON_LIMIT} โค้ด)`);
  await loadAllMallData();
}

// ====================================================================
// 6. RECEIPT RECORDING & SMART PARKING
// ====================================================================
function populateStoreDropdowns() {
  const posSel = document.getElementById('pos-store-select');
  const crudSel = document.getElementById('crud-prod-store');
  if (!storesList.length) return;

  const optionsHtml = storesList.map(s => `
    <option value="${s.store_id}" data-rate="${s.store_categories?.point_rate_multiplier || 1}">
      [${s.store_number}] ${s.name} (ชั้น ${s.floor_level} • x${s.store_categories?.point_rate_multiplier || 1})
    </option>
  `).join('');

  if (posSel) posSel.innerHTML = optionsHtml;
  if (crudSel) crudSel.innerHTML = optionsHtml;
  updatePosPreview();
}

function updatePosPreview() {
  const amount = Number(document.getElementById('pos-amount-input')?.value || 0);
  const storeSelect = document.getElementById('pos-store-select');
  const storeRate = Number(storeSelect?.options[storeSelect.selectedIndex]?.dataset.rate || 1);
  const tierRate = Number(activeCustomer?.membership_tiers?.point_multiplier || 1);

  const basePts = Math.floor(amount / 10);
  const totalPts = Math.round(basePts * storeRate * tierRate);

  const multEl = document.getElementById('pos-multiplier-info');
  const totEl = document.getElementById('pos-total-pts');
  if (multEl) multEl.textContent = `Tier x${tierRate.toFixed(2)} × ร้านค้า x${storeRate.toFixed(2)}`;
  if (totEl) totEl.textContent = `+${totalPts.toLocaleString()} PTS`;
}

async function submitStoreReceipt(e) {
  e.preventDefault();
  if (!activeCustomer) return;

  const storeId = Number(document.getElementById('pos-store-select').value);
  const amount = Number(document.getElementById('pos-amount-input').value);
  const storeSelect = document.getElementById('pos-store-select');
  const storeRate = Number(storeSelect?.options[storeSelect.selectedIndex]?.dataset.rate || 1);
  const tierRate = Number(activeCustomer?.membership_tiers?.point_multiplier || 1);
  const pointsEarned = Math.max(1, Math.round((amount / 10) * storeRate * tierRate));

  const receiptNumber = `RC-20261117-${Math.floor(100 + Math.random() * 900)}`;

  const { error: recErr } = await supabaseClient.from('store_receipts').insert([{
    customer_id: activeCustomer.customer_id,
    store_id: storeId,
    receipt_number: receiptNumber,
    total_spend: amount,
    points_earned: pointsEarned
  }]);

  if (recErr) {
    alert('เกิดข้อผิดพลาด: ' + recErr.message);
    return;
  }

  await supabaseClient.from('point_transactions').insert([{
    customer_id: activeCustomer.customer_id,
    points_change: pointsEarned,
    transaction_type: 'PURCHASE_EARN',
    reference_id: receiptNumber,
    description: `Earned from receipt ${receiptNumber}`
  }]);

  const newPoints = Number(activeCustomer.current_points || 0) + pointsEarned;
  const newSpend = Number(activeCustomer.total_lifetime_spend || 0) + amount;

  await supabaseClient
    .from('customer_profiles')
    .update({ current_points: newPoints, total_lifetime_spend: newSpend })
    .eq('customer_id', activeCustomer.customer_id);

  showToast(`บันทึกใบเสร็จ ${receiptNumber} สำเร็จ! รับเพิ่ม +${pointsEarned} คะแนน`);
  await loadAllMallData();
}

function renderParkingTable() {
  const container = document.getElementById('parking-report-table');
  if (!container) return;
  if (!parkingReportList.length) {
    container.innerHTML = '<p class="p-4 text-xs text-slate-400">ไม่พบข้อมูลการจอดรถ</p>';
    return;
  }

  container.innerHTML = `
    <table class="min-w-full text-xs text-left border-collapse">
      <thead class="bg-slate-950 text-white uppercase text-[10px] tracking-wider sticky top-0">
        <tr>
          <th class="px-3.5 py-3">ทะเบียนรถ</th>
          <th class="px-3.5 py-3">สมาชิก</th>
          <th class="px-3.5 py-3">Tier</th>
          <th class="px-3.5 py-3 text-right">ชม.จอด</th>
          <th class="px-3.5 py-3 text-right">ส่วนลดใบเสร็จ</th>
          <th class="px-3.5 py-3 text-right">ชำระสุทธิ</th>
          <th class="px-3.5 py-3">ใบเสร็จอ้างอิง</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-200 bg-white">
        ${parkingReportList.map(p => `
          <tr class="hover:bg-slate-50">
            <td class="px-3.5 py-2.5 font-bold text-slate-950">${p.license_plate}</td>
            <td class="px-3.5 py-2.5">${p.customer_name || '-'}</td>
            <td class="px-3.5 py-2.5"><span class="px-2 py-0.5 bg-slate-100 font-bold text-[10px]">${p.tier_name || '-'}</span></td>
            <td class="px-3.5 py-2.5 text-right">${p.total_hours} ชม.</td>
            <td class="px-3.5 py-2.5 text-right text-emerald-700 font-semibold">-${Number(p.validated_discount).toFixed(2)} ฿</td>
            <td class="px-3.5 py-2.5 text-right font-extrabold text-slate-950">${Number(p.net_fee).toFixed(2)} ฿</td>
            <td class="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">${p.receipt_number || '-'}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

// ====================================================================
// 7. ADMIN DASHBOARD: FINANCIALS, PRODUCTS & INVENTORY
// ====================================================================
function renderAdminDashboard() {
  // 1. Financial KPIs
  const totalMallRev = storePerformanceList.reduce((acc, s) => acc + Number(s.total_revenue || 0), 0);
  const totalReceipts = storePerformanceList.reduce((acc, s) => acc + Number(s.receipt_count || 0), 0);
  const avgTicket = totalReceipts > 0 ? totalMallRev / totalReceipts : 0;

  const netParkingRev = parkingReportList.reduce((acc, p) => acc + Number(p.net_fee || 0), 0);
  const totalParkingDisc = parkingReportList.reduce((acc, p) => acc + Number(p.validated_discount || 0), 0);

  const totalCrossCount = crossRedemptionsList.reduce((acc, c) => acc + Number(c.total_redeemed || 0), 0);
  const totalCrossDisc = crossRedemptionsList.reduce((acc, c) => acc + Number(c.total_discount_given || 0), 0);

  document.getElementById('kpi-total-revenue').textContent = `${totalMallRev.toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿`;
  document.getElementById('kpi-total-receipts').textContent = `จากใบเสร็จทั้งหมด ${totalReceipts.toLocaleString()} บิล`;
  document.getElementById('kpi-avg-ticket').textContent = `${avgTicket.toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿`;
  document.getElementById('kpi-parking-revenue').textContent = `${netParkingRev.toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿`;
  document.getElementById('kpi-parking-discount').textContent = `ส่วนลดจากใบเสร็จรวม ${totalParkingDisc.toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿`;
  document.getElementById('kpi-coupon-discount').textContent = `${totalCrossDisc.toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿`;
  document.getElementById('kpi-cross-redemptions').textContent = `แลกใช้ที่โรงหนังทั้งหมด ${totalCrossCount} ครั้ง`;

  // 2. Category Revenue Bars
  const catMap = {};
  storePerformanceList.forEach(s => {
    const cat = s.category_name || 'Other';
    catMap[cat] = (catMap[cat] || 0) + Number(s.total_revenue || 0);
  });

  const sortedCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  const maxCatVal = sortedCats.length ? sortedCats[0][1] : 1;

  document.getElementById('admin-category-bars').innerHTML = sortedCats.map(([cat, rev]) => {
    const pct = Math.max(4, Math.round((rev / (maxCatVal || 1)) * 100));
    const sharePct = totalMallRev > 0 ? ((rev / totalMallRev) * 100).toFixed(1) : '0.0';
    return `
      <div class="space-y-1">
        <div class="flex justify-between text-xs">
          <span class="font-bold text-slate-800">${cat}</span>
          <span class="font-extrabold text-slate-950">${rev.toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿ <span class="text-slate-400 font-normal">(${sharePct}%)</span></span>
        </div>
        <div class="w-full h-2 bg-slate-200 overflow-hidden">
          <div class="h-full bg-slate-950" style="width: ${pct}%"></div>
        </div>
      </div>
    `;
  }).join('');

  // 3. Store Revenue Table
  document.getElementById('admin-store-revenue-table').innerHTML = `
    <table class="min-w-full text-xs text-left border-collapse">
      <thead class="bg-slate-950 text-white uppercase text-[10px] tracking-wider sticky top-0">
        <tr>
          <th class="px-3.5 py-3">รหัสร้าน</th>
          <th class="px-3.5 py-3">ชื่อแบรนด์ร้านค้า</th>
          <th class="px-3.5 py-3">หมวดหมู่</th>
          <th class="px-3.5 py-3 text-right">จำนวนบิล</th>
          <th class="px-3.5 py-3 text-right">เฉลี่ย/บิล</th>
          <th class="px-3.5 py-3 text-right">รายได้รวม (฿)</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-200 bg-white">
        ${storePerformanceList.map(s => `
          <tr class="hover:bg-slate-50">
            <td class="px-3.5 py-2.5 font-mono text-slate-500">${s.store_number}</td>
            <td class="px-3.5 py-2.5 font-bold text-slate-950">${s.store_name}</td>
            <td class="px-3.5 py-2.5 text-slate-600">${s.category_name}</td>
            <td class="px-3.5 py-2.5 text-right">${s.receipt_count}</td>
            <td class="px-3.5 py-2.5 text-right text-slate-600">${Number(s.avg_spend_per_receipt).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            <td class="px-3.5 py-2.5 text-right font-extrabold text-sky-900">${Number(s.total_revenue).toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  // 4. Products & Inventory Table
  renderAdminProductsInventoryTable();

  // 5. Receipts Ledger Table
  document.getElementById('admin-receipts-ledger-table').innerHTML = `
    <table class="min-w-full text-xs text-left border-collapse">
      <thead class="bg-slate-950 text-white uppercase text-[10px] tracking-wider sticky top-0">
        <tr>
          <th class="px-3.5 py-2.5">เลขที่ใบเสร็จ</th>
          <th class="px-3.5 py-2.5">ร้านค้า</th>
          <th class="px-3.5 py-2.5">ลูกค้า</th>
          <th class="px-3.5 py-2.5 text-right">แต้มที่ได้</th>
          <th class="px-3.5 py-2.5 text-right">ยอดเงินสุทธิ</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-200 bg-white">
        ${receiptsList.map(r => `
          <tr class="hover:bg-slate-50">
            <td class="px-3.5 py-2 font-mono font-bold text-slate-900">${r.receipt_number}</td>
            <td class="px-3.5 py-2">${r.mall_stores?.name || '-'}</td>
            <td class="px-3.5 py-2 text-slate-600">${r.customer_profiles?.full_name || '-'}</td>
            <td class="px-3.5 py-2 text-right text-sky-800 font-semibold">+${r.points_earned}</td>
            <td class="px-3.5 py-2 text-right font-extrabold text-slate-950">${Number(r.total_spend).toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  // 6. Point Transactions Ledger Table
  document.getElementById('admin-points-ledger-table').innerHTML = `
    <table class="min-w-full text-xs text-left border-collapse">
      <thead class="bg-slate-950 text-white uppercase text-[10px] tracking-wider sticky top-0">
        <tr>
          <th class="px-3.5 py-2.5">รหัสอ้างอิง</th>
          <th class="px-3.5 py-2.5">สมาชิก</th>
          <th class="px-3.5 py-2.5">ประเภทธุรกรรม</th>
          <th class="px-3.5 py-2.5 text-right">เปลี่ยนแปลงแต้ม</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-200 bg-white">
        ${pointTransactionsList.slice(0, 35).map(pt => `
          <tr class="hover:bg-slate-50">
            <td class="px-3.5 py-2 font-mono text-slate-600">${pt.reference_id || '-'}</td>
            <td class="px-3.5 py-2 font-semibold text-slate-900">${pt.customer_profiles?.full_name || '-'}</td>
            <td class="px-3.5 py-2"><span class="px-2 py-0.5 bg-slate-100 text-[10px] font-bold">${pt.transaction_type}</span></td>
            <td class="px-3.5 py-2 text-right font-extrabold ${pt.points_change >= 0 ? 'text-emerald-700' : 'text-rose-700'}">
              ${pt.points_change >= 0 ? '+' : ''}${pt.points_change} PTS
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderAdminProductsInventoryTable() {
  const container = document.getElementById('admin-products-inventory-table');
  if (!productsList.length) {
    container.innerHTML = '<p class="p-4 text-xs text-slate-400">ไม่พบรายการสินค้าในระบบ</p>';
    return;
  }

  container.innerHTML = `
    <table class="min-w-full text-xs text-left border-collapse">
      <thead class="bg-slate-950 text-white uppercase text-[10px] tracking-wider sticky top-0">
        <tr>
          <th class="px-3.5 py-3">SKU</th>
          <th class="px-3.5 py-3">ชื่อสินค้า (Product Name)</th>
          <th class="px-3.5 py-3">ร้านค้า (Store)</th>
          <th class="px-3.5 py-3 text-right">ราคาขาย (฿)</th>
          <th class="px-3.5 py-3 text-right">สต็อกคงเหลือ</th>
          <th class="px-3.5 py-3 text-center">จัดการ</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-200 bg-white">
        ${productsList.map(p => {
          const inv = inventoryList.find(i => i.product_id === p.product_id);
          const qty = inv ? inv.stock_quantity : 25;
          return `
            <tr class="hover:bg-slate-50">
              <td class="px-3.5 py-2.5 font-mono text-slate-500">${p.product_code || '-'}</td>
              <td class="px-3.5 py-2.5 font-bold text-slate-950">${p.name}</td>
              <td class="px-3.5 py-2.5 text-slate-600">${p.mall_stores?.name || '-'} (ชั้น ${p.mall_stores?.floor_level || '-'})</td>
              <td class="px-3.5 py-2.5 text-right font-extrabold text-slate-950">${Number(p.price).toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿</td>
              <td class="px-3.5 py-2.5 text-right">
                <span class="px-2 py-0.5 text-[10px] font-bold ${qty <= 15 ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}">
                  ${qty} ชิ้น
                </span>
              </td>
              <td class="px-3.5 py-2.5 text-center space-x-2">
                <button onclick='editMallProductCRUD(${JSON.stringify(p)})' class="text-sky-800 hover:underline font-bold cursor-pointer">แก้ไข</button>
                <button onclick="deleteMallProductCRUD(${p.product_id})" class="text-rose-700 hover:underline font-bold cursor-pointer">ลบ</button>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

async function saveMallProductCRUD(e) {
  e.preventDefault();
  const id = document.getElementById('crud-prod-id').value;
  const payload = {
    store_id: Number(document.getElementById('crud-prod-store').value),
    product_code: document.getElementById('crud-prod-code').value.trim(),
    name: document.getElementById('crud-prod-name').value.trim(),
    price: Number(document.getElementById('crud-prod-price').value),
    is_available: true
  };

  if (id) {
    await supabaseClient.from('store_products').update(payload).eq('product_id', id);
    showToast('อัปเดตข้อมูลสินค้าเรียบร้อยแล้ว');
  } else {
    const { data: inserted } = await supabaseClient.from('store_products').insert([payload]).select();
    if (inserted && inserted[0]) {
      await supabaseClient.from('store_inventory').insert([{
        product_id: inserted[0].product_id,
        store_id: payload.store_id,
        stock_quantity: 50
      }]);
    }
    showToast('เพิ่มสินค้าใหม่เข้าสู่แคตตาล็อกห้างเรียบร้อยแล้ว');
  }

  resetMallProductForm();
  await loadAllMallData();
}

function editMallProductCRUD(item) {
  document.getElementById('crud-prod-id').value = item.product_id;
  document.getElementById('crud-prod-store').value = item.store_id;
  document.getElementById('crud-prod-code').value = item.product_code || '';
  document.getElementById('crud-prod-name').value = item.name;
  document.getElementById('crud-prod-price').value = item.price;
  document.getElementById('crud-prod-btn').textContent = 'อัปเดตสินค้า';
}

async function deleteMallProductCRUD(id) {
  if (!confirm('ยืนยันการลบสินค้ารายการนี้ออกจากระบบห้าง?')) return;
  await supabaseClient.from('store_products').delete().eq('product_id', id);
  showToast('ลบรายการสินค้าเรียบร้อยแล้ว');
  await loadAllMallData();
}

function resetMallProductForm() {
  document.getElementById('mall-product-form').reset();
  document.getElementById('crud-prod-id').value = '';
  document.getElementById('crud-prod-btn').textContent = 'บันทึกสินค้า';
}

// ====================================================================
// 8. DUAL-MODE CONCIERGE & ADMIN CHATBOT (น้องออร่า แนะนำสถานที่ & มุมต่างๆ ในห้าง)
// ====================================================================
function toggleMallBotModal(show) {
  const modal = document.getElementById('mall-bot-modal');
  if (show) modal.classList.remove('hidden');
  else modal.classList.add('hidden');
}

function setBotPersona(persona) {
  botPersona = persona;
  const btnCust = document.getElementById('bot-mode-customer');
  const btnAdmin = document.getElementById('bot-mode-admin');
  const promptsBox = document.getElementById('bot-quick-prompts');

  if (persona === 'customer') {
    btnCust.className = 'px-3 py-1 bg-slate-950 text-white font-semibold cursor-pointer transition';
    btnAdmin.className = 'px-3 py-1 bg-white text-slate-700 border border-slate-300 font-semibold cursor-pointer transition';
    promptsBox.innerHTML = `
      <span class="font-bold text-slate-700 py-1">ถามน้องออร่า:</span>
      <button onclick="askQuickBot('แนะนำโซนและมุมต่างๆ ในห้างหน่อย')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">🗺️ แนะนำโซน & มุมต่างๆ</button>
      <button onclick="askQuickBot('หิวแล้ว แนะนำร้านอาหารหรือคาเฟ่นั่งชิลหน่อย')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">☕ มุมกินข้าว & คาเฟ่</button>
      <button onclick="askQuickBot('อยากช้อปแฟชั่นหรือบิวตี้ไปโซนไหนดี')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">🛍️ มุมช้อปแฟชั่น & บิวตี้</button>
      <button onclick="askQuickBot('ฉันมีแต้มสะสมเท่าไหร่ และจอดรถฟรีได้กี่ชั่วโมง')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">🅿️ เช็กแต้ม & จอดรถฟรี</button>
    `;
  } else {
    btnAdmin.className = 'px-3 py-1 bg-slate-950 text-white font-semibold cursor-pointer transition';
    btnCust.className = 'px-3 py-1 bg-white text-slate-700 border border-slate-300 font-semibold cursor-pointer transition';
    promptsBox.innerHTML = `
      <span class="font-bold text-slate-700 py-1">คำถามผู้บริหาร/แอดมิน:</span>
      <button onclick="askQuickBot('สรุปรายได้ร้านค้าที่ทำยอดขายสูงสุด 5 อันดับแรก')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">Top 5 ร้านค้ารายได้สูงสุด</button>
      <button onclick="askQuickBot('สรุปรายได้รวมของห้างแยกตามหมวดหมู่ร้านค้า')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">สรุปการเงินแยกตามหมวดหมู่</button>
      <button onclick="askQuickBot('สินค้าในห้างที่มีราคาสูงสุด 5 อันดับแรก')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">สินค้าไฮไลต์ราคาสูงสุด</button>
    `;
  }
}

function askQuickBot(text) {
  document.getElementById('mall-chat-input').value = text;
  handleMallBotSubmit(new Event('submit'));
}

async function handleMallBotSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('mall-chat-input');
  const q = input.value.trim();
  if (!q) return;

  const chatBox = document.getElementById('mall-chat-messages');
  chatBox.innerHTML += `
    <div class="flex justify-end">
      <div class="bg-slate-950 text-white px-4 py-2.5 max-w-md text-xs sm:text-sm">${q}</div>
    </div>
  `;
  input.value = '';
  chatBox.scrollTop = chatBox.scrollHeight;

  const response = await resolveSmartMallBot(q);
  const sqlSection = botPersona === 'admin' && response.sql
    ? `<div class="bg-slate-950 text-amber-300 p-3 font-mono text-[11px] overflow-x-auto">
         <div class="text-slate-400 mb-1">-- Executed SQL Query:</div>
         <code>${response.sql}</code>
       </div>`
    : '';

  chatBox.innerHTML += `
    <div class="bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs sm:text-sm">
      <div class="text-[10px] font-bold uppercase tracking-wider text-sky-900">
        ${botPersona === 'admin' ? '📊 น้องออร่า • วิเคราะห์การเงิน & สินค้า' : '🛍️ น้องออร่า • แอดมินแนะนำห้าง'}
      </div>
      <div class="text-slate-800 leading-relaxed space-y-1.5">${response.answer}</div>
      ${sqlSection}
      ${response.tableHtml || ''}
    </div>
  `;
  chatBox.scrollTop = chatBox.scrollHeight;

  try {
    const cleanSummary = (response.answer || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
    await supabaseClient.from('chat_logs').insert([{
      customer_id: activeCustomer?.customer_id || 1,
      question: `[MALL-${botPersona.toUpperCase()}] ${q}`,
      generated_sql: response.sql || '-- Mall Concierge',
      response_summary: cleanSummary
    }]);
  } catch (_) {}
}

function buildStoreDirectionText(store) {
  const zoneName = store.mall_zones?.zone_name || 'Main Atrium';
  const sameFloorOthers = storesList.filter(s => String(s.floor_level) === String(store.floor_level) && s.store_id !== store.store_id);
  const neighbor = sameFloorOthers.length ? sameFloorOthers[store.store_id % sameFloorOthers.length].name : 'โถงลิฟต์กลาง';
  return `ร้าน <strong>${store.name}</strong> (${store.store_number}) อยู่ที่ <strong>ชั้น ${store.floor_level} โซน ${zoneName}</strong> ค่ะ หากขึ้นบันไดเลื่อนมาแล้ว เดินตรงไปทางโซน ${zoneName} ร้านจะอยู่ใกล้กับ <strong>${neighbor}</strong> ค่ะ`;
}

async function resolveSmartMallBot(question) {
  const q = question.toLowerCase();

  // 0. กรณีฉุกเฉิน / ของหาย / เด็กหลง / ร้องเรียน / ติดต่อเจ้าหน้าที่ (Escalation)
  if (/(ของหาย|ลืมของ|ทำหาย|เด็กหลง|พลัดหลง|อุบัติเหตุ|เป็นลม|ฉุกเฉิน|ร้องเรียน|ติดต่อเจ้าหน้าที่|ติดต่อแอดมิน)/.test(q)) {
    return {
      answer: `
        <p>หากเป็นเรื่องเร่งด่วน สามารถติดต่อแผนกรักษาความปลอดภัยหรือเคาน์เตอร์ประชาสัมพันธ์ <strong>ชั้น 1</strong> โทร <strong>02-999-8888</strong> หรือพิมพ์ <strong>"ติดต่อแอดมิน"</strong> เพื่อให้เจ้าหน้าที่ดูแลทันทีได้เลยค่ะ</p>
        <p>หากสะดวก รบกวนแจ้งจุดที่พบเหตุหรือรายละเอียดเพิ่มเติมไว้ได้เลยนะคะ น้องออร่าจะรีบประสานงานเจ้าหน้าที่ให้ทันทีค่ะ</p>
      `,
      sql: `-- Emergency / Escalation Protocol`,
      tableHtml: ''
    };
  }

  // 0.1 ห้ามเปิดเผยว่าเป็น AI / บอท
  if (/(เป็น\s*ai|เป็นบอท|บอทไหม|หุ่นยนต์|ปัญญาประดิษฐ์|คนจริงไหม|chatgpt|gemini)/i.test(q)) {
    return {
      answer: `<p>น้องออร่าเป็นพนักงานต้อนรับ (Smart Concierge) ประจำเคาน์เตอร์ประชาสัมพันธ์ของ Aura Avenue ค่ะ 😊 มีข้อมูลร้านค้า โซน หรือบริการส่วนไหนให้ช่วยดูแลแจ้งได้เลยนะคะ</p>`,
      sql: `-- Human persona guard`,
      tableHtml: ''
    };
  }

  // 0.2 ห้องน้ำ / ห้องแม่และเด็ก / รถเข็น / จุดบริการลูกค้า
  if (/(ห้องน้ำ|ปวดท้อง|restroom|ห้องแม่และเด็ก|ให้นม|รถเข็น|wheelchair|ประชาสัมพันธ์|information|ธนาคาร)/.test(q)) {
    if (/(ห้องน้ำ|ปวดท้อง|restroom|ห้องแม่และเด็ก|ให้นม)/.test(q)) {
      return {
        answer: `<p>ห้องน้ำและห้องแม่และเด็กที่ใกล้ที่สุดจะอยู่บริเวณ <strong>โถงลิฟต์ฝั่งทิศเหนือและทิศใต้ของทุกชั้น</strong> ค่ะ ให้มองหาป้ายสัญลักษณ์ Restroom สีขาว-ดำ บริเวณด้านหลังบันไดเลื่อนได้เลยนะคะ</p>`,
        sql: `-- Facilities: Restroom & Nursing Room`,
        tableHtml: ''
      };
    }
    return {
      answer: `
        <p><strong>เคาน์เตอร์ประชาสัมพันธ์ (Information Counter)</strong> และจุดบริการยืมรถเข็น อยู่ที่ <strong>ชั้น 1 โซน Fashion Avenue (ใกล้ประตูทางเข้าหลักและ Central Food Hall)</strong> ค่ะ</p>
        <p>คุณลูกค้าสามารถติดต่อประทับตราจอดรถ สอบถามเส้นทาง หรือแจ้งขอความช่วยเหลือได้ตลอดเวลาทำการเลยนะคะ</p>
      `,
      sql: `-- Facilities: Information Counter & Wheelchair`,
      tableHtml: ''
    };
  }

  // 0.3 เวลาเปิด-ปิด / การเดินทาง (BTS, MRT, รถส่วนตัว) / EV Charger
  if (/(เปิดกี่โมง|ปิดกี่โมง|เวลาทำการ|เวลาเปิด|เวลาปิด|เดินทาง|bts|mrt|รถไฟฟ้า|มาไง|มายังไง|ev|ชาร์จรถ)/.test(q)) {
    if (/(ev|ชาร์จรถ)/.test(q)) {
      return {
        answer: `<p>จุดชาร์จรถไฟฟ้า (<strong>EV Charger</strong>) ให้บริการอยู่ที่ <strong>ลานจอดรถชั้น B1 โซน A</strong> (ใกล้ทางเข้าลิฟต์โดยสารฝั่งทิศเหนือ) ค่ะ สามารถสแกนใช้งานผ่านแอปพลิเคชันหน้าตู้ชาร์จได้เลยนะคะ</p>`,
        sql: `-- Facilities: EV Charger`,
        tableHtml: ''
      };
    }
    if (/(เดินทาง|bts|mrt|รถไฟฟ้า|มาไง|มายังไง)/.test(q)) {
      return {
        answer: `
          <p>คุณลูกค้าสามารถเดินทางมาที่ <strong>Aura Avenue</strong> ได้สะดวกหลายช่องทางเลยค่ะ:</p>
          <ul class="list-disc pl-5 space-y-1">
            <li><strong>รถไฟฟ้า BTS / MRT:</strong> เดินเชื่อมทางออกสกายวอล์กเข้าสู่ <strong>ชั้น 1 โซน Fashion Avenue</strong> ได้โดยตรงค่ะ</li>
            <li><strong>รถยนต์ส่วนตัว:</strong> ขับเข้าอาคารจอดรถได้จากถนนสายหลัก จอดฟรี 2 ชั่วโมงแรก (ชั่วโมงถัดไป 20 บาท) ค่ะ</li>
          </ul>
          <p>ต้องการสอบถามเรื่องสิทธิ์จอดรถฟรีเพิ่มเติมไหมคะ?</p>
        `,
        sql: `-- General Info: Directions`,
        tableHtml: ''
      };
    }
    return {
      answer: `
        <p>เวลาทำการของศูนย์การค้า <strong>Aura Avenue</strong> มีดังนี้ค่ะ:</p>
        <ul class="list-disc pl-5 space-y-1">
          <li><strong>วันจันทร์ - ศุกร์:</strong> เวลา 10:30 - 21:30 น.</li>
          <li><strong>วันเสาร์ - อาทิตย์ และวันหยุดนักขัตฤกษ์:</strong> เวลา 10:00 - 22:00 น.</li>
        </ul>
        <p>วันนี้คุณลูกค้าวางแผนแวะมาช้อปหรือทานอาหารโซนไหนเป็นพิเศษไหมคะ?</p>
      `,
      sql: `-- General Info: Opening Hours`,
      tableHtml: ''
    };
  }

  // 1. Top 5 Stores Revenue (Admin)
  if (q.includes('5 อันดับ') || (q.includes('สูงสุด') && q.includes('ร้าน'))) {
    const top5 = [...storePerformanceList].sort((a, b) => Number(b.total_revenue) - Number(a.total_revenue)).slice(0, 5);
    const sql = `SELECT store_number, store_name, category_name, receipt_count, total_revenue FROM v_store_performance_summary ORDER BY total_revenue DESC LIMIT 5;`;
    const answer = top5.length
      ? `<p>ร้านค้าที่ทำรายได้สูงสุดอันดับ 1 คือ <strong>${top5[0].store_name}</strong> มียอดขายรวม <strong>${Number(top5[0].total_revenue).toLocaleString()} บาท</strong> รองลงมาคือ ${top5[1]?.store_name || '-'} (${Number(top5[1]?.total_revenue || 0).toLocaleString()} บาท) ค่ะ</p>`
      : '<p>ยังไม่มีข้อมูลยอดขายร้านค้าในระบบค่ะ</p>';
    const tableHtml = buildMiniTable(['รหัส', 'ร้านค้า', 'หมวดหมู่', 'บิล', 'รายได้รวม (฿)'], top5.map(s => [
      s.store_number, s.store_name, s.category_name, s.receipt_count, Number(s.total_revenue).toLocaleString('en-US', { minimumFractionDigits: 2 })
    ]));
    return { answer, sql, tableHtml };
  }

  // 2. Top Products
  if (q.includes('สินค้า') && (q.includes('สูงสุด') || q.includes('แพง') || q.includes('ไฮไลต์'))) {
    const topProds = [...productsList].sort((a, b) => Number(b.price) - Number(a.price)).slice(0, 5);
    const sql = `SELECT sp.product_code, sp.name, ms.name AS store_name, sp.price FROM store_products sp JOIN mall_stores ms ON sp.store_id = ms.store_id ORDER BY sp.price DESC LIMIT 5;`;
    const answer = topProds.length
      ? `<p>รายการสินค้าไฮไลต์ที่มีมูลค่าสูงสุด 5 อันดับแรกในศูนย์การค้าแสดงในตารางด้านล่างค่ะ</p>`
      : '<p>ไม่พบข้อมูลสินค้าค่ะ</p>';
    const tableHtml = buildMiniTable(['SKU', 'ชื่อสินค้า', 'ร้านค้า', 'ราคา (฿)'], topProds.map(p => [
      p.product_code || '-', p.name, p.mall_stores?.name || '-', Number(p.price).toLocaleString('en-US', { minimumFractionDigits: 2 })
    ]));
    return { answer, sql, tableHtml };
  }

  // 3. Financial by Category (Admin)
  if (q.includes('หมวดหมู่') || q.includes('การเงิน') || q.includes('รายได้')) {
    const catMap = {};
    storePerformanceList.forEach(s => {
      const cat = s.category_name || 'Other';
      catMap[cat] = (catMap[cat] || 0) + Number(s.total_revenue || 0);
    });
    const rows = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    const sql = `SELECT sc.name AS category_name, SUM(sr.total_spend) AS total_revenue FROM store_receipts sr JOIN mall_stores ms ON sr.store_id = ms.store_id JOIN store_categories sc ON ms.category_id = sc.category_id GROUP BY sc.name ORDER BY total_revenue DESC;`;
    const answer = rows.length
      ? `<p>หมวดหมู่ที่สร้างรายได้สูงสุดให้ศูนย์การค้าคือ <strong>${rows[0][0]}</strong> มียอดขายรวม <strong>${rows[0][1].toLocaleString('en-US', { minimumFractionDigits: 2 })} บาท</strong> ค่ะ</p>`
      : '<p>ไม่พบข้อมูลหมวดหมู่ค่ะ</p>';
    const tableHtml = buildMiniTable(['หมวดหมู่ธุรกิจ', 'รายได้รวม (฿)'], rows.map(([k, v]) => [k, v.toLocaleString('en-US', { minimumFractionDigits: 2 })]));
    return { answer, sql, tableHtml };
  }

  // 4. แนะนำโซนและมุมต่างๆ ภาพรวมทั้งห้าง (ดึงสดจาก mall_zones)
  if (q.includes('แนะนำสถานที่') || q.includes('แนะนำโซน') || q.includes('มุมต่างๆ') || q.includes('แผนผัง') || q.includes('มีอะไรบ้าง') || q.includes('เดินเที่ยว') || q.includes('เดินเล่น')) {
    const sql = `SELECT zone_code, zone_name, floor_level FROM mall_zones ORDER BY floor_level ASC;`;
    const listItems = zonesList.map(z => {
      const guide = ZONE_SPOT_GUIDE[z.zone_code] || { icon: '🏬', highlight: '-' };
      return `<li><strong>ชั้น ${z.floor_level} • ${z.zone_name}:</strong> ${guide.highlight}</li>`;
    }).join('');
    const answer = `
      <p>ศูนย์การค้า <strong>Aura Avenue</strong> แบ่งออกเป็น <strong>${zonesList.length} โซนหลัก</strong> ดังนี้ค่ะ:</p>
      <ul class="list-disc pl-5 space-y-1 text-xs">${listItems}</ul>
      <p>คุณลูกค้าสนใจเดินโซนไหน หรือมองหาร้านประเภทไหนเป็นพิเศษไหมคะ?</p>
    `;
    return { answer, sql, tableHtml: '' };
  }

  // 5. ถามตามชั้น (ชั้น 1 / ชั้น 2 / ชั้น 3 / ชั้น 4 / ชั้น 5)
  const floorMatch = q.match(/ชั้น\s*([1-5])/);
  if (floorMatch) {
    const fl = floorMatch[1];
    const floorZones = zonesList.filter(z => String(z.floor_level) === fl);
    const floorStores = storesList.filter(s => String(s.floor_level) === fl);
    const sql = `SELECT ms.store_number, ms.name, mz.zone_name FROM mall_stores ms JOIN mall_zones mz ON ms.zone_id = mz.zone_id WHERE ms.floor_level = '${fl}';`;
    const zoneNames = floorZones.map(z => z.zone_name).join(' และ ') || `ชั้น ${fl}`;
    const answer = `
      <p><strong>ชั้น ${fl}</strong> เป็นโซน <strong>${zoneNames}</strong> ค่ะ มีร้านค้าทั้งหมด ${floorStores.length} ร้านตามรายการด้านล่างเลยนะคะ</p>
      <p>สนใจดูเส้นทางไปร้านไหนในชั้นนี้เป็นพิเศษไหมคะ?</p>
    `;
    const tableHtml = buildMiniTable(['ห้อง', 'ร้านค้า', 'โซน'], floorStores.map(s => [s.store_number, s.name, s.mall_zones?.zone_name || '-']));
    return { answer, sql, tableHtml };
  }

  // 6. แนะนำร้านอาหาร / ชาบู / ปิ้งย่าง / คาเฟ่ / ของหวาน (จัดกลุ่มแบบ Bullet Points + ถามคัดกรอง)
  if (/(หิว|กินอะไร|อาหาร|คาเฟ่|กาแฟ|ของหวาน|นั่งชิล|ชาบู|สุกี้|ปิ้งย่าง|ญี่ปุ่น|ขนม)/.test(q)) {
    const diningStores = storesList.filter(s => s.mall_zones?.zone_code === 'ZN-DINING-3' || s.store_categories?.name === 'Food & Beverages');
    const sql = `SELECT store_number, name, floor_level FROM mall_stores WHERE floor_level = '3' AND is_active = true;`;
    if (/(ชาบู|สุกี้)/.test(q)) {
      return {
        answer: `
          <p>ที่ Aura Avenue มีร้านชาบูและสุกี้ยากี้แนะนำตามนี้เลยค่ะ:</p>
          <ul class="list-disc pl-5 space-y-1">
            <li><strong>MK Restaurants (ST-301):</strong> ชั้น 3 โซน Gourmet Terrace & Dining (ใกล้บันไดเลื่อนหลัก)</li>
            <li><strong>Shabushi Buffet (ST-302):</strong> ชั้น 3 โซน Gourmet Terrace & Dining (ติดกับ MK Restaurants)</li>
          </ul>
          <p>คุณลูกค้าสนใจดูรายละเอียดหรือเส้นทางไปร้านไหนเป็นพิเศษไหมคะ?</p>
        `,
        sql,
        tableHtml: ''
      };
    }
    const answer = `
      <p>โซนร้านอาหารและคาเฟ่จะอยู่ที่ <strong>ชั้น 3 โซน Gourmet Terrace & Dining</strong> ค่ะ (สมาชิก Aura Privé รับแต้มคูณ <strong>x1.20</strong>):</p>
      <ul class="list-disc pl-5 space-y-1 text-xs">
        <li><strong>ชาบู / สุกี้ / ปิ้งย่าง:</strong> MK Restaurants, Shabushi Buffet, Bar B Q Plaza</li>
        <li><strong>อาหารญี่ปุ่น / สเต็ก:</strong> Fuji Japanese Restaurant, Sizzler Grill</li>
        <li><strong>คาเฟ่ & ของหวานนั่งชิล:</strong> Starbucks Coffee, Swensens Ice Cream, After You Dessert Cafe</li>
      </ul>
      <p>สนใจเป็นอาหารประเภทไหนดีคะ เช่น ชาบู ปิ้งย่าง อาหารญี่ปุ่น หรือคาเฟ่?</p>
    `;
    const tableHtml = buildMiniTable(['ห้อง', 'ร้านอาหาร / คาเฟ่', 'ชั้น'], diningStores.map(s => [s.store_number, s.name, `ชั้น ${s.floor_level}`]));
    return { answer, sql, tableHtml };
  }

  // 7. แนะนำมุมแฟชั่น / เสื้อผ้า / ซูเปอร์มาร์เก็ต
  if (/(แฟชั่น|เสื้อผ้า|แต่งตัว|ช้อปปิ้ง|ซูเปอร์|ของใช้)/.test(q)) {
    const fashStores = storesList.filter(s => String(s.floor_level) === '1');
    const sql = `SELECT store_number, name, floor_level FROM mall_stores WHERE floor_level = '1' AND is_active = true;`;
    const answer = `
      <p>โซนแฟชั่นและซูเปอร์มาร์เก็ตอยู่ที่ <strong>ชั้น 1 โซน Fashion Avenue Zone A</strong> ค่ะ มีแบรนด์ชั้นนำครบเลย:</p>
      <ul class="list-disc pl-5 space-y-1 text-xs">
        <li><strong>แฟชั่น:</strong> Zara Studio, H&M Flagship, Uniqlo Essentials, Gentlewoman, Pomelo Fashion</li>
        <li><strong>ซูเปอร์มาร์เก็ต & ไลฟ์สไตล์:</strong> Central Food Hall, Muji Minimal</li>
      </ul>
      <p>คุณลูกค้ากำลังมองหาแบรนด์ไหนเป็นพิเศษไหมคะ?</p>
    `;
    const tableHtml = buildMiniTable(['ห้อง', 'ร้านค้า', 'โซน'], fashStores.map(s => [s.store_number, s.name, s.mall_zones?.zone_name || '-']));
    return { answer, sql, tableHtml };
  }

  // 8. แนะนำมุมไอที / มือถือ / คอม / แกดเจ็ต
  if (/(ไอที|มือถือ|คอม|แกดเจ็ต|หูฟัง|ไอแพด|apple|samsung|tech)/.test(q)) {
    const techStores = storesList.filter(s => s.mall_zones?.zone_code === 'ZN-TECH-2' || s.store_categories?.name === 'Electronics & IT');
    const sql = `SELECT store_number, name, floor_level FROM mall_stores WHERE zone_id = 2 AND is_active = true;`;
    const answer = `
      <p>โซนไอทีและแกดเจ็ตอยู่ที่ <strong>ชั้น 2 โซน Digital & Gadget World</strong> ค่ะ มีร้านชั้นนำอย่าง iStudio, Samsung Experience, Banana IT, Sony Store และ JIB Computer ให้เลือกชมครบเลยนะคะ</p>
      <p>สนใจดูพิกัดร้านไหนเป็นพิเศษไหมคะ?</p>
    `;
    const tableHtml = buildMiniTable(['ห้อง', 'ร้านไอที', 'ชั้น'], techStores.map(s => [s.store_number, s.name, `ชั้น ${s.floor_level}`]));
    return { answer, sql, tableHtml };
  }

  // 9. แนะนำมุมบิวตี้ / เครื่องสำอาง / สกินแคร์
  if (/(บิวตี้|เครื่องสำอาง|สกินแคร์|น้ำหอม|ลิป|ครีม|ความงาม)/.test(q)) {
    const beautyStores = storesList.filter(s => s.mall_zones?.zone_code === 'ZN-BEAUTY-2' || s.store_categories?.name === 'Beauty & Spa');
    const sql = `SELECT store_number, name, floor_level FROM mall_stores WHERE zone_id = 3 AND is_active = true;`;
    const answer = `
      <p>โซนความงามและสกินแคร์อยู่ที่ <strong>ชั้น 2 โซน Beauty & Wellness Gallery</strong> ค่ะ มี Sephora Beauty, Eveandboy Concept, Boots, Watsons และ The Body Shop พร้อมรับแต้มคูณ <strong>x1.10</strong> นะคะ</p>
      <p>กำลังมองหาแบรนด์ไหนเป็นพิเศษไหมคะ?</p>
    `;
    const tableHtml = buildMiniTable(['ห้อง', 'ร้านบิวตี้', 'ชั้น'], beautyStores.map(s => [s.store_number, s.name, `ชั้น ${s.floor_level}`]));
    return { answer, sql, tableHtml };
  }

  // 10. แนะนำมุมอ่านหนังสือ / มุมเงียบ / ของขวัญ / ของเล่น
  if (/(หนังสือ|อ่าน|เงียบ|ของขวัญ|ของเล่น|เครื่องเขียน|ไลฟ์สไตล์|ทำงาน)/.test(q)) {
    const entStores = storesList.filter(s => s.mall_zones?.zone_code === 'ZN-ENTERTAIN-4');
    const sql = `SELECT store_number, name, floor_level FROM mall_stores WHERE zone_id = 5 AND is_active = true;`;
    const answer = `
      <p>มุมหนังสือ เครื่องเขียน ของขวัญ และของเล่น อยู่ที่ <strong>ชั้น 4 โซน Entertainment & Play Zone</strong> ค่ะ มี Kinokuniya Books, B2S Think Space, Loft Lifestyle และ Toys R Us ค่ะ</p>
    `;
    const tableHtml = buildMiniTable(['ห้อง', 'ร้านค้า', 'ชั้น'], entStores.map(s => [s.store_number, s.name, `ชั้น ${s.floor_level}`]));
    return { answer, sql, tableHtml };
  }

  // 11. แนะนำมุมดูหนัง / โรงภาพยนตร์
  if (/(ดูหนัง|โรงหนัง|ตั๋วหนัง|cineplex|imax|4dx)/.test(q)) {
    const sql = `SELECT zone_code, zone_name, floor_level FROM mall_zones WHERE floor_level = '5';`;
    const answer = `
      <p>โรงภาพยนตร์ <strong>Grand Cineplex</strong> อยู่ที่ <strong>ชั้น 5 โซน Cineplex Grand Boulevard</strong> ค่ะ มีครบทั้งโรง IMAX, 4DX และ Standard <a href="index.html" class="text-sky-800 font-bold underline">คลิกเช็กรอบหนังและจองตั๋วที่นี่ได้เลยนะคะ →</a></p>
    `;
    return { answer, sql, tableHtml: '' };
  }

  // 12. Customer Points, Parking & Lounge Privileges
  if (q.includes('แต้ม') || q.includes('คะแนน') || q.includes('จอดรถ') || q.includes('เลานจ์') || q.includes('สมาชิก')) {
    const c = activeCustomer || customersList[0];
    const tier = c?.membership_tiers || {};
    const usedThisMonth = getCustomerMonthlyRedeemedCount(c?.customer_id || 1);
    const sql = `SELECT cp.full_name, mt.tier_name, cp.current_points, mt.free_parking_hours, mt.benefits_description FROM customer_profiles cp JOIN membership_tiers mt ON cp.tier_id = mt.tier_id WHERE cp.customer_id = ${c?.customer_id || 1};`;
    const answer = `
      <p>ข้อมูลสมาชิก <strong>Aura Privé</strong> ของคุณ <strong>${c?.full_name}</strong> (${tier.tier_name || 'Classic'} Tier) ค่ะ:</p>
      <ul class="list-disc pl-5 space-y-1 text-xs">
        <li><strong>คะแนนสะสมคงเหลือ:</strong> ${Number(c?.current_points || 0).toLocaleString()} คะแนน (ใช้โควตาแลกคูปองเดือนนี้ ${usedThisMonth}/${MONTHLY_COUPON_LIMIT} โค้ด)</li>
        <li><strong>สิทธิ์จอดรถฟรี:</strong> ${tier.free_parking_hours || 2} ชั่วโมงแรก (ชั่วโมงถัดไป 20 บาท หรือช้อปครบ 500 บาท ประทับตราฟรีเพิ่มที่เคาน์เตอร์ประชาสัมพันธ์ ชั้น 1 ค่ะ)</li>
        <li><strong>สิทธิประโยชน์เพิ่มเติม:</strong> ${tier.benefits_description || 'สะสมแต้มอัตราปกติ'}</li>
      </ul>
    `;
    return { answer, sql, tableHtml: '' };
  }

  // 13. Campaigns
  if (q.includes('แคมเปญ') || q.includes('โปรโมชั่น') || q.includes('โปรโมชัน') || q.includes('คูปอง') || q.includes('ส่วนลด')) {
    const sql = `SELECT title, points_required, discount_value, min_spend_required FROM mall_campaigns ORDER BY points_required ASC;`;
    const answer = `
      <p>โปรโมชันและแคมเปญแลกคูปองสำหรับสมาชิก <strong>Aura Privé</strong> ช่วงนี้มีทั้งหมด <strong>${campaignsList.length} รายการ</strong> ค่ะ (จำกัดแลกเดือนละ ${MONTHLY_COUPON_LIMIT} โค้ด นำไปลดค่าตั๋วหนังที่ชั้น 5 ได้ทันที):</p>
    `;
    const tableHtml = buildMiniTable(['ชื่อแคมเปญ', 'ใช้แต้ม', 'ส่วนลด (฿)'], campaignsList.map(c => [c.title, `${c.points_required} PTS`, Number(c.discount_value).toLocaleString()]));
    return { answer, sql, tableHtml };
  }

  // 14. Store Directory Search ([ชื่อร้าน] -> [ชั้น] -> [โซน] -> [จุดสังเกตใกล้เคียง])
  const matchedStores = storesList.filter(s =>
    q.includes(s.name.toLowerCase()) ||
    s.name.toLowerCase().split(' ').some(word => word.length > 2 && q.includes(word))
  );
  if (matchedStores.length) {
    const sql = `SELECT store_number, name, floor_level FROM mall_stores WHERE is_active = true AND name ILIKE '%${matchedStores[0].name.split(' ')[0]}%';`;
    const directionLines = matchedStores.slice(0, 3).map(s => `<p>${buildStoreDirectionText(s)}</p>`).join('');
    const answer = `${directionLines}<p>คุณลูกค้าต้องการให้ช่วยนำทางไปร้านอื่นเพิ่มเติมไหมคะ?</p>`;
    const tableHtml = buildMiniTable(['เลขที่ร้าน', 'ชื่อแบรนด์ร้านค้า', 'ชั้น / โซน'], matchedStores.map(s => [s.store_number, s.name, `ชั้น ${s.floor_level} • ${s.mall_zones?.zone_name || ''}`]));
    return { answer, sql, tableHtml };
  }

  // 15. No Hallucination Fallback (ห้ามเดาข้อมูล)
  return {
    answer: `
      <p>ขออภัยค่ะ ข้อมูลส่วนนี้ยังไม่อัปเดตในระบบ คุณลูกค้าสามารถสอบถามเพิ่มเติมได้ที่ <strong>เคาน์เตอร์ประชาสัมพันธ์ ชั้น 1</strong> หรือโทร <strong>02-999-8888</strong> ได้เลยนะคะ</p>
      <p>หากต้องการสอบถามพิกัดร้านค้า โซนต่างๆ ห้องน้ำ การจอดรถ หรือโปรโมชัน สามารถพิมพ์ถามน้องออร่าได้เลยค่ะ</p>
    `,
    sql: `-- Unmatched mall query (No Hallucination)`,
    tableHtml: ''
  };
}

function buildMiniTable(headers, rows) {
  if (!rows || !rows.length) return '';
  return `
    <div class="overflow-x-auto border border-slate-200 mt-2">
      <table class="min-w-full text-[11px] text-left border-collapse">
        <thead class="bg-slate-950 text-white font-bold">
          <tr>${headers.map(h => `<th class="px-3 py-2">${h}</th>`).join('')}</tr>
        </thead>
        <tbody class="divide-y divide-slate-200 bg-white">
          ${rows.map(r => `<tr>${r.map(cell => `<td class="px-3 py-1.5 text-slate-800">${cell}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ====================================================================
// 9. CENTRAL FOOTER MODALS & NEWSLETTER
// ====================================================================
function openInfoModal(title, body) {
  const modal = document.getElementById('info-link-modal');
  if (!modal) return;
  document.getElementById('info-modal-title').textContent = title;
  document.getElementById('info-modal-body').textContent = body;
  modal.classList.remove('hidden');
}

function closeInfoModal() {
  const modal = document.getElementById('info-link-modal');
  if (modal) modal.classList.add('hidden');
}

function subscribeNewsletter(e) {
  e.preventDefault();
  const input = document.getElementById('newsletter-email');
  if (input && input.value) {
    showToast(`สมัครรับข่าวสารโปรโมชั่นสำหรับ ${input.value} เรียบร้อยแล้ว`);
    input.value = '';
  }
}

function initMallAdminAnalyticsFilters() {
  const storeSel = document.getElementById('filter-mall-store');
  const custSel = document.getElementById('filter-mall-customer');
  if (storeSel) {
    const prev = storeSel.value || 'ALL';
    storeSel.innerHTML = `<option value="ALL">ทุกร้านค้าในห้าง</option>` +
      storesList.map(s => `<option value="${s.store_id}">${s.store_number} - ${s.name}</option>`).join('');
    storeSel.value = prev;
  }
  if (custSel) {
    const prev = custSel.value || 'ALL';
    custSel.innerHTML = `<option value="ALL">สมาชิกทุกคน</option>` +
      customersList.map(c => `<option value="${c.customer_id}">#${c.customer_id} ${c.full_name}</option>`).join('');
    custSel.value = prev;
  }
}

function renderMallAdminAnalytics() {
  const storeFilter = document.getElementById('filter-mall-store')?.value || 'ALL';
  const custFilter = document.getElementById('filter-mall-customer')?.value || 'ALL';
  const couponStatusFilter = document.getElementById('filter-mall-coupon-status')?.value || 'ALL';

  const filteredReceipts = receiptsList.filter(r => {
    const okStore = storeFilter === 'ALL' || String(r.store_id) === String(storeFilter);
    const okCust = custFilter === 'ALL' || String(r.customer_id) === String(custFilter);
    return okStore && okCust;
  });

  const filteredCoupons = couponsList.filter(c => {
    const okCust = custFilter === 'ALL' || String(c.customer_id) === String(custFilter);
    const okStatus =
      couponStatusFilter === 'ALL' ||
      (couponStatusFilter === 'USED' && c.is_used) ||
      (couponStatusFilter === 'UNUSED' && !c.is_used);
    return okCust && okStatus;
  });

  const totalSpend = filteredReceipts.reduce((sum, r) => sum + Number(r.total_spend || 0), 0);
  const totalPts = filteredReceipts.reduce((sum, r) => sum + Number(r.points_earned || 0), 0);
  const usedCoupons = filteredCoupons.filter(c => c.is_used);
  const totalDiscount = usedCoupons.reduce((sum, c) => sum + Number(c.mall_campaigns?.discount_value || 0), 0);

  const elCount = document.getElementById('mall-stat-receipt-count');
  const elSpend = document.getElementById('mall-stat-receipt-spend');
  const elPts = document.getElementById('mall-stat-points-earned');
  const elIssued = document.getElementById('mall-stat-coupons-issued');
  const elUsed = document.getElementById('mall-stat-coupons-used');
  const elDisc = document.getElementById('mall-stat-coupon-discount');

  if (elCount) elCount.textContent = `${filteredReceipts.length} บิล`;
  if (elSpend) elSpend.textContent = `ยอดซื้อรวม ${totalSpend.toLocaleString('en-US', { minimumFractionDigits: 2 })} ฿`;
  if (elPts) elPts.textContent = `+${totalPts.toLocaleString()} PTS`;
  if (elIssued) elIssued.textContent = `${filteredCoupons.length} ใบ`;
  if (elUsed) elUsed.textContent = `ใช้แล้ว ${usedCoupons.length} ใบ / คงเหลือ ${filteredCoupons.length - usedCoupons.length} ใบ`;
  if (elDisc) elDisc.textContent = `${totalDiscount.toLocaleString()} ฿`;

  const recTableEl = document.getElementById('admin-receipts-analytics-table');
  if (recTableEl) {
    if (!filteredReceipts.length) {
      recTableEl.innerHTML = `<div class="p-4 text-xs text-slate-400 text-center">ไม่พบรายการใบเสร็จตามเงื่อนไข</div>`;
    } else {
      recTableEl.innerHTML = `
        <table class="min-w-full text-[11px] text-left">
          <thead class="bg-slate-900 text-slate-300 sticky top-0">
            <tr>
              <th class="px-3 py-2">เลขที่ใบเสร็จ</th>
              <th class="px-3 py-2">ลูกค้า</th>
              <th class="px-3 py-2">ร้านค้า</th>
              <th class="px-3 py-2 text-right">ยอดซื้อ (฿)</th>
              <th class="px-3 py-2 text-right">แต้มที่ได้</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800 bg-slate-950 text-slate-200">
            ${filteredReceipts.slice(0, 20).map(r => `
              <tr>
                <td class="px-3 py-2 font-mono text-amber-300">${r.receipt_number}</td>
                <td class="px-3 py-2">${r.customer_profiles?.full_name || `#${r.customer_id}`}</td>
                <td class="px-3 py-2">${r.mall_stores?.name || '-'}</td>
                <td class="px-3 py-2 text-right font-semibold">${Number(r.total_spend).toLocaleString()}</td>
                <td class="px-3 py-2 text-right font-bold text-emerald-400">+${Number(r.points_earned).toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
  }

  const cpTableEl = document.getElementById('admin-coupons-analytics-table');
  if (cpTableEl) {
    if (!filteredCoupons.length) {
      cpTableEl.innerHTML = `<div class="p-4 text-xs text-slate-400 text-center">ไม่พบรายการคูปองตามเงื่อนไข</div>`;
    } else {
      cpTableEl.innerHTML = `
        <table class="min-w-full text-[11px] text-left">
          <thead class="bg-slate-900 text-slate-300 sticky top-0">
            <tr>
              <th class="px-3 py-2">รหัสคูปอง</th>
              <th class="px-3 py-2">แคมเปญส่วนลด</th>
              <th class="px-3 py-2 text-right">มูลค่า (฿)</th>
              <th class="px-3 py-2 text-center">สถานะ</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800 bg-slate-950 text-slate-200">
            ${filteredCoupons.slice(0, 20).map(c => `
              <tr>
                <td class="px-3 py-2 font-mono text-indigo-300">${c.coupon_code}</td>
                <td class="px-3 py-2">${c.mall_campaigns?.title || '-'}</td>
                <td class="px-3 py-2 text-right font-bold text-amber-300">${Number(c.mall_campaigns?.discount_value || 0).toLocaleString()}</td>
                <td class="px-3 py-2 text-center">
                  ${c.is_used
                    ? '<span class="px-2 py-0.5 rounded-full bg-rose-900/60 text-rose-300 text-[10px] font-bold">ใช้แล้ว</span>'
                    : '<span class="px-2 py-0.5 rounded-full bg-emerald-900/60 text-emerald-300 text-[10px] font-bold">พร้อมใช้</span>'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
  }
}

window.addEventListener('focus', () => {
  loadAllMallData();
});
