"use client";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { defaultPlaces, placeSlug, PLACES_UPDATED_EVENT, type Place, type PlacePhoto, type PlaceTranslation } from "../MapExperience";
import type { Language } from "../i18n";
import { emptyAnalytics, type AnalyticsSummary } from "../analytics";
import styles from "./AdminPanel.module.css";

const languages: Array<{ id: Language; label: string; hint: string }> = [
  { id: "ru", label: "Русский", hint: "Основной язык" },
  { id: "en", label: "English", hint: "English version" },
  { id: "hy", label: "Հայերեն", hint: "Հայերեն տարբերակ" },
];

function clonePlace(place: Place): Place { return JSON.parse(JSON.stringify(place)); }

function blankPlace(items: Place[]): Place {
  const id = Math.max(0, ...items.map((item) => item.id)) + 1;
  const now = new Date().toISOString();
  return { id, title: "Новая точка", region: "", category: "point", coordinates: [44.5126, 40.1772], description: "", badge: String(id), slug: `place-${id}`, published: true, photos: [], translations: { ru: { title: "Новая точка" }, en: {}, hy: {} }, createdAt: now, updatedAt: now };
}

function translation(place: Place, language: Language): PlaceTranslation {
  if (language === "ru") return { title: place.translations?.ru?.title || place.title, region: place.translations?.ru?.region || place.region, description: place.translations?.ru?.description || place.description, address: place.translations?.ru?.address || place.address, hours: place.translations?.ru?.hours || place.hours, bestTime: place.translations?.ru?.bestTime || place.bestTime, routeDescription: place.translations?.ru?.routeDescription || place.routeDescription, nearby: place.translations?.ru?.nearby || place.nearby, atmosphere: place.translations?.ru?.atmosphere || place.atmosphere, timeToSpend: place.translations?.ru?.timeToSpend || place.timeToSpend, whenVisit: place.translations?.ru?.whenVisit || place.whenVisit, howToGet: place.translations?.ru?.howToGet || place.howToGet, price: place.translations?.ru?.price || place.price, accessibility: place.translations?.ru?.accessibility || place.accessibility, seoTitle: place.translations?.ru?.seoTitle, seoDescription: place.translations?.ru?.seoDescription };
  return place.translations?.[language] || {};
}

function formatDuration(seconds: number) {
  if (!seconds) return "—";
  if (seconds < 60) return `${seconds} сек`;
  return `${Math.floor(seconds / 60)} мин ${seconds % 60} сек`;
}

