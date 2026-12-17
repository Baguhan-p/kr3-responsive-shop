/* ===================================
   KeyVault — интерактивные модули на React 18:
   1. Корзина (drawer + счётчик + оформление заказа + localStorage)
   2. Избранное (лайки на карточках + панель избранного + localStorage)
   3. Сравнение товаров (drawer + синхронизация с compare.html)
   4. Уведомления (скидки, новинки, статус покупок)
   5. Личный профиль покупателя (данные, автозаполнение, история заказов)
   6. Онлайн-чат поддержки (закреплён в левом нижнем углу)
   7. Живой поиск и сортировка каталога (catalog.html)
   8. Интерактивные отзывы и рейтинг звёздами (product.html)
   =================================== */
(function initReactShopApp() {
  if (typeof window.React === 'undefined' || typeof window.ReactDOM === 'undefined') {
    return;
  }

  const h = window.React.createElement;
  const { useState, useEffect, useMemo, useRef } = window.React;

  const CART_KEY = 'shopproject_cart_v1';
  const FAV_KEY = 'shopproject_favorites_v1';
  const REVIEWS_KEY = 'shopproject_reviews_v1';
  const PROFILE_KEY = 'keyvault_profile_v1';
  const ORDERS_KEY = 'keyvault_orders_v1';
  const NOTIF_KEY = 'keyvault_notifications_v1';
  const CHAT_KEY = 'keyvault_chat_v1';
  const COMPARE_KEY = 'compareList';

  function readSessionStorage(key, fallback) {
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeSessionStorage(key, value) {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore
    }
  }

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
  }

  function parsePriceNumber(priceStr) {
    if (typeof priceStr === 'number') return priceStr;
    const digits = String(priceStr || '0').replace(/[^\d]/g, '');
    return Number(digits) || 0;
  }

  function formatRub(amount) {
    return `${Number(amount).toLocaleString('ru-RU')} ₽`;
  }

  function generateDemoKey() {
    const part = () => Math.random().toString(36).substring(2, 6).toUpperCase();
    return `KV-${part()}-${part()}-${part()}`;
  }

  function getCatalogProduct(id) {
    const db = window.productsDB || {};
    const key = String(id);
    const item = db[key];
    if (item) {
      return {
        id: key,
        title: item.title,
        priceNum: parsePriceNumber(item.price),
        priceText: item.price,
        image: item.image
      };
    }
    return null;
  }

  const defaultProfile = {
    name: 'Александр Смирнов',
    email: 'alex.smirnov@mail.ru',
    messenger: '@alex_kv',
    bonus: 250
  };

  const defaultNotifications = [
    {
      id: 'n-promo-1',
      type: 'sale',
      badge: 'Скидка −15%',
      title: 'Выгода на AI-подписки до конца недели',
      text: 'Снизили цену на Claude Pro и Suno AI Pro при оформлении в каталоге.',
      time: 'Сегодня',
      unread: true,
      link: 'catalog.html'
    },
    {
      id: 'n-new-1',
      type: 'new',
      badge: 'Новинка',
      title: 'В каталоге появился ChatGPT Plus + CODEX',
      text: 'Персональный доступ к GPT-4o и агенту Codex с гарантией работы.',
      time: 'Вчера',
      unread: true,
      link: 'product.html?id=8'
    },
    {
      id: 'n-order-1',
      type: 'order',
      badge: 'Покупка',
      title: 'Заказ #KV-8492 доставлен',
      text: 'Лицензионный ключ Windows 10/11 Pro/Home готов в вашем профиле.',
      time: '08.12.2026',
      unread: false,
      link: null
    }
  ];

  const defaultChatMessages = [
    {
      id: 'welcome-1',
      sender: 'bot',
      text: 'Здравствуйте! Я виртуальный помощник KeyVault. Подскажу по активации ключей, подпискам и статусу заказа.',
      time: 'Сейчас'
    }
  ];

  /* --- Глобальная шина состояния между React-островками --- */
  const shopStore = {
    cart: readStorage(CART_KEY, []),
    favorites: readStorage(FAV_KEY, []),
    compare: readSessionStorage(COMPARE_KEY, []),
    profile: readStorage(PROFILE_KEY, defaultProfile),
    notifications: readStorage(NOTIF_KEY, defaultNotifications),
    orders: readStorage(ORDERS_KEY, [
      {
        id: 'KV-8492',
        date: '08.12.2026',
        title: 'Ключ Windows 10/11 Pro/Home',
        total: '890 ₽',
        key: 'KV-W11P-98X4-M2QL'
      }
    ]),
    drawerMode: null, // 'cart' | 'favorites' | 'compare' | 'notifications' | 'profile' | null
    toast: null,
    toastTimer: null,
    listeners: new Set(),

    notify() {
      this.listeners.forEach((fn) => fn());
    },

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    },

    showToast(message) {
      this.toast = message;
      clearTimeout(this.toastTimer);
      this.notify();
      this.toastTimer = setTimeout(() => {
        this.toast = null;
        this.notify();
      }, 2600);
    },

    addToCart(id) {
      const item = getCatalogProduct(id);
      if (!item) return;
      const existing = this.cart.find((c) => c.id === item.id);
      if (existing) {
        this.openDrawer('cart');
        return;
      }
      this.cart = [...this.cart, { id: item.id }];
      writeStorage(CART_KEY, this.cart);
      this.showToast(`Добавлено в корзину: ${item.title}`);
    },

    removeFromCart(id) {
      const key = String(id);
      this.cart = this.cart.filter((c) => c.id !== key);
      writeStorage(CART_KEY, this.cart);
      this.notify();
    },

    clearCart() {
      this.cart = [];
      writeStorage(CART_KEY, this.cart);
      this.notify();
    },

    toggleFavorite(id) {
      const key = String(id);
      const item = getCatalogProduct(key);
      if (this.favorites.includes(key)) {
        this.favorites = this.favorites.filter((fid) => fid !== key);
        if (item) this.showToast(`Убрано из избранного: ${item.title}`);
      } else {
        this.favorites = [...this.favorites, key];
        if (item) this.showToast(`В избранном: ${item.title}`);
      }
      writeStorage(FAV_KEY, this.favorites);
      this.notify();
    },

    syncCompareFromSession() {
      this.compare = readSessionStorage(COMPARE_KEY, []);
      this.notify();
    },

    removeFromCompare(id) {
      const key = String(id);
      this.compare = this.compare.filter((cid) => String(cid) !== key);
      writeSessionStorage(COMPARE_KEY, this.compare);
      window.dispatchEvent(new CustomEvent('shop:compare-updated'));
      this.notify();
    },

    clearCompare() {
      this.compare = [];
      writeSessionStorage(COMPARE_KEY, this.compare);
      window.dispatchEvent(new CustomEvent('shop:compare-updated'));
      this.notify();
    },

    markAllNotificationsRead() {
      this.notifications = this.notifications.map((n) => ({ ...n, unread: false }));
      writeStorage(NOTIF_KEY, this.notifications);
      this.notify();
    },

    addNotification(notif) {
      this.notifications = [
        {
          id: `n-${Date.now()}`,
          time: 'Только что',
          unread: true,
          link: null,
          ...notif
        },
        ...this.notifications
      ];
      writeStorage(NOTIF_KEY, this.notifications);
      this.notify();
    },

    updateProfile(nextProfile) {
      this.profile = { ...this.profile, ...nextProfile };
      writeStorage(PROFILE_KEY, this.profile);
      this.showToast('Данные профиля сохранены');
    },

    addBonus(points) {
      const amount = Math.max(0, Math.round(Number(points) || 0));
      if (!amount) return;
      this.profile = { ...this.profile, bonus: (Number(this.profile.bonus) || 0) + amount };
      writeStorage(PROFILE_KEY, this.profile);
      this.notify();
    },

    spendBonus(points) {
      const amount = Math.max(0, Math.round(Number(points) || 0));
      const current = Number(this.profile.bonus) || 0;
      if (amount > current) return false;
      this.profile = { ...this.profile, bonus: current - amount };
      writeStorage(PROFILE_KEY, this.profile);
      this.notify();
      return true;
    },

    addOrder(title, totalText, bonusOverride) {
      const now = new Date();
      const dateStr = now.toLocaleDateString('ru-RU');
      const orderId = `KV-${Math.floor(1000 + Math.random() * 9000)}`;
      const newOrder = {
        id: orderId,
        date: dateStr,
        title,
        total: totalText,
        key: generateDemoKey()
      };
      this.orders = [newOrder, ...this.orders];
      writeStorage(ORDERS_KEY, this.orders);
      const earned = typeof bonusOverride === 'number'
        ? bonusOverride
        : Math.max(50, Math.round(parsePriceNumber(totalText) * 0.1));
      this.profile = { ...this.profile, bonus: (Number(this.profile.bonus) || 0) + earned };
      writeStorage(PROFILE_KEY, this.profile);
      this.addNotification({
        type: 'order',
        badge: 'Покупка',
        title: `Заказ #${orderId} оформлен (+${earned} баллов)`,
        text: `${title} — ключ активации уже доступен в личном профиле. Начислено ${earned} баллов для розыгрышей.`
      });
      this.notify();
    },

    fillOrderFormFromProfile() {
      const emailField = document.getElementById('order-email');
      const messengerField = document.getElementById('order-messenger');
      if (emailField && !emailField.value && this.profile.email) {
        emailField.value = this.profile.email;
      }
      if (messengerField && !messengerField.value && this.profile.messenger) {
        messengerField.value = this.profile.messenger;
      }
    },

    openDrawer(mode) {
      this.drawerMode = mode;
      if (mode === 'notifications') {
        this.markAllNotificationsRead();
      }
      this.notify();
    },

    closeDrawer() {
      this.drawerMode = null;
      this.notify();
    }
  };

  window.keyvaultStore = shopStore;

  function useShopStore() {
    const [, setTick] = useState(0);
    useEffect(() => shopStore.subscribe(() => setTick((t) => t + 1)), []);
    return shopStore;
  }

  /* ===================================
     Кнопки в шапке (Поиск, Продать, Чаты, Уведомления, Сравнение, Избранное, Корзина, Профиль)
     =================================== */
  window.addEventListener('shop:compare-updated', () => {
    shopStore.syncCompareFromSession();
  });

  function HeaderActions() {
    const store = useShopStore();
    const [chatUnread, setChatUnread] = useState(0);
    const totalItems = store.cart.length;
    const favCount = store.favorites.length;
    const compareCount = store.compare.length;
    const unreadNotifs = store.notifications.filter((n) => n.unread).length;

    useEffect(() => {
      const syncUnread = (e) => {
        if (e && typeof e.detail === 'number') {
          setChatUnread(e.detail);
        }
      };
      window.addEventListener('kv:chat-unread', syncUnread);
      if (typeof window.kvGetChatUnread === 'function') {
        setChatUnread(window.kvGetChatUnread());
      }
      return () => window.removeEventListener('kv:chat-unread', syncUnread);
    }, []);

    return h(
      'div',
      { className: 'site-header__actions' },
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn header-pill-btn--icon header-pill-btn--search',
          onClick: () => window.dispatchEvent(new CustomEvent('kv:open-search')),
          title: 'Глобальный поиск по сайту (Ctrl+K)',
          'aria-label': 'Поиск по сайту'
        },
        h('span', { 'aria-hidden': 'true' }, '🔍')
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn header-pill-btn--sell',
          onClick: () => window.dispatchEvent(new CustomEvent('kv:open-sell')),
          title: 'Выложить свой товар на продажу (+150 баллов)',
          'aria-label': 'Выложить свой товар'
        },
        h('span', { 'aria-hidden': 'true', style: { fontSize: '1.1rem', lineHeight: 1 } }, '+'),
        h('span', { className: 'header-pill-btn__sell-text' }, 'Продать')
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn header-pill-btn--icon',
          onClick: () => window.dispatchEvent(new CustomEvent('kv:open-messenger')),
          title: 'Чаты с продавцами и покупателями',
          'aria-label': `Чаты (${chatUnread})`
        },
        h('span', { 'aria-hidden': 'true' }, '💬'),
        chatUnread > 0
          ? h('span', { className: 'header-pill-btn__dot header-pill-btn__badge--chat' }, String(chatUnread))
          : null
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn header-pill-btn--icon',
          onClick: () => store.openDrawer('notifications'),
          title: 'Уведомления: скидки, новинки, покупки',
          'aria-label': `Уведомления (${unreadNotifs})`
        },
        h('span', { 'aria-hidden': 'true' }, '🔔'),
        unreadNotifs > 0
          ? h('span', { className: 'header-pill-btn__dot header-pill-btn__badge--notif' }, String(unreadNotifs))
          : null
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn header-pill-btn--icon',
          onClick: () => store.openDrawer('compare'),
          title: 'Сравнение товаров',
          'aria-label': `Сравнение (${compareCount})`
        },
        h('span', { 'aria-hidden': 'true' }, '⇄'),
        compareCount > 0
          ? h('span', { className: 'header-pill-btn__dot header-pill-btn__badge--compare' }, String(compareCount))
          : null
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn header-pill-btn--icon',
          onClick: () => store.openDrawer('favorites'),
          title: 'Избранное',
          'aria-label': `Избранное (${favCount})`
        },
        h('span', { 'aria-hidden': 'true' }, '♥'),
        favCount > 0
          ? h('span', { className: 'header-pill-btn__dot header-pill-btn__badge--fav' }, String(favCount))
          : null
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn header-pill-btn--icon',
          onClick: () => store.openDrawer('cart'),
          title: 'Корзина',
          'aria-label': `Корзина (${totalItems})`
        },
        h('span', { 'aria-hidden': 'true' }, '🛒'),
        totalItems > 0
          ? h('span', { className: 'header-pill-btn__dot' }, String(totalItems))
          : null
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn header-pill-btn--profile',
          onClick: () => store.openDrawer('profile'),
          title: 'Личный профиль',
          'aria-label': 'Личный профиль'
        },
        h('img', {
          src: 'images/avatar.jpg',
          alt: 'Профиль',
          width: 40,
          height: 40
        })
      )
    );
  }

  /* ===================================
     Содержимое панели Уведомлений (Скидки, Новинки, Покупки)
     =================================== */
  function NotificationsDrawerContent({ store }) {
    const [filter, setFilter] = useState('all');

    const filtered = store.notifications.filter((n) => filter === 'all' || n.type === filter);

    const tabs = [
      { id: 'all', label: 'Все' },
      { id: 'sale', label: 'Скидки' },
      { id: 'new', label: 'Новинки' },
      { id: 'order', label: 'Покупки' }
    ];

    return h(
      'div',
      { className: 'drawer-panel__body' },
      h(
        'div',
        { className: 'notif-tabs', role: 'tablist', 'aria-label': 'Фильтр уведомлений' },
        tabs.map((t) =>
          h(
            'button',
            {
              key: t.id,
              type: 'button',
              role: 'tab',
              'aria-selected': filter === t.id ? 'true' : 'false',
              className: `notif-tab-btn${filter === t.id ? ' notif-tab-btn--active' : ''}`,
              onClick: () => setFilter(t.id)
            },
            t.label
          )
        )
      ),
      filtered.length === 0
        ? h('p', { className: 'drawer-empty' }, 'В этой категории пока нет уведомлений.')
        : filtered.map((item) =>
            h(
              'article',
              { className: `notif-item notif-item--${item.type}`, key: item.id },
              h(
                'div',
                { className: 'notif-item__top' },
                h('span', { className: `notif-badge notif-badge--${item.type}` }, item.badge),
                h('span', { className: 'notif-item__time' }, item.time)
              ),
              h('h3', { className: 'notif-item__title' }, item.title),
              h('p', { className: 'notif-item__text' }, item.text),
              item.link
                ? h(
                    'a',
                    {
                      href: item.link,
                      className: 'button button--secondary',
                      style: { padding: '6px 12px', fontSize: '0.82rem', alignSelf: 'start' }
                    },
                    'Перейти'
                  )
                : item.type === 'order'
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'button button--secondary',
                        style: { padding: '6px 12px', fontSize: '0.82rem', alignSelf: 'start' },
                        onClick: () => store.openDrawer('profile')
                      },
                      'Открыть в профиле'
                    )
                  : null
            )
          )
    );
  }

  /* ===================================
     Содержимое панели Личного профиля
     =================================== */
  function ProfileDrawerContent({ store }) {
    const [name, setName] = useState(store.profile.name || '');
    const [email, setEmail] = useState(store.profile.email || '');
    const [messenger, setMessenger] = useState(store.profile.messenger || '');

    function handleSaveProfile(e) {
      e.preventDefault();
      store.updateProfile({
        name: name.trim() || 'Покупатель KeyVault',
        email: email.trim(),
        messenger: messenger.trim()
      });
    }

    return h(
      'div',
      { className: 'drawer-panel__body' },
      h(
        'div',
        { className: 'profile-card' },
        h('img', {
          className: 'profile-card__avatar',
          src: 'images/avatar.jpg',
          alt: `Аватар пользователя ${store.profile.name}`,
          width: 46,
          height: 46
        }),
        h(
          'div',
          { className: 'profile-card__meta' },
          h('strong', { className: 'profile-card__name' }, store.profile.name),
          h('span', { className: 'profile-card__status' }, `Статус: Verified • Бонусы: ${store.profile.bonus} ₽`)
        )
      ),
      h(
        'form',
        { className: 'profile-form', onSubmit: handleSaveProfile },
        h('h3', { className: 'profile-section-title' }, 'Данные для автовыдачи'),
        h(
          'div',
          { className: 'order-form__field' },
          h('label', { className: 'order-form__label', htmlFor: 'prof-name' }, 'Имя'),
          h('input', {
            id: 'prof-name',
            className: 'order-form__input',
            type: 'text',
            value: name,
            onChange: (e) => setName(e.target.value)
          })
        ),
        h(
          'div',
          { className: 'order-form__field' },
          h('label', { className: 'order-form__label', htmlFor: 'prof-email' }, 'E-mail для ключей'),
          h('input', {
            id: 'prof-email',
            className: 'order-form__input',
            type: 'email',
            value: email,
            onChange: (e) => setEmail(e.target.value)
          })
        ),
        h(
          'div',
          { className: 'order-form__field' },
          h('label', { className: 'order-form__label', htmlFor: 'prof-tg' }, 'Telegram / Discord'),
          h('input', {
            id: 'prof-tg',
            className: 'order-form__input',
            type: 'text',
            value: messenger,
            onChange: (e) => setMessenger(e.target.value)
          })
        ),
        h(
          'button',
          { type: 'submit', className: 'button button--primary', style: { width: '100%' } },
          'Сохранить данные'
        )
      ),
      h(
        'div',
        { className: 'profile-orders' },
        h('h3', { className: 'profile-section-title' }, `Мои покупки (${store.orders.length})`),
        store.orders.length === 0
          ? h('p', { className: 'drawer-empty' }, 'У вас пока нет оформленных заказов.')
          : store.orders.map((ord) =>
              h(
                'div',
                { className: 'profile-order-item', key: ord.id },
                h(
                  'div',
                  { className: 'profile-order-item__top' },
                  h('strong', null, `#${ord.id}`),
                  h('span', null, `${ord.date} • ${ord.total}`)
                ),
                h('p', { className: 'profile-order-item__title' }, ord.title),
                h(
                  'div',
                  { className: 'profile-order-item__key' },
                  h('code', null, ord.key),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'button button--secondary',
                      style: { padding: '4px 8px', fontSize: '0.75rem' },
                      onClick: () => {
                        navigator.clipboard?.writeText(ord.key);
                        store.showToast('Ключ скопирован в буфер обмена');
                      }
                    },
                    'Копировать'
                  )
                )
              )
            )
      )
    );
  }

  /* ===================================
     Выезжающая панель (Drawer) для Корзины / Избранного / Сравнения / Уведомлений / Профиля
     =================================== */
  function ShopDrawerAndToast() {
    const store = useShopStore();

    useEffect(() => {
      if (!store.drawerMode) return undefined;
      const onKey = (e) => {
        if (e.key === 'Escape') store.closeDrawer();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [store.drawerMode]);

    const cartRows = store.cart
      .map((entry) => getCatalogProduct(entry.id))
      .filter(Boolean);

    const cartTotal = cartRows.reduce((sum, item) => sum + item.priceNum, 0);

    const favRows = store.favorites
      .map((id) => getCatalogProduct(id))
      .filter(Boolean);

    const compareRows = store.compare
      .map((id) => getCatalogProduct(id))
      .filter(Boolean);

    const drawerTitleMap = {
      cart: 'Корзина',
      compare: 'Сравнение товаров',
      profile: 'Личный профиль',
      notifications: 'Уведомления',
      favorites: 'Избранное'
    };

    const drawerTitle = drawerTitleMap[store.drawerMode] || 'Избранное';

    function handleCheckout() {
      const summary = cartRows
        .map((r) => `${r.title} (${formatRub(r.priceNum)})`)
        .join('; ');
      const dialog = document.getElementById('order-dialog');
      const commentField = document.getElementById('order-comment');
      store.closeDrawer();

      if (dialog && typeof dialog.showModal === 'function') {
        store.fillOrderFormFromProfile();
        if (commentField) {
          commentField.value = `Выбранные услуги: ${summary}. Итого: ${formatRub(cartTotal)}`;
        }
        dialog.showModal();
      } else {
        store.addOrder(summary, formatRub(cartTotal));
        store.clearCart();
        store.showToast(`Заказ на ${formatRub(cartTotal)} оформлен и добавлен в профиль!`);
      }
    }

    const drawerEl = store.drawerMode
      ? h(
          'div',
          {
            className: 'drawer-backdrop',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': drawerTitle,
            onClick: (e) => {
              if (e.target === e.currentTarget) store.closeDrawer();
            }
          },
          h(
            'div',
            { className: 'drawer-panel' },
            h(
              'div',
              { className: 'drawer-panel__header' },
              h('h2', { className: 'drawer-panel__title' }, drawerTitle),
              h(
                'button',
                {
                  type: 'button',
                  className: 'order-dialog__close',
                  onClick: () => store.closeDrawer(),
                  'aria-label': 'Закрыть панель'
                },
                h('span', { 'aria-hidden': 'true' }, '×')
              )
            ),
            store.drawerMode === 'notifications'
              ? h(NotificationsDrawerContent, { store })
              : store.drawerMode === 'profile'
                ? h(ProfileDrawerContent, { store })
                : store.drawerMode === 'cart'
                  ? h(
                      'div',
                      { className: 'drawer-panel__body' },
                      cartRows.length === 0
                        ? h('p', { className: 'drawer-empty' }, 'Корзина пока пуста. Добавьте товары из каталога.')
                        : cartRows.map((item) =>
                            h(
                              'div',
                              { className: 'drawer-item', key: item.id },
                              h('img', {
                                className: 'drawer-item__img',
                                src: item.image,
                                alt: item.title,
                                width: 64,
                                height: 48
                              }),
                              h(
                                'div',
                                null,
                                h('p', { className: 'drawer-item__title' }, item.title),
                                h('p', { className: 'drawer-item__price' }, formatRub(item.priceNum)),
                                h(
                                  'div',
                                  { className: 'drawer-item__controls' },
                                  h(
                                    'a',
                                    {
                                      href: `product.html?id=${item.id}`,
                                      className: 'button button--secondary',
                                      style: { padding: '6px 10px', fontSize: '0.8rem' }
                                    },
                                    'Подробнее'
                                  ),
                                  h(
                                    'button',
                                    {
                                      type: 'button',
                                      className: 'button button--danger',
                                      style: { padding: '6px 10px', fontSize: '0.8rem', marginLeft: 'auto' },
                                      onClick: () => store.removeFromCart(item.id)
                                    },
                                    'Удалить'
                                  )
                                )
                              )
                            )
                          )
                    )
                  : store.drawerMode === 'compare'
                    ? h(
                        'div',
                        { className: 'drawer-panel__body' },
                        compareRows.length === 0
                          ? h('p', { className: 'drawer-empty' }, 'Список сравнения пуст. Нажмите «Сравнить» на карточках в каталоге (до 4 товаров).')
                          : compareRows.map((item) =>
                              h(
                                'div',
                                { className: 'drawer-item', key: item.id },
                                h('img', {
                                  className: 'drawer-item__img',
                                  src: item.image,
                                  alt: item.title,
                                  width: 64,
                                  height: 48
                                }),
                                h(
                                  'div',
                                  null,
                                  h('p', { className: 'drawer-item__title' }, item.title),
                                  h('p', { className: 'drawer-item__price' }, item.priceText),
                                  h(
                                    'div',
                                    { className: 'drawer-item__controls' },
                                    h(
                                      'button',
                                      {
                                        type: 'button',
                                        className: 'button button--primary',
                                        style: { padding: '6px 12px', fontSize: '0.82rem' },
                                        onClick: () => store.addToCart(item.id)
                                      },
                                      store.cart.some((c) => c.id === item.id) ? 'В корзине ✓' : 'В корзину'
                                    ),
                                    h(
                                      'button',
                                      {
                                        type: 'button',
                                        className: `fav-btn${store.favorites.includes(item.id) ? ' fav-btn--active' : ''}`,
                                        style: { minWidth: '34px', minHeight: '34px', padding: '4px 8px', fontSize: '0.95rem' },
                                        'aria-pressed': store.favorites.includes(item.id) ? 'true' : 'false',
                                        'aria-label': store.favorites.includes(item.id) ? `Убрать ${item.title} из избранного` : `Добавить ${item.title} в избранное`,
                                        onClick: () => store.toggleFavorite(item.id)
                                      },
                                      store.favorites.includes(item.id) ? '♥' : '♡'
                                    ),
                                    h(
                                      'button',
                                      {
                                        type: 'button',
                                        className: 'button button--danger',
                                        style: { padding: '6px 10px', fontSize: '0.8rem', marginLeft: 'auto' },
                                        onClick: () => store.removeFromCompare(item.id)
                                      },
                                      'Убрать'
                                    )
                                  )
                                )
                              )
                            )
                      )
                    : h(
                        'div',
                        { className: 'drawer-panel__body' },
                        favRows.length === 0
                          ? h('p', { className: 'drawer-empty' }, 'В избранном пока нет товаров. Нажмите ♥ на понравившейся карточке.')
                          : favRows.map((item) =>
                              h(
                                'div',
                                { className: 'drawer-item', key: item.id },
                                h('img', {
                                  className: 'drawer-item__img',
                                  src: item.image,
                                  alt: item.title,
                                  width: 64,
                                  height: 48
                                }),
                                h(
                                  'div',
                                  null,
                                  h('p', { className: 'drawer-item__title' }, item.title),
                                  h('p', { className: 'drawer-item__price' }, item.priceText),
                                  h(
                                    'div',
                                    { className: 'drawer-item__controls' },
                                    h(
                                      'button',
                                      {
                                        type: 'button',
                                        className: 'button button--primary',
                                        style: { padding: '6px 12px', fontSize: '0.82rem' },
                                        onClick: () => store.addToCart(item.id)
                                      },
                                      'В корзину'
                                    ),
                                    h(
                                      'a',
                                      {
                                        href: `product.html?id=${item.id}`,
                                        className: 'button button--secondary',
                                        style: { padding: '6px 10px', fontSize: '0.82rem' }
                                      },
                                      'Открыть'
                                    ),
                                    h(
                                      'button',
                                      {
                                        type: 'button',
                                        className: 'button button--ghost',
                                        style: { padding: '6px 8px', fontSize: '0.82rem' },
                                        'aria-label': `Убрать ${item.title} из избранного`,
                                        onClick: () => store.toggleFavorite(item.id)
                                      },
                                      '×'
                                    )
                                  )
                                )
                              )
                            )
                      ),
            store.drawerMode === 'compare' && compareRows.length > 0
              ? h(
                  'div',
                  { className: 'drawer-panel__footer' },
                  h(
                    'a',
                    {
                      href: 'compare.html',
                      className: 'button button--primary'
                    },
                    'Открыть таблицу сравнения'
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'button button--secondary',
                      onClick: () => store.clearCompare()
                    },
                    'Очистить список'
                  )
                )
              : null,
            store.drawerMode === 'cart' && cartRows.length > 0
              ? h(
                  'div',
                  { className: 'drawer-panel__footer' },
                  h(
                    'div',
                    { className: 'drawer-summary-row' },
                    h('span', null, 'Итого:'),
                    h('span', null, formatRub(cartTotal))
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'button button--primary',
                      onClick: handleCheckout
                    },
                    'Оформить заказ'
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'button button--secondary',
                      onClick: () => store.clearCart()
                    },
                    'Очистить корзину'
                  )
                )
              : null
          )
        )
      : null;

    const toastEl = store.toast
      ? h('div', { className: 'shop-toast', role: 'status', 'aria-live': 'polite' }, store.toast)
      : null;

    return h(window.React.Fragment, null, drawerEl, toastEl);
  }

  /* ===================================
     Плавающий виджет онлайн-чата поддержки (закреплён в левом нижнем углу)
     =================================== */
  function SupportChatWidget() {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState(() => readStorage(CHAT_KEY, defaultChatMessages));
    const [input, setInput] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [unread, setUnread] = useState(1);
    const bodyRef = useRef(null);

    useEffect(() => {
      writeStorage(CHAT_KEY, messages);
      if (bodyRef.current) {
        bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
      }
    }, [messages, isOpen, isTyping]);

    function getBotReply(userText) {
      const q = userText.toLowerCase();
      if (q.includes('ключ') || q.includes('актив')) {
        return 'После оплаты ключ и пошаговая инструкция автоматически приходят на ваш E-mail в течение 1–5 минут. Также копия ключа сохраняется в «Личном профиле».';
      }
      if (q.includes('гарант') || q.includes('возврат')) {
        return 'На все цифровые товары действует гарантия: если ключ не сработает, мы бесплатно заменим его или вернём 100% суммы в течение 7 дней.';
      }
      if (q.includes('оплат') || q.includes('заказ') || q.includes('не приш')) {
        return 'Проверьте папку «Спам». Если письма нет, напишите номер заказа или ваш E-mail — оператор подключится в течение 2 минут.';
      }
      if (q.includes('оператор') || q.includes('человек') || q.includes('помощ')) {
        return 'Перевожу диалог на старшего специалиста поддержки. Среднее время ответа — 2 минуты (09:00–22:00 МСК) или в Telegram @keyvault_support.';
      }
      return 'Спасибо за обращение! Ваш вопрос передан оператору поддержки KeyVault. Мы ответим вам здесь или продублируем ответ в Telegram.';
    }

    function sendMessage(textToSend) {
      const clean = String(textToSend || '').trim();
      if (!clean) return;

      const timeStr = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      const userMsg = {
        id: `u-${Date.now()}`,
        sender: 'user',
        text: clean,
        time: timeStr
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setIsTyping(true);

      setTimeout(() => {
        const replyTime = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const botMsg = {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: getBotReply(clean),
          time: replyTime
        };
        setIsTyping(false);
        setMessages((prev) => [...prev, botMsg]);
        if (!isOpen) {
          setUnread((u) => u + 1);
        }
      }, 650);
    }

    function handleToggle() {
      setIsOpen((prev) => {
        const next = !prev;
        if (next) setUnread(0);
        return next;
      });
    }

    const quickQuestions = [
      'Как активировать ключ?',
      'Какие гарантии?',
      'Позвать оператора'
    ];

    return h(
      'div',
      { className: 'chat-widget' },
      isOpen
        ? h(
            'section',
            {
              className: 'chat-window',
              role: 'dialog',
              'aria-label': 'Онлайн-чат поддержки KeyVault'
            },
            h(
              'header',
              { className: 'chat-window__header' },
              h(
                'div',
                { className: 'chat-window__agent' },
                h('span', { className: 'chat-window__dot', 'aria-hidden': 'true' }),
                h(
                  'div',
                  null,
                  h('strong', { className: 'chat-window__title' }, 'Поддержка KeyVault'),
                  h('span', { className: 'chat-window__subtitle' }, 'Онлайн • отвечаем за 2 мин')
                )
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'chat-window__close',
                  onClick: () => setIsOpen(false),
                  'aria-label': 'Свернуть чат'
                },
                '×'
              )
            ),
            h(
              'div',
              { className: 'chat-window__body', ref: bodyRef },
              messages.map((msg) =>
                h(
                  'div',
                  {
                    key: msg.id,
                    className: `chat-msg chat-msg--${msg.sender}`
                  },
                  h('p', { className: 'chat-msg__text' }, msg.text),
                  h('span', { className: 'chat-msg__time' }, msg.time)
                )
              ),
              isTyping
                ? h('div', { className: 'chat-msg chat-msg--bot chat-msg--typing' }, 'Оператор печатает...')
                : null
            ),
            h(
              'div',
              { className: 'chat-window__quick' },
              quickQuestions.map((q) =>
                h(
                  'button',
                  {
                    key: q,
                    type: 'button',
                    className: 'chat-quick-btn',
                    onClick: () => sendMessage(q)
                  },
                  q
                )
              )
            ),
            h(
              'form',
              {
                className: 'chat-window__form',
                onSubmit: (e) => {
                  e.preventDefault();
                  sendMessage(input);
                }
              },
              h('input', {
                type: 'text',
                className: 'chat-window__input',
                placeholder: 'Напишите ваш вопрос...',
                value: input,
                onChange: (e) => setInput(e.target.value),
                'aria-label': 'Сообщение в поддержку'
              }),
              h(
                'button',
                {
                  type: 'submit',
                  className: 'button button--primary chat-window__send',
                  'aria-label': 'Отправить сообщение'
                },
                '➤'
              )
            )
          )
        : null,
      h(
        'button',
        {
          type: 'button',
          className: 'chat-launcher',
          onClick: handleToggle,
          'aria-expanded': isOpen ? 'true' : 'false',
          'aria-label': isOpen ? 'Закрыть чат поддержки' : 'Открыть чат поддержки'
        },
        h('span', { className: 'chat-launcher__icon', 'aria-hidden': 'true' }, isOpen ? '✕' : '💬'),
        !isOpen && unread > 0
          ? h('span', { className: 'chat-launcher__badge' }, String(unread))
          : null
      )
    );
  }

  /* Кнопки «В корзину» + «♥» для каждой карточки товара */
  function CardActionControls({ productId }) {
    const store = useShopStore();
    const key = String(productId);
    const isFav = store.favorites.includes(key);
    const inCart = store.cart.find((c) => c.id === key);

    return h(
      'div',
      { className: 'product-card__react-slot' },
      h(
        'button',
        {
          type: 'button',
          className: 'button button--primary cart-add-btn',
          onClick: () => store.addToCart(key)
        },
        inCart ? 'В корзине ✓' : 'В корзину'
      ),
      h(
        'button',
        {
          type: 'button',
          className: `fav-btn${isFav ? ' fav-btn--active' : ''}`,
          'aria-pressed': isFav ? 'true' : 'false',
          'aria-label': isFav ? 'Убрать из избранного' : 'Добавить в избранное',
          title: isFav ? 'Убрать из избранного' : 'В избранное',
          onClick: () => store.toggleFavorite(key)
        },
        isFav ? '♥' : '♡'
      )
    );
  }

  /* ===================================
     Живой поиск и сортировка каталога (catalog.html)
     =================================== */
  function CatalogToolbar() {
    const store = useShopStore();
    const [query, setQuery] = useState('');
    const [sortBy, setSortBy] = useState('default');
    const [onlyFavs, setOnlyFavs] = useState(false);
    const [visibleCount, setVisibleCount] = useState(8);

    useEffect(() => {
      const container = document.getElementById('products-container');
      if (!container) return;
      const cards = Array.from(container.querySelectorAll('.product-card'));
      const sorted = [...cards].sort((a, b) => {
        const priceA = Number(a.dataset.price) || 0;
        const priceB = Number(b.dataset.price) || 0;
        const idA = Number(a.dataset.id) || 0;
        const idB = Number(b.dataset.id) || 0;
        const titleA = (a.querySelector('.product-card__title')?.textContent || '').trim();
        const titleB = (b.querySelector('.product-card__title')?.textContent || '').trim();

        if (sortBy === 'price-asc') return priceA - priceB;
        if (sortBy === 'price-desc') return priceB - priceA;
        if (sortBy === 'title-asc') return titleA.localeCompare(titleB, 'ru');
        return idA - idB;
      });
      sorted.forEach((card) => container.appendChild(card));
    }, [sortBy]);

    useEffect(() => {
      const container = document.getElementById('products-container');
      const noResultsMsg = document.getElementById('no-results-msg');
      if (!container) return;

      const cards = Array.from(container.querySelectorAll('.product-card'));
      const q = query.trim().toLowerCase();

      let count = 0;
      cards.forEach((card) => {
        const title = (card.querySelector('.product-card__title')?.textContent || '').toLowerCase();
        const desc = (card.querySelector('.product-card__description')?.textContent || '').toLowerCase();
        const id = String(card.dataset.id || '');

        const matchesQuery = !q || title.includes(q) || desc.includes(q);
        const matchesFav = !onlyFavs || store.favorites.includes(id);
        const hiddenBySidebar = card.dataset.sidebarHidden === 'true';

        if (matchesQuery && matchesFav && !hiddenBySidebar) {
          card.style.display = 'flex';
          count += 1;
        } else {
          card.style.display = 'none';
        }
      });

      setVisibleCount(count);
      if (noResultsMsg) {
        noResultsMsg.hidden = count > 0;
      }
    }, [query, onlyFavs, store.favorites]);

    useEffect(() => {
      const onSidebarChange = () => {
        setQuery((prev) => prev);
        const container = document.getElementById('products-container');
        const noResultsMsg = document.getElementById('no-results-msg');
        if (!container) return;
        const cards = Array.from(container.querySelectorAll('.product-card'));
        const q = query.trim().toLowerCase();
        let count = 0;
        cards.forEach((card) => {
          const title = (card.querySelector('.product-card__title')?.textContent || '').toLowerCase();
          const desc = (card.querySelector('.product-card__description')?.textContent || '').toLowerCase();
          const id = String(card.dataset.id || '');
          const matchesQuery = !q || title.includes(q) || desc.includes(q);
          const matchesFav = !onlyFavs || store.favorites.includes(id);
          const hiddenBySidebar = card.dataset.sidebarHidden === 'true';
          if (matchesQuery && matchesFav && !hiddenBySidebar) {
            card.style.display = 'flex';
            count += 1;
          } else {
            card.style.display = 'none';
          }
        });
        setVisibleCount(count);
        if (noResultsMsg) noResultsMsg.hidden = count > 0;
      };
      window.addEventListener('catalog:sidebar-updated', onSidebarChange);
      return () => window.removeEventListener('catalog:sidebar-updated', onSidebarChange);
    }, [query, onlyFavs, store.favorites]);

    return h(
      'div',
      { className: 'catalog-toolbar', role: 'search', 'aria-label': 'Поиск и сортировка каталога' },
      h(
        'div',
        { className: 'catalog-toolbar__controls' },
        h(
          'div',
          { className: 'catalog-toolbar__search-wrap' },
          h('label', { htmlFor: 'react-catalog-search', className: 'sr-only' }, 'Поиск по каталогу'),
          h('input', {
            id: 'react-catalog-search',
            type: 'search',
            className: 'catalog-toolbar__input',
            placeholder: 'Живой поиск товаров (Claude, Windows, Nitro...)',
            value: query,
            onChange: (e) => setQuery(e.target.value)
          }),
          query
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'button button--secondary',
                  onClick: () => setQuery(''),
                  'aria-label': 'Очистить поиск'
                },
                '×'
              )
            : null
        ),
        h(
          'div',
          null,
          h('label', { htmlFor: 'react-catalog-sort', className: 'sr-only' }, 'Сортировка товаров'),
          h(
            'select',
            {
              id: 'react-catalog-sort',
              className: 'catalog-toolbar__select',
              value: sortBy,
              onChange: (e) => setSortBy(e.target.value)
            },
            h('option', { value: 'default' }, 'Сортировка: по умолчанию'),
            h('option', { value: 'price-asc' }, 'Сначала дешевле'),
            h('option', { value: 'price-desc' }, 'Сначала дороже'),
            h('option', { value: 'title-asc' }, 'По названию (А–Я)')
          )
        ),
        h(
          'button',
          {
            type: 'button',
            className: `button ${onlyFavs ? 'button--primary' : 'button--secondary'}`,
            'aria-pressed': onlyFavs ? 'true' : 'false',
            onClick: () => setOnlyFavs((v) => !v)
          },
          onlyFavs ? '♥ Только избранное' : '♡ Избранное'
        )
      ),
      h(
        'div',
        { className: 'catalog-toolbar__meta', 'aria-live': 'polite' },
        h('span', null, `Найдено товаров: ${visibleCount}`),
        (query || sortBy !== 'default' || onlyFavs)
          ? h(
              'button',
              {
                type: 'button',
                className: 'button button--ghost',
                style: { padding: '4px 10px', fontSize: '0.85rem' },
                onClick: () => {
                  setQuery('');
                  setSortBy('default');
                  setOnlyFavs(false);
                }
              },
              'Сбросить поиск'
            )
          : null
      )
    );
  }

  /* ===================================
     Интерактивные отзывы и рейтинг (product.html)
     =================================== */
  function ProductReviews({ productId }) {
    const key = String(productId || '1');
    const baseProduct = (window.productsDB || {})[key];
    const initialReviews = useMemo(() => {
      const base = (baseProduct && baseProduct.reviews ? baseProduct.reviews : []).map((r, i) => ({
        id: `base-${i}`,
        author: r.author,
        text: r.text,
        rating: 5
      }));
      const savedMap = readStorage(REVIEWS_KEY, {});
      const saved = Array.isArray(savedMap[key]) ? savedMap[key] : [];
      return [...saved, ...base];
    }, [key, baseProduct]);

    const [reviews, setReviews] = useState(initialReviews);
    const [author, setAuthor] = useState('');
    const [text, setText] = useState('');
    const [rating, setRating] = useState(5);
    const [error, setError] = useState('');

    const avgRating = useMemo(() => {
      if (reviews.length === 0) return '0.0';
      const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
      return (sum / reviews.length).toFixed(1);
    }, [reviews]);

    function handleSubmit(e) {
      e.preventDefault();
      const cleanAuthor = author.trim();
      const cleanText = text.trim();
      if (cleanAuthor.length < 2) {
        setError('Укажите имя (минимум 2 символа).');
        return;
      }
      if (cleanText.length < 5) {
        setError('Напишите отзыв (минимум 5 символов).');
        return;
      }
      const newReview = {
        id: `user-${Date.now()}`,
        author: cleanAuthor,
        text: cleanText,
        rating
      };
      const savedMap = readStorage(REVIEWS_KEY, {});
      const nextSaved = [newReview, ...(Array.isArray(savedMap[key]) ? savedMap[key] : [])];
      savedMap[key] = nextSaved;
      writeStorage(REVIEWS_KEY, savedMap);

      setReviews((prev) => [newReview, ...prev]);
      setAuthor('');
      setText('');
      setRating(5);
      setError('');
      shopStore.showToast('Спасибо! Отзыв опубликован.');
    }

    return h(
      'div',
      { className: 'react-reviews' },
      h(
        'div',
        { className: 'react-reviews__summary' },
        h(
          'div',
          { className: 'react-reviews__score' },
          h('span', { className: 'stars-display', 'aria-hidden': 'true' }, '★★★★★'),
          h('span', null, `${avgRating} / 5`)
        ),
        h('span', { style: { color: 'var(--color-muted)' } }, `Всего отзывов: ${reviews.length}`)
      ),
      h(
        'form',
        { className: 'review-form', onSubmit: handleSubmit, noValidate: true },
        h('h3', { className: 'review-form__title' }, 'Оставить отзыв'),
        h(
          'div',
          { className: 'order-form__field' },
          h('span', { className: 'order-form__label' }, 'Ваша оценка'),
          h(
            'div',
            { className: 'star-picker', role: 'radiogroup', 'aria-label': 'Оценка товара от 1 до 5' },
            [1, 2, 3, 4, 5].map((star) =>
              h(
                'button',
                {
                  key: star,
                  type: 'button',
                  className: `star-picker__btn${star <= rating ? ' star-picker__btn--active' : ''}`,
                  'aria-label': `Оценка ${star} из 5`,
                  'aria-pressed': star === rating ? 'true' : 'false',
                  onClick: () => setRating(star)
                },
                '★'
              )
            )
          )
        ),
        h(
          'div',
          { className: 'order-form__field' },
          h('label', { className: 'order-form__label', htmlFor: 'review-author' }, 'Ваше имя'),
          h('input', {
            id: 'review-author',
            className: 'order-form__input',
            type: 'text',
            placeholder: 'Например, Алексей К.',
            value: author,
            onChange: (e) => setAuthor(e.target.value),
            required: true
          })
        ),
        h(
          'div',
          { className: 'order-form__field' },
          h('label', { className: 'order-form__label', htmlFor: 'review-text' }, 'Отзыв'),
          h('textarea', {
            id: 'review-text',
            className: 'order-form__textarea',
            rows: 3,
            placeholder: 'Поделитесь впечатлением о товаре...',
            value: text,
            onChange: (e) => setText(e.target.value),
            required: true
          })
        ),
        error ? h('p', { className: 'review-form__error', role: 'alert' }, error) : null,
        h(
          'button',
          { type: 'submit', className: 'button button--primary', style: { justifySelf: 'start' } },
          'Опубликовать отзыв'
        )
      ),
      h(
        'div',
        { className: 'reviews-grid' },
        reviews.map((r) =>
          h(
            'blockquote',
            { className: 'review-card', key: r.id },
            h(
              'div',
              { className: 'review-card__top' },
              h('footer', { className: 'review-card__author' }, `— ${r.author}`),
              h(
                'span',
                { className: 'stars-display', 'aria-label': `Оценка ${r.rating} из 5` },
                '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating)
              )
            ),
            h('p', { className: 'review-card__text' }, `«${r.text}»`)
          )
        )
      )
    );
  }

  /* ===================================
     Монтирование React-островков на страницах
     =================================== */
  function mountCardSlots() {
    document.querySelectorAll('[data-react-card-actions]').forEach((slot) => {
      if (slot.dataset.reactMounted === 'true') return;
      slot.dataset.reactMounted = 'true';
      const id = slot.getAttribute('data-react-card-actions');
      window.ReactDOM.createRoot(slot).render(h(CardActionControls, { productId: id }));
    });
  }

  window.mountShopReactCards = mountCardSlots;

  function mountAll() {
    const headerSlot = document.getElementById('react-header-actions');
    if (headerSlot) {
      window.ReactDOM.createRoot(headerSlot).render(h(HeaderActions));
    }

    let portalRoot = document.getElementById('react-drawer-root');
    if (!portalRoot) {
      portalRoot = document.createElement('div');
      portalRoot.id = 'react-drawer-root';
      document.body.appendChild(portalRoot);
    }
    window.ReactDOM.createRoot(portalRoot).render(h(ShopDrawerAndToast));

    let chatRoot = document.getElementById('react-chat-root');
    if (!chatRoot) {
      chatRoot = document.createElement('div');
      chatRoot.id = 'react-chat-root';
      document.body.appendChild(chatRoot);
    }
    window.ReactDOM.createRoot(chatRoot).render(h(SupportChatWidget));

    mountCardSlots();

    const productCtaSlot = document.getElementById('react-product-actions');
    if (productCtaSlot) {
      const params = new URLSearchParams(window.location.search);
      const productId = params.get('id') || '1';
      window.ReactDOM.createRoot(productCtaSlot).render(h(CardActionControls, { productId }));
    }

    const catalogToolbarSlot = document.getElementById('react-catalog-toolbar');
    if (catalogToolbarSlot) {
      window.ReactDOM.createRoot(catalogToolbarSlot).render(h(CatalogToolbar));
    }

    const reviewsSlot = document.getElementById('react-product-reviews');
    if (reviewsSlot) {
      const params = new URLSearchParams(window.location.search);
      const productId = params.get('id') || '1';
      window.ReactDOM.createRoot(reviewsSlot).render(h(ProductReviews, { productId }));
    }

    const orderForm = document.getElementById('order-form');
    if (orderForm) {
      orderForm.addEventListener('submit', () => {
        const commentField = document.getElementById('order-comment');
        const serviceField = document.getElementById('order-service');
        const desc =
          (commentField && commentField.value.trim()) ||
          (serviceField && serviceField.options[serviceField.selectedIndex]?.text) ||
          'Цифровой заказ KeyVault';
        if (orderForm.checkValidity()) {
          shopStore.addOrder(desc, 'Оплачено');
          if (shopStore.cart.length > 0) {
            shopStore.clearCart();
          }
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAll);
  } else {
    mountAll();
  }
})();