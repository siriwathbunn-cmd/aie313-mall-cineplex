const SUPABASE_URL = 'https://qzzdheolaekmbhwogjel.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_nRJrYQGI6y0nUqYK9C9G5A_18d80btt';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const MONTHLY_COUPON_LIMIT = 5;

// Global State
let customersList = [];
let activeCustomer = null;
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
let globalSearchKeyword = '';
let botPersona = 'customer';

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

    // 2. Mall Stores + Zones + Categories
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
    renderStoresGrid();
    renderFeaturedProducts();
    renderCampaignsAndWallet();
    renderParkingTable();
    renderAdminDashboard();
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
// 2. NAVIGATION, ROLE SWITCH & SEARCH
// ====================================================================
function switchMallRole(role) {
  const userView = document.getElementById('mall-view-user');
  const adminView = document.getElementById('mall-view-admin');
  const catNav = document.getElementById('central-category-nav');
  const btnUser = document.getElementById('btn-mall-user');
  const btnAdmin = document.getElementById('btn-mall-admin');

  if (role === 'user') {
    userView.classList.remove('hidden');
    adminView.classList.add('hidden');
    if (catNav) catNav.classList.remove('hidden');
    btnUser.className = 'px-3 py-0.5 rounded-full bg-white text-slate-950 font-bold transition cursor-pointer';
    btnAdmin.className = 'px-3 py-0.5 rounded-full text-slate-300 hover:text-white font-medium transition cursor-pointer';
    setBotPersona('customer');
  } else {
    userView.classList.add('hidden');
    adminView.classList.remove('hidden');
    if (catNav) catNav.classList.add('hidden');
    btnAdmin.className = 'px-3 py-0.5 rounded-full bg-white text-slate-950 font-bold transition cursor-pointer';
    btnUser.className = 'px-3 py-0.5 rounded-full text-slate-300 hover:text-white font-medium transition cursor-pointer';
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
// 4. BRAND DIRECTORY & FEATURED PRODUCTS (CENTRAL EDITORIAL)
// ====================================================================
function filterStoresByCategory(catName, btnEl) {
  selectedCategoryFilter = catName;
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
    const matchKey = !globalSearchKeyword ||
      s.name.toLowerCase().includes(globalSearchKeyword) ||
      (s.store_categories?.name || '').toLowerCase().includes(globalSearchKeyword) ||
      (s.store_number || '').toLowerCase().includes(globalSearchKeyword);
    return matchFloor && matchCat && matchKey;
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
// 8. DUAL-MODE AI CHATBOT (CUSTOMER CONCIERGE & ADMIN FINANCIAL ANALYST)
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
      <span class="font-bold text-slate-700 py-1">คำถามลูกค้า:</span>
      <button onclick="askQuickBot('ร้าน iStudio และ Zara อยู่ชั้นไหน')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">ร้าน iStudio อยู่ชั้นไหน</button>
      <button onclick="askQuickBot('ฉันมีแต้มสะสมเท่าไหร่ และจอดรถฟรีได้กี่ชั่วโมง')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">เช็กแต้มและสิทธิ์จอดรถ</button>
      <button onclick="askQuickBot('มีแคมเปญแลกคูปองส่วนลดอะไรบ้าง')" class="bg-white border border-slate-300 px-3 py-1 hover:border-slate-950 cursor-pointer">แคมเปญแลกคูปอง</button>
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

  chatBox.innerHTML += `
    <div class="bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs sm:text-sm">
      <div class="text-[10px] font-bold uppercase tracking-wider text-sky-900">
        ${botPersona === 'admin' ? '📊 น้องออร่า • ผู้ช่วยวิเคราะห์การเงิน & สินค้า' : '🛍️ น้องออร่า • ผู้ช่วยลูกค้าประจำห้าง'}
      </div>
      <p class="text-slate-800 leading-relaxed">${response.answer}</p>
      <div class="bg-slate-950 text-amber-300 p-3 font-mono text-[11px] overflow-x-auto">
        <div class="text-slate-400 mb-1">-- Executed SQL Query:</div>
        <code>${response.sql}</code>
      </div>
      ${response.tableHtml || ''}
    </div>
  `;
  chatBox.scrollTop = chatBox.scrollHeight;

  try {
    await supabaseClient.from('chat_logs').insert([{
      customer_id: activeCustomer?.customer_id || 1,
      question: `[MALL-${botPersona.toUpperCase()}] ${q}`,
      generated_sql: response.sql,
      response_summary: response.answer
    }]);
  } catch (_) {}
}

async function resolveSmartMallBot(question) {
  const q = question.toLowerCase();

  // 1. Top 5 Stores Revenue
  if (q.includes('5 อันดับ') || (q.includes('สูงสุด') && q.includes('ร้าน'))) {
    const top5 = [...storePerformanceList].sort((a, b) => Number(b.total_revenue) - Number(a.total_revenue)).slice(0, 5);
    const sql = `SELECT store_number, store_name, category_name, receipt_count, total_revenue FROM v_store_performance_summary ORDER BY total_revenue DESC LIMIT 5;`;
    const answer = top5.length
      ? `ร้านค้าที่ทำรายได้สูงสุดอันดับ 1 คือ <strong>${top5[0].store_name}</strong> มียอดขายรวม <strong>${Number(top5[0].total_revenue).toLocaleString()} บาท</strong> รองลงมาคือ ${top5[1]?.store_name || '-'} (${Number(top5[1]?.total_revenue || 0).toLocaleString()} บาท)`
      : 'ไม่พบข้อมูลยอดขายร้านค้า';
    const tableHtml = buildMiniTable(['รหัส', 'ร้านค้า', 'หมวดหมู่', 'บิล', 'รายได้รวม (฿)'], top5.map(s => [
      s.store_number, s.store_name, s.category_name, s.receipt_count, Number(s.total_revenue).toLocaleString('en-US', { minimumFractionDigits: 2 })
    ]));
    return { answer, sql, tableHtml };
  }

  // 2. Top Products
  if (q.includes('สินค้า')) {
    const topProds = [...productsList].sort((a, b) => Number(b.price) - Number(a.price)).slice(0, 5);
    const sql = `SELECT sp.product_code, sp.name, ms.name AS store_name, sp.price FROM store_products sp JOIN mall_stores ms ON sp.store_id = ms.store_id ORDER BY sp.price DESC LIMIT 5;`;
    const answer = topProds.length
      ? `รายการสินค้าที่มีมูลค่าสูงสุดในศูนย์การค้า 5 อันดับแรก แสดงในตารางด้านล่างค่า:`
      : 'ไม่พบข้อมูลสินค้า';
    const tableHtml = buildMiniTable(['SKU', 'ชื่อสินค้า', 'ร้านค้า', 'ราคา (฿)'], topProds.map(p => [
      p.product_code || '-', p.name, p.mall_stores?.name || '-', Number(p.price).toLocaleString('en-US', { minimumFractionDigits: 2 })
    ]));
    return { answer, sql, tableHtml };
  }

  // 3. Financial by Category
  if (q.includes('หมวดหมู่') || q.includes('การเงิน') || q.includes('รายได้')) {
    const catMap = {};
    storePerformanceList.forEach(s => {
      const cat = s.category_name || 'Other';
      catMap[cat] = (catMap[cat] || 0) + Number(s.total_revenue || 0);
    });
    const rows = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    const sql = `SELECT sc.name AS category_name, SUM(sr.total_spend) AS total_revenue FROM store_receipts sr JOIN mall_stores ms ON sr.store_id = ms.store_id JOIN store_categories sc ON ms.category_id = sc.category_id GROUP BY sc.name ORDER BY total_revenue DESC;`;
    const answer = rows.length
      ? `หมวดหมู่ที่สร้างรายได้สูงสุดให้ศูนย์การค้าคือ <strong>${rows[0][0]}</strong> มียอดขายรวม <strong>${rows[0][1].toLocaleString('en-US', { minimumFractionDigits: 2 })} บาท</strong>`
      : 'ไม่พบข้อมูลหมวดหมู่';
    const tableHtml = buildMiniTable(['หมวดหมู่ธุรกิจ', 'รายได้รวม (฿)'], rows.map(([k, v]) => [k, v.toLocaleString('en-US', { minimumFractionDigits: 2 })]));
    return { answer, sql, tableHtml };
  }

  // 4. Customer Points & Quota
  if (q.includes('แต้ม') || q.includes('คะแนน') || q.includes('จอดรถ')) {
    const c = activeCustomer || customersList[0];
    const tier = c?.membership_tiers || {};
    const usedThisMonth = getCustomerMonthlyRedeemedCount(c?.customer_id || 1);
    const sql = `SELECT cp.full_name, mt.tier_name, cp.current_points FROM customer_profiles cp JOIN membership_tiers mt ON cp.tier_id = mt.tier_id WHERE cp.customer_id = ${c?.customer_id || 1};`;
    const answer = `คุณ <strong>${c?.full_name}</strong> ปัจจุบันอยู่ในระดับ <strong>${tier.tier_name} Tier</strong> มีคะแนนสะสมคงเหลือ <strong>${Number(c?.current_points || 0).toLocaleString()} คะแนน</strong> (ใช้โควตาแลกคูปองเดือนนี้ไปแล้ว ${usedThisMonth}/${MONTHLY_COUPON_LIMIT} โค้ด) ค่า`;
    return { answer, sql, tableHtml: '' };
  }

  // 5. Campaigns
  if (q.includes('แคมเปญ') || q.includes('โปรโมชั่น') || q.includes('คูปอง')) {
    const sql = `SELECT title, points_required, discount_value, min_spend_required FROM mall_campaigns ORDER BY points_required ASC;`;
    const answer = `ขณะนี้ศูนย์การค้ามีแคมเปญแลกคูปองส่วนลดทั้งหมด <strong>${campaignsList.length} รายการ</strong> (จำกัดแลกได้เดือนละ ${MONTHLY_COUPON_LIMIT} โค้ด) สามารถนำไปใช้ลดราคาตั๋วหนังที่ Grand Cineplex ได้ทันทีค่า`;
    const tableHtml = buildMiniTable(['ชื่อแคมเปญ', 'ใช้แต้ม', 'ส่วนลด (฿)'], campaignsList.map(c => [c.title, `${c.points_required} PTS`, Number(c.discount_value).toLocaleString()]));
    return { answer, sql, tableHtml };
  }

  // 6. Store Directory Search
  const matchedStores = storesList.filter(s =>
    q.includes(s.name.toLowerCase()) ||
    s.name.toLowerCase().split(' ').some(word => word.length > 2 && q.includes(word))
  );
  const displayStores = matchedStores.length ? matchedStores : storesList.slice(0, 6);
  const sql = matchedStores.length
    ? `SELECT store_number, name, floor_level FROM mall_stores WHERE is_active = true AND name ILIKE '%${matchedStores[0].name.split(' ')[0]}%';`
    : `SELECT store_number, name, floor_level FROM mall_stores WHERE is_active = true LIMIT 6;`;
  const answer = matchedStores.length
    ? `พบร้านค้าที่ตรงกับคำค้นหาของคุณจำนวน <strong>${matchedStores.length} ร้าน</strong> รายละเอียดชั้นและเลขที่ห้องแสดงในตารางด้านล่างค่า`
    : `รายชื่อแบรนด์ร้านค้าชั้นนำส่วนหนึ่งภายใน Aura Avenue Mall ค่า (สามารถพิมพ์ชื่อร้านเช่น Zara, iStudio, Sephora หรือ MK เพื่อค้นหาชั้นได้ทันที)`;
  const tableHtml = buildMiniTable(['เลขที่ร้าน', 'ชื่อแบรนด์ร้านค้า', 'ชั้น (Floor)'], displayStores.map(s => [s.store_number, s.name, `ชั้น ${s.floor_level}`]));
  return { answer, sql, tableHtml };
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

window.addEventListener('focus', () => {
  loadAllMallData();
});
