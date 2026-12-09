document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('compare-container');
  
  if (!container) return;

  // Читаем список из sessionStorage
  let savedIds = [];
  try {
    savedIds = JSON.parse(sessionStorage.getItem('compareList')) || [];
  } catch (e) {
    console.error("Ошибка чтения:", e);
  }
  
  if (savedIds.length === 0) {
    container.innerHTML = '<div class="empty-compare-msg">Вы еще не выбрали товары для сравнения.<br><a href="catalog.html" class="button button--primary" style="margin-top:10px;">Перейти в каталог</a></div>';
    return;
  }

  // Проверяем наличие базы данных
  if (typeof window.productsDB === 'undefined') {
    console.error("ОШИБКА: productsDB не найден!");
    container.innerHTML = '<div class="empty-compare-msg" style="color:red;">Ошибка системы: База данных не найдена.</div>';
    return;
  }

  renderCompareTable(savedIds, container);
});

function renderCompareTable(ids, container) {
  const db = window.productsDB; 
  const items = ids.map(id => ({ ...db[id], id })).filter(item => item.title);
  
  if (items.length === 0) {
    container.innerHTML = '<div class="empty-compare-msg">Товары не найдены.</div>';
    return;
  }

  let tableHTML = `
    <div class="table-wrapper">
    <table class="compare-table">
      <caption>Сравнение выбранных товаров</caption>
      <thead>
        <tr>
          <th scope="col">Характеристика</th>
          ${items.map(item => `
            <th scope="col" style="vertical-align: top; font-weight: 400; background-color: rgba(15, 23, 42, 0.72);">
              <img src="${item.image}" alt="${item.title}" width="150" height="112" loading="lazy" class="compare-image">
              <strong style="display:block; margin-bottom: 10px; min-height: 40px; color: var(--color-white);">${item.title}</strong>
              
              <div style="display: flex; flex-direction: column; gap: 8px; align-items: stretch;">
                <div data-react-card-actions="${item.id}"></div>
                <a href="product.html?id=${item.id}" class="button button--secondary" style="width: 100%; padding: 8px 10px; font-size: 0.88rem;">
                  Подробнее
                </a>
                <button type="button" onclick="removeFromCompare('${item.id}')" class="button button--danger" style="width: 100%; padding: 8px 10px; font-size: 0.88rem;">
                  Удалить из списка
                </button>
              </div>
            </th>
          `).join('')}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Цена</th>
          ${items.map(item => `<td><strong style="color:var(--color-primary);">${item.price}</strong></td>`).join('')}
        </tr>
        <tr>
          <th scope="row">Продавец</th>
          ${items.map(item => `<td>${item.seller}</td>`).join('')}
        </tr>
        <tr>
          <th scope="row">Краткое описание</th>
          ${items.map(item => `<td>${item.short}</td>`).join('')}
        </tr>
        <tr>
          <th scope="row">Подробное описание</th>
          ${items.map(item => `<td style="font-size:0.9rem; color:var(--color-muted);">${item.full}</td>`).join('')}
        </tr>
        <tr>
          <th scope="row">Особенности</th>
          ${items.map(item => `
            <td>
              <ul style="padding-left: 20px; margin: 0;">
                ${(item.features || []).map(f => `<li>${f}</li>`).join('')}
              </ul>
            </td>
          `).join('')}
        </tr>
      </tbody>
    </table>
    </div>
  `;

  container.innerHTML = tableHTML;
  if (typeof window.mountShopReactCards === 'function') {
    window.mountShopReactCards();
  }
}

// Глобальная функция для удаления товара
window.removeFromCompare = function(id) {
  let list = JSON.parse(sessionStorage.getItem('compareList')) || [];
  list = list.filter(itemId => itemId !== id);
  sessionStorage.setItem('compareList', JSON.stringify(list));
  location.reload(); 
};