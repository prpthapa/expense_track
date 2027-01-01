(() => {
  'use strict';

  const STORAGE_KEYS = {
    token: 'expense_track_token',
    user: 'expense_track_user',
    apiBase: 'expense_track_api_base',
    theme: 'expense_track_theme',
  };

  const DEFAULT_API_BASE = (() => {
    const { protocol, hostname, port, origin } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && (port === '8000' || !['localhost', '127.0.0.1'].includes(hostname))) {
      return origin;
    }
    return 'http://127.0.0.1:8000';
  })();

  const state = {
    token: localStorage.getItem(STORAGE_KEYS.token) || null,
    user: safeJsonParse(localStorage.getItem(STORAGE_KEYS.user)),
    apiBase: (localStorage.getItem(STORAGE_KEYS.apiBase) || DEFAULT_API_BASE).replace(/\/+$/, ''),
    theme: localStorage.getItem(STORAGE_KEYS.theme) || 'light',
    activeView: 'expenses',
    expenses: [],
    allExpensesCache: [],
    users: [],
    filter: 'all',
    sort: 'newest',
    searchQuery: '',
    confirmCallback: null,
    searchTimer: null,
  };

  // ---------- Helpers ----------
  function $(id) {
    return document.getElementById(id);
  }

  function safeJsonParse(str) {
    if (!str) return null;
    try {
      return JSON.parse(str);
    } catch {
      return null;
    }
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCurrency(amount) {
    const num = Number(amount);
    if (Number.isNaN(num)) return 'Rs. 0.00';
    return `Rs. ${new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num)}`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(d);
  }

  function showToast(message, type = 'success') {
    const container = $('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'error' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  function setButtonLoading(btn, isLoading, loadingText = 'Working...') {
    if (!btn) return;
    if (isLoading) {
      btn.dataset.originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = loadingText;
    } else {
      btn.disabled = false;
      if (btn.dataset.originalText) {
        btn.textContent = btn.dataset.originalText;
      }
    }
  }

  async function apiRequest(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    let response;
    try {
      response = await fetch(`${state.apiBase}${path}`, {
        ...options,
        headers,
      });
    } catch {
      throw new Error(`Cannot reach backend at ${state.apiBase}`);
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const detail = payload?.detail || payload?.message || `Request failed (${response.status})`;
      throw new Error(detail);
    }

    return payload;
  }

  // ---------- Theme ----------
  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem(STORAGE_KEYS.theme, state.theme);
    $('theme-icon-moon').classList.toggle('hidden', state.theme === 'dark');
    $('theme-icon-sun').classList.toggle('hidden', state.theme !== 'dark');
  }

  // ---------- Modals ----------
  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  function openConfirm({ title, message, confirmText = 'Delete', onConfirm }) {
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    $('confirm-ok-btn').textContent = confirmText;
    state.confirmCallback = onConfirm;
    openModal('confirm-modal');
  }

  // ---------- Auth & Session ----------
  function updateApiDisplay() {
    $('auth-api-display').textContent = state.apiBase;
    $('api-base-url').value = state.apiBase;
  }

  function setSession(token, user) {
    state.token = token;
    state.user = user;
    if (token && user) {
      localStorage.setItem(STORAGE_KEYS.token, token);
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEYS.token);
      localStorage.removeItem(STORAGE_KEYS.user);
    }
    renderAuthState();
  }

  function renderAuthState() {
    const isAuthed = Boolean(state.token && state.user);
    $('auth-screen').classList.toggle('hidden', isAuthed);
    $('app-shell').classList.toggle('hidden', !isAuthed);

    if (isAuthed) {
      const name = state.user.username || 'User';
      $('sidebar-username').textContent = name;
      $('sidebar-email').textContent = state.user.email || '';
      $('sidebar-avatar').textContent = name.charAt(0).toUpperCase();
      switchView(state.activeView);
    }
  }

  function switchAuthTab(tab) {
    const isLogin = tab === 'login';
    $('tab-login').classList.toggle('active', isLogin);
    $('tab-login').setAttribute('aria-selected', String(isLogin));
    $('tab-register').classList.toggle('active', !isLogin);
    $('tab-register').setAttribute('aria-selected', String(!isLogin));
    $('login-form').classList.toggle('hidden', !isLogin);
    $('register-form').classList.toggle('hidden', isLogin);
  }

  async function handleLogin(e) {
    e.preventDefault();
    const btn = $('login-submit');
    const email = $('login-email').value.trim();
    const password = $('login-password').value;

    setButtonLoading(btn, true, 'Signing in...');
    try {
      const res = await apiRequest('/auth/', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(res.access_token, res.user);
      $('login-form').reset();
      showToast(`Welcome back, ${res.user.username}!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    const btn = $('register-submit');
    const username = $('reg-username').value.trim();
    const email = $('reg-email').value.trim();
    const password = $('reg-password').value;

    setButtonLoading(btn, true, 'Creating...');
    try {
      const res = await apiRequest('/users/', {
        method: 'POST',
        body: JSON.stringify({ username, email, password }),
      });
      if (res.status !== 'success') {
        showToast(res.message || 'Could not create account', 'error');
        return;
      }
      showToast('Account created! Signing you in...');
      const loginRes = await apiRequest('/auth/', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(loginRes.access_token, loginRes.user);
      $('register-form').reset();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  }

  // ---------- Navigation ----------
  function switchView(view) {
    state.activeView = view;
    document.querySelectorAll('.nav-item[data-view]').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === view);
    });

    $('view-expenses').classList.toggle('hidden', view !== 'expenses');
    $('view-users').classList.toggle('hidden', view !== 'users');

    const primaryBtn = $('primary-action-btn');
    if (view === 'expenses') {
      $('page-title').textContent = 'Expenses';
      $('page-subtitle').textContent = 'Overview and management of all recorded expenses';
      primaryBtn.querySelector('span').textContent = 'Add Expense';
      loadExpenses();
    } else {
      $('page-title').textContent = 'Users';
      $('page-subtitle').textContent = 'Manage registered accounts';
      primaryBtn.querySelector('span').textContent = 'Add User';
      loadUsers();
    }

    closeSidebarMobile();
  }

  function openSidebarMobile() {
    $('sidebar').classList.add('open');
    $('sidebar-backdrop').classList.remove('hidden');
  }

  function closeSidebarMobile() {
    $('sidebar').classList.remove('open');
    $('sidebar-backdrop').classList.add('hidden');
  }

  // ---------- Expenses ----------
  async function loadExpenses() {
    const loading = $('expenses-loading');
    const empty = $('expenses-empty');
    const tbody = $('expenses-tbody');

    loading.classList.remove('hidden');
    empty.classList.add('hidden');
    tbody.innerHTML = '';

    try {
      const query = state.searchQuery.trim();
      const endpoint = query ? `/expense/search/${encodeURIComponent(query)}` : '/expense/';
      const res = await apiRequest(endpoint);

      if (res.status === 'success' && res.data?.expenses) {
        state.expenses = res.data.expenses;
      } else {
        state.expenses = [];
      }

      if (!query) {
        state.allExpensesCache = [...state.expenses];
      }

      renderStats(query ? state.allExpensesCache : state.expenses);
      renderExpensesTable();
    } catch (err) {
      showToast(err.message, 'error');
      state.expenses = [];
      renderExpensesTable();
    } finally {
      loading.classList.add('hidden');
    }
  }

  function renderStats(list) {
    const totalAmount = list.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const visibleList = list.filter((e) => Boolean(e.show));
    const visibleAmount = visibleList.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const hiddenCount = list.length - visibleList.length;

    $('stat-total-amount').textContent = formatCurrency(totalAmount);
    $('stat-visible-amount').textContent = formatCurrency(visibleAmount);
    $('stat-visible-hint').textContent = `${visibleList.length} visible ${visibleList.length === 1 ? 'item' : 'items'}`;
    $('stat-total-count').textContent = String(list.length);
    $('stat-hidden-count').textContent = String(hiddenCount);
  }

  function getFilteredAndSortedExpenses() {
    let items = [...state.expenses];

    if (state.filter === 'visible') {
      items = items.filter((e) => Boolean(e.show));
    } else if (state.filter === 'hidden') {
      items = items.filter((e) => !e.show);
    }

    switch (state.sort) {
      case 'oldest':
        items.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        break;
      case 'amount-desc':
        items.sort((a, b) => Number(b.amount) - Number(a.amount));
        break;
      case 'amount-asc':
        items.sort((a, b) => Number(a.amount) - Number(b.amount));
        break;
      case 'title-asc':
        items.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
        break;
      case 'newest':
      default:
        items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        break;
    }

    return items;
  }

  function renderExpensesTable() {
    const tbody = $('expenses-tbody');
    const empty = $('expenses-empty');
    const items = getFilteredAndSortedExpenses();

    if (items.length === 0) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      const hasSearchOrFilter = state.searchQuery.trim() !== '' || state.filter !== 'all';
      $('expenses-empty-title').textContent = hasSearchOrFilter
        ? 'No matching expenses'
        : 'No expenses yet';
      $('expenses-empty-desc').textContent = hasSearchOrFilter
        ? 'Try clearing your search or switching the visibility filter.'
        : 'Add your first expense to start tracking your spending.';
      $('empty-add-expense').classList.toggle('hidden', hasSearchOrFilter);
      return;
    }

    empty.classList.add('hidden');
    tbody.innerHTML = items
      .map(
        (expense) => `
        <tr data-id="${expense.id}">
          <td>
            <div class="expense-title-cell">${escapeHtml(expense.title)}</div>
            <div class="expense-desc-cell" title="${escapeHtml(expense.description)}">${escapeHtml(expense.description)}</div>
          </td>
          <td class="amount-cell">${formatCurrency(expense.amount)}</td>
          <td class="date-cell">${formatDate(expense.created_at)}</td>
          <td>
            <button
              class="badge ${expense.show ? 'badge-visible' : 'badge-hidden'}"
              data-action="toggle-show"
              data-id="${expense.id}"
              type="button"
              title="Click to toggle visibility"
            >
              <span class="badge-dot"></span>
              ${expense.show ? 'Visible' : 'Hidden'}
            </button>
          </td>
          <td class="col-actions">
            <div class="row-actions">
              <button
                class="icon-btn"
                data-action="edit-expense"
                data-id="${expense.id}"
                type="button"
                title="Edit expense"
                aria-label="Edit ${escapeHtml(expense.title)}"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button
                class="icon-btn danger"
                data-action="delete-expense"
                data-id="${expense.id}"
                type="button"
                title="Delete expense"
                aria-label="Delete ${escapeHtml(expense.title)}"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
              </button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');
  }

  function openExpenseModal(expense = null) {
    $('expense-form').reset();
    if (expense) {
      $('expense-modal-title').textContent = 'Edit Expense';
      $('expense-save-btn').textContent = 'Update Expense';
      $('expense-id').value = expense.id;
      $('expense-title').value = expense.title;
      $('expense-amount').value = expense.amount;
      $('expense-description').value = expense.description;
      $('expense-show').checked = Boolean(expense.show);
    } else {
      $('expense-modal-title').textContent = 'Add Expense';
      $('expense-save-btn').textContent = 'Save Expense';
      $('expense-id').value = '';
      $('expense-show').checked = true;
    }
    openModal('expense-modal');
    setTimeout(() => $('expense-title').focus(), 50);
  }

  async function handleSaveExpense(e) {
    e.preventDefault();
    const btn = $('expense-save-btn');
    const id = $('expense-id').value;
    const body = {
      title: $('expense-title').value.trim(),
      amount: parseFloat($('expense-amount').value),
      description: $('expense-description').value.trim(),
      show: $('expense-show').checked,
    };

    if (!body.title || Number.isNaN(body.amount) || body.amount < 0) {
      showToast('Please enter a valid title and amount', 'error');
      return;
    }

    setButtonLoading(btn, true, id ? 'Updating...' : 'Saving...');
    try {
      const res = await apiRequest(id ? `/expense/${id}` : '/expense/', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      if (res.status !== 'success') {
        showToast(res.message || 'Operation failed', 'error');
        return;
      }
      closeModal('expense-modal');
      showToast(id ? 'Expense updated' : 'Expense added');
      await loadExpenses();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  }

  async function handleToggleExpenseVisibility(expenseId) {
    const expense = state.expenses.find((e) => e.id === expenseId);
    if (!expense) return;
    try {
      const res = await apiRequest(`/expense/${expenseId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: expense.title,
          description: expense.description,
          amount: expense.amount,
          show: !expense.show,
        }),
      });
      if (res.status !== 'success') {
        showToast(res.message || 'Could not update expense', 'error');
        return;
      }
      expense.show = !expense.show;
      const cached = state.allExpensesCache.find((e) => e.id === expenseId);
      if (cached) cached.show = expense.show;
      renderStats(state.searchQuery.trim() ? state.allExpensesCache : state.expenses);
      renderExpensesTable();
      showToast(expense.show ? 'Expense set to visible' : 'Expense hidden');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function confirmDeleteExpense(expenseId) {
    const expense = state.expenses.find((e) => e.id === expenseId);
    if (!expense) return;
    openConfirm({
      title: 'Delete Expense',
      message: `Are you sure you want to delete "${expense.title}" (${formatCurrency(expense.amount)})?`,
      onConfirm: async () => {
        const res = await apiRequest(`/expense/${expenseId}`, { method: 'DELETE' });
        if (res.status !== 'success') {
          throw new Error(res.message || 'Could not delete expense');
        }
        showToast('Expense deleted');
        await loadExpenses();
      },
    });
  }

  // ---------- Users ----------
  async function loadUsers() {
    const loading = $('users-loading');
    const empty = $('users-empty');
    const tbody = $('users-tbody');

    loading.classList.remove('hidden');
    empty.classList.add('hidden');
    tbody.innerHTML = '';

    try {
      const res = await apiRequest('/users/');
      if (res.status === 'success' && res.data && typeof res.data === 'object') {
        // Backend returns { "<id>": UserResponseDto, ... }
        state.users = Object.values(res.data).sort((a, b) => a.id - b.id);
      } else {
        state.users = [];
      }
      renderUsersTable();
    } catch (err) {
      showToast(err.message, 'error');
      state.users = [];
      renderUsersTable();
    } finally {
      loading.classList.add('hidden');
    }
  }

  function renderUsersTable() {
    const tbody = $('users-tbody');
    const empty = $('users-empty');
    const badge = $('users-count-badge');

    badge.textContent = `${state.users.length} ${state.users.length === 1 ? 'user' : 'users'}`;

    if (state.users.length === 0) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    tbody.innerHTML = state.users
      .map((user) => {
        const isCurrent = state.user && user.id === state.user.id;
        return `
        <tr>
          <td>
            <div class="user-cell">
              <div class="avatar avatar-sm">${escapeHtml((user.username || 'U').charAt(0).toUpperCase())}</div>
              <span>${escapeHtml(user.username)}</span>
              ${isCurrent ? '<span class="badge badge-neutral">You</span>' : ''}
            </div>
          </td>
          <td class="muted">${escapeHtml(user.email)}</td>
          <td>#${user.id}</td>
          <td class="date-cell">${formatDate(user.created_at)}</td>
          <td class="col-actions">
            <div class="row-actions">
              <button
                class="icon-btn danger"
                data-action="delete-user"
                data-id="${user.id}"
                type="button"
                title="Delete user"
                aria-label="Delete ${escapeHtml(user.username)}"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
              </button>
            </div>
          </td>
        </tr>
      `;
      })
      .join('');
  }

  async function handleSaveUser(e) {
    e.preventDefault();
    const btn = $('user-save-btn');
    const body = {
      username: $('user-username').value.trim(),
      email: $('user-email').value.trim(),
      password: $('user-password').value,
    };

    setButtonLoading(btn, true, 'Creating...');
    try {
      const res = await apiRequest('/users/', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (res.status !== 'success') {
        showToast(res.message || 'Could not create user', 'error');
        return;
      }
      closeModal('user-modal');
      $('user-form').reset();
      showToast('User created successfully');
      await loadUsers();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  }

  function confirmDeleteUser(userId) {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return;
    const isSelf = state.user && user.id === state.user.id;
    openConfirm({
      title: 'Delete User',
      message: isSelf
        ? `Are you sure you want to delete your own account (${user.email})? You will be signed out.`
        : `Are you sure you want to delete user "${user.username}" (${user.email})?`,
      onConfirm: async () => {
        const res = await apiRequest(`/users/${userId}`, { method: 'DELETE' });
        if (res.status !== 'success') {
          throw new Error(res.message || 'Could not delete user');
        }
        showToast('User deleted');
        if (isSelf) {
          setSession(null, null);
        } else {
          await loadUsers();
        }
      },
    });
  }

  // ---------- Event Binding ----------
  function bindEvents() {
    // Auth tabs & forms
    $('tab-login').addEventListener('click', () => switchAuthTab('login'));
    $('tab-register').addEventListener('click', () => switchAuthTab('register'));
    $('login-form').addEventListener('submit', handleLogin);
    $('register-form').addEventListener('submit', handleRegister);
    $('logout-btn').addEventListener('click', () => {
      setSession(null, null);
      showToast('Signed out');
    });

    // API settings
    $('open-api-config-auth').addEventListener('click', () => {
      $('api-base-url').value = state.apiBase;
      openModal('api-modal');
    });
    $('nav-settings').addEventListener('click', () => {
      $('api-base-url').value = state.apiBase;
      closeSidebarMobile();
      openModal('api-modal');
    });
    $('api-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const nextUrl = $('api-base-url').value.trim().replace(/\/+$/, '');
      state.apiBase = nextUrl || DEFAULT_API_BASE;
      localStorage.setItem(STORAGE_KEYS.apiBase, state.apiBase);
      updateApiDisplay();
      closeModal('api-modal');
      showToast(`API URL set to ${state.apiBase}`);
      if (state.token && state.user) {
        if (state.activeView === 'expenses') loadExpenses();
        else loadUsers();
      }
    });
    $('api-reset-btn').addEventListener('click', () => {
      $('api-base-url').value = DEFAULT_API_BASE;
    });

    // Theme
    $('theme-toggle').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    // Sidebar navigation
    document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    $('sidebar-toggle').addEventListener('click', openSidebarMobile);
    $('sidebar-close').addEventListener('click', closeSidebarMobile);
    $('sidebar-backdrop').addEventListener('click', closeSidebarMobile);

    // Primary action button
    $('primary-action-btn').addEventListener('click', () => {
      if (state.activeView === 'expenses') openExpenseModal();
      else {
        $('user-form').reset();
        openModal('user-modal');
        setTimeout(() => $('user-username').focus(), 50);
      }
    });
    $('empty-add-expense').addEventListener('click', () => openExpenseModal());

    // Forms
    $('expense-form').addEventListener('submit', handleSaveExpense);
    $('user-form').addEventListener('submit', handleSaveUser);

    // Search, Filter, Sort, Refresh
    $('expense-search').addEventListener('input', (e) => {
      const value = e.target.value;
      $('clear-search').classList.toggle('hidden', !value);
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => {
        state.searchQuery = value;
        loadExpenses();
      }, 280);
    });
    $('clear-search').addEventListener('click', () => {
      $('expense-search').value = '';
      $('clear-search').classList.add('hidden');
      state.searchQuery = '';
      loadExpenses();
    });
    document.querySelectorAll('.pill[data-filter]').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.filter = pill.dataset.filter;
        document.querySelectorAll('.pill[data-filter]').forEach((p) =>
          p.classList.toggle('active', p === pill)
        );
        renderExpensesTable();
      });
    });
    $('expense-sort').addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderExpensesTable();
    });
    $('refresh-expenses').addEventListener('click', loadExpenses);
    $('refresh-users').addEventListener('click', loadUsers);

    // Table delegated actions
    $('expenses-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.action === 'edit-expense') {
        const exp = state.expenses.find((x) => x.id === id);
        if (exp) openExpenseModal(exp);
      } else if (btn.dataset.action === 'delete-expense') {
        confirmDeleteExpense(id);
      } else if (btn.dataset.action === 'toggle-show') {
        handleToggleExpenseVisibility(id);
      }
    });

    $('users-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action="delete-user"]');
      if (!btn) return;
      confirmDeleteUser(Number(btn.dataset.id));
    });

    // Confirm modal
    $('confirm-ok-btn').addEventListener('click', async () => {
      if (!state.confirmCallback) return;
      const btn = $('confirm-ok-btn');
      setButtonLoading(btn, true, 'Deleting...');
      try {
        await state.confirmCallback();
        closeModal('confirm-modal');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setButtonLoading(btn, false);
        state.confirmCallback = null;
      }
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });

    // Escape closes top modal
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      document.querySelectorAll('.modal-overlay:not(.hidden)').forEach((m) => m.classList.add('hidden'));
      closeSidebarMobile();
    });
  }

  // ---------- Init ----------
  function init() {
    applyTheme(state.theme);
    updateApiDisplay();
    bindEvents();
    renderAuthState();
  }

  init();
})();
