<?php

declare(strict_types=1);

$htmlFile = __DIR__ . DIRECTORY_SEPARATOR . 'index.html';
$html = is_file($htmlFile) ? file_get_contents($htmlFile) : false;
if ($html === false) {
    http_response_code(500);
    exit('Сначала выполните npm run build.');
}

$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
if (preg_match('#^/p/([^/]+)/?$#', $path, $matches)) {
    $placesFile = __DIR__ . DIRECTORY_SEPARATOR . 'local-data' . DIRECTORY_SEPARATOR . 'places.json';
    $places = is_file($placesFile) ? json_decode((string) file_get_contents($placesFile), true) : [];
    $slug = strtolower($matches[1]);
    $place = null;
    foreach (is_array($places) ? $places : [] as $candidate) {
        if (is_array($candidate) && ($candidate['published'] ?? true) !== false && strtolower((string) ($candidate['slug'] ?? '')) === $slug) {
            $place = $candidate;
            break;
        }
    }

    if ($place !== null) {
        $copy = $place['translations']['ru'] ?? [];
        $title = trim((string) ($copy['seoTitle'] ?? $copy['title'] ?? $place['title'] ?? 'Travel Passport Armenia'));
        $description = trim((string) ($copy['seoDescription'] ?? $copy['description'] ?? $place['description'] ?? ''));
        $titleEscaped = htmlspecialchars($title, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $descriptionEscaped = htmlspecialchars(mb_substr($description, 0, 170), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
        $canonical = htmlspecialchars((isset($_SERVER['HTTP_HOST']) ? ($isHttps ? 'https://' : 'http://') . $_SERVER['HTTP_HOST'] : '') . $path, ENT_QUOTES, 'UTF-8');
        $image = htmlspecialchars((string) ($place['photos'][0]['url'] ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $html = preg_replace('#<title>.*?</title>#is', '<title>' . $titleEscaped . '</title>', $html, 1) ?? $html;
        $html = preg_replace('#<meta\s+name="description"\s+content="[^"]*"\s*/?>#i', '<meta name="description" content="' . $descriptionEscaped . '" />', $html, 1) ?? $html;
        $extra = '<link rel="canonical" href="' . $canonical . '" />'
            . '<meta property="og:type" content="website" />'
            . '<meta property="og:title" content="' . $titleEscaped . '" />'
            . '<meta property="og:description" content="' . $descriptionEscaped . '" />'
            . ($image !== '' ? '<meta property="og:image" content="' . $image . '" />' : '');
        $html = str_replace('</head>', $extra . '</head>', $html);
    }
}

header('Content-Type: text/html; charset=utf-8');
echo $html;
