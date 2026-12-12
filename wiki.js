// Общий список разделов для шапки и главной страницы.
const wikiSections = [
  {
    id: 'economy', title: 'Экономика', href: './#/',
    summary: 'Найдите цену предмета за лот или стак и переведите сумму в монеты сервера.',
    links: [['Цены предметов', './#/'], ['Монеты и калькулятор', './#/coins']],
    icon: '<ellipse cx="16" cy="8" rx="11" ry="4"/><path d="M5 8v16c0 5 22 5 22 0V8M5 16c0 5 22 5 22 0"/>'
  },
  {
    id: 'avatars', title: 'Загрузка аватаров', href: 'avatars.html',
    summary: 'Подготовьте 3D-модель в Blockbench, соберите ZIP и примерьте аватар перед загрузкой.',
    links: [['Структура ZIP', 'avatars.html#zip'], ['Лимиты', 'avatars.html#limits'], ['Ошибки загрузки', 'avatars.html#errors']],
    icon: '<path d="M16 2 29 9v14l-13 7-13-7V9zM3 9l13 7 13-7M16 16v14"/>'
  },
];

const navigation = document.querySelector('.wiki-nav');
navigation.innerHTML = [{ id: 'home', title: 'Главная', href: './' }, ...wikiSections]
  .map(s => `<a data-section="${s.id}" href="${s.href}">${s.title}</a>`).join('');

function highlightSection(id) {
  for (const link of navigation.children) {
    if (link.dataset.section === id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
highlightSection(document.body.dataset.section);

const directory = document.querySelector('#directory');
if (directory) {
  directory.innerHTML = wikiSections.map(s => `
    <article class="topic">
      <svg viewBox="0 0 32 32" width="36" height="36" aria-hidden="true">${s.icon}</svg>
      <h3><a href="${s.href}">${s.title}</a></h3>
      <p>${s.summary}</p>
      <div>${s.links.map(([label, url]) => `<a href="${url}">${label}</a>`).join('')}</div>
    </article>`).join('');
}
