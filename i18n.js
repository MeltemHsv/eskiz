// Тексты сайта. Порядок в каждой строке: английский, русский, азербайджанский.
export const LANGS = ['en', 'ru', 'az'];

const T = {
  'title': ['Eskiz: interiors while the client is with you', 'Eskiz: интерьер на встрече с клиентом', 'Eskiz: müştəri ilə görüşdə interyer'],
  'lang': ['Language', 'Язык', 'Dil'],
  'steps': ['Steps', 'Шаги', 'Addımlar'],
  'step.photo': ['Sketch', 'Набросок', 'Şəkil'],
  'step.brief': ['Wishes', 'Пожелания', 'İstəklər'],
  'step.plan': ['Plan', 'План', 'Plan'],
  'step.result': ['Options', 'Варианты', 'Variantlar'],
  'start': ['Start a meeting', 'Начать встречу', 'Görüşə başlayın'],

  'home.h1': ['Your client’s sketch becomes an interior during the meeting', 'Набросок клиента становится интерьером прямо на встрече', 'Müştərinin eskizi elə görüşdə interyerə çevrilir'],
  'home.p': ['Photograph a drawing of the room, note the wishes and show four options. The client leaves with a decision, and you leave with a clear brief.', 'Снимите рисунок комнаты, отметьте пожелания и покажите четыре варианта. Клиент уходит с решением, а вы с понятным заданием.', 'Otağın eskizinin şəklini çəkin, istəkləri qeyd edin və dörd variant göstərin. Müştəri qərarla, siz isə aydın tapşırıqla ayrılırsınız.'],
  'home.pencil': ['Pencil drawing of a living room', 'Карандашный эскиз гостиной', 'Qonaq otağının karandaş eskizi'],
  'home.render': ['The same living room in colour and materials', 'Та же гостиная в цвете и материалах', 'Həmin qonaq otağı rəng və materiallarla'],
  'home.wipe': ['Divider between drawing and interior', 'Граница между эскизом и интерьером', 'Eskiz və interyer arasındakı sərhəd'],
  'home.styles': ['Room style', 'Стиль комнаты', 'Otağın üslubu'],
  'home.story': ['One meeting, one conversation', 'Одна встреча, один разговор', 'Bir görüş, bir söhbət'],
  'home.s1': ['Draw it together', 'Рисуете вместе', 'Birlikdə çəkirsiniz'],
  'home.s1p': ['The room from above, on any sheet of paper. A phone camera is enough.', 'Комната видом сверху на любом листе. Камера телефона подойдёт.', 'Otağın yuxarıdan görünüşü, istənilən vərəqdə. Telefon kamerası kifayətdir.'],
  'home.s2': ['Check the plan', 'Сверяете план', 'Planı yoxlayırsınız'],
  'home.s2p': ['Furniture stands where the client drew it, in real dimensions.', 'Мебель стоит там, где её нарисовал клиент, в реальных размерах.', 'Mebel müştərinin çəkdiyi yerdə, real ölçülərdə durur.'],
  'home.s3': ['Choose an option', 'Выбираете вариант', 'Variantı seçirsiniz'],
  'home.s3p': ['Change the style, upholstery, floor and light. Save the result as a PDF.', 'Меняйте стиль, обивку, пол и свет. Итог сохраняется в PDF.', 'Üslubu, üzlüyü, döşəməni və işığı dəyişin. Nəticə PDF kimi saxlanılır.'],
  'home.sketchAlt': ['Room sketch on squared paper', 'Набросок комнаты на листе в клетку', 'Damalı vərəqdə otağın eskizi'],
  'home.planAlt': ['Room plan with furniture', 'План комнаты с мебелью', 'Mebelli otaq planı'],
  'home.resultAlt': ['Finished interior option', 'Готовый вариант интерьера', 'Hazır interyer variantı'],

  'photo.h1': ['Photograph the sketch', 'Снимите набросок', 'Eskizin şəklini çəkin'],
  'photo.lead': ['Draw the room from above: walls and furniture. Any notebook or sheet of paper will do.', 'Нарисуйте комнату видом сверху: стены и мебель. Подойдёт любая тетрадь или лист.', 'Otağı yuxarıdan çəkin: divarlar və mebel. İstənilən dəftər və ya vərəq yarayır.'],
  'photo.take': ['Take a photo', 'Сфотографировать', 'Şəkil çəkin'],
  'photo.choose': ['Choose a photo', 'Выбрать фото', 'Şəkil seçin'],
  'photo.sample': ['Use an example', 'Взять пример', 'Nümunədən istifadə edin'],
  'photo.tip': ['A good shot: the whole sheet is in frame and all four corners of the room are visible.', 'Удачный снимок: весь лист в кадре, видны все четыре угла комнаты.', 'Yaxşı şəkil: vərəq bütünlüklə kadrdadır, otağın dörd küncü də görünür.'],
  'photo.error': ['This file could not be opened. Choose a JPG or PNG photo.', 'Не удалось открыть этот файл. Выберите фото в формате JPG или PNG.', 'Bu faylı açmaq mümkün olmadı. JPG və ya PNG formatında şəkil seçin.'],
  'align.h1': ['Mark the corners of the room', 'Отметьте углы комнаты', 'Otağın künclərini qeyd edin'],
  'align.lead': ['Drag the four points to the corners of the room.', 'Поставьте четыре точки на углы комнаты.', 'Dörd nöqtəni otağın künclərinə çəkin.'],
  'align.alt': ['Sketch photo with room corners', 'Фото наброска с углами комнаты', 'Otağın küncləri qeyd olunmuş eskiz şəkli'],
  'align.retake': ['Another photo', 'Другое фото', 'Başqa şəkil'],
  'align.next': ['Next: wishes', 'Дальше: пожелания', 'Növbəti: istəklər'],

  'brief.h1': ['What does the client want?', 'Что хочет клиент?', 'Müştəri nə istəyir?'],
  'brief.room': ['Room', 'Помещение', 'Otaq'],
  'brief.size': ['Dimensions, m', 'Размеры, м', 'Ölçülər, m'],
  'brief.w': ['Width', 'Ширина', 'En'],
  'brief.l': ['Length', 'Длина', 'Uzunluq'],
  'brief.style': ['Style', 'Стиль', 'Üslub'],
  'brief.about': ['About the meeting', 'О встрече', 'Görüş haqqında'],
  'brief.client': ['Client name', 'Имя клиента', 'Müştərinin adı'],
  'brief.optional': ['Optional', 'Можно пропустить', 'İstəyə bağlı'],
  'brief.wishes': ['Wishes', 'Пожелания', 'İstəklər'],
  'brief.wishesEg': ['For example: lots of light, a reading corner, they have a dog', 'Например: много света, место для чтения, есть собака', 'Məsələn: bol işıq, mütaliə guşəsi, evdə it var'],
  'brief.next': ['Next: plan', 'Дальше: план', 'Növbəti: plan'],

  'plan.h1': ['Check the plan against the sketch', 'Сверьте план с наброском', 'Planı eskizlə tutuşdurun'],
  'plan.lead': ['Drag anything that is out of place. Tap an item to rotate or remove it.', 'Перетащите предметы, если что-то стоит не так. Нажмите на предмет, чтобы повернуть или убрать.', 'Yerində olmayan əşyanı sürüşdürün. Döndərmək və ya silmək üçün əşyaya toxunun.'],
  'plan.leadOwn': ['We placed typical furniture. Move it to match the photo and remove what you don’t need. In the finished version, AI will read the sketch.', 'Мы поставили типовую мебель. Передвиньте её по фото, лишнее уберите. В готовой версии набросок распознает ИИ.', 'Tipik mebel yerləşdirdik. Onu şəklə uyğun sürüşdürün, artığını silin. Hazır versiyada eskizi süni intellekt tanıyacaq.'],
  'plan.alt': ['Room plan', 'План комнаты', 'Otağın planı'],
  'plan.none': ['Tap an item on the plan', 'Нажмите на предмет на плане', 'Plandakı əşyaya toxunun'],
  'plan.rotate': ['Rotate', 'Повернуть', 'Döndər'],
  'plan.remove': ['Remove', 'Убрать', 'Sil'],
  'plan.less': ['Narrower', 'Уже', 'Daralt'],
  'plan.more': ['Wider', 'Шире', 'Genişləndir'],
  'plan.add': ['Add', 'Добавить', 'Əlavə edin'],
  'plan.opacity': ['Photo under the plan', 'Фото под планом', 'Planın altındakı şəkil'],
  'plan.auto': ['Typical layout', 'Типовая расстановка', 'Tipik yerləşdirmə'],
  'plan.go': ['Show options', 'Показать варианты', 'Variantları göstər'],
  'plan.empty': ['There is no furniture on the plan yet. Add at least one item.', 'На плане пока нет мебели. Добавьте хотя бы один предмет.', 'Planda hələ mebel yoxdur. Ən azı bir əşya əlavə edin.'],
  'cm': ['cm', 'см', 'sm'],
  'm': ['m', 'м', 'm'],

  'result.for': ['{room} for {client}', '{room} для клиента: {client}', '{room}, müştəri: {client}'],
  'result.error': ['The picture could not be built. Check that hardware acceleration is on in the browser and try again.', 'Не удалось построить картинку. Проверьте, что в браузере включено аппаратное ускорение, и попробуйте снова.', 'Şəkli qurmaq mümkün olmadı. Brauzerdə aparat sürətləndirməsinin aktiv olduğunu yoxlayın və yenidən cəhd edin.'],
  'result.open': ['Open option {name}', 'Открыть вариант {name}', '{name} variantını aç'],
  'result.wait': ['Building…', 'Строим…', 'Qurulur…'],
  'result.like': ['Like', 'Нравится', 'Bəyənirəm'],
  'result.liked': ['Chosen', 'Выбран', 'Seçilib'],

  'result.lead': ['Open an option to change its colours, light and view. When it looks right, turn it into a photorealistic picture.', 'Нажмите на вариант, чтобы изменить цвета, свет и ракурс. Когда всё подходит, сделайте из него фотореалистичную картинку.', 'Rəngləri, işığı və baxış bucağını dəyişmək üçün variantı açın. Hər şey uyğundursa, onu fotorealistik şəklə çevirin.'],
  'ai.all': ['Make all photorealistic', 'Сделать все фотореалистичными', 'Hamısını fotorealistik et'],
  'ai.one': ['Make photorealistic', 'Сделать фотореалистичным', 'Fotorealistik et'],
  'theme.dark': ['Switch to dark theme', 'Включить тёмную тему', 'Tünd rejimə keç'],
  'theme.light': ['Switch to light theme', 'Включить светлую тему', 'Açıq rejimə keç'],
  'trace.busy': ['Calculating light: {n}%', 'Считаем свет: {n}%', 'İşıq hesablanır: {n}%'],
  'trace.hint': ['Usually 1 to 3 minutes per picture, depending on the computer. Keep this tab open.', 'Обычно 1–3 минуты на картинку, зависит от компьютера. Не закрывайте вкладку.', 'Kompüterdən asılı olaraq, adətən bir şəkil üçün 1–3 dəqiqə. Bu vərəqi bağlamayın.'],
  'ai.busy': ['AI is working on the picture…', 'ИИ готовит картинку…', 'Süni intellekt şəkli hazırlayır…'],
  'ai.error': ['The photorealistic picture did not come through. Try again.', 'Фотореалистичная картинка не получилась. Попробуйте ещё раз.', 'Fotorealistik şəkil alınmadı. Yenidən cəhd edin.'],
  'ai.errorKey': ['The AI service did not accept the request. Check the API key and billing.', 'Сервис ИИ не принял запрос. Проверьте API-ключ и оплату.', 'Süni intellekt xidməti sorğunu qəbul etmədi. API açarını və ödənişi yoxlayın.'],
  'ai.errorLimit': ['The AI service limit has been reached. Try again a little later.', 'Достигнут лимит сервиса ИИ. Попробуйте немного позже.', 'Süni intellekt xidmətinin limiti dolub. Bir az sonra yenidən cəhd edin.'],

  'detail.back': ['All options', 'Ко всем вариантам', 'Bütün variantlar'],
  'detail.sofa': ['Upholstery', 'Обивка', 'Üzlük'],
  'detail.accent': ['Accent wall', 'Акцентная стена', 'Aksent divar'],
  'detail.floorColor': ['Floor', 'Пол', 'Döşəmə'],
  'detail.color': ['colour {n}', 'цвет {n}', 'rəng {n}'],
  'detail.original': ['original colour', 'исходный цвет', 'ilkin rəng'],
  'detail.light': ['Light', 'Свет', 'İşıq'],
  'detail.day': ['Day', 'День', 'Gündüz'],
  'detail.evening': ['Evening', 'Вечер', 'Axşam'],
  'detail.view': ['View', 'Ракурс', 'Baxış bucağı'],
  'detail.like': ['Client likes it', 'Клиенту нравится', 'Müştəri bəyənir'],
  'detail.liked': ['Client chose this option', 'Клиент выбрал этот вариант', 'Müştəri bu variantı seçdi'],
  'detail.save': ['Download picture', 'Скачать картинку', 'Şəkli yüklə'],
  'detail.print': ['Client sheet (PDF)', 'Лист для клиента (PDF)', 'Müştəri üçün vərəq (PDF)'],

  'notes': ['Meeting notes', 'Заметки со встречи', 'Görüş qeydləri'],
  'notes.eg': ['What was agreed, budget, what to check. These notes do not go into the PDF.', 'О чём договорились, бюджет, что уточнить. В PDF эти заметки не попадают.', 'Nə razılaşdırıldı, büdcə, nəyi dəqiqləşdirmək lazımdır. Bu qeydlər PDF-ə düşmür.'],
  'clients': ['Clients', 'Клиенты', 'Müştərilər'],
  'clients.lead': ['Meetings save themselves. They are kept only in this browser on this device.', 'Встречи сохраняются сами. Они хранятся только в этом браузере на этом устройстве.', 'Görüşlər avtomatik saxlanılır. Onlar yalnız bu cihazda, bu brauzerdə qalır.'],
  'clients.empty': ['No meetings yet. Start one and it will appear here.', 'Встреч пока нет. Начните первую, и она появится здесь.', 'Hələ görüş yoxdur. Birincisinə başlayın, o burada görünəcək.'],
  'clients.noName': ['No name', 'Без имени', 'Adsız'],
  'clients.open': ['Open meeting: {name}', 'Открыть встречу: {name}', 'Görüşü aç: {name}'],
  'clients.chosen': ['Chosen: {name}', 'Выбрано: {name}', 'Seçilib: {name}'],
  'clients.delete': ['Delete', 'Удалить', 'Sil'],
  'clients.confirm': ['Delete the meeting “{name}”? This cannot be undone.', 'Удалить встречу «{name}»? Вернуть её будет нельзя.', '“{name}” görüşü silinsin? Onu geri qaytarmaq olmayacaq.'],
  'clients.saveError': ['The meeting could not be saved in this browser. Download the picture or PDF so you do not lose it.', 'Не удалось сохранить встречу в этом браузере. Скачайте картинку или PDF, чтобы не потерять результат.', 'Görüşü bu brauzerdə saxlamaq mümkün olmadı. Nəticəni itirməmək üçün şəkli və ya PDF-i yükləyin.'],
  'clients.loadError': ['Saved meetings could not be opened in this browser.', 'Не удалось открыть сохранённые встречи в этом браузере.', 'Saxlanmış görüşləri bu brauzerdə açmaq mümkün olmadı.'],

  'sheet.client': ['Client', 'Клиент', 'Müştəri'],
  'sheet.date': ['Date', 'Дата', 'Tarix'],
  'sheet.note': ['Concept for discussion. Exact dimensions and materials are set in the design project.', 'Эскиз для обсуждения. Точные размеры и материалы определяются в проекте.', 'Müzakirə üçün eskiz. Dəqiq ölçülər və materiallar layihədə müəyyən edilir.'],

  'item.sofa': ['Sofa', 'Диван', 'Divan'],
  'item.armchair': ['Armchair', 'Кресло', 'Kreslo'],
  'item.coffee': ['Coffee table', 'Журнальный стол', 'Jurnal masası'],
  'item.tv': ['TV unit', 'ТВ-тумба', 'TV altlığı'],
  'item.bed': ['Bed', 'Кровать', 'Çarpayı'],
  'item.night': ['Bedside table', 'Прикроватная тумба', 'Çarpayı yanı dolabça'],
  'item.wardrobe': ['Wardrobe', 'Шкаф', 'Paltar dolabı'],
  'item.shelf': ['Bookcase', 'Стеллаж', 'Kitab rəfi'],
  'item.dining': ['Dining table', 'Обеденный стол', 'Yemək masası'],
  'item.chair': ['Chair', 'Стул', 'Stul'],
  'item.desk': ['Desk', 'Рабочий стол', 'İş masası'],
  'item.kitchen': ['Kitchen units', 'Кухонный ряд', 'Mətbəx mebeli'],
  'item.rug': ['Rug', 'Ковёр', 'Xalça'],
  'item.lamp': ['Floor lamp', 'Торшер', 'Torşer'],
  'item.plant': ['Plant', 'Растение', 'Bitki'],
  'item.window': ['Window', 'Окно', 'Pəncərə'],
  'item.door': ['Door', 'Дверь', 'Qapı'],

  'room.living': ['Living room', 'Гостиная', 'Qonaq otağı'],
  'room.bedroom': ['Bedroom', 'Спальня', 'Yataq otağı'],
  'room.kitchen': ['Kitchen and dining', 'Кухня-столовая', 'Mətbəx-yemək otağı'],
  'room.office': ['Home office', 'Кабинет', 'Kabinet'],

  'style.scandi': ['Scandinavian', 'Скандинавский', 'Skandinav'],
  'style.loft': ['Loft', 'Лофт', 'Loft'],
  'style.classic': ['Modern classic', 'Современная классика', 'Müasir klassika'],
  'style.minimal': ['Minimalism', 'Минимализм', 'Minimalizm'],
  'style.japandi': ['Japandi', 'Джапанди', 'Japandi'],
  'style.midcentury': ['Mid-century', 'Мид-сенчури', 'Mid-century'],

  'look.scandi.0': ['Light oak', 'Светлый дуб', 'Açıq palıd'],
  'look.scandi.1': ['North Sea', 'Северное море', 'Şimal dənizi'],
  'look.scandi.2': ['Moss', 'Мох', 'Mamır'],
  'look.scandi.3': ['Lingonberry', 'Брусника', 'Mərcanı'],
  'look.loft.0': ['Red brick', 'Красный кирпич', 'Qırmızı kərpic'],
  'look.loft.1': ['Whitewashed brick', 'Белёный кирпич', 'Ağardılmış kərpic'],
  'look.loft.2': ['Graphite', 'Графит', 'Qrafit'],
  'look.loft.3': ['Warm workshop', 'Тёплый цех', 'İsti emalatxana'],
  'look.classic.0': ['Pearl', 'Жемчуг', 'Mirvari'],
  'look.classic.1': ['Emerald', 'Изумруд', 'Zümrüd'],
  'look.classic.2': ['Sapphire', 'Сапфир', 'Sapfir'],
  'look.classic.3': ['Powder', 'Пудра', 'Pudra'],
  'look.minimal.0': ['Blank page', 'Белый лист', 'Ağ vərəq'],
  'look.minimal.1': ['Warm grey', 'Тёплый серый', 'İsti boz'],
  'look.minimal.2': ['Contrast', 'Контраст', 'Kontrast'],
  'look.minimal.3': ['Sand', 'Песок', 'Qum'],
  'look.japandi.0': ['Ash', 'Ясень', 'Göyrüş'],
  'look.japandi.1': ['Dark cedar', 'Тёмный кедр', 'Tünd sidr'],
  'look.japandi.2': ['Tea garden', 'Чайный сад', 'Çay bağı'],
  'look.japandi.3': ['Clay', 'Глина', 'Gil'],
  'look.midcentury.0': ['Mustard', 'Горчица', 'Xardal'],
  'look.midcentury.1': ['Turquoise', 'Бирюза', 'Firuzəyi'],
  'look.midcentury.2': ['Terracotta', 'Терракота', 'Terrakota'],
  'look.midcentury.3': ['Olive', 'Олива', 'Zeytun'],
};

let saved = null;
try { saved = localStorage.getItem('lang'); } catch { /* хранилище недоступно */ }
let lang = LANGS.includes(saved) ? saved : 'en';

export const getLang = () => lang;
export const locale = () => (lang === 'en' ? 'en-GB' : 'ru-RU'); // в az те же дд.мм.гггг и запятая
export function setLang(next) {
  lang = next;
  try { localStorage.setItem('lang', next); } catch { /* язык останется до перезагрузки */ }
}
export function t(key, vars = {}, to = lang) {
  return T[key][LANGS.indexOf(to)].replace(/\{(\w+)\}/g, (_, k) => vars[k]);
}

/** data-t="ключ" задаёт текст, data-ta="атрибут:ключ;…" задаёт атрибуты. */
export function translatePage() {
  document.documentElement.lang = lang;
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  document.querySelectorAll('[data-ta]').forEach(el => {
    for (const pair of el.dataset.ta.split(';')) {
      const [attr, key] = pair.split(':');
      el.setAttribute(attr, t(key));
    }
  });
}
