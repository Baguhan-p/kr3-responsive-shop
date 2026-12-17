const dialog     = document.getElementById('order-dialog');
const openBtn    = document.getElementById('open-order-dialog');
const closeBtn   = document.getElementById('close-order-dialog');
const form       = document.getElementById('order-form');
const successMsg = document.getElementById('success-message');

// Мобильное бургер-меню
const menuToggle = document.getElementById('menu-toggle');
const siteNav    = document.getElementById('site-nav');

if (menuToggle && siteNav) {
  menuToggle.addEventListener('click', () => {
    const isOpen = siteNav.classList.toggle('site-nav--open');
    menuToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    menuToggle.setAttribute('aria-label', isOpen ? 'Закрыть меню' : 'Открыть меню');
  });
}

if (openBtn && dialog) {
  openBtn.addEventListener('click', () => dialog.showModal());
}

if (closeBtn && dialog) {
  closeBtn.addEventListener('click', () => dialog.close());
}

if (dialog) {
  dialog.querySelectorAll('[data-dialog-close]').forEach((btn) => {
    btn.addEventListener('click', () => dialog.close());
  });
}

if (dialog) {
  dialog.addEventListener('click', (event) => {
    const rect = dialog.getBoundingClientRect();
    const isInDialog =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top  &&
      event.clientY <= rect.bottom;
    if (!isInDialog) dialog.close();
  });
}

if (form) {
  const getFieldErrorText = (field) => {
    if (field.validity.valueMissing) return 'Заполните это обязательное поле.';
    if (field.validity.typeMismatch && field.type === 'email') return 'Введите корректный e-mail (например, name@mail.ru).';
    if (field.validity.tooShort) return `Минимальная длина — ${field.minLength} символа.`;
    return 'Проверьте корректность значения.';
  };

  const syncFieldError = (field, showError) => {
    const errEl = field.id ? document.getElementById(`${field.id}-error`) : null;
    if (showError) {
      field.setAttribute('aria-invalid', 'true');
      if (errEl) {
        errEl.textContent = getFieldErrorText(field);
        errEl.hidden = false;
      }
    } else {
      field.removeAttribute('aria-invalid');
      if (errEl) {
        errEl.textContent = '';
        errEl.hidden = true;
      }
    }
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    let isValid = true;

    form.querySelectorAll('input, select, textarea').forEach((field) => {
      if (!field.checkValidity()) {
        syncFieldError(field, true);
        isValid = false;
      } else {
        syncFieldError(field, false);
      }
    });

    if (!isValid) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    form.reset();
    dialog.close();
    if (successMsg) {
      successMsg.hidden = false;
      setTimeout(() => { successMsg.hidden = true; }, 5000);
    }
  });

  form.addEventListener('input', (event) => {
    const target = event.target;
    if (!target.matches('input, select, textarea')) return;
    if (target.checkValidity()) {
      syncFieldError(target, false);
    }
  });
}

// кнопка scroll
const scrollTopBtn = document.getElementById('scroll-top-btn');

if (scrollTopBtn) {
  window.addEventListener('scroll', () => {
    if (window.scrollY > 400) {
      scrollTopBtn.classList.add('scroll-top-btn--visible');
    } else {
      scrollTopBtn.classList.remove('scroll-top-btn--visible');
    }
  }, { passive: true });

  scrollTopBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

// FAQ
const faqQuestions = document.querySelectorAll('.faq-question');

faqQuestions.forEach((question) => {
  question.addEventListener('click', () => {
    const answerId = question.getAttribute('aria-controls');
    const answer = document.getElementById(answerId);
    
    if (!answer) return;

    const isExpanded = question.getAttribute('aria-expanded') === 'true';

    faqQuestions.forEach((otherQuestion) => {
      if (otherQuestion !== question && otherQuestion.getAttribute('aria-expanded') === 'true') {
        otherQuestion.setAttribute('aria-expanded', 'false');
        const otherAnswerId = otherQuestion.getAttribute('aria-controls');
        const otherAnswer = document.getElementById(otherAnswerId);
        if (otherAnswer) {
          otherAnswer.hidden = true;
        }
      }
    });

    if (isExpanded) {
      question.setAttribute('aria-expanded', 'false');
      answer.hidden = true;
    } else {
      question.setAttribute('aria-expanded', 'true');
      answer.hidden = false;
    }
  });
});

/* ===================================
   Логика сравнения товаров
   =================================== */

// Инициализация списка сравнения из sessionStorage
let compareList = JSON.parse(sessionStorage.getItem('compareList')) || [];

function updateCompareUI() {
  const countSpan = document.getElementById('compare-count');
  if (countSpan) {
    countSpan.textContent = compareList.length;
  }

  document.querySelectorAll('.compare-btn').forEach(btn => {
    const id = btn.dataset.compareId;
    if (compareList.includes(id)) {
      btn.textContent = 'В сравнении ✓';
      btn.classList.add('button--primary');
      btn.classList.remove('button--secondary');
    } else {
      btn.textContent = 'Сравнить';
      btn.classList.remove('button--primary');
      btn.classList.add('button--secondary');
    }
  });
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.compare-btn');
  if (!btn) return;

  const id = btn.dataset.compareId;
  
  if (compareList.includes(id)) {
    compareList = compareList.filter(itemId => itemId !== id);
  } else {
    if (compareList.length >= 4) {
      alert('Можно сравнивать максимум 4 товара одновременно.');
      return;
    }
    compareList.push(id);
  }

  // Сохраняем в sessionStorage
  sessionStorage.setItem('compareList', JSON.stringify(compareList));
  
  updateCompareUI();
  window.dispatchEvent(new CustomEvent('shop:compare-updated'));
});

