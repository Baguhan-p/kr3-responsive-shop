/* ===================================
   ShopProject — 4 интерактивные фишки на React 18:
   1. Корзина (drawer + счётчик + количество + localStorage)
   2. Избранное (лайки на карточках + панель избранного + localStorage)
   3. Живой поиск и сортировка каталога (с фильтром «Только избранное»)
   4. Интерактивные отзывы и рейтинг звёздами на странице товара
   =================================== */
(function initReactShopApp() {
  if (typeof window.React === 'undefined' || typeof window.ReactDOM === 'undefined') {
    return;
  }

  const h = window.React.createElement;
  const { useState, useEffect, useMemo } = window.React;

  const CART_KEY = 'shopproject_cart_v1';
  const FAV_KEY = 'shopproject_favorites_v1';
  const REVIEWS_KEY = 'shopproject_reviews_v1';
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

  /* --- Утилиты работы с localStorage и каталогом --- */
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

  /* --- Глобальная шина состояния между React-островками --- */
  const shopStore = {
    cart: readStorage(CART_KEY, []),
    favorites: readStorage(FAV_KEY, []),
    compare: readSessionStorage(COMPARE_KEY, []),
    drawerMode: null, // 'cart' | 'favorites' | 'compare' | null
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

    openDrawer(mode) {
      this.drawerMode = mode;
      this.notify();
    },

    closeDrawer() {
      this.drawerMode = null;
      this.notify();
    }
  };

  function useShopStore() {
    const [, setTick] = useState(0);
    useEffect(() => shopStore.subscribe(() => setTick((t) => t + 1)), []);
    return shopStore;
  }

  /* ===================================
     ФИШКИ 1 & 2: Кнопки в шапке + Выезжающий Drawer (Корзина / Избранное)
     =================================== */
  window.addEventListener('shop:compare-updated', () => {
    shopStore.syncCompareFromSession();
  });

  function HeaderActions() {
    const store = useShopStore();
    const totalItems = store.cart.length;
    const favCount = store.favorites.length;
    const compareCount = store.compare.length;

    return h(
      'div',
      { className: 'site-header__actions' },
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn',
          onClick: () => store.openDrawer('compare'),
          'aria-label': `Сравнение (${compareCount})`
        },
        h('span', { 'aria-hidden': 'true' }, '⇄'),
        h('span', { className: 'header-pill-btn__label' }, 'Сравнение'),
        h('span', { className: 'header-pill-btn__badge header-pill-btn__badge--compare' }, String(compareCount))
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn',
          onClick: () => store.openDrawer('favorites'),
          'aria-label': `Избранное (${favCount})`
        },
        h('span', { 'aria-hidden': 'true' }, '♥'),
        h('span', { className: 'header-pill-btn__label' }, 'Избранное'),
        h('span', { className: 'header-pill-btn__badge header-pill-btn__badge--fav' }, String(favCount))
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'header-pill-btn',
          onClick: () => store.openDrawer('cart'),
          'aria-label': `Корзина (${totalItems})`
        },
        h('span', { 'aria-hidden': 'true' }, '🛒'),
        h('span', { className: 'header-pill-btn__label' }, 'Корзина'),
        h('span', { className: 'header-pill-btn__badge' }, String(totalItems))
      )
    );
  }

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

    const drawerTitle =
      store.drawerMode === 'cart'
        ? 'Корзина'
        : store.drawerMode === 'compare'
          ? 'Сравнение товаров'
          : 'Избранное';

    function handleCheckout() {
      const summary = cartRows
        .map((r) => `${r.title} (${formatRub(r.priceNum)})`)
        .join('; ');
      const dialog = document.getElementById('order-dialog');
      const commentField = document.getElementById('order-comment');
      store.closeDrawer();
      if (dialog && typeof dialog.showModal === 'function') {
        if (commentField) {
          commentField.value = `Выбранные услуги: ${summary}. Итого: ${formatRub(cartTotal)}`;
        }
        dialog.showModal();
      } else {
        store.clearCart();
        store.showToast(`Заказ на ${formatRub(cartTotal)} оформлен!`);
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
            store.drawerMode === 'cart'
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
     ФИШКА 3: Живой поиск и сортировка каталога (catalog.html)
     =================================== */
  function CatalogToolbar() {
    const store = useShopStore();
    const [query, setQuery] = useState('');
    const [sortBy, setSortBy] = useState('default');
    const [onlyFavs, setOnlyFavs] = useState(false);
    const [visibleCount, setVisibleCount] = useState(8);

    // Сортировка DOM-карточек только при смене режима сортировки (чтобы не сбрасывать скролл)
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

    // Фильтрация без перестановки DOM-узлов (сохраняет позицию скролла)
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

    // Слушаем обновления от бокового фильтра catalog.js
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
     ФИШКА 4: Интерактивные отзывы и рейтинг (product.html)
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

    // Кнопки «В корзину» + «♥» на карточках и в таблице сравнения
    mountCardSlots();

    // Кнопка «В корзину» + «♥» на странице товара
    const productCtaSlot = document.getElementById('react-product-actions');
    if (productCtaSlot) {
      const params = new URLSearchParams(window.location.search);
      const productId = params.get('id') || '1';
      window.ReactDOM.createRoot(productCtaSlot).render(h(CardActionControls, { productId }));
    }

    // Панель живого поиска и сортировки каталога
    const catalogToolbarSlot = document.getElementById('react-catalog-toolbar');
    if (catalogToolbarSlot) {
      window.ReactDOM.createRoot(catalogToolbarSlot).render(h(CatalogToolbar));
    }

    // Интерактивные отзывы на странице товара
    const reviewsSlot = document.getElementById('react-product-reviews');
    if (reviewsSlot) {
      const params = new URLSearchParams(window.location.search);
      const productId = params.get('id') || '1';
      window.ReactDOM.createRoot(reviewsSlot).render(h(ProductReviews, { productId }));
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAll);
  } else {
    mountAll();
  }
})();
