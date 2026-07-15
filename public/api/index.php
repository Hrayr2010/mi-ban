<?php

declare(strict_types=1);

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$publicRoot = dirname(__DIR__);
$storageRoot = getenv('TRAVEL_PASSPORT_STORAGE') ?: $publicRoot . DIRECTORY_SEPARATOR . 'local-data';
$uploadsRoot = $storageRoot . DIRECTORY_SEPARATOR . 'uploads';
$placesFile = $storageRoot . DIRECTORY_SEPARATOR . 'places.json';
$analyticsFile = $storageRoot . DIRECTORY_SEPARATOR . 'analytics.json';

function jsonResponse(array $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ensureDirectory(string $directory): void
{
    if (!is_dir($directory) && !mkdir($directory, 0775, true) && !is_dir($directory)) {
        jsonResponse(['error' => 'Не удалось создать локальную папку данных.'], 500);
    }
}

function readPlaces(string $file): array
{
    if (!is_file($file)) {
        return [];
    }

    $json = file_get_contents($file);
    $places = $json === false ? null : json_decode($json, true);
    return is_array($places) ? array_values($places) : [];
}

function requestPath(): string
{
    return rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
}

function storageStatus(string $storageRoot, string $placesFile, string $analyticsFile): array
{
    return [
        'directoryExists' => is_dir($storageRoot),
        'directoryWritable' => is_dir($storageRoot) && is_writable($storageRoot),
        'placesExists' => is_file($placesFile),
        'placesWritable' => !is_file($placesFile) || is_writable($placesFile),
        'analyticsExists' => is_file($analyticsFile),
        'analyticsWritable' => !is_file($analyticsFile) || is_writable($analyticsFile),
    ];
}

function savePlaces(string $file, array $places): string
{
    ensureDirectory(dirname($file));
    $directory = dirname($file);
    if (!is_writable($directory) || (is_file($file) && !is_writable($file))) {
        jsonResponse([
            'error' => 'PHP не может записать local-data/places.json. Установите папке local-data права 775, а файлу places.json — 664.',
            'code' => 'storage_not_writable',
            'directoryWritable' => is_writable($directory),
            'fileWritable' => !is_file($file) || is_writable($file),
        ], 500);
    }
    $json = json_encode(array_values($places), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        jsonResponse(['error' => 'Не удалось сериализовать данные. Проверьте символы и кодировку.'], 422);
    }

    $lock = fopen($file . '.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        if (is_resource($lock)) fclose($lock);
        jsonResponse(['error' => 'Не удалось заблокировать places.json для записи.'], 500);
    }
    $temporary = $file . '.' . bin2hex(random_bytes(6)) . '.tmp';
    if (file_put_contents($temporary, $json . PHP_EOL, LOCK_EX) === false || !rename($temporary, $file)) {
        @unlink($temporary);
        flock($lock, LOCK_UN);
        fclose($lock);
        jsonResponse(['error' => 'Не удалось записать local-data/places.json. Проверьте права 775 для папки local-data.'], 500);
    }
    clearstatcache(true, $file);
    $saved = file_get_contents($file);
    flock($lock, LOCK_UN);
    fclose($lock);
    if ($saved !== $json . PHP_EOL) {
        jsonResponse(['error' => 'Хостинг не подтвердил запись places.json.'], 500);
    }
    return substr(hash('sha256', $saved), 0, 16);
}

function readAnalytics(string $file): array
{
    $empty = [
        'totals' => ['mapViews' => 0, 'uniqueSessions' => 0, 'placeOpens' => 0, 'routeClicks' => 0, 'mapDurationTotal' => 0, 'mapDurationCount' => 0, 'placeDurationTotal' => 0, 'placeDurationCount' => 0],
        'places' => [], 'sources' => [], 'countries' => [], 'devices' => [], 'days' => [], 'sessions' => [], 'placeSessions' => [],
        'updatedAt' => gmdate(DATE_ATOM),
    ];
    if (!is_file($file)) return $empty;
    $decoded = json_decode((string) file_get_contents($file), true);
    return is_array($decoded) ? array_replace_recursive($empty, $decoded) : $empty;
}

function saveAnalytics(string $file, array $data): void
{
    ensureDirectory(dirname($file));
    $temporary = $file . '.tmp';
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false || file_put_contents($temporary, $json, LOCK_EX) === false || !rename($temporary, $file)) {
        @unlink($temporary);
        jsonResponse(['error' => 'Не удалось сохранить аналитику.'], 500);
    }
}

