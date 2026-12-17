/* ===================================
   KeyVault — 5 новых интерактивных React-модулей:
   1. Выложить свой товар (модальное окно + добавление в каталог + баллы)
   2. Глобальный поиск по сайту в хедере (Ctrl+K / Command Palette)
   3. Чаты с продавцами и покупателями (единый мессенджер в стиле VK / TG)
   4. Розыгрыши на главной (трата баллов на билеты + таймер + шанс победы)
   5. Пополнить Steam на главной (логин, регион, комиссия, промокод, баллы)
   =================================== */
(function initKeyVaultExtras() {
  if (typeof window.React === 'undefined' || typeof window.ReactDOM === 'undefined') {
    return;
  }

  const h = window.React.createElement;
  const { useState, useEffect, useMemo, useRef } = window.React;

  const USER_PRODUCTS_KEY = 'keyvault_user_products_v1';
  const CHATS_KEY = 'keyvault_messenger_v1';
  const GIVEAWAYS_KEY = 'keyvault_giveaways_v1';

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
  }

  function formatRub(num) {
    return `${Math.round(Number(num) || 0).toLocaleString('ru-RU')} ₽`;
  }

  function nowTimeStr() {
    const d = new Date();
    return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function useKeyVaultStore() {
    const [, setTick] = useState(0);
    useEffect(() => {
      if (!window.keyvaultStore) return undefined;
      return window.keyvaultStore.subscribe(() => setTick((t) => t + 1));
    }, []);
    return window.keyvaultStore;
  }

  /* ===================================
     Хелпер: подмешивание пользовательских товаров в каталог DOM
     =================================== */
  function createUserProductCardElement(p) {
    const article = document.createElement('article');
    article.className = 'product-card product-card--user';
    article.dataset.id = String(p.id);
    article.dataset.category = p.category || 'new';
    article.dataset.price = String(p.priceNum || 0);

    const badge = document.createElement('span');
    badge.className = 'user-lot-badge';
    badge.textContent = 'Лот пользователя';
    article.appendChild(badge);

    const img = document.createElement('img');
    img.className = 'product-card__image';
    img.src = p.image || 'images/product-1.jpg';
    img.alt = p.title;
    img.width = 640;
    img.height = 480;
    img.loading = 'lazy';
    article.appendChild(img);

    const title = document.createElement('h3');
    title.className = 'product-card__title';
    title.textContent = p.title;
    article.appendChild(title);

    const desc = document.createElement('p');
    desc.className = 'product-card__description';
    desc.textContent = p.short;
    article.appendChild(desc);

    const price = document.createElement('p');
    price.className = 'product-card__price';
    price.textContent = p.price;
    article.appendChild(price);

    const actions = document.createElement('div');
    actions.className = 'product-actions';

    const reactSlot = document.createElement('div');
    reactSlot.setAttribute('data-react-card-actions', String(p.id));
    actions.appendChild(reactSlot);

    const link = document.createElement('a');
    link.className = 'button button--secondary product-card__button';
    link.href = `product.html?id=${encodeURIComponent(p.id)}`;
    link.textContent = 'Подробнее';
    actions.appendChild(link);

    const cmpBtn = document.createElement('button');
    cmpBtn.className = 'button button--secondary compare-btn';
    cmpBtn.type = 'button';
    cmpBtn.dataset.compareId = String(p.id);
    cmpBtn.textContent = 'Сравнить';
    actions.appendChild(cmpBtn);

    article.appendChild(actions);
    return article;
  }

  function injectUserProductsIntoCatalog() {
    const container = document.getElementById('products-container');
    if (!container) return;
    const list = readJSON(USER_PRODUCTS_KEY, []);
    if (!Array.isArray(list) || list.length === 0) return;

    let added = false;
    list.forEach((p) => {
      if (!p || !p.id) return;
      if (window.productsDB) {
        window.productsDB[String(p.id)] = p;
      }
      if (!container.querySelector(`[data-id="${CSS.escape(String(p.id))}"]`)) {
        container.prepend(createUserProductCardElement(p));
        added = true;
      }
    });

    if (added) {
      if (typeof window.mountShopReactCards === 'function') {
        window.mountShopReactCards();
      }
      window.dispatchEvent(new CustomEvent('catalog:sidebar-updated'));
    }
  }

  /* ===================================
     МОДУЛЬ 1: Выложить свой товар (SellProductModal)
     =================================== */
  const IMAGE_PRESETS = [
    { src: 'images/product-1.jpg', label: 'AI / Claude' },
    { src: 'images/product-8.jpg', label: 'AI / ChatGPT' },
    { src: 'images/product-3.jpg', label: 'Ключ ПО' },
    { src: 'images/product-4.jpg', label: 'Игры / Nitro' }
  ];

  function SellProductModal({ isOpen, onClose }) {
    const store = useKeyVaultStore();
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('ai');
    const [price, setPrice] = useState('');
    const [shortDesc, setShortDesc] = useState('');
    const [fullDesc, setFullDesc] = useState('');
    const [featuresText, setFeaturesText] = useState('Моментальная передача\nГарантия возврата\nПоддержка в чате');
    const [image, setImage] = useState('images/product-1.jpg');
    const [error, setError] = useState('');

    useEffect(() => {
      if (!isOpen) return undefined;
      const onKey = (e) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    function handleSubmit(e) {
      e.preventDefault();
      const cleanTitle = title.trim();
      const priceNum = Number(price);
      const cleanShort = shortDesc.trim();

      if (cleanTitle.length < 3) {
        setError('Укажите название товара (минимум 3 символа).');
        return;
      }
      if (!Number.isFinite(priceNum) || priceNum < 50) {
        setError('Укажите корректную цену (от 50 ₽).');
        return;
      }
      if (cleanShort.length < 10) {
        setError('Добавьте краткое описание (минимум 10 символов).');
        return;
      }

      const id = `u${Date.now().toString().slice(-6)}`;
      const sellerName = (store && store.profile && store.profile.name) || 'Пользователь KeyVault';
      const features = featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const newProduct = {
        id,
        title: cleanTitle,
        price: formatRub(priceNum),
        priceNum,
        category: `new,${category}`,
        image,
        short: cleanShort,
        full: fullDesc.trim() || cleanShort,
        seller: `${sellerName} (Частный продавец)`,
        features: features.length ? features : ['Передача через чат KeyVault', 'Безопасная сделка'],
        reviews: [],
        isUserLot: true
      };

      const existing = readJSON(USER_PRODUCTS_KEY, []);
      const nextList = [newProduct, ...(Array.isArray(existing) ? existing : [])];
      writeJSON(USER_PRODUCTS_KEY, nextList);

      if (window.productsDB) {
        window.productsDB[id] = newProduct;
      }
      injectUserProductsIntoCatalog();

      if (store) {
        store.addBonus(150);
        store.addNotification({
          type: 'promo',
          badge: 'Продажа +150',
          title: `Лот «${cleanTitle}» опубликован`,
          text: 'Товар добавлен в каталог и поиск. Вам начислено +150 баллов для участия в розыгрышах!'
        });
        store.showToast(`Товар опубликован! +150 баллов в розыгрыши`);
      }

      window.dispatchEvent(new CustomEvent('kv:products-updated'));
      setTitle('');
      setPrice('');
      setShortDesc('');
      setFullDesc('');
      setError('');
      onClose();
    }

    return h(
      'div',
      {
        className: 'kv-modal-backdrop',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Выложить свой товар на продажу',
        onClick: (e) => {
          if (e.target === e.currentTarget) onClose();
        }
      },
      h(
        'div',
        { className: 'kv-modal' },
        h(
          'div',
          { className: 'kv-modal__header' },
          h('h2', { className: 'kv-modal__title' }, '🚀 Выложить свой товар'),
          h(
            'button',
            {
              type: 'button',
              className: 'order-dialog__close',
              onClick: onClose,
              'aria-label': 'Закрыть окно'
            },
            h('span', { 'aria-hidden': 'true' }, '×')
          )
        ),
        h(
          'form',
          { className: 'kv-modal__body', onSubmit: handleSubmit, noValidate: true },
          h(
            'div',
            { className: 'sell-bonus-banner' },
            h('span', { 'aria-hidden': 'true' }, '🎁'),
            h('span', null, 'За публикацию товара начисляем +150 баллов — их можно обменять на билеты в розыгрышах!')
          ),
          h(
            'div',
            { className: 'order-form' },
            h(
              'div',
              { className: 'order-form__field order-form__field--wide' },
              h('label', { className: 'order-form__label', htmlFor: 'sell-title' }, 'Название товара / услуги'),
              h('input', {
                id: 'sell-title',
                className: 'order-form__input',
                type: 'text',
                placeholder: 'Например: Подписка Midjourney Pro (1 мес.)',
                value: title,
                onChange: (e) => setTitle(e.target.value),
                required: true
              })
            ),
            h(
              'div',
              { className: 'order-form__field' },
              h('label', { className: 'order-form__label', htmlFor: 'sell-cat' }, 'Категория'),
              h(
                'select',
                {
                  id: 'sell-cat',
                  className: 'order-form__select',
                  value: category,
                  onChange: (e) => setCategory(e.target.value)
                },
                h('option', { value: 'ai' }, 'Нейросети (AI)'),
                h('option', { value: 'games' }, 'Игры и пропуска'),
                h('option', { value: 'popular' }, 'Ключи ПО и сервисы')
              )
            ),
            h(
              'div',
              { className: 'order-form__field' },
              h('label', { className: 'order-form__label', htmlFor: 'sell-price' }, 'Цена (₽)'),
              h('input', {
                id: 'sell-price',
                className: 'order-form__input',
                type: 'number',
                min: 50,
                placeholder: '1490',
                value: price,
                onChange: (e) => setPrice(e.target.value),
                required: true
              })
            ),
            h(
              'div',
              { className: 'order-form__field order-form__field--wide' },
              h('label', { className: 'order-form__label', htmlFor: 'sell-short' }, 'Краткое описание для карточки'),
              h('input', {
                id: 'sell-short',
                className: 'order-form__input',
                type: 'text',
                placeholder: 'Официальный доступ без входа в аккаунт, выдача за 2 минуты',
                value: shortDesc,
                onChange: (e) => setShortDesc(e.target.value),
                required: true
              })
            ),
            h(
              'div',
              { className: 'order-form__field order-form__field--wide' },
              h('label', { className: 'order-form__label', htmlFor: 'sell-full' }, 'Подробное описание (необязательно)'),
              h('textarea', {
                id: 'sell-full',
                className: 'order-form__textarea',
                rows: 3,
                placeholder: 'Расскажите об условиях активации и гарантии...',
                value: fullDesc,
                onChange: (e) => setFullDesc(e.target.value)
              })
            ),
            h(
              'div',
              { className: 'order-form__field order-form__field--wide' },
              h('label', { className: 'order-form__label', htmlFor: 'sell-features' }, 'Плюсы и гарантии (каждый с новой строки)'),
              h('textarea', {
                id: 'sell-features',
                className: 'order-form__textarea',
                rows: 3,
                value: featuresText,
                onChange: (e) => setFeaturesText(e.target.value)
              })
            ),
            h(
              'div',
              { className: 'order-form__field order-form__field--wide' },
              h('span', { className: 'order-form__label' }, 'Обложка лота'),
              h(
                'div',
                { className: 'sell-image-presets' },
                IMAGE_PRESETS.map((preset) =>
                  h(
                    'button',
                    {
                      key: preset.src,
                      type: 'button',
                      className: `sell-image-preset${image === preset.src ? ' sell-image-preset--active' : ''}`,
                      onClick: () => setImage(preset.src),
                      title: preset.label,
                      'aria-label': `Выбрать обложку ${preset.label}`
                    },
                    h('img', { src: preset.src, alt: preset.label })
                  )
                )
              )
            )
          ),
          error ? h('p', { className: 'review-form__error', role: 'alert' }, error) : null,
          h(
            'div',
            { className: 'order-form__actions' },
            h('button', { type: 'button', className: 'button button--secondary', onClick: onClose }, 'Отмена'),
            h('button', { type: 'submit', className: 'button button--primary' }, 'Опубликовать товар')
          )
        )
      )
    );
  }

  /* ===================================
     МОДУЛЬ 2: Глобальный поиск по сайту (Command Palette, Ctrl+K)
     =================================== */
  const SITE_SHORTCUTS = [
    { id: 'nav-steam', icon: '🎮', title: 'Пополнить Steam', sub: 'Мгновенное пополнение баланса по логину', href: 'index.html#steam-topup' },
    { id: 'nav-giveaways', icon: '🎁', title: 'Розыгрыши за баллы', sub: 'Обменяйте баллы за покупки и продажи на билеты', href: 'index.html#giveaways' },
    { id: 'act-sell', icon: '🚀', title: 'Выложить свой товар', sub: 'Разместите лот на маркетплейсе и получите +150 баллов', action: 'kv:open-sell' },
    { id: 'act-chats', icon: '💬', title: 'Чаты с продавцами и покупателями', sub: 'Открыть единый мессенджер сделок', action: 'kv:open-messenger' },
    { id: 'nav-catalog', icon: '📦', title: 'Каталог товаров', sub: 'Все AI-подписки, ключи и игровые пропуска', href: 'catalog.html' },
    { id: 'nav-compare', icon: '⇄', title: 'Таблица сравнения', sub: 'Сопоставить выбранные товары', href: 'compare.html' },
    { id: 'nav-about', icon: '✨', title: 'О сервисе KeyVault', sub: 'Гарантии и принцип работы', href: 'about.html' },
    { id: 'nav-contacts', icon: '📍', title: 'Контакты и поддержка', sub: 'Связаться с командой KeyVault', href: 'contacts.html' }
  ];

  function GlobalSearchModal({ isOpen, onClose }) {
    const [query, setQuery] = useState('');
    const [activeIdx, setActiveIdx] = useState(0);
    const [version, setVersion] = useState(0);
    const inputRef = useRef(null);

    useEffect(() => {
      const onUpdate = () => setVersion((v) => v + 1);
      window.addEventListener('kv:products-updated', onUpdate);
      return () => window.removeEventListener('kv:products-updated', onUpdate);
    }, []);

    useEffect(() => {
      if (isOpen) {
        setQuery('');
        setActiveIdx(0);
        setTimeout(() => inputRef.current && inputRef.current.focus(), 30);
      }
    }, [isOpen]);

    const items = useMemo(() => {
      const q = query.trim().toLowerCase();
      const db = window.productsDB || {};
      const productMatches = Object.keys(db)
        .map((id) => ({ id, ...db[id] }))
        .filter((p) => {
          if (!q) return true;
          return (
            (p.title || '').toLowerCase().includes(q) ||
            (p.short || '').toLowerCase().includes(q) ||
            (p.seller || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 8)
        .map((p) => ({
          kind: 'product',
          key: `prod-${p.id}`,
          title: p.title,
          sub: p.seller || p.short,
          price: p.price,
          image: p.image,
          href: `product.html?id=${encodeURIComponent(p.id)}`
        }));

      const navMatches = SITE_SHORTCUTS.filter((s) => {
        if (!q) return true;
        return s.title.toLowerCase().includes(q) || s.sub.toLowerCase().includes(q);
      }).map((s) => ({ kind: 'nav', key: s.id, ...s }));

      return [...productMatches, ...navMatches];
    }, [query, version]);

    function triggerItem(item) {
      if (!item) return;
      onClose();
      if (item.action) {
        window.dispatchEvent(new CustomEvent(item.action));
      } else if (item.href) {
        window.location.href = item.href;
      }
    }

    useEffect(() => {
      if (!isOpen) return undefined;
      const onKey = (e) => {
        if (e.key === 'Escape') {
          onClose();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
        } else if (e.key === 'Enter' && items[activeIdx]) {
          e.preventDefault();
          triggerItem(items[activeIdx]);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, items, activeIdx]);

    if (!isOpen) return null;

    const productItems = items.filter((i) => i.kind === 'product');
    const navItems = items.filter((i) => i.kind === 'nav');

    return h(
      'div',
      {
        className: 'kv-modal-backdrop',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Глобальный поиск по сайту',
        onClick: (e) => {
          if (e.target === e.currentTarget) onClose();
        }
      },
      h(
        'div',
        { className: 'kv-modal kv-search-modal' },
        h(
          'div',
          { className: 'kv-search-box' },
          h('span', { 'aria-hidden': 'true', style: { fontSize: '1.15rem' } }, '🔍'),
          h('input', {
            ref: inputRef,
            type: 'search',
            className: 'kv-search-input',
            placeholder: 'Искать товары, продавцов, Steam, розыгрыши...',
            'aria-label': 'Поиск по всему сайту',
            value: query,
            onChange: (e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }
          }),
          h(
            'button',
            {
              type: 'button',
              className: 'order-dialog__close',
              onClick: onClose,
              'aria-label': 'Закрыть поиск'
            },
            h('span', { 'aria-hidden': 'true' }, '×')
          )
        ),
        h(
          'div',
          { className: 'kv-search-results' },
          items.length === 0
            ? h('p', { className: 'drawer-empty' }, 'Ничего не найдено. Попробуйте другой запрос.')
            : h(
                window.React.Fragment,
                null,
                productItems.length > 0
                  ? h('div', { className: 'kv-search-group-title' }, `Товары (${productItems.length})`)
                  : null,
                productItems.map((item) => {
                  const idx = items.indexOf(item);
                  return h(
                    'button',
                    {
                      key: item.key,
                      type: 'button',
                      className: `kv-search-item${idx === activeIdx ? ' kv-search-item--active' : ''}`,
                      onMouseEnter: () => setActiveIdx(idx),
                      onClick: () => triggerItem(item)
                    },
                    h('img', { className: 'kv-search-item__thumb', src: item.image, alt: '' }),
                    h(
                      'div',
                      { className: 'kv-search-item__meta' },
                      h('span', { className: 'kv-search-item__title' }, item.title),
                      h('span', { className: 'kv-search-item__sub' }, item.sub)
                    ),
                    h('span', { className: 'kv-search-item__price' }, item.price)
                  );
                }),
                navItems.length > 0
                  ? h('div', { className: 'kv-search-group-title' }, 'Разделы и быстрые действия')
                  : null,
                navItems.map((item) => {
                  const idx = items.indexOf(item);
                  return h(
                    'button',
                    {
                      key: item.key,
                      type: 'button',
                      className: `kv-search-item${idx === activeIdx ? ' kv-search-item--active' : ''}`,
                      onMouseEnter: () => setActiveIdx(idx),
                      onClick: () => triggerItem(item)
                    },
                    h('span', { className: 'kv-search-item__icon', 'aria-hidden': 'true' }, item.icon),
                    h(
                      'div',
                      { className: 'kv-search-item__meta' },
                      h('span', { className: 'kv-search-item__title' }, item.title),
                      h('span', { className: 'kv-search-item__sub' }, item.sub)
                    )
                  );
                })
              )
        ),
        h(
          'div',
          { className: 'kv-search-footer' },
          h('span', null, '↑ ↓ навигация • Enter открыть • Esc закрыть'),
          h('span', null, 'Горячая клавиша: Ctrl + K')
        )
      )
    );
  }

  /* ===================================
     МОДУЛЬ 3: Единый мессенджер «Чаты» (VK / Telegram стиль)
     =================================== */
  const DEFAULT_THREADS = [
    {
      id: 'chat-claude-seller',
      role: 'buying', // я покупаю (собеседник — продавец)
      peerName: 'Anthropic Reseller',
      peerInitials: 'AR',
      peerLabel: 'Продавец',
      online: true,
      productId: '1',
      productTitle: 'Подписка Claude Pro (1 мес.)',
      productPrice: '1 990 ₽',
      productImage: 'images/product-1.jpg',
      unread: 1,
      messages: [
        { id: 'm1', from: 'them', text: 'Привет! Подписка Claude Pro в наличии, активируем за 2 минуты после оплаты.', time: '14:12' },
        { id: 'm2', from: 'me', text: 'Подскажите, нужен ли доступ к моему аккаунту?', time: '14:14' },
        { id: 'm3', from: 'them', text: 'Можно оформить без пароля по ссылке оплаты или на новый личный аккаунт — как вам удобнее.', time: '14:15' }
      ]
    },
    {
      id: 'chat-buyer-max',
      role: 'selling', // я продаю (собеседник — покупатель)
      peerName: 'Максим_99',
      peerInitials: 'М9',
      peerLabel: 'Покупатель',
      online: true,
      productId: '8',
      productTitle: '☪️🔥 ЧатГПТ Plus K12 | CODEX 🔑',
      productPrice: '2 990 ₽',
      productImage: 'images/product-8.jpg',
      unread: 1,
      messages: [
        { id: 'm4', from: 'them', text: 'Здравствуйте! Лот ещё актуален? Хочу оплатить прямо сейчас.', time: '16:40' }
      ]
    },
    {
      id: 'chat-win-seller',
      role: 'buying',
      peerName: 'MS Software Partner',
      peerInitials: 'MS',
      peerLabel: 'Продавец',
      online: false,
      productId: '3',
      productTitle: 'Ключ Windows 10/11 Pro/Home',
      productPrice: '890 ₽',
      productImage: 'images/product-3.jpg',
      unread: 0,
      messages: [
        { id: 'm5', from: 'them', text: 'Спасибо за покупку! Ваш OEM-ключ отправлен на e-mail и сохранён в профиле.', time: 'Вчера' },
        { id: 'm6', from: 'me', text: 'Всё активировалось с первого раза, спасибо!', time: 'Вчера' }
      ]
    },
    {
      id: 'chat-buyer-elena',
      role: 'selling',
      peerName: 'Elena_Dev',
      peerInitials: 'ED',
      peerLabel: 'Покупатель',
      online: true,
      productId: '2',
      productTitle: 'VOICEMOD PRO Навсегда 🎙️',
      productPrice: '2 490 ₽',
      productImage: 'images/product-2.jpg',
      unread: 0,
      messages: [
        { id: 'm7', from: 'them', text: 'Добрый день! Подскажите, лицензия точно пожизненная на Windows 11?', time: '11:05' },
        { id: 'm8', from: 'me', text: 'Да, официальная Lifetime-лицензия, работает на Win 10 и Win 11.', time: '11:08' }
      ]
    }
  ];

  function getAutoReply(thread, text) {
    const lower = text.toLowerCase();
    if (thread.role === 'selling') {
      return 'Отлично, спасибо за быстрый ответ! Оформляю покупку через безопасную сделку KeyVault.';
    }
    if (thread.role === 'support') {
      if (lower.includes('steam') || lower.includes('стим')) {
        return 'Пополнение Steam происходит за 1–2 минуты по логину. Виджет пополнения находится прямо на главной странице!';
      }
      return 'Приняли обращение! Менеджер проверит детали и ответит в этом чате в течение пары минут.';
    }
    if (lower.includes('скид') || lower.includes('торг')) {
      return 'Цена уже минимальная, но за покупку вы получите +10% баллами для участия в розыгрышах KeyVault!';
    }
    return 'Да, товар в наличии и готов к мгновенной передаче. Как оформите заказ — сразу вышлю данные!';
  }

  function MessengerModal({ isOpen, onClose, initialProductId }) {
    const [threads, setThreads] = useState(() => readJSON(CHATS_KEY, DEFAULT_THREADS));
    const [tab, setTab] = useState('all'); // 'all' | 'buying' | 'selling'
    const [activeId, setActiveId] = useState(() => (readJSON(CHATS_KEY, DEFAULT_THREADS)[0] || {}).id || '');
    const [mobileView, setMobileView] = useState('list'); // 'list' | 'chat'
    const [draft, setDraft] = useState('');
    const listEndRef = useRef(null);

    const totalUnread = useMemo(
      () => threads.reduce((sum, t) => sum + (t.unread || 0), 0),
      [threads]
    );

    useEffect(() => {
      window.kvGetChatUnread = () => totalUnread;
      window.dispatchEvent(new CustomEvent('kv:chat-unread', { detail: totalUnread }));
    }, [totalUnread]);

    // Открытие чата по конкретному товару (с кнопки «Написать продавцу»)
    useEffect(() => {
      if (!isOpen || !initialProductId) return;
      const pid = String(initialProductId);
      const existing = threads.find((t) => String(t.productId) === pid && t.role === 'buying');
      if (existing) {
        setActiveId(existing.id);
        setMobileView('chat');
        return;
      }
      const prod = (window.productsDB || {})[pid];
      if (!prod) return;
      const sellerName = prod.seller || 'Продавец KeyVault';
      const initials = sellerName.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'PR';
      const newThread = {
        id: `chat-prod-${pid}`,
        role: 'buying',
        peerName: sellerName,
        peerInitials: initials,
        peerLabel: 'Продавец',
        online: true,
        productId: pid,
        productTitle: prod.title,
        productPrice: prod.price,
        productImage: prod.image,
        unread: 0,
        messages: [
          {
            id: `m-${Date.now()}`,
            from: 'them',
            text: `Здравствуйте! Я продавец лота «${prod.title}». Чем могу помочь?`,
            time: nowTimeStr()
          }
        ]
      };
      const next = [newThread, ...threads];
      setThreads(next);
      writeJSON(CHATS_KEY, next);
      setActiveId(newThread.id);
      setMobileView('chat');
    }, [isOpen, initialProductId]);

    useEffect(() => {
      if (!isOpen) return undefined;
      const onKey = (e) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    const filteredThreads = useMemo(() => {
      if (tab === 'all') return threads;
      return threads.filter((t) => t.role === tab);
    }, [threads, tab]);

    const activeThread = useMemo(
      () => threads.find((t) => t.id === activeId) || filteredThreads[0] || threads[0],
      [threads, filteredThreads, activeId]
    );

    useEffect(() => {
      if (isOpen && activeThread && activeThread.unread > 0) {
        const next = threads.map((t) => (t.id === activeThread.id ? { ...t, unread: 0 } : t));
        setThreads(next);
        writeJSON(CHATS_KEY, next);
      }
    }, [isOpen, activeThread && activeThread.id]);

    useEffect(() => {
      if (isOpen && listEndRef.current) {
        listEndRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    }, [isOpen, activeThread && activeThread.messages.length]);

    function handleSelectThread(t) {
      setActiveId(t.id);
      setMobileView('chat');
      if (t.unread > 0) {
        const next = threads.map((item) => (item.id === t.id ? { ...item, unread: 0 } : item));
        setThreads(next);
        writeJSON(CHATS_KEY, next);
      }
    }

    function handleSend(e) {
      e.preventDefault();
      const text = draft.trim();
      if (!text || !activeThread) return;

      const myMsg = { id: `m-${Date.now()}`, from: 'me', text, time: nowTimeStr() };
      const targetId = activeThread.id;
      const targetSnapshot = activeThread;

      setThreads((prev) => {
        const updated = prev.map((t) =>
          t.id === targetId ? { ...t, messages: [...t.messages, myMsg], unread: 0 } : t
        );
        writeJSON(CHATS_KEY, updated);
        return updated;
      });
      setDraft('');

      setTimeout(() => {
        const replyMsg = {
          id: `r-${Date.now()}`,
          from: 'them',
          text: getAutoReply(targetSnapshot, text),
          time: nowTimeStr()
        };
        setThreads((prev) => {
          const updated = prev.map((t) =>
            t.id === targetId ? { ...t, messages: [...t.messages, replyMsg] } : t
          );
          writeJSON(CHATS_KEY, updated);
          return updated;
        });
      }, 650);
    }

    if (!isOpen) return null;

    return h(
      'div',
      {
        className: 'kv-modal-backdrop',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Чаты с продавцами и покупателями',
        onClick: (e) => {
          if (e.target === e.currentTarget) onClose();
        }
      },
        h(
          'div',
          { className: 'kv-modal kv-messenger-modal' },
          h(
            'div',
            { className: 'kv-modal__header' },
            h('h2', { className: 'kv-modal__title' }, '💬 Чаты сделок KeyVault'),
            h(
              'button',
              {
                type: 'button',
                className: 'order-dialog__close',
                onClick: onClose,
                'aria-label': 'Закрыть чаты'
              },
              h('span', { 'aria-hidden': 'true' }, '×')
            )
          ),
          h(
            'div',
            { className: `kv-messenger ${mobileView === 'chat' ? 'kv-messenger--mobile-chat' : 'kv-messenger--mobile-list'}` },
            h(
              'aside',
              { className: 'kv-messenger__sidebar' },
              h(
                'div',
                { className: 'kv-messenger__tabs', role: 'tablist' },
                [
                  { id: 'all', label: 'Все' },
                  { id: 'buying', label: 'Покупаю' },
                  { id: 'selling', label: 'Продаю' }
                ].map((t) =>
                  h(
                    'button',
                    {
                      key: t.id,
                      type: 'button',
                      role: 'tab',
                      'aria-selected': tab === t.id ? 'true' : 'false',
                      className: `kv-messenger__tab${tab === t.id ? ' kv-messenger__tab--active' : ''}`,
                      onClick: () => setTab(t.id)
                    },
                    t.label
                  )
                )
              ),
              h(
                'div',
                { className: 'kv-messenger__list' },
                filteredThreads.map((t) => {
                  const last = t.messages[t.messages.length - 1];
                  const roleCls =
                    t.role === 'selling'
                      ? 'kv-chat-thread__role--buyer'
                      : t.role === 'support'
                        ? 'kv-chat-thread__role--support'
                        : 'kv-chat-thread__role--seller';
                  return h(
                    'button',
                    {
                      key: t.id,
                      type: 'button',
                      className: `kv-chat-thread${activeThread && activeThread.id === t.id ? ' kv-chat-thread--active' : ''}`,
                      onClick: () => handleSelectThread(t)
                    },
                    h(
                      'div',
                      { className: 'kv-chat-thread__avatar' },
                      t.peerInitials,
                      t.online ? h('span', { className: 'kv-chat-thread__online' }) : null
                    ),
                    h(
                      'div',
                      { style: { minWidth: 0 } },
                      h(
                        'div',
                        { className: 'kv-chat-thread__top' },
                        h('span', { className: 'kv-chat-thread__name' }, t.peerName),
                        h('span', { className: `kv-chat-thread__role ${roleCls}` }, t.peerLabel)
                      ),
                      h('div', { className: 'kv-chat-thread__product' }, t.productTitle),
                      h(
                        'div',
                        { className: 'kv-chat-thread__preview-row' },
                        h('span', { className: 'kv-chat-thread__preview' }, last ? last.text : ''),
                        t.unread > 0 ? h('span', { className: 'kv-chat-thread__unread' }, String(t.unread)) : null
                      )
                    )
                  );
                })
              )
            ),
            activeThread
              ? h(
                  'section',
                  { className: 'kv-messenger__main' },
                  h(
                    'div',
                    { className: 'kv-messenger__bar' },
                    h(
                      'div',
                      { className: 'kv-messenger__deal' },
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'button button--secondary kv-messenger__back-btn',
                          style: { padding: '6px 10px', fontSize: '0.82rem' },
                          onClick: () => setMobileView('list')
                        },
                        '←'
                      ),
                      h('img', {
                        className: 'kv-messenger__deal-img',
                        src: activeThread.productImage,
                        alt: activeThread.productTitle
                      }),
                      h(
                        'div',
                        { style: { minWidth: 0 } },
                        h(
                          'div',
                          { style: { fontWeight: 700, color: '#fff', fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } },
                          `${activeThread.peerName} • ${activeThread.peerLabel}`
                        ),
                        h(
                          'div',
                          { style: { fontSize: '0.78rem', color: '#93c5fd', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } },
                          `${activeThread.productTitle} (${activeThread.productPrice})`
                        )
                      )
                    ),
                    activeThread.productId
                      ? h(
                          'a',
                          {
                            href: `product.html?id=${encodeURIComponent(activeThread.productId)}`,
                            className: 'button button--secondary',
                            style: { padding: '6px 12px', fontSize: '0.8rem', flexShrink: 0 }
                          },
                          'Товар'
                        )
                      : null
                  ),
                  h(
                    'div',
                    { className: 'kv-messenger__messages' },
                    activeThread.messages.map((m) =>
                      h(
                        'div',
                        { key: m.id, className: `kv-msg ${m.from === 'me' ? 'kv-msg--me' : 'kv-msg--them'}` },
                        h('span', null, m.text),
                        h('span', { className: 'kv-msg__time' }, m.time)
                      )
                    ),
                    h('div', { ref: listEndRef })
                  ),
                  h(
                    'form',
                    { className: 'kv-messenger__composer', onSubmit: handleSend },
                    h('input', {
                      type: 'text',
                      className: 'order-form__input',
                      placeholder: 'Напишите сообщение...',
                      'aria-label': 'Текст сообщения',
                      value: draft,
                      onChange: (e) => setDraft(e.target.value)
                    }),
                    h('button', { type: 'submit', className: 'button button--primary' }, 'Отправить')
                  )
                )
              : null
          )
        )
    );
  }

  /* ===================================
     МОДУЛЬ 4: Розыгрыши за баллы (на главной)
     =================================== */
  const GIVEAWAYS_LIST = [
    {
      id: 'gw-ai-year',
      badge: 'Главный приз',
      title: 'Годовая подписка Claude Pro + ChatGPT Plus',
      prizeValue: '35 000 ₽',
      ticketCost: 100,
      baseTickets: 142,
      endsOffsetSec: 5 * 3600 + 24 * 60 + 18
    },
    {
      id: 'gw-steam-5000',
      badge: 'Для геймеров',
      title: 'Пополнение баланса Steam на 5 000 ₽',
      prizeValue: '5 000 ₽',
      ticketCost: 75,
      baseTickets: 96,
      endsOffsetSec: 2 * 3600 + 47 * 60 + 50
    },
    {
      id: 'gw-bundle',
      badge: 'Быстрый розыгрыш',
      title: 'Набор: Discord Nitro + Brawl Pass + PUBG Elite',
      prizeValue: '5 140 ₽',
      ticketCost: 50,
      baseTickets: 64,
      endsOffsetSec: 1 * 3600 + 12 * 60 + 35
    }
  ];

  function formatCountdown(sec) {
    const s = Math.max(0, sec);
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  function GiveawaysSection() {
    const store = useKeyVaultStore();
    const [ticketsMap, setTicketsMap] = useState(() => readJSON(GIVEAWAYS_KEY, {}));
    const [elapsed, setElapsed] = useState(0);

    useEffect(() => {
      const id = setInterval(() => setElapsed((e) => e + 1), 1000);
      return () => clearInterval(id);
    }, []);

    const bonus = (store && store.profile && Number(store.profile.bonus)) || 0;

    function buyTickets(gw, count) {
      const cost = gw.ticketCost * count;
      if (!store) return;
      if (bonus < cost) {
        store.showToast(`Недостаточно баллов! Нужно ${cost}, у вас ${bonus}.`);
        return;
      }
      const ok = store.spendBonus(cost);
      if (!ok) return;

      const next = { ...ticketsMap, [gw.id]: (ticketsMap[gw.id] || 0) + count };
      setTicketsMap(next);
      writeJSON(GIVEAWAYS_KEY, next);

      store.addNotification({
        type: 'promo',
        badge: 'Розыгрыш',
        title: `Куплено билетов: ${count} шт.`,
        text: `Вы участвуете в розыгрыше «${gw.title}». Списано ${cost} баллов.`
      });
      store.showToast(`Куплено ${count} билет(ов) в «${gw.title}»!`);
    }

    return h(
      'div',
      null,
      h(
        'div',
        { className: 'giveaways-header' },
        h(
          'div',
          null,
          h('h2', { className: 'section__title', style: { marginBottom: '6px' } }, '🎁 Розыгрыши за баллы'),
          h(
            'p',
            { className: 'section__text', style: { marginBottom: 0 } },
            'Получайте баллы за покупки (+10%), пополнение Steam (+5%) и публикацию товаров (+150) — и обменивайте их на билеты!'
          )
        ),
        h(
          'div',
          { className: 'giveaways-points-pill' },
          h('span', { 'aria-hidden': 'true' }, '⭐'),
          h('span', null, `Ваши баллы: ${bonus.toLocaleString('ru-RU')}`)
        )
      ),
      h(
        'div',
        { className: 'giveaways-grid' },
        GIVEAWAYS_LIST.map((gw) => {
          const myTickets = ticketsMap[gw.id] || 0;
          const totalTickets = gw.baseTickets + myTickets;
          const chance = myTickets > 0 ? ((myTickets / totalTickets) * 100).toFixed(1) : '0.0';
          const leftSec = Math.max(0, gw.endsOffsetSec - elapsed);

          return h(
            'article',
            { className: 'giveaway-card', key: gw.id },
            h(
              'div',
              { className: 'giveaway-card__top' },
              h('span', { className: 'giveaway-card__badge' }, gw.badge),
              h('span', { className: 'giveaway-card__timer', 'aria-label': 'Осталось времени' }, `⏱ ${formatCountdown(leftSec)}`)
            ),
            h('h3', { className: 'giveaway-card__title' }, gw.title),
            h(
              'div',
              { className: 'giveaway-card__stats' },
              h(
                'div',
                null,
                h('span', { className: 'giveaway-card__stat-label' }, 'Призовой фонд'),
                h('span', { className: 'giveaway-card__stat-val' }, gw.prizeValue)
              ),
              h(
                'div',
                null,
                h('span', { className: 'giveaway-card__stat-label' }, 'Цена билета'),
                h('span', { className: 'giveaway-card__stat-val' }, `${gw.ticketCost} баллов`)
              ),
              h(
                'div',
                null,
                h('span', { className: 'giveaway-card__stat-label' }, 'Ваши билеты'),
                h('span', { className: 'giveaway-card__stat-val', style: { color: '#6ee7b7' } }, `${myTickets} из ${totalTickets}`)
              ),
              h(
                'div',
                null,
                h('span', { className: 'giveaway-card__stat-label' }, 'Шанс победы'),
                h('span', { className: 'giveaway-card__stat-val', style: { color: '#fde68a' } }, `${chance}%`)
              )
            ),
            h(
              'div',
              { className: 'giveaway-card__actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'button button--primary',
                  onClick: () => buyTickets(gw, 1)
                },
                `Билет (${gw.ticketCost} ⭐)`
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'button button--secondary',
                  onClick: () => buyTickets(gw, 5),
                  title: `Купить сразу 5 билетов за ${gw.ticketCost * 5} баллов`
                },
                '×5'
              )
            )
          );
        })
      )
    );
  }

  /* ===================================
     МОДУЛЬ 5: Пополнить Steam (на главной)
     =================================== */
  const STEAM_PRESETS = [500, 1000, 2500, 5000];

  function SteamTopUpSection() {
    const store = useKeyVaultStore();
    const [login, setLogin] = useState('');
    const [region, setRegion] = useState('RU');
    const [amount, setAmount] = useState(1000);
    const [promo, setPromo] = useState('');
    const [error, setError] = useState('');

    const cleanAmount = Math.max(0, Number(amount) || 0);
    const hasPromo = promo.trim().toUpperCase() === 'STEAM0';
    const feeRate = hasPromo ? 0.03 : 0.06;
    const feeAmount = Math.round(cleanAmount * feeRate);
    const totalPay = cleanAmount + feeAmount;
    const earnedPoints = Math.max(10, Math.round(cleanAmount * 0.05));

    function handleTopUp(e) {
      e.preventDefault();
      const cleanLogin = login.trim();
      if (cleanLogin.length < 3) {
        setError('Введите корректный логин Steam (минимум 3 символа).');
        return;
      }
      if (cleanAmount < 100 || cleanAmount > 50000) {
        setError('Сумма пополнения должна быть от 100 ₽ до 50 000 ₽.');
        return;
      }

      setError('');
      if (store) {
        store.addOrder(
          `Пополнение Steam (${cleanLogin}, ${region}) — ${formatRub(cleanAmount)}`,
          formatRub(totalPay),
          earnedPoints
        );
        store.showToast(`Steam «${cleanLogin}» пополнен на ${formatRub(cleanAmount)}! +${earnedPoints} баллов`);
      }
      setLogin('');
    }

    return h(
      'form',
      { className: 'steam-card', onSubmit: handleTopUp, noValidate: true },
      h(
        'div',
        null,
        h(
          'div',
          { className: 'steam-card__head' },
          h(
            'div',
            { className: 'steam-logo-badge', 'aria-hidden': 'true' },
            h(
              'svg',
              { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'currentColor' },
              h('path', {
                d: 'M12 2a10 10 0 0 0-9.95 9.04l5.37 2.22a2.84 2.84 0 0 1 1.6-.5c.1 0 .2.01.3.02l2.39-3.47v-.05a3.78 3.78 0 1 1 3.78 3.78h-.09l-3.41 2.44c0 .08.01.16.01.24a2.84 2.84 0 0 1-5.64.52l-3.83-1.58A10 10 0 1 0 12 2zm3.49 5.39a1.89 1.89 0 1 0 0 3.78 1.89 1.89 0 0 0 0-3.78z'
              })
            )
          ),
          h(
            'div',
            null,
            h('h2', { className: 'section__title', style: { marginBottom: '2px' } }, 'Пополнить баланс Steam'),
            h('p', { className: 'section__text', style: { marginBottom: 0, fontSize: '0.9rem' } }, 'Моментальное зачисление по логину • РФ, Казахстан и СНГ')
          )
        ),
        h(
          'div',
          { className: 'order-form' },
          h(
            'div',
            { className: 'order-form__field' },
            h('label', { className: 'order-form__label', htmlFor: 'steam-login' }, 'Логин Steam'),
            h('input', {
              id: 'steam-login',
              className: 'order-form__input',
              type: 'text',
              placeholder: 'Ваш логин входа (не никнейм)',
              value: login,
              onChange: (e) => setLogin(e.target.value),
              required: true
            })
          ),
          h(
            'div',
            { className: 'order-form__field' },
            h('label', { className: 'order-form__label', htmlFor: 'steam-region' }, 'Регион аккаунта'),
            h(
              'select',
              {
                id: 'steam-region',
                className: 'order-form__select',
                value: region,
                onChange: (e) => setRegion(e.target.value)
              },
              h('option', { value: 'RU' }, 'Россия (₽)'),
              h('option', { value: 'KZ' }, 'Казахстан (₸)'),
              h('option', { value: 'CIS' }, 'СНГ ($)')
            )
          ),
          h(
            'div',
            { className: 'order-form__field' },
            h('label', { className: 'order-form__label', htmlFor: 'steam-amount' }, 'Сумма зачисления (₽)'),
            h('input', {
              id: 'steam-amount',
              className: 'order-form__input',
              type: 'number',
              min: 100,
              max: 50000,
              value: amount,
              onChange: (e) => setAmount(e.target.value),
              required: true
            })
          ),
          h(
            'div',
            { className: 'order-form__field' },
            h('label', { className: 'order-form__label', htmlFor: 'steam-promo' }, 'Промокод (STEAM0 → -50% комиссия)'),
            h('input', {
              id: 'steam-promo',
              className: 'order-form__input',
              type: 'text',
              placeholder: 'STEAM0',
              value: promo,
              onChange: (e) => setPromo(e.target.value)
            })
          ),
          h(
            'div',
            { className: 'order-form__field order-form__field--wide' },
            h(
              'div',
              { className: 'steam-chips' },
              STEAM_PRESETS.map((val) =>
                h(
                  'button',
                  {
                    key: val,
                    type: 'button',
                    className: `steam-chip${Number(amount) === val ? ' steam-chip--active' : ''}`,
                    onClick: () => setAmount(val)
                  },
                  formatRub(val)
                )
              )
            )
          )
        ),
        error ? h('p', { className: 'review-form__error', role: 'alert', style: { marginTop: '10px' } }, error) : null
      ),
      h(
        'div',
        { className: 'steam-summary' },
        h(
          'div',
          { className: 'steam-summary__row' },
          h('span', null, 'Поступит в Steam:'),
          h('strong', null, formatRub(cleanAmount))
        ),
        h(
          'div',
          { className: 'steam-summary__row' },
          h('span', null, `Комиссия (${hasPromo ? '3% по STEAM0' : '6%'}):`),
          h('strong', null, formatRub(feeAmount))
        ),
        h(
          'div',
          { className: 'steam-summary__row steam-summary__total' },
          h('span', null, 'Итого к оплате:'),
          h('span', null, formatRub(totalPay))
        ),
        h(
          'div',
          { className: 'steam-summary__bonus' },
          `⭐ Начислим +${earnedPoints} баллов для розыгрышей`
        ),
        h(
          'button',
          { type: 'submit', className: 'button button--primary', style: { width: '100%', padding: '13px 18px' } },
          `Пополнить Steam за ${formatRub(totalPay)}`
        )
      )
    );
  }

  /* ===================================
     Корневой менеджер модалок (Поиск, Продать, Чаты) + Горячая клавиша Ctrl+K
     =================================== */
  function GlobalModalsManager() {
    const [searchOpen, setSearchOpen] = useState(false);
    const [sellOpen, setSellOpen] = useState(false);
    const [chatOpen, setChatOpen] = useState(false);
    const [chatProductId, setChatProductId] = useState(null);

    useEffect(() => {
      const onSearch = () => {
        setSellOpen(false);
        setChatOpen(false);
        setSearchOpen(true);
      };
      const onSell = () => {
        setSearchOpen(false);
        setChatOpen(false);
        setSellOpen(true);
      };
      const onMessenger = (e) => {
        setSearchOpen(false);
        setSellOpen(false);
        setChatProductId(e && e.detail && e.detail.productId ? String(e.detail.productId) : null);
        setChatOpen(true);
      };
      const onKey = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          setSearchOpen((v) => !v);
        }
      };

      window.addEventListener('kv:open-search', onSearch);
      window.addEventListener('kv:open-sell', onSell);
      window.addEventListener('kv:open-messenger', onMessenger);
      window.addEventListener('keydown', onKey);
      return () => {
        window.removeEventListener('kv:open-search', onSearch);
        window.removeEventListener('kv:open-sell', onSell);
        window.removeEventListener('kv:open-messenger', onMessenger);
        window.removeEventListener('keydown', onKey);
      };
    }, []);

    return h(
      window.React.Fragment,
      null,
      h(GlobalSearchModal, { isOpen: searchOpen, onClose: () => setSearchOpen(false) }),
      h(SellProductModal, { isOpen: sellOpen, onClose: () => setSellOpen(false) }),
      h(MessengerModal, {
        isOpen: chatOpen,
        onClose: () => {
          setChatOpen(false);
          setChatProductId(null);
        },
        initialProductId: chatProductId
      })
    );
  }

  /* ===================================
     Монтирование всех 5 новых модулей
     =================================== */
  function mountExtras() {
    injectUserProductsIntoCatalog();

    let modalsRoot = document.getElementById('react-extras-root');
    if (!modalsRoot) {
      modalsRoot = document.createElement('div');
      modalsRoot.id = 'react-extras-root';
      document.body.appendChild(modalsRoot);
    }
    window.ReactDOM.createRoot(modalsRoot).render(h(GlobalModalsManager));

    const giveawaysSlot = document.getElementById('react-giveaways-root');
    if (giveawaysSlot) {
      window.ReactDOM.createRoot(giveawaysSlot).render(h(GiveawaysSection));
    }

    const steamSlot = document.getElementById('react-steam-topup-root');
    if (steamSlot) {
      window.ReactDOM.createRoot(steamSlot).render(h(SteamTopUpSection));
    }

    // Кнопка «Написать продавцу» на странице товара
    const sellerChatBtn = document.getElementById('p-chat-seller-btn');
    if (sellerChatBtn) {
      sellerChatBtn.addEventListener('click', () => {
        const params = new URLSearchParams(window.location.search);
        const productId = params.get('id') || '1';
        window.dispatchEvent(new CustomEvent('kv:open-messenger', { detail: { productId } }));
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountExtras);
  } else {
    mountExtras();
  }
})();
