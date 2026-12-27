<?php
declare(strict_types=1);

function respond(array $payload, int $status = 200): void
{
    http_response_code($status);
    $payload['csrf'] = $_SESSION['csrf'] ?? '';
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function body(): array
{
    try {
        $decoded = json_decode((string) file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        throw new ApiError('Le contenu envoyé n’est pas un JSON valide.');
    }
    if (!is_array($decoded)) {
        throw new ApiError('Le contenu envoyé est invalide.');
    }
    return $decoded;
}

function require_method(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
        header('Allow: ' . $method);
        throw new ApiError('Méthode HTTP non autorisée.', 405);
    }
}

function require_csrf(): void
{
    $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $known = $_SESSION['csrf'] ?? '';
    if ($known === '' || !is_string($provided) || !hash_equals($known, $provided)) {
        throw new ApiError('La session a expiré. Rechargez la page et réessayez.', 419);
    }
}