function safeLabel(mixed $value, string $fallback): string
{
    if (!is_string($value) || trim($value) === '') return $fallback;
    $label = trim($value);
    return function_exists('mb_substr') ? mb_substr($label, 0, 80) : substr($label, 0, 80);
}

function incrementMetric(array &$items, string $key, int $amount = 1): void
{
    $items[$key] = (int) ($items[$key] ?? 0) + $amount;
}

function analyticsSummary(array $data): array
{
    $totals = $data['totals'];
    $totals['averageMapSeconds'] = ($totals['mapDurationCount'] ?? 0) > 0 ? (int) round($totals['mapDurationTotal'] / $totals['mapDurationCount']) : 0;
    $totals['averagePlaceSeconds'] = ($totals['placeDurationCount'] ?? 0) > 0 ? (int) round($totals['placeDurationTotal'] / $totals['placeDurationCount']) : 0;
    $totals['uniqueSessions'] = count($data['sessions'] ?? []);
    unset($totals['mapDurationTotal'], $totals['mapDurationCount'], $totals['placeDurationTotal'], $totals['placeDurationCount']);

    $places = [];
    foreach (($data['places'] ?? []) as $placeId => $row) {
        $durationCount = (int) ($row['durationCount'] ?? 0);
        $places[] = [
            'placeId' => (int) $placeId, 'opens' => (int) ($row['opens'] ?? 0),
            'uniqueSessions' => count($data['placeSessions'][(string) $placeId] ?? []),
            'averageSeconds' => $durationCount ? (int) round(($row['durationTotal'] ?? 0) / $durationCount) : 0,
            'routeClicks' => (int) ($row['routeClicks'] ?? 0), 'favoriteClicks' => (int) ($row['favoriteClicks'] ?? 0),
        ];
    }
    usort($places, static fn (array $a, array $b): int => $b['opens'] <=> $a['opens']);
    $list = static function (array $items): array {
        arsort($items);
        return array_map(static fn ($name, $views): array => ['name' => (string) $name, 'views' => (int) $views], array_keys($items), array_values($items));
    };
    $days = [];
    foreach (($data['days'] ?? []) as $date => $row) $days[] = ['date' => $date, 'views' => (int) ($row['views'] ?? 0), 'placeOpens' => (int) ($row['placeOpens'] ?? 0)];
    usort($days, static fn (array $a, array $b): int => strcmp($a['date'], $b['date']));
    return ['totals' => $totals, 'places' => $places, 'sources' => $list($data['sources'] ?? []), 'countries' => $list($data['countries'] ?? []), 'devices' => $list($data['devices'] ?? []), 'days' => array_slice($days, -30), 'updatedAt' => $data['updatedAt'] ?? gmdate(DATE_ATOM)];
}

function serveFile(string $uploadsRoot, string $name): never
{
    $safeName = basename($name);
    $file = $uploadsRoot . DIRECTORY_SEPARATOR . $safeName;
    if ($safeName === '' || !is_file($file)) {
        jsonResponse(['error' => 'Файл не найден.'], 404);
    }

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file) ?: 'application/octet-stream';
    header('Cache-Control: public, max-age=31536000, immutable');
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . (string) filesize($file));
    readfile($file);
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$path = requestPath();