window.addEventListener('shop:compare-updated', () => {
  compareList = JSON.parse(sessionStorage.getItem('compareList')) || [];
  updateCompareUI();
});

updateCompareUI();

/* ===================================
   Расчёты цены и статуса товара
   =================================== */

function formatPrice(price) {
  return `${price} ${typeof currencySymbol === 'string' ? currencySymbol : 'руб.'}`;
}

function calculateDiscount(price, discountPercent) {
  return (price * discountPercent) / 100;
}

function calculateFinalPrice(price, discountPercent) {
  const discountValue = calculateDiscount(price, discountPercent);
  return price - discountValue;
}

function getProductStatus(item) {
  if (item.isAvailable) {
    return 'В наличии';
  }
  return 'Нет в наличии';
}

function createProductSummary(item) {
  const finalPrice = calculateFinalPrice(item.price, item.discountPercent);
  const status = getProductStatus(item);
  return `${item.title}: ${formatPrice(finalPrice)}. Статус: ${status}.`;
}

if (typeof product === 'object' && product !== null) {
  const deliveryCost = 0; // цифровая автовыдача
  let orderCount = 1;
  orderCount = orderCount + 1;

  // Арифметические операторы
  const discountValue = calculateDiscount(product.price, product.discountPercent);
  const finalPrice = calculateFinalPrice(product.price, product.discountPercent);
  const totalForTwo = finalPrice * orderCount + deliveryCost;

  // Операторы сравнения
  const hasPositivePrice = product.price > 0;
  const hasDiscount = product.discountPercent !== 0 && finalPrice < product.price;
  const isHighRated = product.rating >= 4.5;
  const isAiCategory = product.category === 'ai';

  // Логические операторы
  const canBuy = hasPositivePrice && product.isAvailable;
  const isPromoCandidate = hasDiscount || isHighRated;
  const isOutOfStock = !product.isAvailable;

  // Вывод результатов в консоль
  console.log(`Файл main.js подключён (${typeof shopName === 'string' ? shopName : 'KeyVault'})`);
  console.log('Объект товара:', product);
  console.table(product);
  console.log('Форматированная цена:', formatPrice(product.price));
  console.log('Размер скидки:', formatPrice(discountValue));
  console.log('Итоговая цена со скидкой:', formatPrice(finalPrice));
  console.log('Сумма за 2 шт. с доставкой:', formatPrice(totalForTwo));
  console.log('Статус товара:', getProductStatus(product));
  console.log('Краткое описание:', createProductSummary(product));
  console.log('Проверки операторов:', {
    hasPositivePrice,
    hasDiscount,
    isHighRated,
    isAiCategory,
    canBuy,
    isPromoCandidate,
    isOutOfStock
  });
}

/* ===================================
   Плавные переходы между страницами и анимация появления элементов
   =================================== */
(function initPageAndUiAnimations() {
  // 1. Плавное появление страницы при загрузке
  requestAnimationFrame(() => {
    document.body.classList.add('page-ready');
  });

  // Сброс состояния при возврате через кнопку «Назад» (bfcache)
  window.addEventListener('pageshow', () => {
    document.body.classList.remove('page-leaving');
    document.body.classList.add('page-ready');
  });

  // 2. Плавный уход со страницы при клике по внутренним ссылкам
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link) return;

    const href = link.getAttribute('href');
    if (
      !href ||
      href.startsWith('#') ||
      href.startsWith('mailto:') ||
      href.startsWith('tel:') ||
      link.target === '_blank' ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }

    // Если ссылка ведёт на якорь на этой же странице
    const targetUrl = new URL(link.href, window.location.href);
    if (
      targetUrl.pathname === window.location.pathname &&
      targetUrl.search === window.location.search &&
      targetUrl.hash
    ) {
      return;
    }

    event.preventDefault();
    document.body.classList.remove('page-ready');
    document.body.classList.add('page-leaving');

    setTimeout(() => {
      window.location.href = link.href;
    }, 220);
  });

  // 3. Каскадное появление карточек, секций и отзывов при скролле
  const animatedSelectors = [
    '.hero',
    '.discription__section',
    '.section',
    '.product-card',
    '.review-card',
    '.faq-item',
    '.catalog-filters',
    '.product-detail'
  ];

  const elements = document.querySelectorAll(animatedSelectors.join(', '));
  if (!elements.length) return;

  // Назначаем задержку для соседних карточек в сетке (эффект волны)
  document.querySelectorAll('.products-grid, .reviews-grid').forEach((grid) => {
    Array.from(grid.children).forEach((child, idx) => {
      child.style.setProperty('--reveal-delay', `${Math.min(idx * 55, 330)}ms`);
    });
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    elements.forEach((el) => {
      el.classList.add('reveal-item');
      observer.observe(el);
    });
  } else {
    elements.forEach((el) => el.classList.add('is-visible'));
  }
})();