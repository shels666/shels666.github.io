'use strict';
/* Замена Android-части для браузера. Напоминаний нет: iOS не умеет ставить их из веб-приложения. */
(() => {
  const KEY = 'pets.state', ls = localStorage;
  const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const none = () => {};
  window.Native = {
    web: true,
    load: () => ls.getItem(KEY) || '{}',
    save(j) { try { const s = JSON.parse(j); if ((s.rev || 0) !== (JSON.parse(this.load()).rev || 0)) return -1; s.rev = (s.rev || 0) + 1; ls.setItem(KEY, JSON.stringify(s)); return s.rev; } catch (e) { console.warn(e); return -2; } },
    status: () => '{"notif":true,"exact":true,"battery":true}', cancel: none, askNotif: none, battery: none, test: none,
    async bytes(n) { const r = await fetch('ocr-' + n); if (!r.ok) throw Error(n); return new Uint8Array(await r.arrayBuffer()); },
    async export(name) {
      const f = new File([this.load()], name, { type: 'application/json' });
      if (ios && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); onExported(true); } catch (e) { if (e.name !== 'AbortError') onExported(false); } return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); onExported(true);
    },
    // У вкладки Safari и у приложения с экрана «Домой» разные хранилища, поэтому установка идёт первой
    banner: () => ios && !app ? `<div class="inst"><b>${esc(T('inst'))}</b><ol>${T('instS').map(x => `<li>${esc(x)}</li>`).join('')}</ol><p>${esc(T('instW'))}</p></div>` : ''
  };
  const W = {
    ru: { reminders: 'Дела', addTask: 'Добавить дело', newTask: 'Новое дело', editTask: 'Изменить дело', noTasks: 'Дел пока нет. Начните с выгула, кормления или стрижки.', delTask: 'Удалить это дело? История останется.', delPet: 'Удалить питомца «{n}» вместе с делами и историей?', active: 'Дело включено', lead: 'Показать заранее в «Сегодня»', visHint: 'Приём появится в «Ближайших 7 днях» и на экране «Сегодня».', feedRem: 'Добавить кормление в дела',
      ab_privT: 'Регистрация не нужна. Данные хранятся только на этом устройстве. После первого запуска приложение работает и без интернета. Копию можно сохранить в файл в настройках.', abr: ['Дела', 'Выгул, кормление, стрижка, когти, купание и другой уход. Экран «Сегодня» показывает, что пора сделать. Уведомлений в веб-версии нет.'],
      inst: 'Сначала установите приложение', instS: ['Откройте эту страницу в Safari и нажмите «Поделиться».', 'Выберите «На экран „Домой“».', 'Запускайте приложение с новой иконки.'], instW: 'Не вводите данные здесь: во вкладке браузера и в установленном приложении они хранятся отдельно.' },
    uk: { reminders: 'Справи', addTask: 'Додати справу', newTask: 'Нова справа', editTask: 'Змінити справу', noTasks: 'Справ поки немає. Почніть з вигулу, годування або стрижки.', delTask: 'Видалити цю справу? Історія залишиться.', delPet: 'Видалити улюбленця «{n}» разом зі справами та історією?', active: 'Справу увімкнено', lead: 'Показати заздалегідь у «Сьогодні»', visHint: 'Візит з’явиться в «Найближчих 7 днях» і на екрані «Сьогодні».', feedRem: 'Додати годування до справ',
      ab_privT: 'Реєстрація не потрібна. Дані зберігаються лише на цьому пристрої. Після першого запуску застосунок працює і без інтернету. Копію можна зберегти у файл у налаштуваннях.', abr: ['Справи', 'Вигул, годування, стрижка, кігті, купання та інший догляд. Екран «Сьогодні» показує, що час зробити. Сповіщень у веб-версії немає.'],
      inst: 'Спочатку встановіть застосунок', instS: ['Відкрийте цю сторінку в Safari і натисніть «Поширити».', 'Виберіть «На початковий екран».', 'Запускайте застосунок з нової іконки.'], instW: 'Не вводьте дані тут: у вкладці браузера і у встановленому застосунку вони зберігаються окремо.' },
    en: { reminders: 'Tasks', addTask: 'Add task', newTask: 'New task', editTask: 'Edit task', noTasks: 'No tasks yet. Start with walks, feeding or a haircut.', delTask: 'Delete this task? History will be kept.', delPet: 'Delete “{n}” with all tasks and history?', active: 'Task is on', lead: 'Show early on Today', visHint: 'The visit will appear under “Next 7 days” and on Today.', feedRem: 'Add feeding to tasks',
      ab_privT: 'No sign-up needed. Data is stored only on this device. After the first launch the app also works offline. You can save a backup to a file in settings.', abr: ['Tasks', 'Walks, feeding, haircuts, nails, baths and other care. The Today screen shows what is due. The web version has no notifications.'],
      inst: 'Install the app first', instS: ['Open this page in Safari and tap Share.', 'Choose “Add to Home Screen”.', 'Open the app from its new icon.'], instW: 'Don’t enter data here: the browser tab and the installed app store it separately.' }
  };
  for (const l in W) { Object.assign(I18N[l], W[l]); I18N[l].ab = I18N[l].ab.map(x => x[0] === 'reminders' ? ['reminders', ...W[l].abr] : x); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(none);
  addEventListener('storage', e => { if (e.key === KEY) reloadState(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reloadState(); });
  document.addEventListener('touchstart', none, { passive: true }); // без этого iOS не подсвечивает нажатия
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active && r.active.postMessage('ocr')).catch(console.warn));
})();
