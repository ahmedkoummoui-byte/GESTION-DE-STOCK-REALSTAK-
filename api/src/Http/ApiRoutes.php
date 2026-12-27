<?php
declare(strict_types=1);

function handle_request(): void
{
    $pdo = database();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $action = (string) ($_GET['action'] ?? '');

    if ($method === 'GET' && $action === 'bootstrap') {
        send_bootstrap($pdo);
        return;
    }

    require_method('POST');
    require_csrf();
    $input = body();

    dispatch_action($pdo, $action, $input);
}

function dispatch_action(PDO $pdo, string $action, array $input): void
{
    $handlers = [
        'login' => static fn() => authenticate_user($pdo, $input),
        'register-user' => static fn() => register_user($pdo, $input),
        'setup-admin' => static fn() => create_initial_manager($pdo, $input),
        'logout' => static fn() => close_user_session($pdo),
        'create-product' => static function () use ($pdo, $input): void {
            create_product($pdo, require_manager($pdo), $input);
            send_bootstrap($pdo);
        },
        'create-unit' => static function () use ($pdo, $input): void {
            create_unit($pdo, require_manager($pdo), $input);
            send_bootstrap($pdo);
        },
        'archive-product' => static function () use ($pdo, $input): void {
            require_manager($pdo);
            archive_product($pdo, $input);
            send_bootstrap($pdo);
        },
        'create-operation' => static function () use ($pdo, $input): void {
            create_operation($pdo, require_user($pdo), $input);
            send_bootstrap($pdo);
        },
        'cancel-operation' => static function () use ($pdo, $input): void {
            cancel_operation($pdo, require_manager($pdo), $input);
            send_bootstrap($pdo);
        },
        'create-service' => static function () use ($pdo, $input): void {
            create_service($pdo, require_manager($pdo), $input);
            send_bootstrap($pdo);
        },
        'archive-service' => static function () use ($pdo, $input): void {
            archive_service($pdo, require_manager($pdo), $input);
            send_bootstrap($pdo);
        },
        'create-user' => static function () use ($pdo, $input): void {
            require_manager($pdo);
            create_user($pdo, $input);
            send_bootstrap($pdo);
        },
    ];
    if (!isset($handlers[$action])) {
        throw new ApiError('Action API inconnue.', 404);
    }
    $handlers[$action]();
}