function CoordinatePicker({ coordinates, onPick, onClose }: { coordinates: [number, number]; onPick: (coordinates: [number, number]) => void; onClose: () => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const token = (process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "").trim();
  useEffect(() => {
    if (!containerRef.current || !token) return;
    mapboxgl.accessToken = token;
    const map = new mapboxgl.Map({ container: containerRef.current, style: "mapbox://styles/mapbox/streets-v12", center: coordinates, zoom: 12, attributionControl: false });
    const marker = new mapboxgl.Marker({ color: "#9c2636", draggable: true }).setLngLat(coordinates).addTo(map);
    const commit = (lng: number, lat: number) => { marker.setLngLat([lng, lat]); onPick([Number(lng.toFixed(6)), Number(lat.toFixed(6))]); };
    map.on("click", (event) => commit(event.lngLat.lng, event.lngLat.lat));
    marker.on("dragend", () => { const point = marker.getLngLat(); commit(point.lng, point.lat); });
    return () => map.remove();
  }, [token]);
  return <div className={styles.mapModal} role="dialog" aria-modal="true"><div className={styles.mapDialog}><header><div><small>Точное расположение</small><h2>Нажмите на нужное место</h2></div><button onClick={onClose}>×</button></header>{token ? <div ref={containerRef} className={styles.pickerMap} /> : <div className={styles.mapUnavailable}>Добавьте NEXT_PUBLIC_MAPBOX_TOKEN, чтобы выбирать координаты на карте.</div>}<footer><span>⌖ {coordinates[1].toFixed(6)}, {coordinates[0].toFixed(6)}</span><button className={styles.save} onClick={onClose}>Готово</button></footer></div></div>;
}

function AnalyticsDashboard({ analytics, places }: { analytics: AnalyticsSummary; places: Place[] }) {
  const maxDay = Math.max(1, ...analytics.days.map((day) => day.views));
  return <div className={styles.analytics}>
    <div className={styles.analyticsIntro}><div><span>LIVE ANALYTICS</span><h2>Как люди пользуются картой</h2><p>Анонимная статистика: IP и точные координаты посетителей не сохраняются.</p></div><small>{new Date(analytics.updatedAt).getTime() ? `Обновлено ${new Date(analytics.updatedAt).toLocaleString("ru")}` : "Данных пока нет"}</small></div>
    <div className={styles.metricGrid}>
      <article><span>Просмотры карты</span><strong>{analytics.totals.mapViews.toLocaleString("ru")}</strong><small>{analytics.totals.uniqueSessions} сессий за 90 дней</small></article>
      <article><span>Открытия точек</span><strong>{analytics.totals.placeOpens.toLocaleString("ru")}</strong><small>{analytics.totals.mapViews ? Math.round(analytics.totals.placeOpens / analytics.totals.mapViews * 100) : 0}% вовлечённость</small></article>
      <article><span>Среднее на карте</span><strong>{formatDuration(analytics.totals.averageMapSeconds)}</strong><small>активность в сессии</small></article>
      <article><span>Среднее в карточке</span><strong>{formatDuration(analytics.totals.averagePlaceSeconds)}</strong><small>{analytics.totals.routeClicks} переходов к маршруту</small></article>
    </div>
    <div className={styles.analyticsGrid}>
      <section className={styles.chartCard}><header><h3>Посещения за 30 дней</h3><span>Просмотры карты</span></header><div className={styles.barChart}>{analytics.days.length ? analytics.days.map((day) => <div key={day.date} title={`${day.date}: ${day.views}`}><i style={{ height: `${Math.max(5, day.views / maxDay * 100)}%` }} /><small>{day.date.slice(5).replace("-", ".")}</small></div>) : <p>Данные появятся после первых посещений</p>}</div></section>
      <section className={styles.sourceCard}><header><h3>Откуда пришли</h3><span>Без персональных данных</span></header>{analytics.sources.slice(0, 6).map((item) => <div className={styles.rankRow} key={item.name}><span>{item.name}</span><i><b style={{ width: `${Math.max(8, item.views / Math.max(1, analytics.sources[0]?.views || 1) * 100)}%` }} /></i><strong>{item.views}</strong></div>)}{!analytics.sources.length ? <p className={styles.emptyState}>Пока нет данных</p> : null}</section>
    </div>
    <section className={styles.tableCard}><header><div><h3>Эффективность точек</h3><span>Клики, интерес и переходы к маршруту</span></div></header><div className={styles.analyticsTable}><div className={styles.tableHead}><span>Точка</span><span>Открытия</span><span>Посетители</span><span>Время</span><span>Маршруты</span></div>{analytics.places.map((row) => { const place = places.find((item) => item.id === row.placeId); return <div key={row.placeId}><span><b>{place?.title || `Точка #${row.placeId}`}</b><small>{place?.region || "Удалённая точка"}</small></span><strong>{row.opens}</strong><span>{row.uniqueSessions}</span><span>{formatDuration(row.averageSeconds)}</span><span>{row.routeClicks}</span></div>; })}{!analytics.places.length ? <p className={styles.emptyState}>Открытия точек появятся здесь автоматически</p> : null}</div></section>
    <div className={styles.miniCards}><section><h3>Страны приблизительно</h3>{analytics.countries.slice(0, 5).map((item) => <p key={item.name}><span>{item.name}</span><b>{item.views}</b></p>)}</section><section><h3>Устройства</h3>{analytics.devices.map((item) => <p key={item.name}><span>{item.name === "mobile" ? "Телефон" : item.name === "tablet" ? "Планшет" : "Компьютер"}</span><b>{item.views}</b></p>)}</section></div>
  </div>;
}

async function fileData(file: File) {
  if (file.size > 5 * 1024 * 1024) throw new Error("Файл больше 5 МБ. Для больших файлов используйте URL CDN.");
  return await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
}

async function uploadFile(file: File) {
  const body = new FormData(); body.append("file", file);
  try {
    const response = await fetch("/api/media", { method: "POST", body });
    const data = await response.json().catch(() => null) as { url?: string; error?: string } | null;
    if (response.ok && data?.url) return data.url;
    if (data?.error) throw new Error(data.error);
  } catch (error) {
    if (error instanceof Error && error.message !== "Failed to fetch") throw error;
  }
  return fileData(file);
}

export default function AdminPanel() {
  const [places, setPlaces] = useState<Place[]>(defaultPlaces);
  const [selectedId, setSelectedId] = useState<number>(() => defaultPlaces[0]?.id || 0);
  const [draft, setDraft] = useState<Place>(() => clonePlace(defaultPlaces[0] || blankPlace([])));
  const [language, setLanguage] = useState<Language>("ru");
  const [section, setSection] = useState<"overview" | "content" | "location" | "media" | "seo" | "analytics">("overview");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("Все изменения сохраняются после нажатия «Сохранить»");
  const [saving, setSaving] = useState(false);
  const [analytics, setAnalytics] = useState<AnalyticsSummary>(emptyAnalytics);
  const [coordinatePicker, setCoordinatePicker] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);
  const filtered = useMemo(() => places.filter((place) => `${place.title} ${place.region} ${place.slug}`.toLowerCase().includes(query.toLowerCase())), [places, query]);
  const currentTranslation = translation(draft, language);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/places?all=1", { signal: controller.signal }).then((response) => response.ok ? response.json() : null).then((data: { places?: Place[] } | null) => {
      if (!Array.isArray(data?.places)) { setNotice("Не удалось прочитать серверный JSON"); return; }
      const next = data.places;
      const first = next[0] || blankPlace([]);
      setPlaces(next); setSelectedId(first.id); setDraft(clonePlace(first)); setNotice(next.length ? "Серверный JSON загружен" : "Серверный JSON пуст · создайте первую точку");
    }).catch(() => setNotice("Не удалось загрузить серверный JSON"));
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const load = () => fetch("/api/analytics").then((response) => response.ok ? response.json() : null).then((data: AnalyticsSummary | null) => { if (data?.totals) setAnalytics(data); }).catch(() => undefined);
    void load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const selectPlace = (place: Place) => { setSelectedId(place.id); setDraft(clonePlace(place)); setLanguage("ru"); setNotice("Редактирование загружено"); };
  const update = <K extends keyof Place>(key: K, value: Place[K]) => setDraft((item) => ({ ...item, [key]: value }));
  const updateTranslation = (key: keyof PlaceTranslation, value: string) => setDraft((item) => ({ ...item, translations: { ...item.translations, [language]: { ...translation(item, language), [key]: value } } }));

  const persist = async (next: Place[], message: string) => {
    setNotice("Записываю изменения в JSON…");
    try {
      const response = await fetch("/api/places", { method: "POST", headers: { "content-type": "application/json", "accept": "application/json" }, body: JSON.stringify({ places: next }), cache: "no-store" });
      const raw = await response.text();
      let data: { error?: string; revision?: string } | null = null;
      try { data = raw ? JSON.parse(raw) : null; } catch { /* cPanel may return an HTML error page */ }
      if (!response.ok) throw new Error(data?.error || `HTTP ${response.status}: ${raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 180) || response.statusText}`);
      if (!data?.revision) throw new Error("Сервер ответил без подтверждения записи JSON");
      setPlaces(next);
      window.dispatchEvent(new Event(PLACES_UPDATED_EVENT));
      setNotice(`${message} · JSON записан (${data.revision.slice(0, 8)})`);
      return true;
    } catch (error) {
      console.error("Не удалось сохранить places.json", error);
      setNotice(`Не сохранено · ${error instanceof Error ? error.message : "сервер недоступен"}`);
      return false;
    }
  };

  const save = async () => {
    const ru = translation(draft, "ru");
    if (!ru.title?.trim()) return setNotice("Название на русском обязательно");
    if (!Number.isFinite(draft.coordinates[0]) || !Number.isFinite(draft.coordinates[1])) return setNotice("Проверьте координаты");
    if (draft.coordinates[0] < -180 || draft.coordinates[0] > 180 || draft.coordinates[1] < -90 || draft.coordinates[1] > 90) return setNotice("Координаты находятся вне допустимого диапазона");
    const normalized: Place = { ...draft, title: ru.title.trim(), region: ru.region?.trim() || "", description: ru.description || "", address: ru.address, hours: ru.hours, bestTime: ru.bestTime, routeDescription: ru.routeDescription, nearby: ru.nearby, atmosphere: ru.atmosphere, timeToSpend: ru.timeToSpend, whenVisit: ru.whenVisit, howToGet: ru.howToGet, price: ru.price, accessibility: ru.accessibility, slug: placeSlug({ ...draft, title: ru.title }), updatedAt: new Date().toISOString(), translations: { ...draft.translations, ru } };
    const next = places.some((item) => item.id === normalized.id) ? places.map((item) => item.id === normalized.id ? normalized : item) : [normalized, ...places];
    setDraft(clonePlace(normalized)); setSelectedId(normalized.id); setSaving(true);
    await persist(next, normalized.published === false ? "Точка сохранена как черновик и скрыта с карты" : "Точка сохранена, опубликована и добавлена на карту");
    setSaving(false);
  };

  const create = () => { const item = blankPlace(places); setSelectedId(item.id); setDraft(item); setLanguage("ru"); setSection("content"); setNotice("Новая точка будет опубликована на карте после сохранения"); };
  const duplicate = () => { const item = clonePlace(draft); item.id = Math.max(0, ...places.map((place) => place.id)) + 1; item.title += " — копия"; item.slug = `${placeSlug(item)}-copy`; item.published = false; item.createdAt = new Date().toISOString(); setDraft(item); setSelectedId(item.id); setNotice("Создана копия. Проверьте slug и сохраните"); };
  const remove = async () => { if (!confirm(`Удалить «${draft.title}»?`)) return; const next = places.filter((item) => item.id !== draft.id); if (!await persist(next, "Точка удалена")) return; const fallback = next[0] || blankPlace([]); setSelectedId(fallback.id); setDraft(clonePlace(fallback)); };

  const addPhoto = (photo: PlacePhoto) => update("photos", [...(draft.photos || []), photo]);
  const uploadPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setNotice(`Загрузка фотографий: ${files.length}…`);
    try {
      const uploaded = await Promise.all(files.map(async (file) => ({ url: await uploadFile(file), label: file.name.replace(/\.[^.]+$/, "") })));
      update("photos", [...(draft.photos || []), ...uploaded]);
      setNotice(`Добавлено фотографий: ${uploaded.length}. Сохраните точку`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Не удалось загрузить фотографии"); }
    event.target.value = "";
  };
  const movePhoto = (index: number, delta: number) => { const photos = [...(draft.photos || [])]; const target = index + delta; if (target < 0 || target >= photos.length) return; [photos[index], photos[target]] = [photos[target], photos[index]]; update("photos", photos); };
  const exportData = () => { const blob = new Blob([JSON.stringify(places, null, 2)], { type: "application/json;charset=utf-8" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `travel-passport-places-${new Date().toISOString().slice(0, 10)}.json`; link.click(); URL.revokeObjectURL(link.href); };
  const importData = async (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; try { const data = JSON.parse(await file.text()); if (!Array.isArray(data)) throw new Error(); await persist(data, `Импортировано точек: ${data.length}`); const first = data[0] || blankPlace([]); setSelectedId(first.id); setDraft(clonePlace(first)); } catch { setNotice("Неверный JSON-файл"); } event.target.value = ""; };

  return <main className={styles.shell}>
    <aside className={styles.sidebar}>
      <div className={styles.brand}><span>TP</span><div><strong>Travel Passport</strong><small>Content Studio</small></div></div>
      <button className={styles.create} onClick={create}>＋ Новая точка</button>
      <label className={styles.search}>⌕<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Название, регион, slug" /></label>
      <div className={styles.listHead}><span>Все точки</span><b>{places.length}</b></div>
      <div className={styles.placeList}>{filtered.map((place) => <button key={place.id} className={place.id === selectedId ? styles.activePlace : ""} onClick={() => selectPlace(place)}><span className={styles.thumb}>{place.photos?.[0]?.url ? <img src={place.photos[0].url} alt="" /> : "⌖"}</span><span><strong>{place.title}</strong><small>{place.region || "Регион не указан"}</small></span><i className={place.published === false ? styles.draftDot : styles.liveDot} /></button>)}</div>
      <div className={styles.sidebarActions}><button onClick={exportData}>Экспорт JSON</button><button onClick={() => importRef.current?.click()}>Импорт</button><input ref={importRef} hidden type="file" accept="application/json" onChange={importData} /></div>
    </aside>

    <section className={styles.workspace}>
      <header className={styles.topbar}><div><small>Редактор точки · ID {draft.id}</small><h1>{draft.title || "Без названия"}</h1></div><div className={styles.topActions}><a href={`/p/${placeSlug(draft)}`} target="_blank" rel="noreferrer">Предпросмотр</a><button onClick={duplicate}>Дублировать</button><button className={styles.save} disabled={saving} onClick={save}>{saving ? "Сохраняю…" : "Сохранить"}</button></div></header>
      <div className={styles.statusBar}><span className={draft.published === false ? styles.draftBadge : styles.liveBadge}>{draft.published === false ? "Черновик" : "Опубликовано"}</span><span>{notice}</span><label className={styles.publish}><input type="checkbox" checked={draft.published !== false} onChange={(event) => update("published", event.target.checked)} /><span />Показывать на карте</label></div>
      <nav className={styles.sections}>{([['overview','Обзор'],['content','Контент'],['location','Расположение'],['media','Фото и видео'],['seo','SEO'],['analytics','Аналитика']] as const).map(([id,label]) => <button className={section === id ? styles.activeSection : ""} onClick={() => setSection(id)} key={id}>{id === "analytics" ? "▥ " : ""}{label}</button>)}</nav>
      <div className={`${styles.editor} ${section === "analytics" ? styles.analyticsEditor : ""}`}>
        {section === "analytics" ? <AnalyticsDashboard analytics={analytics} places={places} /> : <div className={styles.editorLayout}><div className={styles.editorMain}>
        {section === "overview" ? <div className={styles.overview}>
          <div className={styles.welcomeCard}><span>КОНТЕНТ-СТУДИЯ</span><h2>Управляйте картой уверенно</h2><p>Все данные справа показываются так, как их увидит посетитель. Выберите раздел, внесите изменения и опубликуйте точку.</p><div><button onClick={() => setSection("content")}>Редактировать контент</button><button onClick={() => setSection("analytics")}>Открыть аналитику</button></div></div>
          <div className={styles.overviewMetrics}><article><span>Всего точек</span><strong>{places.length}</strong><small>{places.filter((item) => item.published !== false).length} опубликовано</small></article><article><span>Черновики</span><strong>{places.filter((item) => item.published === false).length}</strong><small>не видны на карте</small></article><article><span>Открытия</span><strong>{analytics.totals.placeOpens}</strong><small>за всё время</small></article></div>
          <div className={styles.completeness}><h3>Готовность «{draft.title}»</h3>{[{label:"Название и описание",done:Boolean(draft.title && draft.description)},{label:"Адрес и координаты",done:Boolean(draft.address && draft.coordinates)},{label:"Фотографии",done:Boolean(draft.photos?.length)},{label:"Полезная информация",done:Boolean(draft.atmosphere || draft.timeToSpend)}].map((item) => <p key={item.label}><i className={item.done ? styles.done : ""}>{item.done ? "✓" : "○"}</i><span>{item.label}</span><b>{item.done ? "Готово" : "Добавить"}</b></p>)}</div>
        </div> : null}
        {section === "content" ? <>
          <div className={styles.languageTabs}>{languages.map((item) => <button className={language === item.id ? styles.activeLanguage : ""} onClick={() => setLanguage(item.id)} key={item.id}><strong>{item.label}</strong><small>{item.hint}</small></button>)}</div>
          <div className={styles.card}><div className={styles.cardTitle}><div><h2>Основная информация</h2><p>Переносы строк, кавычки, эмодзи и Unicode сохраняются без изменений.</p></div><span>{language.toUpperCase()}</span></div><div className={styles.formGrid}>
            <label className={styles.wide}>Название<input value={currentTranslation.title || ""} onChange={(event) => updateTranslation("title", event.target.value)} placeholder="Например, Площадь Республики" /></label>
            <label>Регион<input value={currentTranslation.region || ""} onChange={(event) => updateTranslation("region", event.target.value)} placeholder="Yerevan" /></label>
            <label>Короткий бейдж<input value={draft.badge || ""} onChange={(event) => update("badge", event.target.value)} maxLength={12} /></label>
            <label className={styles.wide}>Описание<textarea rows={8} value={currentTranslation.description || ""} onChange={(event) => updateTranslation("description", event.target.value)} placeholder="Подробное описание места…" /></label>
            <label className={styles.wide}>Адрес<textarea rows={3} value={currentTranslation.address || ""} onChange={(event) => updateTranslation("address", event.target.value)} /></label>
            <label>Часы работы<textarea rows={3} value={currentTranslation.hours || ""} onChange={(event) => updateTranslation("hours", event.target.value)} placeholder="Пн–Вс: 10:00–20:00" /></label>
            <label>Лучшее время<textarea rows={3} value={currentTranslation.bestTime || ""} onChange={(event) => updateTranslation("bestTime", event.target.value)} /></label>
          </div></div>
          <div className={styles.card}><div className={styles.cardTitle}><div><h2>Полезно знать</h2><p>Эти тексты раскрываются в красивом блоке «Полезно знать» на сайте.</p></div><span>{language.toUpperCase()}</span></div><div className={styles.formGrid}>
            <label>Атмосфера<textarea rows={4} value={currentTranslation.atmosphere || ""} onChange={(event) => updateTranslation("atmosphere", event.target.value)} placeholder="Что почувствует посетитель…" /></label>
            <label>Сколько времени заложить<textarea rows={4} value={currentTranslation.timeToSpend || ""} onChange={(event) => updateTranslation("timeToSpend", event.target.value)} placeholder="Например, 1–2 часа…" /></label>
            <label>Когда лучше приехать<textarea rows={4} value={currentTranslation.whenVisit || ""} onChange={(event) => updateTranslation("whenVisit", event.target.value)} /></label>
            <label>Как добраться<textarea rows={4} value={currentTranslation.howToGet || ""} onChange={(event) => updateTranslation("howToGet", event.target.value)} /></label>
            <label>Что рядом<textarea rows={4} value={currentTranslation.nearby || ""} onChange={(event) => updateTranslation("nearby", event.target.value)} /></label>
            <label>Описание маршрута<textarea rows={4} value={currentTranslation.routeDescription || ""} onChange={(event) => updateTranslation("routeDescription", event.target.value)} /></label>
            <label>Стоимость<textarea rows={3} value={currentTranslation.price || ""} onChange={(event) => updateTranslation("price", event.target.value)} placeholder="Бесплатно или условия билетов" /></label>
            <label>Доступность<textarea rows={3} value={currentTranslation.accessibility || ""} onChange={(event) => updateTranslation("accessibility", event.target.value)} placeholder="Пандусы, лестницы, парковка…" /></label>
            <label>Телефон<input value={draft.phone || ""} onChange={(event) => update("phone", event.target.value)} placeholder="+374…" /></label>
            <label>Официальный сайт<input value={draft.website || ""} onChange={(event) => update("website", event.target.value)} placeholder="https://…" /></label>
          </div></div>
        </> : null}

        {section === "location" ? <div className={styles.card}><div className={styles.cardTitle}><div><h2>Расположение и тип</h2><p>Можно ввести координаты вручную или просто указать место кликом.</p></div><button className={styles.pickButton} onClick={() => setCoordinatePicker(true)}>⌖ Выбрать на карте</button></div><div className={styles.formGrid}><label>Категория<select value={draft.category} onChange={(event) => update("category", event.target.value as Place["category"])}><option value="point">Точка</option><option value="buy">Где купить</option><option value="stamp">Где поставить печать</option><option value="sticker">Место на наклейке</option></select></label><label>Slug<input value={draft.slug || ""} onChange={(event) => update("slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} /></label><label>Долгота<input type="number" step="any" value={draft.coordinates[0]} onChange={(event) => update("coordinates", [Number(event.target.value), draft.coordinates[1]])} /></label><label>Широта<input type="number" step="any" value={draft.coordinates[1]} onChange={(event) => update("coordinates", [draft.coordinates[0], Number(event.target.value)])} /></label><div className={styles.coordinatePreview}><span>⌖</span><div><strong>{draft.coordinates[1].toFixed(6)}, {draft.coordinates[0].toFixed(6)}</strong><small>Долгота {draft.coordinates[0].toFixed(6)} · Широта {draft.coordinates[1].toFixed(6)}</small><a href={`https://www.google.com/maps?q=${draft.coordinates[1]},${draft.coordinates[0]}`} target="_blank" rel="noreferrer">Проверить в Google Maps ↗</a></div><button onClick={() => setCoordinatePicker(true)}>Изменить на карте</button></div></div></div> : null}

        {section === "media" ? <div className={styles.card}><div className={styles.cardTitle}><div><h2>Фотографии и видео</h2><p>Можно выбрать сразу несколько фотографий. Первая используется как обложка, порядок меняется стрелками.</p></div><label className={styles.upload}>＋ Загрузить фото<input hidden multiple type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={uploadPhoto} /></label></div><div className={styles.mediaAdd}><input id="photo-url" placeholder="https://… URL изображения" /><input id="photo-label" placeholder="Подпись" /><button onClick={() => { const url = (document.getElementById("photo-url") as HTMLInputElement).value.trim(); const label = (document.getElementById("photo-label") as HTMLInputElement).value.trim(); if (url) addPhoto({ url, label: label || "Photo" }); }}>Добавить URL</button></div><div className={styles.mediaGrid}>{(draft.photos || []).map((photo, index) => <article key={`${photo.url}-${index}`}><div className={styles.mediaImage}>{photo.url ? <img src={photo.url} alt="" /> : null}<span>{index === 0 ? "Обложка" : `Фото ${index + 1}`}</span></div><input value={photo.label} onChange={(event) => update("photos", (draft.photos || []).map((item, photoIndex) => photoIndex === index ? { ...item, label: event.target.value } : item))} /><div><button onClick={() => movePhoto(index, -1)}>←</button><button onClick={() => movePhoto(index, 1)}>→</button><button className={styles.danger} onClick={() => update("photos", (draft.photos || []).filter((_, photoIndex) => photoIndex !== index))}>Удалить</button></div></article>)}</div><div className={styles.videoBlock}><label>Видео URL<input value={draft.videoUrl || ""} onChange={(event) => update("videoUrl", event.target.value)} placeholder="YouTube, Vimeo или прямой MP4 URL" /></label><label className={styles.upload}>Загрузить видео<input hidden type="file" accept="video/mp4,video/webm,video/quicktime" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; setNotice("Загрузка видео…"); try { update("videoUrl", await uploadFile(file)); setNotice("Видео добавлено. Сохраните точку"); } catch (error) { setNotice(error instanceof Error ? error.message : "Ошибка файла"); } }} /></label></div></div> : null}

        {section === "seo" ? <div className={styles.card}><div className={styles.cardTitle}><div><h2>SEO и публичная страница</h2><p>Каждая опубликованная точка доступна по постоянному URL.</p></div></div><div className={styles.urlPreview}><span>Публичный адрес</span><strong>/p/{placeSlug(draft)}</strong></div><div className={styles.languageTabs}>{languages.map((item) => <button className={language === item.id ? styles.activeLanguage : ""} onClick={() => setLanguage(item.id)} key={item.id}><strong>{item.label}</strong><small>SEO</small></button>)}</div><div className={styles.formGrid}><label className={styles.wide}>SEO title<input value={currentTranslation.seoTitle || ""} onChange={(event) => updateTranslation("seoTitle", event.target.value)} maxLength={70} /><small>{(currentTranslation.seoTitle || "").length}/70</small></label><label className={styles.wide}>Meta description<textarea rows={4} value={currentTranslation.seoDescription || ""} onChange={(event) => updateTranslation("seoDescription", event.target.value)} maxLength={170} /><small>{(currentTranslation.seoDescription || "").length}/170</small></label></div></div> : null}
        </div><aside className={styles.livePreview}><div className={styles.previewLabel}><span>● Живой предпросмотр</span><a href={`/p/${placeSlug(draft)}`} target="_blank">Открыть ↗</a></div><div className={styles.previewPhone}><div className={styles.previewHero}>{draft.photos?.[0]?.url ? <img src={draft.photos[0].url} alt="" /> : <span>⌖</span>}<i>{draft.badge || draft.id}</i></div><div className={styles.previewContent}><small>🇦🇲 {currentTranslation.region || "Регион"}</small><h2>{currentTranslation.title || "Название точки"}</h2><p>{currentTranslation.description || "Описание появится здесь — посетитель увидит его сразу после клика по точке."}</p><div className={styles.previewFacts}><span><b>◷</b><small>Часы работы</small><strong>{currentTranslation.hours || "Не указаны"}</strong></span><span><b>◎</b><small>Лучшее время</small><strong>{currentTranslation.bestTime || "Не указано"}</strong></span></div><h3>Полезно знать</h3><div className={styles.previewUseful}>{[["♡","Атмосфера",currentTranslation.atmosphere],["☾","Сколько времени",currentTranslation.timeToSpend],["☼","Когда приехать",currentTranslation.whenVisit]].map(([icon,title,value]) => <p key={title}><b>{icon}</b><span><strong>{title}</strong><small>{value || "Добавьте текст в разделе «Контент»"}</small></span></p>)}</div></div></div></aside></div>}
      </div>
      <footer className={styles.footer}><button className={styles.delete} onClick={remove}>Удалить точку</button><span>Последнее изменение: {draft.updatedAt ? new Date(draft.updatedAt).toLocaleString("ru") : "ещё не сохранено"}</span><button className={styles.save} disabled={saving} onClick={save}>{saving ? "Сохраняю…" : draft.published === false ? "Сохранить черновик" : "Сохранить и показать на карте"}</button></footer>
    </section>
    {coordinatePicker ? <CoordinatePicker coordinates={draft.coordinates} onPick={(coordinates) => update("coordinates", coordinates)} onClose={() => setCoordinatePicker(false)} /> : null}
  </main>;
}
