<?php

declare(strict_types=1);

$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
$candidate = __DIR__ . $path;

if (preg_match('#^/local-data(?:/|$)#i', $path)) {
    http_response_code(403);
    exit('Forbidden');
}

if ($path !== '/' && is_file($candidate)) {
    return false;
}

if (str_starts_with($path, '/api/')) {
    require __DIR__ . '/api/index.php';
    return true;
}

require __DIR__ . '/index.php';
return true;