if ($method === 'GET' && preg_match('#^/api/files/([^/]+)$#', $path, $matches)) {
    serveFile($uploadsRoot, $matches[1]);
}

if ($path === '/api/health' && $method === 'GET') {
    $status = storageStatus($storageRoot, $placesFile, $analyticsFile);
    jsonResponse([
        'ok' => $status['directoryWritable'] && $status['placesWritable'] && $status['analyticsWritable'],
        'runtime' => 'php',
        'phpVersion' => PHP_VERSION,
        'storage' => $status,
    ], $status['directoryWritable'] && $status['placesWritable'] && $status['analyticsWritable'] ? 200 : 503);
}

if ($path === '/api/places' && $method === 'GET') {
    $places = readPlaces($placesFile);
    if (!isset($_GET['all'])) {
        $places = array_values(array_filter($places, static fn ($place): bool => is_array($place) && ($place['published'] ?? true) !== false));
    }
    jsonResponse(['places' => $places]);
}

if ($path === '/api/places' && ($method === 'POST' || $method === 'PUT')) {
    $body = file_get_contents('php://input');
    $payload = $body === false ? null : json_decode($body, true);
    if (!is_array($payload) || !isset($payload['places']) || !is_array($payload['places'])) {
        jsonResponse(['error' => 'Ожидался JSON с массивом places.'], 422);
    }
    if (count($payload['places']) > 10000) {
        jsonResponse(['error' => 'Слишком много точек в одном запросе.'], 413);
    }
    $revision = savePlaces($placesFile, $payload['places']);
    jsonResponse(['ok' => true, 'count' => count($payload['places']), 'revision' => $revision]);
}

if ($path === '/api/analytics' && $method === 'GET') {
    jsonResponse(analyticsSummary(readAnalytics($analyticsFile)));
}

if ($path === '/api/analytics' && $method === 'POST') {
    $body = file_get_contents('php://input');
    $event = $body === false ? null : json_decode($body, true);
    $allowed = ['map_view', 'place_open', 'place_close', 'route_click', 'favorite_click', 'gallery_open', 'video_open'];
    if (!is_array($event) || !in_array($event['event'] ?? '', $allowed, true) || !is_string($event['sessionId'] ?? null)) {
        jsonResponse(['error' => 'Некорректное событие аналитики.'], 422);
    }
    ensureDirectory(dirname($analyticsFile));
    $analyticsLock = fopen($analyticsFile . '.lock', 'c');
    if ($analyticsLock === false || !flock($analyticsLock, LOCK_EX)) {
        if (is_resource($analyticsLock)) fclose($analyticsLock);
        jsonResponse(['error' => 'Не удалось заблокировать файл аналитики для записи.'], 500);
    }
    $data = readAnalytics($analyticsFile);
    $name = $event['event'];
    $rawSession = function_exists('mb_substr') ? mb_substr($event['sessionId'], 0, 120) : substr($event['sessionId'], 0, 120);
    $session = hash('sha256', $rawSession);
    $day = preg_match('/^\d{4}-\d{2}-\d{2}/', (string) ($event['occurredAt'] ?? ''), $match) ? $match[0] : gmdate('Y-m-d');
    $placeId = isset($event['placeId']) ? (int) $event['placeId'] : 0;
    $duration = max(0, min(86400, (int) ($event['durationSeconds'] ?? 0)));
    $isNewSession = !isset($data['sessions'][$session]);
    $data['days'][$day] ??= ['views' => 0, 'placeOpens' => 0];
    $data['sessions'][$session] = $day;
    $retentionDate = gmdate('Y-m-d', time() - 90 * 86400);
    $data['sessions'] = array_filter($data['sessions'], static fn ($sessionDay): bool => is_string($sessionDay) && $sessionDay >= $retentionDate);

    if ($name === 'map_view') {
        if ($isNewSession) {
            incrementMetric($data['totals'], 'mapViews');
            incrementMetric($data['days'][$day], 'views');
            incrementMetric($data['sources'], safeLabel($event['source'] ?? null, 'Не определён'));
            $country = safeLabel($_SERVER['HTTP_CF_IPCOUNTRY'] ?? $_SERVER['HTTP_X_VERCEL_IP_COUNTRY'] ?? $_SERVER['HTTP_X_COUNTRY_CODE'] ?? $_SERVER['GEOIP_COUNTRY_CODE'] ?? $_SERVER['MM_COUNTRY_CODE'] ?? null, 'Не определена');
            incrementMetric($data['countries'], strtoupper($country));
            incrementMetric($data['devices'], safeLabel($event['device'] ?? null, 'unknown'));
        }
        if ($duration > 0) { incrementMetric($data['totals'], 'mapDurationTotal', $duration); incrementMetric($data['totals'], 'mapDurationCount'); }
    }
    if ($placeId > 0) {
        $id = (string) $placeId;
        $data['places'][$id] ??= ['opens' => 0, 'durationTotal' => 0, 'durationCount' => 0, 'routeClicks' => 0, 'favoriteClicks' => 0];
        $data['placeSessions'][$id] ??= [];
        $data['placeSessions'][$id][$session] = $day;
        $data['placeSessions'][$id] = array_filter($data['placeSessions'][$id], static fn ($sessionDay): bool => is_string($sessionDay) && $sessionDay >= $retentionDate);
        if ($name === 'place_open') { incrementMetric($data['places'][$id], 'opens'); incrementMetric($data['totals'], 'placeOpens'); incrementMetric($data['days'][$day], 'placeOpens'); }
        if ($name === 'place_close' && $duration > 0) { incrementMetric($data['places'][$id], 'durationTotal', $duration); incrementMetric($data['places'][$id], 'durationCount'); incrementMetric($data['totals'], 'placeDurationTotal', $duration); incrementMetric($data['totals'], 'placeDurationCount'); }
        if ($name === 'route_click') { incrementMetric($data['places'][$id], 'routeClicks'); incrementMetric($data['totals'], 'routeClicks'); }
        if ($name === 'favorite_click') incrementMetric($data['places'][$id], 'favoriteClicks');
    }
    $data['updatedAt'] = gmdate(DATE_ATOM);
    saveAnalytics($analyticsFile, $data);
    flock($analyticsLock, LOCK_UN);
    fclose($analyticsLock);
    jsonResponse(['ok' => true], 202);
}

if ($path === '/api/media' && $method === 'POST') {
    if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
        jsonResponse(['error' => 'Файл не получен.'], 422);
    }

    $upload = $_FILES['file'];
    if (($upload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        jsonResponse(['error' => 'Ошибка загрузки. Проверьте размер файла и настройки PHP.'], 422);
    }
    if (($upload['size'] ?? 0) > 128 * 1024 * 1024) {
        jsonResponse(['error' => 'Максимальный размер файла — 128 МБ.'], 413);
    }

    $temporary = (string) ($upload['tmp_name'] ?? '');
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($temporary) ?: '';
    $extensions = [
        'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif',
        'video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov',
    ];
    if (!isset($extensions[$mime])) {
        jsonResponse(['error' => 'Разрешены JPG, PNG, WebP, GIF, MP4, WebM и MOV.'], 415);
    }

    ensureDirectory($uploadsRoot);
    $name = date('Ymd-His') . '-' . bin2hex(random_bytes(8)) . '.' . $extensions[$mime];
    if (!move_uploaded_file($temporary, $uploadsRoot . DIRECTORY_SEPARATOR . $name)) {
        jsonResponse(['error' => 'Не удалось сохранить файл локально.'], 500);
    }
    jsonResponse(['url' => '/api/files/' . rawurlencode($name)]);
}

jsonResponse(['error' => 'Маршрут API не найден.'], 404);
